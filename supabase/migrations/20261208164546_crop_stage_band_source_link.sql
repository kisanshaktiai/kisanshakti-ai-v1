-- 2026-12-08 — Crop-context truth layer, step 3: each NDVI band row in crop_stage_master can name its source.
-- STATUS: APPLIED to the shared project on 2026-12-08 22:15 IST, after owner approval (migration version 20261208164546).
--   Precheck before apply: all 5 rows ok. Verified after apply: column ndvi_band_source_id is uuid and nullable;
--   foreign key crop_stage_master_ndvi_band_source_id_fkey to knowledge_sources(id); comment set; 254 rows,
--   0 with a band source; v_ndvi_stage_coverage 58 rows and v_stage_vocab_drift 227 rows (same as before);
--   all 7 lands with an active crop cycle still resolve a stage.
-- REPO: kisanshaktiai/kisanshakti-ai-v1 (farmer app). Independent of steps 1a-1c.
-- Check first: PRECHECK_20261208164546_crop_stage_band_source_link.sql (every row ok = true).
-- Dry run: DRYRUN_20261208164546_crop_stage_band_source_link.sql (ends with RAISE EXCEPTION 'DRYRUN ...', so nothing is kept).
--
-- What it does
--   Adds one empty column, crop_stage_master.ndvi_band_source_id, a link to knowledge_sources, the same way
--   crop_stage_master.yield_sensitivity_source_id already links the yield-response values. No row gets a value:
--   no band value, stage window or source changes. A band's source is filled later, only from a source the
--   owner gives, in its own reviewed change.
--
-- Why it cannot break a working reader (checked on 2026-12-08 against the live database and the current
--   branches: farmer app living-farm-ui 5900de0, Tenant Portal local-update-1208 d4773f7, SaaS admin main
--   916d9d0, NDVI pipeline main ecfa6ca):
--   - Every app and edge-function read of crop_stage_master names its columns; none selects *, none embeds
--     knowledge_sources through crop_stage_master. Tenant Portal, SaaS admin and the NDVI pipeline do not
--     read crop_stage_master at all.
--   - No database function uses the table's row type, writes the table, or inserts without a column list.
--     The functions that read csm.* into a variable use record variables (resolve_crop_phenology,
--     crop_cycle_close_plan's own column list), so an extra column is ignored.
--   - 15 views read the table; a view keeps the column list it was created with, so it does not change.
--   - The table's three triggers fire only on its own updates; RLS stays on with the one read policy.
--   - knowledge_sources: no code in any repo deletes or updates its rows, so the new foreign key cannot block
--     a working flow.
-- No crop name, language word or agronomic value is in this file.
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
--
-- Undo: ROLLBACK_20261208164546_crop_stage_band_source_link.sql (drops the column only while no row links a source, so no data is lost).
-- Idempotent: ADD COLUMN IF NOT EXISTS; COMMENT replaces itself.

ALTER TABLE public.crop_stage_master
  ADD COLUMN IF NOT EXISTS ndvi_band_source_id uuid REFERENCES public.knowledge_sources(id);

COMMENT ON COLUMN public.crop_stage_master.ndvi_band_source_id IS
  'Published source of this row''s expected NDVI band (expected_ndvi_min, expected_ndvi_max), a knowledge_sources row. NULL = the band has no recorded source. Set only from a source the agronomist has checked; never inferred.';
