-- ROLLBACK for the resolve_crop_phenology stage-pointer change of 2026-12-12 (run directly in the SQL editor, not recorded in the migration history).
-- Accepts the function with Windows or plain line endings. REPO: kisanshaktiai/kisanshakti-ai-v1 (farmer app), folder supabase/migrations/, both branches.
-- Statement md5 (without the final semicolon): f2b637cfbc073c774aafe20e3dc2f5dd

DO $rb$
DECLARE
  v_oid oid; v_def text; v_old text;
BEGIN
  SELECT p.oid, pg_get_functiondef(p.oid) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = 'resolve_crop_phenology' AND p.pronargs = 9 INTO v_oid, v_def;
  -- The change was run from an editor that saved Windows line endings; they are removed before the block is taken out.
  v_def := replace(v_def, E'\r', '');
  v_old := replace(replace(v_def, '  -- 2026-12-12: an operation row (harvest, planting ...) or an alternative-name row is not a biological
  -- stage. Report the biological stage it points to (crop_stage_master.canonical_stage_id) and keep the
  -- original row name in the evidence. A row with no pointer is returned as before.
  IF coalesce(v_stage.stage_node_type,'''') IN (''operational'',''alias'') AND v_stage.canonical_stage_id IS NOT NULL THEN
    SELECT csm.* INTO v_canon
      FROM public.crop_stage_master csm
     WHERE csm.id = v_stage.canonical_stage_id AND csm.is_active;
    IF FOUND THEN
      v_evidence := v_evidence || ARRAY[''resolved_from:'' || lower(v_stage.growth_stage)];
      v_stage := v_canon;
    END IF;
  END IF;

  IF p_variety_id IS NOT NULL THEN', '  IF p_variety_id IS NOT NULL THEN'), '  v_next_ref           text;
  v_canon              record;', '  v_next_ref           text;');
  IF v_oid IS NULL OR md5(v_old) <> '76471448d68e99865302ee27560e4103' THEN
    RAISE EXCEPTION 'removing the 2026-12-12 block does not give back the audited version - nothing changed';
  END IF;
  EXECUTE v_old;
END
$rb$;
