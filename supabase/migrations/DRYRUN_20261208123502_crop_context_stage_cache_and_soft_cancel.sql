-- ═══════════════════════════════════════════════════════════════════════════
-- DRY RUN for 20261208123502_crop_context_stage_cache_and_soft_cancel.sql — changes nothing: the block ends with RAISE EXCEPTION 'DRYRUN ...',
-- so everything inside it is rolled back. Each test scenario is also undone right away by an inner block,
-- so the old and new runs start from the same data. No TEMP tables; one DO block; no session state.
-- REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)
--
-- Five land updates that fire the stage-cache trigger are run with the live functions, then with the new
-- ones, and the land's stage cache after each is compared. Then part A (the soft-cancel) runs and its effect
-- on the schedules, lands, land_crops and events is reported.
--
-- Dry run on live data, 2026-12-08 17:16 IST (DRYRUN_20261208123502_crop_context_stage_cache_and_soft_cancel.sql,
--   rolled back; staged then as 20261208120000). Each action was run once with the live functions and once with the new ones, then undone.
--   1 Transplant recorded one day later (Shinghan Mal 30197c15, active cycle):
--       live: stage lost (empty), day count 5 counted from the transplant date, source transplant_date.
--       new:  stage kept BRINJAL_TRANSPLANTING, day count 31, source phenology_ssot (same as the nightly job).
--   2 Land date copy set to the schedule's sowing date (Kodoli Mala 8897e53d, active cycle):
--       live and new: same stage WHEAT_GERMINATION, day count 8. Source planting_date -> phenology_ssot.
--   3 Land crop label cleared, lifecycle unchanged (Mala- a652f408, active cycle):
--       live: stage lost (empty) but the old stage text "harvest" left behind.
--       new:  stage kept SUGARCANE_HARVEST, day count 362 (the crop comes from the schedule, not the label).
--   4 Date edited on a land with no active crop cycle (Khori 0e279788, AVAILABLE):
--       live: stage guessed RICE_GRAIN_FILLING, day count 129, from the land's old date copies.
--       new:  no stage (unresolved), stage text cleared.
--   5 Harvest confirmed (Mala 6b0d9b65): live and new the same, land AVAILABLE, no stage, stage text cleared.
--   Part A: 4 schedules updated, each now is_active false / status cancelled; the 4 lands are AVAILABLE with
--     no schedule pointer; land_crops 915ba9c1 (NewLand) now inactive; 4 SCHEDULE_DEACTIVATED events written.
--   Lands with an active crop cycle before/after part A: 7/7 (the four lands were already deleted).
--   Bodies the dry run applied have exactly the "New body md5" values in this header.
--
-- Who sees the change:
--   Farmer app writers that fire the trigger: Schedule page transplant confirm (record_transplant), the crop
--     management dialog and lands-api (crop and date copies), the anchor clarification card (last_sowing_date),
--     harvest confirm (result unchanged). A newly added land has no stage until its schedule exists.
--   Readers of the land's stage cache (lands.stage_uuid / crop_stage / das): farmer app LandManagement page and
--     useFieldSky, AI chat land fallback, weather derive, proactive evaluator; Tenant Portal farmer land card,
--     farmer detail modal, lands analytics and soil overview table (crop_stage). SaaS admin: no reader found.
-- ═══════════════════════════════════════════════════════════════════════════

DO $dryrun$
DECLARE
  v_now jsonb; v_old jsonb := '{}'::jsonb; v_new jsonb := '{}'::jsonb;
  v_sched_before jsonb; v_sched_after jsonb; v_lands_after jsonb; v_lc_after jsonb;
  v_events int; v_n int; v_gated_before int; v_gated_after int;
