-- 20261229190000_crop_schedule_season_calendar.sql
-- Second update of 29 December 2026 for the crop schedule: planting season, calendar months, water by season of the
-- year, sugarcane rules corrected against the printed pages, and the crop stage of a land whose schedule was remade.
-- Safe to run more than once. Nothing is deleted. Push the code of the same delivery first, then run this file.

-- 1. New typed columns (empty for every old row).
alter table public.decision_rules add column if not exists schedule_months integer[];
comment on column public.decision_rules.schedule_months is 'Crop schedule only: calendar months (1-12) in which the work is done. One card is placed for each run of these months inside the stages the rule names.';
alter table public.decision_rules add column if not exists irrigation_interval_seasons jsonb;
comment on column public.decision_rules.irrigation_interval_seasons is 'Crop schedule only: days between two irrigations for each season of the year as the source prints them: [{"season","months","min_days","max_days","note"}]. The water card of a stage is cut by these seasons.';

-- 2. New dated field operations (15 rules).
insert into public.decision_rules (rule_id, crop_code, crop_group, category, canonical_group, condition_code, cultivation_method_applicable, stage_applicable, crop_age_days_min, crop_age_days_max, stage_offset_days_min, stage_offset_days_max, schedule_days_before_harvest, schedule_months, season_applicable, action_text, cause, scientific_source, region_code, scope, university_code, university_source, priority, input_class, application_method, crop_cycle, growth_stage, trigger_class, action_type, rule_intent, response_severity, interaction_type, canonical_status, verification_status, phi_status, regulatory_status, farmer_safety_level, uncertainty_handling_mode, requires_field_action, is_active, is_safety_block, expert_approved, approved_by, approval_date, data_authority_rank, confidence_score, risk_level, conditions_json, variety_applicable, soil_type_applicable, climate_zone_applicable, irrigation_method_applicable, affected_crops)
select v.id, v.crop, v.grp, v.cat, v.cgrp, v.code, v.methods, v.stages, v.age_from, v.age_to, v.off, v.off, v.before, v.months, v.seasons, v.txt, v.cause, v.src, v.region, case when v.region is null then 'global' else 'region' end,
  case when v.src like 'MPKV%' then 'MPKV' end, case when v.src like 'MPKV%' then 'Mahatma Phule Krishi Vidyapeeth, Rahuri' end, v.pr, v.inp, v.app, v.cycle, v.stages[1],
  'CONTEXT_SCHEDULE','recommend','recommendation','advisory','self','VALID','CONDITIONAL','PHI_NOT_APPLICABLE','unknown','safe','monitor_only', true, true, false, true, 'agronomy source review 2026-12-29 c', now(), 70, 0.8, 'LOW', jsonb_build_object('observations', jsonb_build_array(v.code)),
  array['ALL'], array['ALL'], array['ALL'], array['ALL'], array['SELF']
