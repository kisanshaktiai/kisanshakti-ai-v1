-- ═══════════════════════════════════════════════════════════════════════════
-- DRY RUN for 20261208170500_crop_stage_ndvi_band_sources_batch1.sql — changes nothing: the block ends with RAISE EXCEPTION 'DRYRUN ...',
-- so everything inside it is rolled back. No TEMP tables; one DO block; no session state.
-- REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)
--
-- It runs the migration text exactly as staged, then checks:
--   - every crop_stage_master row other than the three targets is unchanged (updated_at left out);
--   - the three targets carry the published band and the new source link;
--   - knowledge_sources has exactly one new row with the expected code, tier and type;
--   - the stage clock (resolve_crop_phenology) on every land with an active crop cycle is unchanged today;
--   - for each such land whose crop and method match a target row: the stage row's band before and after, and the
--     first day the land can enter that stage (sowing date + the stage's first day). The stage clock itself reads
--     the stage ledger, so it cannot be asked about a future date;
--   - which of the 15 views that read crop_stage_master change;
--   - a second run of the migration changes nothing more;
--   - the rollback text puts every crop_stage_master row back and leaves the active source count as before.
-- Result on live data:
--   2026-12-08 22:38 IST, rolled back, nothing kept (checked after: 365 sources, 0 linked rows, bands unchanged).
--   1. Every other crop_stage_master row unchanged (updated_at left out).
--   2. Targets after: SEEDLING 0.14-0.34, BOOTING 0.48-0.79, FLOWERING 0.45-0.82, each linked to the new source.
--   3. Rows with a band source: 3.
--   4. New source row: tier 3, peer_reviewed, active, 2024, https://doi.org/10.1007/s44279-024-00069-4; sources 365 -> 366.
--   5. Stage clock on all 7 lands with an active crop cycle: unchanged today.
--   6. The one matching land (8897e53d, wheat, direct seeded, sown 2026-11-30): SEEDLING from 2026-12-10 0.15-0.30 -> 0.14-0.34;
--      BOOTING from 2027-02-08 0.65-0.88 -> 0.48-0.79; FLOWERING from 2027-03-05 0.60-0.85 -> 0.45-0.82.
--   7. Views reading crop_stage_master that changed: none of 15.
--   8. Second run: still 3 linked rows and 366 sources (no duplicate).
--   9. Rollback text: every crop_stage_master row back as before; active sources 365 -> 365 (new row kept, inactive).
-- ═══════════════════════════════════════════════════════════════════════════

DO $dryrun$
DECLARE
  v_views text[] := ARRAY['qa_proactive_rule_health', 'v_context_rule_window_gaps', 'v_contradiction_unresolvable', 'v_crop_method_calendar_flag_mismatch', 'v_crop_stage_master_null_method', 'v_etl_stage_not_in_vocabulary', 'v_hypothesis_invalid_stage_refs', 'v_ndvi_stage_coverage', 'v_rice_rule_certification', 'v_rice_rule_certification_v2', 'v_rule_stage_method_mismatch', 'v_stage_clock_method_mismatch', 'v_stage_partition_leaks', 'v_stage_transition_invalid', 'v_stage_vocab_drift'];
  v text; h text;
  v_ids uuid[] := ARRAY['4fd57cd4-750d-43da-aaf3-b0ce8d97456e'::uuid, 'a3c45af3-51eb-422f-b00e-ca4c13b2c576'::uuid, '728cbfee-d207-4eef-9494-70faaf2b9ff4'::uuid];
  v_csm_all_before text; v_csm_all_after_rb text;
  v_csm_other_before text; v_csm_other_after text;
  v_ks_rows_before int; v_ks_rows_after int; v_ks_active_before int; v_ks_active_after_rb int;
  v_phen_before text; v_phen_after text;
  v_future_before jsonb; v_future_after jsonb;
  v_vb jsonb := '{}'::jsonb; v_va jsonb := '{}'::jsonb; v_changed_views text;
  v_targets text; v_src record; v_linked int; v_linked_2 int; v_ks_rows_2 int;
  v_future_txt text;
BEGIN
  -- Fingerprints before
  SELECT md5(string_agg((to_jsonb(m) - 'updated_at')::text, '|' ORDER BY m.id)) INTO v_csm_all_before FROM public.crop_stage_master m;
  SELECT md5(string_agg((to_jsonb(m) - 'updated_at')::text, '|' ORDER BY m.id)) INTO v_csm_other_before
    FROM public.crop_stage_master m WHERE m.id <> ALL (v_ids);
  SELECT count(*), count(*) FILTER (WHERE is_active) INTO v_ks_rows_before, v_ks_active_before FROM public.knowledge_sources;
  SELECT md5(string_agg(l.id::text || ':' || r::text, '|' ORDER BY l.id)) INTO v_phen_before
    FROM public.lands l CROSS JOIN LATERAL public.resolve_crop_phenology(l.id) r
   WHERE public.land_has_active_crop_cycle(l.id);
  SELECT coalesce(jsonb_object_agg(left(c.land_id::text, 8) || ' ' || t.stage_code || ' from ' || (c.sowing_date + t.das_min),
                                   coalesce(t.expected_ndvi_min::text, 'null') || '-' || coalesce(t.expected_ndvi_max::text, 'null')), '{}'::jsonb)
    INTO v_future_before
    FROM public.lands l
    CROSS JOIN LATERAL public.resolve_crop_context(l.id) c
    JOIN public.crop_stage_master t ON t.id = ANY (v_ids)
         AND lower(t.crop_code) = lower(c.crop_code) AND lower(t.cultivation_method) = lower(c.cultivation_method)
   WHERE c.has_active_cycle AND c.sowing_date IS NOT NULL;
  FOREACH v IN ARRAY v_views LOOP
    EXECUTE format('SELECT md5(coalesce(string_agg(t::text, ''|'' ORDER BY t::text), '''')) FROM public.%I t', v) INTO h;
    v_vb := v_vb || jsonb_build_object(v, h);
  END LOOP;

  -- The migration, exactly as staged
  EXECUTE $m01$DO $mig$
DECLARE
  v_src uuid;
  v_n   int;
BEGIN
  -- 1. Register the published source. Re-running reactivates the same row; nothing is duplicated.
  INSERT INTO public.knowledge_sources
    (source_code, title, publisher, authority_tier, source_type, url, document_ref,
     publication_year, accessed_on, currency_checked_on, notes, is_active)
  VALUES
    ('S2_WHEAT_NDVI_STAGE_THRESHOLDS_DINAJPUR_2024',
     'Monitoring wheat area using sentinel-2 imagery and In-situ spectroradiometer data in heterogeneous field conditions',
     'Springer Nature, journal Discover Agriculture, volume 2, article 52 (December 2024); study by the Institute of Water and Flood Management, Bangladesh University of Engineering and Technology, with Bangladesh agricultural research institutes',
     3, 'peer_reviewed', 'https://doi.org/10.1007/s44279-024-00069-4',
     'doi:10.1007/s44279-024-00069-4; Table 4 (phenology-based NDVI threshold values, 10th and 90th percentiles) and Table 1 (field and acquisition dates by growth stage)',
     2024, DATE '2026-12-08', DATE '2026-12-08',
     'Sentinel-2 NDVI range (10th to 90th percentile) of wheat at six growth stages, Kaharole, Dinajpur, Bangladesh, season 2017-18: 12 farmer fields read with a field spectroradiometer on Sentinel-2 overpass dates and scaled to Sentinel-2 by a regression for each date. One date per stage: seedling 10 DAS 0.14-0.34; tillering 36 DAS 0.26-0.54; booting 66 DAS 0.48-0.79; flowering 81 DAS 0.45-0.82; grain development 91 DAS 0.45-0.73; physiological maturity 106 DAS 0.42-0.66. Used as the NDVI band of the seedling, booting and flowering stages only. The tillering, grain-development and maturity values are one-date readings from stages in which NDVI rises or falls fast, so they do not cover the whole stage and are not used as bands. Agronomy check done 2026-12-08 against the published tables.',
     true)
  ON CONFLICT (source_code) DO UPDATE SET is_active = true
  RETURNING id INTO v_src;

  -- 2. Set the three checked bands to the published values and link them to the source.
  --    Each row changes only from its checked old state (or is already in the new state, for a re-run).
  UPDATE public.crop_stage_master m
     SET expected_ndvi_min   = v.new_min,
         expected_ndvi_max   = v.new_max,
         ndvi_band_source_id = v_src
    FROM (VALUES
      ('4fd57cd4-750d-43da-aaf3-b0ce8d97456e'::uuid, 0.15::numeric, 0.30::numeric, 0.14::numeric, 0.34::numeric),
      ('a3c45af3-51eb-422f-b00e-ca4c13b2c576'::uuid, 0.65::numeric, 0.88::numeric, 0.48::numeric, 0.79::numeric),
      ('728cbfee-d207-4eef-9494-70faaf2b9ff4'::uuid, 0.60::numeric, 0.85::numeric, 0.45::numeric, 0.82::numeric)
    ) AS v(id, old_min, old_max, new_min, new_max)
   WHERE m.id = v.id
     AND ( (m.expected_ndvi_min = v.old_min AND m.expected_ndvi_max = v.old_max AND m.ndvi_band_source_id IS NULL)
        OR (m.expected_ndvi_min = v.new_min AND m.expected_ndvi_max = v.new_max AND m.ndvi_band_source_id = v_src) );
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 3 THEN
    RAISE EXCEPTION 'band rows not in their checked state: % of 3 matched; nothing changed', v_n;
  END IF;
END
$mig$;$m01$;

  -- Checks after
  SELECT md5(string_agg((to_jsonb(m) - 'updated_at')::text, '|' ORDER BY m.id)) INTO v_csm_other_after
    FROM public.crop_stage_master m WHERE m.id <> ALL (v_ids);
  SELECT * INTO v_src FROM public.knowledge_sources WHERE source_code = 'S2_WHEAT_NDVI_STAGE_THRESHOLDS_DINAJPUR_2024';
  SELECT count(*) INTO v_ks_rows_after FROM public.knowledge_sources;
  SELECT string_agg(m.stage_code || ' ' || m.expected_ndvi_min || '-' || m.expected_ndvi_max ||
                    CASE WHEN m.ndvi_band_source_id = v_src.id THEN ' linked' ELSE ' NOT linked' END, '; ' ORDER BY m.das_min)
    INTO v_targets FROM public.crop_stage_master m WHERE m.id = ANY (v_ids);
  SELECT count(*) INTO v_linked FROM public.crop_stage_master WHERE ndvi_band_source_id IS NOT NULL;
  SELECT md5(string_agg(l.id::text || ':' || r::text, '|' ORDER BY l.id)) INTO v_phen_after
    FROM public.lands l CROSS JOIN LATERAL public.resolve_crop_phenology(l.id) r
   WHERE public.land_has_active_crop_cycle(l.id);
  SELECT coalesce(jsonb_object_agg(left(c.land_id::text, 8) || ' ' || t.stage_code || ' from ' || (c.sowing_date + t.das_min),
                                   coalesce(t.expected_ndvi_min::text, 'null') || '-' || coalesce(t.expected_ndvi_max::text, 'null')), '{}'::jsonb)
    INTO v_future_after
    FROM public.lands l
    CROSS JOIN LATERAL public.resolve_crop_context(l.id) c
    JOIN public.crop_stage_master t ON t.id = ANY (v_ids)
         AND lower(t.crop_code) = lower(c.crop_code) AND lower(t.cultivation_method) = lower(c.cultivation_method)
   WHERE c.has_active_cycle AND c.sowing_date IS NOT NULL;
  FOREACH v IN ARRAY v_views LOOP
    EXECUTE format('SELECT md5(coalesce(string_agg(t::text, ''|'' ORDER BY t::text), '''')) FROM public.%I t', v) INTO h;
    v_va := v_va || jsonb_build_object(v, h);
  END LOOP;
  SELECT coalesce(string_agg(k, ', ' ORDER BY k), 'none') INTO v_changed_views
    FROM jsonb_object_keys(v_vb) k WHERE v_vb->>k IS DISTINCT FROM v_va->>k;
  SELECT coalesce(string_agg(k || ': ' || (v_future_before->>k) || ' -> ' || (v_future_after->>k), '; ' ORDER BY k), 'no matching land')
    INTO v_future_txt FROM jsonb_object_keys(v_future_after) k;

  -- Second run changes nothing more
  EXECUTE $m01$DO $mig$
DECLARE
  v_src uuid;
  v_n   int;
BEGIN
  -- 1. Register the published source. Re-running reactivates the same row; nothing is duplicated.
  INSERT INTO public.knowledge_sources
    (source_code, title, publisher, authority_tier, source_type, url, document_ref,
     publication_year, accessed_on, currency_checked_on, notes, is_active)
  VALUES
    ('S2_WHEAT_NDVI_STAGE_THRESHOLDS_DINAJPUR_2024',
     'Monitoring wheat area using sentinel-2 imagery and In-situ spectroradiometer data in heterogeneous field conditions',
     'Springer Nature, journal Discover Agriculture, volume 2, article 52 (December 2024); study by the Institute of Water and Flood Management, Bangladesh University of Engineering and Technology, with Bangladesh agricultural research institutes',
     3, 'peer_reviewed', 'https://doi.org/10.1007/s44279-024-00069-4',
     'doi:10.1007/s44279-024-00069-4; Table 4 (phenology-based NDVI threshold values, 10th and 90th percentiles) and Table 1 (field and acquisition dates by growth stage)',
     2024, DATE '2026-12-08', DATE '2026-12-08',
     'Sentinel-2 NDVI range (10th to 90th percentile) of wheat at six growth stages, Kaharole, Dinajpur, Bangladesh, season 2017-18: 12 farmer fields read with a field spectroradiometer on Sentinel-2 overpass dates and scaled to Sentinel-2 by a regression for each date. One date per stage: seedling 10 DAS 0.14-0.34; tillering 36 DAS 0.26-0.54; booting 66 DAS 0.48-0.79; flowering 81 DAS 0.45-0.82; grain development 91 DAS 0.45-0.73; physiological maturity 106 DAS 0.42-0.66. Used as the NDVI band of the seedling, booting and flowering stages only. The tillering, grain-development and maturity values are one-date readings from stages in which NDVI rises or falls fast, so they do not cover the whole stage and are not used as bands. Agronomy check done 2026-12-08 against the published tables.',
     true)
  ON CONFLICT (source_code) DO UPDATE SET is_active = true
  RETURNING id INTO v_src;

  -- 2. Set the three checked bands to the published values and link them to the source.
  --    Each row changes only from its checked old state (or is already in the new state, for a re-run).
  UPDATE public.crop_stage_master m
     SET expected_ndvi_min   = v.new_min,
         expected_ndvi_max   = v.new_max,
         ndvi_band_source_id = v_src
    FROM (VALUES
      ('4fd57cd4-750d-43da-aaf3-b0ce8d97456e'::uuid, 0.15::numeric, 0.30::numeric, 0.14::numeric, 0.34::numeric),
      ('a3c45af3-51eb-422f-b00e-ca4c13b2c576'::uuid, 0.65::numeric, 0.88::numeric, 0.48::numeric, 0.79::numeric),
      ('728cbfee-d207-4eef-9494-70faaf2b9ff4'::uuid, 0.60::numeric, 0.85::numeric, 0.45::numeric, 0.82::numeric)
    ) AS v(id, old_min, old_max, new_min, new_max)
   WHERE m.id = v.id
     AND ( (m.expected_ndvi_min = v.old_min AND m.expected_ndvi_max = v.old_max AND m.ndvi_band_source_id IS NULL)
        OR (m.expected_ndvi_min = v.new_min AND m.expected_ndvi_max = v.new_max AND m.ndvi_band_source_id = v_src) );
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 3 THEN
    RAISE EXCEPTION 'band rows not in their checked state: % of 3 matched; nothing changed', v_n;
  END IF;
END
$mig$;$m01$;
  SELECT count(*) INTO v_linked_2 FROM public.crop_stage_master WHERE ndvi_band_source_id IS NOT NULL;
  SELECT count(*) INTO v_ks_rows_2 FROM public.knowledge_sources;

  -- Rollback text puts it back
  EXECUTE $m02$DO $rb$
DECLARE
  v_src uuid;
  v_n   int;
BEGIN
  SELECT id INTO v_src FROM public.knowledge_sources WHERE source_code = 'S2_WHEAT_NDVI_STAGE_THRESHOLDS_DINAJPUR_2024';
  IF v_src IS NULL THEN
    RAISE NOTICE 'source not registered; nothing to undo';
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.crop_stage_master
              WHERE ndvi_band_source_id = v_src AND id NOT IN ('4fd57cd4-750d-43da-aaf3-b0ce8d97456e'::uuid, 'a3c45af3-51eb-422f-b00e-ca4c13b2c576'::uuid, '728cbfee-d207-4eef-9494-70faaf2b9ff4'::uuid)) THEN
    RAISE EXCEPTION 'other band rows link this source; undo them first. Nothing changed.';
  END IF;

  -- Put the three bands back to their earlier values and remove the link, only where this change set them.
  UPDATE public.crop_stage_master m
     SET expected_ndvi_min   = v.old_min,
         expected_ndvi_max   = v.old_max,
         ndvi_band_source_id = NULL
    FROM (VALUES
      ('4fd57cd4-750d-43da-aaf3-b0ce8d97456e'::uuid, 0.15::numeric, 0.30::numeric, 0.14::numeric, 0.34::numeric),
      ('a3c45af3-51eb-422f-b00e-ca4c13b2c576'::uuid, 0.65::numeric, 0.88::numeric, 0.48::numeric, 0.79::numeric),
      ('728cbfee-d207-4eef-9494-70faaf2b9ff4'::uuid, 0.60::numeric, 0.85::numeric, 0.45::numeric, 0.82::numeric)
    ) AS v(id, old_min, old_max, new_min, new_max)
   WHERE m.id = v.id
     AND m.ndvi_band_source_id = v_src
     AND m.expected_ndvi_min = v.new_min
     AND m.expected_ndvi_max = v.new_max;
  GET DIAGNOSTICS v_n = ROW_COUNT;

  -- Keep the source row (no delete); mark it inactive.
  UPDATE public.knowledge_sources SET is_active = false WHERE id = v_src;
  RAISE NOTICE 'restored % band rows; source marked inactive (row kept)', v_n;
