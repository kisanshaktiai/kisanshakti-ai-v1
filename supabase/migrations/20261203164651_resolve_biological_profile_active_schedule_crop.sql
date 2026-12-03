-- 2026-12-03 — Step 2 of the crop-identity fix: the chat's stage finder takes the crop from the ACTIVE crop schedule.
-- STATUS: APPLIED to the shared project on 2026-12-03 (migration version 20261203164651). Result: 7 live lands resolve by active-schedule crop; lands without an active crop cycle return no stage.
--
-- Rule (owner, 2026-12-02): a land's current crop is the crop of its active crop schedule.
-- Before: resolve_biological_profile returned lower(lands.current_crop) as crop_code. That text is a display
--   name ("Jowar (Sorghum)") or an old test value, so the chat got no stage (edge logs 2026-12-02, lands
--   e22b71e7 and 30197c15) or a stage for a field with no crop (land 0e279788).
-- Now: crop_code = crops.value of crop_schedules.crop_id (step 1, migration 20261203163404) of the land's active
--   schedule, and only while public.land_has_active_crop_cycle(land) is true — the same gate the nightly
--   run_daily_phenology already uses. No active crop cycle -> crop_code '' -> the stage resolver returns no row,
--   exactly as it already does for a land without a crop. No name matching; no crop or language word here.
--
-- Everything else in the function is the live body unchanged (sowing date, crop cycle, cultivation method,
-- variety, transplant date, GDD, evidence, signature, security, privileges). No stage science is touched.
--
-- Dry run on live data 2026-12-03 (all lands, same profile, only crop_code swapped, read-only):
--   same crop, stage and day count : Kodoli Mala (wheat) and the four Mala lands (sugarcane)
--   start resolving                : Khari e22b71e7 -> JOWAR_SEEDLING das 24; Shinghan Mal 30197c15 -> BRINJAL_NURSERY das 26
--   stop resolving (no active crop): Khori 0e279788 (was treated as rice) and 4 deleted lands
--   changed to a different stage   : none
--
-- Who sees the change (all through resolve_crop_phenology_for_land, the only caller of this function):
--   ai-agriculture-chat land context; build_land_farm_state (already records 'stage_unresolved' when no row);
--   land_observation_fill_identity and crop_photo_fill_context (both already accept no row).
--
-- Base: live body md5 d17d6731d6958f4602bc67daf6d2746d, verified 2026-12-03.
-- Undo: ROLLBACK_20261203164651_resolve_biological_profile_active_schedule_crop.sql (restores that body).
-- Idempotent: CREATE OR REPLACE with the same signature and return type. No data is changed.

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
  v_crop_code         text;
BEGIN
  SELECT l.id, l.current_crop, l.crop_cycle, l.current_crop_variety_id,
         l.planting_date, l.last_sowing_date, l.transplant_date, l.current_gdd
    INTO v_land
    FROM public.lands l
   WHERE l.id = p_land_id;

  IF NOT FOUND THEN RETURN; END IF;

  -- Crop identity: the active schedule's crop (crop_schedules.crop_id -> crops.value).
  IF public.land_has_active_crop_cycle(p_land_id) THEN
    SELECT lower(c.value) INTO v_crop_code
      FROM public.crop_schedules cs
      JOIN public.crops c ON c.id = cs.crop_id
     WHERE cs.land_id = p_land_id
       AND cs.is_active = true
       AND cs.sowing_date IS NOT NULL
     ORDER BY cs.sowing_date DESC
     LIMIT 1;
  END IF;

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
    coalesce(v_crop_code, ''),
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

-- Verification after apply (read-only):
--   select l.name, r.crop_code, r.stage_code, r.current_das
--     from public.lands l cross join lateral public.resolve_crop_phenology_for_land(l.id) r
--    where l.is_active and l.deleted_at is null order by 1;
--   -- expect 7 rows: Khari jowar, Kodoli Mala wheat, Shinghan Mal brinjal, four Mala sugarcane; no Khori.
