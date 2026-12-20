-- Sugarcane, Maharashtra: planting seasons, planting windows, season-wise stage calendar,
-- season-wise and variety-wise fertilizer doses, the ratoon dose, and the two earthing-up operations.
-- Source for every value: MPKV Krishi Darshani 2026, sugarcane chapter, printed pages 85-104
-- (registry code MPKV_KRISHI_DARSHANI_2026), read from the page images on 2026-12-20.
--
-- Doses: the source prints kilograms per acre. Per-hectare figures use the book's own equivalence
-- (100:46:46 per acre is printed elsewhere in the chapter as 250:115:115 per hectare, a factor of 2.5).
-- Stage days: the source prints months. One printed month is stored as 30 days.
--
-- RUN AFTER 20261220190000_fertilizer_variety_scope.sql (it adds the variety_id column used here).
--
-- LIVE EFFECT on the next generated or regenerated sugarcane schedule in Maharashtra:
--   * suru plant cane: the split of the approved 250:115:115 dose changes to the printed one
--     (nitrogen 10/40/10/40 per cent at planting, week 6, week 12 and week 16; phosphorus and potash
--     half at planting and half at week 16). The total does not change.
--   * ratoon cane: gets a fertilizer programme (250:115:115 in two equal doses). It had none.
--   * sett-planted cane whose planting date lies inside a planting window: the stage calendar of that
--     planting season (harvest at 12-13, 14-15 or 16-18 months).
--   * two new operation cards: light earthing-up (week 6-8) and big earthing-up (week 12-16).
-- NOT live: the five dose rows stored as 'pending' (adsali, pre-seasonal and the Co 86032 rows).
-- Existing schedules do not change.
--
-- Safe to run twice. No DROP, no DELETE.
-- Rollback (no delete):
--   UPDATE public.crop_sowing_window SET is_active = false WHERE crop_code = 'sugarcane' AND region_code = 'IN-MH';
--   UPDATE public.crop_stage_regional_window SET is_active = false WHERE crop_code = 'sugarcane' AND region_code = 'IN-MH';
--   UPDATE public.fertilizer_recommendation_master SET review_status = 'rejected'
--    WHERE crop_code = 'sugarcane' AND region_code = 'IN-MH' AND authority = 'MPKV Rahuri' AND publication_year = 2026
--      AND id <> 'f35e8216-74fe-4078-850a-f2e0cd008818';
--   UPDATE public.fertilizer_recommendation_master SET authority = 'MPKV Rahuri + VSI Pune', publication_year = 2020,
--     source = 'MPKV suru 250:115:115; VSI 4-split K',
--     split_schedule = '[{"stage":"land_preparation","nutrient":"P2O5","percent":100},{"stage":"germination","nutrient":"N","percent":20},{"stage":"germination","nutrient":"K2O","percent":25},{"stage":"tillering","nutrient":"N","percent":60},{"stage":"tillering","nutrient":"K2O","percent":25},{"stage":"grand_growth","nutrient":"N","percent":20},{"stage":"grand_growth","nutrient":"K2O","percent":50}]'
--    WHERE id = 'f35e8216-74fe-4078-850a-f2e0cd008818';
--   UPDATE public.decision_rules SET is_active = false WHERE rule_id IN ('SUGARCANE_INTERCULTURE_LIGHT_EARTHING_WEEK6_8_MPKV_001', 'SUGARCANE_INTERCULTURE_BIG_EARTHING_WEEK12_16_MPKV_001');

-- 1. Planting seasons of sugarcane in the season vocabulary.
INSERT INTO public.scope_vocabulary (domain, code, label, evidence_note, review_status)
VALUES
  ('season', 'adsali', 'Adsali (sugarcane planted 15 July - 15 August)', 'MPKV Krishi Darshani 2026, sugarcane chapter, printed page 85, planting seasons: adsali cane is planted from 15 July to 15 August. A planting season of sugarcane, not a cropping season of the year.', 'confirmed'),
  ('season', 'pre_seasonal', 'Pre-seasonal (sugarcane planted 15 October - 30 November)', 'MPKV Krishi Darshani 2026, sugarcane chapter, printed page 85, planting seasons: pre-seasonal (purva hangami) cane is planted from 15 October to 30 November. A planting season of sugarcane.', 'confirmed'),
  ('season', 'suru', 'Suru (sugarcane planted 15 December - 15 February)', 'MPKV Krishi Darshani 2026, sugarcane chapter, printed page 85, planting seasons: suru cane is planted from 15 December to 15 February. A planting season of sugarcane.', 'confirmed')
