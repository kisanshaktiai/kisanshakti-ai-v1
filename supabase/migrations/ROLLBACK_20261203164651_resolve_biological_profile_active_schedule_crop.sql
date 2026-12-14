-- ROLLBACK for 20261203164651_resolve_biological_profile_active_schedule_crop.sql — run ONLY if step 2 must be undone.
-- Restores the body that was live before step 2 (md5 d17d6731d6958f4602bc67daf6d2746d): crop_code = lower(lands.current_crop).
-- Nothing is deleted. Idempotent.

CREATE OR REPLACE FUNCTION public.resolve_biological_profile(p_land_id uuid, p_as_of date DEFAULT CURRENT_DATE)
 RETURNS TABLE(crop_code text, crop_cycle text, cultivation_method text, establishment_method text, production_system text, planting_method text, variety_id uuid, sowing_date date, sowing_source text, transplant_date date, current_gdd numeric, evidence text[])
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_land              record;
  v_schedule_sow_date date;
  v_schedule_method   text;
  v_sow_date          date;
  v_sow_source        text;
  v_evidence          text[] := ARRAY[]::text[];
BEGIN
  SELECT l.id, l.current_crop, l.crop_cycle, l.current_crop_variety_id,
         l.planting_date, l.last_sowing_date, l.transplant_date, l.current_gdd
    INTO v_land
    FROM public.lands l
   WHERE l.id = p_land_id;

  IF NOT FOUND THEN RETURN; END IF;

  SELECT cs.sowing_date, lower(nullif(cs.cultivation_method, ''))
    INTO v_schedule_sow_date, v_schedule_method
    FROM public.crop_schedules cs
   WHERE cs.land_id = p_land_id
     AND cs.is_active = true
     AND cs.sowing_date IS NOT NULL
   ORDER BY cs.sowing_date DESC
   LIMIT 1;

  v_sow_date := coalesce(
    v_land.planting_date,
    v_land.last_sowing_date,
    v_schedule_sow_date
  );

  IF v_sow_date IS NOT NULL THEN
    v_sow_source := CASE
      WHEN v_land.planting_date    IS NOT NULL THEN 'lands.planting_date'
      WHEN v_land.last_sowing_date IS NOT NULL THEN 'lands.last_sowing_date'
      ELSE                                          'crop_schedules.sowing_date'
    END;
    v_evidence := v_evidence || ARRAY['sowing_source:' || v_sow_source];
  END IF;

  IF v_schedule_method IS NOT NULL THEN
    v_evidence := v_evidence
      || ARRAY['cultivation_method:' || v_schedule_method || ':crop_schedules'];
  END IF;

  RETURN QUERY
  SELECT
    lower(coalesce(v_land.current_crop, '')),
    lower(coalesce(v_land.crop_cycle, '')),
    v_schedule_method,
    NULL::text,   -- establishment_method (future extension)
    NULL::text,   -- production_system    (future extension)
    NULL::text,   -- planting_method      (future extension)
    v_land.current_crop_variety_id,
    v_sow_date,
    v_sow_source,
    v_land.transplant_date,
    v_land.current_gdd,
    v_evidence;
END;
$function$;

REVOKE ALL ON FUNCTION public.resolve_biological_profile(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_biological_profile(uuid, date) TO authenticated, service_role;
