-- ═══════════════════════════════════════════════════════════════════════════
-- DRY RUN for 20261208164546_crop_stage_band_source_link.sql — changes nothing: the block ends with RAISE EXCEPTION 'DRYRUN ...',
-- so everything inside it is rolled back. No TEMP tables; one DO block; no session state.
-- REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)
-- Note: the ALTER TABLE holds a lock on crop_stage_master until the block ends (under one second when run).
--
-- It takes fingerprints of everything that reads crop_stage_master in the database (all its rows, the stage
-- clock on every land with an active crop cycle, the crop-cycle close plan and the 15 views that read the
-- table), applies the migration, takes them again and compares. Then it checks the new link accepts a real
-- source and refuses a missing one.
--
-- Precheck on live data, 2026-12-08: all 5 rows ok (column absent; knowledge_sources.id is the primary key; no
--   function uses the row type or a column-less insert; no column typed with the row type; RLS on, read policy only).
-- Dry run on live data, 2026-12-08 18:24 IST (DRYRUN_20261208164546_crop_stage_band_source_link.sql, rolled back; staged then as 20261208130000):
--   Column ndvi_band_source_id: uuid, nullable; foreign key crop_stage_master_ndvi_band_source_id_fkey to
--     knowledge_sources(id); comment set.
--   All 254 crop_stage_master rows: same as before (fingerprint without the new column).
--   Stage clock (resolve_crop_phenology) on all 7 lands with an active crop cycle: same.
--   Crop-cycle close plan (crop_cycle_close_plan): same.
--   The 15 views that read crop_stage_master: 15 of 15 return exactly the same rows.
--   Link test: an existing knowledge source is accepted; a source id that does not exist is refused.
--   Rows with a band source after the migration: 0 (nothing is filled by this step).
-- ═══════════════════════════════════════════════════════════════════════════

DO $dryrun$
DECLARE
  v_views text[] := ARRAY['qa_proactive_rule_health', 'v_context_rule_window_gaps', 'v_contradiction_unresolvable', 'v_crop_method_calendar_flag_mismatch', 'v_crop_stage_master_null_method', 'v_etl_stage_not_in_vocabulary', 'v_hypothesis_invalid_stage_refs', 'v_ndvi_stage_coverage', 'v_rice_rule_certification', 'v_rice_rule_certification_v2', 'v_rule_stage_method_mismatch', 'v_stage_clock_method_mismatch', 'v_stage_partition_leaks', 'v_stage_transition_invalid', 'v_stage_vocab_drift'];
  v text; h text;
  v_before jsonb; v_after jsonb; v_vb jsonb := '{}'::jsonb; v_va jsonb := '{}'::jsonb;
  v_col text; v_fk text; v_comment text; v_fk_ok text; v_fk_bad text; v_src uuid; v_row uuid;
