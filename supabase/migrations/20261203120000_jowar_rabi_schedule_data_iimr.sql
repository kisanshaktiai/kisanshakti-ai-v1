-- 2026-12-03 — Jowar (rabi sorghum) schedule data: seed rate, N top-dressing day, interculture,
-- two irrigations, seed treatment. NOT APPLIED. For agronomist review before it is run.
--
-- Why: live schedule 9add6b64 (Jowar M-35-1, Khari) came out with 5 cards because jowar has no
-- seed-rate standard, no irrigation rows and no decision rules.
--
-- Source read on 2026-12-03 for PART 1:
--   ICAR-IIMR, "Recommended packages of practices - Rabi sorghum" (DAC-ICAR)
--   https://www.millets.res.in/farmer/Recommended_packages_of_practices_Rabi_sorghum.pdf
--   registry code: ICAR_IIMR_SORGHUM_RABI_POP_NODATE
--     section 5: seed rate 8-10 kg/ha; row to row 45 cm, plant to plant 15 cm
--     section 6: irrigated 80:40:40 kg NPK/ha, N 50% basal + 50% at 30-35 days after sowing
--                (rainfed shallow-medium soil 40:20:00, rainfed deep soil 60:30:00, all basal)
--     section 7: interculture 2 or 3 times, at 3, 5 and 7 weeks after sowing
--     section 8: irrigations at 35 and 55 days after sowing = panicle primordial initiation and
--                boot leaf; with limited water, one irrigation at either of these two stages
--
-- Deliberately NOT loaded (see the review note that came with this file):
--   * Atrazine on jowar (IIMR 0.5 kg a.i./ha, TNAU 0.25 kg/ha): atrazine 50% WP carries a label
--     claim in India for maize only.
--   * The pest sprays printed in the same IIMR document (endosulfan, phorate, carbaryl,
--     carbofuran 50 SP, methyl demeton): old recommendations, several since banned in India.
--   * Irrigations 3-5 (75, 85, 105 days): the source ties day 75 to flowering, the live stage
--     table has flowering at day 62-71. Held until the jowar stage windows are decided.
--   * Rainfed fertilizer doses: fertilizer_recommendation_master cannot tell an irrigated field
--     from a rainfed one today, so adding them would not select correctly.
--
-- Idempotent: every statement is guarded; running it twice changes nothing the second time.
-- No row is deleted. No session state.

-- ───────────────────────── PART 1 — verified against the ICAR-IIMR document ─────────────────────────

-- 1. Crop-level seed rate (no variety family stated in the source => catch-all row).
--    8 kg/ha = 3.24 kg/acre, 10 kg/ha = 4.05 kg/acre (1 ha = 2.471 acre).
INSERT INTO public.crop_seed_rate_standard
  (crop_code, cultivation_method, seed_rate_variety_type, region_code,
   seed_rate_kg_per_ha_min, seed_rate_kg_per_ha_max, seed_rate_kg_per_acre_min, seed_rate_kg_per_acre_max,
   seed_rate_basis_code, seed_rate_rationale, source, evidence_tier, review_status, is_active)
SELECT 'jowar', 'direct_seeded', NULL, NULL,
       8.0, 10.0, 3.24, 4.05,
       'FIELD_LINE_SOWN',
       'Rabi grain sorghum, line sown at 45 cm x 15 cm: 8-10 kg/ha. The same document recommends 10-12 kg/ha when sowing is delayed.',
       'ICAR-IIMR Recommended packages of practices - Rabi sorghum, section 5 (seed rate 8-10 kg/ha)',
       'C_documented_source', 'approved', true
WHERE NOT EXISTS (
  SELECT 1 FROM public.crop_seed_rate_standard
   WHERE crop_code = 'jowar' AND cultivation_method = 'direct_seeded'
     AND seed_rate_variety_type IS NULL AND region_code IS NULL);

-- 2. Second nitrogen dose on day 30 (source: 50% N at 30-35 days after sowing), not on the first
--    day of the vegetative stage (day 20). Doses and percentages are unchanged.
UPDATE public.fertilizer_recommendation_master
   SET split_schedule = '[{"stage":"germination","nutrient":"N","percent":50},{"stage":"germination","nutrient":"P2O5","percent":100},{"stage":"germination","nutrient":"K2O","percent":100},{"stage":"vegetative","nutrient":"N","percent":50,"das":30}]',
       source = 'ICAR-IIMR Recommended packages of practices - Rabi sorghum, section 6: irrigated 80:40:40 kg NPK/ha, N 50% basal + 50% at 30-35 days after sowing'
 WHERE crop_code = 'jowar' AND region_code = 'IN-MH'
   AND n_kg_ha = 80 AND p2o5_kg_ha = 40 AND k2o_kg_ha = 40
   AND split_schedule::jsonb @> '[{"stage":"vegetative","nutrient":"N","percent":50}]'::jsonb
   AND NOT split_schedule::jsonb @> '[{"das":30}]'::jsonb;

