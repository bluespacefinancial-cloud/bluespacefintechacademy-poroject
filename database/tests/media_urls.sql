\set ON_ERROR_STOP on
BEGIN;

DO $$
DECLARE
  target_id bigint;
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.lessons
    WHERE video_url IS NOT NULL
      AND video_url !~* '^(https?://|storage://)'
  ) THEN
    RAISE EXCEPTION 'TEST FAILED: unsupported lesson media URL present';
  END IF;

  SELECT id INTO target_id FROM public.lessons ORDER BY id LIMIT 1;
  IF target_id IS NULL THEN
    RAISE EXCEPTION 'TEST FAILED: no lessons available for the media URL check';
  END IF;

  BEGIN
    UPDATE public.lessons SET video_url = '/videos/not-shipped.mp4' WHERE id = target_id;
    RAISE EXCEPTION 'TEST FAILED: app-local lesson media URL accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END $$;

ROLLBACK;
\echo 'Media URL checks passed: lesson media must be an external URL or a storage reference.'
