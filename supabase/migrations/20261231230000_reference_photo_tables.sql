-- Reference photos of pests, diseases and deficiency signs, for every crop.
--
-- WHY
--   A farmer recognises a picture faster than a sentence. A real photo on a sign card
--   ("do you see this?") gives the graph better evidence. The photo never decides; the graph decides.
--
-- WHAT THIS ADDS (new objects only; nothing existing is changed or deleted)
--   1. Table  symptom_reference_photo               one row per photo, tied to a sign and/or a cause,
--                                                   a crop, growth stages and a plant part.
--   2. Table  symptom_reference_photo_translations  the caption in each language.
--   3. View   v_reference_photo_wanted              the collection list: every sign that an active
--                                                   cause uses, and whether it already has a photo.
--   4. Storage bucket  reference-photos             where the image files are kept.
--
-- This is separate from the crop_photo_* tables. Those hold photos that farmers upload.
-- These tables hold approved teaching photos that we show to the farmer.
--
-- SAFETY RULES BUILT INTO THE TABLE
--   A photo is shown to a farmer only when ALL of these are true (column is_farmer_servable):
--     the image file is there, an agronomist approved it, the right to use it is recorded,
--     and the row is active.
--   No real person's name goes in credit_text; write the institute. Authors live in knowledge_sources.
--
-- NO PHOTO ROWS ARE INSERTED HERE. The photos need permission first (see permission_status).
-- Safe to run twice. Ends with a read-only check.
--
-- CHAT ANSWERS THIS CAN AFFECT: none yet. The chat code does not read these tables until the
-- sign-card code is updated in a later step.

BEGIN;

-- 1. the photo ------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.symptom_reference_photo (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  photo_code          text NOT NULL UNIQUE,          -- stable name, lower case, e.g. sugarcane_red_rot_split_cane_01
  crop_code           text NOT NULL REFERENCES public.crop_code_registry(code),
  observation_code    text REFERENCES public.observation_master(observation_code),   -- the sign the photo shows
  hypothesis_id       text REFERENCES public.hypothesis_master(hypothesis_id),       -- the cause the photo shows
  growth_stages       text[] NOT NULL DEFAULT '{}',  -- stage names from crop_stage_master; empty = every stage
  plant_part          text,                          -- leaf, stem, root, ear, cane, whole_plant ...
  shot_role           text NOT NULL DEFAULT 'close_up',
  compare_group       text,                          -- photos with the same value are shown side by side (look-alike causes)
  storage_bucket      text NOT NULL DEFAULT 'reference-photos',
  storage_path        text,                          -- path of the file inside the bucket; empty until the photo is collected
  image_width_px      integer,
  image_height_px     integer,
  source_id           uuid REFERENCES public.knowledge_sources(id),
  source_page_ref     text,                          -- page or figure number in the source
  credit_text         text,                          -- institute to credit; never a person's name
  licence_code        text,                          -- e.g. CC-BY-4.0, GODL-India, WRITTEN_PERMISSION, OWN
  permission_status   text NOT NULL DEFAULT 'NEEDED',
  permission_ref      text,                          -- letter number or link that proves the permission
  review_status       text NOT NULL DEFAULT 'PENDING',
  expert_approved     boolean NOT NULL DEFAULT false,
  reviewed_at         timestamptz,
  review_note         text,
  priority            integer NOT NULL DEFAULT 100,  -- lower number is shown first
  is_active           boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  is_farmer_servable  boolean GENERATED ALWAYS AS (
        is_active
    AND expert_approved
    AND review_status = 'APPROVED'
    AND permission_status IN ('GRANTED', 'OWN_PHOTO', 'OPEN_LICENCE')
    AND storage_path IS NOT NULL AND btrim(storage_path) <> ''
  ) STORED,
  CONSTRAINT symptom_reference_photo_code_format_chk
    CHECK (photo_code = lower(btrim(photo_code)) AND photo_code !~ '\s'),
  CONSTRAINT symptom_reference_photo_target_chk
    CHECK (observation_code IS NOT NULL OR hypothesis_id IS NOT NULL),
  CONSTRAINT symptom_reference_photo_shot_role_chk
    CHECK (shot_role IN ('close_up', 'whole_plant', 'field_view', 'pest_itself', 'early_sign', 'late_sign', 'healthy_compare')),
  CONSTRAINT symptom_reference_photo_permission_chk
    CHECK (permission_status IN ('NEEDED', 'REQUESTED', 'GRANTED', 'OWN_PHOTO', 'OPEN_LICENCE', 'REFUSED')),
  CONSTRAINT symptom_reference_photo_review_chk
    CHECK (review_status IN ('PENDING', 'APPROVED', 'REJECTED')),
  CONSTRAINT symptom_reference_photo_approved_has_date_chk
    CHECK (NOT expert_approved OR reviewed_at IS NOT NULL)
);

