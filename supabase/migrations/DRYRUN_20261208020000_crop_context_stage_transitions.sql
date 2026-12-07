-- ═══════════════════════════════════════════════════════════════════════════
-- DRY RUN for STAGED_20261208020000_crop_context_stage_transitions.sql — changes nothing: the block ends with RAISE EXCEPTION 'DRYRUN ...',
-- so everything inside it is rolled back. Each snapshot's own writes (apply_stage_transitions ledger rows,
-- the phenology job's stage cache) are also undone right away by an inner block, so the "before" and
-- "after" snapshots start from the same data. No TEMP tables; one DO block; no session state.
-- REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)
-- Run it at a quiet time, away from the phenology-daily job.
--
-- Dry run on live data, 2026-12-08 01:45 IST (DRYRUN_20261208020000_crop_context_stage_transitions.sql, rolled back):
--   46 lands checked, 9 values differ.
--   Lands with an active crop cycle (7): the stage rules the engine evaluates (target stage, matched, day
--     counts, day gate), and what apply_stage_transitions does, are the SAME on all 7. The phenology job
--     before = after: 7 lands processed, 7 stages written, same stage and day count on all 7.
--   The one change on those 7: Mala 3307fac1 stage validation now gets a day count (none -> 357), because
--     that land has no planting date on the land itself; validation result unchanged (not blocked, 0 warnings).
--   Lands without an active crop cycle: the validation day count is now empty on 8 lands (it came from old
--     land dates); nothing else changes for them.
--   Bodies the dry run applied have exactly the "New body md5" values in the migration header.
--
-- Who sees the change: the nightly phenology job and every caller of apply_stage_transitions (AI chat turn,
--   record_transplant on the Schedule page, record_germination). Tenant Portal and SaaS admin: no call.
-- ═══════════════════════════════════════════════════════════════════════════

DO $dryrun$
DECLARE
  v_before jsonb; v_after jsonb; v_job_before jsonb; v_job_after jsonb;
  v_diff text := ''; v_other text; v_n_changed int := 0; v_n_lands int := 0;
  v_k text; v_f text;
