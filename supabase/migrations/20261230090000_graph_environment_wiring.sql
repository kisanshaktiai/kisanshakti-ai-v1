-- ════════════════════════════════════════════════════════════════════════
-- GRAPH ENVIRONMENT WIRING — the land's own weather, soil water and greenness
-- reach the cause graph.
--
-- Why: of 100 WEATHER / SOIL rows in hypothesis_conditions, 99 use an old
-- shape that decision/land-environment.ts cannot read (no stat, no window,
-- no role, no source), so the land's weather and soil never moved a
-- diagnosis. disease_risk_model already holds 90 published ICAR threshold
-- sets that the graph was never linked to.
--
-- What this file does (nothing is deleted, nothing is retired):
--   1. knowledge_sources row for the threshold set.
--   2. disease_risk_model.hypothesis_id — the missing relationship, filled
--      for 86 of the 90 active models.
--   3. New structured WEATHER rows for those causes, generated from the
--      model's own temperature, humidity, leaf-wetness and rain numbers.
--      Every row is role "rank": it can raise or lower a cause's
--      confidence, it never eliminates one.
--   4. A small set of rows typed from printed Indian sources (TNAU Agritech
--      crop protection pages, MPKV Krishi Darshani 2026, PAU) for causes the
--      model table does not cover, and water-stress rows that read the
--      land's own water balance.
--   5. weather_field_master rows for the structured field names.
--   6. system_config: soil sources that count as measured, window policy,
--      and the farmer-facing "what this land shows" sentences.
--
-- Affects: every diagnosis answer on a land that has weather or soil data —
-- the confidence of a cause can now move by up to the configured cap
-- (0.15), and the answer gains a short "this land shows" block.
-- Safe to run twice. Read-only check at the end.
-- ════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── 1. source row ───────────────────────────────────────────────────────
INSERT INTO knowledge_sources (source_code, title, publisher, source_type, authority_tier, url, accessed_on, currency_checked_on, is_active)
VALUES ('ICAR_DISEASE_RISK_MODEL_THRESHOLDS',
        'Crop disease weather thresholds held in disease_risk_model; every row names its own ICAR institute / SAU citation in disease_risk_model.scientific_source',
        'ICAR institutes and State Agricultural Universities (per row)', 'icar_institute', 2,
        NULL, CURRENT_DATE, CURRENT_DATE, true)
ON CONFLICT (source_code) DO NOTHING;

-- ── 2. the missing relationship: risk model → cause node ────────────────
ALTER TABLE disease_risk_model ADD COLUMN IF NOT EXISTS hypothesis_id text;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'disease_risk_model_hypothesis_fk') THEN
    ALTER TABLE disease_risk_model
      ADD CONSTRAINT disease_risk_model_hypothesis_fk
      FOREIGN KEY (hypothesis_id) REFERENCES hypothesis_master(hypothesis_id);
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_disease_risk_model_hypothesis ON disease_risk_model(hypothesis_id);