BEGIN
  v_now := jsonb_build_object('1_transplant_recorded_one_day_later (Shinghan Mal)', (SELECT jsonb_build_object('stage', csm.stage_code, 'das', l.das, 'source', l.stage_source,
                          'crop_stage', l.crop_stage, 'lifecycle', l.lifecycle_status, 'gdd', l.current_gdd)
   FROM public.lands l LEFT JOIN public.crop_stage_master csm ON csm.id = l.stage_uuid WHERE l.id = '30197c15-786e-4aff-acab-2d94b2ff8e59'), '2_land_date_copy_set_to_schedule_date (Kodoli Mala)', (SELECT jsonb_build_object('stage', csm.stage_code, 'das', l.das, 'source', l.stage_source,
                          'crop_stage', l.crop_stage, 'lifecycle', l.lifecycle_status, 'gdd', l.current_gdd)
   FROM public.lands l LEFT JOIN public.crop_stage_master csm ON csm.id = l.stage_uuid WHERE l.id = '8897e53d-83ff-4b88-afb4-1ab92c14177f'), '3_land_crop_label_cleared_no_lifecycle_change (Mala- a652f408)', (SELECT jsonb_build_object('stage', csm.stage_code, 'das', l.das, 'source', l.stage_source,
                          'crop_stage', l.crop_stage, 'lifecycle', l.lifecycle_status, 'gdd', l.current_gdd)
   FROM public.lands l LEFT JOIN public.crop_stage_master csm ON csm.id = l.stage_uuid WHERE l.id = 'a652f408-eb12-442f-8421-9d445438a43c'), '4_land_without_schedule_date_edited (Khori 0e279788)', (SELECT jsonb_build_object('stage', csm.stage_code, 'das', l.das, 'source', l.stage_source,
                          'crop_stage', l.crop_stage, 'lifecycle', l.lifecycle_status, 'gdd', l.current_gdd)
   FROM public.lands l LEFT JOIN public.crop_stage_master csm ON csm.id = l.stage_uuid WHERE l.id = '0e279788-0b35-4b1c-b948-c2182029eea1'), '5_harvest_confirmed (Mala 6b0d9b65)', (SELECT jsonb_build_object('stage', csm.stage_code, 'das', l.das, 'source', l.stage_source,
                          'crop_stage', l.crop_stage, 'lifecycle', l.lifecycle_status, 'gdd', l.current_gdd)
   FROM public.lands l LEFT JOIN public.crop_stage_master csm ON csm.id = l.stage_uuid WHERE l.id = '6b0d9b65-bc91-44a4-bb9f-7bd37ae0914a'));
  v_gated_before := (SELECT count(*) FROM public.lands WHERE public.land_has_active_crop_cycle(id));

  -- 1. live functions
  BEGIN
    PERFORM public.record_transplant('30197c15-786e-4aff-acab-2d94b2ff8e59'::uuid, (SELECT transplant_date + 1 FROM public.lands WHERE id = '30197c15-786e-4aff-acab-2d94b2ff8e59'));
    v_old := v_old || jsonb_build_object('1_transplant_recorded_one_day_later (Shinghan Mal)', (SELECT jsonb_build_object('stage', csm.stage_code, 'das', l.das, 'source', l.stage_source,
                          'crop_stage', l.crop_stage, 'lifecycle', l.lifecycle_status, 'gdd', l.current_gdd)
   FROM public.lands l LEFT JOIN public.crop_stage_master csm ON csm.id = l.stage_uuid WHERE l.id = '30197c15-786e-4aff-acab-2d94b2ff8e59'));
    RAISE EXCEPTION 'undo';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'undo' THEN v_old := v_old || jsonb_build_object('1_transplant_recorded_one_day_later (Shinghan Mal)', 'error: ' || SQLERRM); END IF;
  END;
  BEGIN
    UPDATE public.lands SET last_sowing_date = (SELECT cc.sowing_date FROM public.resolve_crop_context('8897e53d-83ff-4b88-afb4-1ab92c14177f') cc) WHERE id = '8897e53d-83ff-4b88-afb4-1ab92c14177f';
    v_old := v_old || jsonb_build_object('2_land_date_copy_set_to_schedule_date (Kodoli Mala)', (SELECT jsonb_build_object('stage', csm.stage_code, 'das', l.das, 'source', l.stage_source,
                          'crop_stage', l.crop_stage, 'lifecycle', l.lifecycle_status, 'gdd', l.current_gdd)
   FROM public.lands l LEFT JOIN public.crop_stage_master csm ON csm.id = l.stage_uuid WHERE l.id = '8897e53d-83ff-4b88-afb4-1ab92c14177f'));
    RAISE EXCEPTION 'undo';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'undo' THEN v_old := v_old || jsonb_build_object('2_land_date_copy_set_to_schedule_date (Kodoli Mala)', 'error: ' || SQLERRM); END IF;
  END;
  BEGIN
    UPDATE public.lands SET current_crop = NULL WHERE id = 'a652f408-eb12-442f-8421-9d445438a43c';
    v_old := v_old || jsonb_build_object('3_land_crop_label_cleared_no_lifecycle_change (Mala- a652f408)', (SELECT jsonb_build_object('stage', csm.stage_code, 'das', l.das, 'source', l.stage_source,
                          'crop_stage', l.crop_stage, 'lifecycle', l.lifecycle_status, 'gdd', l.current_gdd)
   FROM public.lands l LEFT JOIN public.crop_stage_master csm ON csm.id = l.stage_uuid WHERE l.id = 'a652f408-eb12-442f-8421-9d445438a43c'));
    RAISE EXCEPTION 'undo';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'undo' THEN v_old := v_old || jsonb_build_object('3_land_crop_label_cleared_no_lifecycle_change (Mala- a652f408)', 'error: ' || SQLERRM); END IF;
  END;
  BEGIN
    UPDATE public.lands SET last_sowing_date = planting_date WHERE id = '0e279788-0b35-4b1c-b948-c2182029eea1';
    v_old := v_old || jsonb_build_object('4_land_without_schedule_date_edited (Khori 0e279788)', (SELECT jsonb_build_object('stage', csm.stage_code, 'das', l.das, 'source', l.stage_source,
                          'crop_stage', l.crop_stage, 'lifecycle', l.lifecycle_status, 'gdd', l.current_gdd)
   FROM public.lands l LEFT JOIN public.crop_stage_master csm ON csm.id = l.stage_uuid WHERE l.id = '0e279788-0b35-4b1c-b948-c2182029eea1'));
    RAISE EXCEPTION 'undo';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'undo' THEN v_old := v_old || jsonb_build_object('4_land_without_schedule_date_edited (Khori 0e279788)', 'error: ' || SQLERRM); END IF;
  END;
  BEGIN
    UPDATE public.crop_schedules SET harvest_status = 'FULLY_HARVESTED', actual_harvest_date = current_date WHERE land_id = '6b0d9b65-bc91-44a4-bb9f-7bd37ae0914a' AND is_active;
    v_old := v_old || jsonb_build_object('5_harvest_confirmed (Mala 6b0d9b65)', (SELECT jsonb_build_object('stage', csm.stage_code, 'das', l.das, 'source', l.stage_source,
                          'crop_stage', l.crop_stage, 'lifecycle', l.lifecycle_status, 'gdd', l.current_gdd)
   FROM public.lands l LEFT JOIN public.crop_stage_master csm ON csm.id = l.stage_uuid WHERE l.id = '6b0d9b65-bc91-44a4-bb9f-7bd37ae0914a'));
    RAISE EXCEPTION 'undo';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'undo' THEN v_old := v_old || jsonb_build_object('5_harvest_confirmed (Mala 6b0d9b65)', 'error: ' || SQLERRM); END IF;
  END;

  -- 2. part B, as written in the migration
  EXECUTE $m01$CREATE OR REPLACE FUNCTION public.sync_land_stage_cache()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_das               integer;
  v_stage_uuid        uuid;
  v_growth_stage      text;
  v_phenology_index   numeric;
  v_anchor_changed    boolean := false;
  v_crop_changed      boolean := false;
  v_lifecycle_changed boolean := false;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    v_anchor_changed := (NEW.transplant_date, NEW.planting_date, NEW.last_sowing_date)
                        IS DISTINCT FROM (OLD.transplant_date, OLD.planting_date, OLD.last_sowing_date);
    v_crop_changed   := (NEW.current_crop_id, lower(coalesce(NEW.current_crop::text, '')))
                        IS DISTINCT FROM (OLD.current_crop_id, lower(coalesce(OLD.current_crop::text, '')));
    v_lifecycle_changed := NEW.lifecycle_status IS DISTINCT FROM OLD.lifecycle_status;

    IF v_anchor_changed THEN
      IF NEW.gdd_anchor_date IS NOT DISTINCT FROM OLD.gdd_anchor_date THEN
        NEW.gdd_anchor_date := NULL;
        NEW.gdd_anchor_type := NULL;
      END IF;
      NEW.current_gdd          := NULL;
      NEW.gdd_last_computed_at := NULL;
    END IF;

    IF NEW.stage_source = 'phenology_ssot'
       AND (   NEW.stage_uuid        IS DISTINCT FROM OLD.stage_uuid
            OR NEW.stage_resolved_at IS DISTINCT FROM OLD.stage_resolved_at
            OR OLD.stage_source      IS DISTINCT FROM 'phenology_ssot') THEN
      RETURN NEW;
    END IF;

    IF OLD.stage_source = 'phenology_ssot' AND NOT v_anchor_changed AND NOT v_crop_changed THEN
      NEW.stage_uuid        := OLD.stage_uuid;
      NEW.crop_stage        := OLD.crop_stage;
      NEW.stage_source      := OLD.stage_source;
      NEW.stage_resolved_at := OLD.stage_resolved_at;
      NEW.das               := OLD.das;
      NEW.phenology_index   := OLD.phenology_index;
      RETURN NEW;
    END IF;
  END IF;

  -- Stage: the single stage clock, public.resolve_crop_phenology(land), the same one the nightly
  -- phenology job writes. It takes the crop and dates from the land's crop-context authority (the
  -- active schedule), never from this row's crop label or date copies. When this same statement
  -- changes the land's lifecycle (a harvest closing the crop), the schedule visible here is the one
  -- being closed, so no stage is set. A new land row has no schedule yet, so it has no stage either.
  IF TG_OP = 'UPDATE' AND NOT v_lifecycle_changed THEN
    SELECT r.stage_uuid, r.growth_stage, r.current_das, r.phenology_index
      INTO v_stage_uuid, v_growth_stage, v_das, v_phenology_index
      FROM public.resolve_crop_phenology(NEW.id) r
     LIMIT 1;
  END IF;

  IF v_stage_uuid IS NULL THEN
    NEW.stage_uuid        := NULL;
    NEW.crop_stage        := NULL;
    NEW.das               := NULL;
    NEW.phenology_index   := NULL;
    NEW.stage_resolved_at := now();
    NEW.stage_source      := 'unresolved';
    RETURN NEW;
  END IF;

  NEW.stage_uuid        := v_stage_uuid;
  NEW.das               := v_das;
  NEW.phenology_index   := v_phenology_index;
  NEW.stage_resolved_at := now();
  NEW.stage_source      := 'phenology_ssot';
  IF v_growth_stage IS NOT NULL THEN
    NEW.crop_stage := v_growth_stage;
  END IF;

  RETURN NEW;
