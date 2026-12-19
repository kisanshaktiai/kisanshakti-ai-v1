-- Rabi jowar, Maharashtra: sowing window, and the fertilizer doses by soil depth and water regime.
-- Source for every value: MPKV Krishi Darshani 2026, rabi jowar chapter, printed pages 40-42
-- (registry code MPKV_KRISHI_DARSHANI_2026), read from the page images on 2026-12-20.
--
-- LIVE EFFECT: none. No code reads crop_sowing_window yet, and the five dose rows are stored as
-- 'pending', which the generator does not use. The approved jowar dose (80:40:40) is not touched.
--
-- Doses: the source prints kilograms per acre. The per-hectare figures below use the book's own
-- equivalence (the same chapter prints 16:08 per acre as 40 kg N and 20 kg P2O5 per hectare, which is
-- a factor of 2.5; the wheat chapter prints 48:24:16 per acre as 120:60:40 per hectare).
--
-- Safe to run twice. No DROP, no UPDATE, no DELETE.
-- Rollback (no delete):
--   UPDATE public.crop_sowing_window SET is_active = false
--    WHERE crop_code = 'jowar' AND region_code = 'IN-MH';
--   UPDATE public.fertilizer_recommendation_master SET review_status = 'rejected'
--    WHERE crop_code = 'jowar' AND region_code = 'IN-MH' AND review_status = 'pending';

-- 1. Sowing window: 15 September to 15 October.
INSERT INTO public.crop_sowing_window
  (crop_code, cultivation_method, region_code, season, window_class, water_regime, window_event,
   start_month, start_day, end_month, end_day,
   source_code, source_locator, source_excerpt, notes, review_status)
VALUES
  ('jowar', 'direct_seeded', 'IN-MH', 'rabi', 'timely', 'any', 'sowing',
   9, 15, 10, 15,
   'MPKV_KRISHI_DARSHANI_2026',
   'Rabi jowar chapter, printed page 40, sowing paragraph (also the land-preparation paragraph and printed page 42); PDF pages 59 and 61',
   'Translated from Marathi: sow rabi jowar between 15 September and 15 October, on the moisture left by the rain, up to 5 cm deep',
   'The land-preparation paragraph gives the same period as the one recommended for sowing in rainfed areas. The plant-protection text on printed page 42 repeats it as the way to escape shoot fly. The chapter prints no separate late window and no separate window for irrigated jowar, so water_regime is any and only the timely class is loaded.',
   'approved')
ON CONFLICT ON CONSTRAINT crop_sowing_window_row_key DO NOTHING;

-- 2. Doses from the fertilizer table on printed page 41, stored as 'pending'.
--    Rainfed: everything at sowing. Irrigated: nitrogen half at sowing and half one month after
--    sowing; all phosphorus and potash at sowing.
INSERT INTO public.fertilizer_recommendation_master
  (crop_code, region_code, soil_fertility_class, n_kg_ha, p2o5_kg_ha, k2o_kg_ha, split_schedule,
   cultivation_context, source, authority, publication_year, derivation, confidence, review_status)
VALUES
  ('jowar', 'IN-MH', 'medium', 25, 0, 0,
   '[{"stage":"germination","nutrient":"N","percent":100}]',
   'rabi rainfed light soil',
   'MPKV Krishi Darshani 2026, rabi jowar chapter, printed page 41, fertilizer table: rainfed, light soil, 10 kg N per acre, no phosphorus or potash; all at sowing',
   'MPKV Rahuri', 2026, 'sau_pop_authenticated', 0.9, 'pending'),
  ('jowar', 'IN-MH', 'medium', 40, 20, 0,
   '[{"stage":"germination","nutrient":"N","percent":100},{"stage":"germination","nutrient":"P2O5","percent":100}]',
   'rabi rainfed medium soil',
   'MPKV Krishi Darshani 2026, rabi jowar chapter, printed page 41, fertilizer table: rainfed, medium soil, 16:08:00 kg per acre; all at sowing. Printed page 40 states the same dose as 40 kg N and 20 kg P2O5 per hectare.',
   'MPKV Rahuri', 2026, 'sau_pop_authenticated', 0.9, 'pending'),
  ('jowar', 'IN-MH', 'medium', 60, 30, 0,
   '[{"stage":"germination","nutrient":"N","percent":100},{"stage":"germination","nutrient":"P2O5","percent":100}]',
   'rabi rainfed heavy soil',
   'MPKV Krishi Darshani 2026, rabi jowar chapter, printed page 41, fertilizer table: rainfed, heavy soil, 24:12:00 kg per acre; all at sowing',
   'MPKV Rahuri', 2026, 'sau_pop_authenticated', 0.9, 'pending'),
  ('jowar', 'IN-MH', 'medium', 80, 40, 50,
   '[{"stage":"germination","nutrient":"N","percent":50},{"stage":"germination","nutrient":"P2O5","percent":100},{"stage":"germination","nutrient":"K2O","percent":100},{"stage":"vegetative","nutrient":"N","percent":50,"das":30}]',
   'rabi irrigated medium soil',
   'MPKV Krishi Darshani 2026, rabi jowar chapter, printed page 41, fertilizer table: irrigated, medium soil, 32:16:20 kg per acre; nitrogen half at sowing and half one month after sowing, all phosphorus and potash at sowing',
   'MPKV Rahuri', 2026, 'sau_pop_authenticated', 0.9, 'pending'),
  ('jowar', 'IN-MH', 'medium', 100, 50, 50,
   '[{"stage":"germination","nutrient":"N","percent":50},{"stage":"germination","nutrient":"P2O5","percent":100},{"stage":"germination","nutrient":"K2O","percent":100},{"stage":"vegetative","nutrient":"N","percent":50,"das":30}]',
   'rabi irrigated heavy soil',
   'MPKV Krishi Darshani 2026, rabi jowar chapter, printed page 41, fertilizer table: irrigated, heavy soil, 40:20:20 kg per acre; nitrogen half at sowing and half one month after sowing, all phosphorus and potash at sowing',
   'MPKV Rahuri', 2026, 'sau_pop_authenticated', 0.9, 'pending')
ON CONFLICT (crop_code, region_code, soil_fertility_class, cultivation_context) DO NOTHING;