BEGIN
  -- 1. live functions
  -- per land: rules the stage engine evaluates, the validation inputs, and what apply_stage_transitions
  -- would do (its ledger writes are undone right after, so the next phase starts from the same state)
  BEGIN
    SELECT jsonb_object_agg(l.id::text, jsonb_build_object(
      'name', l.name,
      'transitions', (SELECT jsonb_agg(jsonb_build_object('to', csm.stage_code, 'matched', e.matched,
                                 'das', e.evidence->'das', 'dat', e.evidence->'dat',
                                 'gate', e.evidence->'das_gate'->>'reason')
                               ORDER BY e.priority DESC, csm.stage_code, e.rule_id)
                        FROM public.evaluate_stage_transitions(l.id) e
                        LEFT JOIN public.crop_stage_master csm ON csm.id = e.to_stage_uuid),
      'validation', (SELECT jsonb_build_object('das', v->'inputs'->'das', 'blocked', v->'blocked', 'warnings', v->'warnings')
                       FROM (SELECT public.evaluate_stage_validation(l.id,
                               (SELECT r.stage_code FROM public.resolve_crop_phenology(l.id) r LIMIT 1)) AS v) x),
      'apply', (SELECT (a - 'validation') || jsonb_build_object('validation_das', a->'validation'->'inputs'->'das',
                                                              'validation_blocked', a->'validation'->'blocked')
                  FROM (SELECT public.apply_stage_transitions(l.id) AS a) y)))
      INTO v_before
      FROM public.lands l;
    RAISE EXCEPTION 'undo snapshot writes';
  EXCEPTION WHEN raise_exception THEN NULL;
  END;
  -- the nightly phenology job once, and the stage cache it leaves (undone right after)
  BEGIN
    v_job_before := jsonb_build_object('job', public.run_daily_phenology() - 'ran_at',
      'stage_cache', (SELECT jsonb_object_agg(trim(l.name) || ' ' || left(l.id::text, 8),
                               coalesce(l.crop_stage, '') || ' das ' || coalesce(l.das::text, '-'))
                        FROM public.lands l WHERE public.land_has_active_crop_cycle(l.id)));
    RAISE EXCEPTION 'undo job writes';
  EXCEPTION WHEN raise_exception THEN NULL;
  END;

  -- 2. the migration, statement by statement
  EXECUTE $m01$CREATE OR REPLACE FUNCTION public.evaluate_stage_transitions(p_land_id uuid, p_from_stage uuid DEFAULT NULL::uuid)
 RETURNS TABLE(rule_id uuid, from_stage_uuid uuid, to_stage_uuid uuid, trigger_type text, priority integer, confidence numeric, matched boolean, evidence jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_land          record;
  v_ctx           record;
  v_crop          text;
  v_cycle         text;
  v_das           int;
  v_dat           int;
  v_gdd           numeric;
  v_rule          record;
  v_cond          jsonb;
  v_ok            boolean;
  v_all_ok        boolean;
  v_any_ok        boolean;
  v_child_ok      boolean;
  v_from          uuid;
  v_observational boolean;
  v_tgt           record;
  v_vpp_min       integer;
  v_gate_min      integer;
  v_grace         integer;
  v_day           integer;
  v_gate          jsonb;
BEGIN
  SELECT l.id, l.current_gdd
    INTO v_land
    FROM public.lands l WHERE l.id = p_land_id;
  IF NOT FOUND THEN RETURN; END IF;

  -- Cycle, variety, sowing and transplant dates: the land's crop-context authority
  -- (public.resolve_crop_context) = the active schedule while the land has an active crop cycle.
  SELECT cc.* INTO v_ctx FROM public.resolve_crop_context(p_land_id) cc;

  v_crop  := upper(coalesce((SELECT bp.crop_code FROM public.resolve_biological_profile(p_land_id) bp LIMIT 1),''));
  v_cycle := lower(coalesce(v_ctx.crop_cycle,''));
  v_gdd   := v_land.current_gdd;
  v_das   := CASE WHEN v_ctx.sowing_date IS NOT NULL
                  THEN (current_date - v_ctx.sowing_date) END;
  v_dat   := CASE WHEN v_ctx.transplant_date IS NOT NULL
                  THEN (current_date - v_ctx.transplant_date) END;

  IF p_from_stage IS NULL THEN
    v_from := (SELECT r.stage_uuid FROM public.resolve_crop_phenology(p_land_id) r LIMIT 1);
  ELSE
    v_from := p_from_stage;
  END IF;

  IF v_from IS NULL THEN RETURN; END IF;

  FOR v_rule IN
    SELECT stc.*
      FROM public.stage_transition_conditions stc
     WHERE stc.is_active
       AND upper(stc.crop_code) = v_crop
       AND (
             v_cycle = ''
          OR stc.crop_cycle IS NULL
          OR lower(stc.crop_cycle) IN ('', 'universal', 'any', 'all')
          OR lower(stc.crop_cycle) = v_cycle
       )
       AND stc.from_stage_uuid = v_from
     ORDER BY stc.priority DESC, stc.created_at ASC
  LOOP
    v_observational := lower(coalesce(v_rule.trigger_type,'')) IN ('morphology_stage','event','observation');

    IF v_rule.trigger_type = 'composite' THEN
      v_all_ok := true;
      v_any_ok := false;
      FOR v_cond IN SELECT jsonb_array_elements(coalesce(v_rule.trigger_config->'conditions','[]'::jsonb))
      LOOP
        v_child_ok := public.stc_eval_single(
          v_cond->>'type', v_cond, p_land_id, v_das, v_dat, v_gdd
        );
        v_all_ok := v_all_ok AND v_child_ok;
        v_any_ok := v_any_ok OR v_child_ok;
        IF lower(coalesce(v_cond->>'type','')) IN ('morphology_stage','event','observation') THEN
          v_observational := true;
        END IF;
      END LOOP;
      v_ok := CASE WHEN v_rule.combinator = 'ANY' THEN v_any_ok ELSE v_all_ok END;
    ELSE
      v_ok := public.stc_eval_single(
        v_rule.trigger_type, v_rule.trigger_config, p_land_id, v_das, v_dat, v_gdd
      );
    END IF;

    v_gate := NULL;
    IF v_ok AND NOT v_observational THEN
      SELECT csm.das_min, csm.boundary_grace_days,
             lower(coalesce(csm.das_reference,'sowing')) AS ref
        INTO v_tgt
        FROM public.crop_stage_master csm
       WHERE csm.id = v_rule.to_stage_uuid;

      v_vpp_min := NULL;
      IF v_ctx.variety_id IS NOT NULL THEN
        SELECT vpp.das_min_override INTO v_vpp_min
          FROM public.variety_phenology_profile vpp
         WHERE vpp.is_active
           AND vpp.variety_id = v_ctx.variety_id
           AND vpp.stage_uuid = v_rule.to_stage_uuid
           AND vpp.das_min_override IS NOT NULL
         ORDER BY (lower(coalesce(vpp.crop_cycle,'')) = v_cycle) DESC NULLS LAST
         LIMIT 1;
      END IF;

      v_gate_min := coalesce(v_vpp_min, v_tgt.das_min);
      v_grace    := coalesce(v_tgt.boundary_grace_days, 0);
      v_day      := CASE WHEN v_tgt.ref = 'transplanting' THEN v_dat ELSE v_das END;

      IF v_gate_min IS NOT NULL THEN
        IF v_day IS NULL THEN
          v_ok   := false;
          v_gate := jsonb_build_object(
            'blocked', true, 'reason', 'no_day_anchor', 'anchor', v_tgt.ref,
            'das_min_effective', v_gate_min, 'grace_days', v_grace);
        ELSIF v_day < (v_gate_min - v_grace) THEN
          v_ok   := false;
          v_gate := jsonb_build_object(
            'blocked', true, 'reason', 'before_plausible_window',
            'day', v_day, 'anchor', v_tgt.ref,
            'das_min_effective', v_gate_min, 'grace_days', v_grace,
            'min_source', CASE WHEN v_vpp_min IS NOT NULL
                               THEN 'variety_phenology_profile.das_min_override'
                               ELSE 'crop_stage_master.das_min' END);
        ELSE
          v_gate := jsonb_build_object(
            'blocked', false, 'day', v_day, 'anchor', v_tgt.ref,
            'das_min_effective', v_gate_min, 'grace_days', v_grace);
        END IF;
      END IF;
    END IF;

    rule_id         := v_rule.id;
    from_stage_uuid := v_rule.from_stage_uuid;
    to_stage_uuid   := v_rule.to_stage_uuid;
    trigger_type    := v_rule.trigger_type;
    priority        := v_rule.priority;
    confidence      := v_rule.confidence;
    matched         := v_ok;
    evidence        := jsonb_build_object(
      'das', v_das, 'dat', v_dat, 'gdd', v_gdd,
      'combinator', v_rule.combinator,
      'trigger_config', v_rule.trigger_config,
      'observational', v_observational
    ) || CASE WHEN v_gate IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('das_gate', v_gate) END;
    RETURN NEXT;
  END LOOP;
END;
$function$$m01$;
  EXECUTE $m02$CREATE OR REPLACE FUNCTION public.evaluate_stage_validation(p_land_id uuid, p_target_stage text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_land record;
  v_crop text;
  v_lat numeric;
  v_das int;
  v_gdd numeric;
  v_tmax numeric;
  v_tmin numeric;
  v_moisture numeric;
  v_day_len numeric;
  r record;
  rule_passed boolean;
  rule_value numeric;
  v_threshold numeric;
  v_is_min boolean;
  results jsonb := '[]'::jsonb;
  blocked boolean := false;
  warn_count int := 0;
BEGIN
  SELECT id, center_lat, current_gdd
    INTO v_land
    FROM public.lands
   WHERE id = p_land_id;

  IF v_land.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'land_not_found');
  END IF;

  v_crop := upper(coalesce((SELECT bp.crop_code FROM public.resolve_biological_profile(p_land_id) bp LIMIT 1), ''));
  v_lat  := v_land.center_lat;
  v_gdd  := v_land.current_gdd;

  -- Sowing date: the land's crop-context authority (public.resolve_crop_context) = the active
  -- schedule's sowing date while the land has an active crop cycle.
  v_das := (SELECT (current_date - cc.sowing_date)::int FROM public.resolve_crop_context(p_land_id) cc);

  v_day_len := public.calc_day_length_hours(v_lat, current_date);

  SELECT max(wa.temp_max_celsius), min(wa.temp_min_celsius)
    INTO v_tmax, v_tmin
    FROM public.weather_aggregates wa
   WHERE wa.land_id = p_land_id
     AND wa.aggregate_date >= current_date - 7;

  IF v_tmax IS NULL THEN
    SELECT max(wo.temperature_celsius), min(wo.temperature_celsius)
      INTO v_tmax, v_tmin
      FROM public.weather_observations wo
     WHERE wo.land_id = p_land_id
       AND wo.observation_date >= current_date - 7;
  END IF;

  SELECT soil_moisture_surface_percent
    INTO v_moisture
    FROM public.soil_health
   WHERE land_id = p_land_id
   ORDER BY COALESCE(
              CASE
                WHEN moisture_measurement_date IS NULL THEN NULL
                WHEN moisture_measurement_date > 100000000000
                  THEN to_timestamp(moisture_measurement_date / 1000.0)
                ELSE to_timestamp(moisture_measurement_date)
              END,
              updated_at,
              created_at
            ) DESC NULLS LAST
   LIMIT 1;

  FOR r IN
    SELECT svr.*
      FROM public.stage_validation_rules svr
     WHERE svr.active
       AND upper(svr.crop_code) = v_crop
       AND upper(coalesce(svr.stage_code, '')) IN (upper(coalesce(p_target_stage,'')), '')
  LOOP
    rule_passed := true;
    rule_value  := NULL;
    v_is_min    := NULL;
    -- threshold is read defensively: das_min rows use {"days":N}; other legal types are
    -- expected to carry value/threshold/min/max. Non-numeric or absent -> NULL -> no fail.
    v_threshold := coalesce(
      NULLIF(r.rule_config->>'value','')::numeric,
      NULLIF(r.rule_config->>'threshold','')::numeric,
      NULLIF(r.rule_config->>'min','')::numeric,
      NULLIF(r.rule_config->>'max','')::numeric,
      NULLIF(r.rule_config->>'days','')::numeric
    );

    IF    r.rule_type = 'das_min'          THEN rule_value := v_das;      v_is_min := true;
    ELSIF r.rule_type = 'gdd_min'          THEN rule_value := v_gdd;      v_is_min := true;
    ELSIF r.rule_type = 'temp_min_c'       THEN rule_value := v_tmin;     v_is_min := true;
    ELSIF r.rule_type = 'temp_max_c'       THEN rule_value := v_tmax;     v_is_min := false;
    ELSIF r.rule_type = 'moisture_min_pct' THEN rule_value := v_moisture; v_is_min := true;
    ELSIF r.rule_type = 'moisture_max_pct' THEN rule_value := v_moisture; v_is_min := false;
    ELSIF r.rule_type = 'photoperiod_min'  THEN rule_value := v_day_len;  v_is_min := true;
    ELSIF r.rule_type = 'photoperiod_max'  THEN rule_value := v_day_len;  v_is_min := false;
    -- event_present / observation_present: presence checks, config shape unverified and no
    -- live rows; left non-blocking rather than fabricating a pass/fail from an assumed schema.
    END IF;

    IF rule_value IS NULL OR v_threshold IS NULL OR v_is_min IS NULL THEN
      rule_passed := true;   -- missing observed value or non-numeric rule can never fail
    ELSE
      IF v_is_min AND rule_value < v_threshold THEN rule_passed := false; END IF;
      IF (NOT v_is_min) AND rule_value > v_threshold THEN rule_passed := false; END IF;
    END IF;

    IF NOT rule_passed THEN
      IF upper(coalesce(r.severity,'WARN')) = 'BLOCK' THEN
        blocked := true;
      ELSE
        warn_count := warn_count + 1;
      END IF;
    END IF;

    results := results || jsonb_build_object(
      'rule_code', r.rule_code,
      'rule_type', r.rule_type,
      'severity',  r.severity,
      'value',     rule_value,
      'threshold', v_threshold,
      'passed',    rule_passed
    );
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true,
    'blocked', blocked,
    'warnings', warn_count,
    'target_stage', p_target_stage,
    'inputs', jsonb_build_object(
      'das', v_das, 'gdd', v_gdd, 'tmax', v_tmax, 'tmin', v_tmin,
      'soil_moisture', v_moisture, 'day_length', v_day_len
    ),
    'rules', results
  );
