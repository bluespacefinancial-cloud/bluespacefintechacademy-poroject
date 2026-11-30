\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE credential bigint; learner bigint;
BEGIN
  SELECT c.id, c.user_id INTO STRICT credential, learner FROM public.certifications c
  WHERE c.partner_course_id IS NULL AND EXISTS (
    SELECT 1 FROM public.submissions s JOIN public.assessments a ON a.id=s.assessment_id
    JOIN public.modules m ON m.id=a.module_id
    WHERE s.user_id=c.user_id AND s.status='passed' AND s.score>=a.pass_mark AND a.type='capstone' AND m.cohort_id=c.cohort_id
  ) LIMIT 1;
  UPDATE public.certifications SET status='pending' WHERE id=credential;
  UPDATE public.certifications SET status='certified' WHERE id=credential;
  UPDATE public.certifications SET status='pending' WHERE id=credential;
  DELETE FROM public.submissions WHERE user_id=learner AND assessment_id IN (SELECT id FROM public.assessments WHERE type='capstone');
  BEGIN
    UPDATE public.certifications SET status='certified' WHERE id=credential;
    RAISE EXCEPTION 'TEST FAILED: certificate issued without passed review';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'A passed capstone review is required before issuing an academy certificate' THEN RAISE; END IF;
  END;
END $$;
ROLLBACK;
\echo 'Certification gate checks passed: reviewed capstone required; fixtures rolled back.'