from (values
('SUGARCANE_PLANT_DRY_ADSALI_MPKV_001','sugarcane','cash_crops','planting',null::text,'stage_general',array['sett_planted']::text[],array['planting']::text[],null::int,null::int,null::int,null::int,null::int[],array['adsali']::text[],'Plant the setts in dry soil: lay them in the furrow, cover them with soil, and give water just after planting.','Dry planting of adsali cane','MPKV Krishi Darshani 2026, sugarcane chapter, printed page 87: adsali cane is planted by the dry method; pre-seasonal and suru cane by the wet method','IN-MH'::text,8,'cultural',null::text,'plant'),
('SUGARCANE_INTERCULTURE_BIG_EARTHING_ADSALI_MPKV_001','sugarcane','cash_crops','best_practice',null::text,'stage_general',array['sett_planted']::text[],array['tillering']::text[],126::int,140::int,null::int,null::int,null::int[],array['adsali']::text[],'Do the big earthing-up (final ridging) now, with a tractor-drawn implement where you can. On the same day, first put the fertilizer that is due today along the rows, then ridge the soil over it.','Big earthing-up of adsali cane','MPKV Research Recommendations 2026, item 15: big earthing-up of adsali cane at 18 to 20 weeks, with its fertilizer dose','IN-MH'::text,7,'cultural',null::text,'plant'),
('SUGARCANE_SETTLING_BIG_EARTHING_ADSALI_MPKV_001','sugarcane','cash_crops','best_practice',null::text,'stage_general',array['bud_chip_nursery']::text[],array['tillering']::text[],null::int,null::int,81::int,null::int,null::int[],array['adsali']::text[],'Do the big earthing-up (final ridging) now, with a tractor-drawn implement where you can. On the same day, first put the fertilizer that is due today along the rows, then ridge the soil over it.','Big earthing-up of adsali cane raised from seedlings','MPKV Research Recommendations 2026, item 15: big earthing-up of adsali cane at 18 to 20 weeks, with its fertilizer dose','IN-MH'::text,7,'cultural',null::text,'plant'),
('SC_SCH_WHITE_GRUB_EPN_SECOND_SETT_MPKV_001','sugarcane','cash_crops','pest','03_pest'::text,'stage_general',array['sett_planted']::text[],array['tillering']::text[],102::int,116::int,null::int,null::int,null::int[],array['ALL']::text[],'Only where white grub has damaged this field before: drench the soil a second time with insect-killing nematodes (Heterorhabditis, WP formulation), 5 kg per acre in 200 litres per acre of water.','Second nematode drench for white grub','MPKV Krishi Darshani 2026, sugarcane chapter, printed page 98, table 14 (white grub): nematodes 5 kg per acre in 200 litres of water at the light earthing-up and again two months later; two light traps per acre','IN-MH'::text,7,'biological','soil_drench'::text,'plant'),
('SC_SCH_WHITE_GRUB_EPN_SECOND_MPKV_001','sugarcane','cash_crops','pest','03_pest'::text,'stage_general',array['bud_chip_nursery']::text[],array['tillering']::text[],null::int,null::int,57::int,null::int,null::int[],array['ALL']::text[],'Only where white grub has damaged this field before: drench the soil a second time with insect-killing nematodes (Heterorhabditis, WP formulation), 5 kg per acre in 200 litres per acre of water.','Second nematode drench for white grub, seedlings','MPKV Krishi Darshani 2026, sugarcane chapter, printed page 98, table 14 (white grub): nematodes 5 kg per acre in 200 litres of water at the light earthing-up and again two months later; two light traps per acre','IN-MH'::text,7,'biological','soil_drench'::text,'plant'),
('SC_SCH_WHITE_GRUB_LIGHT_TRAP_MPKV_001','sugarcane','cash_crops','pest','03_pest'::text,'stage_general',array['any']::text[],array['planting','germination','establishment','tillering','grand_growth','early_ratoon','ratoon']::text[],null::int,null::int,null::int,null::int,array[6]::int[],array['ALL']::text[],'Where white grub is a problem in your area, put up 2 light traps per acre when the first rains bring the beetles out, and destroy the beetles that are caught.','Light traps for white grub beetles','MPKV Krishi Darshani 2026, sugarcane chapter, printed page 98, table 14 (white grub): nematodes 5 kg per acre in 200 litres of water at the light earthing-up and again two months later; two light traps per acre. Timing: AESA based IPM package for sugarcane (Government of India, 2014), adult beetles come out with the first showers','IN-MH'::text,7,'cultural',null::text,'all'),
('SC_SCH_INTERNODE_TOP_BORER_BIOCONTROL_MPKV_001','sugarcane','cash_crops','pest','03_pest'::text,'stage_general',array['any']::text[],array['tillering','grand_growth','maturity','ratoon']::text[],90::int,null::int,null::int,null::int,array[7,8,9,10]::int[],array['ALL']::text[],'For internode borer and top borer, tie 2 to 3 Trichogramma chilonis cards per acre under the leaves and put new cards every 15 days until the end of October. Put up 2 pheromone traps per acre with the internode borer lure. Where top borer is seen, put up 2 more traps per acre with the top borer lure.','Egg cards and traps for internode and top borer','MPKV Krishi Darshani 2026, sugarcane chapter, printed page 97, table 14 (internode borer and top borer): 2 to 3 cards per acre every 15 days from July to October, 2 pheromone traps','IN-MH'::text,7,'biological',null::text,'all'),
('SC_SCH_WOOLLY_APHID_PREDATOR_MPKV_001','sugarcane','cash_crops','pest','03_pest'::text,'stage_general',array['any']::text[],array['tillering','grand_growth','ratoon']::text[],60::int,null::int,null::int,null::int,array[8,9,10]::int[],array['ALL']::text[],'Look under the leaves for white woolly colonies. Where they are found, release 400 Dipha aphidivora larvae per acre (larvae or cocoons), and do not spray where these natural enemies are present. Repeat every 15 days until the end of October while the colonies last.','Natural enemy of woolly aphid','MPKV Krishi Darshani 2026, sugarcane chapter, printed page 97, table 14 (woolly aphid): 400 Dipha larvae or cocoons per acre, every 15 days from August to October','IN-MH'::text,7,'biological',null::text,'all'),
('SUGARCANE_WEED_HOEING_DAY60_ICAR_001','sugarcane','cash_crops','weed','06_weed'::text,'weed_control_query',array['sett_planted']::text[],array['tillering','germination']::text[],60::int,67::int,null::int,null::int,null::int[],array['ALL']::text[],'Hoe between the rows and pull the weeds by hand along the cane row. Keep the field free of weeds until the cane shades the soil.','Hoeing and hand weeding, day 60','ICAR-AICRP on Sugarcane, technical bulletin on package of practices (Weed management in sugarcane plant crop): hoeing at 30, 60 and 90 days after planting; TNAU crop production guide, sugarcane (Weed management)',null::text,7,'cultural',null::text,'plant'),
('SUGARCANE_SETTLING_HOEING_DAY60_ICAR_001','sugarcane','cash_crops','weed','06_weed'::text,'weed_control_query',array['bud_chip_nursery']::text[],array['tillering','establishment']::text[],null::int,null::int,15::int,null::int,null::int[],array['ALL']::text[],'Hoe between the rows and pull the weeds by hand along the cane row. Keep the field free of weeds until the cane shades the soil.','Hoeing and hand weeding, day 60, seedlings','ICAR-AICRP on Sugarcane, technical bulletin on package of practices (Weed management in sugarcane plant crop): hoeing at 30, 60 and 90 days after planting; TNAU crop production guide, sugarcane (Weed management)',null::text,7,'cultural',null::text,'plant'),
('SUGARCANE_WEED_HOEING_DAY90_ICAR_001','sugarcane','cash_crops','weed','06_weed'::text,'weed_control_query',array['sett_planted']::text[],array['tillering','germination']::text[],90::int,97::int,null::int,null::int,null::int[],array['ALL']::text[],'Hoe between the rows and pull the weeds by hand along the cane row. Keep the field free of weeds until the cane shades the soil.','Hoeing and hand weeding, day 90','ICAR-AICRP on Sugarcane, technical bulletin on package of practices (Weed management in sugarcane plant crop): hoeing at 30, 60 and 90 days after planting; TNAU crop production guide, sugarcane (Weed management)',null::text,7,'cultural',null::text,'plant'),
('SUGARCANE_SETTLING_HOEING_DAY90_ICAR_001','sugarcane','cash_crops','weed','06_weed'::text,'weed_control_query',array['bud_chip_nursery']::text[],array['tillering','establishment']::text[],null::int,null::int,45::int,null::int,null::int[],array['ALL']::text[],'Hoe between the rows and pull the weeds by hand along the cane row. Keep the field free of weeds until the cane shades the soil.','Hoeing and hand weeding, day 90, seedlings','ICAR-AICRP on Sugarcane, technical bulletin on package of practices (Weed management in sugarcane plant crop): hoeing at 30, 60 and 90 days after planting; TNAU crop production guide, sugarcane (Weed management)',null::text,7,'cultural',null::text,'plant'),
('SUGARCANE_SCH_LAST_IRRIG_ICAR_SBI_001','sugarcane','cash_crops','irrigation','04_irrigation'::text,'irrigation_schedule',array['any']::text[],array['maturity','harvest']::text[],null::int,null::int,null::int,15::int,null::int[],array['ALL']::text[],'Stop irrigation 15 days before the day you will cut the cane. If the cutting day moves later, go on irrigating as in the ripening period until 15 days before the new day.','Last irrigation before harvest','ICAR-Sugarcane Breeding Institute, Coimbatore, schedule of operations (https://sugarcane.icar.gov.in/index.php/en/2014-04-28-06-09-34/schedule-of-operations): stop irrigation 15 days before harvesting',null::text,7,'irrigation',null::text,'all'),
('SC_SCH_TRICHODERMA_SOIL_MPKV_001','sugarcane','cash_crops','organic','07_organic'::text,'stage_general',array['sett_planted','bud_chip_nursery']::text[],array['planting','transplanting']::text[],null::int,null::int,null::int,null::int,null::int[],array['ALL']::text[],'Where wilt, root rot or red rot has come in this field before, put 8 to 10 kg per acre of Trichoderma and Paecilomyces culture (Phule Trichoderma Plus) in the soil of the furrow at planting.','Trichoderma for soil-borne disease','MPKV Krishi Darshani 2026, sugarcane chapter, printed page 96, table 12 (wilt, root rot, red rot): Phule Trichoderma Plus, 8 to 10 kg per acre in the soil','IN-MH'::text,7,'biological','soil_application'::text,'plant'),
('ALL_SOIL_TEST_BEFORE_PLANTING_001','all','universal','soil','15_soil'::text,'stage_general',array['any']::text[],array['land_preparation']::text[],null::int,null::int,null::int,null::int,null::int[],array['ALL']::text[],'If this field''s soil was not tested in the last three years, test it before you add manure. Take soil from the four corners and the centre of the field, 15 to 20 cm deep with a V-shaped cut, mix it well and send one sample to the soil laboratory. Fix the fertilizer by the report.','Soil test before the crop','Government of India, Soil Health Card scheme (PIB document, August 2025): sample 15 to 20 cm deep with a V-shaped cut from four corners and the centre; card issued once every three years. ICAR and the state universities print the dose on a soil-test basis',null::text,9,'cultural',null::text,'all')
) as v(id, crop, grp, cat, cgrp, code, methods, stages, age_from, age_to, off, before, months, seasons, txt, cause, src, region, pr, inp, app, cycle)
on conflict (rule_id) do update set action_text=excluded.action_text, category=excluded.category, canonical_group=excluded.canonical_group, stage_applicable=excluded.stage_applicable, crop_age_days_min=excluded.crop_age_days_min, crop_age_days_max=excluded.crop_age_days_max, stage_offset_days_min=excluded.stage_offset_days_min, stage_offset_days_max=excluded.stage_offset_days_max, schedule_days_before_harvest=excluded.schedule_days_before_harvest, schedule_months=excluded.schedule_months, season_applicable=excluded.season_applicable, scientific_source=excluded.scientific_source;

