-- Wheat and sugarcane: stage gates, weather conditions, one new sign and stage facts
-- from the two national IPM packages.
--
-- RUN AFTER 20261231210000_wheat_sugarcane_stage_knowledge.sql (part 6 adds facts to its rows).
--
-- SOURCES (both PDF files were read in full in this work session)
--   "AESA based IPM - Sugarcane" and "AESA based IPM - Wheat", NIPHM Hyderabad and DPPQS Faridabad,
--   Department of Agriculture and Cooperation, Government of India.
--   Sections used: IV Crop stage-wise IPM, VIII / IX Description of insect pests, IX / X Description of diseases.
--
-- WHAT THIS DOES
--   1. Sugarcane: a stage row for 4 pests that had none (scale insect, white woolly aphid, mealybug,
--      Plassey borer), from the stage under which the package lists them.
--      Whitefly is left without a stage row on purpose: a stage row also hides the cause from the
--      sign cards, and whitefly feeds on leaves, which are there at every stage.
--   2. Wheat: widens 3 stage rows that were narrower than the package prints
--      (shoot fly, pink stem borer, Karnal bunt). Stages are only added, none removed.
--   3. Wheat: weather conditions for flag smut and hill bunt (they had none).
--   4. Sugarcane rust: a second sign (it had only one), with English, Hindi and Marathi card text.
--   5. Stage facts from the packages added to the stage knowledge rows.
--
-- RULES KEPT
--   No dose, product or waiting period. Nothing is deleted. Safe to run twice.
--   The new stage rows are not "required" rows.
--
-- CHAT ANSWERS THIS CAN AFFECT
--   Sugarcane problem questions (which sign cards are shown at each stage), sugarcane rust,
--   wheat shoot fly at seedling stage, wheat pink stem borer at ear stage,
--   and stage care answers for wheat and sugarcane.

BEGIN;

-- 1. SUGARCANE: stage rows from "IV. Crop stage-wise IPM" ------------------------------------------
INSERT INTO public.hypothesis_conditions
  (hypothesis_id, condition_type, condition_key, operator, value_json, is_required, is_discriminator, weight)
SELECT v.hypothesis_id, 'STAGE', 'growth_stage', 'CONTAINS',
       jsonb_build_object('stages', v.stages, 'source_id', '520b85c0-7701-4585-9def-8cc5b2a089ae', 'basis', v.basis),
       false, false, 1.0
FROM (VALUES
  ('SC_SCALE_INSECT',
   '["tillering","vegetative","early_tillering","ratoon","grand_growth","cane_formation","maturity","maturation","ripening","pre_harvest","harvest"]'::jsonb,
   'NIPHM AESA IPM Sugarcane, IV Crop stage-wise IPM: scale insect is listed under Tillering stage and Cane formation stage; detrash at 150th and 210th day. Later stages are kept because no end is printed.'),
  ('SC_WOOLLY_APHID',
   '["tillering","vegetative","early_tillering","ratoon","grand_growth","cane_formation","maturity","maturation","ripening","pre_harvest","harvest"]'::jsonb,
   'NIPHM AESA IPM Sugarcane, IV Crop stage-wise IPM: white woolly aphid is listed under Tillering stage. Later stages are kept because no end is printed.'),
  ('SC_MEALYBUG',
   '["grand_growth","cane_formation","maturity","maturation","ripening","pre_harvest","harvest"]'::jsonb,
   'NIPHM AESA IPM Sugarcane, IV Crop stage-wise IPM: mealybug is listed under Cane formation stage; the insects sit beneath the leaf sheath on the nodes. Later stages are kept because no end is printed.'),
  ('SC_PLASSEY_BORER',
   '["grand_growth","cane_formation","maturity","maturation","ripening","pre_harvest","harvest"]'::jsonb,
   'NIPHM AESA IPM Sugarcane, IV Crop stage-wise IPM: stalk borer, internode borer, pink borer and Plassey borer are listed under Cane formation stage, with releases from the 4th month onwards. Later stages are kept because no end is printed.')
) AS v(hypothesis_id, stages, basis)
WHERE EXISTS (SELECT 1 FROM public.hypothesis_master m WHERE m.hypothesis_id = v.hypothesis_id)
  AND NOT EXISTS (SELECT 1 FROM public.hypothesis_conditions c
                  WHERE c.hypothesis_id = v.hypothesis_id AND c.condition_type = 'STAGE');