UPDATE disease_risk_model d SET hypothesis_id = m.hyp, updated_at = now()
FROM (VALUES
  ('BRINJAL_ALTERNARIA','HYP_BRINJAL_ALTERNARIA_001'),
  ('BRINJAL_BACTERIAL_WILT','HYP_BRINJAL_BACTERIAL_WILT_001'),
  ('BRINJAL_CERCOSPORA','HYP_BRINJAL_CERCOSPORA_001'),
  ('BRINJAL_DAMPING_OFF','HYP_BRINJAL_DAMPING_OFF_001'),
  ('BRINJAL_LEAF_CURL_VIRUS','HYP_BRINJAL_LEAF_CURL_VIRUS_001'),
  ('BRINJAL_LITTLE_LEAF','HYP_BRINJAL_LITTLE_LEAF_001'),
  ('BRINJAL_PHOMOPSIS','HYP_BRINJAL_PHOMOPSIS_001'),
  ('BRINJAL_POWDERY_MILDEW','HYP_BRINJAL_POWDERY_MILDEW_001'),
  ('CHILI_DR_ANTHRACNOSE','HYP_CHILI_ANTHRACNOSE_001'),
  ('CHILI_DR_BACTERIAL_LEAF_SPOT','HYP_CHILI_BACTERIAL_LEAF_SPOT_001'),
  ('CHILI_DR_CERCOSPORA','HYP_CHILI_CERCOSPORA_LEAF_SPOT_001'),
  ('CHILI_DR_CHOANEPHORA','HYP_CHILI_CHOANEPHORA_BLIGHT_001'),
  ('CHILI_DR_DAMPING_OFF','HYP_CHILI_DAMPING_OFF_001'),
  ('CHILI_DR_LEAF_CURL_VIRUS','HYP_CHILI_CHILI_LEAF_CURL_VIRUS_001'),
  ('CHILI_DR_PHYTOPHTHORA','HYP_CHILI_PHYTOPHTHORA_BLIGHT_001'),
  ('CHILI_DR_POWDERY_MILDEW','HYP_CHILI_POWDERY_MILDEW_001'),
  ('CT_BACTERIAL_BLIGHT','CT_BACTERIAL_BLIGHT'),
  ('CT_BOLL_ROT_RISK','CT_BOLL_ROT'),
  ('CT_CLCuV','CT_CLCUV'),
  ('CT_FUSARIUM_RISK','CT_WILT'),
  ('CT_GREY_MILDEW','CT_GREY_MILDEW_HYP'),
  ('MAIZE_BLSB','HYP_MAIZE_BLSB_001'),
  ('MAIZE_DOWNY_MILDEW','HYP_MAIZE_DOWNY_MILDEW_001'),
  ('MAIZE_EAR_ROT','HYP_MAIZE_EAR_ROT_001'),
  ('MAIZE_MLB','HYP_MAIZE_MLB_001'),
  ('MAIZE_RUST','HYP_MAIZE_RUST_001'),
  ('MAIZE_STALK_ROT','HYP_MAIZE_STALK_ROT_001'),
  ('MAIZE_TLB','HYP_MAIZE_TLB_001'),
  ('ONION_BASAL_ROT','HYP_ONION_BASAL_ROT_001'),
  ('ONION_BLACK_MOLD','HYP_ONION_BLACK_MOLD_001'),
  ('ONION_DOWNY_MILDEW','HYP_ONION_DOWNY_MILDEW_001'),
  ('ONION_IYSV','HYP_ONION_IYSV_001'),
  ('ONION_NECK_ROT','HYP_ONION_NECK_ROT_001'),
  ('ONION_PURPLE_BLOTCH','HYP_ONION_PURPLE_BLOTCH_001'),
  ('ONION_STEMPHYLIUM','HYP_ONION_STEMPHYLIUM_001'),
  ('ONION_WHITE_ROT','HYP_ONION_WHITE_ROT_001'),
  ('POTATO_BLACK_LEG_DIS','HYP_POTATO_BLACK_LEG_001'),
  ('POTATO_BLACK_SCURF','HYP_POTATO_BLACK_SCURF_001'),
  ('POTATO_BROWN_ROT','HYP_POTATO_BROWN_ROT_001'),
  ('POTATO_COMMON_SCAB','HYP_POTATO_COMMON_SCAB_001'),
  ('POTATO_EARLY_BLIGHT','HYP_POTATO_EARLY_BLIGHT_001'),
  ('POTATO_LATE_BLIGHT','HYP_POTATO_LATE_BLIGHT_001'),
  ('POTATO_PLRV','HYP_POTATO_PLRV_001'),
  ('POTATO_PVY','HYP_POTATO_PVY_001'),
  ('RC_BLAST','HYP_RICE_LEAF_BLAST_001'),
  ('RC_BLB','HYP_RICE_BLB_001'),
  ('RC_BROWN_SPOT','HYP_RICE_BROWN_SPOT_001'),
  ('RC_FALSE_SMUT','HYP_RICE_FALSE_SMUT_001'),
  ('RC_NECK_BLAST','HYP_RICE_NECK_BLAST_001'),
  ('RC_SHEATH_BLIGHT','HYP_RICE_SHEATH_BLIGHT_001'),
  ('RC_SHEATH_ROT','HYP_RICE_SHEATH_ROT_001'),
  ('RC_TUNGRO','HYP_RICE_TUNGRO_001'),
  ('SC_GRASSY_SHOOT','SC_GRASSY_SHOOT'),
  ('SC_LEAF_SCALD','SC_LEAF_SCALD'),
  ('SC_POKKAH_BOENG','SC_POKKAH_BOENG'),
  ('SC_RED_ROT','SC_RED_ROT'),
  ('SC_SETT_ROT','SC_PINEAPPLE_DISEASE'),
  ('SC_SMUT','SC_SMUT'),
  ('SC_WILT','SC_WILT'),
  ('SC_YELLOW_LEAF_DISEASE','SC_YELLOW_LEAF_DISEASE'),
  ('SOYBEAN_AERIAL_BLIGHT','HYP_SOYBEAN_AERIAL_BLIGHT_001'),
  ('SOYBEAN_ANTHRACNOSE','HYP_SOYBEAN_ANTHRACNOSE_001'),
  ('SOYBEAN_BACTERIAL_PUSTULE','HYP_SOYBEAN_BACTERIAL_PUSTULE_001'),
  ('SOYBEAN_CHARCOAL_ROT','HYP_SOYBEAN_CHARCOAL_ROT_001'),
  ('SOYBEAN_COLLAR_ROT','HYP_SOYBEAN_COLLAR_ROT_001'),
  ('SOYBEAN_POD_BLIGHT','HYP_SOYBEAN_POD_BLIGHT_001'),
  ('SOYBEAN_RUST','HYP_SOYBEAN_RUST_001'),
  ('SOYBEAN_YMV','HYP_SOYBEAN_YMV_001'),
  ('TOMATO_BACTERIAL_SPOT','HYP_TOMATO_BACTERIAL_SPOT_001'),
  ('TOMATO_BUCKEYE_ROT','HYP_TOMATO_BUCKEYE_001'),
  ('TOMATO_BW','HYP_TOMATO_BW_001'),
  ('TOMATO_DAMPING_OFF','HYP_TOMATO_DAMPING_OFF_001'),
  ('TOMATO_EARLY_BLIGHT','HYP_TOMATO_EARLY_BLIGHT_001'),
  ('TOMATO_FUSARIUM_WILT','HYP_TOMATO_FUSARIUM_001'),
  ('TOMATO_LATE_BLIGHT','HYP_TOMATO_LATE_BLIGHT_001'),
  ('TOMATO_PM','HYP_TOMATO_PM_001'),
  ('TOMATO_SEPTORIA','HYP_TOMATO_SEPTORIA_001'),
  ('TOMATO_TOLCV','HYP_TOMATO_TOLCV_001'),
  ('WH_ALTERNARIA','WH_LEAF_BLIGHT_ALTERNARIA'),
  ('WH_FHB','WH_HEAD_BLIGHT_FUSARIUM'),
  ('WH_KARNAL_BUNT','WH_KARNAL_BUNT'),
  ('WH_LEAF_RUST','WH_BROWN_RUST'),
  ('WH_LOOSE_SMUT','WH_LOOSE_SMUT'),
  ('WH_POWDERY_MILDEW','WH_POWDERY_MILDEW'),
  ('WH_SPOT_BLOTCH','WH_SPOT_BLOTCH'),
  ('WH_STEM_RUST','WH_BLACK_RUST'),
  ('WH_YELLOW_RUST','WH_YELLOW_RUST')
) AS m(code, hyp)
WHERE d.disease_code = m.code
  AND EXISTS (SELECT 1 FROM hypothesis_master h WHERE h.hypothesis_id = m.hyp)
  AND d.hypothesis_id IS DISTINCT FROM m.hyp;