-- 3. Rules already in the table.
-- Planting method: one rule for each planting season.
update public.decision_rules set action_text='Plant in wet soil: water the furrows first, then press the setts into the wet soil.', season_applicable=array['suru','pre_seasonal']::text[] where rule_id='SUGARCANE_PLANT_WET_OR_DRY_MPKV_001';
update public.decision_rules set action_text=replace(action_text,' Plant adsali cane in dry soil and irrigate afterwards; plant pre-seasonal and suru cane in wet soil.','') where rule_id='SC_PLANT_SEED_RATE_SPACING_MH_D01';
-- Big earthing-up of suru and pre-seasonal cane: at 16 weeks, on the day of its fertilizer dose.
update public.decision_rules set action_text='Do the big earthing-up (final ridging) now, with a tractor-drawn implement where you can. On the same day, first put the fertilizer that is due today along the rows, then ridge the soil over it.', season_applicable=array['suru','pre_seasonal']::text[] where rule_id='SUGARCANE_INTERCULTURE_BIG_EARTHING_WEEK12_16_MPKV_001';
update public.decision_rules set action_text='Do the big earthing-up (final ridging) now, with a tractor-drawn implement where you can. On the same day, first put the fertilizer that is due today along the rows, then ridge the soil over it.', season_applicable=array['suru','pre_seasonal']::text[] where rule_id='SUGARCANE_SETTLING_BIG_EARTHING_MPKV_001';
-- Light earthing-up: the fertilizer goes down first, then the soil.
update public.decision_rules set action_text='Do the light earthing-up now. On the same day, first put the fertilizer that is due today along the rows, then cover it with soil.' where rule_id='SUGARCANE_INTERCULTURE_LIGHT_EARTHING_WEEK6_8_MPKV_001';
update public.decision_rules set action_text='Do the light earthing-up now. On the same day, first put the fertilizer that is due today along the rows, then cover it with soil.' where rule_id='SUGARCANE_SETTLING_LIGHT_EARTHING_MPKV_001';
-- White grub: the first nematode drench belongs to the light earthing-up (page 98), not to the big one.
update public.decision_rules set action_text='Only where white grub has damaged this field before: after the light earthing-up, drench the soil with insect-killing nematodes (Heterorhabditis, WP formulation), 5 kg per acre in 200 litres per acre of water. A second drench follows two months later.', stage_applicable=array['germination','tillering']::text[], crop_age_days_min=42, crop_age_days_max=56, category='pest', canonical_group='03_pest', scientific_source='MPKV Krishi Darshani 2026, sugarcane chapter, printed page 98, table 14 (white grub): nematodes 5 kg per acre in 200 litres of water at the light earthing-up and again two months later; two light traps per acre', sequence_after=null where rule_id='SC_SCH_WHITE_GRUB_EPN_SETT_MPKV_001';
update public.decision_rules set action_text='Only where white grub has damaged this field before: after the light earthing-up, drench the soil with insect-killing nematodes (Heterorhabditis, WP formulation), 5 kg per acre in 200 litres per acre of water. A second drench follows two months later.', stage_applicable=array['establishment','tillering']::text[], stage_offset_days_min=42, stage_offset_days_max=42, category='pest', canonical_group='03_pest', scientific_source='MPKV Krishi Darshani 2026, sugarcane chapter, printed page 98, table 14 (white grub): nematodes 5 kg per acre in 200 litres of water at the light earthing-up and again two months later; two light traps per acre', sequence_after=null where rule_id='SC_SCH_WHITE_GRUB_EPN_MPKV_001';
-- Early shoot borer traps and egg cards: plant protection, so they get their own card.
update public.decision_rules set category='pest', canonical_group='03_pest' where rule_id in ('SC_SCH_TRICHOCARD_ESB_SETT_MPKV_001','SC_SCH_TRICHOCARD_ESB_MPKV_001');
-- Weeds at 30 to 45 days: the farmer who does not spray hoes at this age.
update public.decision_rules set action_text=case when action_text like '%do not want to spray%' then action_text else action_text||' If you do not want to spray, hoe between the rows and pull the weeds by hand now.' end where rule_id='SUGARCANE_WEED_POST_EMERGENCE_DAY30_45_MPKV_001';
-- Seed cane: heat treatment for the diseases that the sett carries (page 96).
update public.decision_rules set action_text='Take seed cane that is 9 to 11 months old, healthy and free of disease, from a seed nursery. Ask for a nursery that was raised from seed cane treated with moist hot air at 54 °C for 2.5 hours: this controls smut, red rot and grassy shoot, which the sett carries. MPKV records 15 to 20 per cent more yield from good seed. Bring fresh nursery seed every three years.', scientific_source='MPKV Krishi Darshani 2026, sugarcane chapter, printed page 87 (selection of seed cane) and printed page 96, table 12 (moist hot air 54 °C, 2.5 hours for smut, red rot and grassy shoot); ICAR-AICRP on Sugarcane, technical bulletin on package of practices (Seed treatment, recommendation 1)' where rule_id='SC_PLANT_SETT_SELECTION_MH_D01';
-- Sett dip: the liquid mixture of page 87 also holds potash bacteria.
update public.decision_rules set action_text='Before planting, dip the setts for 30 minutes in a mixture of three liquid cultures: 0.4 litre per acre of Acetobacter, 0.4 litre per acre of phosphate solubilising bacteria (PSB) and 0.4 litre per acre of potash solubilising bacteria (KSB), in 40 litres per acre of water. Where liquid cultures are not sold, use powder: 4 kg per acre of Acetobacter and 0.5 kg per acre of PSB in the same water. Reduce the chemical fertilizer for this only on the advice of a soil test.', scientific_source='MPKV Krishi Darshani 2026, sugarcane chapter, printed page 87: setts dipped for 30 minutes in 100 litres of water with 10 kg Acetobacter and 1.25 kg PSB, or with 1 litre each of liquid Acetobacter, PSB and potash solubilising bacteria (per hectare; given here per acre); printed page 89 gives the possible saving of fertilizer' where rule_id='SC_NUTR_BIOFERT_MH_D01';
-- Leaf removal and mulch are one job on one day.
update public.decision_rules set action_text='Remove the dry lower leaves from the canes (detrash) now, at about 5 months. Tie the canes together (propping) so that the crop does not lodge. Spread the dry leaves between the rows as a mulch and do not burn them. With this mulch the next irrigation can be given 8 to 10 days later.' where rule_id='SC_MGT_DETRASH_PROP_MH_D01';
update public.decision_rules set action_text='Remove the dry lower leaves a second time, at about 7 months. Tie the canes together (propping) so that the crop does not lodge. Spread the dry leaves between the rows as a mulch and do not burn them. With this mulch the next irrigation can be given 8 to 10 days later.' where rule_id='SUGARCANE_DETRASH_SECOND_7_MONTHS_001';
update public.decision_rules set action_text='Remove the dry lower leaves from the canes (detrash) now, at about 5 months. Tie the canes together (propping) so that the crop does not lodge. Spread the dry leaves between the rows as a mulch and do not burn them. With this mulch the next irrigation can be given 8 to 10 days later.' where rule_id='SUGARCANE_SETTLING_DETRASH_5_MONTHS_001';
update public.decision_rules set action_text='Remove the dry lower leaves a second time, at about 7 months. Tie the canes together (propping) so that the crop does not lodge. Spread the dry leaves between the rows as a mulch and do not burn them. With this mulch the next irrigation can be given 8 to 10 days later.' where rule_id='SUGARCANE_SETTLING_DETRASH_7_MONTHS_001';
update public.decision_rules set schedule_replaces_rule_ids=array['SC_MGT_TRASH_MULCH_MH_DRAFT_001'] where rule_id in ('SC_MGT_DETRASH_PROP_MH_D01','SUGARCANE_SETTLING_DETRASH_5_MONTHS_001');
-- Days between two irrigations, printed for each season of the year (page 91). Months: the seasons of the India Meteorological Department.
update public.decision_rules set irrigation_interval_seasons='[{"season": "summer", "months": [3, 4, 5], "min_days": 8, "max_days": 10}, {"season": "monsoon", "months": [6, 7, 8, 9], "min_days": 14, "max_days": 15, "note": "Do not irrigate while rain keeps the soil wet, and let extra rain water run out of the field."}, {"season": "winter", "months": [10, 11, 12, 1, 2], "min_days": 18, "max_days": 20}]'::jsonb, action_text=regexp_replace(action_text,' Irrigate every 8 to 10 days in summer, every 14 to 15 days in the monsoon and every 18 to 20 days in winter, adjusted to the crop''s need\.','') where rule_id in ('SUGARCANE_IRRIG_STAGE_WATER_GERMINATION_MPKV_001','SUGARCANE_IRRIG_STAGE_WATER_TILLERING_MPKV_001','SUGARCANE_IRRIG_STAGE_WATER_GRAND_GROWTH_MPKV_001','SUGARCANE_IRRIG_STAGE_WATER_MATURITY_MPKV_001','SUGARCANE_SETTLING_WATER_FIRST_2_MONTHS_MPKV_001','SC_IRRIG_SCHEDULE_TILLERING_MH_D01');
update public.decision_rules set action_text='Under furrow irrigation, water the cane by the season of the year. Give lighter irrigations until the big earthing-up and fuller ones after it.' where rule_id='SC_IRRIG_SCHEDULE_TILLERING_MH_D01';
-- The stage rules above now say this for plant cane; the general sentence stays for the first months of a ratoon.
update public.decision_rules set schedule_replaces_rule_ids=(select array_agg(distinct x) from unnest(coalesce(schedule_replaces_rule_ids,'{}'::text[])||array['SC_IRRIG_SCHEDULE_TILLERING_MH_D01']) x) where rule_id in ('SUGARCANE_IRRIG_STAGE_WATER_GERMINATION_MPKV_001','SUGARCANE_SETTLING_WATER_FIRST_2_MONTHS_MPKV_001');
-- 2,4-D at 75 days (page 332): only where the label waiting time of 300 days fits before harvest.
insert into public.decision_rules (rule_id, crop_code, crop_group, category, canonical_group, condition_code, cultivation_method_applicable, stage_applicable, crop_age_days_min, crop_age_days_max, action_text, cause, scientific_source, region_code, scope, university_code, university_source, priority, input_class, application_method, crop_cycle, growth_stage, trigger_class, action_type, rule_intent, response_severity, interaction_type, canonical_status, verification_status, active_ingredient, chemical_class, dosage_per_acre, water_volume_per_acre, phi_days, phi_status, phi_source, contraindications, regulatory_status, farmer_safety_level, uncertainty_handling_mode, requires_field_action, is_active, is_safety_block, expert_approved, approved_by, approval_date, data_authority_rank, confidence_score, risk_level, conditions_json, season_applicable, variety_applicable, soil_type_applicable, climate_zone_applicable, irrigation_method_applicable, affected_crops)
select 'SUGARCANE_WEED_CLIMBERS_24D_DAY75_MPKV_001', t.crop_code, t.crop_group, 'weed', t.canonical_group, t.condition_code, t.cultivation_method_applicable, array['tillering'], 75, 80,
 'Only if climbing or broad-leaved weeds have come up in the cane: spray 2,4-D sodium salt 80% WP, 1 to 1.3 kg per acre in 240 to 360 litres of water, on the weeds between the rows. Do not use it where a pulse, oilseed or vegetable is grown with the cane.',
 'Climbing and broad-leaved weeds at 75 days', 'MPKV Krishi Darshani 2026, integrated weed management chapter, printed page 332, sugarcane table, row 4: 2,4-D at 75 days after planting controls climbing weeds; dose, water and waiting period as on the CIB&RC list of herbicides (up to 30.09.2026): 2.5 to 3.25 kg per hectare in 600 to 900 litres, 300 days',
 t.region_code, t.scope, t.university_code, t.university_source, 6, t.input_class, t.application_method, t.crop_cycle, 'tillering', t.trigger_class, t.action_type, t.rule_intent, t.response_severity, t.interaction_type, t.canonical_status, t.verification_status,
 '2,4-D sodium salt 80% WP', 'phenoxy', '1 to 1.3 kg/acre', '240 to 360 L/acre', 300, 'PHI_REQUIRED_VERIFIED', 'CIB&RC major uses of herbicides, up to 30.09.2026', array['Do not spray when wind can carry it to cotton, grapes, vegetables, pulses or other broad-leaved crops nearby','Use only the dose printed on the product label','Wear gloves, a mask and full clothing while mixing and spraying','Wait 300 days after this spray before cutting the cane'], t.regulatory_status, t.farmer_safety_level, t.uncertainty_handling_mode, true, true, false, true, 'agronomy source review 2026-12-29 c', now(), 70, 0.8, t.risk_level, t.conditions_json, array['adsali','pre_seasonal'], t.variety_applicable, t.soil_type_applicable, t.climate_zone_applicable, t.irrigation_method_applicable, t.affected_crops
