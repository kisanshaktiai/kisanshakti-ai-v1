-- Wheat, Maharashtra, irrigated: the regional stage calendar.
-- Source: MPKV Krishi Darshani 2026, wheat chapter (registry code MPKV_KRISHI_DARSHANI_2026):
--   * water management, critical stages (printed page 49): crown root initiation 18-20 days,
--     maximum tillering 30-35, jointing 45-50, flowering 60-65, milk 80-85, grain filling 95-100;
--   * variety table (printed pages 46-47): the ten recommended varieties mature in 102 to 122 days.
--
-- HOW EACH ROW IS DERIVED (nothing is interpolated):
--   * A stage begins on the day the source prints for it and runs until the day before the next
--     printed stage begins. printed_from_day / printed_to_day keep the days exactly as printed.
--   * Tillering keeps its crop-level first day (25); the source prints only MAXIMUM tillering (30-35).
--   * Booting, heading and maturity have no printed Maharashtra day. They are left out of this
--     region's calendar (stage_present = false) instead of staying at the north-India days,
--     which fall AFTER the printed flowering day.
--   * Harvest is the printed range of days to maturity of the ten recommended varieties.
--   * Germination, seedling and crown root initiation (18-24) already agree with the source.
--
-- Scope: region IN-MH, direct_seeded, water regime irrigated (the source's irrigation schedule).
-- Rainfed wheat in Maharashtra keeps the crop-level calendar until its own source is loaded.
--
-- LIVE EFFECT: yes, once the reader is deployed. A wheat schedule generated or regenerated on an
-- irrigated Maharashtra land then uses these days (flowering day 60, harvest day 102).
-- Existing schedules do not change. The daily farm-state stage (DB functions) still reads the
-- crop-level calendar; it is not changed by this file.
--
-- Safe to run twice. No DROP, no DELETE.
-- Rollback (no delete):
--   UPDATE public.crop_stage_regional_window SET is_active = false WHERE crop_code = 'wheat' AND region_code = 'IN-MH';
--   UPDATE public.decision_rules SET stage_applicable = ARRAY['booting']
--    WHERE rule_id = 'WHEAT_NUTR_FOLIAR_NPK_19_19_19_DAY70_MPKV_001';

INSERT INTO public.crop_stage_regional_window
  (crop_code, stage_uuid, region_code, cultivation_method, water_regime, stage_present,
   das_min_override, das_max_override, das_reference, printed_from_day, printed_to_day,
   derivation, source_code, source_locator, source_excerpt, notes, review_status)
SELECT 'wheat', s.id, 'IN-MH', 'direct_seeded', 'irrigated', v.present,
       v.das_min, v.das_max, CASE WHEN v.present THEN 'sowing' END, v.printed_from, v.printed_to,
       v.derivation, 'MPKV_KRISHI_DARSHANI_2026', v.locator, v.excerpt, v.notes, 'approved'
FROM (VALUES
  ('WHEAT_TILLERING', true, 25, 44, 30, 35,
   'first_day_kept_from_crop_level_row__end_at_day_before_next_printed_stage',
   'Wheat chapter, printed page 49, water management, critical stages',
   'Translated from Marathi: maximum tillering stage, 30 to 35 days after sowing',
   'The source prints only the maximum-tillering days. The first day (25) is the crop-level one; the stage ends the day before printed jointing (45).'),
  ('WHEAT_JOINTING', true, 45, 59, 45, 50,
   'start_as_printed__end_at_day_before_next_printed_stage',
   'Wheat chapter, printed page 49, water management, critical stages',
   'Translated from Marathi: jointing stage, 45 to 50 days after sowing',
   'Ends the day before printed flowering (60).'),
  ('WHEAT_BOOTING', false, NULL, NULL, NULL, NULL,
   'stage_not_printed_in_regional_source',
   'Wheat chapter, printed page 49, water management, critical stages',
   NULL,
   'No Maharashtra day is printed for booting. The crop-level days (70-84) fall after the printed flowering day (60-65), so the stage is left out of this calendar.'),
  ('WHEAT_HEADING', false, NULL, NULL, NULL, NULL,
   'stage_not_printed_in_regional_source',
   'Wheat chapter, printed page 49, water management, critical stages',
   NULL,
   'No Maharashtra day is printed for heading. The crop-level days (85-94) fall after the printed flowering day (60-65), so the stage is left out of this calendar.'),
  ('WHEAT_FLOWERING', true, 60, 79, 60, 65,
   'start_as_printed__end_at_day_before_next_printed_stage',
   'Wheat chapter, printed page 49, water management, critical stages',
   'Translated from Marathi: flowering stage, 60 to 65 days after sowing',
   'Ends the day before the printed milk stage (80).'),
  ('WHEAT_GRAIN_FILLING', true, 80, 101, 80, 100,
   'start_as_printed__end_at_day_before_harvest_window',
   'Wheat chapter, printed page 49, water management, critical stages',
   'Translated from Marathi: milk stage, 80 to 85 days; grain filling stage, 95 to 100 days after sowing',
   'Two printed stages (milk 80-85, grain filling 95-100) fall inside this one stage row. Ends the day before the earliest printed variety maturity (102).'),
  ('WHEAT_MATURITY', false, NULL, NULL, NULL, NULL,
   'stage_not_printed_in_regional_source',
   'Wheat chapter, printed pages 46-47, variety table',
   NULL,
   'No separate maturity window is printed. The printed days to maturity are carried by the harvest stage.'),
  ('WHEAT_HARVEST', true, 102, 122, 102, 122,
   'range_of_printed_variety_durations',
   'Wheat chapter, printed pages 46-47, variety table (duration in days of the ten recommended varieties)',
   'Durations as printed: 108-122, 105-110, 105-110, 103-108, 110-120, 105-110, 105-110, 110-115, 102-105, 110-115 days',
   'The harvest date of a schedule still follows the selected variety''s own sourced duration where one is recorded. The chapter gives harvest at 15 percent grain moisture.')
) AS v(stage_code, present, das_min, das_max, printed_from, printed_to, derivation, locator, excerpt, notes)
JOIN public.crop_stage_master s
  ON s.crop_code = 'wheat' AND s.stage_code = v.stage_code AND s.cultivation_method = 'direct_seeded' AND s.is_active
ON CONFLICT ON CONSTRAINT crop_stage_regional_window_row_key DO NOTHING;

-- The second 19:19:19 spray (day 70, an IN-MH rule) was tied to booting only. Day 70 is in the
-- flowering stage of the Maharashtra calendar and in booting of the crop-level one. It now names both,
-- so it is placed on day 70 under either calendar.
UPDATE public.decision_rules
   SET stage_applicable = ARRAY['booting', 'flowering']
 WHERE rule_id = 'WHEAT_NUTR_FOLIAR_NPK_19_19_19_DAY70_MPKV_001'
   AND stage_applicable = ARRAY['booting'];
