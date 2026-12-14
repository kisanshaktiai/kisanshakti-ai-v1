-- ═══════════════════════════════════════════════════════════════════════════
-- DRY RUN for 20261208111619_proactive_rule_temperature_range_fix.sql - changes nothing: the block ends with RAISE EXCEPTION 'DRYRUN ...',
-- so every statement inside it is rolled back. No TEMP tables; one DO block; no session state.
-- REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)
--
-- What it does, in one transaction:
--   1. snapshots the four rules (conditions, is_active), how many rules the engine loads, and every rule that has an
--      impossible bound pair;
--   2. runs the migration statement exactly as written in 20261208111619_proactive_rule_temperature_range_fix.sql (EXECUTE of the same text; its md5 is printed);
--   3. checks each rule: temperature predicates before and after, band equal to legacy_source, other predicates
--      unchanged, graph/engine/legacy_source unchanged, old compile kept, hold reason, and how many active lands have a
--      crop and stage that open the rule today; counts the proactive_rules rows changed;
--   4. runs the statement a second time - it must refuse and change nothing;
--   5. runs the ROLLBACK_20261208111619_proactive_rule_temperature_range_fix.sql statement and checks the four rows are back exactly as in the snapshot;
--   6. RAISE EXCEPTION 'DRYRUN ...' with every result, so the whole transaction is rolled back.
-- Step 1 was applied 2026-12-08 (version 20261208111619); from then on this dry run stops at step 2 with
-- 'expected 4 rules in the audited state, found 0 - nothing changed' - that is expected.
--
-- RESULT of the run on the shared project:
--   Run 2026-12-08 15:20 IST on the shared project, after the PRECHECK passed again (8 of 8 rows ok = true); it ended
--   with RAISE EXCEPTION, so nothing was kept. The message, as returned:
--   DRYRUN step 1, rolled back. statement md5 8e0a3a5c42c6751215482a2b3cf9c956, rollback md5 5520311d3bbb6149cd8cdb653fd114dc
--   rules the engine loads (is_active, env-intelligence): 39 -> 36
--   rules with an impossible bound pair: POTATO_PR_BLACK_SCURF, POTATO_PR_EB_RISK, WHEAT_PROACTIVE_BROWN_RUST_001, WHEAT_PROACTIVE_YELLOW_RUST_001  ->  none
--   proactive_rules rows changed: 4
--   POTATO_PR_BLACK_SCURF: active true -> false; temperature gt 25 and lt 15 -> lte 25 and gte 15; band = legacy_source true;
--     other predicates unchanged true; graph, engine, legacy_source unchanged true; old compile kept true;
--     compiler manual-2026-12-08; hold reason set; active lands whose crop and stage open it today 0
--   POTATO_PR_EB_RISK: active true -> true; temperature gt 30 and lt 20 -> lte 30 and gte 20; band = legacy_source true;
--     other predicates unchanged true; graph, engine, legacy_source unchanged true; old compile kept true;
--     compiler manual-2026-12-08; hold reason none; active lands whose crop and stage open it today 0
--   WHEAT_PROACTIVE_BROWN_RUST_001: active true -> false; temperature gt 25 and lt 15 -> lte 25 and gte 15; band = legacy_source true;
--     other predicates unchanged true; graph, engine, legacy_source unchanged true; old compile kept true;
--     compiler manual-2026-12-08; hold reason set; active lands whose crop and stage open it today 0
--   WHEAT_PROACTIVE_YELLOW_RUST_001: active true -> false; temperature gt 15 and lt 8 -> lte 15 and gte 8; band = legacy_source true;
--     other predicates unchanged true; graph, engine, legacy_source unchanged true; old compile kept true;
--     compiler manual-2026-12-08; hold reason set; active lands whose crop and stage open it today 0
--   second run: refused: expected 4 rules in the audited state, found 0 - nothing changed
--   ROLLBACK restores the rows: yes - conditions and is_active equal the snapshot
-- ═══════════════════════════════════════════════════════════════════════════

DO $dryrun$
DECLARE
  c_rules constant text[] := ARRAY['POTATO_PR_BLACK_SCURF', 'POTATO_PR_EB_RISK', 'WHEAT_PROACTIVE_BROWN_RUST_001', 'WHEAT_PROACTIVE_YELLOW_RUST_001'];
  v_fwd constant text := $fwd$DO $mig$
