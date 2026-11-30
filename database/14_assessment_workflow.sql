-- Draft -> submitted -> graded. Students own answers; staff own results.
BEGIN;
CREATE OR REPLACE FUNCTION public.guard_assessment_attempt()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user IN ('postgres', 'service_role', 'lms_service') THEN RETURN NEW; END IF;
  IF public.current_profile_role() IN ('Instructor', 'Administrator') THEN
    IF TG_OP <> 'UPDATE' OR OLD.status <> 'submitted' OR NEW.status <> 'graded'
       OR NEW.score IS NULL OR NEW.graded_at IS NULL
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.assessment_id IS DISTINCT FROM OLD.assessment_id
       OR NEW.answers IS DISTINCT FROM OLD.answers
       OR NEW.started_at IS DISTINCT FROM OLD.started_at
       OR NEW.submitted_at IS DISTINCT FROM OLD.submitted_at THEN
      RAISE EXCEPTION 'Staff may only grade a submitted attempt';
    END IF;
    RETURN NEW;
  END IF;
  IF public.current_profile_role() IS DISTINCT FROM 'Student'
     OR NEW.user_id IS DISTINCT FROM public.current_profile_id()
     OR NEW.score IS NOT NULL OR NEW.graded_at IS NOT NULL
     OR NEW.status NOT IN ('in_progress', 'submitted') THEN
    RAISE EXCEPTION 'Students may only save or submit their own answers';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status <> 'in_progress'
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.assessment_id IS DISTINCT FROM OLD.assessment_id
       OR NEW.started_at IS DISTINCT FROM OLD.started_at THEN
      RAISE EXCEPTION 'Submitted attempts are locked';
    END IF;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.assessments a
    JOIN public.modules m ON m.id = a.module_id
    JOIN public.enrolments e ON e.cohort_id = m.cohort_id
    WHERE a.id = NEW.assessment_id AND a.is_published AND m.is_published
      AND a.type IN ('quiz', 'domain_assessment')
      AND e.user_id = NEW.user_id AND e.status IN ('enrolled', 'active', 'completed')
      AND (m.track IS NULL OR lower(m.track) = 'all' OR lower(m.track) = lower(e.track))
  ) THEN RAISE EXCEPTION 'This assessment is not available in your learning path'; END IF;
  IF NEW.status = 'submitted' THEN NEW.submitted_at := now();
  ELSE NEW.submitted_at := NULL; END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_assessment_attempt ON public.assessment_attempts;
CREATE TRIGGER guard_assessment_attempt BEFORE INSERT OR UPDATE ON public.assessment_attempts
FOR EACH ROW EXECUTE FUNCTION public.guard_assessment_attempt();
DROP POLICY IF EXISTS "users manage own assessment attempts" ON public.assessment_attempts;
DROP POLICY IF EXISTS "students view own assessment attempts" ON public.assessment_attempts;
CREATE POLICY "students view own assessment attempts" ON public.assessment_attempts FOR SELECT
USING (user_id = public.current_profile_id());
DROP POLICY IF EXISTS "students create own assessment attempts" ON public.assessment_attempts;
CREATE POLICY "students create own assessment attempts" ON public.assessment_attempts FOR INSERT
WITH CHECK (user_id = public.current_profile_id() AND public.current_profile_role() = 'Student');
DROP POLICY IF EXISTS "students save draft attempts" ON public.assessment_attempts;
CREATE POLICY "students save draft attempts" ON public.assessment_attempts FOR UPDATE
USING (user_id = public.current_profile_id() AND status = 'in_progress')
WITH CHECK (user_id = public.current_profile_id());
DROP POLICY IF EXISTS "staff grade submitted attempts" ON public.assessment_attempts;
CREATE POLICY "staff grade submitted attempts" ON public.assessment_attempts FOR UPDATE
USING (public.current_profile_role() IN ('Instructor', 'Administrator') AND status = 'submitted')
WITH CHECK (public.current_profile_role() IN ('Instructor', 'Administrator') AND status = 'graded');
COMMIT;