END;
$function$$m01$;
  EXECUTE $m02$CREATE OR REPLACE FUNCTION public.record_transplant(p_land_id uuid, p_transplant_date date DEFAULT CURRENT_DATE)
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

  -- The schedule first: the land update below fires the stage-cache trigger, whose stage clock
  -- reads the transplant date from the schedule.
  UPDATE public.crop_schedules SET transplant_date = p_transplant_date
   WHERE land_id = p_land_id AND is_active;
  UPDATE public.lands SET transplant_date = p_transplant_date WHERE id = p_land_id;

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
END; $function$$m02$;

  -- 3. new functions
  BEGIN
    PERFORM public.record_transplant('30197c15-786e-4aff-acab-2d94b2ff8e59'::uuid, (SELECT transplant_date + 1 FROM public.lands WHERE id = '30197c15-786e-4aff-acab-2d94b2ff8e59'));
    v_new := v_new || jsonb_build_object('1_transplant_recorded_one_day_later (Shinghan Mal)', (SELECT jsonb_build_object('stage', csm.stage_code, 'das', l.das, 'source', l.stage_source,
                          'crop_stage', l.crop_stage, 'lifecycle', l.lifecycle_status, 'gdd', l.current_gdd)
   FROM public.lands l LEFT JOIN public.crop_stage_master csm ON csm.id = l.stage_uuid WHERE l.id = '30197c15-786e-4aff-acab-2d94b2ff8e59'));
    RAISE EXCEPTION 'undo';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'undo' THEN v_new := v_new || jsonb_build_object('1_transplant_recorded_one_day_later (Shinghan Mal)', 'error: ' || SQLERRM); END IF;
  END;
  BEGIN
    UPDATE public.lands SET last_sowing_date = (SELECT cc.sowing_date FROM public.resolve_crop_context('8897e53d-83ff-4b88-afb4-1ab92c14177f') cc) WHERE id = '8897e53d-83ff-4b88-afb4-1ab92c14177f';
    v_new := v_new || jsonb_build_object('2_land_date_copy_set_to_schedule_date (Kodoli Mala)', (SELECT jsonb_build_object('stage', csm.stage_code, 'das', l.das, 'source', l.stage_source,
                          'crop_stage', l.crop_stage, 'lifecycle', l.lifecycle_status, 'gdd', l.current_gdd)
   FROM public.lands l LEFT JOIN public.crop_stage_master csm ON csm.id = l.stage_uuid WHERE l.id = '8897e53d-83ff-4b88-afb4-1ab92c14177f'));
    RAISE EXCEPTION 'undo';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'undo' THEN v_new := v_new || jsonb_build_object('2_land_date_copy_set_to_schedule_date (Kodoli Mala)', 'error: ' || SQLERRM); END IF;
  END;
  BEGIN
    UPDATE public.lands SET current_crop = NULL WHERE id = 'a652f408-eb12-442f-8421-9d445438a43c';
    v_new := v_new || jsonb_build_object('3_land_crop_label_cleared_no_lifecycle_change (Mala- a652f408)', (SELECT jsonb_build_object('stage', csm.stage_code, 'das', l.das, 'source', l.stage_source,
                          'crop_stage', l.crop_stage, 'lifecycle', l.lifecycle_status, 'gdd', l.current_gdd)
   FROM public.lands l LEFT JOIN public.crop_stage_master csm ON csm.id = l.stage_uuid WHERE l.id = 'a652f408-eb12-442f-8421-9d445438a43c'));
    RAISE EXCEPTION 'undo';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'undo' THEN v_new := v_new || jsonb_build_object('3_land_crop_label_cleared_no_lifecycle_change (Mala- a652f408)', 'error: ' || SQLERRM); END IF;
  END;
  BEGIN
    UPDATE public.lands SET last_sowing_date = planting_date WHERE id = '0e279788-0b35-4b1c-b948-c2182029eea1';
    v_new := v_new || jsonb_build_object('4_land_without_schedule_date_edited (Khori 0e279788)', (SELECT jsonb_build_object('stage', csm.stage_code, 'das', l.das, 'source', l.stage_source,
                          'crop_stage', l.crop_stage, 'lifecycle', l.lifecycle_status, 'gdd', l.current_gdd)
   FROM public.lands l LEFT JOIN public.crop_stage_master csm ON csm.id = l.stage_uuid WHERE l.id = '0e279788-0b35-4b1c-b948-c2182029eea1'));
    RAISE EXCEPTION 'undo';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'undo' THEN v_new := v_new || jsonb_build_object('4_land_without_schedule_date_edited (Khori 0e279788)', 'error: ' || SQLERRM); END IF;
  END;
  BEGIN
    UPDATE public.crop_schedules SET harvest_status = 'FULLY_HARVESTED', actual_harvest_date = current_date WHERE land_id = '6b0d9b65-bc91-44a4-bb9f-7bd37ae0914a' AND is_active;
    v_new := v_new || jsonb_build_object('5_harvest_confirmed (Mala 6b0d9b65)', (SELECT jsonb_build_object('stage', csm.stage_code, 'das', l.das, 'source', l.stage_source,
                          'crop_stage', l.crop_stage, 'lifecycle', l.lifecycle_status, 'gdd', l.current_gdd)
   FROM public.lands l LEFT JOIN public.crop_stage_master csm ON csm.id = l.stage_uuid WHERE l.id = '6b0d9b65-bc91-44a4-bb9f-7bd37ae0914a'));
    RAISE EXCEPTION 'undo';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'undo' THEN v_new := v_new || jsonb_build_object('5_harvest_confirmed (Mala 6b0d9b65)', 'error: ' || SQLERRM); END IF;
  END;

  -- 4. part A, as written in the migration
  v_sched_before := (SELECT jsonb_object_agg(id::text, is_active::text || '/' || status) FROM public.crop_schedules WHERE id IN ('c38111b4-1e29-454f-aa19-21539710d3cc', '43ca476f-fae8-483f-bedc-1c0705431ec6', '4ae9e337-ce50-43f2-8427-26082fd2dc7a', 'fbe8c1f1-5090-40ee-92b4-ff24564ed9c5'));
  v_events := (SELECT count(*) FROM public.crop_lifecycle_events WHERE event_type = 'SCHEDULE_DEACTIVATED' AND land_id IN ('3fe4bcbe-a357-4c34-bbe0-fb9991a31605', '45db3779-c365-44f3-87b5-41279a9aeba6', 'f81e5e24-e3d6-4e83-ab8e-8f2dd8e4752c', '156a9236-f822-444a-a45d-6fcf90c294b7'));
  EXECUTE $a$UPDATE public.crop_schedules cs
   SET is_active = false,
       updated_at = now()
 WHERE cs.id IN ('c38111b4-1e29-454f-aa19-21539710d3cc', '43ca476f-fae8-483f-bedc-1c0705431ec6', '4ae9e337-ce50-43f2-8427-26082fd2dc7a', 'fbe8c1f1-5090-40ee-92b4-ff24564ed9c5')
   AND cs.is_active = true
   AND EXISTS (SELECT 1 FROM public.lands l
                WHERE l.id = cs.land_id
                  AND (l.is_active = false OR l.deleted_at IS NOT NULL))$a$;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_sched_after := (SELECT jsonb_object_agg(id::text, is_active::text || '/' || status) FROM public.crop_schedules WHERE id IN ('c38111b4-1e29-454f-aa19-21539710d3cc', '43ca476f-fae8-483f-bedc-1c0705431ec6', '4ae9e337-ce50-43f2-8427-26082fd2dc7a', 'fbe8c1f1-5090-40ee-92b4-ff24564ed9c5'));
  v_lands_after := (SELECT jsonb_object_agg(left(id::text, 8), lifecycle_status::text || ' ptr=' || coalesce(left(active_schedule_id::text, 8), 'null')) FROM public.lands WHERE id IN ('3fe4bcbe-a357-4c34-bbe0-fb9991a31605', '45db3779-c365-44f3-87b5-41279a9aeba6', 'f81e5e24-e3d6-4e83-ab8e-8f2dd8e4752c', '156a9236-f822-444a-a45d-6fcf90c294b7'));
  v_lc_after := (SELECT jsonb_object_agg(left(id::text, 8), is_active) FROM public.land_crops WHERE land_id IN ('3fe4bcbe-a357-4c34-bbe0-fb9991a31605', '45db3779-c365-44f3-87b5-41279a9aeba6', 'f81e5e24-e3d6-4e83-ab8e-8f2dd8e4752c', '156a9236-f822-444a-a45d-6fcf90c294b7'));
  v_events := (SELECT count(*) FROM public.crop_lifecycle_events WHERE event_type = 'SCHEDULE_DEACTIVATED' AND land_id IN ('3fe4bcbe-a357-4c34-bbe0-fb9991a31605', '45db3779-c365-44f3-87b5-41279a9aeba6', 'f81e5e24-e3d6-4e83-ab8e-8f2dd8e4752c', '156a9236-f822-444a-a45d-6fcf90c294b7')) - v_events;
  v_gated_after := (SELECT count(*) FROM public.lands WHERE public.land_has_active_crop_cycle(id));

  RAISE EXCEPTION 'DRYRUN %', 'step 1c, rolled back.'
    || E'\n' || 'stage cache now (no action): ' || v_now::text
    || E'\n' || 'after each action, LIVE functions: ' || v_old::text
    || E'\n' || 'after each action, NEW functions:  ' || v_new::text
    || E'\n' || 'part A rows updated: ' || v_n || '; schedules before ' || v_sched_before::text || ' after ' || v_sched_after::text
    || E'\n' || 'part A lands after: ' || v_lands_after::text || '; land_crops after: ' || coalesce(v_lc_after::text, 'none')
    || '; SCHEDULE_DEACTIVATED events added: ' || v_events
    || E'\n' || 'lands with an active crop cycle before/after: ' || v_gated_before || '/' || v_gated_after
    || E'\n' || 'bodies applied (md5): ' || (SELECT string_agg(p.oid::regprocedure::text || '=' || md5(p.prosrc), ' ' ORDER BY p.oid::regprocedure::text)
                                              FROM pg_proc p WHERE p.oid = ANY (ARRAY['public.sync_land_stage_cache()', 'public.record_transplant(uuid,date)']::regprocedure[]));
END
$dryrun$;
