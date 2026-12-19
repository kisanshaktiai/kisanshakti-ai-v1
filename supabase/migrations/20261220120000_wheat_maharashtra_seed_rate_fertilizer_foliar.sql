-- Wheat, Maharashtra: seed rate, nitrogen split, late-sown and rainfed doses, foliar NPK sprays.
-- Source for every value: MPKV Krishi Darshani 2026, wheat chapter, printed pages 47-48
-- (registry code MPKV_KRISHI_DARSHANI_2026), read from the page images on 2026-12-20.
--
-- LIVE EFFECT on wheat schedules generated after this is run (existing schedules do not change):
--   * a seed quantity appears (there was none);
--   * the nitrogen top dressing becomes ONE dose on day 21 (it was two doses, on days 18 and 25);
--   * two foliar spray cards appear, on days 55 and 70.
-- The late-sown and rainfed dose rows are stored as 'pending', so the generator does not use them
-- yet: it cannot tell a late or rainfed field from a timely irrigated one until that is wired.
--
-- Safe to run twice. No DROP, no DELETE.
-- Rollback (no delete):
--   UPDATE public.crop_seed_rate_standard SET is_active = false
--    WHERE crop_code = 'wheat' AND region_code = 'IN-MH';
--   UPDATE public.decision_rules SET is_active = false
--    WHERE rule_id LIKE 'WHEAT_NUTR_FOLIAR_NPK_19_19_19_%';
--   UPDATE public.fertilizer_recommendation_master
--      SET split_schedule = '[{"stage":"sowing","nutrient":"N","percent":50},{"stage":"sowing","nutrient":"P2O5","percent":100},{"stage":"sowing","nutrient":"K2O","percent":100},{"stage":"cri","nutrient":"N","percent":25},{"stage":"tillering","nutrient":"N","percent":25}]',
--          source = 'MPKV Rahuri + ICAR-IIWBR 120:60:40; N 50/25/25',
--          authority = 'MPKV Rahuri + ICAR-IIWBR', publication_year = 2024
--    WHERE crop_code = 'wheat' AND region_code = 'IN-MH' AND cultivation_context = 'irrigated';

-- 1. Seed rate, irrigated timely sowing: 100-125 kg/ha = 40.47-50.59 kg/acre (1 ha = 2.471 acre).
INSERT INTO public.crop_seed_rate_standard
  (crop_code, cultivation_method, seed_rate_variety_type, region_code,
   seed_rate_kg_per_ha_min, seed_rate_kg_per_ha_max, seed_rate_kg_per_acre_min, seed_rate_kg_per_acre_max,
   seed_rate_basis_code, seed_rate_rationale, source, evidence_tier, review_status, is_active)
SELECT 'wheat', 'direct_seeded', NULL, 'IN-MH',
       100.0, 125.0, 40.47, 50.59,
       'FIELD_LINE_SOWN',
       'Irrigated wheat sown on time, drilled in rows 20 cm apart: 100-125 kg/ha, to reach 20-22 lakh plants per hectare. The same page gives 125-150 kg/ha for late sowing (rows 18 cm apart) and 75-100 kg/ha for wheat grown with protective irrigation.',
       'MPKV Krishi Darshani 2026, wheat chapter, printed page 47 (seed and sowing paragraphs)',
       'C_documented_source', 'approved', true
WHERE NOT EXISTS (
  SELECT 1 FROM public.crop_seed_rate_standard
   WHERE crop_code = 'wheat' AND cultivation_method = 'direct_seeded'
     AND seed_rate_variety_type IS NULL AND region_code = 'IN-MH');

-- 2. Irrigated timely dose 120:60:40 stays. Nitrogen: half at sowing, half 21 days after sowing
--    (the source prints, per acre, urea 52 kg at sowing + 52 kg 21 days after sowing).
UPDATE public.fertilizer_recommendation_master
   SET split_schedule = '[{"stage":"sowing","nutrient":"N","percent":50},{"stage":"sowing","nutrient":"P2O5","percent":100},{"stage":"sowing","nutrient":"K2O","percent":100},{"stage":"cri","nutrient":"N","percent":50,"das":21}]',
       source = 'MPKV Krishi Darshani 2026, wheat chapter, printed page 48, fertilizer table row 1: irrigated timely sowing 48:24:16 kg N:P2O5:K2O per acre (120:60:40 per hectare); half the nitrogen at sowing, half 21 days after sowing',
       authority = 'MPKV Rahuri',
       publication_year = 2026
 WHERE crop_code = 'wheat' AND region_code = 'IN-MH' AND cultivation_context = 'irrigated'
   AND n_kg_ha = 120 AND p2o5_kg_ha = 60 AND k2o_kg_ha = 40
   AND split_schedule::jsonb @> '[{"stage":"tillering","nutrient":"N","percent":25}]'::jsonb;

