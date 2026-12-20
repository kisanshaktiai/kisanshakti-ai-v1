-- Crop schedule readiness: for every crop that has a stage graph, what the database holds of
-- everything a crop schedule and its daily monitoring need. One row per crop.
--
-- Read-only view over existing tables. It stores nothing and changes nothing.
-- "missing" lists the requirements with no data; "met" counts those with data (of 16).
-- A count above zero means "some data exists", not "complete": the per-item counts are shown
-- beside each check so the depth can be judged (for example varieties with a duration out of all).
--
-- LIVE EFFECT: none. No code reads this view. Safe to run twice (CREATE OR REPLACE, no DROP).

CREATE OR REPLACE VIEW public.v_crop_schedule_readiness
WITH (security_invoker = true) AS
WITH crops AS (
  SELECT DISTINCT crop_code FROM public.crop_stage_master WHERE is_active
),
rules AS (
  SELECT crop_code, category,
         (crop_age_days_min IS NOT NULL OR stage_offset_days_min IS NOT NULL) AS dated,
         (trigger_class = 'CONTEXT_SCHEDULE' AND is_farmer_servable AND requires_field_action) AS schedulable
  FROM public.decision_rules WHERE is_active
),
alert_rules AS (
  SELECT crop_code, alert_category, (conditions ? 'all' OR conditions ? 'any') AS compiled
  FROM public.proactive_rules WHERE is_active
),
m AS (
  SELECT c.crop_code,
    (SELECT count(*) FROM public.crop_stage_master s WHERE s.crop_code = c.crop_code AND s.is_active) AS stages,
    (SELECT count(*) FROM public.crop_stage_master s WHERE s.crop_code = c.crop_code AND s.is_active AND s.gdd_min IS NOT NULL) AS stages_with_heat_units,
    (SELECT count(*) FROM public.crop_stage_master s WHERE s.crop_code = c.crop_code AND s.is_active AND s.expected_ndvi_min IS NOT NULL) AS stages_with_expected_ndvi,
    (SELECT count(*) FROM public.crop_sowing_window w WHERE w.crop_code = c.crop_code AND w.review_status = 'approved' AND w.is_active) AS sowing_windows,
    (SELECT count(DISTINCT w.region_code) FROM public.crop_stage_regional_window w WHERE w.crop_code = c.crop_code AND w.review_status = 'approved' AND w.is_active) AS regions_with_stage_calendar,
    (SELECT count(*) FROM public.crop_seed_rate_standard f WHERE f.crop_code = c.crop_code AND f.review_status = 'approved') AS seed_rates,
    (SELECT count(*) FROM public.fertilizer_recommendation_master f WHERE f.crop_code = c.crop_code AND f.review_status = 'approved') AS fertilizer_doses,
    (SELECT count(*) FROM public.fertilizer_recommendation_master f WHERE f.crop_code = c.crop_code AND f.review_status <> 'approved') AS fertilizer_doses_pending,
    (SELECT count(*) FROM public.crop_baseline_guidelines_v2 g WHERE g.crop_code = c.crop_code AND g.water_requirement_mm > 0) AS irrigation_rows,
    (SELECT count(*) FROM public.crop_water_requirement w WHERE w.crop_code = c.crop_code AND w.review_status = 'approved') AS water_coefficients_approved,
    (SELECT count(*) FROM rules r WHERE r.crop_code = c.crop_code) AS rules_total,
    (SELECT count(*) FROM rules r WHERE r.crop_code = c.crop_code AND r.schedulable) AS schedule_operations,
    (SELECT count(*) FROM rules r WHERE r.crop_code = c.crop_code AND r.schedulable AND r.dated) AS schedule_operations_dated,
    (SELECT count(*) FROM rules r WHERE r.crop_code = c.crop_code AND r.schedulable AND r.category ~* 'weed|herbic') AS weed_operations,
    (SELECT count(*) FROM rules r WHERE r.crop_code = c.crop_code AND r.schedulable AND r.category ~* 'pest|insect') AS pest_operations,
    (SELECT count(*) FROM rules r WHERE r.crop_code = c.crop_code AND r.schedulable AND r.category ~* 'disease|fung') AS disease_operations,
    (SELECT count(*) FROM public.v_crop_varieties v WHERE v.crop_code = c.crop_code) AS varieties,
    (SELECT count(DISTINCT a.variety_id) FROM public.variety_cultivation_agronomy a JOIN public.v_crop_varieties v ON v.variety_id = a.variety_id WHERE v.crop_code = c.crop_code) AS varieties_with_duration,
    (SELECT count(DISTINCT p.variety_id) FROM public.variety_phenology_profile p WHERE p.crop_code = c.crop_code AND p.is_active) AS varieties_with_stage_calendar,
    (SELECT count(DISTINCT r.variety_id) FROM public.variety_resistance r JOIN public.v_crop_varieties v ON v.variety_id = r.variety_id WHERE v.crop_code = c.crop_code) AS varieties_with_resistance,
    (SELECT count(*) FROM alert_rules a WHERE a.crop_code = c.crop_code AND a.compiled AND a.alert_category ~* 'disease|pest') AS risk_alert_rules_running,
    (SELECT count(*) FROM alert_rules a WHERE a.crop_code = c.crop_code AND NOT a.compiled AND a.alert_category ~* 'disease|pest') AS risk_alert_rules_not_running,
    (SELECT count(*) FROM public.disease_risk_model d WHERE d.crop_code = c.crop_code AND d.is_active) AS disease_models_unread,
    (SELECT count(*) FROM public.etl_standards e WHERE e.crop_code = c.crop_code AND e.is_active) AS pest_thresholds
  FROM crops c
),
checks AS (
  SELECT m.*, x.missing
  FROM m
  CROSS JOIN LATERAL (
    SELECT array_remove(ARRAY[
      CASE WHEN m.stages = 0 THEN 'stage_graph' END,
      CASE WHEN m.sowing_windows = 0 THEN 'sowing_window' END,
      CASE WHEN m.regions_with_stage_calendar = 0 THEN 'regional_stage_calendar' END,
      CASE WHEN m.seed_rates = 0 THEN 'seed_rate' END,
      CASE WHEN m.fertilizer_doses = 0 THEN 'fertilizer_dose' END,
      CASE WHEN m.irrigation_rows = 0 THEN 'irrigation_rows' END,
      CASE WHEN m.water_coefficients_approved = 0 THEN 'water_coefficients' END,
      CASE WHEN m.schedule_operations_dated = 0 THEN 'dated_operations' END,
      CASE WHEN m.weed_operations = 0 THEN 'weed_operation' END,
      CASE WHEN m.pest_operations = 0 THEN 'preventive_pest_operation' END,
      CASE WHEN m.disease_operations = 0 THEN 'preventive_disease_operation' END,
      CASE WHEN m.varieties_with_duration = 0 THEN 'variety_duration' END,
      CASE WHEN m.varieties_with_stage_calendar = 0 AND m.stages_with_heat_units = 0 THEN 'variety_calendar_or_heat_units' END,
      CASE WHEN m.stages_with_expected_ndvi = 0 THEN 'expected_ndvi' END,
      CASE WHEN m.risk_alert_rules_running = 0 THEN 'risk_alert_rules' END,
      CASE WHEN m.pest_thresholds = 0 THEN 'pest_thresholds' END
    ], NULL) AS missing
  ) x
)
SELECT crop_code,
       16 - cardinality(missing) AS met,
       16 AS of_total,
       missing,
       stages, stages_with_heat_units, stages_with_expected_ndvi,
       sowing_windows, regions_with_stage_calendar, seed_rates,
       fertilizer_doses, fertilizer_doses_pending, irrigation_rows, water_coefficients_approved,
       rules_total, schedule_operations, schedule_operations_dated,
       weed_operations, pest_operations, disease_operations,
       varieties, varieties_with_duration, varieties_with_stage_calendar, varieties_with_resistance,
       risk_alert_rules_running, risk_alert_rules_not_running, disease_models_unread, pest_thresholds
FROM checks;

COMMENT ON VIEW public.v_crop_schedule_readiness IS
  'Per crop: what the database holds of everything a crop schedule and its daily monitoring need (16 checks). Read-only; nothing reads it in code.';

REVOKE ALL ON public.v_crop_schedule_readiness FROM anon;
GRANT SELECT ON public.v_crop_schedule_readiness TO authenticated, service_role;
