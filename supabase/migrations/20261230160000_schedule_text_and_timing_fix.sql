-- Crop schedule: wording, timing and missing values found in the audit of the 0.5 acre sugarcane seedling schedule.
-- Safe to run more than once. Nothing is deleted.
-- Push the code first, then run this file: part 7 asks for the pending translations again, and only the new code can finish them.

-- 1. Mulch line. "The next irrigation can be given 8 to 10 days later" was read as "water every 8 to 10 days".
--    MPKV Krishi Darshani 2026, p.91: with the cane trash as mulch, water given 8 to 10 days later than usual saves water.
update public.decision_rules
set action_text = replace(action_text,
      'With this mulch the next irrigation can be given 8 to 10 days later.',
      'The mulch keeps the soil moist, so you can wait 8 to 10 days longer than your usual gap before the next irrigation.'),
    scientific_source = case when scientific_source like '%printed page 91 (mulch)%' then scientific_source
      else coalesce(scientific_source || '; ', '') || 'MPKV Krishi Darshani 2026, printed page 91 (mulch)' end
where crop_code = 'sugarcane' and action_text like '%With this mulch the next irrigation can be given 8 to 10 days later.%';

-- 2. The spray for nursery seedlings also reads right for seedlings that leave the nursery before 30 days.
update public.decision_rules
set action_text = 'Spray the seedlings with liquid Acetobacter culture while they are still in the nursery, before you transplant them (MPKV did this at 30 days of age): 0.4 litre per acre of culture in 20 litres per acre of water.'
where rule_id = 'SC_SCH_SEEDLING_ACETOBACTER_MPKV_001';

-- 3. Hoeing of day 60 and day 90 stood twice, and the second pair was dated 15 and 45 days after transplanting.
--    The weeding rules of 30, 60 and 90 days carry this work; the pair stays in the table for the chat.
update public.decision_rules set schedule_excluded_reason = 'same_work_as_SUGARCANE_SETTLING_WEEDING_60_DAYS_001'
where rule_id = 'SUGARCANE_SETTLING_HOEING_DAY60_ICAR_001';
update public.decision_rules set schedule_excluded_reason = 'same_work_as_SUGARCANE_SETTLING_WEEDING_90_DAYS_001'
where rule_id = 'SUGARCANE_SETTLING_HOEING_DAY90_ICAR_001';

-- 4. Land preparation for transplanted cane starts 45 days before planting, as for setts (ICAR-SBI), so that the ploughed land
--    gets its month of open sun. With 30-day seedlings that is 15 days before the nursery is sown.
update public.crop_stage_master
set das_min = -15,
    stage_description = 'Field preparation for transplanted cane: ploughing, one month of open sun, harrowing, farmyard manure, opening furrows. It starts 45 days before planting, as in the sett-planted graph; with 30-day seedlings that is 15 days before the nursery is sown.'
where stage_code = 'SUGARCANE_BC_LAND_PREPARATION' and cultivation_method = 'bud_chip_nursery';

-- 5. Missing values.
-- 5a. Micronutrients (MPKV p.89) are given at planting. The stage of transplanted cane is called transplanting, so the rule never reached it.
update public.decision_rules set stage_applicable = array_append(stage_applicable, 'transplanting')
where rule_id = 'SC_NUTR_MICRO_MH_D01' and not ('transplanting' = any(stage_applicable));
-- Same amounts as before, written so that the schedule also works them out for the farmer's own field.
update public.decision_rules
set action_text = 'Where the soil test shows a shortage of micronutrients, mix these into well-rotted farmyard manure: ferrous sulphate 10 kg per acre, zinc sulphate 8 kg per acre, manganese sulphate 4 kg per acre and borax 2 kg per acre. Take ten parts manure to one part of the mix, keep it for 2 to 3 days, then put it in the furrow and cover it with soil.'
where rule_id = 'SC_NUTR_MICRO_MH_D01';