COMMENT ON TABLE public.symptom_reference_photo IS
  'Approved teaching photos of pest, disease and deficiency signs, per crop and growth stage. Shown on sign cards to help the farmer answer. The photo never decides a diagnosis. Farmer uploads are in crop_photo_* tables, not here.';
COMMENT ON COLUMN public.symptom_reference_photo.is_farmer_servable IS
  'True only when the file is there, an agronomist approved it, the right to use it is recorded and the row is active. The app must read only rows where this is true.';
COMMENT ON COLUMN public.symptom_reference_photo.credit_text IS
  'The institute to credit. Never a real person''s name.';

CREATE INDEX IF NOT EXISTS symptom_reference_photo_sign_idx
  ON public.symptom_reference_photo (crop_code, observation_code) WHERE is_farmer_servable;
CREATE INDEX IF NOT EXISTS symptom_reference_photo_cause_idx
  ON public.symptom_reference_photo (hypothesis_id) WHERE is_farmer_servable;

-- 2. the caption, per language ----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.symptom_reference_photo_translations (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  photo_id       uuid NOT NULL REFERENCES public.symptom_reference_photo(id),
  language_code  text NOT NULL,
  caption        text NOT NULL,                      -- what the farmer should look at in the photo; no dose, no product
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (photo_id, language_code),
  CONSTRAINT symptom_reference_photo_translations_caption_chk CHECK (btrim(caption) <> '')
);

COMMENT ON TABLE public.symptom_reference_photo_translations IS
  'Caption of a reference photo in each language. Says what to look at. Never a dose or a product.';

-- 3. who can read ---------------------------------------------------------------------------------
-- Everyone can read a photo that is ready for farmers. Nobody but the service role can write.
ALTER TABLE public.symptom_reference_photo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.symptom_reference_photo_translations ENABLE ROW LEVEL SECURITY;

DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                 AND tablename = 'symptom_reference_photo' AND policyname = 'Read farmer-ready reference photos') THEN
    CREATE POLICY "Read farmer-ready reference photos" ON public.symptom_reference_photo
      FOR SELECT USING (is_farmer_servable);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
                 AND tablename = 'symptom_reference_photo_translations' AND policyname = 'Read captions of farmer-ready reference photos') THEN
    CREATE POLICY "Read captions of farmer-ready reference photos" ON public.symptom_reference_photo_translations
      FOR SELECT USING (EXISTS (SELECT 1 FROM public.symptom_reference_photo p
                                WHERE p.id = photo_id AND p.is_farmer_servable));
  END IF;
END
$do$;

-- 4. where the files are kept ---------------------------------------------------------------------
-- A public bucket, like product-images: the photos are teaching material, not private data.
INSERT INTO storage.buckets (id, name, public)
VALUES ('reference-photos', 'reference-photos', true)
ON CONFLICT (id) DO NOTHING;

