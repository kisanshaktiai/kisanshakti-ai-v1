-- PROPOSED (not applied). Adds ONE new function. Nothing existing is changed or deleted.
-- public.resolve_open_operations_for_land(land, date): the operation windows (sowing, transplanting,
-- harvest ...) that are open on a land on a date. An operation is a crop_stage_master row with
-- stage_node_type = 'operational'; it is not a biological stage.
--   * Returns nothing unless system_config.stage_operation_policy.enabled is true (no row = off).
--   * Crop, cycle, cultivation method and dates come from public.resolve_biological_profile, and the
--     cycle / method / day-anchor tests are the same ones public.resolve_crop_phenology uses.
--   * An operation named in stage_operation_policy.event_only_operations does not open by day count.
--   * An operation that points (canonical_stage_id) to a biological stage opens only when the land's
--     biological stage (public.resolve_crop_phenology_for_land) is that stage or a later one.
-- CREATE FUNCTION without OR REPLACE: the statement fails if the function already exists.
-- Rollback: revoke execute from service_role (the function is not deleted).
CREATE FUNCTION public.resolve_open_operations_for_land(p_land_id uuid, p_as_of date DEFAULT CURRENT_DATE)
 RETURNS TABLE(stage_uuid uuid, stage_code text, operation text, anchor_stage_uuid uuid, anchor_stage text,
               day_reference text, day_value integer, das_min integer, das_max integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $fn$
DECLARE
  v_pol        jsonb;
  v_event_only text[];
  v_bp         record;
  v_crop       text;
  v_cycle      text;
  v_method     text;
  v_das        integer;
  v_dat        integer;
  v_cur        record;
BEGIN
  SELECT c.config_value INTO v_pol
    FROM public.system_config c
   WHERE c.config_key = 'stage_operation_policy';
  IF v_pol IS NULL OR coalesce((v_pol->>'enabled')::boolean, false) IS NOT TRUE THEN RETURN; END IF;

  v_event_only := ARRAY(
    SELECT lower(x) FROM jsonb_array_elements_text(
      CASE WHEN jsonb_typeof(v_pol->'event_only_operations') = 'array'
           THEN v_pol->'event_only_operations' ELSE '[]'::jsonb END) x);

  SELECT * INTO v_bp FROM public.resolve_biological_profile(p_land_id, p_as_of);
  IF NOT FOUND THEN RETURN; END IF;

  v_crop   := lower(coalesce(v_bp.crop_code, ''));
  v_cycle  := lower(coalesce(v_bp.crop_cycle, ''));
  v_method := lower(nullif(v_bp.cultivation_method, ''));
  IF v_crop = '' OR v_bp.sowing_date IS NULL THEN RETURN; END IF;

  v_das := (p_as_of - v_bp.sowing_date);
  v_dat := CASE WHEN v_bp.transplant_date IS NOT NULL THEN (p_as_of - v_bp.transplant_date) END;

  -- the land's biological stage (the truth an anchored operation is checked against)
  SELECT r.stage_uuid AS id, m.das_min, lower(coalesce(m.das_reference, 'sowing')) AS ref
    INTO v_cur
    FROM public.resolve_crop_phenology_for_land(p_land_id, p_as_of) r
    JOIN public.crop_stage_master m ON m.id = r.stage_uuid
   LIMIT 1;

  RETURN QUERY
  SELECT op.id,
         op.stage_code::text,
         lower(op.growth_stage)::text,
         a.id,
         lower(a.growth_stage)::text,
         lower(coalesce(op.das_reference, 'sowing'))::text,
         CASE WHEN lower(coalesce(op.das_reference, 'sowing')) = 'transplanting' THEN v_dat ELSE v_das END,
         op.das_min::integer,
         op.das_max::integer
    FROM public.crop_stage_master op
    LEFT JOIN public.crop_stage_master a
           ON a.id = op.canonical_stage_id
          AND a.is_active
          AND coalesce(a.stage_node_type, '') = 'biological'
   WHERE op.is_active
     AND lower(op.crop_code) = v_crop
     AND coalesce(op.stage_node_type, '') = 'operational'
     AND (
           v_cycle = ''
        OR coalesce(lower(op.crop_cycle), '') = ''
        OR lower(op.crop_cycle) = v_cycle
     )
     AND op.cultivation_method IS NOT NULL
     AND (
           lower(op.cultivation_method) = 'any'
        OR (v_method IS NOT NULL AND lower(op.cultivation_method) = v_method)
     )
     AND NOT (lower(op.growth_stage) = ANY (v_event_only))
     AND (
           CASE WHEN lower(coalesce(op.das_reference, 'sowing')) = 'transplanting'
                THEN (v_dat IS NOT NULL AND v_dat BETWEEN coalesce(op.das_min, 0) AND coalesce(op.das_max, 9999))
                ELSE (v_das BETWEEN coalesce(op.das_min, 0) AND coalesce(op.das_max, 9999))
           END
         )
     AND (
           a.id IS NULL
        OR (v_cur.id IS NOT NULL
            AND (v_cur.id = a.id
                 OR (v_cur.ref = lower(coalesce(a.das_reference, 'sowing'))
                     AND coalesce(v_cur.das_min, 0) >= coalesce(a.das_min, 0))))
     )
   ORDER BY op.das_min NULLS FIRST, op.growth_stage;
END;
$fn$;

REVOKE ALL ON FUNCTION public.resolve_open_operations_for_land(uuid, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.resolve_open_operations_for_land(uuid, date) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_open_operations_for_land(uuid, date) TO service_role;
