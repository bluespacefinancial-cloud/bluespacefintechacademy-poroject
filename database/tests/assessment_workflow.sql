\set ON_ERROR_STOP on
BEGIN;
-- All fixtures and results are rolled back; existing learner records stay intact.
SELECT set_config('request.jwt.claims', json_build_object('sub', auth_user_id, 'email', email, 'role', 'authenticated')::text, true)
FROM public.users WHERE type = 'Student' AND is_active = 1 ORDER BY id LIMIT 1;
SET LOCAL ROLE authenticated;
DO $$
DECLARE student_id bigint := public.current_profile_id(); assessment bigint; attempt bigint; changed integer;
BEGIN
  SELECT a.id INTO STRICT assessment FROM public.assessments a JOIN public.modules m ON m.id = a.module_id
  JOIN public.enrolments e ON e.cohort_id = m.cohort_id
  WHERE e.user_id = student_id AND a.is_published AND m.is_published AND a.type IN ('quiz', 'domain_assessment')
  AND (m.track IS NULL OR lower(m.track) = 'all' OR lower(m.track) = lower(e.track)) LIMIT 1;
  BEGIN
    INSERT INTO public.assessment_attempts (assessment_id, user_id, score, status) VALUES (assessment, student_id, 100, 'graded');
    RAISE EXCEPTION 'TEST FAILED: student set own result';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Students may only save or submit their own answers' THEN RAISE; END IF;
  END;
  INSERT INTO public.assessment_attempts (assessment_id, user_id) VALUES (assessment, student_id) RETURNING id INTO attempt;
  UPDATE public.assessment_attempts SET answers = '{"answer":"draft"}' WHERE id = attempt;
  BEGIN
    UPDATE public.assessment_attempts SET score = 100 WHERE id = attempt;
    RAISE EXCEPTION 'TEST FAILED: student updated own score';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Students may only save or submit their own answers' THEN RAISE; END IF;
  END;
  UPDATE public.assessment_attempts SET status = 'submitted' WHERE id = attempt;
  UPDATE public.assessment_attempts SET answers = '{"answer":"tampered"}' WHERE id = attempt;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 0 THEN RAISE EXCEPTION 'TEST FAILED: submitted answers changed'; END IF;
  DELETE FROM public.assessment_attempts WHERE id = attempt;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 0 THEN RAISE EXCEPTION 'TEST FAILED: student deleted submitted attempt'; END IF;
  PERFORM set_config('academy.test_attempt', attempt::text, true);
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claims', json_build_object('sub', auth_user_id, 'email', email, 'role', 'authenticated')::text, true)
FROM public.users WHERE type = 'Instructor' AND is_active = 1 ORDER BY id LIMIT 1;
SET LOCAL ROLE authenticated;
DO $$
DECLARE attempt bigint := current_setting('academy.test_attempt')::bigint; changed integer;
BEGIN
  UPDATE public.assessment_attempts SET status = 'graded', score = 80, graded_at = now() WHERE id = attempt;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN RAISE EXCEPTION 'TEST FAILED: instructor could not record result'; END IF;
  UPDATE public.assessment_attempts SET score = 100 WHERE id = attempt;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 0 THEN RAISE EXCEPTION 'TEST FAILED: graded result could be silently overwritten'; END IF;
END $$;
ROLLBACK;
\echo 'Assessment workflow checks passed: draft, submission lock, score ownership, staff grading.'
