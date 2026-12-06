-- 22_deduplicate_academy_records.sql
--
-- Apply after 21_repair_missing_lesson_media.sql.
--
-- Repeated demo imports created exact duplicate practicals and submissions.
-- The duplicates inflated lab lists, submission counts and grade averages, and
-- allowed two identical cards to appear for one lesson.
--
-- The editor treats a lesson as carrying at most one practical (see
-- DOCUMENTATION.md, "Authoring and review flows"), so this migration:
--   1. Repoints submissions to the surviving lab before removing duplicates.
--   2. Keeps the oldest lab for each lesson and deletes the rest.
--   3. Removes exact duplicate submissions, keeping the oldest row.
--   4. Adds a unique index so a second lab for the same lesson fails at write
--      time rather than reappearing as duplicate dashboard cards.

BEGIN;

-- Repoint submissions from duplicate labs to the retained (lowest-id) lab.
WITH ranked AS (
  SELECT
    id,
    first_value(id) OVER (PARTITION BY lesson_id ORDER BY id) AS keep_id,
    row_number() OVER (PARTITION BY lesson_id ORDER BY id) AS position
  FROM public.labs
)
UPDATE public.submissions AS submission
SET lab_id = ranked.keep_id
FROM ranked
WHERE submission.lab_id = ranked.id
  AND ranked.position > 1;

-- Keep the oldest practical for each lesson.
DELETE FROM public.labs AS lab
USING (
  SELECT id
  FROM (
    SELECT id, row_number() OVER (PARTITION BY lesson_id ORDER BY id) AS position
    FROM public.labs
  ) ranked
  WHERE ranked.position > 1
) duplicate
WHERE lab.id = duplicate.id;

-- Remove exact duplicate submissions: same learner, work item, state, score and
-- submission time. Revisions have a different timestamp and are preserved.
DELETE FROM public.submissions AS submission
USING (
  SELECT id
  FROM (
    SELECT
      id,
      row_number() OVER (
        PARTITION BY user_id, lab_id, assessment_id, status, score, submitted_at
        ORDER BY id
      ) AS position
    FROM public.submissions
  ) ranked
  WHERE ranked.position > 1
) duplicate
WHERE submission.id = duplicate.id;

CREATE UNIQUE INDEX IF NOT EXISTS labs_lesson_id_unique
  ON public.labs (lesson_id);

COMMIT;
