\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('request.jwt.claims',json_build_object('sub',auth_user_id,'email',email,'role','authenticated')::text,true) FROM public.users WHERE type='Administrator' AND is_active=1 LIMIT 1;
DO $$
DECLARE company_a bigint; company_b bigint; course_a bigint; course_b bigint; learner bigint;
BEGIN
 SELECT partner_id INTO STRICT company_a FROM public.users WHERE type='Partner' AND is_active=1 LIMIT 1;
 SELECT id INTO STRICT learner FROM public.users WHERE type='Student' AND is_active=1 LIMIT 1;
 INSERT INTO public.partners(name,slug,status) VALUES ('Test Supplier B','test-supplier-b-isolation','approved') RETURNING id INTO company_b;
 INSERT INTO public.partner_courses(partner_id,title,description,status) VALUES (company_a,'Test Company A Draft','Fixture course','draft') RETURNING id INTO course_a;
 INSERT INTO public.partner_courses(partner_id,title,description,status) VALUES (company_b,'Test Company B Draft','Fixture course','draft') RETURNING id INTO course_b;
 INSERT INTO public.partner_course_lessons(course_id,title) VALUES (course_a,'Test draft lesson');
 INSERT INTO public.partner_course_enrolments(course_id,user_id) VALUES (course_a,learner),(course_b,learner);
 PERFORM set_config('academy.company_a_course',course_a::text,true);
 PERFORM set_config('academy.company_b_course',course_b::text,true);
END $$;
SELECT set_config('request.jwt.claims',json_build_object('sub',auth_user_id,'email',email,'role','authenticated')::text,true) FROM public.users WHERE type='Partner' AND is_active=1 LIMIT 1;
SET LOCAL ROLE authenticated;
DO $$
DECLARE a bigint:=current_setting('academy.company_a_course')::bigint; b bigint:=current_setting('academy.company_b_course')::bigint; changed integer;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.partner_courses WHERE id=a) THEN RAISE EXCEPTION 'TEST FAILED: own draft unavailable'; END IF;
 IF EXISTS(SELECT 1 FROM public.partner_courses WHERE id=b) THEN RAISE EXCEPTION 'TEST FAILED: another company draft visible'; END IF;
 IF EXISTS(SELECT 1 FROM public.partner_course_enrolments WHERE course_id=b) THEN RAISE EXCEPTION 'TEST FAILED: another company learners visible'; END IF;
 UPDATE public.partner_courses SET title='Tampered' WHERE id=b;
 GET DIAGNOSTICS changed=ROW_COUNT;
 IF changed<>0 THEN RAISE EXCEPTION 'TEST FAILED: cross-company course changed'; END IF;
 UPDATE public.partner_course_enrolments SET status='completed' WHERE course_id=a;
 GET DIAGNOSTICS changed=ROW_COUNT;
 IF changed<>0 THEN RAISE EXCEPTION 'TEST FAILED: supplier changed learner enrolments'; END IF;
 BEGIN
   UPDATE public.partner_courses SET status='published' WHERE id=a;
   RAISE EXCEPTION 'TEST FAILED: supplier self-published';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 UPDATE public.partner_courses SET status='submitted' WHERE id=a;
 UPDATE public.partner_courses SET title='Edited during review' WHERE id=a;
 GET DIAGNOSTICS changed=ROW_COUNT;
 IF changed<>0 THEN RAISE EXCEPTION 'TEST FAILED: submitted content changed'; END IF;
 DELETE FROM public.partner_course_lessons WHERE course_id=a;
 GET DIAGNOSTICS changed=ROW_COUNT;
 IF changed<>0 THEN RAISE EXCEPTION 'TEST FAILED: submitted lessons deleted'; END IF;
 DELETE FROM public.partner_courses WHERE id=a;
 GET DIAGNOSTICS changed=ROW_COUNT;
 IF changed<>0 THEN RAISE EXCEPTION 'TEST FAILED: submitted course deleted'; END IF;
 IF to_regclass('storage.objects') IS NOT NULL THEN
  BEGIN
   INSERT INTO storage.objects(bucket_id,name,owner) VALUES ('media','not-scoped/test-upload.mp4',auth.uid());
   RAISE EXCEPTION 'TEST FAILED: unscoped asset upload accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  INSERT INTO storage.objects(bucket_id,name,owner) VALUES ('media',auth.uid()::text||'/test-upload.mp4',auth.uid());
 END IF;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claims','{}',true);
SET LOCAL ROLE anon;
DO $$ BEGIN
 BEGIN
  PERFORM public.assign_partner_user(21,NULL);
  RAISE EXCEPTION 'TEST FAILED: anonymous administrator RPC accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END $$;
RESET ROLE;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN
  PERFORM public.review_academy_application(1,'rejected');
  RAISE EXCEPTION 'TEST FAILED: missing profile passed role check';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'Administrator access required' THEN RAISE; END IF;
 END;
END $$;
ROLLBACK;
\echo 'Company access checks passed: isolated drafts and enrolments, review lock, no self-publication, fail-closed RPCs (Storage upload checks skipped when storage.objects is absent).'
