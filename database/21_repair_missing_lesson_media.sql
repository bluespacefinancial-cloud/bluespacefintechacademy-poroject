-- 21_repair_missing_lesson_media.sql
--
-- Apply after 20_private_media_and_learning_scope.sql.
--
-- Demo rows historically pointed at `/videos/*.mp4` files that were never
-- shipped with the client. The browser received the SPA fallback HTML instead
-- of a video, which surfaced as a misleading "check your connection" error.
--
-- Course media must be either:
--   * an external provider URL (YouTube/Vimeo/etc.), or
--   * a `storage://bucket/path` reference resolved to a short-lived signed URL
--     by the client (see docs/adr/0002-private-media-signed-urls.md).
--
-- This migration repairs the known demo references, clears any remaining
-- unsupported values, and adds a constraint so a new broken path fails at
-- write time instead of at playback time.

BEGIN;

-- Repair the known demo lessons using existing academy YouTube references.
UPDATE public.lessons
SET video_url = CASE video_url
      WHEN '/videos/intro-fintech.mp4' THEN 'https://www.youtube.com/watch?v=hzr9WOu2BDk'
      WHEN '/videos/money-movement.mp4' THEN 'https://www.youtube.com/watch?v=7MXV7RfNtv0'
      WHEN '/videos/fincore-ledger.mp4' THEN 'https://www.youtube.com/watch?v=Bf0I3XEbPrw'
      WHEN '/videos/faas-api-design.mp4' THEN 'https://www.youtube.com/watch?v=B_PQUmRUxfU'
      ELSE NULL
    END,
    updated_at = now()
WHERE video_url LIKE '/videos/%';

-- Normalize whitespace and empty strings before validating the constraint.
UPDATE public.lessons
SET video_url = btrim(video_url),
    updated_at = now()
WHERE video_url IS NOT NULL
  AND video_url <> btrim(video_url);

UPDATE public.lessons
SET video_url = NULL,
    updated_at = now()
WHERE video_url IS NOT NULL
  AND btrim(video_url) = '';

-- Anything else that is not a supported source cannot be played safely.
UPDATE public.lessons
SET video_url = NULL,
    updated_at = now()
WHERE video_url IS NOT NULL
  AND video_url !~* '^(https?://|storage://)';

-- `media_provider` was added in update 06. The linked demo project may still be
-- behind that migration, so only touch the column when it exists.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'lessons'
      AND column_name = 'media_provider'
  ) THEN
    EXECUTE $sql$
      UPDATE public.lessons
      SET media_provider = 'youtube'
      WHERE video_url ~* '^https?://(www\.)?(youtube\.com|youtu\.be)/'
        AND media_provider <> 'youtube'
    $sql$;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'lessons_video_url_scheme_check'
      AND conrelid = 'public.lessons'::regclass
  ) THEN
    ALTER TABLE public.lessons
      ADD CONSTRAINT lessons_video_url_scheme_check
      CHECK (video_url IS NULL OR video_url ~* '^(https?://|storage://)') NOT VALID;
  END IF;
END $$;

ALTER TABLE public.lessons VALIDATE CONSTRAINT lessons_video_url_scheme_check;

COMMIT;