ON CONFLICT (domain, code) DO NOTHING;

-- 2. Planting windows of the three seasons, for setts and for seedlings.
INSERT INTO public.crop_sowing_window
  (crop_code, cultivation_method, region_code, season, window_class, water_regime, window_event,
   start_month, start_day, end_month, end_day, source_code, source_locator, source_excerpt, notes, review_status)
VALUES
  ('sugarcane', 'sett_planted', 'IN-MH', 'adsali', 'timely', 'any', 'planting', 7, 15, 8, 15,
   'MPKV_KRISHI_DARSHANI_2026', 'Sugarcane chapter, printed page 85, planting seasons',
   'Translated from Marathi: plant adsali cane from 15 July to 15 August, pre-seasonal cane from 15 October to 30 November and suru cane from 15 December to 15 February',
   'Planting of setts in the field.', 'approved'),
  ('sugarcane', 'bud_chip_nursery', 'IN-MH', 'adsali', 'timely', 'any', 'transplanting', 7, 15, 8, 15,
   'MPKV_KRISHI_DARSHANI_2026', 'Sugarcane chapter, printed page 85, planting seasons',
   'Translated from Marathi: plant adsali cane from 15 July to 15 August, pre-seasonal cane from 15 October to 30 November and suru cane from 15 December to 15 February',
   'Planting of seedlings raised from single-eye setts in the field.', 'approved'),
  ('sugarcane', 'sett_planted', 'IN-MH', 'pre_seasonal', 'timely', 'any', 'planting', 10, 15, 11, 30,
   'MPKV_KRISHI_DARSHANI_2026', 'Sugarcane chapter, printed page 85, planting seasons',
   'Translated from Marathi: plant adsali cane from 15 July to 15 August, pre-seasonal cane from 15 October to 30 November and suru cane from 15 December to 15 February',
   'Planting of setts in the field. Printed page 98 gives the pre-seasonal window as 15 October to 15 November; the planting-seasons paragraph on page 85 and the 2016 recommendation on page 102 give 15 October to 30 November, which is used.', 'approved'),
  ('sugarcane', 'bud_chip_nursery', 'IN-MH', 'pre_seasonal', 'timely', 'any', 'transplanting', 10, 15, 11, 30,
   'MPKV_KRISHI_DARSHANI_2026', 'Sugarcane chapter, printed page 85, planting seasons',
   'Translated from Marathi: plant adsali cane from 15 July to 15 August, pre-seasonal cane from 15 October to 30 November and suru cane from 15 December to 15 February',
   'Planting of seedlings raised from single-eye setts in the field. Printed page 98 gives the pre-seasonal window as 15 October to 15 November; the planting-seasons paragraph on page 85 and the 2016 recommendation on page 102 give 15 October to 30 November, which is used.', 'approved'),
  ('sugarcane', 'sett_planted', 'IN-MH', 'suru', 'timely', 'any', 'planting', 12, 15, 2, 15,
   'MPKV_KRISHI_DARSHANI_2026', 'Sugarcane chapter, printed page 85, planting seasons',
   'Translated from Marathi: plant adsali cane from 15 July to 15 August, pre-seasonal cane from 15 October to 30 November and suru cane from 15 December to 15 February',
   'Planting of setts in the field.', 'approved'),
  ('sugarcane', 'bud_chip_nursery', 'IN-MH', 'suru', 'timely', 'any', 'transplanting', 12, 15, 2, 15,
   'MPKV_KRISHI_DARSHANI_2026', 'Sugarcane chapter, printed page 85, planting seasons',
   'Translated from Marathi: plant adsali cane from 15 July to 15 August, pre-seasonal cane from 15 October to 30 November and suru cane from 15 December to 15 February',
   'Planting of seedlings raised from single-eye setts in the field.', 'approved')
