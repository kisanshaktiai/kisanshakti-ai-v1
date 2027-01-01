-- Reference photos: the review step (approve or reject a photo).
--
-- RUN AFTER 20261231230000, 20270101090000 and 20270101100000.
--
-- WHAT THIS ADDS (new objects only; no photo row is changed by running this file)
--   1. View      v_reference_photo_review     photos waiting for review, each with the signs it may show.
--   2. Function  approve_reference_photo(...) approves ONE photo after a person has looked at it.
--   3. Function  reject_reference_photo(...)  rejects ONE photo. The row stays, with the reason.
--
-- WHY A PHOTO MUST BE TIED TO A SIGN
--   A card asks "do you see this sign?". A photo tied only to a disease may show another sign of that
--   disease and mislead the farmer. So approval needs the sign, and the sign must be one that the graph
--   uses for that cause.
--
-- WHO CAN USE THESE: only the database owner and the service role. Not the app, not farmers.
--
-- CHAT ANSWERS THIS CAN AFFECT
--   Only sign cards whose sign has an approved photo with its file in the bucket. No answer, cause, rule or dose.
--
-- Safe to run twice. Ends with a read-only check.

BEGIN;

CREATE OR REPLACE VIEW public.v_reference_photo_review
WITH (security_invoker = true) AS
SELECT p.photo_code,
       p.crop_code,
       p.hypothesis_id,
       m.cause_name_en,
       p.source_page_url        AS open_this_page,
       p.review_note            AS what_to_check,
       p.licence_code,
       (SELECT string_agg(s.code || ' = ' || coalesce(t.display_text, o.description, '(no text)'), E'\n' ORDER BY s.code)
          FROM (SELECT DISTINCT c.value_json->>'code' AS code
                  FROM public.hypothesis_conditions c
                 WHERE c.hypothesis_id = p.hypothesis_id AND c.condition_type = 'OBSERVATION'
                   AND c.value_json->>'code' IS NOT NULL) s
          LEFT JOIN public.observation_master o ON o.observation_code = s.code
          LEFT JOIN public.observation_translations t ON t.observation_code = s.code AND t.language_code = 'en'
       )                        AS signs_to_choose_from
FROM public.symptom_reference_photo p
LEFT JOIN public.hypothesis_master m ON m.hypothesis_id = p.hypothesis_id
WHERE p.is_active AND p.review_status = 'PENDING';

COMMENT ON VIEW public.v_reference_photo_review IS
  'Reference photos waiting for review: the page to open, what to check, and the signs the photo may be tied to.';

CREATE OR REPLACE FUNCTION public.approve_reference_photo(
  p_photo_code       text,
  p_observation_code text,
  p_captions         jsonb  DEFAULT '{}'::jsonb,   -- {"mr": "...", "hi": "...", "en": "..."}; may be empty
  p_growth_stages    text[] DEFAULT '{}'::text[],  -- empty = every stage
  p_storage_path     text   DEFAULT NULL           -- only when the file was uploaded by hand
) RETURNS text
LANGUAGE plpgsql
SET search_path = public
AS $fn$
DECLARE
  v_photo public.symptom_reference_photo%ROWTYPE;
  v_sign  text := lower(btrim(p_observation_code));
  v_bad   text;