-- ── 3. structured WEATHER rows generated from the linked risk models ────
-- Window: the last 7 days of this land's own record. Role: rank only.
WITH src AS (SELECT id FROM knowledge_sources WHERE source_code = 'ICAR_DISEASE_RISK_MODEL_THRESHOLDS'),
gen AS (
  SELECT d.hypothesis_id, x.key, x.op, x.val
  FROM disease_risk_model d, src,
  LATERAL (VALUES
    ('tmean_c_window7', 'BETWEEN', CASE WHEN d.temp_min IS NOT NULL AND d.temp_max IS NOT NULL THEN
        jsonb_build_object('field','tmean_c','stat','mean','window_days',7,'value',d.temp_min,'value_max',d.temp_max,
                           'role','rank','source_id',src.id::text,'basis','disease_risk_model.'||d.disease_code) END),
    ('rh_pct_window7', 'GTE', CASE WHEN d.humidity_min IS NOT NULL AND d.humidity_min > 0 THEN
        jsonb_build_object('field','rh_pct','stat','mean','window_days',7,'value',d.humidity_min,
                           'role','rank','source_id',src.id::text,'basis','disease_risk_model.'||d.disease_code) END),
    ('leaf_wet_h_window7', 'GTE', CASE WHEN d.leaf_wetness_hours_min IS NOT NULL AND d.leaf_wetness_hours_min > 0 THEN
        jsonb_build_object('field','leaf_wet_h','stat','max','window_days',7,'value',d.leaf_wetness_hours_min,
                           'role','rank','source_id',src.id::text,'basis','disease_risk_model.'||d.disease_code) END),
    ('rain_mm_window7', 'GTE', CASE WHEN d.rain_mm_min IS NOT NULL AND d.rain_mm_min > 0 THEN
        jsonb_build_object('field','rain_mm','stat','sum','window_days',7,'value',d.rain_mm_min,
                           'role','rank','source_id',src.id::text,'basis','disease_risk_model.'||d.disease_code) END)
  ) AS x(key, op, val)
  WHERE d.is_active AND d.hypothesis_id IS NOT NULL AND x.val IS NOT NULL
)
INSERT INTO hypothesis_conditions (hypothesis_id, condition_type, condition_key, operator, value_json, is_required, is_discriminator, weight)
SELECT g.hypothesis_id, 'WEATHER', g.key, g.op, g.val, false, false, 1.0
FROM gen g
WHERE NOT EXISTS (
  SELECT 1 FROM hypothesis_conditions c
  WHERE c.hypothesis_id = g.hypothesis_id AND c.condition_type = 'WEATHER' AND c.condition_key = g.key
)
ON CONFLICT DO NOTHING;