from public.decision_rules t where t.rule_id='SUGARCANE_WEED_POST_EMERGENCE_DAY30_45_MPKV_001'
on conflict (rule_id) do nothing;

-- 4. Fertilizer: the printed split of adsali Co 86032 is put back, and the pre-seasonal dose of the variety is added.
update public.fertilizer_recommendation_master set split_schedule='[{"das":0,"nutrient":"N","percent":10},{"das":0,"nutrient":"P2O5","percent":50},{"das":0,"nutrient":"K2O","percent":50},{"das":42,"nutrient":"N","percent":40},{"das":90,"nutrient":"N","percent":10},{"das":126,"nutrient":"N","percent":40},{"das":126,"nutrient":"P2O5","percent":50},{"das":126,"nutrient":"K2O","percent":50}]', source='MPKV Krishi Darshani 2026, sugarcane chapter, printed page 89, table 3 (season-wise fertilizer schedule, kg per acre): adsali, variety Co 86032, 200:85:85 kg per acre (25 per cent more than the season dose, as the table footnote states); nitrogen 10% at planting, 40% at 6-8 weeks, 10% at 12-16 weeks and 40% at big earthing-up; phosphorus and potash half at planting and half at big earthing-up. Big earthing-up of adsali cane is dated at 18 weeks (MPKV Research Recommendations 2026, item 15: 18 to 20 weeks).' where id='8b05e013-f1ef-4b5f-824b-e5dc40d88e16';
insert into public.fertilizer_recommendation_master
select (jsonb_populate_record(t, jsonb_build_object('id','5c1f0a52-6d0e-4d1b-9b7e-86032c0a0b01','variety_id','27e695ee-ddc8-4e37-a405-183f29a1503c','n_kg_ha',400,'p2o5_kg_ha',212.5,'k2o_kg_ha',212.5,'cultivation_context','pre seasonal plant crop, variety Co 86032','source','MPKV Krishi Darshani 2026, sugarcane chapter, printed page 89, table 3: pre-seasonal, variety Co 86032, total printed as 160:85:85 kg per acre (urea 347, single super phosphate 531, muriate of potash 142 kg). The footnote of 25 per cent more than 136 would give 170 kg nitrogen; the printed total and its urea figure (160) are used. Split as for the season dose: nitrogen 10, 40, 10 and 40% at planting, 6-8 weeks, 12-16 weeks and big earthing-up; phosphorus and potash half at planting and half at big earthing-up'))).*
from public.fertilizer_recommendation_master t where t.id='a3c00ba7-930f-4a2c-8c3a-beb700ce97af'
and not exists (select 1 from public.fertilizer_recommendation_master where id='5c1f0a52-6d0e-4d1b-9b7e-86032c0a0b01');