-- 5b. Harvest: the juice reading of TNAU stands beside the signs in the field.
update public.decision_rules
set action_text = action_text || ' If you can get a hand refractometer, test the juice first: 18 to 20 per cent brix, with the same reading at the top and at the bottom of the cane, shows that it is ready.',
    scientific_source = scientific_source || '; brix reading: TNAU Crop Production Guide 2012, sugarcane, pre-harvest practices, printed page 267'
where rule_id = 'SC_SCH_HARVEST_SIGNS_ICAR_001' and action_text not like '%refractometer%';

-- 5c. Age of the seedlings: MPKV prints two ages, for two ways of raising them (p.88).
update public.decision_rules
set action_text = replace(action_text, 'Transplant when the seedlings are 30 to 35 days old.',
      'Tray seedlings are transplanted when they are 30 to 35 days old. Seedlings raised on a bed by the Phule Supercane nursery method are ready at 21 to 28 days.'),
    scientific_source = scientific_source || '; MPKV Krishi Darshani 2026, printed page 88 (age of the seedlings)'
where rule_id = 'SUGARCANE_SETTLING_NURSERY_TRAY_MH_001' and action_text like '%Transplant when the seedlings are 30 to 35 days old.%';

-- 5d. Bud treatment before the nursery (MPKV p.88).
insert into public.decision_rules (rule_id, crop_code, crop_group, category, canonical_group, condition_code, cultivation_method_applicable, stage_applicable, stage_offset_days_min, stage_offset_days_max, action_text, cause, scientific_source, phi_source, alternatives, region_code, scope, university_code, university_source, priority, input_class, application_method, crop_cycle, growth_stage, trigger_class, action_type, rule_intent, response_severity, interaction_type, canonical_status, verification_status, phi_status, regulatory_status, farmer_safety_level, uncertainty_handling_mode, requires_field_action, is_active, is_safety_block, expert_approved, approved_by, approval_date, data_authority_rank, confidence_score, risk_level, conditions_json, season_applicable, variety_applicable, soil_type_applicable, climate_zone_applicable, irrigation_method_applicable, affected_crops)
values ('SC_SCH_BUD_TREATMENT_NURSERY_MPKV_001', 'sugarcane', 'cash_crops', 'planting_material', '01_physiology', 'sett_treatment',
  array['bud_chip_nursery'], array['settling_nursery'], 0, 0,
  'Treat the single-bud setts before you lay them in the nursery. First dip them in water with 1 g of carbendazim and 3 ml of malathion in each litre. After that dip them in water with 100 g of Acetobacter culture and 12.5 ml of phosphate solubilising bacteria (PSB) in each litre. MPKV gives this treatment, but sugarcane is not printed on the label of these two chemicals: ask your agriculture officer before you use them, and wear gloves.',
  'Treatment of single-bud setts before the nursery',
  'MPKV Krishi Darshani 2026, sugarcane chapter, printed page 88 (Phule Supercane nursery: treatment of single-bud setts)',
  'Dip before the nursery: no waiting period applies. Neither carbendazim nor malathion has a sugarcane row in the CIB&RC lists of 30.09.2026.',
  '{"text": "Registered on sugarcane for red rot and smut: azoxystrobin 18.2% + difenoconazole 11.4% SC at 1 ml per litre of water as sett treatment."}'::jsonb,
  'IN-MH', 'region', 'MPKV', 'Mahatma Phule Krishi Vidyapeeth, Rahuri', 7, 'mixed_synthetic', 'Sett dip before planting', 'plant', 'settling_nursery',
  'CONTEXT_SCHEDULE', 'recommend', 'recommendation', 'advisory', 'self', 'VALID', 'CONDITIONAL', 'PHI_NOT_APPLICABLE', 'unknown', 'caution', 'monitor_only',
  true, true, false, true, 'agronomy source review 2026-12-30', now(), 70, 0.8, 'MEDIUM', '{"observations": ["sett_treatment"]}'::jsonb,
  array['ALL'], array['ALL'], array['ALL'], array['ALL'], array['ALL'], array['SELF'])
on conflict (rule_id) do update set action_text = excluded.action_text, scientific_source = excluded.scientific_source, phi_source = excluded.phi_source, alternatives = excluded.alternatives, stage_applicable = excluded.stage_applicable;