-- ── 4. rows typed from printed sources, for causes the model table misses ─
-- and for water stress read from this land's own water balance.
WITH s AS (
  SELECT
    (SELECT id::text FROM knowledge_sources WHERE source_code = 'TNAU_AGRITECH_CROP_PROTECTION') tnau,
    (SELECT id::text FROM knowledge_sources WHERE source_code = 'MPKV_KRISHI_DARSHANI_2026')     mpkv,
    (SELECT id::text FROM knowledge_sources WHERE source_code = 'PAU_POP_KHARIF_2026')           pau
),
rows AS (
  SELECT * FROM (VALUES
    -- TNAU Agritech, "Favourable conditions" printed on the crop protection pages
    ('HYP_BLACK_GRAM_ANTHRACNOSE_001','tmean_c_window7','BETWEEN','tnau','tmean_c','mean',7,15,20,
       'TNAU crop_protection black_gram_disease/blackgram_d1.html: Temperature 15-20 C'),
    ('HYP_BLACK_GRAM_ANTHRACNOSE_001','rh_pct_window7','GTE','tnau','rh_pct','mean',7,90,NULL,
       'TNAU blackgram_d1.html: Relative humidity above 90 per cent'),
    ('HYP_BLACK_GRAM_ROOT_ROT_001','tmax_c_window7','GTE','tnau','tmax_c','mean',7,30,NULL,
       'TNAU blackgram_d5.html: Day temperature 30 C and above'),
    ('CT_VERTICILLIUM_WILT','tmean_c_window7','BETWEEN','tnau','tmean_c','mean',7,15,20,
       'TNAU cotton_diseases/cotton_d2.html: Low temperature of 15-20 C'),
    ('HYP_GROUNDNUT_LEAF_SPOT_001','tmean_c_window7','BETWEEN','pau','tmean_c','mean',7,25,30,
       'PAU Package of Practices Kharif 2026, printed p100: tikka develops rapidly at 25-30 C with high relative humidity'),
    ('HYP_TOMATO_HEAT_001','tmax_c_window7','GT','mpkv','tmax_c','mean',7,32,NULL,
       'MPKV Krishi Darshani 2026, printed p169: above 32 C fruit setting suffers'),
    -- water stress from the land water balance (depletion_ratio = root depletion / readily available water)
    ('SC_DROUGHT_STRESS','depletion_ratio_window3','GTE','mpkv','depletion_ratio','max',3,1,NULL,
       'MPKV Krishi Darshani 2026, printed p99: sugarcane measures for the crop under water stress'),
    ('HYP_SOYBEAN_DROUGHT_001','depletion_ratio_window3','GTE','mpkv','depletion_ratio','max',3,1,NULL,
       'MPKV Krishi Darshani 2026, printed p74: irrigate if a dry spell puts soybean under water stress'),
    ('HYP_SOYBEAN_CHARCOAL_ROT_001','depletion_ratio_window7','GTE','mpkv','depletion_ratio','max',7,1,NULL,
       'MPKV Krishi Darshani 2026, printed p76: charcoal rot spreads in hot weather when soil moisture is very low'),
    ('HYP_SOYBEAN_THRIPS_001','depletion_ratio_window7','GTE','mpkv','depletion_ratio','max',7,1,NULL,
       'MPKV Krishi Darshani 2026, printed p74: sucking pests increase after a long dry spell or under water stress'),
    ('HYP_SOYBEAN_WHITEFLY_001','depletion_ratio_window7','GTE','mpkv','depletion_ratio','max',7,1,NULL,
       'MPKV Krishi Darshani 2026, printed p74: sucking pests increase after a long dry spell or under water stress'),
    ('HYP_JOWAR_CHARCOAL_ROT_001','depletion_ratio_window7','GTE','mpkv','depletion_ratio','max',7,1,NULL,
       'MPKV Krishi Darshani 2026, printed p42: charcoal rot of rabi jowar is favoured by low soil water and high temperature'),
    ('HYP_GROUNDNUT_MOISTURE_STRESS_001','depletion_ratio_window3','GTE','mpkv','depletion_ratio','max',3,1,NULL,
       'MPKV Krishi Darshani 2026, printed p71: let no water stress come at pegging and pod filling')
  ) AS t(hyp, key, op, src, field, stat, win, val, val_max, basis)
)
INSERT INTO hypothesis_conditions (hypothesis_id, condition_type, condition_key, operator, value_json, is_required, is_discriminator, weight)
SELECT r.hyp, 'WEATHER', r.key, r.op,
       jsonb_strip_nulls(jsonb_build_object(
         'field', r.field, 'stat', r.stat, 'window_days', r.win, 'value', r.val, 'value_max', r.val_max,
         'role', 'rank', 'basis', r.basis,
         'source_id', CASE r.src WHEN 'tnau' THEN s.tnau WHEN 'mpkv' THEN s.mpkv ELSE s.pau END)),
       false, false, 1.0
