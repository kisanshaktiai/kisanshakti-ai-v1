-- 2026-12-08 — Crop-context truth layer, step 1a: one crop-context authority, and nine functions read it.
-- STATUS: APPLIED to the shared project on 2026-12-08 01:29 IST, after owner approval (migration version 20261207195958).
--   Verified after apply: all ten function bodies have the "New body md5" values below; existing privileges
--   unchanged; resolve_crop_context callable by service_role only; the 7 lands with an active crop cycle
--   resolve the same stage and day count as the last nightly cache (lands.stage_uuid, lands.das).
-- REPO: kisanshaktiai/kisanshakti-ai-v1 (farmer app). Check first: PRECHECK_20261207195958_crop_context_authority.sql (every row ok = true).
-- Dry run: DRYRUN_20261207195958_crop_context_authority.sql (ends with RAISE EXCEPTION 'DRYRUN ...', so nothing is kept).
--
-- Rule: a land's crop, cycle, cultivation method, variety, sowing date and transplant date are those of its
--   ACTIVE crop schedule, and only while public.land_has_active_crop_cycle(land) is true. The land's own
--   copies (lands.current_crop, planting_date, last_sowing_date, transplant_date, crop_cycle) are not read by
--   the functions below. Crop identity is crops.value of crop_schedules.crop_id (no name matching).
-- Before: the same question had seven answers. Sowing date order differed by function (P->L->S, S->P->L,
--   L->P, least(P,L)); check_germination_gate, build_land_farm_state and the three daily jobs used the
--   free-text label lands.current_crop (a display name, not a crop code).
-- Now: new public.resolve_crop_context(land) gives the one answer. It also says what the schedule's sowing
--   date marks for that crop and method (sowing_anchor_type), read from crop_stage_master.das_reference
--   (the one reference other than 'transplanting'), so no crop or method is named in code.
--   Readers changed (only the crop/date reads; everything else in each body is the live text unchanged):
--     resolve_biological_profile, resolve_crop_phenology(uuid), resolve_germination_anchor,
--     check_germination_gate (crop line), build_land_farm_state (crop gate lines),
--     run_daily_farm_state, run_daily_farm_decisions, run_daily_phenology (land-label filter dropped;
--     the crop-cycle gate stays), record_transplant (nursery sowing date read; its writes are unchanged).
-- Not in this step: stage-transition family (evaluate_stage_transitions, evaluate_stage_validation,
--   apply_stage_transitions, initialize_crop_cycle_stage — step 1b); sync_land_stage_cache (step 8);
--   GDD functions (decision pending); record_germination's thermal-policy crop lookup.
-- No crop name, language word or agronomic value is in this file. Nothing is deleted. No data is changed.
--
-- Dry run on live data, 2026-12-08 01:07 IST (DRYRUN_20261207195958_crop_context_authority.sql, rolled back):
--   46 lands checked, 118 values differ.
--   Lands with an active crop cycle (7): stage, day count, farm-state crop and stage, and the daily jobs'
--     land set are the SAME on all 7. Daily jobs before = after: phenology 7 lands / 7 stages written;
--     farm state 7 / 7 written; farm decisions 7 lands, 6 due.
--   What changes on those 7 (each moves to the schedule's value):
--     germination anchor  Khari e22b71e7 2026-11-15 -> 2026-11-09; Kodoli Mala 8897e53d 2025-06-15 -> 2026-11-30;
--                         Mala 3307fac1 none -> 2025-12-15 (type 'planting')
--     germination gate    crop key is now the crop code on Khari and Shinghan Mal; state stays 'unconfigured' on
--                         all 7 (no germination_gate_params row for these crops), so no germination question changes
--     crop cycle          '' -> 'plant' on the four sugarcane lands 6b0d9b65, 3307fac1, a652f408, e3cc058a
--                         (resolve_biological_profile); their stage does not change
--     record_transplant   the sowing date it checks against: Khari 2026-11-15 -> 2026-11-09,
--                         Kodoli Mala 2025-06-15 -> 2026-11-30, Mala 3307fac1 none -> 2025-12-15
--   Lands without an active crop cycle (39): nothing is built for them from the land label or land dates any more:
--     build_land_farm_state returns NULL on 36 (was a state with the label as crop and no stage); germination
--     gate reason 'no_crop' on 36; germination anchor empty on 8; profile dates empty on 11; stage empty on 5
--     (four deleted lands with a still-active schedule, and Kodoli Test Mala 25f98741 which has no schedule).
--   record_transplant on Shinghan Mal 30197c15 with its recorded date ran; one day before its sowing date it
--     raised "transplant_date 2026-11-06 precedes nursery sowing date 2026-11-07".
--   resolve_crop_context execute: service_role true, authenticated false, anon false.
--   Bodies the dry run applied have exactly the "New body md5" values in the migration header.
--
-- Who sees the change (check these after apply):
--   Farmer app: AI chat land context (ai-agriculture-chat -> resolve_crop_phenology_for_land ->
--     resolve_biological_profile); Schedule page transplant confirm (src/pages/Schedule.tsx -> record_transplant);
--     germination date card (src/hooks/useAnchorClarification.ts -> check_germination_gate).
--   Edge functions: proactive-evaluator germination question (check_germination_gate);
--     schedule-reconciler (resolve_crop_phenology RPC). Cron jobs: phenology-daily, farm-state-daily,
--     farm-decisions-daily.
--   Tenant Portal and SaaS admin: no call to any of these functions (step 0 search).
-- Known follow-up (not in this step): the germination date card saves the corrected nursery date into
--   lands.last_sowing_date, which these functions no longer read. No land is in that state: 0 of 46 lands
--   need clarification now, and 0 active schedules have a transplant date on or before the sowing date, so 0
--   after apply. The card must save the schedule's date instead (app change, later step).
--
-- Base: live body md5, verified 2026-12-08 (PRECHECK re-checks these before apply):
--   public.resolve_biological_profile(uuid,date)   6d7adb9c4685321c743c7fe55aac1166
--   public.resolve_crop_phenology(uuid)            a6fd6d4bf72dedf34f102b6ba4c30c33
--   public.resolve_germination_anchor(uuid)        a0161dd1b3cb9b83c289411e47fcc930  (live text has CR LF line ends; md5 is of the text with CR removed)
--   public.check_germination_gate(uuid)            e0448196b3efd3fc40a2ba40935ef1c7  (live text has CR LF line ends; md5 is of the text with CR removed)
--   public.build_land_farm_state(uuid,date)        5bbb66dbfaf7f5539fede792bf9c9a49
--   public.run_daily_farm_state(date)              3259c324c9ed5d2943f4a98b60867290
--   public.run_daily_farm_decisions(date)          2328ef01ba874855bd6d9179a4405b78
--   public.run_daily_phenology()                   d60bf8a3fd4803abbe5af1e4deb08d3a
--   public.record_transplant(uuid,date)            eee546a21ec752cb80901c5404bda224  (live text has CR LF line ends; md5 is of the text with CR removed)
-- New body md5 after apply:
--   resolve_crop_context                           de4a1d8a4597e963c5d31c590467bad5
--   resolve_biological_profile                     f8919e331f0b9d707067e4070b3d1b92
--   resolve_crop_phenology(uuid)                   6ef892e4ee2121014463efdeba694d86
--   resolve_germination_anchor                     041fd7f85fd7eda29d4e6cd3ca766342
--   check_germination_gate                         385dd2e488e3373363766345fe07f677
--   build_land_farm_state                          ef9fbfbed833977b4a992bdb97f14c37
--   run_daily_farm_state                           04726fbaf7bdd6273a4060161e4e61d6
--   run_daily_farm_decisions                       8fb495ea619f8564a0a671e18711335f
--   run_daily_phenology                            4d34fd0b87462d53c9c7e20c119f9f39
--   record_transplant                              f7a3fa9afa80185cf8a71ebf1678b4eb
-- Undo: ROLLBACK_20261207195958_crop_context_authority.sql (restores every base body above; resolve_crop_context is kept, unused).
-- Idempotent: CREATE OR REPLACE with the same signatures and return types. Existing privileges are kept by
--   CREATE OR REPLACE. The new function is callable by service_role only (and by the SECURITY DEFINER
--   functions above, which run as their owner).

CREATE OR REPLACE FUNCTION public.resolve_crop_context(p_land_id uuid)
 RETURNS TABLE(land_id uuid, has_active_cycle boolean, schedule_id uuid, crop_id uuid, crop_code text, crop_cycle text, cultivation_method text, variety_id uuid, sowing_date date, sowing_anchor_type text, transplant_date date, source text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_sched  record;
  v_crop   text;
  v_method text;
  v_anchor text;
BEGIN
  -- One answer per land: which crop is in the field, since when, and grown how.
  -- Source: the land's active crop schedule, only while public.land_has_active_crop_cycle(land)
  -- is true. The land's own copies (current_crop, planting_date, last_sowing_date,
  -- transplant_date, crop_cycle) are not read here.
  PERFORM 1 FROM public.lands l WHERE l.id = p_land_id;
  IF NOT FOUND THEN RETURN; END IF;

  IF NOT public.land_has_active_crop_cycle(p_land_id) THEN
    RETURN QUERY SELECT p_land_id, false, NULL::uuid, NULL::uuid, NULL::text, NULL::text, NULL::text,
                        NULL::uuid, NULL::date, NULL::text, NULL::date, 'none'::text;
    RETURN;
  END IF;

  -- The schedule the gate counts: active, with a sowing date; newest sowing first.
  SELECT cs.id, cs.crop_id, cs.crop_cycle, cs.cultivation_method, cs.variety_id,
         cs.sowing_date, cs.transplant_date
    INTO v_sched
    FROM public.crop_schedules cs
   WHERE cs.land_id = p_land_id
     AND cs.is_active = true
     AND cs.sowing_date IS NOT NULL
   ORDER BY cs.sowing_date DESC, cs.created_at DESC
   LIMIT 1;

  -- Crop identity: crops.value of the schedule's crop_id. No name matching.
  SELECT lower(c.value) INTO v_crop FROM public.crops c WHERE c.id = v_sched.crop_id;
  v_method := lower(nullif(trim(coalesce(v_sched.cultivation_method, '')), ''));

  -- What the schedule's sowing date marks for this crop and method, read from the crop's own
  -- stage data: the one das_reference in crop_stage_master other than the transplanting
  -- reference (nursery_sowing, sowing, planting, ...). NULL when the data names none or several.
  SELECT min(lower(m.das_reference)) INTO v_anchor
    FROM public.crop_stage_master m
   WHERE lower(m.crop_code) = v_crop
     AND lower(m.cultivation_method) = v_method
     AND m.is_active
     AND m.das_reference IS NOT NULL
     AND lower(m.das_reference) <> 'transplanting'
  HAVING count(DISTINCT lower(m.das_reference)) = 1;

  RETURN QUERY SELECT
    p_land_id,
    true,
    v_sched.id,
    v_sched.crop_id,
    v_crop,
    lower(coalesce(trim(v_sched.crop_cycle), '')),
    v_method,
    v_sched.variety_id,
    v_sched.sowing_date,
    v_anchor,
    v_sched.transplant_date,
    'crop_schedules'::text;
END;
$function$;

CREATE OR REPLACE FUNCTION public.resolve_biological_profile(p_land_id uuid, p_as_of date DEFAULT CURRENT_DATE)
 RETURNS TABLE(crop_code text, crop_cycle text, cultivation_method text, establishment_method text, production_system text, planting_method text, variety_id uuid, sowing_date date, sowing_source text, transplant_date date, current_gdd numeric, evidence text[])
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_land              record;
  v_ctx               record;
  v_evidence          text[] := ARRAY[]::text[];
BEGIN
  SELECT l.id, l.current_gdd
    INTO v_land
    FROM public.lands l
   WHERE l.id = p_land_id;

  IF NOT FOUND THEN RETURN; END IF;

  -- Crop, cycle, method, variety and dates: the land's crop-context authority
  -- (public.resolve_crop_context) = the active schedule while the land has an active crop cycle.
  SELECT cc.* INTO v_ctx FROM public.resolve_crop_context(p_land_id) cc;

  IF v_ctx.sowing_date IS NOT NULL THEN
    v_evidence := v_evidence || ARRAY['sowing_source:crop_schedules.sowing_date'];
  END IF;

  IF v_ctx.cultivation_method IS NOT NULL THEN
    v_evidence := v_evidence
      || ARRAY['cultivation_method:' || v_ctx.cultivation_method || ':crop_schedules'];
  END IF;

  RETURN QUERY
  SELECT
    coalesce(v_ctx.crop_code, ''),
    coalesce(v_ctx.crop_cycle, ''),
    v_ctx.cultivation_method,
    NULL::text,   -- establishment_method (future extension)
    NULL::text,   -- production_system    (future extension)
    NULL::text,   -- planting_method      (future extension)
    v_ctx.variety_id,
    v_ctx.sowing_date,
    CASE WHEN v_ctx.sowing_date IS NOT NULL THEN 'crop_schedules.sowing_date' END,
    v_ctx.transplant_date,
    v_land.current_gdd,
    v_evidence;
END;
$function$;

CREATE OR REPLACE FUNCTION public.resolve_crop_phenology(p_land_id uuid)
 RETURNS TABLE(stage_uuid uuid, stage_code text, growth_stage text, crop_code text, crop_cycle text, cultivation_method text, previous_stage_uuid uuid, next_stage_uuid uuid, expected_transition_date date, reference_system text, phenology_model text, current_das integer, current_dat integer, current_gdd numeric, expected_height_cm_min numeric, expected_height_cm_max numeric, expected_leaf_count_min integer, expected_leaf_count_max integer, expected_ndvi_min numeric, expected_ndvi_max numeric, phenology_index numeric, confidence numeric, evidence_sources text[], source text, resolver_version integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_land               record;
  v_ctx                record;
  v_crop_code          text;
  v_crop_cycle         text;
  v_cultivation_method text;
  v_variety_id         uuid;
  v_sow_date           date;
  v_transplant_date    date;
  v_current_gdd        numeric;
  v_method_count       integer;
begin
  select l.current_gdd
    into v_land
    from public.lands l
   where l.id = p_land_id;
  if not found then return; end if;

  -- Crop, cycle, method, variety and dates: the land's crop-context authority
  -- (public.resolve_crop_context) = the active schedule while the land has an active crop cycle.
  select cc.* into v_ctx from public.resolve_crop_context(p_land_id) cc;
  if not coalesce(v_ctx.has_active_cycle, false) then return; end if;

  v_crop_code       := coalesce(v_ctx.crop_code, '');
  v_crop_cycle      := coalesce(v_ctx.crop_cycle, '');
  v_variety_id      := v_ctx.variety_id;
  v_sow_date        := v_ctx.sowing_date;
  v_transplant_date := v_ctx.transplant_date;
  v_current_gdd     := v_land.current_gdd;

  v_cultivation_method := v_ctx.cultivation_method;
  if v_cultivation_method is null then
    select count(distinct lower(m.cultivation_method)),
           min(lower(m.cultivation_method))
      into v_method_count, v_cultivation_method
      from public.crop_stage_master m
     where lower(m.crop_code) = v_crop_code and m.is_active = true
       and m.cultivation_method is not null;
    if coalesce(v_method_count, 0) <> 1 then
      return;
    end if;
  end if;

  if v_crop_code = '' or v_sow_date is null then return; end if;

  return query
  select * from public.resolve_crop_phenology(
    p_crop_code          := v_crop_code,
    p_crop_cycle         := v_crop_cycle,
    p_cultivation_method := v_cultivation_method,
    p_variety_id         := v_variety_id,
    p_sow_date           := v_sow_date,
    p_transplant_date    := v_transplant_date,
    p_current_gdd        := v_current_gdd,
    p_as_of              := current_date,
    p_land_id            := p_land_id
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.resolve_germination_anchor(p_land_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_ctx record;
  v_anchor date;
BEGIN
  PERFORM 1 FROM public.lands l WHERE l.id = p_land_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('anchor_type', NULL, 'anchor_date', NULL, 'reason', 'land_not_found');
  END IF;

  -- The anchor is the active schedule's sowing date (the land's crop-context authority,
  -- public.resolve_crop_context). Its type is what that date marks for this crop and method in
  -- crop_stage_master (nursery_sowing for a nursery-raised crop, sowing, planting, ...).
  SELECT cc.* INTO v_ctx FROM public.resolve_crop_context(p_land_id) cc;
  v_anchor := v_ctx.sowing_date;
  IF v_anchor IS NULL THEN
    RETURN jsonb_build_object('anchor_type', NULL, 'anchor_date', NULL, 'reason', 'no_sowing_date');
  END IF;

  -- Germination happens where the seed or sett goes into soil (the nursery for a nursery-raised
  -- crop), never on the transplant date. A recorded transplant on or before that date makes the
  -- dates ambiguous: refuse to guess; the caller should ask the farmer.
  IF v_ctx.transplant_date IS NOT NULL AND v_anchor >= v_ctx.transplant_date THEN
    RETURN jsonb_build_object('anchor_type', NULL, 'anchor_date', NULL,
                              'reason', 'ambiguous_nursery_vs_transplant_dates',
                              'needs_farmer_clarification', true);
  END IF;

  RETURN jsonb_build_object('anchor_type', v_ctx.sowing_anchor_type, 'anchor_date', v_anchor, 'reason', 'resolved');
END; $function$;

CREATE OR REPLACE FUNCTION public.check_germination_gate(p_land_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_crop     text;
  v_sig      jsonb;
  v_adate    date;
  v_p        record;
  v_texture  text;
  v_water_ok boolean := false;
  v_swsi_ok  boolean := true;
  v_why      text[] := ARRAY[]::text[];
BEGIN
  -- Crop: the land's crop-context authority (active schedule's crop), not the free-text label.
  SELECT coalesce(cc.crop_code, '') INTO v_crop FROM public.resolve_crop_context(p_land_id) cc;
  IF v_crop = '' THEN
    RETURN jsonb_build_object('state','not_applicable','reason','no_crop');
  END IF;

  v_sig  := public.water_signal_since_anchor(p_land_id);
  v_adate := (v_sig->'anchor'->>'anchor_date')::date;
  IF v_adate IS NULL THEN
    RETURN jsonb_build_object('state','not_applicable',
                              'reason', coalesce(v_sig->'anchor'->>'reason','no_anchor'),
                              'anchor', v_sig->'anchor');
  END IF;

  -- CONFIRMED: (a) farmer event, or (b) an APPLIED observation-triggered
  -- transition in the ledger since the anchor (morphology / ndvi / event
  -- triggers — the docs and executable now match; issue 21).
  IF EXISTS (
    SELECT 1 FROM public.crop_lifecycle_events
    WHERE land_id = p_land_id AND event_type = 'GERMINATION_CONFIRMED'
      AND created_at::date >= v_adate
  ) THEN
    RETURN jsonb_build_object('state','confirmed','reason','farmer_confirmed','signal',v_sig);
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.stage_transition_log stl
    WHERE stl.land_id = p_land_id
      AND stl.evaluated_at::date >= v_adate
      AND coalesce((stl.evidence->>'applied')::boolean, true)
      AND lower(coalesce(stl.trigger_type,'')) IN ('morphology_stage','morphology','ndvi','event','farmer_observation')
  ) THEN
    RETURN jsonb_build_object('state','confirmed','reason','observation_transition','signal',v_sig);
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.crop_lifecycle_events
    WHERE land_id = p_land_id
      AND event_type IN ('GERMINATION_NOT_OBSERVED','GERMINATION_FAILED')
      AND created_at::date >= v_adate
  ) THEN
    RETURN jsonb_build_object('state','failure_suspected','reason','farmer_reported_no_emergence',
                              'needs_diagnosis', true, 'signal', v_sig);
  END IF;

  v_texture := coalesce(v_sig->>'soil_texture','any');
  SELECT * INTO v_p FROM public.germination_gate_params
   WHERE crop_code = v_crop AND is_enabled
     AND soil_texture IN (v_texture,'any')
   ORDER BY (soil_texture = v_texture) DESC LIMIT 1;

  IF v_p IS NULL THEN
    RETURN jsonb_build_object('state','unconfigured','crop',v_crop,'signal',v_sig);
  END IF;

  IF v_p.min_cum_effective_rain_mm IS NOT NULL
     AND (v_sig->>'cum_effective_rain_mm')::numeric >= v_p.min_cum_effective_rain_mm THEN
    v_water_ok := true; v_why := v_why || ('rain>=' || v_p.min_cum_effective_rain_mm::text);
  END IF;
  IF v_p.min_soil_moisture_pct IS NOT NULL
     AND (v_sig->>'rootzone_moisture_pct') IS NOT NULL
     AND (v_sig->>'rootzone_moisture_pct')::numeric >= v_p.min_soil_moisture_pct THEN
    v_water_ok := true; v_why := v_why || ('rootzone_moisture>=' || v_p.min_soil_moisture_pct::text);
  END IF;
  IF v_p.allow_irrigation_signal AND (v_sig->>'irrigation_events')::int > 0 THEN
    -- SUPPORTING_WATER_EVIDENCE semantics: contributes to favorability only
    v_water_ok := true; v_why := v_why || 'irrigation(supporting_water_evidence)';
  END IF;

  -- SWSI guard activates ONLY when a metric contract documents its meaning (issue 11)
  IF v_p.max_swsi_for_germination IS NOT NULL
     AND v_p.swsi_metric_contract IS NOT NULL
     AND (v_sig->>'latest_swsi') IS NOT NULL THEN
    v_swsi_ok := (v_sig->>'latest_swsi')::numeric <= v_p.max_swsi_for_germination;
    IF NOT v_swsi_ok THEN v_why := v_why || ('swsi_exceeds_' || v_p.max_swsi_for_germination::text); END IF;
  END IF;

  RETURN jsonb_build_object(
    'state', CASE WHEN v_water_ok AND v_swsi_ok THEN 'conditions_favorable' ELSE 'waiting' END,
    'reasons', to_jsonb(v_why),
    'params_source', v_p.source_id,
    'question_prompt_min_day', v_p.question_prompt_min_day,
    'question_prompt_max_day', v_p.question_prompt_max_day,
    'signal', v_sig
  );
END; $function$;

CREATE OR REPLACE FUNCTION public.build_land_farm_state(p_land_id uuid, p_date date DEFAULT CURRENT_DATE)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_land record; v_phen record; v_w record; v_ndvi record;
  v_s_das_min integer; v_s_das_max integer; v_s_ref text; v_s_gdd_min numeric; v_s_gdd_max numeric;
  v_s_grace integer; v_s_moist boolean;
  v_crop text; v_day integer; v_drift integer; v_gaps text[] := '{}';
  v_water jsonb; v_thermal jsonb; v_canopy jsonb; v_obs jsonb; v_state jsonb; v_ver jsonb;
  v_alerts integer := 0; v_ndvi_val numeric; v_obs_cut timestamptz;
BEGIN
  SELECT id, tenant_id, farmer_id, current_gdd, gdd_anchor_date, area_acres, soil_type
    INTO v_land FROM public.lands WHERE id = p_land_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  -- Crop: the land's crop-context authority (active schedule's crop, only with an active crop cycle).
  SELECT cc.crop_code INTO v_crop FROM public.resolve_crop_context(p_land_id) cc;
  IF coalesce(v_crop, '') = '' THEN RETURN NULL; END IF;

  SELECT * INTO v_phen FROM public.resolve_crop_phenology_for_land(p_land_id, p_date) LIMIT 1;
  v_crop := lower(coalesce(v_phen.crop_code, v_crop));

  IF v_phen.stage_uuid IS NULL THEN
    v_gaps := array_append(v_gaps, 'stage_unresolved');
  ELSE
    SELECT csm.das_min, csm.das_max, lower(coalesce(csm.das_reference,'sowing')), csm.gdd_min, csm.gdd_max,
           coalesce(csm.boundary_grace_days, 0), coalesce(csm.is_moisture_critical, false)
      INTO v_s_das_min, v_s_das_max, v_s_ref, v_s_gdd_min, v_s_gdd_max, v_s_grace, v_s_moist
      FROM public.crop_stage_master csm WHERE csm.id = v_phen.stage_uuid;
    v_day := CASE WHEN v_s_ref = 'transplanting' THEN v_phen.current_dat ELSE v_phen.current_das END;
    IF v_day IS NOT NULL AND v_s_das_min IS NOT NULL AND v_s_das_max IS NOT NULL THEN
      v_drift := CASE WHEN v_day BETWEEN v_s_das_min - v_s_grace AND v_s_das_max + v_s_grace THEN 0
                      WHEN v_day < v_s_das_min THEN v_day - v_s_das_min ELSE v_day - v_s_das_max END;
    END IF;
  END IF;

  SELECT * INTO v_w FROM public.land_weather_state WHERE land_id = p_land_id AND metric_date <= p_date ORDER BY metric_date DESC LIMIT 1;
  IF v_w.land_id IS NULL THEN
    v_gaps := array_append(v_gaps, 'water_state_missing');
  ELSE
    IF v_w.metric_date < p_date - 1 THEN v_gaps := array_append(v_gaps, 'water_state_stale:' || v_w.metric_date::text); END IF;
    v_water := jsonb_build_object(
      'metric_date', v_w.metric_date, 'etc_mm', v_w.etc_mm, 'et0_mm', v_w.et0_mm,
      'effective_rainfall_mm', v_w.effective_rainfall_mm, 'total_rainfall_mm', v_w.total_rainfall_mm,
      'water_deficit_mm', v_w.water_deficit_mm, 'swsi', v_w.swsi,
      'irrigation_needed', v_w.irrigation_needed, 'irrigation_urgency', v_w.irrigation_urgency,
      'water_balance_status', v_w.water_balance_status, 'spray_window', v_w.spray_window,
      'disease_risk_level', v_w.disease_risk_level, 'crop_stress_level', v_w.crop_stress_level,
      'kc_ndvi_adj', v_w.kc_ndvi_adj, 'source', 'land_weather_state (FAO-56)');
  END IF;

  IF v_land.current_gdd IS NULL THEN v_gaps := array_append(v_gaps, 'gdd_missing'); END IF;
  v_thermal := jsonb_build_object('current_gdd', v_land.current_gdd, 'gdd_anchor_date', v_land.gdd_anchor_date,
    'stage_gdd_min', v_s_gdd_min, 'stage_gdd_max', v_s_gdd_max,
    'progress', CASE WHEN v_land.current_gdd IS NOT NULL AND v_s_gdd_max IS NOT NULL AND v_s_gdd_max > 0
                     THEN round(least(1, v_land.current_gdd / v_s_gdd_max), 3) END);

  SELECT date, ndvi_value, mean_ndvi, confidence_score, measurement_status INTO v_ndvi
    FROM public.ndvi_data WHERE land_id = p_land_id AND date <= p_date ORDER BY date DESC LIMIT 1;
  IF v_ndvi.date IS NULL THEN
    v_gaps := array_append(v_gaps, 'ndvi_missing');
  ELSE
    v_ndvi_val := coalesce(v_ndvi.mean_ndvi, v_ndvi.ndvi_value);
    v_canopy := jsonb_build_object('date', v_ndvi.date, 'ndvi', v_ndvi_val, 'confidence', v_ndvi.confidence_score,
      'status', v_ndvi.measurement_status, 'age_days', p_date - v_ndvi.date,
      'expected_min', v_phen.expected_ndvi_min, 'expected_max', v_phen.expected_ndvi_max,
      'vs_expected', CASE WHEN v_ndvi_val IS NULL THEN NULL
        WHEN v_phen.expected_ndvi_min IS NOT NULL AND v_ndvi_val < v_phen.expected_ndvi_min THEN 'below'
        WHEN v_phen.expected_ndvi_max IS NOT NULL AND v_ndvi_val > v_phen.expected_ndvi_max THEN 'above'
        WHEN v_phen.expected_ndvi_min IS NOT NULL THEN 'within' END);
  END IF;

  IF v_land.soil_type IS NULL AND NOT EXISTS (SELECT 1 FROM public.soil_health WHERE land_id = p_land_id) THEN
    v_gaps := array_append(v_gaps, 'soil_missing');
  END IF;

  v_obs_cut := (p_date - 14)::timestamptz;
  SELECT coalesce(jsonb_agg(to_jsonb(o)), '[]'::jsonb) INTO v_obs FROM (
    SELECT DISTINCT ON (measurement_type) measurement_type, observation_category, observation_code,
           value, unit, value_text, observed_at, source, confidence
      FROM public.land_observation
     WHERE land_id = p_land_id AND observed_at >= v_obs_cut
     ORDER BY measurement_type, observed_at DESC) o;

  SELECT count(*) INTO v_alerts FROM public.proactive_alerts
   WHERE land_id = p_land_id AND status = 'PENDING' AND (expires_at IS NULL OR expires_at > now());

  v_ver := jsonb_build_object('engine','farm_monitoring_bridge@1.1.0','phenology_source',v_phen.source,
    'water_metric_date',(v_water->>'metric_date'),'ndvi_date',(v_canopy->>'date'),'observation_cutoff',v_obs_cut,'computed_at',now());

  v_state := jsonb_build_object(
    'land', jsonb_build_object('crop', v_crop, 'area_acres', v_land.area_acres, 'soil_type', v_land.soil_type),
    'phenology', jsonb_build_object('stage_uuid', v_phen.stage_uuid, 'stage_code', v_phen.stage_code,
       'growth_stage', v_phen.growth_stage, 'source', v_phen.source, 'confidence', v_phen.confidence,
       'das', v_phen.current_das, 'dat', v_phen.current_dat, 'drift_days', v_drift,
       'window', jsonb_build_object('das_min', v_s_das_min, 'das_max', v_s_das_max, 'anchor', v_s_ref),
       'moisture_critical', v_s_moist, 'next_stage_uuid', v_phen.next_stage_uuid,
       'expected_transition_date', v_phen.expected_transition_date, 'evidence', to_jsonb(v_phen.evidence_sources)),
    'water', v_water, 'thermal', v_thermal, 'canopy', v_canopy,
    'observations', v_obs, 'alerts_pending', v_alerts, 'gaps', to_jsonb(v_gaps), 'version', v_ver);

  INSERT INTO public.land_farm_state
    (land_id, state_date, tenant_id, farmer_id, crop_code, stage_uuid, stage_code, growth_stage,
     stage_source, stage_confidence, das, dat, stage_drift_days, stage_window,
     water, thermal, canopy, observations, alerts_pending, gaps, state, state_version, computed_at)
  VALUES (p_land_id, p_date, v_land.tenant_id, v_land.farmer_id, v_crop, v_phen.stage_uuid, v_phen.stage_code,
     v_phen.growth_stage, v_phen.source, v_phen.confidence, v_phen.current_das, v_phen.current_dat, v_drift,
     jsonb_build_object('das_min', v_s_das_min, 'das_max', v_s_das_max, 'anchor', v_s_ref, 'moisture_critical', v_s_moist),
     v_water, v_thermal, v_canopy, v_obs, v_alerts, v_gaps, v_state, v_ver, now())
  ON CONFLICT (land_id, state_date) DO UPDATE SET
     tenant_id = EXCLUDED.tenant_id, farmer_id = EXCLUDED.farmer_id, crop_code = EXCLUDED.crop_code,
     stage_uuid = EXCLUDED.stage_uuid, stage_code = EXCLUDED.stage_code, growth_stage = EXCLUDED.growth_stage,
     stage_source = EXCLUDED.stage_source, stage_confidence = EXCLUDED.stage_confidence,
     das = EXCLUDED.das, dat = EXCLUDED.dat, stage_drift_days = EXCLUDED.stage_drift_days,
     stage_window = EXCLUDED.stage_window, water = EXCLUDED.water, thermal = EXCLUDED.thermal,
     canopy = EXCLUDED.canopy, observations = EXCLUDED.observations, alerts_pending = EXCLUDED.alerts_pending,
     gaps = EXCLUDED.gaps, state = EXCLUDED.state, state_version = EXCLUDED.state_version, computed_at = now();
  RETURN v_state;