-- 3. Late-sown and rainfed doses, stored as 'pending' (not used until the context is wired).
INSERT INTO public.fertilizer_recommendation_master
  (crop_code, region_code, soil_fertility_class, n_kg_ha, p2o5_kg_ha, k2o_kg_ha, split_schedule,
   cultivation_context, source, authority, publication_year, derivation, confidence, review_status)
VALUES
  ('wheat', 'IN-MH', 'medium', 90, 60, 40,
   '[{"stage":"sowing","nutrient":"N","percent":50},{"stage":"sowing","nutrient":"P2O5","percent":100},{"stage":"sowing","nutrient":"K2O","percent":100},{"stage":"cri","nutrient":"N","percent":50,"das":21}]',
   'irrigated late sown',
   'MPKV Krishi Darshani 2026, wheat chapter, printed page 48, fertilizer table row 2: irrigated late sowing 36:24:16 kg per acre (90:60:40 per hectare); half the nitrogen at sowing, half 21 days after sowing. Agrees with MPKV wheat recommendation sheet 2020, recommendation 18.',
   'MPKV Rahuri', 2026, 'sau_pop_authenticated', 0.9, 'pending'),
  ('wheat', 'IN-MH', 'medium', 40, 20, 0,
   '[{"stage":"sowing","nutrient":"N","percent":100},{"stage":"sowing","nutrient":"P2O5","percent":100}]',
   'rainfed',
   'MPKV Krishi Darshani 2026, wheat chapter, printed page 48, fertilizer table row 3: rainfed sowing 16:08:00 kg per acre (40:20:00 per hectare), all at sowing.',
   'MPKV Rahuri', 2026, 'sau_pop_authenticated', 0.9, 'pending')
ON CONFLICT (crop_code, region_code, soil_fertility_class, cultivation_context) DO NOTHING;

-- 4. Foliar NPK sprays at 55 and 70 days after sowing (scheduled operations).
INSERT INTO public.decision_rules
  (rule_id, crop_group, crop_code, region_code, category, canonical_group, condition_code, stage_applicable, growth_stage,
   crop_age_days_min, crop_age_days_max, action_type, input_class, priority, trigger_class, requires_field_action,
   action_text, cause, reason_text, conditions_json, scientific_source, icar_package_ref,
   season_applicable, cultivation_method_applicable, scope, rule_intent, response_severity,
   phi_status, confidence_score, data_authority_rank, expert_approved)
SELECT v.rule_id, 'cereals', 'wheat', 'IN-MH', 'nutrition', '05_nutrition', 'fertilizer_schedule', v.stage_applicable, v.growth_stage,
       v.age, v.age, 'recommend', 'nutrient_synthetic', 3, 'CONTEXT_SCHEDULE', true,
       v.action_text,
       'Irrigated wheat given the recommended fertilizer dose yields more when it also gets two foliar NPK sprays.',
       v.reason_text, v.conditions_json,
       'MPKV Krishi Darshani 2026, wheat chapter, printed page 48, paragraph below the fertilizer table',
       'MPKV_KRISHI_DARSHANI_2026',
       ARRAY['rabi'], ARRAY['direct_seeded'], 'global', 'recommendation', 'advisory',
       'PHI_NOT_APPLICABLE', 0.9, 90, false
FROM (VALUES
  ('WHEAT_NUTR_FOLIAR_NPK_19_19_19_DAY55_MPKV_001', ARRAY['jointing'], 'jointing', 55,
   'Spray 19:19:19 water-soluble fertilizer on the wheat now, 55 days after sowing: 200 g in 10 litres of water.',
   'The source recommends, for irrigated wheat in Maharashtra, the recommended fertilizer dose plus a 19:19:19 spray at 55 and at 70 days after sowing. This is the first spray.',
   '{"crop_code":"wheat","season":"rabi","operation":"foliar_spray","product":"19:19:19 water-soluble fertilizer","concentration":"200 g per 10 litres of water","number":1,"day_as_printed":55,"applies_when":"irrigated wheat"}'::jsonb),
  ('WHEAT_NUTR_FOLIAR_NPK_19_19_19_DAY70_MPKV_001', ARRAY['booting'], 'booting', 70,
   'Spray 19:19:19 water-soluble fertilizer on the wheat again now, 70 days after sowing: 200 g in 10 litres of water.',
   'The source recommends, for irrigated wheat in Maharashtra, the recommended fertilizer dose plus a 19:19:19 spray at 55 and at 70 days after sowing. This is the second spray.',
   '{"crop_code":"wheat","season":"rabi","operation":"foliar_spray","product":"19:19:19 water-soluble fertilizer","concentration":"200 g per 10 litres of water","number":2,"day_as_printed":70,"applies_when":"irrigated wheat"}'::jsonb)
) AS v(rule_id, stage_applicable, growth_stage, age, action_text, reason_text, conditions_json)
WHERE NOT EXISTS (SELECT 1 FROM public.decision_rules d WHERE d.rule_id = v.rule_id);