-- 2. WHEAT: widen three stage rows (stages are added only) -----------------------------------------
-- Shoot fly. Package: "The maggots bore into the shoot of young plants, a week after germination to
-- about one month". The row had only sowing and CRI, so the cause was left out at seedling stage.
UPDATE public.hypothesis_conditions c
SET value_json = jsonb_set(c.value_json, '{stages}',
      (SELECT jsonb_agg(DISTINCT x) FROM jsonb_array_elements_text(c.value_json->'stages' || '["germination","seedling","cri","tillering"]'::jsonb) AS x))
WHERE c.hypothesis_id = 'WH_SHOOTFLY' AND c.condition_type = 'STAGE'
  AND jsonb_typeof(c.value_json->'stages') = 'array'
  AND NOT (c.value_json->'stages' @> '["germination","seedling","cri","tillering"]'::jsonb);

-- Pink stem borer. Package: eggs on plants two to three weeks old; "dead heart" in the young plant;
-- "At ear head stage white ears are produced". The row had only tillering and jointing.
UPDATE public.hypothesis_conditions c
SET value_json = jsonb_set(c.value_json, '{stages}',
      (SELECT jsonb_agg(DISTINCT x) FROM jsonb_array_elements_text(c.value_json->'stages' || '["seedling","cri","cri_stage","booting","heading","flowering"]'::jsonb) AS x))
WHERE c.hypothesis_id = 'WH_PINK_STEM_BORER' AND c.condition_type = 'STAGE'
  AND jsonb_typeof(c.value_json->'stages') = 'array'
  AND NOT (c.value_json->'stages' @> '["seedling","cri","cri_stage","booting","heading","flowering"]'::jsonb);

-- Karnal bunt. Package: "Symptoms are most readily detected on seed after harvest".
-- The row had only grain filling.
UPDATE public.hypothesis_conditions c
SET value_json = jsonb_set(c.value_json, '{stages}',
      (SELECT jsonb_agg(DISTINCT x) FROM jsonb_array_elements_text(c.value_json->'stages' || '["maturity","harvest"]'::jsonb) AS x))
WHERE c.hypothesis_id = 'WH_KARNAL_BUNT' AND c.condition_type = 'STAGE'
  AND jsonb_typeof(c.value_json->'stages') = 'array'
  AND NOT (c.value_json->'stages' @> '["maturity","harvest"]'::jsonb);

-- 3. WHEAT: weather conditions from "Favourable conditions" ----------------------------------------
INSERT INTO public.hypothesis_conditions
  (hypothesis_id, condition_type, condition_key, operator, value_json, is_required, is_discriminator, weight)
SELECT v.hypothesis_id, 'WEATHER', v.condition_key, v.operator, v.value_json, false, false, 1.0
FROM (VALUES
  ('WH_FLAG_SMUT', 'tmean_c_window7', 'BETWEEN',
   '{"role":"rank","stat":"mean","field":"tmean_c","value":18,"value_max":24,"window_days":7,"source_id":"27fa9941-8247-4758-902d-3e39c8e85c52","basis":"NIPHM AESA IPM Wheat, X Description of diseases, flag smut, favourable conditions: temperature of 18-24 C"}'::jsonb),
  ('WH_FLAG_SMUT', 'rh_pct_window7', 'GTE',
   '{"role":"rank","stat":"mean","field":"rh_pct","value":65,"window_days":7,"source_id":"27fa9941-8247-4758-902d-3e39c8e85c52","basis":"NIPHM AESA IPM Wheat, X Description of diseases, flag smut, favourable conditions: relative humidity 65% and above"}'::jsonb),
  ('WH_HILL_BUNT', 'tmean_c_window7', 'BETWEEN',
   '{"role":"rank","stat":"mean","field":"tmean_c","value":18,"value_max":20,"window_days":7,"source_id":"27fa9941-8247-4758-902d-3e39c8e85c52","basis":"NIPHM AESA IPM Wheat, X Description of diseases, hill bunt, favourable conditions: temperature of 18-20 C, high soil moisture"}'::jsonb)
) AS v(hypothesis_id, condition_key, operator, value_json)
WHERE EXISTS (SELECT 1 FROM public.hypothesis_master m WHERE m.hypothesis_id = v.hypothesis_id)
  AND NOT EXISTS (SELECT 1 FROM public.hypothesis_conditions c
                  WHERE c.hypothesis_id = v.hypothesis_id AND c.condition_type = 'WEATHER' AND c.condition_key = v.condition_key);