ON CONFLICT ON CONSTRAINT crop_sowing_window_row_key DO NOTHING;

-- 3. Stage calendar of sett-planted plant cane, by planting season.
INSERT INTO public.crop_stage_regional_window
  (crop_code, stage_uuid, region_code, cultivation_method, season, water_regime, stage_present,
   das_min_override, das_max_override, das_reference, printed_from_day, printed_to_day,
   derivation, source_code, source_locator, source_excerpt, notes, review_status)
SELECT 'sugarcane', s.id, 'IN-MH', 'sett_planted', v.season, 'any', v.present,
       v.das_min, v.das_max, CASE WHEN v.present THEN 'sowing' END, v.printed_from, v.printed_to,
       v.derivation, 'MPKV_KRISHI_DARSHANI_2026', v.locator, v.excerpt, v.notes, 'approved'
FROM (VALUES
  ('SUGARCANE_GERMINATION', 'suru', true, 0, 59, NULL, 60, 'end_at_day_before_next_printed_stage__30_days_per_printed_month',
   'Sugarcane chapter, printed page 91, table 7 (water by growth stage: stage periods in months for suru, pre-seasonal and adsali cane)', 'Translated from Marathi: germination, 1.5 to 2 months (all three planting seasons)', 'The stage runs from planting to the day before printed tillering (2 months).'),
  ('SUGARCANE_TILLERING', 'suru', true, 60, 179, 60, 180, 'start_as_printed__end_at_day_before_next_printed_stage__30_days_per_printed_month',
   'Sugarcane chapter, printed page 91, table 7 (water by growth stage: stage periods in months for suru, pre-seasonal and adsali cane)', 'Translated from Marathi: tillering, 2 to 4 months; early growth, 4 to 6 months (all three planting seasons)', 'Two printed stages (tillering 2-4 months, early growth 4-6 months) fall inside this one stage row; the stage graph has no separate early-growth row.'),
  ('SUGARCANE_GRAND_GROWTH', 'suru', true, 180, 299, 180, 300, 'start_as_printed__end_at_day_before_next_printed_stage__30_days_per_printed_month',
   'Sugarcane chapter, printed page 91, table 7 (water by growth stage: stage periods in months for suru, pre-seasonal and adsali cane)', 'Translated from Marathi: grand growth, maturity and harvest periods of this season in months: 6-10, 10-12 and 12-13', NULL),
  ('SUGARCANE_MATURITY', 'suru', true, 300, 359, 300, 360, 'start_as_printed__end_at_day_before_harvest__30_days_per_printed_month',
   'Sugarcane chapter, printed page 91, table 7 (water by growth stage: stage periods in months for suru, pre-seasonal and adsali cane)', 'Translated from Marathi: grand growth, maturity and harvest periods of this season in months: 6-10, 10-12 and 12-13', NULL),
  ('SUGARCANE_HARVEST', 'suru', true, 360, 390, 360, 390, 'harvest_age_as_printed__30_days_per_printed_month',
   'Sugarcane chapter, printed page 92, cane yield paragraph', 'Translated from Marathi: harvest suru cane at 12 to 13 months, pre-seasonal at 14 to 15 months and adsali at 16 to 18 months', NULL),
  ('SUGARCANE_GERMINATION', 'pre_seasonal', true, 0, 59, NULL, 60, 'end_at_day_before_next_printed_stage__30_days_per_printed_month',
   'Sugarcane chapter, printed page 91, table 7 (water by growth stage: stage periods in months for suru, pre-seasonal and adsali cane)', 'Translated from Marathi: germination, 1.5 to 2 months (all three planting seasons)', 'The stage runs from planting to the day before printed tillering (2 months).'),
  ('SUGARCANE_TILLERING', 'pre_seasonal', true, 60, 179, 60, 180, 'start_as_printed__end_at_day_before_next_printed_stage__30_days_per_printed_month',
   'Sugarcane chapter, printed page 91, table 7 (water by growth stage: stage periods in months for suru, pre-seasonal and adsali cane)', 'Translated from Marathi: tillering, 2 to 4 months; early growth, 4 to 6 months (all three planting seasons)', 'Two printed stages (tillering 2-4 months, early growth 4-6 months) fall inside this one stage row; the stage graph has no separate early-growth row.'),
  ('SUGARCANE_GRAND_GROWTH', 'pre_seasonal', true, 180, 359, 180, 360, 'start_as_printed__end_at_day_before_next_printed_stage__30_days_per_printed_month',
   'Sugarcane chapter, printed page 91, table 7 (water by growth stage: stage periods in months for suru, pre-seasonal and adsali cane)', 'Translated from Marathi: grand growth, maturity and harvest periods of this season in months: 6-12, 12-14 and 14-15', NULL),
  ('SUGARCANE_MATURITY', 'pre_seasonal', true, 360, 419, 360, 420, 'start_as_printed__end_at_day_before_harvest__30_days_per_printed_month',
   'Sugarcane chapter, printed page 91, table 7 (water by growth stage: stage periods in months for suru, pre-seasonal and adsali cane)', 'Translated from Marathi: grand growth, maturity and harvest periods of this season in months: 6-12, 12-14 and 14-15', NULL),
  ('SUGARCANE_HARVEST', 'pre_seasonal', true, 420, 450, 420, 450, 'harvest_age_as_printed__30_days_per_printed_month',
   'Sugarcane chapter, printed page 92, cane yield paragraph', 'Translated from Marathi: harvest suru cane at 12 to 13 months, pre-seasonal at 14 to 15 months and adsali at 16 to 18 months', NULL),
  ('SUGARCANE_PRE_HARVEST', 'pre_seasonal', false, NULL, NULL, NULL, NULL, 'stage_not_printed_in_regional_source',
   'Sugarcane chapter, printed page 91, table 7 (water by growth stage: stage periods in months for suru, pre-seasonal and adsali cane)', NULL, 'No day is printed for this operational stage. Its crop-level days (300-380) fall inside the grand-growth period of this planting season, so it is left out of this calendar.'),
  ('SUGARCANE_POST_HARVEST', 'pre_seasonal', false, NULL, NULL, NULL, NULL, 'stage_not_printed_in_regional_source',
   'Sugarcane chapter, printed page 91, table 7 (water by growth stage: stage periods in months for suru, pre-seasonal and adsali cane)', NULL, 'No day is printed for this operational stage. Its crop-level days (300-380) fall inside the grand-growth period of this planting season, so it is left out of this calendar.'),
  ('SUGARCANE_GERMINATION', 'adsali', true, 0, 59, NULL, 60, 'end_at_day_before_next_printed_stage__30_days_per_printed_month',
   'Sugarcane chapter, printed page 91, table 7 (water by growth stage: stage periods in months for suru, pre-seasonal and adsali cane)', 'Translated from Marathi: germination, 1.5 to 2 months (all three planting seasons)', 'The stage runs from planting to the day before printed tillering (2 months).'),
  ('SUGARCANE_TILLERING', 'adsali', true, 60, 179, 60, 180, 'start_as_printed__end_at_day_before_next_printed_stage__30_days_per_printed_month',
   'Sugarcane chapter, printed page 91, table 7 (water by growth stage: stage periods in months for suru, pre-seasonal and adsali cane)', 'Translated from Marathi: tillering, 2 to 4 months; early growth, 4 to 6 months (all three planting seasons)', 'Two printed stages (tillering 2-4 months, early growth 4-6 months) fall inside this one stage row; the stage graph has no separate early-growth row.'),
  ('SUGARCANE_GRAND_GROWTH', 'adsali', true, 180, 419, 180, 420, 'start_as_printed__end_at_day_before_next_printed_stage__30_days_per_printed_month',
   'Sugarcane chapter, printed page 91, table 7 (water by growth stage: stage periods in months for suru, pre-seasonal and adsali cane)', 'Translated from Marathi: grand growth, maturity and harvest periods of this season in months: 6-14, 14-16 and 16-18', NULL),
  ('SUGARCANE_MATURITY', 'adsali', true, 420, 479, 420, 480, 'start_as_printed__end_at_day_before_harvest__30_days_per_printed_month',
   'Sugarcane chapter, printed page 91, table 7 (water by growth stage: stage periods in months for suru, pre-seasonal and adsali cane)', 'Translated from Marathi: grand growth, maturity and harvest periods of this season in months: 6-14, 14-16 and 16-18', NULL),
  ('SUGARCANE_HARVEST', 'adsali', true, 480, 540, 480, 540, 'harvest_age_as_printed__30_days_per_printed_month',
   'Sugarcane chapter, printed page 92, cane yield paragraph', 'Translated from Marathi: harvest suru cane at 12 to 13 months, pre-seasonal at 14 to 15 months and adsali at 16 to 18 months', NULL),
  ('SUGARCANE_PRE_HARVEST', 'adsali', false, NULL, NULL, NULL, NULL, 'stage_not_printed_in_regional_source',
   'Sugarcane chapter, printed page 91, table 7 (water by growth stage: stage periods in months for suru, pre-seasonal and adsali cane)', NULL, 'No day is printed for this operational stage. Its crop-level days (300-380) fall inside the grand-growth period of this planting season, so it is left out of this calendar.'),
  ('SUGARCANE_POST_HARVEST', 'adsali', false, NULL, NULL, NULL, NULL, 'stage_not_printed_in_regional_source',
   'Sugarcane chapter, printed page 91, table 7 (water by growth stage: stage periods in months for suru, pre-seasonal and adsali cane)', NULL, 'No day is printed for this operational stage. Its crop-level days (300-380) fall inside the grand-growth period of this planting season, so it is left out of this calendar.')
) AS v(stage_code, season, present, das_min, das_max, printed_from, printed_to, derivation, locator, excerpt, notes)
JOIN public.crop_stage_master s
  ON s.crop_code = 'sugarcane' AND s.stage_code = v.stage_code AND s.cultivation_method = 'sett_planted' AND s.crop_cycle = 'plant' AND s.is_active
