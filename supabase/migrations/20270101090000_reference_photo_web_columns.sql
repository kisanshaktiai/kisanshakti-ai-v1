-- Reference photos: columns for a photo that comes from the web.
--
-- RUN AFTER 20261231230000_reference_photo_tables.sql.
--
-- WHY
--   Base photos will come from the web. A web photo may be reused only when its licence allows it
--   (public domain, CC0, CC BY, CC BY-SA). So each row must keep the address of the original file,
--   the page that states the licence, the licence address and the credit line the licence asks for.
--
-- WHAT THIS DOES
--   Adds four columns to symptom_reference_photo, and one rule: a web photo cannot become
--   farmer-ready (approved) unless its licence and its page address are filled.
--   No photo rows are added here.
--
-- THE CREDIT LINE
--   CC BY and CC BY-SA require that the photographer is credited. The name in attribution_text is
--   there only for that legal credit under the photo. It is not rule data.
--
-- Safe to run twice. Nothing is deleted. Ends with a read-only check.

BEGIN;

ALTER TABLE public.symptom_reference_photo ADD COLUMN IF NOT EXISTS source_image_url  text;
ALTER TABLE public.symptom_reference_photo ADD COLUMN IF NOT EXISTS source_page_url   text;
ALTER TABLE public.symptom_reference_photo ADD COLUMN IF NOT EXISTS licence_url       text;
ALTER TABLE public.symptom_reference_photo ADD COLUMN IF NOT EXISTS attribution_text  text;

COMMENT ON COLUMN public.symptom_reference_photo.source_image_url IS
  'Address of the original file on the web. The app never shows this address; it shows the copy in the bucket (storage_path).';
COMMENT ON COLUMN public.symptom_reference_photo.attribution_text IS
  'The credit line the licence requires under the photo (author, source, licence). Used only as the photo credit.';

DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'symptom_reference_photo_web_licence_chk') THEN
    ALTER TABLE public.symptom_reference_photo ADD CONSTRAINT symptom_reference_photo_web_licence_chk
      CHECK (NOT expert_approved OR source_image_url IS NULL
             OR (licence_code IS NOT NULL AND btrim(licence_code) <> '' AND source_page_url IS NOT NULL AND btrim(source_page_url) <> ''));
  END IF;
END
$do$;

COMMIT;

-- READ-ONLY CHECK. Expected: both rows show OK.
SELECT * FROM (
  SELECT 1 AS n, 'four web columns' AS what,
         CASE WHEN count(*) = 4 THEN 'OK' ELSE 'ONLY ' || count(*) END AS status
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'symptom_reference_photo'
    AND column_name IN ('source_image_url', 'source_page_url', 'licence_url', 'attribution_text')
  UNION ALL
  SELECT 2, 'rule: approved web photo needs licence and page',
         CASE WHEN EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'symptom_reference_photo_web_licence_chk') THEN 'OK' ELSE 'MISSING' END
) t ORDER BY n;
