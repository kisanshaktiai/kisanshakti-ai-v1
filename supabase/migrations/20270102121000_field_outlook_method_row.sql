-- 2027-01-02 — sci_method_registry row FIELD_OUTLOOK 1.0: the limits of the daily field outlook.
-- THIS ROW IS THE ON SWITCH. The proactive-evaluator records an outlook only when an APPROVED
-- FIELD_OUTLOOK row exists; the row below is inserted as 'agronomist_review', so running this file
-- switches nothing on. To start the record-only run, the reviewer sets review_status = 'approved'
-- (the UPDATE is at the bottom, commented out).
-- Safe to run more than once (the insert does nothing when the row exists). Changes no other row.
--
-- Where each value comes from:
--   horizon_days 5            the daily forecast stored per weather cell reaches 5 days; IMD's Gramin Krishi
--                             Mausam Sewa also gives district and block forecasts for the next 5 days.
--   cold_tmin_max_c 4         IMD cold wave, plains, by actual minimum temperature: <= 4 deg C.
--   heat_tmax_min_c 40        IMD heat wave, plains: maximum temperature of at least 40 deg C.
--   min_evidence_rank 1       the same pass quality SAT_WATER_CORROBORATION accepts.
--   The values below are ENGINEERING limits for the record-only run, not agronomy. They are to be
--   tuned against the fields' confirmed state before any alert reads the outlook:
--   max_extrapolation_days 10 how far past the last forecast day the crop use may be carried on.
--   scene_min_lands 4, scene_drop_min 0.03, scene_share_min 0.6
--                             a pass date is left out when at least 4 lands have it, 60 % of them fell by
--                             0.03 NDVI or more from their pass before, and 60 % of those rose again on
--                             their next pass (29 Dec 2026). A fall that stays is a real reading.
--   trend_passes 3, trend_lookback_days 30, canopy_change_min 0.05
--                             the trend is newest minus oldest of the 3 newest clean passes in 30 days;
--                             under 0.05 NDVI either way is "steady".
--   presence_before_days 45, presence_after_days 10, presence_now_passes 3
--                             "greenness not risen since planting": the median of the 3 newest clean passes
--                             is not 0.05 above the field's lowest pass from 45 days before to 10 days after
--                             planting. A fact about the field; "no crop" is NOT concluded from it.

INSERT INTO public.sci_method_registry (method_id, version, method_kind, equation_ref, authoritative_source, params, review_status, review_notes)
VALUES (
  'FIELD_OUTLOOK', '1.0', 'threshold_set',
  'FAO-56 Ch. 8 root-zone balance carried forward (Dr,i = Dr,i-1 - P - I + ETc; irrigate at Dr = RAW); ET0 of a forecast day by ET0_HARGREAVES',
  'FAO Irrigation and Drainage Paper 56; IMD cold wave and heat wave criteria (plains); IMD GKMS 5-day medium range forecast. Scene, trend and since-planting limits are engineering values for the record-only run.',
  '{"horizon_days": 5, "max_extrapolation_days": 10, "cold_tmin_max_c": 4, "heat_tmax_min_c": 40, "min_evidence_rank": 1, "scene_min_lands": 4, "scene_drop_min": 0.03, "scene_share_min": 0.6, "trend_passes": 3, "trend_lookback_days": 30, "canopy_change_min": 0.05, "presence_before_days": 45, "presence_after_days": 10, "presence_now_passes": 3}'::jsonb,
  'agronomist_review',
  'Record-only field outlook (land_field_outlook). No alert reads it. Scene / trend / since-planting limits are engineering values to be tuned on confirmed fields.'
)
ON CONFLICT (method_id, version) DO NOTHING;

-- Check row. Expected: rows 1, status agronomist_review on the first run.
SELECT count(*) AS rows, max(review_status) AS status FROM public.sci_method_registry WHERE method_id = 'FIELD_OUTLOOK';

-- ON SWITCH (run separately, only after review):
-- UPDATE public.sci_method_registry SET review_status = 'approved' WHERE method_id = 'FIELD_OUTLOOK' AND version = '1.0';
