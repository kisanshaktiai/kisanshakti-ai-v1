-- 2026-12-31 — Wheat: iron deficiency as a cause in the graph, with the sign that separates it.
--
-- WHY
--   Live turn of 31 Dec 2026 (wheat, 14 days, Maharashtra): the farmer said "yellow lines on the leaves", then
--   ticked "yellowing between the veins, veins stay green". The graph had only two causes for these signs:
--   yellow rust (rightly out: not a Maharashtra disease, and too early) and manganese deficiency (needs
--   grey-tan dead spots, which he did not see). Nothing was left, so the reply was "send a photo".
--   Wheat had no iron-deficiency cause at all, although the MPKV book itself gives iron advice for wheat.
--
-- SOURCES (read on 31 Dec 2026)
--   S1  TNAU Agritech Portal, Mineral Nutrition, "Generalized Visual Leaf and Plant Nutrient Element Deficiency
--       and Excess Symptoms": "Iron (Fe) Deficiency: Interveinal chlorosis will occur on the emerging and young
--       leaves with eventual bleaching of the new growth. When severe, the entire plant may be light green in
--       color."  https://agritech.tnau.ac.in/agriculture/agri_min_nutri_def_symptoms.html
--   S2  MPKV Krishi Darshani 2026, printed page 48: wheat on iron-deficient soil (ferrous sulphate at sowing,
--       iron EDTA 0.2 percent spray at 40-45 and 60-65 days). This is rule WHEAT_MICRO_MPKV2026_001 of the
--       Krishi Darshani SQL. No dose is written in this file.
--
-- WHAT IT DOES (adds only; changes and deletes nothing)
--   1. one new sign for wheat, with English, Hindi and Marathi card text
--   2. one new cause WH_IRON_DEFICIENCY
--   3. its signs: the new sign (required) and "yellow stripes on leaves" (supporting, same weight as manganese)
--   4. the link to rule WHEAT_MICRO_MPKV2026_001, only when that rule is in the database
--
-- AFFECTS: wheat chats about yellow leaves. Safe to run twice. Ends with a read-only check.

-- 1. the sign
INSERT INTO public.observation_master
  (observation_code, description, is_diagnostic, symptom_category, canonical_group, observation_category,
   affected_plant_part, visible_plant_part, is_active, is_farmer_observable, crop_group, applicable_crop_groups,
   observation_type, semantic_class, polarity, applies_to_stages, can_generate_question)
VALUES
  ('wheat_newest_leaves_yellow_then_pale',
   'Newest (emerging and young) leaves turn yellow between the veins and later become pale or whitish, while older leaves stay green (iron deficiency). Source: TNAU Agritech Portal, Mineral Nutrition, deficiency symptoms table.',
   true, 'nutrient', '05_nutrient', 'nutrient', 'leaf', 'leaf', true, true, 'wheat', ARRAY['wheat']::text[],
   'PRIMARY', 'nutrient', 'negative', ARRAY[]::text[], true)
ON CONFLICT (observation_code) DO NOTHING;

INSERT INTO public.observation_translations (observation_code, language_code, display_text, crop_code)
VALUES
  ('wheat_newest_leaves_yellow_then_pale', 'en', 'Newest leaves yellow between the veins, later pale or whitish', 'wheat'),
  ('wheat_newest_leaves_yellow_then_pale', 'hi', 'सबसे नई पत्तियाँ नसों के बीच पीली, बाद में फीकी या सफेद', 'wheat'),
  ('wheat_newest_leaves_yellow_then_pale', 'mr', 'सर्वात नवीन पाने शिरांच्या मधे पिवळी, नंतर फिकट किंवा पांढरट', 'wheat')
ON CONFLICT (observation_code, language_code) DO NOTHING;

-- 2. the cause
INSERT INTO public.hypothesis_master
  (hypothesis_id, crop_group, crop_code, hypothesis_type, canonical_group, cause_name_en, cause_name_mr, cause_name_hi,
   biological_basis, severity_model, is_active)
VALUES
  ('WH_IRON_DEFICIENCY', 'wheat', 'wheat', 'DEFICIENCY', '05_nutrition', 'Iron Deficiency', 'लोह कमतरता', 'लौह (आयरन) की कमी',
   'In iron deficiency the emerging and young leaves turn yellow between the veins, and the new growth later becomes pale. When it is severe, the whole plant may look light green.',
   'SIMPLE', true)
ON CONFLICT (hypothesis_id) DO NOTHING;

-- 3. its signs
INSERT INTO public.hypothesis_conditions
  (hypothesis_id, condition_type, condition_key, operator, value_json, is_required, is_discriminator, weight)
SELECT v.hypothesis_id, 'OBSERVATION', v.code, 'CONTAINS', jsonb_build_object('code', v.code), v.is_required, false, v.weight
FROM (VALUES
  ('WH_IRON_DEFICIENCY', 'wheat_newest_leaves_yellow_then_pale', true,  0.9::numeric),
  ('WH_IRON_DEFICIENCY', 'yellow_stripes_on_leaves',             false, 0.4::numeric)
) AS v(hypothesis_id, code, is_required, weight)
WHERE NOT EXISTS (
  SELECT 1 FROM public.hypothesis_conditions c
  WHERE c.hypothesis_id = v.hypothesis_id AND c.condition_type = 'OBSERVATION' AND c.condition_key = v.code
);

-- 4. the rule link (only when the Krishi Darshani rule is there)
INSERT INTO public.hypothesis_rule_mapping (hypothesis_id, rule_id, priority, context_notes, link_role)
SELECT 'WH_IRON_DEFICIENCY', r.rule_id, 1, 'MPKV Krishi Darshani 2026, printed page 48: wheat on iron-deficient soil', 'treatment'
FROM public.decision_rules r
WHERE r.rule_id = 'WHEAT_MICRO_MPKV2026_001'
ON CONFLICT (hypothesis_id, rule_id) DO NOTHING;

-- read-only check
SELECT 1 AS n, 'new sign with 3 card texts' AS check_name,
       (SELECT count(*) FROM public.observation_translations WHERE observation_code = 'wheat_newest_leaves_yellow_then_pale')::text AS found, '3' AS expected
UNION ALL SELECT 2, 'cause WH_IRON_DEFICIENCY active',
       (SELECT count(*) FROM public.hypothesis_master WHERE hypothesis_id = 'WH_IRON_DEFICIENCY' AND is_active)::text, '1'
UNION ALL SELECT 3, 'signs of the cause (1 required)',
       (SELECT count(*)::text || ' signs, ' || count(*) FILTER (WHERE is_required)::text || ' required' FROM public.hypothesis_conditions WHERE hypothesis_id = 'WH_IRON_DEFICIENCY' AND condition_type = 'OBSERVATION'), '2 signs, 1 required'
UNION ALL SELECT 4, 'rule link (0 until the Krishi Darshani SQL is run, then run this file again)',
       (SELECT count(*) FROM public.hypothesis_rule_mapping WHERE hypothesis_id = 'WH_IRON_DEFICIENCY')::text, '1'
ORDER BY n;