-- 5e. Seedlings bought from a nursery (every crop raised in a nursery): what to look for. The schedule shows this rule only to a
--     farmer who says that he buys the seedlings (conditions_json.seedling_source), on the card to book them.
insert into public.decision_rules (rule_id, crop_code, crop_group, category, canonical_group, condition_code, cultivation_method_applicable, stage_applicable, action_text, cause, scientific_source, scope, priority, input_class, crop_cycle, growth_stage, trigger_class, action_type, rule_intent, response_severity, interaction_type, canonical_status, verification_status, phi_status, regulatory_status, farmer_safety_level, uncertainty_handling_mode, requires_field_action, is_active, is_safety_block, expert_approved, approved_by, approval_date, data_authority_rank, confidence_score, risk_level, conditions_json, season_applicable, variety_applicable, soil_type_applicable, climate_zone_applicable, irrigation_method_applicable, affected_crops)
values ('ALL_BUY_HEALTHY_SEEDLINGS_001', 'all', 'universal', 'planting_material', '01_physiology', 'stage_general', array['any'], array['nursery', 'settling_nursery'],
  'Choose seedlings with a strong, straight stem, dark green leaves and many roots, all of about the same height and free of pests and disease. Ask the nursery on which day they were sown, so that their age is right on the planting day.',
  'Choosing healthy seedlings from a nursery',
  'ICAR-Indian Institute of Vegetable Research, Varanasi, Vegetable Production Technologies (signs of a healthy seedling: strong stem, many roots, dark green leaves, free of pests and disease, uniform height and straight stem, right age)',
  'global', 7, 'cultural', 'all', 'nursery', 'CONTEXT_SCHEDULE', 'recommend', 'recommendation', 'advisory', 'self', 'VALID', 'CONDITIONAL', 'PHI_NOT_APPLICABLE', 'unknown', 'safe', 'monitor_only',
  true, true, false, true, 'agronomy source review 2026-12-30', now(), 70, 0.8, 'LOW', '{"observations": ["stage_general"], "seedling_source": "bought"}'::jsonb,
  array['ALL'], array['ALL'], array['ALL'], array['ALL'], array['ALL'], array['SELF'])
on conflict (rule_id) do update set action_text = excluded.action_text, scientific_source = excluded.scientific_source, conditions_json = excluded.conditions_json, stage_applicable = excluded.stage_applicable;

-- 5f. Broccoli: the root dip belongs to the planting day. It stood in the nursery rule, so a farmer who buys seedlings lost it.
insert into public.decision_rules (rule_id, crop_code, crop_group, category, canonical_group, condition_code, cultivation_method_applicable, stage_applicable, action_text, cause, scientific_source, region_code, scope, university_code, university_source, priority, input_class, application_method, crop_cycle, growth_stage, trigger_class, action_type, rule_intent, response_severity, interaction_type, canonical_status, verification_status, phi_status, regulatory_status, farmer_safety_level, uncertainty_handling_mode, requires_field_action, is_active, is_safety_block, expert_approved, approved_by, approval_date, data_authority_rank, confidence_score, risk_level, conditions_json, season_applicable, variety_applicable, soil_type_applicable, climate_zone_applicable, irrigation_method_applicable, affected_crops)
select 'BROCCOLI_SCH_ROOT_DIP_BIO_001', crop_code, crop_group, category, canonical_group, condition_code, cultivation_method_applicable, array['transplanting', 'transplant_establishment', 'establishment'],
  'Before planting, dip the seedling roots in water with 25 g each of Azotobacter and PSB culture per litre.', 'Biofertilizer root dip of the seedlings', scientific_source, region_code, scope, university_code, university_source, priority, input_class, 'seedling_root_dip', crop_cycle, 'transplanting', trigger_class, action_type, rule_intent, response_severity, interaction_type, canonical_status, verification_status, phi_status, regulatory_status, farmer_safety_level, uncertainty_handling_mode, requires_field_action, is_active, is_safety_block, true, 'agronomy source review 2026-12-30', now(), data_authority_rank, confidence_score, risk_level, conditions_json, season_applicable, variety_applicable, soil_type_applicable, climate_zone_applicable, irrigation_method_applicable, affected_crops