END
$rb$;$m02$;
  SELECT md5(string_agg((to_jsonb(m) - 'updated_at')::text, '|' ORDER BY m.id)) INTO v_csm_all_after_rb FROM public.crop_stage_master m;
  SELECT count(*) FILTER (WHERE is_active) INTO v_ks_active_after_rb FROM public.knowledge_sources;

  RAISE EXCEPTION E'DRYRUN 20261208170500_crop_stage_ndvi_band_sources_batch1 (rolled back, nothing kept)\n'
    '1. other crop_stage_master rows unchanged: %\n'
    '2. targets after: %\n'
    '3. rows with a band source after: % (expected 3)\n'
    '4. new source: code=% tier=% type=% active=% year=% url=%; knowledge_sources rows % -> %\n'
    '5. stage clock on every land with an active crop cycle unchanged today: %\n'
    '6. band of each target stage for matching lands, with its earliest start date (before -> after): %\n'
    '7. views that changed: %\n'
    '8. second run: linked rows % (same), knowledge_sources rows % (same)\n'
    '9. rollback: all crop_stage_master rows back as before: %; active sources % -> % (row kept, inactive)',
    (v_csm_other_before = v_csm_other_after), v_targets, v_linked,
    v_src.source_code, v_src.authority_tier, v_src.source_type, v_src.is_active, v_src.publication_year, v_src.url,
    v_ks_rows_before, v_ks_rows_after,
    (v_phen_before = v_phen_after), v_future_txt, v_changed_views,
    v_linked_2, v_ks_rows_2,
    (v_csm_all_before = v_csm_all_after_rb), v_ks_active_before, v_ks_active_after_rb;
END
$dryrun$;
