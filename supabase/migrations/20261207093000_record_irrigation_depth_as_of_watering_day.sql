-- =============================================================================
-- record_irrigation — refill depth as of the watering day, not as of today.
-- 2026-12-07
--
-- FOR REVIEW. One statement (CREATE OR REPLACE FUNCTION). Nothing is deleted.
-- Rollback: ROLLBACK_20261207093000_record_irrigation_depth_as_of_watering_day.sql
--
-- Finding
--   The function took the applied (net) depth from the NEWEST land_weather_state
--   row. That is right only when the watering happened today. The derive
--   (weather/derive-pipeline.ts) counts an IRRIGATION_APPLIED event once, on the
--   first daily run after it was saved, as
--       D_today = D_yesterday + ETc − rain − applied_depth.
--   A full watering on day W refills the root zone, so the right applied depth is
--   the depletion at the end of day W − 1 (FAO-56 Ch. 8 daily balance; the FAO-56
--   Annex 8 schedule example sets net irrigation = depletion of the previous day).
--   Then D_today = net crop use from W to today, which is what the field holds.
--   With the newest row instead, a watering reported for 3 days ago is credited
--   as if done today and the estimate shows the field 3 days wetter than it is.
--
-- Change
--   1. Depletion row = newest row with metric_date < p_observed_date
--      (was: newest row of any date). For p_observed_date = today this is
--      yesterday's row, so the current one-tap "I watered this field" path
--      (proactive-question-seed, always today) behaves as before.
--   2. p_observed_date older than 21 days is refused. 21 days is the window the
--      pipeline itself uses for irrigation evidence (UNVERIFIED_LOOKBACK_DAYS in
--      weather/water-events.ts); beyond it the bucket may have stopped at its
--      ceiling in between, and the subtraction above would no longer hold.
--   Everything else (payload keys, channel, grants) is unchanged.
--
-- Affects: proactive-question-seed action irrigation_answer (alerts page,
-- "I gave this field a full watering"), the weather derive that reads
-- IRRIGATION_APPLIED, and the irrigation alerts and chat water check built on
-- that estimate. No other caller exists in the four codebases' current code.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.record_irrigation(
  p_land_id uuid,
  p_observed_date date DEFAULT CURRENT_DATE,
  p_alert_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant uuid; v_farmer uuid; v_schedule uuid;
  v_depl numeric; v_taw numeric; v_metric_date date;
  v_payload jsonb;
BEGIN
  SELECT tenant_id, farmer_id INTO v_tenant, v_farmer FROM public.lands WHERE id = p_land_id;
  IF v_farmer IS NULL THEN
    RAISE EXCEPTION 'land % not found', p_land_id;
  END IF;
  IF p_observed_date > CURRENT_DATE THEN
    RAISE EXCEPTION 'observed_date % is in the future', p_observed_date;
  END IF;
  IF p_observed_date < CURRENT_DATE - 21 THEN
    RAISE EXCEPTION 'observed_date % is more than 21 days ago', p_observed_date;
  END IF;

  SELECT id INTO v_schedule
    FROM public.crop_schedules
   WHERE land_id = p_land_id AND is_active
   ORDER BY created_at DESC LIMIT 1;

  -- Depletion at the end of the day before the watering (see header).
  SELECT metric_date, root_depletion_mm, taw_mm INTO v_metric_date, v_depl, v_taw
    FROM public.land_weather_state
   WHERE land_id = p_land_id AND root_depletion_mm IS NOT NULL
     AND metric_date < p_observed_date
   ORDER BY metric_date DESC, computed_at DESC
   LIMIT 1;

  v_payload := jsonb_build_object(
    'observed_date', p_observed_date,
    'channel', 'farmer_confirm',
    'basis', 'full_watering_refills_root_zone',
    'alert_id', p_alert_id);
  IF v_depl IS NOT NULL AND v_depl > 0 THEN
    v_payload := v_payload || jsonb_build_object(
      'applied_depth_mm', round(v_depl, 2),
      'depletion_metric_date', v_metric_date,
      'taw_mm', v_taw);
  END IF;

  INSERT INTO public.crop_lifecycle_events (tenant_id, farmer_id, land_id, schedule_id, event_type, payload, actor)
  VALUES (v_tenant, v_farmer, p_land_id, v_schedule, 'IRRIGATION_APPLIED', v_payload, v_farmer);

  RETURN v_payload;
END;
$function$;