-- 3. Scheduled field operations (decision_rules, CONTEXT_SCHEDULE). Day = crop_age_days (days from sowing).
INSERT INTO public.decision_rules
  (rule_id, crop_group, crop_code, category, canonical_group, condition_code, stage_applicable, growth_stage,
   crop_age_days_min, crop_age_days_max, action_type, input_class, priority, trigger_class, requires_field_action,
   action_text, cause, reason_text, conditions_json, scientific_source, icar_package_ref,
   season_applicable, cultivation_method_applicable, scope, rule_intent, response_severity,
   phi_status, confidence_score, data_authority_rank, expert_approved)
SELECT v.rule_id, 'cereals', 'jowar', v.category, v.canonical_group, v.condition_code, v.stage_applicable, v.growth_stage,
       v.age, v.age, 'recommend', v.input_class, v.priority, 'CONTEXT_SCHEDULE', true,
       v.action_text, v.cause, v.reason_text, v.conditions_json,
       'ICAR-IIMR Recommended packages of practices - Rabi sorghum (DAC-ICAR), ' || v.section,
       'ICAR_IIMR_SORGHUM_RABI_POP_NODATE',
       ARRAY['rabi'], ARRAY['direct_seeded'], 'global', 'recommendation', 'advisory',
       'PHI_NOT_APPLICABLE', 0.85, 85, false
FROM (VALUES
  ('JOWAR_WEED_INTERCULTURE_WEEK3_IIMR_001', 'weed', '06_weed', 'weed_control_query', ARRAY['vegetative'], 'vegetative', 21, 'cultural', 2,
   'Do the first interculture now, 3 weeks after sowing: hoe between the rows and remove the weeds.',
   'Weeds that come up with the crop take the soil moisture and nutrients the young jowar plants need.',
   'The source recommends interculture 2 or 3 times, at 3, 5 and 7 weeks after sowing. This is the first one.',
   '{"crop_code":"jowar","season":"rabi","operation":"interculture","number":1,"timing":"3 weeks after sowing"}'::jsonb,
   'section 7'),
  ('JOWAR_WEED_INTERCULTURE_WEEK5_IIMR_001', 'weed', '06_weed', 'weed_control_query', ARRAY['panicle_initiation'], 'panicle_initiation', 35, 'cultural', 2,
   'Do the second interculture now, 5 weeks after sowing: hoe between the rows and remove the weeds.',
   'Weeds that come up with the crop take the soil moisture and nutrients the young jowar plants need.',
   'The source recommends interculture 2 or 3 times, at 3, 5 and 7 weeks after sowing. This is the second one.',
   '{"crop_code":"jowar","season":"rabi","operation":"interculture","number":2,"timing":"5 weeks after sowing"}'::jsonb,
   'section 7'),
  ('JOWAR_WEED_INTERCULTURE_WEEK7_IIMR_001', 'weed', '06_weed', 'weed_control_query', ARRAY['panicle_initiation'], 'panicle_initiation', 49, 'cultural', 3,
   'If weeds have come up again, do a third interculture now, 7 weeks after sowing.',
   'Weeds that come up with the crop take the soil moisture and nutrients the young jowar plants need.',
   'The source recommends interculture 2 or 3 times, at 3, 5 and 7 weeks after sowing. The third one is the optional one.',
   '{"crop_code":"jowar","season":"rabi","operation":"interculture","number":3,"timing":"7 weeks after sowing","optional":true}'::jsonb,
   'section 7'),
  ('JOWAR_IRRIGATION_PANICLE_INITIATION_IIMR_001', 'irrigation', '04_irrigation', 'stage_general', ARRAY['panicle_initiation'], 'panicle_initiation', 35, 'irrigation', 2,
   'If you have irrigation water, irrigate the jowar now, at the panicle initiation stage. If you have water for only one irrigation in the whole season, give it at this stage or at the boot leaf stage, whichever the soil moisture calls for.',
   'Panicle initiation is one of the stages at which the source schedules irrigation for rabi sorghum.',
   'The source gives irrigation at 35 days after sowing (panicle primordial initiation), and names this stage and boot leaf as the choice when only one irrigation is possible.',
   '{"crop_code":"jowar","season":"rabi","operation":"irrigation","stage_as_printed":"panicle primordial initiation","day_as_printed":35,"applies_when":"irrigation water available"}'::jsonb,
   'section 8'),
  ('JOWAR_IRRIGATION_BOOT_LEAF_IIMR_001', 'irrigation', '04_irrigation', 'stage_general', ARRAY['booting'], 'booting', 55, 'irrigation', 2,
   'If you have irrigation water, irrigate the jowar now, at the boot leaf stage.',
   'Boot leaf is one of the stages at which the source schedules irrigation for rabi sorghum.',
   'The source gives irrigation at 55 days after sowing (boot leaf stage).',
   '{"crop_code":"jowar","season":"rabi","operation":"irrigation","stage_as_printed":"boot leaf","day_as_printed":55,"applies_when":"irrigation water available"}'::jsonb,
   'section 8')
) AS v(rule_id, category, canonical_group, condition_code, stage_applicable, growth_stage, age, input_class, priority,
       action_text, cause, reason_text, conditions_json, section)