-- 4. SUGARCANE RUST: a second sign ------------------------------------------------------------------
-- Package, IX Description of diseases, rust: "small, elongated yellowish spots which are visible on
-- both the surfaces. These spots increase in size, mainly in length, and turn red-brown to brown in
-- color. A narrow, pale yellow-green halo develops around the lesions."
INSERT INTO public.observation_master
  (observation_code, description, is_diagnostic, symptom_category, canonical_group, observation_category,
   affected_plant_part, visible_plant_part, is_active, is_farmer_observable, crop_group, applicable_crop_groups,
   observation_type, semantic_class, polarity, applies_to_stages, can_generate_question)
VALUES
  ('sc_long_yellow_spots_turn_red_brown',
   'Small, long yellowish spots seen on both sides of the sugarcane leaf, which grow in length and turn red-brown to brown with a narrow pale yellow-green border (rust). Source: NIPHM AESA based IPM - Sugarcane, description of diseases.',
   true, 'fungal', '04_disease', 'disease', 'leaf', 'leaf', true, true, 'sugarcane', ARRAY['sugarcane']::text[],
   'SECONDARY', 'disease', 'negative', ARRAY[]::text[], true)
ON CONFLICT (observation_code) DO NOTHING;

INSERT INTO public.observation_translations (observation_code, language_code, display_text, crop_code)
SELECT v.code, v.lang, v.txt, 'sugarcane'
FROM (VALUES
  ('sc_long_yellow_spots_turn_red_brown', 'en', 'Small long yellow spots on both sides of the leaf, turning red-brown'),
  ('sc_long_yellow_spots_turn_red_brown', 'hi', 'पत्ती के दोनों तरफ छोटे लंबे पीले धब्बे, जो बाद में लाल-भूरे हो जाते हैं'),
  ('sc_long_yellow_spots_turn_red_brown', 'mr', 'पानाच्या दोन्ही बाजूंना लहान लांबट पिवळे ठिपके, नंतर लालसर-तपकिरी होतात')
) AS v(code, lang, txt)
WHERE EXISTS (SELECT 1 FROM public.observation_master o WHERE o.observation_code = v.code)
ON CONFLICT (observation_code, language_code) DO NOTHING;

INSERT INTO public.hypothesis_conditions
  (hypothesis_id, condition_type, condition_key, operator, value_json, is_required, is_discriminator, weight)
SELECT 'SC_RUST_COMMON', 'OBSERVATION', 'sc_long_yellow_spots_turn_red_brown', 'CONTAINS',
       jsonb_build_object('code', 'sc_long_yellow_spots_turn_red_brown'), false, false, 1.5
WHERE EXISTS (SELECT 1 FROM public.hypothesis_master m WHERE m.hypothesis_id = 'SC_RUST_COMMON')
  AND EXISTS (SELECT 1 FROM public.observation_master o WHERE o.observation_code = 'sc_long_yellow_spots_turn_red_brown')
  AND NOT EXISTS (SELECT 1 FROM public.hypothesis_conditions c
                  WHERE c.hypothesis_id = 'SC_RUST_COMMON' AND c.condition_type = 'OBSERVATION'
                    AND c.value_json->>'code' = 'sc_long_yellow_spots_turn_red_brown');

