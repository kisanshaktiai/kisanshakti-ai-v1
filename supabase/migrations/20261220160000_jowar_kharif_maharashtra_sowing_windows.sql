-- Kharif jowar, Maharashtra: sowing windows.
-- Source: MPKV Krishi Darshani 2026, kharif jowar chapter, printed page 43, "sowing time"
-- (registry code MPKV_KRISHI_DARSHANI_2026), read from the page image on 2026-12-20.
--
-- LIVE EFFECT: none. No code reads crop_sowing_window yet.
--
-- The source prints the windows as weeks ("first week of July", "last week of June"). They are
-- stored as 1-7 July and 24-30 June; the week wording is kept in the excerpt.
--
-- Safe to run twice. No DROP, no UPDATE, no DELETE.
-- Rollback (no delete):
--   UPDATE public.crop_sowing_window SET is_active = false
--    WHERE crop_code = 'jowar' AND region_code = 'IN-MH' AND season = 'kharif';

INSERT INTO public.crop_sowing_window
  (crop_code, cultivation_method, region_code, season, window_class, water_regime, window_event,
   start_month, start_day, end_month, end_day,
   source_code, source_locator, source_excerpt, notes, review_status)
VALUES
  ('jowar', 'direct_seeded', 'IN-MH', 'kharif', 'timely', 'rainfed', 'sowing',
   7, 1, 7, 7,
   'MPKV_KRISHI_DARSHANI_2026',
   'Kharif jowar chapter, printed page 43, sowing time; PDF page 62',
   'Translated from Marathi: after good south-west monsoon rain, sow early, as soon as the soil is workable, preferably in the first week of July',
   'First week of July stored as 1 to 7 July. The source adds that early sowing reduces shoot fly attack. No late window is printed.',
   'approved'),
  ('jowar', 'direct_seeded', 'IN-MH', 'kharif', 'timely', 'irrigated', 'sowing',
   6, 24, 6, 30,
   'MPKV_KRISHI_DARSHANI_2026',
   'Kharif jowar chapter, printed page 43, sowing time; PDF page 62',
   'Translated from Marathi: where water is available, sow in the last week of June',
   'Last week of June stored as 24 to 30 June. No late window is printed.',
   'approved')
ON CONFLICT ON CONSTRAINT crop_sowing_window_row_key DO NOTHING;
