-- STAGE AND SEASON FIX (29 December 2026). Run the whole file once. Safe to run twice.
--
-- 1. One stage calendar. New function crop_stage_windows_for_land gives the day windows of every stage on a land: the variety's own
--    days first, then the state university's calendar for the planting season (crop_stage_regional_window, crop_sowing_window), then the
--    crop's general calendar. The schedule function already works this way; now the chat and the nightly job use the same days.
-- 2. The stage is read from that calendar every time. A stored calendar guess, or a stage of an earlier schedule or method, no longer counts.
--    An observed stage (photo, field event) counts for the length of that stage. Heat units and satellite count only when the age allows it.
-- 3. The nightly job writes the stage from the same calendar.
-- 4. Three texts (mr, hi, en): the chat asks for crop, date and method when a field has no running season.
--
-- Changes 3 functions, adds 1 function and 9 text rows. No DELETE, no DROP. No farm data is changed by this file.
-- Affects: crop stage in the chat, on the land page and in the nightly job. Undo: docs/decision-brain/audit-v2/UNDO_stage_calendar_20261229.sql

CREATE OR REPLACE FUNCTION public.crop_stage_windows_for_land(
  p_land_id uuid, p_crop_code text, p_crop_cycle text, p_cultivation_method text,
  p_variety_id uuid, p_sow_date date, p_transplant_date date)
 RETURNS TABLE(stage_uuid uuid, growth_stage text, day_ref text, day_from integer, day_to integer,
               start_date date, end_date date, is_concurrent boolean, method_rank integer,
               season text, calendar_source text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
DECLARE
  v_crop   text := lower(coalesce(p_crop_code,''));
  v_cycle  text := lower(coalesce(p_crop_cycle,''));
  v_method text := lower(nullif(trim(coalesce(p_cultivation_method,'')),''));
  v_region text; v_uni text; v_regime text; v_season text; v_class text;
  v_event_date date; v_use_dat boolean := false; v_n integer;
  v_after record; v_before record;
BEGIN
  -- The day windows of every stage of this crop on this land. Same order of authority as the schedule
  -- function (ai-smart-schedule: classifySowingWindow, applyRegionalStageWindows, applyVarietyStageWindows):
  -- the variety's own days, then the state university's calendar for the planting season, then the crop's
  -- general calendar.
  IF v_crop = '' OR p_sow_date IS NULL THEN RETURN; END IF;

  IF p_land_id IS NOT NULL THEN
    SELECT lower(v.region_code), lower(v.university_code) INTO v_region, v_uni
      FROM public.v_land_region v WHERE v.land_id = p_land_id LIMIT 1;
    SELECT CASE WHEN ws.is_irrigated THEN 'irrigated' WHEN ws.is_irrigated = false THEN 'rainfed' END INTO v_regime
      FROM public.lands l JOIN public.water_sources ws ON lower(trim(ws.value)) = lower(trim(l.water_source))
     WHERE l.id = p_land_id LIMIT 1;
  END IF;

  -- Planting season: where the date falls in the published sowing windows of the state.
  IF v_region IS NOT NULL AND v_method IS NOT NULL THEN
    v_use_dat := p_transplant_date IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.crop_sowing_window s
       WHERE s.is_active AND s.review_status = 'approved' AND lower(s.crop_code) = v_crop
         AND lower(s.cultivation_method) = v_method AND lower(s.region_code) = v_region
         AND lower(s.window_event) = 'transplanting');
    v_event_date := CASE WHEN v_use_dat THEN p_transplant_date ELSE p_sow_date END;

    WITH s AS (
      SELECT lower(s.season) AS season, lower(s.window_class) AS class, s.start_month*100+s.start_day AS a, s.end_month*100+s.end_day AS b,
             coalesce(lower(s.water_regime),'any') AS regime, coalesce(lower(s.university_code) = v_uni, false) AS own,
             bool_or(coalesce(lower(s.university_code) = v_uni, false)) OVER () AS has_own, s.university_code IS NULL AS shared
        FROM public.crop_sowing_window s
       WHERE s.is_active AND s.review_status = 'approved' AND lower(s.crop_code) = v_crop
         AND lower(s.cultivation_method) = v_method AND lower(s.region_code) = v_region
         AND (v_regime IS NULL OR coalesce(lower(s.water_regime),'any') IN ('any','',v_regime))
         AND (lower(coalesce(s.window_event,'')) = 'transplanting') = v_use_dat
    ), x AS (SELECT extract(month FROM v_event_date)::int*100 + extract(day FROM v_event_date)::int AS md),
    i AS (
      SELECT s.* , (s.regime = v_regime) AS specific FROM s, x
       WHERE (s.own OR s.shared OR NOT s.has_own)
         AND CASE WHEN s.a <= s.b THEN x.md BETWEEN s.a AND s.b ELSE x.md >= s.a OR x.md <= s.b END
    ), p AS (SELECT DISTINCT season, class FROM i WHERE coalesce(specific,false) OR NOT EXISTS (SELECT 1 FROM i k WHERE k.specific))
    SELECT count(*), min(season), min(class) INTO v_n, v_season, v_class FROM p;

    IF v_n > 1 THEN v_season := NULL; v_class := NULL;
    ELSIF v_n = 0 THEN
      -- Outside every window: the nearer one, the season that just closed or the one about to open.
      WITH s AS (
        SELECT lower(s.season) AS season, s.start_month AS sm, s.start_day AS sd, s.end_month AS em, s.end_day AS ed,
               coalesce(lower(s.university_code) = v_uni, false) AS own, s.university_code IS NULL AS shared,
               bool_or(coalesce(lower(s.university_code) = v_uni, false)) OVER () AS has_own
          FROM public.crop_sowing_window s
         WHERE s.is_active AND s.review_status = 'approved' AND lower(s.crop_code) = v_crop
           AND lower(s.cultivation_method) = v_method AND lower(s.region_code) = v_region
           AND (v_regime IS NULL OR coalesce(lower(s.water_regime),'any') IN ('any','',v_regime))
           AND (lower(coalesce(s.window_event,'')) = 'transplanting') = v_use_dat
      ), k AS (
        SELECT s.season,
               (SELECT min(v_event_date - d) FROM (SELECT (make_date(extract(year FROM v_event_date)::int - n, s.em, 1) + (s.ed - 1))::date AS d FROM generate_series(0,1) n) q WHERE d <= v_event_date) AS since_end,
               (SELECT min(d - v_event_date) FROM (SELECT (make_date(extract(year FROM v_event_date)::int + n, s.sm, 1) + (s.sd - 1))::date AS d FROM generate_series(0,1) n) q WHERE d >= v_event_date) AS to_start
          FROM s WHERE s.own OR s.shared OR NOT s.has_own
      )
      SELECT CASE WHEN (SELECT min(since_end) FROM k) < (SELECT min(to_start) FROM k)
                  THEN (SELECT k.season FROM k ORDER BY since_end, k.season LIMIT 1)
                  ELSE (SELECT k.season FROM k ORDER BY to_start, k.season LIMIT 1) END,
             CASE WHEN (SELECT min(since_end) FROM k) < (SELECT min(to_start) FROM k) THEN 'late' END
        INTO v_season, v_class;
    END IF;
  END IF;

  RETURN QUERY
  WITH base AS (
    SELECT m.id, m.growth_stage, lower(coalesce(m.das_reference,'sowing')) AS ref, m.das_min, m.das_max,
           coalesce(m.is_concurrent_window,false) AS conc,
           CASE WHEN lower(m.cultivation_method) = v_method THEN 0 ELSE 1 END AS mrank
      FROM public.crop_stage_master m
     WHERE m.is_active AND lower(m.crop_code) = v_crop
       AND (v_cycle = '' OR coalesce(lower(m.crop_cycle),'') IN ('', v_cycle))
       AND m.cultivation_method IS NOT NULL
       AND (lower(m.cultivation_method) = 'any' OR lower(m.cultivation_method) = v_method)
       AND coalesce(m.stage_node_type,'') NOT IN ('operational','alias')
       AND m.das_min IS NOT NULL
  ), reg AS (
    SELECT DISTINCT ON (r.stage_uuid) r.*
      FROM public.crop_stage_regional_window r
     WHERE r.is_active AND r.review_status = 'approved' AND lower(r.crop_code) = v_crop
       AND lower(r.region_code) = v_region
       AND coalesce(lower(r.cultivation_method),'any') IN ('any','all','',coalesce(v_method,'any'))
       AND coalesce(lower(r.season),'any')       IN ('any','all','',coalesce(v_season,'any'))
       AND coalesce(lower(r.window_class),'any') IN ('any','all','',coalesce(v_class,'any'))
       AND coalesce(lower(r.water_regime),'any') IN ('any','all','',coalesce(v_regime,'any'))
       AND (r.stage_present = false OR r.das_min_override <= r.das_max_override)
     ORDER BY r.stage_uuid,
              CASE WHEN lower(r.university_code) = v_uni THEN 2 WHEN r.university_code IS NULL THEN 1 ELSE 0 END DESC,
              (coalesce(lower(r.season),'any') NOT IN ('any','all',''))::int
                + (coalesce(lower(r.window_class),'any') NOT IN ('any','all',''))::int
                + (coalesce(lower(r.water_regime),'any') NOT IN ('any','all',''))::int
                + (coalesce(lower(r.cultivation_method),'any') NOT IN ('any','all',''))::int DESC,
              r.id
  ), var AS (
    SELECT DISTINCT ON (p.stage_uuid) p.*
      FROM public.variety_phenology_profile p
     WHERE p_variety_id IS NOT NULL AND p.is_active AND p.variety_id = p_variety_id
       AND p.das_min_override IS NOT NULL AND p.das_max_override IS NOT NULL AND p.das_min_override <= p.das_max_override
       AND coalesce(lower(p.cultivation_method),'any') IN ('any','',coalesce(v_method,'any'))
     ORDER BY p.stage_uuid, (lower(p.cultivation_method) = v_method) DESC NULLS LAST, p.id
  ), merged AS (
    SELECT b.id, b.growth_stage, b.ref, b.conc, b.mrank,
           CASE WHEN var.stage_uuid IS NOT NULL THEN var.das_min_override WHEN reg.stage_uuid IS NOT NULL THEN reg.das_min_override ELSE b.das_min END::int AS a,
           CASE WHEN var.stage_uuid IS NOT NULL THEN var.das_max_override WHEN reg.stage_uuid IS NOT NULL THEN reg.das_max_override ELSE coalesce(b.das_max, 9999) END::int AS z,
           CASE WHEN var.stage_uuid IS NOT NULL THEN 'variety' WHEN reg.stage_uuid IS NOT NULL THEN 'regional:' || coalesce(v_season,'any') ELSE 'general' END AS src
      FROM base b
      LEFT JOIN reg ON reg.stage_uuid = b.id
           AND (reg.stage_present = false OR (CASE WHEN lower(reg.das_reference) = 'transplanting' THEN 'transplanting' ELSE 'start' END)
                = (CASE WHEN b.ref = 'transplanting' THEN 'transplanting' ELSE 'start' END))
      LEFT JOIN var ON var.stage_uuid = b.id
           AND (var.das_reference IS NULL OR (CASE WHEN lower(var.das_reference) = 'transplanting' THEN 'transplanting' ELSE 'start' END)
                = (CASE WHEN b.ref = 'transplanting' THEN 'transplanting' ELSE 'start' END))
     WHERE coalesce(reg.stage_present, true)
       AND (b.ref <> 'transplanting' OR p_transplant_date IS NOT NULL)
  )
  SELECT m.id, m.growth_stage, m.ref, m.a, m.z,
         (CASE WHEN m.ref = 'transplanting' THEN p_transplant_date ELSE p_sow_date END + m.a)::date,
         (CASE WHEN m.ref = 'transplanting' THEN p_transplant_date ELSE p_sow_date END + m.z)::date,
         m.conc, m.mrank, v_season, m.src
    FROM merged m;