ON CONFLICT ON CONSTRAINT crop_stage_regional_window_row_key DO NOTHING;

-- 4a. Suru plant cane: the split of the approved dose, as printed (total unchanged).
UPDATE public.fertilizer_recommendation_master
   SET split_schedule = '[{"stage":"germination","nutrient":"N","percent":10,"das":0},{"stage":"germination","nutrient":"P2O5","percent":50,"das":0},{"stage":"germination","nutrient":"K2O","percent":50,"das":0},{"stage":"germination","nutrient":"N","percent":40,"das":42},{"stage":"tillering","nutrient":"N","percent":10,"das":84},{"stage":"tillering","nutrient":"N","percent":40,"das":112},{"stage":"tillering","nutrient":"P2O5","percent":50,"das":112},{"stage":"tillering","nutrient":"K2O","percent":50,"das":112}]',
       authority = 'MPKV Rahuri', publication_year = 2026,
       source = 'MPKV Krishi Darshani 2026, sugarcane chapter, printed page 89, table 3 (season-wise fertilizer schedule, kg per acre): suru 100:46:46 kg per acre (250:115:115 kg per hectare); nitrogen 10% at planting, 40% at 6-8 weeks, 10% at 12-16 weeks and 40% at big earthing-up; phosphorus and potash half at planting and half at big earthing-up. Dated here at day 0, week 6, week 12 and week 16: the source prints big earthing-up at 12 to 16 weeks.'
 WHERE id = 'f35e8216-74fe-4078-850a-f2e0cd008818' AND crop_code = 'sugarcane' AND n_kg_ha = 250 AND p2o5_kg_ha = 115 AND k2o_kg_ha = 115
   AND split_schedule LIKE '%land_preparation%';

