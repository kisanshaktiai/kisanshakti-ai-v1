-- ROLLBACK for 20261208170500_crop_stage_ndvi_band_sources_batch1.sql
-- REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)
-- Puts the three NDVI bands back to their earlier values and removes their source link, only where this change
-- set them. The knowledge_sources row is kept and marked inactive (no delete). Refuses if any other band row
-- links the same source.

DO $rb$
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
$rb$;
