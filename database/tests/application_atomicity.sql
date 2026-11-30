\set ON_ERROR_STOP on
BEGIN;
SET LOCAL ROLE service_role;
DO $$
DECLARE profile_id bigint; new_auth uuid:=gen_random_uuid(); details jsonb;
BEGIN
 details:=jsonb_build_object('auth_user_id',new_auth,'name','Atomic Application Test','email','atomic-application@example.test','type','Student');
 BEGIN
  PERFORM public.submit_academy_application(details,'{"track":"invalid"}');
  RAISE EXCEPTION 'TEST FAILED: invalid application accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 IF EXISTS(SELECT 1 FROM public.users WHERE email='atomic-application@example.test') THEN RAISE EXCEPTION 'TEST FAILED: failed application left orphan profile'; END IF;
 profile_id:=public.submit_academy_application(details,'{"track":"Finsoft"}');
 IF NOT EXISTS(SELECT 1 FROM public.users WHERE id=profile_id AND is_active=0) THEN RAISE EXCEPTION 'TEST FAILED: applicant became active'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.academy_applications WHERE user_id=profile_id AND status='pending') THEN RAISE EXCEPTION 'TEST FAILED: pending application missing'; END IF;
 BEGIN
  PERFORM public.submit_academy_application(details,'{"track":"Finsoft"}');
  RAISE EXCEPTION 'TEST FAILED: duplicate replaced profile';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
END $$;
ROLLBACK;
\echo 'Application checks passed: atomic profile/application creation, inactive by default, duplicate protection.'
