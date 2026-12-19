-- Sowing windows, batch 2: onion (Maharashtra) and a better source for the two wheat rows.
-- Additive except for one UPDATE that only changes which document the two wheat rows cite.
-- Safe to run twice. No DROP, no DELETE. Nothing reads crop_sowing_window yet.
-- Rollback (no delete): UPDATE public.crop_sowing_window SET is_active = false
--                        WHERE crop_code = 'onion' AND region_code = 'IN-MH';

-- 1. Season vocabulary: late kharif is a separate onion season with its own practices.
INSERT INTO public.scope_vocabulary (domain, code, label, equivalent_of, evidence_note, review_status)
VALUES ('season', 'late_kharif', 'Late kharif (early rabi)', NULL,
        'ICAR-DOGR Technical Bulletin No. 53 (2026), Section 4 and Table 2: onion is grown in three distinct seasons - kharif, late kharif and rabi. Table 2 labels the middle season "Early Rabi or late kharif".',
        'confirmed')
ON CONFLICT (domain, code) DO NOTHING;

-- 2. Wheat: cite the university's annual package of practices instead of the district bulletin.
UPDATE public.crop_sowing_window
   SET source_code    = 'MPKV_KRISHI_DARSHANI_2026',
       source_locator = 'Wheat chapter, printed page 47 (sowing time paragraph) and printed page 48 (fertilizer table, first row); PDF pages 66-67',
       source_excerpt = 'Translated from Marathi: irrigated timely sowing, 1 to 15 November',
       notes          = 'Read from the page images on 2026-12-20. Corroborated by MPKV_WHEAT_RECOMMENDATIONS_2020 recommendation 1, ICAR_DWR_EXT_BULL_52 Table 3 (Peninsular Zone) and MPKV_GKMS_AGROMET_BULLETIN_NASHIK_2025_12_05. Four sources agree.'
 WHERE crop_code = 'wheat' AND region_code = 'IN-MH' AND window_class = 'timely'
   AND water_regime = 'irrigated' AND window_event = 'sowing'
   AND source_code = 'MPKV_WHEAT_RECOMMENDATIONS_2020';

UPDATE public.crop_sowing_window
   SET source_code    = 'MPKV_KRISHI_DARSHANI_2026',
       source_locator = 'Wheat chapter, printed page 48 (fertilizer table, second row) and printed page 47 (sowing time paragraph); PDF pages 66-67',
       source_excerpt = 'Translated from Marathi: irrigated late sowing, 15 November to 15 December',
       notes          = 'Read from the page images on 2026-12-20. The source prints the late period as starting on 15 November; the row starts on 16 November so that it does not overlap the timely window, as printed in MPKV_GKMS_AGROMET_BULLETIN_NASHIK_2025_12_05. Page 47 adds that wheat sown after 15 December is not profitable, with one variety-specific exception (a named late variety on deep black soil of the plains may be sown up to the 51st meteorological week, 17-23 December); that exception is not represented here because this table has no variety scope.'
 WHERE crop_code = 'wheat' AND region_code = 'IN-MH' AND window_class = 'late'
   AND water_regime = 'irrigated' AND window_event = 'sowing'
   AND source_code = 'MPKV_GKMS_AGROMET_BULLETIN_NASHIK_2025_12_05';

-- 3. Onion, Maharashtra: nursery sowing and transplanting windows for the three seasons.
--    "mid" of a month is stored as day 15 and "first week" as day 7.
INSERT INTO public.crop_sowing_window
  (crop_code, cultivation_method, region_code, season, window_class, water_regime, window_event,
   start_month, start_day, end_month, end_day,
   source_code, source_locator, source_excerpt, notes, review_status)
VALUES
  ('onion','transplanted','IN-MH','kharif','timely','any','nursery_sowing', 5,1, 6,30,
   'ICAR_DOGR_ONION_GARLIC_TSP_BULLETIN_2026','Table 2, group A (Maharashtra and some parts of Gujarat), row Kharif, column Time of sowing; printed page 21',
   'Table cell: May-June',
   'The text on printed pages 21 and 38 says the kharif nursery is generally sown in mid-May, or in April-May; the table cell is used.','approved'),
  ('onion','transplanted','IN-MH','kharif','timely','any','transplanting', 7,1, 8,15,
   'ICAR_DOGR_ONION_GARLIC_TSP_BULLETIN_2026','Table 2, group A, row Kharif, column Time of transplanting; printed page 21',
   'Table cell: July - mid August', NULL,'approved'),
  ('onion','transplanted','IN-MH','late_kharif','timely','any','nursery_sowing', 8,1, 9,7,
   'ICAR_DOGR_ONION_GARLIC_TSP_BULLETIN_2026','Table 2, group A, row Early Rabi or late kharif, column Time of sowing; printed page 21',
   'Table cell: August to first week of September', NULL,'approved'),
  ('onion','transplanted','IN-MH','late_kharif','timely','any','transplanting', 9,1, 10,31,
   'ICAR_DOGR_ONION_GARLIC_TSP_BULLETIN_2026','Table 2, group A, row Early Rabi or late kharif, column Time of transplanting; printed page 21',
   'Table cell: September - October', NULL,'approved'),
  ('onion','transplanted','IN-MH','rabi','timely','any','nursery_sowing', 10,1, 11,15,
   'ICAR_DOGR_ONION_GARLIC_TSP_BULLETIN_2026','Table 2, group A, row Rabi, column Time of sowing; printed page 21',
   'Table cell: October to mid of November', NULL,'approved'),
  ('onion','transplanted','IN-MH','rabi','timely','any','transplanting', 12,1, 1,7,
   'ICAR_DOGR_ONION_GARLIC_TSP_BULLETIN_2026','Table 2, group A, row Rabi, column Time of transplanting; printed page 21',
   'Table cell: December - first week of January',
   'This window crosses the new year.','approved')
ON CONFLICT ON CONSTRAINT crop_sowing_window_row_key DO NOTHING;
