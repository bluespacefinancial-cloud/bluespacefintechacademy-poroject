\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('request.jwt.claims','{}',true);
SET LOCAL ROLE anon;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.modules) THEN RAISE EXCEPTION 'TEST FAILED: anonymous module access'; END IF;
 IF EXISTS(SELECT 1 FROM public.lessons) THEN RAISE EXCEPTION 'TEST FAILED: anonymous lesson access'; END IF;
 IF EXISTS(SELECT 1 FROM public.assessments) THEN RAISE EXCEPTION 'TEST FAILED: anonymous assessment access'; END IF;
 IF EXISTS(SELECT 1 FROM public.announcements) THEN RAISE EXCEPTION 'TEST FAILED: anonymous announcement access'; END IF;
 IF EXISTS(SELECT 1 FROM public.live_classes) THEN RAISE EXCEPTION 'TEST FAILED: anonymous live-class access'; END IF;
 IF EXISTS(SELECT 1 FROM public.partners) THEN RAISE EXCEPTION 'TEST FAILED: anonymous partner access'; END IF;
 BEGIN
  PERFORM public.clear_my_force_password_change();
  RAISE EXCEPTION 'TEST FAILED: anonymous password flag RPC accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claims',json_build_object('sub',auth_user_id,'email',email,'role','authenticated')::text,true) FROM public.users WHERE type='Partner' AND is_active=1 LIMIT 1;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.modules) THEN RAISE EXCEPTION 'TEST FAILED: partner accessed internal academy modules'; END IF;
 IF EXISTS(SELECT 1 FROM public.lessons) THEN RAISE EXCEPTION 'TEST FAILED: partner accessed internal academy lessons'; END IF;
 IF EXISTS(SELECT 1 FROM public.assessments) THEN RAISE EXCEPTION 'TEST FAILED: partner accessed internal academy assessments'; END IF;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claims',json_build_object('sub',auth_user_id,'email',email,'role','authenticated')::text,true) FROM public.users WHERE type='Student' AND is_active=1 LIMIT 1;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.modules) THEN RAISE EXCEPTION 'TEST FAILED: enrolled learner lost curriculum access'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.partners) THEN RAISE EXCEPTION 'TEST FAILED: enrolled learner lost approved partner access'; END IF;
 IF EXISTS(SELECT 1 FROM public.modules m WHERE NOT EXISTS(SELECT 1 FROM public.enrolments e WHERE e.user_id=public.current_profile_id() AND e.cohort_id=m.cohort_id AND e.status IN ('enrolled','active','completed') AND (m.track IS NULL OR lower(m.track)='all' OR lower(m.track)=lower(e.track)))) THEN RAISE EXCEPTION 'TEST FAILED: learner can access another track'; END IF;
END $$;
ROLLBACK;
\echo 'Internal visibility checks passed: anonymous and partner access to internal curriculum denied; enrolled learners see their own cohort, track and approved partners.'