BEGIN
  SELECT * INTO v_photo FROM public.symptom_reference_photo WHERE photo_code = lower(btrim(p_photo_code)) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No photo with the code "%".', p_photo_code;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.hypothesis_conditions c
    JOIN public.hypothesis_master m ON m.hypothesis_id = c.hypothesis_id
    WHERE c.condition_type = 'OBSERVATION' AND m.is_active
      AND lower(c.value_json->>'code') = v_sign
      AND CASE WHEN v_photo.hypothesis_id IS NOT NULL THEN m.hypothesis_id = v_photo.hypothesis_id
               ELSE m.crop_code = v_photo.crop_code END
  ) THEN
    RAISE EXCEPTION 'The sign "%" is not used for % in the graph. Choose one from v_reference_photo_review.',
      p_observation_code, coalesce(v_photo.hypothesis_id, v_photo.crop_code);
  END IF;

  SELECT string_agg(s, ', ') INTO v_bad
  FROM unnest(coalesce(p_growth_stages, '{}')) AS s
  WHERE NOT EXISTS (SELECT 1 FROM public.crop_stage_master k
                    WHERE lower(k.crop_code) = v_photo.crop_code AND lower(k.growth_stage) = lower(btrim(s)));
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'These are not growth stages of %: %.', v_photo.crop_code, v_bad;
  END IF;

  INSERT INTO public.symptom_reference_photo_translations (photo_id, language_code, caption)
  SELECT v_photo.id, lower(btrim(e.key)), btrim(e.value)
  FROM jsonb_each_text(coalesce(p_captions, '{}'::jsonb)) e
  WHERE btrim(coalesce(e.value, '')) <> ''
  ON CONFLICT (photo_id, language_code) DO UPDATE SET caption = EXCLUDED.caption;

  UPDATE public.symptom_reference_photo
  SET observation_code = v_sign,
      growth_stages    = (SELECT coalesce(array_agg(lower(btrim(s))), '{}') FROM unnest(coalesce(p_growth_stages, '{}')) s),
      storage_path     = coalesce(nullif(btrim(p_storage_path), ''), storage_path),
      review_status    = 'APPROVED',
      expert_approved  = true,
      reviewed_at      = now(),
      updated_at       = now()
  WHERE id = v_photo.id
  RETURNING * INTO v_photo;

  RETURN CASE
    WHEN v_photo.is_farmer_servable THEN 'Approved. Farmers can see it now.'
    WHEN v_photo.storage_path IS NULL THEN 'Approved. Not shown yet: the file must be copied into the bucket.'
    ELSE 'Approved. Not shown yet: permission_status is ' || v_photo.permission_status || '.'
  END;
END
$fn$;

CREATE OR REPLACE FUNCTION public.reject_reference_photo(p_photo_code text, p_reason text)
RETURNS text
LANGUAGE plpgsql
SET search_path = public
AS $fn$
BEGIN
  IF btrim(coalesce(p_reason, '')) = '' THEN
    RAISE EXCEPTION 'Give a reason.';
  END IF;
  UPDATE public.symptom_reference_photo
  SET review_status = 'REJECTED', expert_approved = false, reviewed_at = now(), updated_at = now(), review_note = btrim(p_reason)
  WHERE photo_code = lower(btrim(p_photo_code));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No photo with the code "%".', p_photo_code;
  END IF;
  RETURN 'Rejected. Farmers will not see it.';
END
$fn$;

REVOKE ALL ON FUNCTION public.approve_reference_photo(text, text, jsonb, text[], text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reject_reference_photo(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_reference_photo(text, text, jsonb, text[], text) TO service_role;
GRANT EXECUTE ON FUNCTION public.reject_reference_photo(text, text) TO service_role;
REVOKE ALL ON public.v_reference_photo_review FROM anon, authenticated;

COMMIT;

-- READ-ONLY CHECK. Expected: rows 1 to 3 show OK. Row 4 is how many photos wait for review.
SELECT * FROM (
  SELECT 1 AS n, 'review view' AS what,
         CASE WHEN to_regclass('public.v_reference_photo_review') IS NOT NULL THEN 'OK' ELSE 'MISSING' END AS status
  UNION ALL
  SELECT 2, 'approve and reject functions',
         CASE WHEN to_regprocedure('public.approve_reference_photo(text,text,jsonb,text[],text)') IS NOT NULL
               AND to_regprocedure('public.reject_reference_photo(text,text)') IS NOT NULL THEN 'OK' ELSE 'MISSING' END
  UNION ALL
  SELECT 3, 'the app cannot approve photos',
         CASE WHEN NOT has_function_privilege('anon', 'public.approve_reference_photo(text,text,jsonb,text[],text)', 'EXECUTE')
               AND NOT has_function_privilege('authenticated', 'public.approve_reference_photo(text,text,jsonb,text[],text)', 'EXECUTE')
              THEN 'OK' ELSE 'WRONG: open to the app' END
  UNION ALL
  SELECT 4, 'photos waiting for review', count(*)::text FROM public.v_reference_photo_review
) t ORDER BY n;