-- 5. the collection list --------------------------------------------------------------------------
-- One line per crop and sign that an active cause uses. Works for every crop.
-- photos_ready = 0 means a photo is still wanted for that sign.
CREATE OR REPLACE VIEW public.v_reference_photo_wanted
WITH (security_invoker = true) AS
WITH used AS (
  SELECT m.crop_code,
         c.value_json->>'code'                          AS observation_code,
         count(DISTINCT m.hypothesis_id)                AS causes_using_sign,
         bool_or(coalesce(c.is_required, false))        AS is_required_sign,
         string_agg(DISTINCT m.cause_name_en, ', ' ORDER BY m.cause_name_en) AS causes
  FROM public.hypothesis_conditions c
  JOIN public.hypothesis_master m ON m.hypothesis_id = c.hypothesis_id
  WHERE c.condition_type = 'OBSERVATION'
    AND m.is_active
    AND m.crop_code IS NOT NULL
    AND c.value_json->>'code' IS NOT NULL
  GROUP BY m.crop_code, c.value_json->>'code'
)
SELECT u.crop_code,
       u.observation_code,
       coalesce(t.display_text, o.description)          AS sign_text_en,
       o.affected_plant_part                            AS plant_part,
       u.causes_using_sign,
       u.is_required_sign,
       u.causes,
       (SELECT count(*) FROM public.symptom_reference_photo p
         WHERE p.crop_code = u.crop_code AND p.observation_code = u.observation_code AND p.is_farmer_servable) AS photos_ready,
       (SELECT count(*) FROM public.symptom_reference_photo p
         WHERE p.crop_code = u.crop_code AND p.observation_code = u.observation_code AND NOT p.is_farmer_servable
           AND p.is_active AND p.review_status <> 'REJECTED' AND p.permission_status <> 'REFUSED')            AS photos_in_progress
FROM used u
LEFT JOIN public.observation_master o ON o.observation_code = u.observation_code
LEFT JOIN public.observation_translations t ON t.observation_code = u.observation_code AND t.language_code = 'en';

COMMENT ON VIEW public.v_reference_photo_wanted IS
  'Photo collection list: every sign used by an active cause, per crop, with how many farmer-ready photos it has. photos_ready = 0 means a photo is still wanted.';

COMMIT;

-- READ-ONLY CHECK. Expected: rows 1 to 5 show OK. Rows 6 and 7 are the size of the collection list.
SELECT * FROM (
  SELECT 1 AS n, 'photo table' AS what,
         CASE WHEN to_regclass('public.symptom_reference_photo') IS NOT NULL THEN 'OK' ELSE 'MISSING' END AS status
  UNION ALL
  SELECT 2, 'caption table',
         CASE WHEN to_regclass('public.symptom_reference_photo_translations') IS NOT NULL THEN 'OK' ELSE 'MISSING' END
  UNION ALL
  SELECT 3, 'row security on, with a read rule on both tables',
         CASE WHEN (SELECT bool_and(relrowsecurity) FROM pg_class WHERE oid IN ('public.symptom_reference_photo'::regclass, 'public.symptom_reference_photo_translations'::regclass))
               AND (SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename IN ('symptom_reference_photo', 'symptom_reference_photo_translations')) = 2
              THEN 'OK' ELSE 'CHECK POLICIES' END
  UNION ALL
  SELECT 4, 'storage bucket reference-photos',
         CASE WHEN EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'reference-photos') THEN 'OK' ELSE 'MISSING' END
  UNION ALL
  SELECT 5, 'photos that are farmer-ready without approval or permission (must be 0)',
         CASE WHEN count(*) = 0 THEN 'OK' ELSE 'WRONG: ' || count(*) END
  FROM public.symptom_reference_photo
  WHERE is_farmer_servable AND (NOT expert_approved OR permission_status NOT IN ('GRANTED', 'OWN_PHOTO', 'OPEN_LICENCE'))
  UNION ALL
  SELECT 6, 'signs waiting for a photo: wheat',
         count(*)::text FROM public.v_reference_photo_wanted WHERE crop_code = 'wheat' AND photos_ready = 0
  UNION ALL
  SELECT 7, 'signs waiting for a photo: sugarcane',
         count(*)::text FROM public.v_reference_photo_wanted WHERE crop_code = 'sugarcane' AND photos_ready = 0
) t ORDER BY n;
