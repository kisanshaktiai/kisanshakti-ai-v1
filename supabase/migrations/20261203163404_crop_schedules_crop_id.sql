-- 2026-12-02 — Step 1 of the crop-identity fix: every crop schedule carries its crop's ID (crops.id).
-- STATUS: APPLIED to the shared project on 2026-12-03 (migration version 20261203163404). Result: 85 of 87 schedules filled, 2 inactive test schedules empty, 0 active empty.
--
-- Rule (owner, 2026-12-02): a land's current crop is the crop of its ACTIVE crop schedule.
-- The land already points to that schedule by ID (lands.active_schedule_id), and the variety already
-- points to its crop by ID (crop_schedules.variety_id -> master_products.crop_id -> crops.id).
-- The missing link is the schedule itself: it stores only the display name (crop_name).
--
-- Change:
--   * crop_schedules.crop_id uuid -> crops(id), nullable, indexed (same column pattern as lands.current_crop_id).
--   * public.resolve_schedule_crop_id(variety_id, crop_name): the variety's crop first (ID chain, no names);
--     only when there is no variety, the crop name once, with the same lookup resolve_crop_phenology(p_land_id)
--     already uses (crops value / label / label_local / local_name, then crop_synonyms). No crop or language
--     word is written in this file.
--   * Trigger trg_crop_schedules_fill_crop_id (BEFORE INSERT OR UPDATE OF crop_name, variety_id, crop_id):
--     fills crop_id when the writer did not send one, and re-resolves it if the crop name or variety changes
--     while crop_id stays the same. It never rejects a row, so every codebase that writes schedules keeps working.
--   * One-time backfill of crop_id on existing schedules.
--
-- Nothing reads crop_id yet: no screen, job or chat answer changes with this step.
-- Side effect of the backfill: crop_schedules.updated_at becomes the apply time on the backfilled rows
-- (existing trigger update_crop_schedules_updated_at). Checked 2026-12-02: no database function reads
-- crop_schedules.updated_at; the farmer app's one ordering on it (useFarmingModeHydration) reads the single
-- active schedule of a land, so its result cannot change. The other any-UPDATE triggers on crop_schedules
-- (status sync, harvest cascade, policy cascade) only act on columns this backfill does not touch, and
-- 0 schedules are inactive with status 'active' (checked 2026-12-02).
--
-- Dry run on live data 2026-12-02 (87 schedules): 55 get crop_id from the variety (3 active), 30 from the
-- name (8 active), 2 stay empty (inactive test schedules "Chickpea (Chana)", "Cluster Beans (Vegetable)"),
-- 0 where the variety's crop and the name disagree.
--
-- Undo: ROLLBACK_20261203163404_crop_schedules_crop_id.sql (disables the trigger; nothing is deleted).
-- Idempotent: IF NOT EXISTS / CREATE OR REPLACE / DROP TRIGGER IF EXISTS; the backfill only touches rows
-- whose crop_id is still empty.

ALTER TABLE public.crop_schedules
  ADD COLUMN IF NOT EXISTS crop_id uuid REFERENCES public.crops(id);

COMMENT ON COLUMN public.crop_schedules.crop_id IS
  'Crop identity of this schedule (crops.id). While the schedule is active it is the land''s current crop.';

CREATE INDEX IF NOT EXISTS idx_crop_schedules_crop_id ON public.crop_schedules (crop_id);

CREATE OR REPLACE FUNCTION public.resolve_schedule_crop_id(p_variety_id uuid, p_crop_name text)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_crop_id uuid;
  v_name    text := nullif(trim(p_crop_name), '');
BEGIN
  -- 1. The variety's own crop (ID chain).
  IF p_variety_id IS NOT NULL THEN
    SELECT mp.crop_id INTO v_crop_id
      FROM public.master_products mp
     WHERE mp.id = p_variety_id;
  END IF;

  -- 2. No variety crop: the crop name, same lookup as resolve_crop_phenology(p_land_id).
  IF v_crop_id IS NULL AND v_name IS NOT NULL THEN
    SELECT c.id INTO v_crop_id
      FROM public.crops c
     WHERE c.is_active = true
       AND (lower(c.value) = lower(v_name) OR lower(c.label) = lower(v_name)
            OR c.label_local = v_name OR c.local_name = v_name)
     LIMIT 1;
    IF v_crop_id IS NULL THEN
      SELECT c.id INTO v_crop_id
        FROM public.crop_synonyms s
        JOIN public.crops c ON c.value = lower(s.canonical_crop)
       WHERE s.is_active = true AND lower(s.variant_name) = lower(v_name)
       LIMIT 1;
    END IF;
  END IF;

  RETURN v_crop_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.resolve_schedule_crop_id(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_schedule_crop_id(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.crop_schedules_fill_crop_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  -- Keep a crop_id the writer sent, unless this update changed the crop name or variety but left crop_id as it was.
  IF NEW.crop_id IS NOT NULL THEN
    IF TG_OP = 'INSERT'
       OR NEW.crop_id IS DISTINCT FROM OLD.crop_id
       OR (NEW.crop_name IS NOT DISTINCT FROM OLD.crop_name
           AND NEW.variety_id IS NOT DISTINCT FROM OLD.variety_id) THEN
      RETURN NEW;
    END IF;
  END IF;

  NEW.crop_id := public.resolve_schedule_crop_id(NEW.variety_id, NEW.crop_name);
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_crop_schedules_fill_crop_id ON public.crop_schedules;
CREATE TRIGGER trg_crop_schedules_fill_crop_id
  BEFORE INSERT OR UPDATE OF crop_name, variety_id, crop_id ON public.crop_schedules
  FOR EACH ROW EXECUTE FUNCTION public.crop_schedules_fill_crop_id();

-- One-time backfill (existing rows only; rows that cannot be resolved stay empty).
UPDATE public.crop_schedules s
   SET crop_id = public.resolve_schedule_crop_id(s.variety_id, s.crop_name)
 WHERE s.crop_id IS NULL
   AND public.resolve_schedule_crop_id(s.variety_id, s.crop_name) IS NOT NULL;

-- Verification after apply (read-only):
--   select count(*) filter (where crop_id is not null) filled, count(*) filter (where crop_id is null) empty,
--          count(*) filter (where is_active and crop_id is null) active_empty
--     from public.crop_schedules;                        -- expect filled 85, empty 2, active_empty 0
--   select l.name, s.crop_name, c.value
--     from public.lands l join public.crop_schedules s on s.id = l.active_schedule_id and s.is_active
--     join public.crops c on c.id = s.crop_id
--    where l.is_active and l.deleted_at is null order by 1;   -- expect the 7 live lands with their crops