WHERE NOT EXISTS (SELECT 1 FROM public.decision_rules d WHERE d.rule_id = v.rule_id);

-- ───────────── PART 2 — chemical seed treatment: check the CIB&RC label yourself before running ─────────────
-- Thiamethoxam 30% FS, sorghum, shoot fly, 10 ml per kg seed (3.0 g a.i./kg).
-- Evidence seen on 2026-12-03: two registrants' labels quoting this as the CIB dose, and the AICRP
-- Sorghum Entomology kharif report (seed treatment with thiamethoxam 30 FS @ 10 ml/kg of seed).
-- The CIB&RC "Major uses of pesticides" document itself was NOT opened. Inserted with
-- expert_approved = false and regulatory_status left at its default ('unknown').
INSERT INTO public.decision_rules
  (rule_id, crop_group, crop_code, category, canonical_group, condition_code, stage_applicable, growth_stage,
   crop_age_days_min, crop_age_days_max, action_type, input_class, priority, trigger_class, requires_field_action,
   action_text, cause, reason_text, conditions_json, scientific_source,
   active_ingredient, application_method, dosage_per_acre,
   season_applicable, cultivation_method_applicable, scope, rule_intent, response_severity,
   phi_status, confidence_score, data_authority_rank, expert_approved)
SELECT 'JOWAR_MGMT_SEED_TREATMENT_SHOOT_FLY_THIAMETHOXAM_001', 'cereals', 'jowar', 'management', '17_management',
       'seed_treatment_needed', ARRAY['germination'], 'germination',
       0, 0, 'apply_treatment', 'synthetic', 2, 'CONTEXT_SCHEDULE', true,
       'Before sowing, treat the jowar seed against shoot fly with thiamethoxam 30% FS at 10 ml per kg of seed. Mix the dose with 10-20 ml of water per kg of seed, coat the seed evenly, dry it in the shade and sow.',
       'Shoot fly attacks jowar seedlings in the first weeks after emergence and kills the central shoot.',
       'A seed dressing protects the seedling from emergence; the source document asks for shoot fly protection especially when sowing is late.',
       '{"crop_code":"jowar","operation":"seed_treatment","target":"shoot fly","product":"thiamethoxam 30% FS","dose":"10 ml per kg seed","ai_dose":"3.0 g a.i. per kg seed","water":"10-20 ml per kg seed"}'::jsonb,
       'Registrant labels quoting the CIB&RC dose for thiamethoxam 30% FS on sorghum (shoot fly, 10 ml/kg seed); AICRP-Sorghum Entomology kharif report (AGM 2021)',
       'Thiamethoxam 30% FS', 'seed treatment', '10 ml per kg seed',
       ARRAY['ALL'], ARRAY['direct_seeded'], 'global', 'recommendation', 'advisory',
       'PHI_NOT_APPLICABLE', 0.75, 70, false
WHERE NOT EXISTS (SELECT 1 FROM public.decision_rules d
                   WHERE d.rule_id = 'JOWAR_MGMT_SEED_TREATMENT_SHOOT_FLY_THIAMETHOXAM_001');