from public.decision_rules where rule_id = 'BROCCOLI_SCH_SEED_BIO_001'
on conflict (rule_id) do update set action_text = excluded.action_text, stage_applicable = excluded.stage_applicable;
update public.decision_rules set action_text = 'Before sowing the nursery, keep the seed in hot water at 50 degrees for half an hour and dry it in shade.'
where rule_id = 'BROCCOLI_SCH_SEED_BIO_001';

-- 5g. Sugarcane seedlings: the spare seedlings are kept back by every farmer, also by one who has no nursery of his own.
update public.decision_rules set action_text = replace(action_text, 'Keep some settlings back in the nursery and use them to fill the gaps.', 'Keep some settlings back and use them to fill the gaps.')
where rule_id = 'SUGARCANE_SETTLING_TRANSPLANT_ESTABLISH_001' and action_text like '%Keep some settlings back in the nursery%';

-- 6. Sources of the changed rules are marked as checked.
update public.decision_rules set approved_by = 'agronomy source review 2026-12-30', expert_approved = true
where rule_id in ('SC_SCH_SEEDLING_ACETOBACTER_MPKV_001', 'SC_SCH_HARVEST_SIGNS_ICAR_001', 'SUGARCANE_SETTLING_NURSERY_TRAY_MH_001')
  and approved_by is distinct from 'agronomy source review 2026-12-30';

-- 7. Schedules whose translation was given up, or is close to it, for the number check: ask once more, with the new code.
update public.crop_schedules
set generation_params = jsonb_set(generation_params, '{narration}',
      (generation_params -> 'narration') || jsonb_build_object('status', 'PENDING', 'attempts', 0, 'retry_reason', 'number_check_after_push_2026_12_30'))
where is_active and status = 'active'
  and generation_params -> 'narration' ->> 'status' in ('PENDING', 'STALLED')
  and generation_params -> 'narration' ->> 'retry_reason' is distinct from 'number_check_after_push_2026_12_30';

-- Check: every name ends with the value it must have.
select
  (select count(*) from public.decision_rules where crop_code = 'sugarcane' and action_text like '%With this mulch the next irrigation%') as old_mulch_line_0,
  (select count(*) from public.decision_rules where crop_code = 'sugarcane' and action_text like '%8 to 10 days longer than your usual gap%') as new_mulch_line_4,
  (select count(*) from public.decision_rules where schedule_excluded_reason like 'same_work_as_SUGARCANE_SETTLING_WEEDING%') as double_hoeing_closed_2,
  (select das_min from public.crop_stage_master where stage_code = 'SUGARCANE_BC_LAND_PREPARATION' and cultivation_method = 'bud_chip_nursery') as land_preparation_from_minus_15,
  (select count(*) from public.decision_rules where rule_id = 'SC_NUTR_MICRO_MH_D01' and 'transplanting' = any(stage_applicable)) as micronutrients_1,
  (select count(*) from public.decision_rules where rule_id = 'SC_SCH_HARVEST_SIGNS_ICAR_001' and action_text like '%refractometer%') as brix_1,
  (select count(*) from public.decision_rules where rule_id = 'SC_SCH_BUD_TREATMENT_NURSERY_MPKV_001' and is_active) as bud_treatment_1,
  (select count(*) from public.decision_rules where rule_id = 'ALL_BUY_HEALTHY_SEEDLINGS_001' and is_active and conditions_json ->> 'seedling_source' = 'bought') as buy_seedlings_1,
  (select count(*) from public.decision_rules where rule_id = 'BROCCOLI_SCH_ROOT_DIP_BIO_001' and is_active) as broccoli_root_dip_1,
  (select count(*) from public.crop_schedules where is_active and status = 'active' and generation_params -> 'narration' ->> 'status' = 'STALLED') as translations_given_up_0;