FROM rows r, s
WHERE EXISTS (SELECT 1 FROM hypothesis_master h WHERE h.hypothesis_id = r.hyp AND h.is_active)
  AND (CASE r.src WHEN 'tnau' THEN s.tnau WHEN 'mpkv' THEN s.mpkv ELSE s.pau END) IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM hypothesis_conditions c
                  WHERE c.hypothesis_id = r.hyp AND c.condition_type = 'WEATHER' AND c.condition_key = r.key)
ON CONFLICT DO NOTHING;

-- ── 5. field names the structured rows use ──────────────────────────────
INSERT INTO weather_field_master (field_code, unit, description, supplied_by, is_active) VALUES
  ('tmax_c','celsius','Day maximum temperature of this land (land_gdd_daily, else the weather cell''s measured day maximum)','land_gdd_daily.tmax_c',true),
  ('tmin_c','celsius','Day minimum temperature of this land','land_gdd_daily.tmin_c',true),
  ('tmean_c','celsius','Day mean temperature of this land','land_weather_state.temperature_c',true),
  ('rh_pct','percent','Relative humidity of this land','land_weather_state.humidity_percent',true),
  ('rain_mm','mm','Rain of the day on this land','land_weather_state.rain_24h_mm',true),
  ('wind_kmh','kmph','Wind speed on this land','land_weather_state.wind_speed_kmh',true),
  ('leaf_wet_h','h','Hours the leaves stayed wet','land_weather_state.lwd_est_hours',true),
  ('depletion_ratio','ratio','Root-zone depletion divided by readily available water; 1 or more means the crop is under water stress','land_weather_state.root_depletion_mm / raw_mm',true)
ON CONFLICT (field_code) DO NOTHING;

