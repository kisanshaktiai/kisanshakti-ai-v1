-- RECORD ONLY. The change itself (resolve_crop_phenology reports the biological stage that an operation or
-- alternative-name row points to) was run directly in the SQL editor on 2026-12-12. This statement changes nothing:
-- it only confirms that the live function is exactly the audited function plus that one block, so the change has a
-- place in the migration history. The change text is in the companion file CHANGE_TEXT_resolve_crop_phenology_follows_stage_pointer.sql.
DO $mig$
DECLARE
  v_md5 text;
BEGIN
  SELECT md5(replace(pg_get_functiondef(p.oid), E'\r', '')) INTO v_md5
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'resolve_crop_phenology' AND p.pronargs = 9;
  IF v_md5 IS DISTINCT FROM '91f2ff05388506e442e15f910e0ba59b' THEN
    RAISE EXCEPTION 'resolve_crop_phenology is not the audited function plus the 2026-12-12 block (md5 %) - not recorded', v_md5;
  END IF;
END
$mig$;
