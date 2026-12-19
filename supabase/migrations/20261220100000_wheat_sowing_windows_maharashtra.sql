-- Wheat sowing windows for Maharashtra (irrigated): timely and late.
-- Registers one new source, then inserts two rows into crop_sowing_window.
-- Additive, safe to run twice, contains no DROP, UPDATE or DELETE.
-- Nothing reads crop_sowing_window yet, so no live feature changes.
-- Rollback (no delete): UPDATE public.crop_sowing_window SET is_active = false
--                        WHERE crop_code = 'wheat' AND region_code = 'IN-MH';

-- 1. Source registry: the university agromet bulletin that prints the late-sowing period.
INSERT INTO public.knowledge_sources
  (source_code, title, publisher, authority_tier, source_type, url, document_ref,
   publication_year, accessed_on, notes)
VALUES
  ('MPKV_GKMS_AGROMET_BULLETIN_NASHIK_2025_12_05',
   'Agromet Advisory Bulletin No. 71, Nashik district, dated 05.12.2025',
   'Gramin Krishi Mausam Sewa (GKMS), AMFU Igatpuri, Zonal Agricultural Research Station, Igatpuri - Mahatma Phule Krishi Vidyapeeth, Rahuri',
   3, 'kvk_extension',
   'https://mpkv.ac.in/Uploads/Weather/Nashik_English_05.12.2025_20251206084539.pdf',
   'Bulletin No. 71; forecast period 06.12.2025 to 10.12.2025; Wheat block, Sowing row',
   2025, DATE '2026-12-20',
   'District bulletin (Nashik) that restates the university recommendation for irrigated wheat: timely sowing in the first fortnight of November, late sowing 16 November to 15 December, and a yield loss of 1 quintal per acre for each late fortnight after 15 November. Used for the late-sowing period only. The annual university package of practices (MPKV_KRISHI_DARSHANI_2026) should replace it as the cited source once its wheat pages are read.')
ON CONFLICT (source_code) DO NOTHING;

-- 2. The two verified windows.
INSERT INTO public.crop_sowing_window
  (crop_code, cultivation_method, region_code, season, window_class, water_regime, window_event,
   start_month, start_day, end_month, end_day,
   source_code, source_locator, source_excerpt, notes, review_status)
VALUES
  ('wheat', 'direct_seeded', 'IN-MH', 'rabi', 'timely', 'irrigated', 'sowing',
   11, 1, 11, 15,
   'MPKV_WHEAT_RECOMMENDATIONS_2020',
   'Wheat sheet, recommendation 1 (2019-20)',
   'normal sowing i.e. between 1-15 November',
   'Corroborated by ICAR_DWR_EXT_BULL_52 Table 3 (Peninsular Zone, irrigated timely sown: 1-15 Nov.) and by MPKV_GKMS_AGROMET_BULLETIN_NASHIK_2025_12_05 (first fortnight of November). Three sources agree.',
   'approved'),
  ('wheat', 'direct_seeded', 'IN-MH', 'rabi', 'late', 'irrigated', 'sowing',
   11, 16, 12, 15,
   'MPKV_GKMS_AGROMET_BULLETIN_NASHIK_2025_12_05',
   'Bulletin No. 71, Wheat block, Sowing row',
   'for the period from 16th November to 15th December',
   'Chosen over ICAR_DWR_EXT_BULL_52 Table 3 (Peninsular Zone late sown: last week of November to first week of December), which is a 2014 zone-level edition flagged in the registry as needing corroboration. The ICAR rabi agro-advisory for Maharashtra (2021-22) also allows late sowing up to 15 December where water is available; that advisory was seen only as a search excerpt and is not registered as a source.',
   'approved')
ON CONFLICT ON CONSTRAINT crop_sowing_window_row_key DO NOTHING;
