-- 2026-12-08 — Crop-context truth layer, step 1c: the stage-cache trigger uses the single stage clock, and the
--   four active schedules on deleted lands are soft-cancelled.
-- STATUS: APPLIED to the shared project on 2026-12-08 18:05 IST, after owner approval (migration version 20261208123502).
--   Precheck before apply: all 5 rows ok. Verified after apply: both function bodies have the "New body md5"
--   values below, privileges unchanged, trigger trg_sync_land_stage_cache enabled; the four schedules are
--   is_active false / status cancelled; the four lands AVAILABLE with no schedule pointer; land_crops 915ba9c1
--   inactive; 4 SCHEDULE_DEACTIVATED events written; 7 lands with an active crop cycle (same as before).
-- REPO: kisanshaktiai/kisanshakti-ai-v1 (farmer app). Needs steps 1a (20261207195958) and 1b (20261207202453).
-- Check first: PRECHECK_20261208123502_crop_context_stage_cache_and_soft_cancel.sql (every row ok = true).
-- Dry run: DRYRUN_20261208123502_crop_context_stage_cache_and_soft_cancel.sql (ends with RAISE EXCEPTION 'DRYRUN ...', so nothing is kept).
--
-- Part B (functions)
--   Before: the trigger trg_sync_land_stage_cache on lands (function sync_land_stage_cache) was a second stage
--     clock. Whenever a land's crop label or date copies changed, it worked out the stage itself from the free-
--     text crop label and the land dates (transplant, then planting, then last sowing), ignoring the method.
--     So right after a transplant was recorded, or a land was edited, the land showed a stage the nightly
--     phenology job did not agree with, until the next night.
--   Now: it takes the stage from public.resolve_crop_phenology(land), the clock the nightly job uses, which
--     reads the crop-context authority. A land without an active crop cycle gets no stage. When the same
--     statement changes the land's lifecycle (a harvest closing the crop), no stage is set. Its GDD reset and
--     its guard for stages written by the nightly job are unchanged.
--   record_transplant now updates the schedule before the land, so the trigger's clock sees the new
--     transplant date. Nothing else in it changes.
-- Part A (data, soft-cancel; nothing is deleted)
--   schedule c38111b4-1e29-454f-aa19-21539710d3cc  on Mala 3fe4bcbe (land 3fe4bcbe-a357-4c34-bbe0-fb9991a31605)
--   schedule 43ca476f-fae8-483f-bedc-1c0705431ec6  on Mala 45db3779 (land 45db3779-c365-44f3-87b5-41279a9aeba6)
--   schedule 4ae9e337-ce50-43f2-8427-26082fd2dc7a  on NewLand f81e5e24 (land f81e5e24-e3d6-4e83-ab8e-8f2dd8e4752c)
--   schedule fbe8c1f1-5090-40ee-92b4-ff24564ed9c5  on Test land shimoga 156a9236 (land 156a9236-f822-444a-a45d-6fcf90c294b7)
--   Each schedule is set is_active = false. Existing triggers then: set its status 'cancelled'
--   (crop_schedules_sync_status_on_deactivate); set the land AVAILABLE with no active schedule, deactivate its
--   active land_crops row (one row, on NewLand) and write one SCHEDULE_DEACTIVATED event per schedule
--   (fn_release_land_on_schedule_deactivate). All four lands are deleted, so no farmer screen shows them.
-- No crop name, language word or agronomic value is in the SQL statements (the dry-run notes below quote stage codes from live rows).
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
--
-- Base: live body md5, verified 2026-12-08 (PRECHECK re-checks these before apply):
--   public.sync_land_stage_cache()           ae7c159bd4606248d2ae48548ba048b1
--   public.record_transplant(uuid,date)      f7a3fa9afa80185cf8a71ebf1678b4eb
-- New body md5 after apply:
--   public.sync_land_stage_cache()           f4c55992b1d972b258b5153401656f29
--   public.record_transplant(uuid,date)      563627c47791ce1c8845fb2591d97491
-- Undo: ROLLBACK_20261208123502_crop_context_stage_cache_and_soft_cancel.sql (restores both bodies and re-activates the four schedules).
-- Idempotent: CREATE OR REPLACE keeps signatures and privileges; the UPDATE only touches rows still active.

-- Part B. Functions

CREATE OR REPLACE FUNCTION public.sync_land_stage_cache()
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
END; $function$;

-- Part A. Soft-cancel the four active schedules on deleted lands

UPDATE public.crop_schedules cs
   SET is_active = false,
       updated_at = now()
 WHERE cs.id IN ('c38111b4-1e29-454f-aa19-21539710d3cc', '43ca476f-fae8-483f-bedc-1c0705431ec6', '4ae9e337-ce50-43f2-8427-26082fd2dc7a', 'fbe8c1f1-5090-40ee-92b4-ff24564ed9c5')
   AND cs.is_active = true
   AND EXISTS (SELECT 1 FROM public.lands l
                WHERE l.id = cs.land_id
                  AND (l.is_active = false OR l.deleted_at IS NOT NULL));

-- Verification after apply (read-only):
--   select id, is_active, status from public.crop_schedules where id in ('c38111b4-1e29-454f-aa19-21539710d3cc', '43ca476f-fae8-483f-bedc-1c0705431ec6', '4ae9e337-ce50-43f2-8427-26082fd2dc7a', 'fbe8c1f1-5090-40ee-92b4-ff24564ed9c5');
--   select id, lifecycle_status, active_schedule_id from public.lands where id in ('3fe4bcbe-a357-4c34-bbe0-fb9991a31605', '45db3779-c365-44f3-87b5-41279a9aeba6', 'f81e5e24-e3d6-4e83-ab8e-8f2dd8e4752c', '156a9236-f822-444a-a45d-6fcf90c294b7');