END;
$function$;
REVOKE ALL ON FUNCTION public.crop_stage_windows_for_land(uuid,text,text,text,uuid,date,date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crop_stage_windows_for_land(uuid,text,text,text,uuid,date,date) TO service_role;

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
  v_win                record;
  v_hold               integer;
BEGIN
  IF v_crop_code = '' OR p_sow_date IS NULL THEN RETURN; END IF;

  v_das := (p_as_of - p_sow_date);
  v_dat := CASE WHEN p_transplant_date IS NOT NULL THEN (p_as_of - p_transplant_date) END;

  IF v_cultivation_method IS NOT NULL THEN
    v_evidence := v_evidence || ARRAY['cultivation_method:' || v_cultivation_method];
  END IF;

  -- 1. The calendar stage: the one calendar of this land (crop_stage_windows_for_land).
  SELECT w.* INTO v_win
    FROM public.crop_stage_windows_for_land(p_land_id, v_crop_code, v_crop_cycle, v_cultivation_method,
                                            p_variety_id, p_sow_date, p_transplant_date) w
   WHERE w.start_date <= p_as_of
   ORDER BY (p_as_of <= w.end_date) DESC,
            CASE WHEN p_as_of <= w.end_date THEN w.is_concurrent ELSE false END ASC,
            CASE WHEN p_as_of <= w.end_date THEN w.start_date ELSE w.end_date END DESC,
            w.method_rank ASC, w.stage_uuid
   LIMIT 1;
  IF v_win.stage_uuid IS NOT NULL THEN
    SELECT csm.* INTO v_stage FROM public.crop_stage_master csm WHERE csm.id = v_win.stage_uuid;
    v_evidence := v_evidence || ARRAY[
      'das_window:' || v_das::text,
      'day_anchor:' || v_win.day_ref,
      'calendar:' || v_win.calendar_source,
      CASE WHEN v_dat IS NOT NULL THEN 'dat:' || v_dat::text ELSE 'dat:none' END
    ];
    IF p_as_of > v_win.end_date THEN
      v_evidence := v_evidence || ARRAY['past_last_day_of_window:' || (p_as_of - v_win.end_date)::text];
    END IF;
  END IF;

  -- 2. Evidence stored in the ledger (never a stored calendar guess: the calendar is read fresh above).
  --    An observed stage holds for the length of that stage after the day it was seen. An estimate
  --    (heat units, satellite) holds only while the land's own calendar allows that stage.
  IF p_land_id IS NOT NULL THEN
    SELECT stl.to_stage_uuid, stl.confidence, lower(coalesce(stl.trigger_type,'')) AS trigger_type,
           stl.evaluated_at, w.start_date, w.end_date
      INTO v_ledger
      FROM public.stage_transition_log stl
      JOIN public.crop_stage_master csm ON csm.id = stl.to_stage_uuid
      LEFT JOIN public.crop_stage_windows_for_land(p_land_id, v_crop_code, v_crop_cycle, v_cultivation_method,
                                                   p_variety_id, p_sow_date, p_transplant_date) w
             ON w.stage_uuid = coalesce(CASE WHEN csm.stage_node_type IN ('operational','alias') THEN csm.canonical_stage_id END, csm.id)
     WHERE stl.land_id = p_land_id
       AND coalesce((stl.evidence->>'applied')::boolean, true)
       AND lower(csm.crop_code) = v_crop_code
       AND lower(csm.cultivation_method) IN ('any', coalesce(v_cultivation_method, lower(csm.cultivation_method)))
       AND stl.evaluated_at::date BETWEEN p_sow_date AND p_as_of
       AND lower(coalesce(stl.trigger_type,'')) NOT IN ('', 'das','dat','autonomous_init')
       AND coalesce(stl.trigger_type,'') NOT LIKE 'germination_gate%'
     ORDER BY stl.evaluated_at DESC
     LIMIT 1;

    IF v_ledger.to_stage_uuid IS NOT NULL THEN
      v_hold := coalesce(v_ledger.end_date - v_ledger.start_date, 0);
      IF (CASE WHEN v_ledger.trigger_type IN ('gdd','ndvi','composite')
              THEN coalesce(p_as_of BETWEEN v_ledger.start_date AND v_ledger.end_date, false)
              ELSE p_as_of <= v_ledger.evaluated_at::date + v_hold
                   OR coalesce(p_as_of BETWEEN v_ledger.start_date AND v_ledger.end_date, false) END) THEN
        SELECT csm.* INTO v_stage FROM public.crop_stage_master csm WHERE csm.id = v_ledger.to_stage_uuid;
        v_source     := 'biological_ledger';
        v_confidence := greatest(0.85, coalesce(v_ledger.confidence, 0.85));
        v_evidence   := v_evidence || ARRAY['ledger_trigger:' || v_ledger.trigger_type,
                                            'ledger_at:' || v_ledger.evaluated_at::date::text];
      ELSE
        v_evidence := v_evidence || ARRAY['ledger_set_aside:' || v_ledger.trigger_type || ':' || v_ledger.evaluated_at::date::text];
      END IF;
    END IF;
  END IF;

  IF v_stage IS NULL THEN RETURN; END IF;

  -- 3. A new observation or estimate that moves the crop on from this stage.
  IF p_land_id IS NOT NULL THEN
    SELECT est.rule_id, est.to_stage_uuid, est.confidence AS match_confidence, est.trigger_type
      INTO v_transition_match
      FROM public.evaluate_stage_transitions(p_land_id, v_stage.id) est
      LEFT JOIN public.crop_stage_windows_for_land(p_land_id, v_crop_code, v_crop_cycle, v_cultivation_method,
                                                   p_variety_id, p_sow_date, p_transplant_date) w
             ON w.stage_uuid = est.to_stage_uuid
     WHERE est.matched
       AND lower(coalesce(est.trigger_type,'')) NOT IN ('das','dat')
       AND (coalesce((est.evidence->>'observational')::boolean, false)
            OR p_as_of BETWEEN w.start_date AND w.end_date)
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
        v_confidence := greatest(v_confidence, coalesce(v_transition_match.match_confidence, 0.85));
        v_source     := 'evidence_transition';
        v_stage      := v_new_stage;
      END IF;
    END IF;
  END IF;

  IF p_land_id IS NOT NULL AND v_source IN ('das_provisional','das_ledger_provisional') THEN
    SELECT gs.state, gs.held_stage_uuid INTO v_gate
      FROM public.stage_gate_state gs
      JOIN public.crop_stage_master hs ON hs.id = gs.held_stage_uuid AND lower(hs.crop_code) = v_crop_code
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

  -- The days of this stage on this land, for everything below.
  SELECT w.* INTO v_win
    FROM public.crop_stage_windows_for_land(p_land_id, v_crop_code, v_crop_cycle, v_cultivation_method,
                                            p_variety_id, p_sow_date, p_transplant_date) w
   WHERE w.stage_uuid = v_stage.id LIMIT 1;
  IF v_win.stage_uuid IS NOT NULL THEN
    v_stage.das_min := v_win.day_from;
    v_stage.das_max := v_win.day_to;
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

  -- The next stage by the same calendar (a stage the region's calendar does not have is never named next).
  IF v_win.stage_uuid IS NOT NULL THEN
    v_next := NULL; v_next_das_min := NULL; v_next_ref := NULL;
    SELECT w.stage_uuid, w.day_from, w.day_ref INTO v_next, v_next_das_min, v_next_ref
      FROM public.crop_stage_windows_for_land(p_land_id, v_crop_code, v_crop_cycle, v_cultivation_method,
                                              p_variety_id, p_sow_date, p_transplant_date) w
     WHERE w.start_date > v_win.start_date
     ORDER BY w.start_date, w.is_concurrent, w.stage_uuid LIMIT 1;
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
    10;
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
  v_method text;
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

  SELECT cc.cultivation_method INTO v_method FROM public.resolve_crop_context(p_land_id) cc;

  -- A stage of another growing method (an earlier, cancelled schedule) does not count as this crop's start.
  SELECT EXISTS (
    SELECT 1
      FROM public.stage_transition_log stl
      JOIN public.crop_stage_master csm ON csm.id = stl.to_stage_uuid
     WHERE stl.land_id = p_land_id
       AND lower(csm.crop_code) = v_crop
       AND lower(csm.cultivation_method) IN ('any', coalesce(v_method, lower(csm.cultivation_method)))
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
  v_method       text;
  v_cal          record;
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

  SELECT cc.cultivation_method INTO v_method FROM public.resolve_crop_context(p_land_id) cc;

  SELECT stl.to_stage_uuid INTO v_anchor
    FROM public.stage_transition_log stl
    JOIN public.crop_stage_master csm ON csm.id = stl.to_stage_uuid
   WHERE stl.land_id = p_land_id
     AND coalesce((stl.evidence->>'applied')::boolean, true)
     AND lower(csm.crop_code) = v_crop
     AND lower(csm.cultivation_method) IN ('any', coalesce(v_method, lower(csm.cultivation_method)))
     AND stl.evaluated_at::date >= v_sow
     AND coalesce(stl.trigger_type,'') NOT LIKE 'germination_gate%'
   ORDER BY stl.evaluated_at DESC
   LIMIT 1;

  IF v_anchor IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'applied', false, 'reason', 'no_anchor', 'init', v_init);
  END IF;

  -- The calendar moves the stage by the land's own calendar (resolve_crop_phenology), so the ledger can
  -- not stay behind or run ahead of it. Day-count rules are no longer read here.
  SELECT r.stage_uuid, r.stage_code, r.source, r.current_das, r.evidence_sources
    INTO v_cal FROM public.resolve_crop_phenology(p_land_id) r LIMIT 1;
  IF v_cal.stage_uuid IS NOT NULL AND v_cal.source = 'das_provisional' THEN
    IF v_cal.stage_uuid = v_anchor THEN
      RETURN jsonb_build_object('ok', true, 'applied', false, 'reason', 'no_match', 'init', v_init);
    END IF;
    SELECT stage_code INTO v_from_code FROM public.crop_stage_master WHERE id = v_anchor;
    INSERT INTO public.stage_transition_log(land_id, from_stage_uuid, to_stage_uuid, rule_id, trigger_type, confidence, evidence)
    VALUES (p_land_id, v_anchor, v_cal.stage_uuid, NULL, 'das', 0.50, jsonb_build_object(
      'applied', true, 'blocked', false, 'reason', 'calendar_window', 'trigger', 'das',
      'from_stage_code', v_from_code, 'to_stage_code', v_cal.stage_code, 'das', v_cal.current_das,
      'evidence_sources', to_jsonb(v_cal.evidence_sources), 'crop_code', v_crop, 'sow_date', v_sow,
      'cycle_key', v_crop || ':' || v_sow::text, 'engine', 'apply_stage_transitions@2026-12-29'));
    RETURN jsonb_build_object('ok', true, 'applied', true, 'reason', 'calendar_window',
                              'from_stage', v_from_code, 'to_stage', v_cal.stage_code, 'init', v_init);
  END IF;

  SELECT rule_id, from_stage_uuid, to_stage_uuid, trigger_type,
         priority, confidence, matched, evidence
    INTO v_top
    FROM public.evaluate_stage_transitions(p_land_id, v_anchor)
   WHERE matched = true
     AND lower(coalesce(trigger_type,'')) NOT IN ('das','dat')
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

INSERT INTO public.system_config (config_key, config_value, description) VALUES
  ('season_ask_crop_and_date_mr', '"या शेतात सध्या कोणते पीक आहे आणि त्याची पेरणी किंवा लागवड कोणत्या तारखेला केली? इथेच लिहा, उदाहरण: गहू, 10 नोव्हेंबर. मग मी लगेच तुमच्या प्रश्नाचे उत्तर देतो."'::jsonb, 'ai-agriculture-chat: The land has no running crop: asks for the crop and the sowing or planting date in the chat.'),
  ('season_ask_crop_and_date_hi', '"इस खेत में अभी कौन सी फसल है और उसकी बुवाई या रोपाई किस तारीख को हुई? यहीं लिखें, उदाहरण: गेहूं, 10 नवंबर. फिर मैं तुरंत आपके सवाल का जवाब दूंगा."'::jsonb, 'ai-agriculture-chat: The land has no running crop: asks for the crop and the sowing or planting date in the chat.'),
  ('season_ask_crop_and_date_en', '"Which crop is in this field now, and on what date was it sown or planted? Write it here, for example: wheat, 10 November. Then I will answer your question at once."'::jsonb, 'ai-agriculture-chat: The land has no running crop: asks for the crop and the sowing or planting date in the chat.'),
  ('season_ask_date_mr', '"पीक: {crop}. याची पेरणी किंवा लागवड कोणत्या तारखेला केली? इथेच लिहा, उदाहरण: 10 नोव्हेंबर. शेतात दुसरे पीक असेल तर त्याचे नावही लिहा."'::jsonb, 'ai-agriculture-chat: The land has no running crop, but the crop is known: asks for the date. {crop} = crop name.'),
  ('season_ask_date_hi', '"फसल: {crop}. इसकी बुवाई या रोपाई किस तारीख को हुई? यहीं लिखें, उदाहरण: 10 नवंबर. खेत में दूसरी फसल हो तो उसका नाम भी लिखें."'::jsonb, 'ai-agriculture-chat: The land has no running crop, but the crop is known: asks for the date. {crop} = crop name.'),
  ('season_ask_date_en', '"Crop: {crop}. On what date was it sown or planted? Write it here, for example: 10 November. If another crop is in the field, write its name too."'::jsonb, 'ai-agriculture-chat: The land has no running crop, but the crop is known: asks for the date. {crop} = crop name.'),
  ('season_ask_method_mr', '"{crop} कोणत्या पद्धतीने लावले आहे? {methods}"'::jsonb, 'ai-agriculture-chat: The crop is grown in more than one way: asks which one. {crop} = crop name, {methods} = the ways.'),
  ('season_ask_method_hi', '"{crop} किस तरीके से लगाई है? {methods}"'::jsonb, 'ai-agriculture-chat: The crop is grown in more than one way: asks which one. {crop} = crop name, {methods} = the ways.'),
  ('season_ask_method_en', '"How was the {crop} planted? {methods}"'::jsonb, 'ai-agriculture-chat: The crop is grown in more than one way: asks which one. {crop} = crop name, {methods} = the ways.')
ON CONFLICT (config_key) DO NOTHING;

-- Read-only check. texts_present must be 9. stage_now is the new stage; stage_shown_before is what the land page still shows until tonight's job.
SELECT left(l.id::text, 8) AS field, r.crop_code, r.current_das AS day, l.crop_stage AS stage_shown_before, r.growth_stage AS stage_now,
       (SELECT e FROM unnest(r.evidence_sources) e WHERE e LIKE 'calendar:%' LIMIT 1) AS calendar, r.resolver_version AS version,
       (SELECT count(*) FROM public.system_config WHERE config_key LIKE 'season\_ask\_%') AS texts_present
  FROM public.lands l CROSS JOIN LATERAL public.resolve_crop_phenology(l.id) r
 WHERE l.deleted_at IS NULL ORDER BY 2, 3;