-- 5. Scouting: diseases and pests that MPKV names for Maharashtra (pages 96 and 97), and early shoot borer in the first two months.
update public.hypothesis_master set important_in_regions=(select array_agg(distinct x order by x) from unnest(coalesce(important_in_regions,'{}'::text[])||array['IN-MH']) x) where hypothesis_id in ('SC_SMUT','SC_GRASSY_SHOOT','SC_RED_ROT','SC_POKKAH_BOENG','SC_RUST_COMMON','SC_BROWN_SPOT','SC_WILT','SC_MOSAIC','SC_PINEAPPLE_DISEASE','SC_ROOT_BORER','SC_RAT') and not ('IN-MH'=any(coalesce(important_in_regions,'{}'::text[])));
update public.hypothesis_conditions set value_json=jsonb_set(value_json,'{stages}',(value_json->'stages')||'["germination"]'::jsonb) where hypothesis_id='SC_EARLY_SHOOT_BORER' and condition_type='STAGE' and jsonb_typeof(value_json->'stages')='array' and not (value_json->'stages' ? 'germination');

-- Marathi names as MPKV prints them (pages 96 and 97), so the farmer reads the word he knows.
update public.hypothesis_master h set cause_name_mr=v.mr from (values ('SC_EARLY_SHOOT_BORER','खोड कीड'),('SC_INTERNODE_BORER','कांडी कीड'),('SC_TOP_BORER','शेंडे कीड'),('SC_WHITE_GRUB','हुमणी'),('SC_WOOLLY_APHID','लोकरी मावा'),('SC_MEALYBUG','पिठ्या ढेकूण'),('SC_PYRILLA','पाकोळी (पायरीला)'),('SC_ROOT_BORER','मुळे पोखरणारी कीड'),('SC_SMUT','चाबूक काणी'),('SC_GRASSY_SHOOT','गवताळ वाढ'),('SC_WILT','मर रोग'),('SC_RUST_COMMON','तांबेरा'),('SC_POKKAH_BOENG','पोक्का बोईंग'),('SC_BROWN_SPOT','पानावरील तपकिरी ठिपके'),('SC_THRIPS','फुलकिडे')) as v(id,mr) where h.hypothesis_id=v.id and h.cause_name_mr is distinct from v.mr;

