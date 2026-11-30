-- Supabase Storage is optional in the standalone Laravel/PostgREST stack.
-- Restrictive author policy intersects any existing permissive bucket policies.
BEGIN;
DO $$
BEGIN
  IF to_regclass('storage.objects') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "academy authors upload assets" ON storage.objects';
    EXECUTE 'CREATE POLICY "academy authors upload assets" ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (
      public.current_profile_role() IN (''Partner'',''Instructor'',''Administrator'')
      AND split_part(name,''/'',1)=auth.uid()::text
      AND bucket_id IN (''media'',''videos'',''audio'',''captions'',''thumbnails'')
    )';
    EXECUTE 'DROP POLICY IF EXISTS "academy author asset insert" ON storage.objects';
    EXECUTE 'CREATE POLICY "academy author asset insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (
      public.current_profile_role() IN (''Partner'',''Instructor'',''Administrator'') AND split_part(name,''/'',1)=auth.uid()::text
      AND bucket_id IN (''media'',''videos'',''audio'',''captions'',''thumbnails'')
    )';
    EXECUTE 'DROP POLICY IF EXISTS "academy authors inspect own assets" ON storage.objects';
    EXECUTE 'CREATE POLICY "academy authors inspect own assets" ON storage.objects FOR SELECT TO authenticated USING (COALESCE(owner::text,owner_id)=auth.uid()::text OR public.current_profile_role()=''Administrator'')';
    EXECUTE 'DROP POLICY IF EXISTS "academy authors update own assets" ON storage.objects';
    EXECUTE 'CREATE POLICY "academy authors update own assets" ON storage.objects FOR UPDATE TO authenticated USING (COALESCE(owner::text,owner_id)=auth.uid()::text AND public.current_profile_role() IN (''Partner'',''Instructor'',''Administrator'')) WITH CHECK (COALESCE(owner::text,owner_id)=auth.uid()::text AND split_part(name,''/'',1)=auth.uid()::text)';
    EXECUTE 'DROP POLICY IF EXISTS "academy authors delete own assets" ON storage.objects';
    EXECUTE 'CREATE POLICY "academy authors delete own assets" ON storage.objects FOR DELETE TO authenticated USING (COALESCE(owner::text,owner_id)=auth.uid()::text AND public.current_profile_role() IN (''Partner'',''Instructor'',''Administrator''))';
    EXECUTE 'DROP POLICY IF EXISTS "academy author asset updates" ON storage.objects';
    EXECUTE 'CREATE POLICY "academy author asset updates" ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated USING (public.current_profile_role() IN (''Partner'',''Instructor'',''Administrator'')) WITH CHECK (public.current_profile_role() IN (''Partner'',''Instructor'',''Administrator''))';
    EXECUTE 'DROP POLICY IF EXISTS "academy author asset deletes" ON storage.objects';
    EXECUTE 'CREATE POLICY "academy author asset deletes" ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated USING (public.current_profile_role() IN (''Partner'',''Instructor'',''Administrator''))';
    UPDATE storage.buckets SET file_size_limit=209715200,
      allowed_mime_types=ARRAY['video/mp4','video/webm','audio/mpeg','audio/mp4','audio/wav','audio/x-wav','audio/ogg','image/jpeg','image/png','image/webp','text/vtt','text/plain','application/x-subrip']
      WHERE id='media';

  END IF;
END $$;
COMMIT;