-- 4b. Season-wise, ratoon and variety-wise doses. Only the ratoon dose is approved here: the
--     generator already keeps a ratoon dose off a plant crop. The others wait for the season and
--     variety selection to be live.
INSERT INTO public.fertilizer_recommendation_master
  (crop_code, region_code, soil_fertility_class, n_kg_ha, p2o5_kg_ha, k2o_kg_ha, split_schedule,
   cultivation_context, source, authority, publication_year, derivation, confidence, review_status, variety_id)
VALUES
  ('sugarcane', 'IN-MH', 'medium', 400, 170, 170,
   '[{"stage":"germination","nutrient":"N","percent":10,"das":0},{"stage":"germination","nutrient":"P2O5","percent":50,"das":0},{"stage":"germination","nutrient":"K2O","percent":50,"das":0},{"stage":"germination","nutrient":"N","percent":40,"das":42},{"stage":"tillering","nutrient":"N","percent":10,"das":84},{"stage":"tillering","nutrient":"N","percent":40,"das":112},{"stage":"tillering","nutrient":"P2O5","percent":50,"das":112},{"stage":"tillering","nutrient":"K2O","percent":50,"das":112}]',
   'adsali plant crop', 'MPKV Krishi Darshani 2026, sugarcane chapter, printed page 89, table 3 (season-wise fertilizer schedule, kg per acre): adsali 160:68:68 kg per acre; nitrogen 10% at planting, 40% at 6-8 weeks, 10% at 12-16 weeks and 40% at big earthing-up; phosphorus and potash half at planting and half at big earthing-up. Dated here at day 0, week 6, week 12 and week 16: the source prints big earthing-up at 12 to 16 weeks.',
   'MPKV Rahuri', 2026, 'sau_pop_authenticated', 0.9, 'pending', NULL),
  ('sugarcane', 'IN-MH', 'medium', 340, 170, 170,
   '[{"stage":"germination","nutrient":"N","percent":10,"das":0},{"stage":"germination","nutrient":"P2O5","percent":50,"das":0},{"stage":"germination","nutrient":"K2O","percent":50,"das":0},{"stage":"germination","nutrient":"N","percent":40,"das":42},{"stage":"tillering","nutrient":"N","percent":10,"das":84},{"stage":"tillering","nutrient":"N","percent":40,"das":112},{"stage":"tillering","nutrient":"P2O5","percent":50,"das":112},{"stage":"tillering","nutrient":"K2O","percent":50,"das":112}]',
   'pre seasonal plant crop', 'MPKV Krishi Darshani 2026, sugarcane chapter, printed page 89, table 3 (season-wise fertilizer schedule, kg per acre): pre-seasonal 136:68:68 kg per acre; nitrogen 10% at planting, 40% at 6-8 weeks, 10% at 12-16 weeks and 40% at big earthing-up; phosphorus and potash half at planting and half at big earthing-up. Dated here at day 0, week 6, week 12 and week 16: the source prints big earthing-up at 12 to 16 weeks. Printed pages 99 and 103 state the same dose as 340:170:170 kg per hectare.',
   'MPKV Rahuri', 2026, 'sau_pop_authenticated', 0.9, 'pending', NULL),
  ('sugarcane', 'IN-MH', 'medium', 500, 212.5, 212.5,
   '[{"stage":"germination","nutrient":"N","percent":10,"das":0},{"stage":"germination","nutrient":"P2O5","percent":50,"das":0},{"stage":"germination","nutrient":"K2O","percent":50,"das":0},{"stage":"germination","nutrient":"N","percent":40,"das":42},{"stage":"tillering","nutrient":"N","percent":10,"das":84},{"stage":"tillering","nutrient":"N","percent":40,"das":112},{"stage":"tillering","nutrient":"P2O5","percent":50,"das":112},{"stage":"tillering","nutrient":"K2O","percent":50,"das":112}]',
   'adsali plant crop, variety Co 86032', 'MPKV Krishi Darshani 2026, sugarcane chapter, printed page 89, table 3 (season-wise fertilizer schedule, kg per acre): adsali, variety Co 86032, 200:85:85 kg per acre (25 per cent more than the season dose, as the table footnote states); nitrogen 10% at planting, 40% at 6-8 weeks, 10% at 12-16 weeks and 40% at big earthing-up; phosphorus and potash half at planting and half at big earthing-up. Dated here at day 0, week 6, week 12 and week 16: the source prints big earthing-up at 12 to 16 weeks.',
   'MPKV Rahuri', 2026, 'sau_pop_authenticated', 0.9, 'pending', '27e695ee-ddc8-4e37-a405-183f29a1503c'::uuid),
  ('sugarcane', 'IN-MH', 'medium', 312.5, 145, 145,
   '[{"stage":"germination","nutrient":"N","percent":10,"das":0},{"stage":"germination","nutrient":"P2O5","percent":50,"das":0},{"stage":"germination","nutrient":"K2O","percent":50,"das":0},{"stage":"germination","nutrient":"N","percent":40,"das":42},{"stage":"tillering","nutrient":"N","percent":10,"das":84},{"stage":"tillering","nutrient":"N","percent":40,"das":112},{"stage":"tillering","nutrient":"P2O5","percent":50,"das":112},{"stage":"tillering","nutrient":"K2O","percent":50,"das":112}]',
   'suru plant crop, variety Co 86032', 'MPKV Krishi Darshani 2026, sugarcane chapter, printed page 89, table 3 (season-wise fertilizer schedule, kg per acre): suru, variety Co 86032, 125:58:58 kg per acre (25 per cent more than the season dose, as the table footnote states); nitrogen 10% at planting, 40% at 6-8 weeks, 10% at 12-16 weeks and 40% at big earthing-up; phosphorus and potash half at planting and half at big earthing-up. Dated here at day 0, week 6, week 12 and week 16: the source prints big earthing-up at 12 to 16 weeks.',
   'MPKV Rahuri', 2026, 'sau_pop_authenticated', 0.9, 'pending', '27e695ee-ddc8-4e37-a405-183f29a1503c'::uuid),
  ('sugarcane', 'IN-MH', 'medium', 250, 115, 115,
   '[{"stage":"early_ratoon","nutrient":"N","percent":50,"das":15},{"stage":"early_ratoon","nutrient":"P2O5","percent":50,"das":15},{"stage":"early_ratoon","nutrient":"K2O","percent":50,"das":15},{"stage":"grand_growth","nutrient":"N","percent":50,"das":135},{"stage":"grand_growth","nutrient":"P2O5","percent":50,"das":135},{"stage":"grand_growth","nutrient":"K2O","percent":50,"das":135}]',
   'ratoon', 'MPKV Krishi Darshani 2026, sugarcane chapter, printed page 94, table 11 (ratoon with trash kept, fertilizer by crowbar, kg per acre): 100:46:46 kg per acre in two equal doses, the first within 15 days of the first irrigation and the second at 135 days. Printed pages 99 and 103 state the ratoon dose as 250:115:115 kg per hectare.',
   'MPKV Rahuri', 2026, 'sau_pop_authenticated', 0.9, 'approved', NULL),
  ('sugarcane', 'IN-MH', 'medium', 315, 145, 145,
   '[{"stage":"early_ratoon","nutrient":"N","percent":50,"das":15},{"stage":"early_ratoon","nutrient":"P2O5","percent":50,"das":15},{"stage":"early_ratoon","nutrient":"K2O","percent":50,"das":15},{"stage":"grand_growth","nutrient":"N","percent":50,"das":135},{"stage":"grand_growth","nutrient":"P2O5","percent":50,"das":135},{"stage":"grand_growth","nutrient":"K2O","percent":50,"das":135}]',
   'ratoon, variety Co 86032', 'MPKV Krishi Darshani 2026, sugarcane chapter, printed page 94, table 11: ratoon of variety Co 86032, 126:58:58 kg per acre in two equal doses, within 15 days and at 135 days.',
   'MPKV Rahuri', 2026, 'sau_pop_authenticated', 0.9, 'pending', '27e695ee-ddc8-4e37-a405-183f29a1503c'::uuid)