DECLARE
  c_rules constant text[] := ARRAY['POTATO_PR_BLACK_SCURF', 'POTATO_PR_EB_RISK', 'WHEAT_PROACTIVE_BROWN_RUST_001', 'WHEAT_PROACTIVE_YELLOW_RUST_001'];
  -- Rules kept from firing (is_active false) until their source data is verified. Edit only this list.
  c_hold constant jsonb := jsonb_build_object(
    'WHEAT_PROACTIVE_YELLOW_RUST_001', 'held 2026-12-08 until its source data is verified: the message speaks of a forecast but the engine reads the current weather; no region scope; three different temperature bands for this disease exist in the database',
    'POTATO_PR_BLACK_SCURF', 'held 2026-12-08 until its source data is verified: a seed- and soil-borne disease managed before planting; this rule fires after planting on air temperature and humidity; no advice is linked at its vegetative stage',
    'WHEAT_PROACTIVE_BROWN_RUST_001', 'held 2026-12-08 until a leaf-wetness condition from a verified published source is added: published sources tie infection to dew or free moisture but this rule reads only air humidity; no field record exists to check it');
  c_note constant text := 'temperature band restored from legacy_source: weather.temp gte temp_min and lte temp_max (the sql-2.0 compile, gt temp_max and lt temp_min, could never be true)';
  n int;
BEGIN
  UPDATE public.proactive_rules r
     SET conditions = jsonb_set(
           jsonb_set(r.conditions, '{all}',
             (SELECT jsonb_agg(CASE
                       WHEN e->>'path' = 'weather.temp' AND e->>'op' = 'gt' AND e->'value' = r.conditions->'legacy_source'->'temp_max'
                         THEN jsonb_set(e, '{op}', '"lte"')
                       WHEN e->>'path' = 'weather.temp' AND e->>'op' = 'lt' AND e->'value' = r.conditions->'legacy_source'->'temp_min'
                         THEN jsonb_set(e, '{op}', '"gte"')
                       ELSE e END ORDER BY a.ord)
                FROM jsonb_array_elements(r.conditions->'all') WITH ORDINALITY AS a(e, ord))),
           '{metadata}',
           ((r.conditions->'metadata') - 'compiled_at')
             || jsonb_build_object(
                  'compiler', 'manual-2026-12-08',
                  'note', c_note,
                  'previous_compile', jsonb_build_object(
                    'compiler', r.conditions->'metadata'->'compiler',
                    'compiled_at', r.conditions->'metadata'->'compiled_at',
                    'all', r.conditions->'all'))
             || CASE WHEN (c_hold->>r.rule_code) IS NOT NULL
                     THEN jsonb_build_object('hold_reason', c_hold->r.rule_code)
                     ELSE '{}'::jsonb END),
         is_active = (c_hold->>r.rule_code) IS NULL,
         updated_at = now()
   WHERE r.rule_code = ANY (c_rules)
     AND r.is_active
     AND r.conditions->'metadata'->>'compiler' = 'sql-2.0'
     AND CASE WHEN jsonb_typeof(r.conditions->'legacy_source'->'temp_min') = 'number'
               AND jsonb_typeof(r.conditions->'legacy_source'->'temp_max') = 'number'
              THEN (r.conditions->'legacy_source'->>'temp_min')::numeric < (r.conditions->'legacy_source'->>'temp_max')::numeric
              ELSE false END
     AND r.conditions->'all' @> jsonb_build_array(
           jsonb_build_object('op', 'gt', 'path', 'weather.temp', 'value', r.conditions->'legacy_source'->'temp_max'),
           jsonb_build_object('op', 'lt', 'path', 'weather.temp', 'value', r.conditions->'legacy_source'->'temp_min'))
     AND (SELECT count(*) FROM jsonb_array_elements(r.conditions->'all') e WHERE e->>'path' = 'weather.temp') = 2;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 4 THEN
    RAISE EXCEPTION 'expected 4 rules in the audited state, found % - nothing changed', n;
  END IF;
END
$mig$$fwd$;
  v_rb constant text := $rbk$DO $rb$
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
$rb$$rbk$;
  v_before jsonb;
  v_loaded_before int;
  v_loaded_after int;
  v_bad_before text;
  v_bad_after text;
  v_touched int;
  v_rows text := '';
  v_second text;
  v_rb_same text;
  r record;
