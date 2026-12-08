-- ROLLBACK for STAGED_20261208120000_crop_context_stage_cache_and_soft_cancel.sql — run ONLY if step 1c must be undone.
-- REPO: kisanshaktiai/kisanshakti-ai-v1 (farmer app).
-- 1. Restores sync_land_stage_cache and record_transplant to their bodies before step 1c (md5 below).
-- 2. Re-activates the four schedules. fn_block_double_active_schedule then sets each land back to CROP_ACTIVE
--    and points it at its schedule; status is set back to 'active'; NewLand's land_crops row is re-activated
--    (its values equal the land's, so the land copy does not change); lifecycle_changed_at is put back.
--    The four SCHEDULE_DEACTIVATED events stay in crop_lifecycle_events as history (nothing is ever deleted).
-- Idempotent. Privileges are kept by CREATE OR REPLACE.
--
--   public.sync_land_stage_cache()           ae7c159bd4606248d2ae48548ba048b1
--   public.record_transplant(uuid,date)      f7a3fa9afa80185cf8a71ebf1678b4eb

CREATE OR REPLACE FUNCTION public.sync_land_stage_cache()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_crop_code      text;
  v_start_date     date;
  v_das            integer;
  v_source         text;
  v_row            record;
  v_anchor_changed boolean := false;
  v_crop_changed   boolean := false;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    v_anchor_changed := (NEW.transplant_date, NEW.planting_date, NEW.last_sowing_date)
                        IS DISTINCT FROM (OLD.transplant_date, OLD.planting_date, OLD.last_sowing_date);
    v_crop_changed   := (NEW.current_crop_id, lower(coalesce(NEW.current_crop::text, '')))
                        IS DISTINCT FROM (OLD.current_crop_id, lower(coalesce(OLD.current_crop::text, '')));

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

  SELECT lower(c.value) INTO v_crop_code FROM public.crops c WHERE c.id = NEW.current_crop_id;
  IF v_crop_code IS NULL THEN
    v_crop_code := lower(NULLIF(trim(NEW.current_crop::text), ''));
  END IF;

  v_start_date := COALESCE(NEW.transplant_date, NEW.planting_date, NEW.last_sowing_date);

  IF v_crop_code IS NULL OR v_start_date IS NULL THEN
    NEW.stage_uuid        := NULL;
    NEW.das               := NULL;
    NEW.phenology_index   := NULL;
    NEW.stage_resolved_at := now();
    NEW.stage_source      := 'unresolved';
    RETURN NEW;
  END IF;

  v_source := CASE
    WHEN NEW.transplant_date IS NOT NULL THEN 'transplant_date'
    WHEN NEW.planting_date  IS NOT NULL THEN 'planting_date'
    ELSE 'last_sowing_date'
  END;
  v_das := GREATEST(0, (current_date - v_start_date));

  SELECT csm.id AS stage_uuid, csm.stage_code, csm.growth_stage, csm.phenology_index
    INTO v_row
  FROM public.crop_stage_master csm
  WHERE csm.is_active = true
    AND lower(csm.crop_code) = v_crop_code
    AND COALESCE(csm.stage_node_type, 'biological') = 'biological'
    AND v_das BETWEEN COALESCE(csm.das_min, 0) AND COALESCE(csm.das_max, 99999)
  ORDER BY csm.phenology_index NULLS LAST, csm.das_min NULLS LAST
  LIMIT 1;

  NEW.stage_uuid        := v_row.stage_uuid;
  NEW.das               := v_das;
  NEW.phenology_index   := v_row.phenology_index;
  NEW.stage_resolved_at := now();
  NEW.stage_source      := v_source;
  IF v_row.growth_stage IS NOT NULL THEN
    NEW.crop_stage := v_row.growth_stage;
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

UPDATE public.crop_schedules
   SET is_active = true,
       status = 'active',
       updated_at = now()
 WHERE id IN ('c38111b4-1e29-454f-aa19-21539710d3cc', '43ca476f-fae8-483f-bedc-1c0705431ec6', '4ae9e337-ce50-43f2-8427-26082fd2dc7a', 'fbe8c1f1-5090-40ee-92b4-ff24564ed9c5')
   AND is_active = false;

UPDATE public.land_crops
   SET is_active = true,
       updated_at = now()
 WHERE id = '915ba9c1-bee9-444e-8caf-ae91e5005237'
   AND is_active = false;

UPDATE public.lands
   SET lifecycle_changed_at = '2026-06-06 15:00:07.225917+00'
 WHERE id IN ('3fe4bcbe-a357-4c34-bbe0-fb9991a31605', '45db3779-c365-44f3-87b5-41279a9aeba6', 'f81e5e24-e3d6-4e83-ab8e-8f2dd8e4752c', '156a9236-f822-444a-a45d-6fcf90c294b7');

-- Verification after rollback (read-only): every row ok = true.
--   select 'public.sync_land_stage_cache()' as fn, md5(prosrc) = 'ae7c159bd4606248d2ae48548ba048b1' as ok from pg_proc where oid = 'public.sync_land_stage_cache()'::regprocedure union all
--   select 'public.record_transplant(uuid,date)' as fn, md5(prosrc) = 'f7a3fa9afa80185cf8a71ebf1678b4eb' as ok from pg_proc where oid = 'public.record_transplant(uuid,date)'::regprocedure union all
--   select 'four schedules active again', count(*) = 4 from public.crop_schedules where id in ('c38111b4-1e29-454f-aa19-21539710d3cc', '43ca476f-fae8-483f-bedc-1c0705431ec6', '4ae9e337-ce50-43f2-8427-26082fd2dc7a', 'fbe8c1f1-5090-40ee-92b4-ff24564ed9c5') and is_active;
