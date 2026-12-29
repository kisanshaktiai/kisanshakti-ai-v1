-- Puts back the three functions as they were on 29 December 2026 before 20261229180000. The new function and texts may stay; nothing reads them then.

CREATE OR REPLACE FUNCTION public.resolve_crop_phenology(p_crop_code text, p_crop_cycle text, p_cultivation_method text, p_variety_id uuid, p_sow_date date, p_transplant_date date, p_current_gdd numeric, p_as_of date DEFAULT CURRENT_DATE, p_land_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(stage_uuid uuid, stage_code text, growth_stage text, crop_code text, crop_cycle text, cultivation_method text, previous_stage_uuid uuid, next_stage_uuid uuid, expected_transition_date date, reference_system text, phenology_model text, current_das integer, current_dat integer, current_gdd numeric, expected_height_cm_min numeric, expected_height_cm_max numeric, expected_leaf_count_min integer, expected_leaf_count_max integer, expected_ndvi_min numeric, expected_ndvi_max numeric, phenology_index numeric, confidence numeric, evidence_sources text[], source text, resolver_version integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_crop_code          text := lower(coalesce(p_crop_code, ''));
  v_crop_cycle         text := lower(coalesce(p_crop_cycle, ''));
  v_cultivation_method text := lower(nullif(p_cultivation_method, ''));
  v_das                integer;
  v_dat                integer;
  v_stage              record;
  v_vpp                record;
  v_prev               uuid;
  v_next               uuid;
  v_next_das_min       integer;
  v_evidence           text[] := ARRAY[]::text[];
  v_confidence         numeric := 0.5;
  v_source             text := 'das_provisional';
  v_variety_source     text;
  v_gdd_target         numeric;
  v_phen_index         numeric;
  v_transition_match   record;
  v_new_stage          record;
  v_ledger             record;
  v_gate               record;
  v_stage_day          integer;
  v_next_ref           text;
  v_canon              record;
BEGIN
  IF v_crop_code = '' OR p_sow_date IS NULL THEN RETURN; END IF;

  v_das := (p_as_of - p_sow_date);
  v_dat := CASE WHEN p_transplant_date IS NOT NULL THEN (p_as_of - p_transplant_date) END;

  IF v_cultivation_method IS NOT NULL THEN
    v_evidence := v_evidence || ARRAY['cultivation_method:' || v_cultivation_method];
  END IF;

  IF p_land_id IS NOT NULL THEN
    SELECT stl.to_stage_uuid, stl.confidence, stl.trigger_type, stl.evaluated_at
      INTO v_ledger
      FROM public.stage_transition_log stl
      JOIN public.crop_stage_master csm ON csm.id = stl.to_stage_uuid
     WHERE stl.land_id = p_land_id
       AND coalesce((stl.evidence->>'applied')::boolean, true)
       AND lower(csm.crop_code) = v_crop_code
       AND stl.evaluated_at::date >= p_sow_date
       AND coalesce(stl.trigger_type,'') NOT LIKE 'germination_gate%'
     ORDER BY stl.evaluated_at DESC
     LIMIT 1;

    IF v_ledger.to_stage_uuid IS NOT NULL THEN
      SELECT csm.* INTO v_stage
        FROM public.crop_stage_master csm
       WHERE csm.id = v_ledger.to_stage_uuid;
      IF FOUND THEN
        IF lower(coalesce(v_ledger.trigger_type, '')) IN ('das', 'dat', 'autonomous_init') THEN
          v_source     := 'das_ledger_provisional';
          v_confidence := least(0.5, coalesce(v_ledger.confidence, 0.5));
        ELSE
          v_source     := 'biological_ledger';
          v_confidence := greatest(0.85, coalesce(v_ledger.confidence, 0.85));
        END IF;
        v_evidence := v_evidence || ARRAY[
          'ledger_trigger:' || coalesce(v_ledger.trigger_type, 'unknown'),
          'ledger_at:' || v_ledger.evaluated_at::date::text
        ];
      END IF;
    END IF;
  END IF;

  IF v_stage IS NULL THEN
    SELECT csm.* INTO v_stage
      FROM public.crop_stage_master csm
     WHERE csm.is_active
       AND lower(csm.crop_code) = v_crop_code
       AND (
             v_crop_cycle = ''
          OR coalesce(lower(csm.crop_cycle),'') = ''
          OR lower(csm.crop_cycle) = v_crop_cycle
       )
       AND csm.cultivation_method IS NOT NULL
       AND (
             lower(csm.cultivation_method) = 'any'
          OR (v_cultivation_method IS NOT NULL
              AND lower(csm.cultivation_method) = v_cultivation_method)
       )
       AND coalesce(csm.stage_node_type,'') NOT IN ('operational','alias')
       AND (
             CASE lower(coalesce(csm.das_reference, 'sowing'))
               WHEN 'transplanting' THEN
                 (v_dat IS NOT NULL AND v_dat BETWEEN coalesce(csm.das_min, 0) AND coalesce(csm.das_max, 9999))
               WHEN 'nursery_sowing' THEN
                 (v_das BETWEEN coalesce(csm.das_min, 0) AND coalesce(csm.das_max, 9999))
               WHEN 'planting' THEN
                 (v_das BETWEEN coalesce(csm.das_min, 0) AND coalesce(csm.das_max, 9999))
               WHEN 'ratoon_initiation' THEN
                 (v_das BETWEEN coalesce(csm.das_min, 0) AND coalesce(csm.das_max, 9999))
               ELSE
                 (v_das BETWEEN coalesce(csm.das_min, 0) AND coalesce(csm.das_max, 9999))
             END
           )
     ORDER BY
       (v_cultivation_method IS NOT NULL AND lower(csm.cultivation_method) = v_cultivation_method) DESC,
       (lower(csm.cultivation_method) = 'any') DESC,
       (lower(csm.crop_cycle) = v_crop_cycle) DESC NULLS LAST,
       (coalesce(csm.stage_node_type,'') = 'biological') DESC,
       csm.das_min ASC
     LIMIT 1;

    IF NOT FOUND THEN RETURN; END IF;
    v_source     := 'das_provisional';
    v_confidence := 0.5;
    v_evidence   := v_evidence || ARRAY[
      'das_window:' || v_das::text,
      'day_anchor:' || lower(coalesce(v_stage.das_reference,'sowing')),
      CASE WHEN v_dat IS NOT NULL THEN 'dat:' || v_dat::text ELSE 'dat:none' END
    ];
  END IF;

  IF p_land_id IS NOT NULL AND v_ledger.to_stage_uuid IS NOT NULL THEN
    SELECT est.rule_id, est.to_stage_uuid, est.confidence AS match_confidence, est.trigger_type
      INTO v_transition_match
      FROM public.evaluate_stage_transitions(p_land_id, v_stage.id) est
     WHERE est.matched
     ORDER BY est.priority DESC
     LIMIT 1;

    IF v_transition_match.to_stage_uuid IS NOT NULL THEN
      SELECT csm.* INTO v_new_stage
        FROM public.crop_stage_master csm
       WHERE csm.id = v_transition_match.to_stage_uuid;
      IF FOUND THEN
        v_evidence := v_evidence || ARRAY[
          'transition_rule:' || v_transition_match.rule_id::text,
          'transition_trigger:' || v_transition_match.trigger_type
        ];
        IF lower(coalesce(v_transition_match.trigger_type,'')) IN ('das','dat') THEN
          v_confidence := least(0.5, greatest(v_confidence, coalesce(v_transition_match.match_confidence, 0.5)));
        ELSE
          v_confidence := greatest(v_confidence, coalesce(v_transition_match.match_confidence, 0.85));
          v_source     := 'evidence_transition';
        END IF;
        v_stage := v_new_stage;
      END IF;
    END IF;
  END IF;

  IF p_land_id IS NOT NULL AND v_source IN ('das_provisional','das_ledger_provisional') THEN
    SELECT gs.state, gs.held_stage_uuid INTO v_gate
      FROM public.stage_gate_state gs
     WHERE gs.land_id = p_land_id
       AND gs.gate = 'GERMINATION'
       AND gs.state IN ('waiting','conditions_favorable','failure_suspected');
    IF v_gate.held_stage_uuid IS NOT NULL AND v_gate.held_stage_uuid <> v_stage.id THEN
      SELECT csm.* INTO v_stage
        FROM public.crop_stage_master csm WHERE csm.id = v_gate.held_stage_uuid;
      IF FOUND THEN
        v_source     := 'gate_constrained_calendar';
        v_confidence := least(v_confidence, 0.5);
        v_evidence   := v_evidence || ARRAY['gate:GERMINATION:' || v_gate.state];
      END IF;
    END IF;
  END IF;

  -- 2026-12-12: an operation row (harvest, planting ...) or an alternative-name row is not a biological
  -- stage. Report the biological stage it points to (crop_stage_master.canonical_stage_id) and keep the
  -- original row name in the evidence. A row with no pointer is returned as before.
  IF coalesce(v_stage.stage_node_type,'') IN ('operational','alias') AND v_stage.canonical_stage_id IS NOT NULL THEN
    SELECT csm.* INTO v_canon
      FROM public.crop_stage_master csm
     WHERE csm.id = v_stage.canonical_stage_id AND csm.is_active;
    IF FOUND THEN
      v_evidence := v_evidence || ARRAY['resolved_from:' || lower(v_stage.growth_stage)];
      v_stage := v_canon;
    END IF;
  END IF;

  IF p_variety_id IS NOT NULL THEN
    SELECT vpp.* INTO v_vpp
      FROM public.variety_phenology_profile vpp
     WHERE vpp.is_active
       AND lower(vpp.crop_code) = v_crop_code
       AND vpp.variety_id = p_variety_id
       AND vpp.stage_uuid = v_stage.id
     ORDER BY (lower(coalesce(vpp.crop_cycle,'')) = v_crop_cycle) DESC NULLS LAST
     LIMIT 1;

    IF FOUND THEN
      v_variety_source := 'variety_profile:' || p_variety_id::text;
      IF v_source NOT IN ('das_provisional','das_ledger_provisional') THEN
        v_confidence := greatest(v_confidence, 0.90);
      END IF;
    END IF;
  END IF;

  IF v_vpp IS NULL THEN
    SELECT vpp.* INTO v_vpp
      FROM public.variety_phenology_profile vpp
     WHERE vpp.is_active
       AND lower(vpp.crop_code) = v_crop_code
       AND vpp.variety_id IS NULL
       AND vpp.stage_uuid = v_stage.id
     ORDER BY (lower(coalesce(vpp.crop_cycle,'')) = v_crop_cycle) DESC NULLS LAST
     LIMIT 1;

    IF FOUND THEN
      v_variety_source := 'variety_profile:generic';
    END IF;
  END IF;

  v_prev := v_stage.prev_stage_id;
  IF v_prev IS NULL THEN
    SELECT csm.id INTO v_prev
      FROM public.crop_stage_master csm
     WHERE csm.is_active
       AND lower(csm.crop_code) = v_crop_code
       AND csm.cultivation_method IS NOT NULL
       AND (
             lower(csm.cultivation_method) = 'any'
          OR (v_cultivation_method IS NOT NULL
              AND lower(csm.cultivation_method) = v_cultivation_method)
       )
       AND coalesce(csm.stage_node_type,'') NOT IN ('operational','alias')
       AND lower(coalesce(csm.das_reference,'sowing')) = lower(coalesce(v_stage.das_reference,'sowing'))
       AND csm.das_max IS NOT NULL
       AND csm.das_max < coalesce(v_stage.das_min, 0)
     ORDER BY csm.das_max DESC
     LIMIT 1;
  END IF;

  v_next := v_stage.next_stage_id;
  IF v_next IS NOT NULL THEN
    SELECT csm.das_min, lower(coalesce(csm.das_reference,'sowing'))
      INTO v_next_das_min, v_next_ref
      FROM public.crop_stage_master csm WHERE csm.id = v_next;
  ELSE
    SELECT csm.id, csm.das_min, lower(coalesce(csm.das_reference,'sowing'))
      INTO v_next, v_next_das_min, v_next_ref
      FROM public.crop_stage_master csm
     WHERE csm.is_active
       AND lower(csm.crop_code) = v_crop_code
       AND csm.cultivation_method IS NOT NULL
       AND (
             lower(csm.cultivation_method) = 'any'
          OR (v_cultivation_method IS NOT NULL
              AND lower(csm.cultivation_method) = v_cultivation_method)
       )
       AND coalesce(csm.stage_node_type,'') NOT IN ('operational','alias')
       AND lower(coalesce(csm.das_reference,'sowing')) = lower(coalesce(v_stage.das_reference,'sowing'))
       AND csm.das_min IS NOT NULL
       AND csm.das_min > coalesce(v_stage.das_max, 9999)
     ORDER BY csm.das_min ASC
     LIMIT 1;
  END IF;

  v_stage_day := CASE
    WHEN lower(coalesce(v_stage.das_reference,'sowing')) = 'transplanting' THEN v_dat
    ELSE v_das
  END;

  IF p_current_gdd IS NOT NULL AND v_stage.gdd_max IS NOT NULL AND v_stage.gdd_max > 0 THEN
    v_gdd_target := v_stage.gdd_max;
    v_phen_index := least(1.0, greatest(0.0, p_current_gdd / v_gdd_target));
  ELSIF v_stage_day IS NOT NULL
        AND v_stage.das_max IS NOT NULL AND v_stage.das_max > coalesce(v_stage.das_min, 0) THEN
    v_phen_index := least(1.0, greatest(0.0,
      (v_stage_day - coalesce(v_stage.das_min, 0))::numeric
      / greatest(1, v_stage.das_max - coalesce(v_stage.das_min, 0))::numeric));
  ELSE
    v_phen_index := NULL;
  END IF;

  IF v_stage.boundary_grace_days IS NOT NULL AND v_stage_day IS NOT NULL THEN
    IF v_stage.das_max IS NOT NULL
       AND (v_stage.das_max - v_stage_day) BETWEEN 0 AND v_stage.boundary_grace_days THEN
      v_evidence := v_evidence || ARRAY['boundary_zone:approaching_next_stage'];
    ELSIF (v_stage_day - coalesce(v_stage.das_min, 0)) BETWEEN 0 AND v_stage.boundary_grace_days THEN
      v_evidence := v_evidence || ARRAY['boundary_zone:recently_entered'];
    END IF;
  END IF;

  IF v_variety_source IS NOT NULL THEN
    v_evidence := v_evidence || ARRAY[v_variety_source];
  END IF;

  RETURN QUERY
  SELECT
    v_stage.id,
    v_stage.stage_code,
    v_stage.growth_stage,
    upper(v_crop_code),
    nullif(v_crop_cycle, ''),
    coalesce(nullif(lower(v_stage.cultivation_method), ''), v_cultivation_method),
    v_prev,
    v_next,
    CASE
      WHEN v_next_das_min IS NULL THEN NULL
      WHEN v_next_ref = 'transplanting' THEN
        CASE WHEN p_transplant_date IS NOT NULL THEN (p_transplant_date + v_next_das_min) END
      ELSE (p_sow_date + v_next_das_min)
    END,
    coalesce(v_stage.reference_system, 'BBCH'),
    coalesce(v_stage.phenology_model, 'crop_stage_master'),
    v_das,
    v_dat,
    p_current_gdd,
    coalesce(v_vpp.expected_height_cm_min, v_stage.expected_height_cm_min),
    coalesce(v_vpp.expected_height_cm_max, v_stage.expected_height_cm_max),
    coalesce(v_vpp.expected_leaf_count_min, v_stage.expected_leaf_count_min),
    coalesce(v_vpp.expected_leaf_count_max, v_stage.expected_leaf_count_max),
    coalesce(v_vpp.expected_ndvi_min, v_stage.expected_ndvi_min),
    coalesce(v_vpp.expected_ndvi_max, v_stage.expected_ndvi_max),
    v_phen_index,
    v_confidence,
    v_evidence,
    v_source,
    9;
END;
$function$;

CREATE OR REPLACE FUNCTION public.initialize_crop_cycle_stage(p_land_id uuid)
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
$function$;

CREATE OR REPLACE FUNCTION public.apply_stage_transitions(p_land_id uuid)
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
$function$;