BEGIN
  -- 1. before
  SELECT jsonb_object_agg(p.rule_code, jsonb_build_object('is_active', p.is_active, 'conditions', p.conditions))
    INTO v_before FROM public.proactive_rules p WHERE p.rule_code = ANY (c_rules);
  SELECT count(*) INTO v_loaded_before FROM public.proactive_rules p
   WHERE p.is_active AND p.conditions->'metadata'->>'engine' = 'env-intelligence';
  SELECT coalesce(string_agg(z.rule_code, ', ' ORDER BY z.rule_code), 'none') INTO v_bad_before
    FROM (SELECT p.rule_code
            FROM public.proactive_rules p
           WHERE EXISTS (
             SELECT 1
               FROM (SELECT e->>'path' AS path, e->>'op' AS op,
                            CASE WHEN jsonb_typeof(e->'value') = 'number' THEN (e->>'value')::numeric END AS v
                       FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p.conditions->'all') = 'array' THEN p.conditions->'all' ELSE '[]'::jsonb END) e) lo,
                    (SELECT e->>'path' AS path, e->>'op' AS op,
                            CASE WHEN jsonb_typeof(e->'value') = 'number' THEN (e->>'value')::numeric END AS v
                       FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p.conditions->'all') = 'array' THEN p.conditions->'all' ELSE '[]'::jsonb END) e) hi
              WHERE lo.path = hi.path
                AND lo.op IN ('gt', 'gte') AND hi.op IN ('lt', 'lte')
                AND (lo.v > hi.v OR (lo.v = hi.v AND (lo.op = 'gt' OR hi.op = 'lt'))))) z;

  -- 2. the migration statement, as written
  EXECUTE v_fwd;

  -- 3. after
  SELECT count(*) INTO v_loaded_after FROM public.proactive_rules p
   WHERE p.is_active AND p.conditions->'metadata'->>'engine' = 'env-intelligence';
  SELECT coalesce(string_agg(z.rule_code, ', ' ORDER BY z.rule_code), 'none') INTO v_bad_after
    FROM (SELECT p.rule_code
            FROM public.proactive_rules p
           WHERE EXISTS (
             SELECT 1
               FROM (SELECT e->>'path' AS path, e->>'op' AS op,
                            CASE WHEN jsonb_typeof(e->'value') = 'number' THEN (e->>'value')::numeric END AS v
                       FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p.conditions->'all') = 'array' THEN p.conditions->'all' ELSE '[]'::jsonb END) e) lo,
                    (SELECT e->>'path' AS path, e->>'op' AS op,
                            CASE WHEN jsonb_typeof(e->'value') = 'number' THEN (e->>'value')::numeric END AS v
                       FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p.conditions->'all') = 'array' THEN p.conditions->'all' ELSE '[]'::jsonb END) e) hi
              WHERE lo.path = hi.path
                AND lo.op IN ('gt', 'gte') AND hi.op IN ('lt', 'lte')
                AND (lo.v > hi.v OR (lo.v = hi.v AND (lo.op = 'gt' OR hi.op = 'lt'))))) z;
  SELECT count(*) INTO v_touched FROM public.proactive_rules p WHERE p.updated_at = now();
  FOR r IN SELECT p.rule_code, p.crop_code, p.stage_applicable, p.is_active, p.conditions
             FROM public.proactive_rules p WHERE p.rule_code = ANY (c_rules) ORDER BY p.rule_code LOOP
    v_rows := v_rows || E'\n' || r.rule_code
      || ': active ' || (v_before->r.rule_code->>'is_active') || ' -> ' || r.is_active::text
      || '; temperature ' || (SELECT string_agg((e->>'op') || ' ' || (e->>'value'), ' and ' ORDER BY a.ord)
                FROM jsonb_array_elements(v_before->r.rule_code->'conditions'->'all') WITH ORDINALITY AS a(e, ord) WHERE e->>'path' = 'weather.temp')
      || ' -> ' || (SELECT string_agg((e->>'op') || ' ' || (e->>'value'), ' and ' ORDER BY a.ord)
                FROM jsonb_array_elements(r.conditions->'all') WITH ORDINALITY AS a(e, ord) WHERE e->>'path' = 'weather.temp')
      || '; band = legacy_source ' || (r.conditions->'all' @> jsonb_build_array(
             jsonb_build_object('op', 'gte', 'path', 'weather.temp', 'value', r.conditions->'legacy_source'->'temp_min'),
             jsonb_build_object('op', 'lte', 'path', 'weather.temp', 'value', r.conditions->'legacy_source'->'temp_max')))::text
      || '; other predicates unchanged ' || ((SELECT jsonb_agg(e ORDER BY a.ord) FROM jsonb_array_elements(r.conditions->'all') WITH ORDINALITY AS a(e, ord) WHERE e->>'path' <> 'weather.temp')
             IS NOT DISTINCT FROM (SELECT jsonb_agg(e ORDER BY a.ord) FROM jsonb_array_elements(v_before->r.rule_code->'conditions'->'all') WITH ORDINALITY AS a(e, ord) WHERE e->>'path' <> 'weather.temp'))::text
      || '; graph, engine, legacy_source unchanged ' || (
             (r.conditions->'metadata'->'graph') IS NOT DISTINCT FROM (v_before->r.rule_code->'conditions'->'metadata'->'graph')
             AND (r.conditions->'metadata'->'engine') IS NOT DISTINCT FROM (v_before->r.rule_code->'conditions'->'metadata'->'engine')
             AND (r.conditions->'legacy_source') IS NOT DISTINCT FROM (v_before->r.rule_code->'conditions'->'legacy_source'))::text
      || '; old compile kept ' || ((r.conditions->'metadata'->'previous_compile'->'all') IS NOT DISTINCT FROM (v_before->r.rule_code->'conditions'->'all'))::text
      || '; compiler ' || coalesce(r.conditions->'metadata'->>'compiler', 'null')
      || '; hold reason ' || CASE WHEN (r.conditions->'metadata'->>'hold_reason') IS NOT NULL THEN 'set' ELSE 'none' END
      || '; active lands whose crop and stage open it today ' || (SELECT count(DISTINCT cs.land_id)
           FROM public.crop_schedules cs
           JOIN public.crops c ON c.id = cs.crop_id
           JOIN public.lands l ON l.id = cs.land_id AND l.deleted_at IS NULL
          WHERE cs.is_active AND cs.sowing_date IS NOT NULL
            AND lower(c.value) = lower(r.crop_code)
            AND EXISTS (SELECT 1 FROM public.crop_stage_master m
                         WHERE lower(m.crop_code) = lower(c.value)
                           AND m.cultivation_method = cs.cultivation_method AND m.is_active
                           AND (current_date - cs.sowing_date) BETWEEN m.das_min AND m.das_max
                           AND m.growth_stage = ANY (r.stage_applicable)))::text;
  END LOOP;

  -- 4. a second run must refuse and change nothing
  BEGIN
    EXECUTE v_fwd;
    v_second := 'RAN AGAIN - the guard did not stop it';
  EXCEPTION WHEN OTHERS THEN
    v_second := 'refused: ' || SQLERRM;
  END;

  -- 5. the ROLLBACK statement puts the four rows back
  EXECUTE v_rb;
  SELECT CASE WHEN jsonb_object_agg(p.rule_code, jsonb_build_object('is_active', p.is_active, 'conditions', p.conditions)) = v_before
              THEN 'yes - conditions and is_active equal the snapshot' ELSE 'NO - they differ' END
    INTO v_rb_same FROM public.proactive_rules p WHERE p.rule_code = ANY (c_rules);

  RAISE EXCEPTION 'DRYRUN %', 'step 1, rolled back. statement md5 ' || md5(v_fwd) || ', rollback md5 ' || md5(v_rb)
    || E'\n' || 'rules the engine loads (is_active, env-intelligence): ' || v_loaded_before || ' -> ' || v_loaded_after
    || E'\n' || 'rules with an impossible bound pair: ' || v_bad_before || '  ->  ' || v_bad_after
    || E'\n' || 'proactive_rules rows changed: ' || v_touched
    || v_rows
    || E'\n' || 'second run: ' || v_second
    || E'\n' || 'ROLLBACK restores the rows: ' || v_rb_same;
END
$dryrun$;
