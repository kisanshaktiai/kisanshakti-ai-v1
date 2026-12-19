-- Rabi jowar: three live values moved to the MPKV Krishi Darshani 2026 values
-- (rabi jowar chapter, printed pages 41-42; registry code MPKV_KRISHI_DARSHANI_2026).
-- Approved by the owner on 2026-12-20 after the conflict table was shown to him.
--
--   1. Irrigated dose: potash 40 -> 50 kg/ha (printed 32:16:20 kg per acre, irrigated, medium soil).
--   2. Boot-stage irrigation: day 55-65 -> day 50-55 (printed "50 to 55 days after sowing").
--   3. Third hoeing: week 7 (day 49) -> week 8 (day 56).
--
-- NOT changed here: the panicle-initiation irrigation (live day 35, printed day 28-30). The stage
-- table puts panicle initiation at days 35-49, and the generator places a rule inside its named
-- stage, so a day-28 value would still be served on day 35. It waits for the Maharashtra stage calendar.
--
-- LIVE EFFECT: yes, on the next generated or regenerated jowar schedule. Existing schedules do not change.
-- The two rules have no region, so the new days apply to jowar in every state until rule region
-- scope is enforced. The rule IDs are kept (WEEK7 / IIMR stay in the name) so nothing that refers
-- to them breaks. decision_rules keeps its own snapshot of the old rows (trg_snapshot_decision_rule).
--
-- Safe to run twice: every UPDATE is guarded on the old value. No DROP, no DELETE.
-- Rollback:
--   UPDATE public.fertilizer_recommendation_master SET k2o_kg_ha = 40, authority = 'ICAR / general',
--     publication_year = 2020,
--     source = 'ICAR-IIMR Recommended packages of practices - Rabi sorghum, section 6: irrigated 80:40:40 kg NPK/ha, N 50% basal + 50% at 30-35 days after sowing'
--    WHERE id = '3134c8cd-6920-4cdd-a775-c9bb597f3e20';
--   UPDATE public.decision_rules SET crop_age_days_min = 55, crop_age_days_max = 65,
--     reason_text = 'The source gives irrigation at 55 days after sowing (boot leaf stage).',
--     scientific_source = 'ICAR-IIMR Recommended packages of practices - Rabi sorghum (DAC-ICAR), section 8',
--     conditions_json = conditions_json - 'mpkv_days_as_printed'
--    WHERE rule_id = 'JOWAR_IRRIGATION_BOOT_LEAF_IIMR_001';
--   UPDATE public.decision_rules SET crop_age_days_min = 49, crop_age_days_max = 49,
--     growth_stage = 'panicle_initiation', stage_applicable = ARRAY['panicle_initiation'],
--     action_text = 'If weeds have come up again, do a third interculture now, 7 weeks after sowing.',
--     reason_text = 'The source recommends interculture 2 or 3 times, at 3, 5 and 7 weeks after sowing. The third one is the optional one.',
--     scientific_source = 'ICAR-IIMR Recommended packages of practices - Rabi sorghum (DAC-ICAR), section 7',
--     conditions_json = jsonb_set(jsonb_set(conditions_json, '{timing}', '"7 weeks after sowing"'), '{optional}', 'true')
--    WHERE rule_id = 'JOWAR_WEED_INTERCULTURE_WEEK7_IIMR_001';

-- 1. Irrigated dose: potash 50 kg/ha.
UPDATE public.fertilizer_recommendation_master
   SET k2o_kg_ha = 50,
       authority = 'MPKV Rahuri',
       publication_year = 2026,
       source = 'MPKV Krishi Darshani 2026, rabi jowar chapter, printed page 41, fertilizer table: irrigated, medium soil, 32:16:20 kg per acre (80:40:50 kg per hectare); nitrogen half at sowing and half one month after sowing. The ICAR-IIMR rabi sorghum package, section 6, gives 80:40:40 with the same nitrogen split.'
 WHERE id = '3134c8cd-6920-4cdd-a775-c9bb597f3e20'
   AND crop_code = 'jowar'
   AND k2o_kg_ha = 40;

-- 2. Boot-stage irrigation: 50 to 55 days after sowing.
UPDATE public.decision_rules
   SET crop_age_days_min = 50,
       crop_age_days_max = 55,
       reason_text = 'MPKV Krishi Darshani 2026 gives this irrigation at 50 to 55 days after sowing (boot stage). The ICAR-IIMR package gives it at 55 days.',
       scientific_source = 'MPKV Krishi Darshani 2026, rabi jowar chapter, printed page 42, water management; ICAR-IIMR Recommended packages of practices - Rabi sorghum (DAC-ICAR), section 8',
       conditions_json = conditions_json || '{"mpkv_days_as_printed":"50-55"}'::jsonb
 WHERE rule_id = 'JOWAR_IRRIGATION_BOOT_LEAF_IIMR_001'
   AND crop_age_days_min = 55;

-- 3. Third hoeing: 8 weeks after sowing (day 56, which is inside the booting stage, days 50-61).
UPDATE public.decision_rules
   SET crop_age_days_min = 56,
       crop_age_days_max = 56,
       growth_stage = 'booting',
       stage_applicable = ARRAY['booting'],
       action_text = 'Do the third hoeing now, 8 weeks after sowing.',
       reason_text = 'MPKV Krishi Darshani 2026 recommends three hoeings, at 3, 5 and 8 weeks after sowing. This is the third one. The ICAR-IIMR package gives the third at 7 weeks.',
       scientific_source = 'MPKV Krishi Darshani 2026, rabi jowar chapter, printed page 41, interculture; ICAR-IIMR Recommended packages of practices - Rabi sorghum (DAC-ICAR), section 7',
       conditions_json = jsonb_set(jsonb_set(conditions_json, '{timing}', '"8 weeks after sowing"'), '{optional}', 'false')
 WHERE rule_id = 'JOWAR_WEED_INTERCULTURE_WEEK7_IIMR_001'
   AND crop_age_days_min = 49;