END $function$;

CREATE OR REPLACE FUNCTION public.run_daily_farm_state(p_date date DEFAULT CURRENT_DATE)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_l record; v_n int := 0; v_ok int := 0;
BEGIN
  FOR v_l IN SELECT id FROM public.lands
                WHERE public.land_has_active_crop_cycle(id) LOOP   -- 20261119: crop-cycle gate; 20261208: no land-label filter
    v_n := v_n + 1;
    IF public.build_land_farm_state(v_l.id, p_date) IS NOT NULL THEN v_ok := v_ok + 1; END IF;
  END LOOP;
  RETURN jsonb_build_object('lands', v_n, 'states_written', v_ok, 'date', p_date, 'ran_at', now());
END $function$;

CREATE OR REPLACE FUNCTION public.run_daily_farm_decisions(p_date date DEFAULT CURRENT_DATE)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_l record; v_n int := 0; v_due int := 0; v_exp int := 0; v_r jsonb;
BEGIN
  WITH e AS (
    UPDATE public.farm_decision SET status='EXPIRED', updated_at=now()
     WHERE status IN ('WATCH','BLOCKED','INFO','DUE') AND valid_until IS NOT NULL AND valid_until < p_date
     RETURNING 1)
  SELECT count(*) INTO v_exp FROM e;
  FOR v_l IN SELECT id FROM public.lands
                WHERE public.land_has_active_crop_cycle(id) LOOP   -- 20261119: crop-cycle gate; 20261208: no land-label filter
    v_r := public.derive_farm_decisions(v_l.id, p_date); v_n := v_n + 1; v_due := v_due + coalesce((v_r->>'due')::int, 0);
  END LOOP;
  RETURN jsonb_build_object('lands', v_n, 'due_total', v_due, 'expired', v_exp, 'date', p_date, 'ran_at', now());
