-- The existing academy process requires panel approval before issuance.
BEGIN;
CREATE OR REPLACE FUNCTION public.guard_academy_certificate()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.status <> 'certified' OR NEW.partner_course_id IS NOT NULL THEN RETURN NEW; END IF;
  -- Preserve existing issued credentials when unrelated fields are maintained.
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'certified' AND NEW.user_id = OLD.user_id AND NEW.cohort_id = OLD.cohort_id
       AND NEW.track = OLD.track THEN RETURN NEW; END IF;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.enrolments e
    WHERE e.user_id = NEW.user_id AND e.cohort_id = NEW.cohort_id AND e.track = NEW.track
      AND e.status IN ('enrolled', 'active', 'completed')
  ) THEN RAISE EXCEPTION 'Certification requires an enrolment in this cohort and track'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.submissions s
    JOIN public.assessments a ON a.id = s.assessment_id
    JOIN public.modules m ON m.id = a.module_id
    WHERE s.user_id = NEW.user_id AND a.type = 'capstone' AND a.is_published
      AND m.cohort_id = NEW.cohort_id AND (m.track IS NULL OR lower(m.track) = 'all' OR lower(m.track) = lower(NEW.track))
      AND s.status = 'passed' AND s.score >= a.pass_mark
      AND NOT EXISTS (SELECT 1 FROM public.submissions newer WHERE newer.assessment_id = s.assessment_id AND newer.user_id = s.user_id
        AND (newer.created_at > s.created_at OR (newer.created_at = s.created_at AND newer.id > s.id)))
  ) THEN RAISE EXCEPTION 'A passed capstone review is required before issuing an academy certificate'; END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_academy_certificate ON public.certifications;
CREATE TRIGGER guard_academy_certificate BEFORE INSERT OR UPDATE ON public.certifications
FOR EACH ROW EXECUTE FUNCTION public.guard_academy_certificate();
CREATE OR REPLACE FUNCTION public.guard_submission_insert()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE previous_status text;
BEGIN
  IF current_user IN ('postgres', 'service_role', 'lms_service') THEN RETURN NEW; END IF;
  IF public.current_profile_role() IN ('Instructor', 'Administrator') THEN RETURN NEW; END IF;
  IF public.current_profile_role() IS DISTINCT FROM 'Student'
    OR NEW.user_id IS DISTINCT FROM public.current_profile_id()
    OR NEW.status <> 'submitted' OR NEW.score IS NOT NULL OR NEW.feedback IS NOT NULL
    OR NEW.graded_at IS NOT NULL OR NEW.graded_by IS NOT NULL THEN
    RAISE EXCEPTION 'Students may only submit ungraded work';
  END IF;
  IF (NEW.lab_id IS NULL) = (NEW.assessment_id IS NULL) THEN
    RAISE EXCEPTION 'Choose either a lab or an assessment for the submission';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.modules m JOIN public.enrolments e ON e.cohort_id=m.cohort_id
    WHERE e.user_id=NEW.user_id AND e.status IN ('enrolled','active','completed') AND m.is_published
      AND (m.track IS NULL OR lower(m.track)='all' OR lower(m.track)=lower(e.track))
      AND ((NEW.lab_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.labs l JOIN public.lessons lesson ON lesson.id=l.lesson_id WHERE l.id=NEW.lab_id AND lesson.module_id=m.id))
        OR (NEW.assessment_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.assessments a WHERE a.id=NEW.assessment_id AND a.module_id=m.id AND a.is_published)))
  ) THEN RAISE EXCEPTION 'This work is not available in your cohort and track'; END IF;
  IF EXISTS (SELECT 1 FROM public.assessments WHERE id=NEW.assessment_id AND type='capstone') THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('capstone:' || NEW.user_id::text || ':' || NEW.assessment_id::text, 0));
    SELECT status INTO previous_status FROM public.submissions
      WHERE user_id=NEW.user_id AND assessment_id=NEW.assessment_id ORDER BY created_at DESC, id DESC LIMIT 1;
    IF previous_status IN ('submitted','graded','passed') THEN
      RAISE EXCEPTION 'Your capstone is already submitted or approved. Wait for the panel review';
    END IF;
  END IF;
  NEW.submitted_at := now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_submission_insert ON public.submissions;
CREATE TRIGGER guard_submission_insert BEFORE INSERT ON public.submissions
FOR EACH ROW EXECUTE FUNCTION public.guard_submission_insert();
COMMIT;