-- 5. STAGE FACTS from "IV. Crop stage-wise IPM" ------------------------------------------------------
-- Each fact is added once to the list of its stage row. A row that is not there is skipped.
WITH f(crop, stage, kind, txt) AS (VALUES
  -- sugarcane
  ('sugarcane','land_preparation','critical','Do deep ploughing in summer and leave the land undisturbed for 20 to 25 days.'),
  ('sugarcane','land_preparation','critical','Remove the stubble and debris of the previous crop to keep down termites and white grubs.'),
  ('sugarcane','planting','critical','Select the seed cane from nurseries and discard any sett that shows reddening at the cut ends or at the nodal region.'),
  ('sugarcane','planting','critical','Grow an intercrop to reduce the pest population and to conserve the natural enemies of white woolly aphid.'),
  ('sugarcane','early_growth','critical','The first 30 to 120 days is the critical period of weed competition, so keep the field free of weeds for the first 3 to 4 months.'),
  ('sugarcane','tillering','critical','The first 30 to 120 days is the critical period of weed competition, so keep the field free of weeds for the first 3 to 4 months.'),
  ('sugarcane','tillering','critical','Give a light earthing up three months after planting to keep down early shoot borer and root borer.'),
  ('sugarcane','tillering','critical','Remove and destroy the dead hearts along with the larvae.'),
  ('sugarcane','tillering','pest','Top shoot borer'),
  ('sugarcane','tillering','pest','Root borer'),
  ('sugarcane','tillering','pest','Black bug'),
  ('sugarcane','tillering','pest','Scale insect'),
  ('sugarcane','tillering','pest','White woolly aphid'),
  ('sugarcane','vegetative','critical','Give a light earthing up three months after planting to keep down early shoot borer and root borer.'),
  ('sugarcane','vegetative','critical','Remove and destroy the dead hearts along with the larvae.'),
  ('sugarcane','vegetative','pest','Top shoot borer, black bug, scale insect and white woolly aphid.'),
  ('sugarcane','grand_growth','critical','Remove the dry leaves from the canes and remove water shoots once in a month from the 5th month onwards.'),
  ('sugarcane','grand_growth','critical','Set the borer pheromone traps at spindle level in the 5th month of the crop.'),
  ('sugarcane','grand_growth','critical','Manage water well to avoid lodging, and drain excess water from the field.'),
  ('sugarcane','grand_growth','critical','Remove an affected clump along with its root system when red rot, smut, grassy shoot or wilt is seen.'),
  ('sugarcane','grand_growth','avoid','Late application of nitrogenous fertilizers, which favours pyrilla.'),
  ('sugarcane','grand_growth','pest','Stalk borer'),
  ('sugarcane','grand_growth','pest','Mealybug'),
  ('sugarcane','grand_growth','pest','Whitefly'),
  ('sugarcane','grand_growth','pest','Scale insect'),
  ('sugarcane','grand_growth','disease','Wilt'),
  ('sugarcane','grand_growth','disease','Grassy shoot'),
  ('sugarcane','grand_growth','disease','Leaf scald'),
  ('sugarcane','grand_growth','disease','Mosaic'),
  ('sugarcane','grand_growth','disease','Rust'),
  ('sugarcane','grand_growth','disease','Pokkah boeng'),
  ('sugarcane','harvest','critical','Cut the cane deep, at ground level, and remove late shoots and water shoots.'),
  ('sugarcane','harvest','critical','Harvest a diseased crop as early as possible.'),
  ('sugarcane','post_harvest','critical','Destroy the stubble in a field that had borers or white grub.'),
  ('sugarcane','post_harvest','avoid','Keeping a ratoon of a diseased crop.'),
  ('sugarcane','early_ratoon','critical','In the ratoon crop, mulching with trash reduces shoot borer attack.'),
  ('sugarcane','ratoon','critical','In the ratoon crop, mulching with trash reduces shoot borer attack.'),
  -- wheat
  ('wheat','land_preparation','critical','Do deep ploughing of the field during summer.'),
  ('wheat','land_preparation','critical','Apply only well rotten farmyard manure, to discourage termites.'),
  ('wheat','pre_sowing','critical','Sow on time, because late sowing invites more pests.'),
  ('wheat','pre_sowing','pest','Termites: they damage the crop soon after sowing and sometimes near maturity.'),
  ('wheat','seedling','pest','Shoot fly: maggots bore into the shoot of young plants from a week after germination to about one month, and the central shoot dries up.'),
  ('wheat','tillering','critical','Avoid water stress and standing water in the field.'),
  ('wheat','tillering','critical','Use yellow sticky traps for aphids.'),
  ('wheat','tillering','avoid','Excess nitrogen, which favours rust.'),
  ('wheat','booting','critical','Uproot the plants that show yellowing of the tip of the boot leaf before the ear comes out, because they give smutted ears.'),
  ('wheat','booting','avoid','Excess nitrogen, which favours rust.'),
  ('wheat','heading','pest','American pod borer: the young larva feeds on the leaves and then attacks the ear heads.'),
  ('wheat','heading','pest','Pink stem borer: white ears are produced at ear head stage.'),
  ('wheat','heading','critical','Give a foliar application of the deficient micronutrient when its symptoms are seen.')
),
todo AS (
  SELECT k.id, f.kind, f.txt
  FROM f JOIN public.crop_stage_knowledge k ON k.crop_code = f.crop AND k.growth_stage = f.stage
  WHERE NOT (f.txt = ANY (CASE f.kind WHEN 'critical' THEN coalesce(k.critical_actions, '{}')
                                      WHEN 'avoid'    THEN coalesce(k.avoid_actions, '{}')
                                      WHEN 'pest'     THEN coalesce(k.pest_watch, '{}')
                                      ELSE                 coalesce(k.disease_watch, '{}') END))
),
agg AS (
  SELECT id,
         array_agg(txt) FILTER (WHERE kind = 'critical') AS c,
         array_agg(txt) FILTER (WHERE kind = 'avoid')    AS a,
         array_agg(txt) FILTER (WHERE kind = 'pest')     AS p,
         array_agg(txt) FILTER (WHERE kind = 'disease')  AS d
  FROM todo GROUP BY id
)
UPDATE public.crop_stage_knowledge k
SET critical_actions = coalesce(k.critical_actions, '{}') || coalesce(agg.c, '{}'),
    avoid_actions    = coalesce(k.avoid_actions, '{}')    || coalesce(agg.a, '{}'),
    pest_watch       = coalesce(k.pest_watch, '{}')       || coalesce(agg.p, '{}'),
    disease_watch    = coalesce(k.disease_watch, '{}')    || coalesce(agg.d, '{}'),
    source = CASE WHEN coalesce(k.source, '') LIKE '%NIPHM AESA based IPM%' THEN k.source
                  ELSE concat_ws('; ', nullif(k.source, ''), 'NIPHM AESA based IPM package, IV Crop stage-wise IPM') END,
    updated_at = now()