END $function$;

CREATE OR REPLACE FUNCTION public.run_daily_phenology()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_land    record;
  v_r       record;
  v_n       integer := 0;
  v_written integer := 0;
BEGIN
  FOR v_land IN
    SELECT id FROM public.lands
    WHERE public.land_has_active_crop_cycle(id)   -- 20261119: no crop in the field, no stage clock; 20261208: no land-label filter
  LOOP
    PERFORM public.enforce_germination_gate(v_land.id);
    PERFORM public.apply_stage_transitions(v_land.id);

    SELECT r.stage_uuid, r.growth_stage, r.current_das, r.phenology_index
      INTO v_r
      FROM public.resolve_crop_phenology(v_land.id) r
     LIMIT 1;

    IF v_r.stage_uuid IS NOT NULL THEN
      UPDATE public.lands
         SET stage_uuid        = v_r.stage_uuid,
             crop_stage        = v_r.growth_stage,
             stage_source      = 'phenology_ssot',
             stage_resolved_at = now(),
             das               = v_r.current_das,
             phenology_index   = v_r.phenology_index
       WHERE id = v_land.id;
      v_written := v_written + 1;
    END IF;

    v_n := v_n + 1;
  END LOOP;
  RETURN jsonb_build_object('lands_processed', v_n, 'stage_cache_written', v_written, 'ran_at', now());