-- ── 6. settings ─────────────────────────────────────────────────────────
INSERT INTO system_config (config_key, config_value, description) VALUES
  ('environment_soil_measured_sources', '["soil_test","lab","laboratory","shc","soil_health_card","manual_test"]'::jsonb,
   'soil_health.source values that count as a measured soil test; any other source is treated as an estimate and can only rank, never rule out'),
  ('environment_window_policy', '{"min_coverage":0.8,"max_age_days":2}'::jsonb,
   'A weather window is used only when at least this share of its days is recorded and the newest day is no older than max_age_days'),
  ('land_evidence_texts', '{
    "mr": {"title":"या जमिनीची माहिती:","stage":"पीक {days} दिवसांचे, {stage} अवस्थेत.","stage_only":"पीक {stage} अवस्थेत.",
      "weather":"मागील {days} दिवसांत {values}.","tmean":"सरासरी तापमान {v} अंश","trange":"किमान {min} ते कमाल {max} अंश",
      "rh":"सरासरी आर्द्रता {v} टक्के","rain":"पाऊस {v} मिमी",
      "fit":"हे हवामान {cause} ला पोषक आहे.","unfit":"हे हवामान {cause} ला पोषक नाही.","partly":"हे हवामान {cause} ला अंशतः पोषक आहे.",
      "dry":"जमिनीतील ओलावा कमी आहे, पिकावर पाण्याचा ताण आहे.","moist":"जमिनीत पुरेसा ओलावा आहे.",
      "greenness":"उपग्रह हिरवेपणा निर्देशांक {value} ({date})."},
    "hi": {"title":"इस खेत की जानकारी:","stage":"फसल {days} दिन की, {stage} अवस्था में.","stage_only":"फसल {stage} अवस्था में.",
      "weather":"पिछले {days} दिनों में {values}.","tmean":"औसत तापमान {v} डिग्री","trange":"न्यूनतम {min} से अधिकतम {max} डिग्री",
      "rh":"औसत नमी {v} प्रतिशत","rain":"वर्षा {v} मिमी",
      "fit":"यह मौसम {cause} के लिए अनुकूल है.","unfit":"यह मौसम {cause} के लिए अनुकूल नहीं है.","partly":"यह मौसम {cause} के लिए आंशिक रूप से अनुकूल है.",
      "dry":"मिट्टी में नमी कम है, फसल पर पानी का तनाव है.","moist":"मिट्टी में पर्याप्त नमी है.",
      "greenness":"उपग्रह हरापन सूचकांक {value} ({date})."},
    "en": {"title":"What this land shows:","stage":"Crop is {days} days old, in {stage} stage.","stage_only":"Crop is in {stage} stage.",
      "weather":"In the last {days} days {values}.","tmean":"mean temperature {v} degrees","trange":"minimum {min} to maximum {max} degrees",
      "rh":"mean humidity {v} percent","rain":"rain {v} mm",
      "fit":"This weather suits {cause}.","unfit":"This weather does not suit {cause}.","partly":"This weather partly suits {cause}.",
      "dry":"Soil moisture is low, the crop is under water stress.","moist":"The soil has enough moisture.",
      "greenness":"Satellite greenness index {value} ({date})."}
  }'::jsonb,
   'Sentences for the short "what this land shows" block placed under a confirmed cause (decision/land-evidence.ts). No AI text.')
ON CONFLICT (config_key) DO UPDATE SET config_value = EXCLUDED.config_value, description = EXCLUDED.description, updated_at = now();

COMMIT;

-- ── read-only check ─────────────────────────────────────────────────────
SELECT 'risk models linked to a cause'                AS check, count(*)::text AS value FROM disease_risk_model WHERE is_active AND hypothesis_id IS NOT NULL
UNION ALL SELECT 'risk models still unlinked',              count(*)::text FROM disease_risk_model WHERE is_active AND hypothesis_id IS NULL
UNION ALL SELECT 'structured WEATHER rows the graph reads', count(*)::text FROM hypothesis_conditions WHERE condition_type IN ('WEATHER','SOIL') AND value_json ? 'role' AND value_json ? 'source_id' AND value_json ? 'stat'
UNION ALL SELECT 'old-shape WEATHER/SOIL rows left as they are', count(*)::text FROM hypothesis_conditions WHERE condition_type IN ('WEATHER','SOIL') AND NOT (value_json ? 'role')
UNION ALL SELECT 'causes with at least one structured row', count(DISTINCT hypothesis_id)::text FROM hypothesis_conditions WHERE condition_type IN ('WEATHER','SOIL') AND value_json ? 'role'
UNION ALL SELECT 'structured rows whose source is missing', count(*)::text FROM hypothesis_conditions c WHERE c.condition_type IN ('WEATHER','SOIL') AND c.value_json ? 'source_id'
  AND NOT EXISTS (SELECT 1 FROM knowledge_sources k WHERE k.id::text = c.value_json->>'source_id')
UNION ALL SELECT 'settings present', count(*)::text FROM system_config WHERE config_key IN ('environment_soil_measured_sources','environment_window_policy','land_evidence_texts')
UNION ALL SELECT 'weather field names present', count(*)::text FROM weather_field_master WHERE field_code IN ('tmax_c','tmin_c','tmean_c','rh_pct','rain_mm','wind_kmh','leaf_wet_h','depletion_ratio');