ON CONFLICT (crop_code, region_code, soil_fertility_class, cultivation_context) DO NOTHING;

-- 5. The two earthing-up operations. Each new rule copies the structural fields of the existing
--    sugarcane earthing-up rule (same crop, same category) and replaces every content field.
DO $rules$
DECLARE
  cols text;
  tpl  jsonb;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position) INTO cols
    FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'decision_rules'
     AND is_generated = 'NEVER' AND column_name NOT IN ('id', 'created_at', 'updated_at', 'embedding', 'version_hash');
  SELECT to_jsonb(r) INTO tpl FROM public.decision_rules r WHERE r.rule_id = 'SUGARCANE_TILLER_EARTHING_DETRASH_PROP_TN_001';
  IF tpl IS NULL THEN RAISE EXCEPTION 'template rule SUGARCANE_TILLER_EARTHING_DETRASH_PROP_TN_001 not found'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.decision_rules WHERE rule_id = 'SUGARCANE_INTERCULTURE_LIGHT_EARTHING_WEEK6_8_MPKV_001') THEN
    EXECUTE format('INSERT INTO public.decision_rules (%s) SELECT %s FROM jsonb_populate_record(NULL::public.decision_rules, $1)', cols, cols)
      USING tpl || '{"rule_id":"SUGARCANE_INTERCULTURE_LIGHT_EARTHING_WEEK6_8_MPKV_001","region_code":"IN-MH","scope":"region","action_text":"Do the light earthing-up now, when the cane is 6 to 8 weeks old. Give the fertilizer dose that is due at this age at the same time.","reason_text":"The source gives the light earthing-up when the cane is 6 to 8 weeks old and asks that the fertilizer doses be planned with the earthing-up operations.","cause":"Light earthing-up covers the fertilizer, controls weeds between the rows and supports the young shoots.","scientific_source":"MPKV Krishi Darshani 2026, sugarcane chapter, printed page 91, interculture and weed control","university_source":"Mahatma Phule Krishi Vidyapeeth, Rahuri","crop_age_days_min":42,"crop_age_days_max":56,"stage_applicable":["germination","tillering"],"growth_stage":"germination","conditions_json":{"crop_code":"sugarcane","operation":"earthing_up","kind":"light","timing":"6 to 8 weeks after planting"},"measurement_method":null,"expert_approved":false,"input_class":"cultural","data_authority_rank":85,"icar_package_ref":null}'::jsonb;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.decision_rules WHERE rule_id = 'SUGARCANE_INTERCULTURE_BIG_EARTHING_WEEK12_16_MPKV_001') THEN
    EXECUTE format('INSERT INTO public.decision_rules (%s) SELECT %s FROM jsonb_populate_record(NULL::public.decision_rules, $1)', cols, cols)
      USING tpl || '{"rule_id":"SUGARCANE_INTERCULTURE_BIG_EARTHING_WEEK12_16_MPKV_001","region_code":"IN-MH","scope":"region","action_text":"Do the big earthing-up (final ridging) when the cane is 12 to 16 weeks old, with a tractor-drawn implement where you can. Give the fertilizer dose that is due at big earthing-up at the same time.","reason_text":"The source gives the big earthing-up when the cane is 12 to 16 weeks old and ties the last fertilizer dose to it. Until big earthing-up it gives light irrigations; after it, heavier ones.","cause":"Big earthing-up anchors the cane against lodging, covers the last fertilizer dose and forms the ridges and furrows for irrigation.","scientific_source":"MPKV Krishi Darshani 2026, sugarcane chapter, printed page 91, interculture and weed control","university_source":"Mahatma Phule Krishi Vidyapeeth, Rahuri","crop_age_days_min":84,"crop_age_days_max":112,"stage_applicable":["tillering"],"growth_stage":"tillering","conditions_json":{"crop_code":"sugarcane","operation":"earthing_up","kind":"big","timing":"12 to 16 weeks after planting"},"measurement_method":null,"expert_approved":false,"input_class":"cultural","data_authority_rank":85,"icar_package_ref":null}'::jsonb;
  END IF;
END $rules$;