END;
$function$$m02$;
  EXECUTE $m03$CREATE OR REPLACE FUNCTION public.initialize_crop_cycle_stage(p_land_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_phen   record;
  v_crop   text;
  v_sow    date;
  v_exists boolean;
BEGIN
  -- Sowing date: the land's crop-context authority (public.resolve_crop_context) = the active
  -- schedule's sowing date while the land has an active crop cycle.
  SELECT lower(coalesce((SELECT bp.crop_code FROM public.resolve_biological_profile(p_land_id) bp LIMIT 1),'')),
         (SELECT cc.sowing_date FROM public.resolve_crop_context(p_land_id) cc)
    INTO v_crop, v_sow
    FROM public.lands l
   WHERE l.id = p_land_id;

  IF v_crop IS NULL OR v_crop = '' THEN
    RETURN jsonb_build_object('ok', true, 'initialized', false, 'reason', 'no_crop');
  END IF;

  IF v_sow IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'initialized', false, 'reason', 'no_sow_date');
  END IF;

  SELECT EXISTS (
    SELECT 1
      FROM public.stage_transition_log stl
      JOIN public.crop_stage_master csm ON csm.id = stl.to_stage_uuid
     WHERE stl.land_id = p_land_id
       AND lower(csm.crop_code) = v_crop
       AND stl.evaluated_at::date >= v_sow
       AND coalesce((stl.evidence->>'applied')::boolean, true)
  ) INTO v_exists;

  IF v_exists THEN
    RETURN jsonb_build_object('ok', true, 'initialized', false, 'reason', 'already_anchored');
  END IF;

  SELECT r.stage_uuid, r.stage_code
    INTO v_phen
    FROM public.resolve_crop_phenology(p_land_id) r
   LIMIT 1;

  IF v_phen.stage_uuid IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'initialized', false, 'reason', 'stage_unresolved');
  END IF;

  INSERT INTO public.stage_transition_log(
    land_id, from_stage_uuid, to_stage_uuid, rule_id,
    trigger_type, confidence, evidence
  ) VALUES (
    p_land_id, NULL, v_phen.stage_uuid, NULL,
    'autonomous_init', 0.50,
    jsonb_build_object(
      'applied',       true,
      'blocked',       false,
      'reason',        'autonomous_cycle_initialization',
      'to_stage_code', v_phen.stage_code,
      'trigger',       'autonomous_init',
      'crop_code',     v_crop,
      'sow_date',      v_sow,
      'cycle_key',     v_crop || ':' || v_sow::text,
      'evidence_tier', 'calendar'
    )
  );

  RETURN jsonb_build_object(
    'ok', true, 'initialized', true,
    'stage', v_phen.stage_code,
    'cycle_key', v_crop || ':' || v_sow::text
  );
