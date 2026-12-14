-- PRECHECK for 20261208170500_crop_stage_ndvi_band_sources_batch1.sql — read only. Every row must show ok = true before the migration is applied.
-- REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)

WITH t(id, old_min, old_max, new_min, new_max) AS (VALUES
      ('4fd57cd4-750d-43da-aaf3-b0ce8d97456e'::uuid, 0.15::numeric, 0.30::numeric, 0.14::numeric, 0.34::numeric),
      ('a3c45af3-51eb-422f-b00e-ca4c13b2c576'::uuid, 0.65::numeric, 0.88::numeric, 0.48::numeric, 0.79::numeric),
      ('728cbfee-d207-4eef-9494-70faaf2b9ff4'::uuid, 0.60::numeric, 0.85::numeric, 0.45::numeric, 0.82::numeric)
)
SELECT 1 AS n, 'step 3 column crop_stage_master.ndvi_band_source_id exists' AS check_name,
       EXISTS (SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = 'crop_stage_master'
                  AND column_name = 'ndvi_band_source_id') AS ok,
       NULL::text AS detail
UNION ALL
SELECT 2, 'the 3 target rows are active biological stage rows with their checked old band and no source',
       count(*) FILTER (WHERE m.is_active AND m.stage_node_type = 'biological'
                          AND m.expected_ndvi_min = t.old_min AND m.expected_ndvi_max = t.old_max
                          AND m.ndvi_band_source_id IS NULL) = 3,
       string_agg(m.stage_code || ' ' || m.das_min || '-' || m.das_max || ' days: ' ||
                  m.expected_ndvi_min || '-' || m.expected_ndvi_max ||
                  CASE WHEN m.ndvi_band_source_id IS NULL THEN ', no source' ELSE ', HAS a source' END, '; ' ORDER BY m.das_min)
  FROM t LEFT JOIN public.crop_stage_master m ON m.id = t.id
UNION ALL
SELECT 3, 'the source code is not registered yet',
       NOT EXISTS (SELECT 1 FROM public.knowledge_sources WHERE source_code = 'S2_WHEAT_NDVI_STAGE_THRESHOLDS_DINAJPUR_2024'),
       NULL
UNION ALL
SELECT 4, 'no variety profile overrides an NDVI band (so the stage band is what lands get)',
       NOT EXISTS (SELECT 1 FROM public.variety_phenology_profile
                    WHERE expected_ndvi_min IS NOT NULL OR expected_ndvi_max IS NOT NULL),
       NULL
UNION ALL
SELECT 5, 'no stage-transition condition holds a copy of these bands',
       NOT EXISTS (SELECT 1 FROM public.stage_transition_conditions
                    WHERE trigger_type = 'ndvi' AND to_stage_uuid IN ('4fd57cd4-750d-43da-aaf3-b0ce8d97456e'::uuid, 'a3c45af3-51eb-422f-b00e-ca4c13b2c576'::uuid, '728cbfee-d207-4eef-9494-70faaf2b9ff4'::uuid)),
       NULL
UNION ALL
SELECT 6, 'no row links a band source yet (this is the first batch)',
       NOT EXISTS (SELECT 1 FROM public.crop_stage_master WHERE ndvi_band_source_id IS NOT NULL),
       NULL
ORDER BY 1;
