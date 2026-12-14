-- 2026-12-08 — Crop-context truth layer, step 3b: first published NDVI band sources (batch 1).
-- STATUS: STAGED, NOT APPLIED. Apply only after the owner approves.
-- REPO: kisanshaktiai/kisanshakti-ai-v1 (farmer app). Needs step 3 (20261208164546) applied.
-- Check first: PRECHECK_20261208170500_crop_stage_ndvi_band_sources_batch1.sql (every row ok = true).
-- Dry run: DRYRUN_20261208170500_crop_stage_ndvi_band_sources_batch1.sql (ends with RAISE EXCEPTION 'DRYRUN ...', so nothing is kept).
-- Precheck on live data, 2026-12-08 22:36 IST: all 6 rows ok (step 3 column present; the 3 target rows hold 0.15-0.30, 0.65-0.88, 0.60-0.85 with no source; code not registered; no variety profile NDVI override; no NDVI transition trigger copies; no band linked yet).
-- Dry run on live data:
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
--
-- What it does (one change)
--   1. Adds one knowledge_sources row, code S2_WHEAT_NDVI_STAGE_THRESHOLDS_DINAJPUR_2024: a peer-reviewed
--      2024 Sentinel-2 study of wheat in Dinajpur, Bangladesh (doi:10.1007/s44279-024-00069-4), authority tier 3.
--      No author name is stored.
--   2. Sets the NDVI band of three crop_stage_master rows to the published values and links them to that source:
--        row 4fd57cd4 (wheat, direct seeded, SEEDLING, days 10-17):  0.15-0.30 -> 0.14-0.34  (published: seedling, 10 DAS)
--        row a3c45af3 (wheat, direct seeded, BOOTING, days 70-84):   0.65-0.88 -> 0.48-0.79  (published: booting, 66 DAS)
--        row 728cbfee (wheat, direct seeded, FLOWERING, days 95-104): 0.60-0.85 -> 0.45-0.82 (published: flowering, 81 DAS)
--      No stage window, stage code or other column changes. Every other band stays as it is, with no source.
--
-- Agronomy check (2026-12-08, against the paper's Table 4 and Table 1):
--   The published values are the 10th to 90th percentile of 12 farmer fields on one date per stage, read with a field
--   spectroradiometer and scaled to Sentinel-2 by a regression for that date. Matched by stage name, because the
--   published crop was about 120 days long and the rows here use a longer calendar.
--   Used: seedling, booting, flowering (stages short or near the NDVI plateau, so one date stands for the stage).
--   Not used: tillering (36 DAS), grain development (91 DAS), physiological maturity (106 DAS): NDVI rises fast through
--   tillering and falls fast through late grain filling and maturity, so a one-date range would wrongly mark normal
--   fields early or late in those stages. Germination, CRI, jointing, heading and harvest have no published value.
--   10th-90th percentile means about one normal field in five falls outside the band by design; a reading just
--   outside it is not by itself a problem.
--
-- What it can affect (check these for wheat lands in the seedling, booting or flowering stage):
--   - Farmer app: Field Sky card (src/hooks/useFieldSky.ts reads the band and shows below / within / above).
--   - Farmer app: land chat context (useLandChatContext -> resolve_crop_phenology_for_land) and the AI chat answers
--     that use the expected NDVI range.
--   - Database: build_land_farm_state (ndvi_vs_expected below / within / above), ndvi_stage_anomaly (z-score),
--     compute_land_yield_estimate (canopy shortfall against the band minimum; weekly cron yield-estimates-weekly and
--     refresh_my_yield_estimate -> Farm Analytics yield).
--   - SaaS admin: the Knowledge Sources list shows one more source.
--   Today no land with an active crop cycle is in one of these three stages (the one wheat land is at day 8,
--   germination), so nothing shown to a farmer changes on the day it is applied. That land reaches the seedling
--   stage on 2026-12-10 and will then be checked against 0.14-0.34 instead of 0.15-0.30.
--   Not changed: the hard-coded ranges in supabase/functions/ai-agriculture-chat/agents/crop-stage-advisor.ts
--   (a separate copy, to be moved onto this table in a later step).
--
-- Undo: ROLLBACK_20261208170500_crop_stage_ndvi_band_sources_batch1.sql (puts the three bands back, removes the links, marks the source inactive;
--   deletes nothing).
-- Idempotent: a re-run matches rows already in the new state and reactivates the same source row.

DO $mig$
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
$mig$;
