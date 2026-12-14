-- ROLLBACK for 20261208111619_proactive_rule_temperature_range_fix.sql - run ONLY if step 1 must be undone.
-- REPO: kisanshaktiai/kisanshakti-ai-v1 (farmer app).
-- Puts the four rows back as they were before step 1: conditions (literal values copied from the live rows on
-- 2026-12-08, the impossible sql-2.0 predicates included) and is_active true (all four were active). updated_at is set
-- to the time of the rollback. Only rows still in the step-1 state are touched (metadata.compiler 'manual-2026-12-08');
-- if any of the four has changed since, it raises and changes nothing. The DRYRUN runs this statement and checks the
-- rows come back equal to its snapshot. Nothing is deleted.
-- Statement md5 (the DO block below, without the final semicolon): 5520311d3bbb6149cd8cdb653fd114dc

DO $rb$
DECLARE
  n int;
BEGIN
  UPDATE public.proactive_rules r
     SET conditions = v.conditions, is_active = true, updated_at = now()
    FROM (VALUES
      ('POTATO_PR_BLACK_SCURF', '{"all": [{"op": "gt", "path": "weather.temp", "value": 25}, {"op": "lt", "path": "weather.temp", "value": 15}, {"op": "gte", "path": "weather.humidity", "value": 70}], "metadata": {"graph": {"hypothesis_ids": ["HYP_POTATO_BLACK_SCURF_001"]}, "engine": "env-intelligence", "compiler": "sql-2.0", "compiled_at": "2026-08-08 19:24:54.25638+00", "compiled_from": "proactive_legacy", "legacy_condition_type": "weather"}, "legacy_source": {"temp_max": 25, "temp_min": 15, "humidity_min": 70}}'::jsonb),
      ('POTATO_PR_EB_RISK', '{"all": [{"op": "gt", "path": "weather.temp", "value": 30}, {"op": "lt", "path": "weather.temp", "value": 20}, {"op": "gte", "path": "weather.humidity", "value": 75}, {"op": "gte", "path": "derived.lwd_est", "value": 6}], "metadata": {"graph": {"hypothesis_ids": ["HYP_POTATO_EARLY_BLIGHT_001"]}, "engine": "env-intelligence", "compiler": "sql-2.0", "compiled_at": "2026-08-08 19:24:54.25638+00", "compiled_from": "proactive_legacy", "legacy_condition_type": "weather"}, "legacy_source": {"temp_max": 30, "temp_min": 20, "humidity_min": 75, "leaf_wetness_hours": 6}}'::jsonb),
      ('WHEAT_PROACTIVE_BROWN_RUST_001', '{"all": [{"op": "gt", "path": "weather.temp", "value": 25}, {"op": "lt", "path": "weather.temp", "value": 15}, {"op": "gte", "path": "weather.humidity", "value": 65}], "metadata": {"graph": {"hypothesis_ids": ["WH_BROWN_RUST"]}, "engine": "env-intelligence", "compiler": "sql-2.0", "compiled_at": "2026-08-08 19:24:54.25638+00", "compiled_from": "proactive_legacy", "legacy_condition_type": "weather"}, "legacy_source": {"temp_max": 25, "temp_min": 15, "humidity_min": 65}}'::jsonb),
      ('WHEAT_PROACTIVE_YELLOW_RUST_001', '{"all": [{"op": "gt", "path": "weather.temp", "value": 15}, {"op": "lt", "path": "weather.temp", "value": 8}, {"op": "gte", "path": "weather.humidity", "value": 70}, {"op": "gte", "path": "derived.lwd_est", "value": 4}], "metadata": {"graph": {"hypothesis_ids": ["WH_YELLOW_RUST"]}, "engine": "env-intelligence", "compiler": "sql-2.0", "compiled_at": "2026-08-08 19:24:54.25638+00", "compiled_from": "proactive_legacy", "legacy_condition_type": "weather"}, "legacy_source": {"temp_max": 15, "temp_min": 8, "humidity_min": 70, "leaf_wetness_hours": 4}}'::jsonb)
    ) AS v(rule_code, conditions)
   WHERE r.rule_code = v.rule_code
     AND r.conditions->'metadata'->>'compiler' = 'manual-2026-12-08';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 4 THEN
    RAISE EXCEPTION 'expected 4 rules in the step 1 state, found % - nothing changed', n;
  END IF;
END
$rb$;