END;
$function$$m03$;
  EXECUTE $m04$CREATE OR REPLACE FUNCTION public.apply_stage_transitions(p_land_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_top          record;
  v_from_uuid    uuid;
  v_to_uuid      uuid;
  v_from_code    text;
  v_to_code      text;
  v_validation   jsonb;
  v_blocked      boolean;
  v_evidence     jsonb;
  v_reason       text;
  v_crop         text;
  v_sow          date;
  v_init         jsonb;
  v_anchor       uuid;
  v_gated        record;
BEGIN
  v_init := public.initialize_crop_cycle_stage(p_land_id);

  -- Sowing date: the land's crop-context authority (public.resolve_crop_context) = the active
  -- schedule's sowing date while the land has an active crop cycle.
  SELECT lower(coalesce((SELECT bp.crop_code FROM public.resolve_biological_profile(p_land_id) bp LIMIT 1), '')),
         (SELECT cc.sowing_date FROM public.resolve_crop_context(p_land_id) cc)
    INTO v_crop, v_sow
    FROM public.lands l
   WHERE l.id = p_land_id;

  IF coalesce(v_crop,'') = '' OR v_sow IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'applied', false, 'reason', 'no_crop_or_sow_date', 'init', v_init);
  END IF;

  SELECT stl.to_stage_uuid INTO v_anchor
    FROM public.stage_transition_log stl
    JOIN public.crop_stage_master csm ON csm.id = stl.to_stage_uuid
   WHERE stl.land_id = p_land_id
     AND coalesce((stl.evidence->>'applied')::boolean, true)
     AND lower(csm.crop_code) = v_crop
     AND stl.evaluated_at::date >= v_sow
     AND coalesce(stl.trigger_type,'') NOT LIKE 'germination_gate%'
   ORDER BY stl.evaluated_at DESC
   LIMIT 1;

  IF v_anchor IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'applied', false, 'reason', 'no_anchor', 'init', v_init);
  END IF;

  SELECT rule_id, from_stage_uuid, to_stage_uuid, trigger_type,
         priority, confidence, matched, evidence
    INTO v_top
    FROM public.evaluate_stage_transitions(p_land_id, v_anchor)
   WHERE matched = true
   ORDER BY priority DESC NULLS LAST, confidence DESC NULLS LAST
   LIMIT 1;

  IF v_top.rule_id IS NULL THEN
    SELECT e.trigger_type, e.priority, e.to_stage_uuid, e.evidence
      INTO v_gated
      FROM public.evaluate_stage_transitions(p_land_id, v_anchor) e
     WHERE coalesce((e.evidence->'das_gate'->>'blocked')::boolean, false)
     ORDER BY e.priority DESC NULLS LAST
     LIMIT 1;

    IF v_gated.to_stage_uuid IS NOT NULL THEN
      INSERT INTO public.stage_review_queue (crop_code, issue_type, detail, proposed_resolution, severity, status)
      SELECT v_crop,
             'stage_evidence_conflict',
             'land=' || p_land_id::text || ' trigger=' || v_gated.trigger_type
               || ' target=' || coalesce((SELECT stage_code FROM public.crop_stage_master WHERE id = v_gated.to_stage_uuid), '?')
               || ' gate=' || (v_gated.evidence->'das_gate')::text,
             'Confirm the stage in the field (photo/observation), or set crop_stage_master.boundary_grace_days / variety_phenology_profile.das_min_override with a source.',
             'medium', 'open'
       WHERE NOT EXISTS (
         SELECT 1 FROM public.stage_review_queue q
          WHERE q.status = 'open' AND q.issue_type = 'stage_evidence_conflict'
            AND q.detail LIKE 'land=' || p_land_id::text || ' trigger=' || v_gated.trigger_type || ' target=%'
       );
      RETURN jsonb_build_object('ok', true, 'applied', false, 'reason', 'no_match_gated',
                                'gated_trigger', v_gated.trigger_type,
                                'gate', v_gated.evidence->'das_gate', 'init', v_init);
    END IF;

    RETURN jsonb_build_object('ok', true, 'applied', false, 'reason', 'no_match', 'init', v_init);
  END IF;

  v_from_uuid := v_top.from_stage_uuid;
  v_to_uuid   := v_top.to_stage_uuid;

  SELECT stage_code INTO v_from_code FROM public.crop_stage_master WHERE id = v_from_uuid;
  SELECT stage_code INTO v_to_code   FROM public.crop_stage_master WHERE id = v_to_uuid;

  v_validation := public.evaluate_stage_validation(p_land_id, v_to_code);
  v_blocked    := coalesce((v_validation->>'blocked')::boolean, false);
  v_reason     := CASE WHEN v_blocked THEN 'blocked_by_validation' ELSE 'matched' END;

  v_evidence := jsonb_build_object(
    'applied',        NOT v_blocked,
    'blocked',        v_blocked,
    'reason',         v_reason,
    'from_stage_code',v_from_code,
    'to_stage_code',  v_to_code,
    'priority',       v_top.priority,
    'trigger',        v_top.trigger_type,
    'transition',     v_top.evidence,
    'validation',     v_validation,
    'crop_code',      v_crop,
    'sow_date',       v_sow,
    'cycle_key',      v_crop || ':' || coalesce(v_sow::text, 'unknown'),
    'from_stage_source', 'ledger',
    'engine',         'apply_stage_transitions@p0-2026-08-30'
  );

  INSERT INTO public.stage_transition_log(
    land_id, from_stage_uuid, to_stage_uuid, rule_id,
    trigger_type, confidence, evidence
  ) VALUES (
    p_land_id, v_from_uuid, v_to_uuid, v_top.rule_id,
    v_top.trigger_type, v_top.confidence, v_evidence
  );

  IF v_blocked THEN
    RETURN jsonb_build_object(
      'ok', true, 'applied', false, 'reason', 'blocked_by_validation',
      'from_stage', v_from_code, 'to_stage', v_to_code,
      'validation', v_validation, 'init', v_init
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true, 'applied', true,
    'from_stage', v_from_code, 'to_stage', v_to_code,
    'validation', v_validation, 'init', v_init
  );
