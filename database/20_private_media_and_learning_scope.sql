-- 20_private_media_and_learning_scope.sql
--
-- Apply after 19_internal_learning_visibility.sql (and after 17/18 for
-- storage/authors and partner review locks).
--
-- Two launch blockers are closed here:
--   1. Lesson/module/assessment rows must never be readable anonymously.
--   2. Course media buckets are private; signed-in academy members read
--      objects through short-lived signed URLs instead of public URLs.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Re-assert lesson visibility for databases that already applied update 19
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "academy users view lessons for visible modules" ON public.lessons;
CREATE POLICY "academy users view lessons for visible modules" ON public.lessons FOR SELECT USING (
  public.current_profile_role() IN ('Instructor', 'Administrator') OR (
    public.current_profile_role() = 'Student' AND EXISTS (
      SELECT 1 FROM public.modules m
      WHERE m.id = lessons.module_id
        AND m.is_published
        AND EXISTS (
          SELECT 1 FROM public.enrolments e
          WHERE e.user_id = public.current_profile_id()
            AND e.cohort_id = m.cohort_id
            AND e.status IN ('enrolled', 'active', 'completed')
            AND (m.track IS NULL OR lower(m.track) = 'all' OR lower(m.track) = lower(e.track))
        )
    )
  )
);

-- Base schema granted ALL to anon on most learning tables. RLS policies deny
-- anon, but removing the grants removes the accidental fallback entirely.
REVOKE ALL ON TABLE public.lessons, public.modules, public.assessments,
  public.assessment_questions, public.partner_course_lessons FROM anon;

-- ---------------------------------------------------------------------------
-- 2. Private media buckets, authenticated reads only
-- ---------------------------------------------------------------------------

DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    UPDATE storage.buckets
       SET public = false
     WHERE id IN ('media', 'videos', 'audio', 'thumbnails', 'captions');
  END IF;
END $$;

DO $$
DECLARE
  policy_row record;
BEGIN
  IF to_regclass('storage.objects') IS NOT NULL THEN
    -- Remove every legacy "public read" policy, not only the one name used by
    -- update 11, so nothing can bypass signed URLs.
    FOR policy_row IN
      SELECT policyname FROM pg_policies
       WHERE schemaname = 'storage' AND tablename = 'objects'
         AND policyname ILIKE '%public%'
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', policy_row.policyname);
    END LOOP;

    EXECUTE 'DROP POLICY IF EXISTS "academy members read course media" ON storage.objects';
    EXECUTE 'CREATE POLICY "academy members read course media" ON storage.objects
      FOR SELECT TO authenticated USING (
        bucket_id IN (''media'',''videos'',''audio'',''thumbnails'',''captions'')
        AND public.current_profile_id() IS NOT NULL
      )';
  END IF;
END $$;

COMMIT;