END;
$function$;

CREATE OR REPLACE FUNCTION public.record_transplant(p_land_id uuid, p_transplant_date date DEFAULT CURRENT_DATE)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_tenant uuid; v_farmer uuid; v_nursery_days integer; v_sow date;
BEGIN
  SELECT tenant_id, farmer_id
    INTO v_tenant, v_farmer FROM public.lands WHERE id = p_land_id;
  -- Nursery sowing date: the land's crop-context authority (active schedule's sowing date).
  SELECT cc.sowing_date INTO v_sow FROM public.resolve_crop_context(p_land_id) cc;

  -- Date integrity (issue 16)
  IF p_transplant_date > CURRENT_DATE THEN
    RAISE EXCEPTION 'transplant_date % is in the future', p_transplant_date;
  END IF;
  IF v_sow IS NOT NULL AND p_transplant_date < v_sow THEN
    RAISE EXCEPTION 'transplant_date % precedes nursery sowing date %', p_transplant_date, v_sow;
  END IF;

  UPDATE public.lands SET transplant_date = p_transplant_date WHERE id = p_land_id;
  UPDATE public.crop_schedules SET transplant_date = p_transplant_date
   WHERE land_id = p_land_id AND is_active;

  v_nursery_days := CASE WHEN v_sow IS NOT NULL THEN p_transplant_date - v_sow END;

  INSERT INTO public.crop_lifecycle_events(tenant_id, farmer_id, land_id, event_type, payload, actor)
  VALUES (v_tenant, v_farmer, p_land_id, 'TRANSPLANTED',
          jsonb_build_object('transplant_date', p_transplant_date,
                             'seedling_age_days', v_nursery_days,
                             'seedling_age_semantics', 'derived_observation_not_recommendation',
                             'channel', 'farmer_confirm'),
          v_farmer);

  PERFORM public.reanchor_land_gdd(p_land_id, 'transplant', p_transplant_date);
  RETURN public.apply_stage_transitions(p_land_id);
END; $function$;

REVOKE ALL ON FUNCTION public.resolve_crop_context(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_crop_context(uuid) TO service_role;

-- Verification after apply (read-only):
--   select l.name, c.crop_code, c.sowing_date, c.sowing_anchor_type, c.transplant_date
--     from public.lands l cross join lateral public.resolve_crop_context(l.id) c
--    where c.has_active_cycle order by 1;
--   select p.oid::regprocedure, md5(p.prosrc) from pg_proc p
--    where p.oid in ('public.resolve_crop_context(uuid)'::regprocedure, 'public.resolve_biological_profile(uuid,date)'::regprocedure);
