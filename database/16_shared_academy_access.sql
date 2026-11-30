-- Shared academy: fail closed on missing profiles and isolate partner company operations.
BEGIN;

CREATE OR REPLACE FUNCTION public.assign_partner_user(p_user_id bigint, p_partner_id bigint) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  IF public.current_profile_role() IS DISTINCT FROM 'Administrator' THEN
    RAISE EXCEPTION 'Only administrators can assign partner accounts';
  END IF;
  UPDATE public.users SET partner_id = p_partner_id, updated_at = now()
  WHERE id = p_user_id AND type = 'Partner';
  IF NOT FOUND THEN RAISE EXCEPTION 'Partner user not found'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_partner_user(bigint,bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_partner_user(bigint,bigint) TO authenticated;

CREATE OR REPLACE FUNCTION public.review_academy_application(p_application_id bigint, p_decision character varying, p_cohort_id bigint DEFAULT NULL::bigint, p_track character varying DEFAULT NULL::character varying, p_reason text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  application_row public.academy_applications%ROWTYPE;
  reviewer_id bigint;
BEGIN
  IF public.current_profile_role() IS DISTINCT FROM 'Administrator' THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;
  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid application decision';
  END IF;

  SELECT * INTO application_row
  FROM public.academy_applications
  WHERE id = p_application_id
  FOR UPDATE;

  IF application_row.id IS NULL THEN
    RAISE EXCEPTION 'Application not found';
  END IF;
  IF application_row.status <> 'pending' THEN
    RAISE EXCEPTION 'Application has already been reviewed';
  END IF;
  IF application_row.requested_role = 'Student'
     AND p_decision = 'approved'
     AND (p_cohort_id IS NULL OR p_track IS NULL) THEN
    RAISE EXCEPTION 'Approved student applications require a cohort and track';
  END IF;
  IF p_track IS NOT NULL AND p_track NOT IN ('Finsoft', 'Finops') THEN
    RAISE EXCEPTION 'Invalid track';
  END IF;

  IF p_decision = 'approved' AND application_row.requested_role = 'Student' THEN
    PERFORM 1 FROM public.cohorts WHERE id = p_cohort_id AND status IN ('planned', 'active') FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Choose a planned or active cohort for admission'; END IF;
    IF (SELECT count(*) FROM public.enrolments WHERE cohort_id=p_cohort_id AND status IN ('enrolled','active')) >= (SELECT capacity FROM public.cohorts WHERE id=p_cohort_id) THEN
      RAISE EXCEPTION 'This cohort is full. Choose another cohort';
    END IF;
  END IF;
  reviewer_id := public.current_profile_id();

  UPDATE public.academy_applications
  SET status = p_decision,
      review_reason = NULLIF(trim(p_reason), ''),
      reviewed_by = reviewer_id,
      reviewed_at = now(),
      updated_at = now()
  WHERE id = application_row.id;

  UPDATE public.users
  SET is_active = CASE WHEN p_decision = 'approved' THEN 1 ELSE 0 END,
      updated_at = now()
  WHERE auth_user_id = application_row.auth_user_id
     OR lower(email) = lower(application_row.email);

  IF p_decision = 'approved' AND application_row.requested_role = 'Student' THEN
    INSERT INTO public.enrolments (cohort_id, user_id, track, status)
    SELECT p_cohort_id, u.id, p_track, 'enrolled'
    FROM public.users u
    WHERE u.auth_user_id = application_row.auth_user_id
       OR lower(u.email) = lower(application_row.email)
    ON CONFLICT DO NOTHING;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.review_academy_application(bigint,character varying,bigint,character varying,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_academy_application(bigint,character varying,bigint,character varying,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.review_sprint_deliverable(p_deliverable_id bigint, p_score integer, p_feedback text, p_status character varying) RETURNS public.sprint_deliverables
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  result public.sprint_deliverables;
  reviewer_id bigint;
BEGIN
  reviewer_id := public.current_profile_id();
  IF COALESCE(public.current_profile_role(), '') NOT IN ('Instructor', 'Administrator') THEN
    RAISE EXCEPTION 'Only academy staff can review deliverables';
  END IF;
  IF p_status NOT IN ('accepted', 'remediation') OR p_score < 0 OR p_score > 100 THEN
    RAISE EXCEPTION 'Invalid review status or score';
  END IF;
  UPDATE public.sprint_deliverables
  SET score = p_score, feedback = p_feedback, status = p_status,
      reviewed_by = reviewer_id, reviewed_at = now(), updated_at = now()
  WHERE id = p_deliverable_id
  RETURNING * INTO result;
  IF result.id IS NULL THEN RAISE EXCEPTION 'Deliverable not found'; END IF;
  PERFORM public.create_notification(result.user_id, 'Project deliverable reviewed', 'Your sprint deliverable has been reviewed.');
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.review_sprint_deliverable(bigint,integer,text,character varying) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_sprint_deliverable(bigint,integer,text,character varying) TO authenticated;

CREATE OR REPLACE FUNCTION public.issue_certificate(p_certification_id bigint) RETURNS public.certifications
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  result public.certifications;
BEGIN
  IF COALESCE(public.current_profile_role(), '') NOT IN ('Instructor', 'Administrator') THEN
    RAISE EXCEPTION 'Only academy staff can issue certificates';
  END IF;
  UPDATE public.certifications
  SET status = 'certified',
      certificate_number = COALESCE(certificate_number, 'BSA-' || to_char(now(), 'YYYY') || '-' || lpad(id::text, 6, '0')),
      verification_token = COALESCE(verification_token, gen_random_uuid()),
      issued_at = COALESCE(issued_at, now()),
      updated_at = now()
  WHERE id = p_certification_id
  RETURNING * INTO result;
  IF result.id IS NULL THEN RAISE EXCEPTION 'Certification not found'; END IF;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.issue_certificate(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_certificate(bigint) TO authenticated;

CREATE OR REPLACE FUNCTION public.issue_partner_certificate(p_user_id bigint, p_course_id bigint, p_final_grade numeric DEFAULT NULL::numeric) RETURNS public.certifications
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  result public.certifications;
  course public.partner_courses;
  agency public.partners;
BEGIN
  IF COALESCE(public.current_profile_role(), '') NOT IN ('Instructor', 'Administrator', 'Student')
     OR (public.current_profile_role() = 'Student' AND public.current_profile_id() <> p_user_id) THEN
    RAISE EXCEPTION 'You are not allowed to issue this certificate';
  END IF;
  IF public.current_profile_role() = 'Student' AND EXISTS (
    SELECT 1
    FROM public.partner_course_lessons l
    WHERE l.course_id = p_course_id AND l.is_published
      AND NOT EXISTS (
        SELECT 1 FROM public.partner_course_progress p
        WHERE p.lesson_id = l.id AND p.user_id = p_user_id AND p.is_completed
      )
  ) THEN
    RAISE EXCEPTION 'Complete all published lessons before issuing the certificate';
  END IF;
  SELECT * INTO course FROM public.partner_courses WHERE id = p_course_id AND status = 'published';
  IF course.id IS NULL THEN RAISE EXCEPTION 'Published partner course not found'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.partner_course_lessons WHERE course_id=p_course_id AND is_published) THEN
    RAISE EXCEPTION 'This course does not have published lessons';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.partner_course_enrolments WHERE course_id=p_course_id AND user_id=p_user_id AND status IN ('active','completed')) THEN
    RAISE EXCEPTION 'Enrol in the partner course before claiming a certificate';
  END IF;
  SELECT * INTO agency FROM public.partners WHERE id = course.partner_id;
  INSERT INTO public.certifications (
    user_id, cohort_id, track, status, final_grade, partner_course_id,
    partner_name, partner_logo_url, bluespace_logo_url, certificate_title
  )
  SELECT p_user_id, COALESCE(course.cohort_id, e.cohort_id), CASE WHEN course.track IS NULL OR course.track='All' THEN e.track ELSE course.track END,
    'certified', CASE WHEN public.current_profile_role()='Student' THEN NULL ELSE p_final_grade END, course.id, agency.name, course.partner_logo_url, course.bluespace_logo_url, course.certificate_title
  FROM public.enrolments e
  WHERE e.user_id = p_user_id AND e.status IN ('enrolled', 'active', 'completed')
    AND (course.cohort_id IS NULL OR course.cohort_id=e.cohort_id)
    AND (course.track IS NULL OR course.track='All' OR course.track=e.track)
  ORDER BY e.created_at DESC LIMIT 1
  ON CONFLICT DO NOTHING
  RETURNING * INTO result;
  IF result.id IS NULL THEN
    SELECT * INTO result FROM public.certifications WHERE user_id = p_user_id AND partner_course_id = p_course_id ORDER BY id DESC LIMIT 1;
  END IF;
  IF result.id IS NULL THEN RAISE EXCEPTION 'The course is not available for this cohort and track'; END IF;
  UPDATE public.certifications
  SET status = 'certified',
      certificate_number = COALESCE(certificate_number, 'BSP-' || to_char(now(), 'YYYY') || '-' || lpad(id::text, 6, '0')),
      verification_token = COALESCE(verification_token, gen_random_uuid()),
      issued_at = COALESCE(issued_at, now()),
      updated_at = now()
  WHERE id = result.id
  RETURNING * INTO result;
  UPDATE public.partner_course_enrolments SET status='completed', completed_at=COALESCE(completed_at, now()) WHERE user_id=p_user_id AND course_id=p_course_id;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.issue_partner_certificate(bigint,bigint,numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_partner_certificate(bigint,bigint,numeric) TO authenticated;

-- Course suppliers may inspect enrolments for their own company, but may not
-- alter learner records. Students manage only enrolments in visible courses.
DROP POLICY IF EXISTS "students manage partner enrolments" ON public.partner_course_enrolments;
DROP POLICY IF EXISTS "partner enrolment visibility" ON public.partner_course_enrolments;
CREATE POLICY "partner enrolment visibility" ON public.partner_course_enrolments FOR SELECT USING (
 user_id=public.current_profile_id() OR public.current_profile_role()='Administrator'
 OR (public.current_profile_role()='Partner' AND EXISTS (SELECT 1 FROM public.partner_courses c WHERE c.id=course_id AND c.partner_id=public.current_partner_id()))
);
DROP POLICY IF EXISTS "students enrol in available partner courses" ON public.partner_course_enrolments;
CREATE POLICY "students enrol in available partner courses" ON public.partner_course_enrolments FOR INSERT WITH CHECK (
 user_id=public.current_profile_id() AND public.current_profile_role()='Student'
 AND EXISTS (SELECT 1 FROM public.partner_courses c WHERE c.id=course_id AND c.status='published')
);
DROP POLICY IF EXISTS "students maintain own partner enrolments" ON public.partner_course_enrolments;
CREATE POLICY "students maintain own partner enrolments" ON public.partner_course_enrolments FOR UPDATE
USING (user_id=public.current_profile_id() AND public.current_profile_role()='Student')
WITH CHECK (user_id=public.current_profile_id() AND EXISTS (SELECT 1 FROM public.partner_courses c WHERE c.id=course_id AND c.status='published'));
DROP POLICY IF EXISTS "administrators manage partner enrolments" ON public.partner_course_enrolments;
CREATE POLICY "administrators manage partner enrolments" ON public.partner_course_enrolments FOR ALL
USING (public.current_profile_role()='Administrator') WITH CHECK (public.current_profile_role()='Administrator');

CREATE OR REPLACE FUNCTION public.submit_academy_application(p_profile jsonb, p_application jsonb)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE profile_id bigint;
BEGIN
  INSERT INTO public.users(auth_user_id,name,email,type,phone,is_active)
  VALUES ((p_profile->>'auth_user_id')::uuid,p_profile->>'name',lower(p_profile->>'email'),p_profile->>'type',p_profile->>'phone',0)
  RETURNING id INTO profile_id;
  INSERT INTO public.academy_applications(auth_user_id,user_id,name,email,phone,requested_role,track,organisation,motivation,website,teaching_domains,teaching_experience,partnership_focus,partnership_details)
  VALUES ((p_profile->>'auth_user_id')::uuid,profile_id,p_profile->>'name',lower(p_profile->>'email'),p_profile->>'phone',p_profile->>'type',
    p_application->>'track',p_application->>'organisation',p_application->>'motivation',p_application->>'website',
    ARRAY(SELECT jsonb_array_elements_text(COALESCE(p_application->'teaching_domains','[]'::jsonb))),p_application->>'teaching_experience',p_application->>'partnership_focus',p_application->>'partnership_details');
  RETURN profile_id;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_academy_application(jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.submit_academy_application(jsonb,jsonb) TO service_role;
COMMIT;