BEGIN
  v_before := (SELECT jsonb_build_object(
      'csm_rows', (SELECT md5(string_agg((to_jsonb(m) - 'ndvi_band_source_id')::text, '|' ORDER BY m.id)) FROM public.crop_stage_master m),
      'phenology', (SELECT md5(string_agg(l.id::text || ':' || r::text, '|' ORDER BY l.id))
                      FROM public.lands l CROSS JOIN LATERAL public.resolve_crop_phenology(l.id) r
                     WHERE public.land_has_active_crop_cycle(l.id)),
      'close_plan', (SELECT md5(coalesce(string_agg(c::text, '|' ORDER BY c::text), '')) FROM public.crop_cycle_close_plan(current_date) c)));
  FOREACH v IN ARRAY v_views LOOP
    EXECUTE format('SELECT md5(coalesce(string_agg(t::text, ''|'' ORDER BY t::text), '''')) FROM public.%I t', v) INTO h;
    v_vb := v_vb || jsonb_build_object(v, h);
  END LOOP;

  EXECUTE $m01$ALTER TABLE public.crop_stage_master
  ADD COLUMN IF NOT EXISTS ndvi_band_source_id uuid REFERENCES public.knowledge_sources(id)$m01$;
  EXECUTE $m02$COMMENT ON COLUMN public.crop_stage_master.ndvi_band_source_id IS
  'Published source of this row''s expected NDVI band (expected_ndvi_min, expected_ndvi_max), a knowledge_sources row. NULL = the band has no recorded source. Set only from a source the agronomist has checked; never inferred.'$m02$;

  v_after := (SELECT jsonb_build_object(
      'csm_rows', (SELECT md5(string_agg((to_jsonb(m) - 'ndvi_band_source_id')::text, '|' ORDER BY m.id)) FROM public.crop_stage_master m),
      'phenology', (SELECT md5(string_agg(l.id::text || ':' || r::text, '|' ORDER BY l.id))
                      FROM public.lands l CROSS JOIN LATERAL public.resolve_crop_phenology(l.id) r
                     WHERE public.land_has_active_crop_cycle(l.id)),
      'close_plan', (SELECT md5(coalesce(string_agg(c::text, '|' ORDER BY c::text), '')) FROM public.crop_cycle_close_plan(current_date) c)));
  FOREACH v IN ARRAY v_views LOOP
    EXECUTE format('SELECT md5(coalesce(string_agg(t::text, ''|'' ORDER BY t::text), '''')) FROM public.%I t', v) INTO h;
    v_va := v_va || jsonb_build_object(v, h);
  END LOOP;

  SELECT data_type || ', nullable=' || is_nullable INTO v_col FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'crop_stage_master' AND column_name = 'ndvi_band_source_id';
  SELECT conname || ': ' || pg_get_constraintdef(oid) INTO v_fk FROM pg_constraint
   WHERE conrelid = 'public.crop_stage_master'::regclass AND contype = 'f' AND pg_get_constraintdef(oid) ILIKE '%ndvi_band_source_id%';
  v_comment := col_description('public.crop_stage_master'::regclass,
                 (SELECT attnum FROM pg_attribute WHERE attrelid = 'public.crop_stage_master'::regclass AND attname = 'ndvi_band_source_id'));

  SELECT id INTO v_src FROM public.knowledge_sources WHERE is_active ORDER BY created_at LIMIT 1;
  SELECT id INTO v_row FROM public.crop_stage_master WHERE expected_ndvi_min IS NOT NULL ORDER BY id LIMIT 1;
  BEGIN
    EXECUTE 'UPDATE public.crop_stage_master SET ndvi_band_source_id = $1 WHERE id = $2' USING v_src, v_row;
    v_fk_ok := 'an existing source is accepted';
    RAISE EXCEPTION 'undo';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'undo' THEN v_fk_ok := 'error: ' || SQLERRM; END IF;
  END;
  BEGIN
    EXECUTE 'UPDATE public.crop_stage_master SET ndvi_band_source_id = gen_random_uuid() WHERE id = $1' USING v_row;
    v_fk_bad := 'NOT refused (wrong)';
  EXCEPTION WHEN foreign_key_violation THEN
    v_fk_bad := 'a missing source is refused';
  END;

  RAISE EXCEPTION 'DRYRUN %', 'step 3, rolled back.'
    || E'\n' || 'column: ' || coalesce(v_col, 'MISSING') || '; ' || coalesce(v_fk, 'NO FK')
    || E'\n' || 'comment set: ' || (v_comment IS NOT NULL)
    || E'\n' || 'crop_stage_master rows (without the new column) same: ' || ((v_before->>'csm_rows') = (v_after->>'csm_rows'))
    || E'\n' || 'stage clock on every land with an active crop cycle same: ' || ((v_before->>'phenology') = (v_after->>'phenology'))
    || E'\n' || 'crop-cycle close plan same: ' || ((v_before->>'close_plan') = (v_after->>'close_plan'))
    || E'\n' || 'views unchanged: ' || (SELECT count(*) FROM jsonb_object_keys(v_vb) k WHERE v_vb->>k = v_va->>k) || ' of ' || array_length(v_views, 1)
    || coalesce(' — changed: ' || (SELECT string_agg(k, ', ') FROM jsonb_object_keys(v_vb) k WHERE v_vb->>k IS DISTINCT FROM v_va->>k), '')
    || E'\n' || 'link test: ' || v_fk_ok || '; ' || v_fk_bad
    || E'\n' || 'rows with a band source after the migration: ' || (SELECT count(*) FROM public.crop_stage_master WHERE ndvi_band_source_id IS NOT NULL);
END
$dryrun$;