-- 6. Crop stage of a land: only the stage record of the present crop season counts.
CREATE OR REPLACE FUNCTION public.resolve_crop_phenology(p_crop_code text, p_crop_cycle text, p_cultivation_method text, p_variety_id uuid, p_sow_date date, p_transplant_date date, p_current_gdd numeric, p_as_of date DEFAULT CURRENT_DATE, p_land_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(stage_uuid uuid, stage_code text, growth_stage text, crop_code text, crop_cycle text, cultivation_method text, previous_stage_uuid uuid, next_stage_uuid uuid, expected_transition_date date, reference_system text, phenology_model text, current_das integer, current_dat integer, current_gdd numeric, expected_height_cm_min numeric, expected_height_cm_max numeric, expected_leaf_count_min integer, expected_leaf_count_max integer, expected_ndvi_min numeric, expected_ndvi_max numeric, phenology_index numeric, confidence numeric, evidence_sources text[], source text, resolver_version integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_crop_code          text := lower(coalesce(p_crop_code, ''));
  v_crop_cycle         text := lower(coalesce(p_crop_cycle, ''));
  v_cultivation_method text := lower(nullif(p_cultivation_method, ''));
  v_das                integer;
  v_dat                integer;
  v_stage              record;
  v_vpp                record;
  v_prev               uuid;
  v_next               uuid;
  v_next_das_min       integer;
  v_evidence           text[] := ARRAY[]::text[];
  v_confidence         numeric := 0.5;
  v_source             text := 'das_provisional';
  v_variety_source     text;
  v_gdd_target         numeric;
  v_phen_index         numeric;
  v_transition_match   record;
  v_new_stage          record;
  v_ledger             record;
  v_gate               record;
  v_stage_day          integer;
  v_next_ref           text;
  v_canon              record;
BEGIN
  IF v_crop_code = '' OR p_sow_date IS NULL THEN RETURN; END IF;

  v_das := (p_as_of - p_sow_date);
  v_dat := CASE WHEN p_transplant_date IS NOT NULL THEN (p_as_of - p_transplant_date) END;

  IF v_cultivation_method IS NOT NULL THEN
    v_evidence := v_evidence || ARRAY['cultivation_method:' || v_cultivation_method];
  END IF;

  IF p_land_id IS NOT NULL THEN
    SELECT stl.to_stage_uuid, stl.confidence, stl.trigger_type, stl.evaluated_at
      INTO v_ledger
      FROM public.stage_transition_log stl
      JOIN public.crop_stage_master csm ON csm.id = stl.to_stage_uuid
     WHERE stl.land_id = p_land_id
       AND coalesce((stl.evidence->>'applied')::boolean, true)
       AND lower(csm.crop_code) = v_crop_code
       AND stl.evaluated_at::date >= p_sow_date
       AND coalesce(stl.trigger_type,'') NOT LIKE 'germination_gate%'
       -- 2026-12-29: the record must be of THIS crop season. A land whose schedule was made again with another
       -- planting method or planting date kept the stage of the old one (seedling stage on a crop planted as setts).
       AND (v_cultivation_method IS NULL OR csm.cultivation_method IS NULL
            OR lower(csm.cultivation_method) IN ('any', v_cultivation_method, lower(coalesce(public.fn_effective_method(csm.crop_code, v_cultivation_method), v_cultivation_method))))
       AND (stl.evidence->>'sow_date' IS NULL OR stl.evidence->>'sow_date' = p_sow_date::text)
     ORDER BY stl.evaluated_at DESC
     LIMIT 1;

    IF v_ledger.to_stage_uuid IS NOT NULL THEN
      SELECT csm.* INTO v_stage
        FROM public.crop_stage_master csm
       WHERE csm.id = v_ledger.to_stage_uuid;
      IF FOUND THEN
        IF lower(coalesce(v_ledger.trigger_type, '')) IN ('das', 'dat', 'autonomous_init') THEN
          v_source     := 'das_ledger_provisional';
          v_confidence := least(0.5, coalesce(v_ledger.confidence, 0.5));
        ELSE
          v_source     := 'biological_ledger';
          v_confidence := greatest(0.85, coalesce(v_ledger.confidence, 0.85));
        END IF;
        v_evidence := v_evidence || ARRAY[
          'ledger_trigger:' || coalesce(v_ledger.trigger_type, 'unknown'),
          'ledger_at:' || v_ledger.evaluated_at::date::text
        ];
      END IF;
    END IF;
  END IF;

  IF v_stage IS NULL THEN
    SELECT csm.* INTO v_stage
      FROM public.crop_stage_master csm
     WHERE csm.is_active
       AND lower(csm.crop_code) = v_crop_code
       AND (
             v_crop_cycle = ''
          OR coalesce(lower(csm.crop_cycle),'') = ''
          OR lower(csm.crop_cycle) = v_crop_cycle
       )
       AND csm.cultivation_method IS NOT NULL
       AND (
             lower(csm.cultivation_method) = 'any'
          OR (v_cultivation_method IS NOT NULL
              AND lower(csm.cultivation_method) = v_cultivation_method)
       )
       AND coalesce(csm.stage_node_type,'') NOT IN ('operational','alias')
       AND (
             CASE lower(coalesce(csm.das_reference, 'sowing'))
               WHEN 'transplanting' THEN
                 (v_dat IS NOT NULL AND v_dat BETWEEN coalesce(csm.das_min, 0) AND coalesce(csm.das_max, 9999))
               WHEN 'nursery_sowing' THEN
                 (v_das BETWEEN coalesce(csm.das_min, 0) AND coalesce(csm.das_max, 9999))
               WHEN 'planting' THEN
                 (v_das BETWEEN coalesce(csm.das_min, 0) AND coalesce(csm.das_max, 9999))
               WHEN 'ratoon_initiation' THEN
                 (v_das BETWEEN coalesce(csm.das_min, 0) AND coalesce(csm.das_max, 9999))
               ELSE
                 (v_das BETWEEN coalesce(csm.das_min, 0) AND coalesce(csm.das_max, 9999))
             END
           )
     ORDER BY
       (v_cultivation_method IS NOT NULL AND lower(csm.cultivation_method) = v_cultivation_method) DESC,
       (lower(csm.cultivation_method) = 'any') DESC,
       (lower(csm.crop_cycle) = v_crop_cycle) DESC NULLS LAST,
       (coalesce(csm.stage_node_type,'') = 'biological') DESC,
       csm.das_min ASC
     LIMIT 1;

    IF NOT FOUND THEN RETURN; END IF;
    v_source     := 'das_provisional';
    v_confidence := 0.5;
    v_evidence   := v_evidence || ARRAY[
      'das_window:' || v_das::text,
      'day_anchor:' || lower(coalesce(v_stage.das_reference,'sowing')),
      CASE WHEN v_dat IS NOT NULL THEN 'dat:' || v_dat::text ELSE 'dat:none' END
    ];
  END IF;

  IF p_land_id IS NOT NULL AND v_ledger.to_stage_uuid IS NOT NULL THEN
    SELECT est.rule_id, est.to_stage_uuid, est.confidence AS match_confidence, est.trigger_type
      INTO v_transition_match
      FROM public.evaluate_stage_transitions(p_land_id, v_stage.id) est
     WHERE est.matched
     ORDER BY est.priority DESC
     LIMIT 1;

    IF v_transition_match.to_stage_uuid IS NOT NULL THEN
      SELECT csm.* INTO v_new_stage
        FROM public.crop_stage_master csm
       WHERE csm.id = v_transition_match.to_stage_uuid;
      IF FOUND THEN
        v_evidence := v_evidence || ARRAY[
          'transition_rule:' || v_transition_match.rule_id::text,
          'transition_trigger:' || v_transition_match.trigger_type
        ];
        IF lower(coalesce(v_transition_match.trigger_type,'')) IN ('das','dat') THEN
          v_confidence := least(0.5, greatest(v_confidence, coalesce(v_transition_match.match_confidence, 0.5)));
        ELSE
          v_confidence := greatest(v_confidence, coalesce(v_transition_match.match_confidence, 0.85));
          v_source     := 'evidence_transition';
        END IF;
        v_stage := v_new_stage;
      END IF;
    END IF;
  END IF;

  IF p_land_id IS NOT NULL AND v_source IN ('das_provisional','das_ledger_provisional') THEN
    SELECT gs.state, gs.held_stage_uuid INTO v_gate
      FROM public.stage_gate_state gs
     WHERE gs.land_id = p_land_id
       AND gs.gate = 'GERMINATION'
       AND gs.state IN ('waiting','conditions_favorable','failure_suspected');
    IF v_gate.held_stage_uuid IS NOT NULL AND v_gate.held_stage_uuid <> v_stage.id THEN
      SELECT csm.* INTO v_stage
        FROM public.crop_stage_master csm WHERE csm.id = v_gate.held_stage_uuid;
      IF FOUND THEN
        v_source     := 'gate_constrained_calendar';
        v_confidence := least(v_confidence, 0.5);
        v_evidence   := v_evidence || ARRAY['gate:GERMINATION:' || v_gate.state];
      END IF;
    END IF;
  END IF;

  -- 2026-12-12: an operation row (harvest, planting ...) or an alternative-name row is not a biological
  -- stage. Report the biological stage it points to (crop_stage_master.canonical_stage_id) and keep the
  -- original row name in the evidence. A row with no pointer is returned as before.
  IF coalesce(v_stage.stage_node_type,'') IN ('operational','alias') AND v_stage.canonical_stage_id IS NOT NULL THEN
    SELECT csm.* INTO v_canon
      FROM public.crop_stage_master csm
     WHERE csm.id = v_stage.canonical_stage_id AND csm.is_active;
    IF FOUND THEN
      v_evidence := v_evidence || ARRAY['resolved_from:' || lower(v_stage.growth_stage)];
      v_stage := v_canon;
    END IF;
  END IF;

  IF p_variety_id IS NOT NULL THEN
    SELECT vpp.* INTO v_vpp
      FROM public.variety_phenology_profile vpp
     WHERE vpp.is_active
       AND lower(vpp.crop_code) = v_crop_code
       AND vpp.variety_id = p_variety_id
       AND vpp.stage_uuid = v_stage.id
     ORDER BY (lower(coalesce(vpp.crop_cycle,'')) = v_crop_cycle) DESC NULLS LAST
     LIMIT 1;

    IF FOUND THEN
      v_variety_source := 'variety_profile:' || p_variety_id::text;
      IF v_source NOT IN ('das_provisional','das_ledger_provisional') THEN
        v_confidence := greatest(v_confidence, 0.90);
      END IF;
    END IF;
  END IF;

  IF v_vpp IS NULL THEN
    SELECT vpp.* INTO v_vpp
      FROM public.variety_phenology_profile vpp
     WHERE vpp.is_active
       AND lower(vpp.crop_code) = v_crop_code
       AND vpp.variety_id IS NULL
       AND vpp.stage_uuid = v_stage.id
     ORDER BY (lower(coalesce(vpp.crop_cycle,'')) = v_crop_cycle) DESC NULLS LAST
     LIMIT 1;

    IF FOUND THEN
      v_variety_source := 'variety_profile:generic';
    END IF;
  END IF;

  v_prev := v_stage.prev_stage_id;
  IF v_prev IS NULL THEN
    SELECT csm.id INTO v_prev
      FROM public.crop_stage_master csm
     WHERE csm.is_active
       AND lower(csm.crop_code) = v_crop_code
       AND csm.cultivation_method IS NOT NULL
       AND (
             lower(csm.cultivation_method) = 'any'
          OR (v_cultivation_method IS NOT NULL
              AND lower(csm.cultivation_method) = v_cultivation_method)
       )
       AND coalesce(csm.stage_node_type,'') NOT IN ('operational','alias')
       AND lower(coalesce(csm.das_reference,'sowing')) = lower(coalesce(v_stage.das_reference,'sowing'))
       AND csm.das_max IS NOT NULL
       AND csm.das_max < coalesce(v_stage.das_min, 0)
     ORDER BY csm.das_max DESC
     LIMIT 1;
  END IF;

  v_next := v_stage.next_stage_id;
  IF v_next IS NOT NULL THEN
    SELECT csm.das_min, lower(coalesce(csm.das_reference,'sowing'))
      INTO v_next_das_min, v_next_ref
      FROM public.crop_stage_master csm WHERE csm.id = v_next;
  ELSE
    SELECT csm.id, csm.das_min, lower(coalesce(csm.das_reference,'sowing'))
      INTO v_next, v_next_das_min, v_next_ref
      FROM public.crop_stage_master csm
     WHERE csm.is_active
       AND lower(csm.crop_code) = v_crop_code
       AND csm.cultivation_method IS NOT NULL
       AND (
             lower(csm.cultivation_method) = 'any'
          OR (v_cultivation_method IS NOT NULL
              AND lower(csm.cultivation_method) = v_cultivation_method)
       )
       AND coalesce(csm.stage_node_type,'') NOT IN ('operational','alias')
       AND lower(coalesce(csm.das_reference,'sowing')) = lower(coalesce(v_stage.das_reference,'sowing'))
       AND csm.das_min IS NOT NULL
       AND csm.das_min > coalesce(v_stage.das_max, 9999)
     ORDER BY csm.das_min ASC
     LIMIT 1;
  END IF;

  v_stage_day := CASE
    WHEN lower(coalesce(v_stage.das_reference,'sowing')) = 'transplanting' THEN v_dat
    ELSE v_das
  END;

  IF p_current_gdd IS NOT NULL AND v_stage.gdd_max IS NOT NULL AND v_stage.gdd_max > 0 THEN
    v_gdd_target := v_stage.gdd_max;
    v_phen_index := least(1.0, greatest(0.0, p_current_gdd / v_gdd_target));
  ELSIF v_stage_day IS NOT NULL
        AND v_stage.das_max IS NOT NULL AND v_stage.das_max > coalesce(v_stage.das_min, 0) THEN
    v_phen_index := least(1.0, greatest(0.0,
      (v_stage_day - coalesce(v_stage.das_min, 0))::numeric
      / greatest(1, v_stage.das_max - coalesce(v_stage.das_min, 0))::numeric));
  ELSE
    v_phen_index := NULL;
  END IF;

  IF v_stage.boundary_grace_days IS NOT NULL AND v_stage_day IS NOT NULL THEN
    IF v_stage.das_max IS NOT NULL
       AND (v_stage.das_max - v_stage_day) BETWEEN 0 AND v_stage.boundary_grace_days THEN
      v_evidence := v_evidence || ARRAY['boundary_zone:approaching_next_stage'];
    ELSIF (v_stage_day - coalesce(v_stage.das_min, 0)) BETWEEN 0 AND v_stage.boundary_grace_days THEN
      v_evidence := v_evidence || ARRAY['boundary_zone:recently_entered'];
    END IF;
  END IF;

  IF v_variety_source IS NOT NULL THEN
    v_evidence := v_evidence || ARRAY[v_variety_source];
  END IF;

  RETURN QUERY
  SELECT
    v_stage.id,
    v_stage.stage_code,
    v_stage.growth_stage,
    upper(v_crop_code),
    nullif(v_crop_cycle, ''),
    coalesce(nullif(lower(v_stage.cultivation_method), ''), v_cultivation_method),
    v_prev,
    v_next,
    CASE
      WHEN v_next_das_min IS NULL THEN NULL
      WHEN v_next_ref = 'transplanting' THEN
        CASE WHEN p_transplant_date IS NOT NULL THEN (p_transplant_date + v_next_das_min) END
      ELSE (p_sow_date + v_next_das_min)
    END,
    coalesce(v_stage.reference_system, 'BBCH'),
    coalesce(v_stage.phenology_model, 'crop_stage_master'),
    v_das,
    v_dat,
    p_current_gdd,
    coalesce(v_vpp.expected_height_cm_min, v_stage.expected_height_cm_min),
    coalesce(v_vpp.expected_height_cm_max, v_stage.expected_height_cm_max),
    coalesce(v_vpp.expected_leaf_count_min, v_stage.expected_leaf_count_min),
    coalesce(v_vpp.expected_leaf_count_max, v_stage.expected_leaf_count_max),
    coalesce(v_vpp.expected_ndvi_min, v_stage.expected_ndvi_min),
    coalesce(v_vpp.expected_ndvi_max, v_stage.expected_ndvi_max),
    v_phen_index,
    v_confidence,
    v_evidence,
    v_source,
    9;
END;
$function$;

CREATE OR REPLACE FUNCTION public.initialize_crop_cycle_stage(p_land_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_phen   record;
  v_crop   text;
  v_sow    date;
  v_exists boolean;
  v_method text;
BEGIN
  SELECT lower(nullif(cc.cultivation_method,'')) INTO v_method FROM public.resolve_crop_context(p_land_id) cc;

  -- Sowing date: the land's crop-context authority (public.resolve_crop_context) = the active
  -- schedule's sowing date while the land has an active crop cycle.
  SELECT lower(coalesce((SELECT bp.crop_code FROM public.resolve_biological_profile(p_land_id) bp LIMIT 1),'')),
         (SELECT cc.sowing_date FROM public.resolve_crop_context(p_land_id) cc)
    INTO v_crop, v_sow
    FROM public.lands l
   WHERE l.id = p_land_id;

  IF v_crop IS NULL OR v_crop = '' THEN
    RETURN jsonb_build_object('ok', true, 'initialized', false, 'reason', 'no_crop');
  END IF;

  IF v_sow IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'initialized', false, 'reason', 'no_sow_date');
  END IF;

  SELECT EXISTS (
    SELECT 1
      FROM public.stage_transition_log stl
      JOIN public.crop_stage_master csm ON csm.id = stl.to_stage_uuid
     WHERE stl.land_id = p_land_id
       AND lower(csm.crop_code) = v_crop
       AND stl.evaluated_at::date >= v_sow
       AND coalesce((stl.evidence->>'applied')::boolean, true)
       -- 2026-12-29: a record of another planting date or method of the same crop is not this season's start.
       AND (stl.evidence->>'sow_date' IS NULL OR stl.evidence->>'sow_date' = v_sow::text)
       AND (v_method IS NULL OR csm.cultivation_method IS NULL
            OR lower(csm.cultivation_method) IN ('any', v_method, lower(coalesce(public.fn_effective_method(csm.crop_code, v_method), v_method))))
  ) INTO v_exists;

  IF v_exists THEN
    RETURN jsonb_build_object('ok', true, 'initialized', false, 'reason', 'already_anchored');
  END IF;

  SELECT r.stage_uuid, r.stage_code
    INTO v_phen
    FROM public.resolve_crop_phenology(p_land_id) r
   LIMIT 1;

  IF v_phen.stage_uuid IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'initialized', false, 'reason', 'stage_unresolved');
  END IF;

  INSERT INTO public.stage_transition_log(
    land_id, from_stage_uuid, to_stage_uuid, rule_id,
    trigger_type, confidence, evidence
  ) VALUES (
    p_land_id, NULL, v_phen.stage_uuid, NULL,
    'autonomous_init', 0.50,
    jsonb_build_object(
      'applied',       true,
      'blocked',       false,
      'reason',        'autonomous_cycle_initialization',
      'to_stage_code', v_phen.stage_code,
      'trigger',       'autonomous_init',
      'crop_code',     v_crop,
      'sow_date',      v_sow,
      'cycle_key',     v_crop || ':' || v_sow::text,
      'evidence_tier', 'calendar'
    )
  );

  RETURN jsonb_build_object(
    'ok', true, 'initialized', true,
    'stage', v_phen.stage_code,
    'cycle_key', v_crop || ':' || v_sow::text
  );
END;
$function$;

-- 7. Bring the stage shown on every land with a running crop up to date (the same job that runs every night).
select public.run_daily_phenology();

-- 8. Check row: every value must equal the number in its name.
select
 (select count(*) from information_schema.columns where table_schema='public' and table_name='decision_rules' and column_name in ('schedule_months','irrigation_interval_seasons')) as new_columns_2,
 (select count(*) from public.decision_rules where approved_by='agronomy source review 2026-12-29 c' and is_active) as new_rules_16,
 (select count(*) from public.decision_rules where irrigation_interval_seasons is not null) as water_by_season_6,
 (select count(*) from public.decision_rules where rule_id in ('SUGARCANE_PLANT_WET_OR_DRY_MPKV_001','SUGARCANE_INTERCULTURE_BIG_EARTHING_WEEK12_16_MPKV_001','SUGARCANE_SETTLING_BIG_EARTHING_MPKV_001') and season_applicable @> array['suru','pre_seasonal']) as season_rules_3,
 (select count(*) from public.fertilizer_recommendation_master where id in ('8b05e013-f1ef-4b5f-824b-e5dc40d88e16','5c1f0a52-6d0e-4d1b-9b7e-86032c0a0b01') and split_schedule::text like '%40%' and variety_id is not null) as co86032_doses_2,
 (select count(*) from public.hypothesis_master where hypothesis_id in ('SC_SMUT','SC_GRASSY_SHOOT','SC_RED_ROT','SC_POKKAH_BOENG','SC_RUST_COMMON','SC_BROWN_SPOT','SC_WILT','SC_MOSAIC','SC_PINEAPPLE_DISEASE','SC_ROOT_BORER','SC_RAT') and 'IN-MH'=any(important_in_regions)) as scouting_names_11,
 (select count(*) from public.lands l cross join lateral public.resolve_crop_phenology(l.id) r where r.stage_uuid is distinct from l.stage_uuid) as lands_with_old_stage_0;