FROM agg
WHERE k.id = agg.id;

COMMIT;

-- READ-ONLY CHECK. Expected: every row shows OK.
SELECT * FROM (
  SELECT 1 AS n, 'sugarcane stage rows (4 pests)' AS what,
         CASE WHEN count(DISTINCT hypothesis_id) = 4 THEN 'OK' ELSE 'ONLY ' || count(DISTINCT hypothesis_id) END AS status
  FROM public.hypothesis_conditions
  WHERE condition_type = 'STAGE' AND hypothesis_id IN ('SC_SCALE_INSECT','SC_WOOLLY_APHID','SC_MEALYBUG','SC_PLASSEY_BORER')
  UNION ALL
  SELECT 2, 'wheat shoot fly allowed at seedling',
         CASE WHEN bool_or(value_json->'stages' @> '["seedling"]'::jsonb) THEN 'OK' ELSE 'NOT WIDENED' END
  FROM public.hypothesis_conditions WHERE hypothesis_id = 'WH_SHOOTFLY' AND condition_type = 'STAGE'
  UNION ALL
  SELECT 3, 'wheat pink stem borer allowed at heading',
         CASE WHEN bool_or(value_json->'stages' @> '["heading"]'::jsonb) THEN 'OK' ELSE 'NOT WIDENED' END
  FROM public.hypothesis_conditions WHERE hypothesis_id = 'WH_PINK_STEM_BORER' AND condition_type = 'STAGE'
  UNION ALL
  SELECT 4, 'wheat Karnal bunt allowed at harvest',
         CASE WHEN bool_or(value_json->'stages' @> '["harvest"]'::jsonb) THEN 'OK' ELSE 'NOT WIDENED' END
  FROM public.hypothesis_conditions WHERE hypothesis_id = 'WH_KARNAL_BUNT' AND condition_type = 'STAGE'
  UNION ALL
  SELECT 5, 'wheat weather rows (flag smut 2, hill bunt 1)',
         CASE WHEN count(*) >= 3 THEN 'OK' ELSE 'ONLY ' || count(*) END
  FROM public.hypothesis_conditions
  WHERE condition_type = 'WEATHER' AND value_json ? 'role' AND hypothesis_id IN ('WH_FLAG_SMUT','WH_HILL_BUNT')
  UNION ALL
  SELECT 6, 'sugarcane rust second sign with 3 languages',
         CASE WHEN (SELECT count(*) FROM public.observation_translations WHERE observation_code = 'sc_long_yellow_spots_turn_red_brown') = 3
               AND EXISTS (SELECT 1 FROM public.hypothesis_conditions WHERE hypothesis_id = 'SC_RUST_COMMON' AND value_json->>'code' = 'sc_long_yellow_spots_turn_red_brown')
              THEN 'OK' ELSE 'MISSING' END
  UNION ALL
  SELECT 7, 'stage rows that now carry package facts (wheat + sugarcane)',
         CASE WHEN count(*) >= 15 THEN 'OK (' || count(*) || ' rows)' ELSE 'ONLY ' || count(*) || ' - run 20261231210000 first, then this file again' END
  FROM public.crop_stage_knowledge
  WHERE crop_code IN ('wheat','sugarcane') AND source LIKE '%NIPHM AESA based IPM%'
) t ORDER BY n;