END;
$function$$m04$;

  -- 3. new functions
  -- per land: rules the stage engine evaluates, the validation inputs, and what apply_stage_transitions
  -- would do (its ledger writes are undone right after, so the next phase starts from the same state)
  BEGIN
    SELECT jsonb_object_agg(l.id::text, jsonb_build_object(
      'name', l.name,
      'transitions', (SELECT jsonb_agg(jsonb_build_object('to', csm.stage_code, 'matched', e.matched,
                                 'das', e.evidence->'das', 'dat', e.evidence->'dat',
                                 'gate', e.evidence->'das_gate'->>'reason')
                               ORDER BY e.priority DESC, csm.stage_code, e.rule_id)
                        FROM public.evaluate_stage_transitions(l.id) e
                        LEFT JOIN public.crop_stage_master csm ON csm.id = e.to_stage_uuid),
      'validation', (SELECT jsonb_build_object('das', v->'inputs'->'das', 'blocked', v->'blocked', 'warnings', v->'warnings')
                       FROM (SELECT public.evaluate_stage_validation(l.id,
                               (SELECT r.stage_code FROM public.resolve_crop_phenology(l.id) r LIMIT 1)) AS v) x),
      'apply', (SELECT (a - 'validation') || jsonb_build_object('validation_das', a->'validation'->'inputs'->'das',
                                                              'validation_blocked', a->'validation'->'blocked')
                  FROM (SELECT public.apply_stage_transitions(l.id) AS a) y)))
      INTO v_after
      FROM public.lands l;
    RAISE EXCEPTION 'undo snapshot writes';
  EXCEPTION WHEN raise_exception THEN NULL;
  END;
  -- the nightly phenology job once, and the stage cache it leaves (undone right after)
  BEGIN
    v_job_after := jsonb_build_object('job', public.run_daily_phenology() - 'ran_at',
      'stage_cache', (SELECT jsonb_object_agg(trim(l.name) || ' ' || left(l.id::text, 8),
                               coalesce(l.crop_stage, '') || ' das ' || coalesce(l.das::text, '-'))
                        FROM public.lands l WHERE public.land_has_active_crop_cycle(l.id)));
    RAISE EXCEPTION 'undo job writes';
  EXCEPTION WHEN raise_exception THEN NULL;
  END;

  -- 4. report: every change on lands with an active crop cycle; a count per value for the others
  FOR v_k IN SELECT jsonb_object_keys(v_before) ORDER BY 1 LOOP
    v_n_lands := v_n_lands + 1;
    FOR v_f IN SELECT jsonb_object_keys(v_before->v_k) ORDER BY 1 LOOP
      IF v_f <> 'name' AND (v_before->v_k->v_f) IS DISTINCT FROM (v_after->v_k->v_f) THEN
        v_n_changed := v_n_changed + 1;
        IF public.land_has_active_crop_cycle(v_k::uuid) THEN
          v_diff := v_diff || E'\n' || (v_before->v_k->>'name') || ' ' || left(v_k, 8) || ' ' || v_f || ': '
                    || coalesce((v_before->v_k->v_f)::text, 'null') || '  ->  ' || coalesce((v_after->v_k->v_f)::text, 'null');
        END IF;
      END IF;
    END LOOP;
  END LOOP;
  SELECT string_agg(f || ': ' || n || ' lands (' || names || ')', E'\n' ORDER BY f) INTO v_other
    FROM (SELECT f.key AS f, count(*) AS n, string_agg(trim(v_before->k.key->>'name') || ' ' || left(k.key, 8), ', ' ORDER BY k.key) AS names
            FROM jsonb_each(v_before) k
            CROSS JOIN LATERAL jsonb_each(k.value) f
           WHERE f.key <> 'name'
             AND NOT public.land_has_active_crop_cycle(k.key::uuid)
             AND f.value IS DISTINCT FROM (v_after->k.key->f.key)
           GROUP BY f.key) t;

  RAISE EXCEPTION 'DRYRUN %', 'step 1b, rolled back. lands=' || v_n_lands || ' changed_values=' || v_n_changed
    || E'\n' || 'phenology job before: ' || v_job_before::text
    || E'\n' || 'phenology job after:  ' || v_job_after::text
    || E'\n' || 'bodies applied (md5): ' || (SELECT string_agg(p.oid::regprocedure::text || '=' || md5(p.prosrc), ' ' ORDER BY p.oid::regprocedure::text)
                                              FROM pg_proc p WHERE p.oid = ANY (ARRAY['public.evaluate_stage_transitions(uuid,uuid)', 'public.evaluate_stage_validation(uuid,text)', 'public.initialize_crop_cycle_stage(uuid)', 'public.apply_stage_transitions(uuid)']::regprocedure[]))
    || E'\n' || 'CHANGES ON LANDS WITH AN ACTIVE CROP CYCLE:' || coalesce(nullif(v_diff, ''), ' none')
    || E'\n' || 'CHANGES ON LANDS WITHOUT ONE (count per value):' || E'\n' || coalesce(v_other, 'none');
END
$dryrun$;
