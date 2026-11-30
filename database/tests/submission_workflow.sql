\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('academy.test_student', id::text, true), set_config('academy.test_claims', json_build_object('sub', auth_user_id, 'email', email, 'role', 'authenticated')::text, true)
FROM public.users WHERE type='Student' AND is_active=1 ORDER BY id LIMIT 1;
SELECT set_config('academy.test_capstone', a.id::text, true) FROM public.assessments a
JOIN public.modules m ON m.id=a.module_id JOIN public.enrolments e ON e.cohort_id=m.cohort_id
WHERE e.user_id=current_setting('academy.test_student')::bigint AND a.type='capstone' AND a.is_published
AND (m.track IS NULL OR lower(m.track)='all' OR lower(m.track)=lower(e.track)) LIMIT 1;
UPDATE public.submissions SET status='remediation' WHERE user_id=current_setting('academy.test_student')::bigint AND assessment_id=current_setting('academy.test_capstone')::bigint;
SELECT set_config('request.jwt.claims', current_setting('academy.test_claims'), true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE learner bigint := current_setting('academy.test_student')::bigint; capstone bigint := current_setting('academy.test_capstone')::bigint;
BEGIN
  BEGIN
    INSERT INTO public.submissions (user_id,assessment_id,status,score) VALUES (learner,capstone,'passed',100);
    RAISE EXCEPTION 'TEST FAILED: student forged a passed capstone';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Students may only submit ungraded work' THEN RAISE; END IF;
  END;
  INSERT INTO public.submissions (user_id,assessment_id,status,content_url) VALUES (learner,capstone,'submitted','https://example.invalid/test-capstone');
  BEGIN
    INSERT INTO public.submissions (user_id,assessment_id,status,content_url) VALUES (learner,capstone,'submitted','https://example.invalid/duplicate');
    RAISE EXCEPTION 'TEST FAILED: duplicate pending capstone accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Your capstone is already submitted or approved. Wait for the panel review' THEN RAISE; END IF;
  END;
END $$;
ROLLBACK;
\echo 'Submission workflow checks passed: revisions allowed, forged grades and duplicate pending capstones rejected.'
