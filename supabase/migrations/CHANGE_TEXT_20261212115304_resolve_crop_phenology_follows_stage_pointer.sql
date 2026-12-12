-- resolve_crop_phenology (9 arguments): when the resolved row is an operation or an alternative name with a pointer,
-- the biological stage it points to is reported. Function changed in place; name, arguments and output unchanged.
-- REPO: kisanshaktiai/kisanshakti-ai-v1 (farmer app), folder supabase/migrations/, both branches (living-farm-ui and kisanshakti-ai-update).
-- STATUS: run directly in the SQL editor on 2026-12-12; recorded in the migration history as version 20261212115304 (record-only statement).
-- Statement md5 (the DO block, without the final semicolon): e3f55397e4df832ae37e8f60c8ab7c94

DO $mig$
DECLARE
  v_oid oid; v_def text; v_new text;
  c_decl constant text := '  v_next_ref           text;';
  c_body constant text := '  IF p_variety_id IS NOT NULL THEN';
BEGIN
  SELECT p.oid, pg_get_functiondef(p.oid) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = 'resolve_crop_phenology' AND p.pronargs = 9 INTO v_oid, v_def;
  IF v_oid IS NULL OR md5(v_def) <> '76471448d68e99865302ee27560e4103' THEN
    RAISE EXCEPTION 'resolve_crop_phenology is not the audited version (md5 %) - nothing changed', md5(coalesce(v_def, ''));
  END IF;
  IF (length(v_def) - length(replace(v_def, c_decl, ''))) / length(c_decl) <> 1
     OR (length(v_def) - length(replace(v_def, c_body, ''))) / length(c_body) <> 1 THEN
    RAISE EXCEPTION 'insertion points not found exactly once - nothing changed';
  END IF;
  v_new := replace(v_def, c_decl, '  v_next_ref           text;
  v_canon              record;');
  v_new := replace(v_new, c_body, '  -- 2026-12-12: an operation row (harvest, planting ...) or an alternative-name row is not a biological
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

  IF p_variety_id IS NOT NULL THEN');
  EXECUTE v_new;
END
$mig$;
