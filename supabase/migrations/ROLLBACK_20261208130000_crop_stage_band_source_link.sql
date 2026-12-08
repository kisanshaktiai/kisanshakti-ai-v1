-- ═══════════════════════════════════════════════════════════════════════════
-- ROLLBACK for STAGED_20261208130000_crop_stage_band_source_link.sql — run ONLY if step 3 must be undone.
-- REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)
-- Refuses to run if any band row already links a source (that link would be lost). Drops only the column this
-- step added; its foreign key goes with it.
-- ═══════════════════════════════════════════════════════════════════════════

DO $guard$
DECLARE v_n integer;
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'crop_stage_master' AND column_name = 'ndvi_band_source_id') THEN
    EXECUTE 'SELECT count(*) FROM public.crop_stage_master WHERE ndvi_band_source_id IS NOT NULL' INTO v_n;
    IF v_n > 0 THEN
      RAISE EXCEPTION 'ROLLBACK refused: % crop_stage_master rows link a band source. Clear those links in a reviewed change first.', v_n;
    END IF;
  END IF;
END
$guard$;

ALTER TABLE public.crop_stage_master DROP COLUMN IF EXISTS ndvi_band_source_id;
