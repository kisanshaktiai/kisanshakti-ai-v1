-- DECISION BRAIN, FILE 2 of 4. Run before the ai-agriculture-chat deploy.
--
-- Why: these pest rules had no treatment limit in their columns, so the brain cannot ask "is the limit reached?" and holds
-- the product back. The limit exists already: in the rule's own approved text, or in public.etl_standards with its ICAR source.
-- What: etl_applicable, etl_threshold and etl_unit are filled for 39 rules. No product, dose or text changes.
-- Source of every value:
--   CHILI_PEST_APHID_001: 10 aphids_per_terminal  <- the limit written in this rule's own instruction text
--   CHILI_PEST_FRUIT_BORER_HELICOVERPA_001: 1 larva per plant OR 5 eggs per metre row  <- the limit written in this rule's own instruction text
--   CHILI_PEST_SPIDER_MITE_001: 10 mites_per_leaf  <- the limit written in this rule's own instruction text
--   CHILI_PEST_SPODOPTERA_001: 1 larva per plant OR 5 egg masses per acre  <- the limit written in this rule's own instruction text
--   CHILI_PEST_THRIPS_PARVISPINUS_001: 3 thrips_per_terminal_or_flower  <- public.etl_standards, pest_code CHILI_ETL_THRIPS_PARVISPINUS
--   CHILI_PEST_THRIPS_TREATMENT_001: 5 thrips_per_leaf  <- the limit written in this rule's own instruction text
--   CHILI_PEST_WHITEFLY_001: 5 adults_per_leaf  <- the limit written in this rule's own instruction text
--   CHILI_PEST_YELLOW_MITE_001: 3 mites_per_leaflet  <- the limit written in this rule's own instruction text
--   COTTON_PBW_SPRAY_DECISION_001: 8 moths per trap per week OR 5% rosetted flowers  <- the limit written in this rule's own instruction text
--   COTTON_PEST_JASSID_TREATMENT_001: 2 nymphs_per_leaf  <- the limit written in this rule's own instruction text
--   MAIZE_PEST_FAW_CHLOR_001: 5% damaged plants before knee height, 20% at knee height and later, 10% at tasselling  <- public.etl_standards, pest_code MAIZE_FAW_EARLY, MAIZE_FAW_LATE, MAIZE_FAW_TASSEL
--   MAIZE_PEST_FAW_SPINETORAM_001: 5% damaged plants before knee height, 20% at knee height and later, 10% at tasselling  <- public.etl_standards, pest_code MAIZE_FAW_EARLY, MAIZE_FAW_LATE, MAIZE_FAW_TASSEL
--   MAIZE_PEST_STEM_BORER_CARTAP_001: 10 percent_plants_dead_heart_or_shot_holes  <- the limit written in this rule's own instruction text
--   MAIZE_PEST_SHOOT_FLY_001: 10 percent_plants_infested  <- public.etl_standards, pest_code MAIZE_SHOOT_FLY
--   PIGEON_PEA_PEST_POD_BORER_INDOXACARB_ETL_001: 1 larvae_per_plant  <- the limit written in this rule's own instruction text
--   RICE_PEST_BPH_DINOTEFURAN_001: 5-10 hoppers_per_hill  <- the limit written in this rule's own instruction text
--   RICE_PEST_BPH_TRIFLUMEZOPYRIM_001: 5-10 hoppers_per_hill  <- the limit written in this rule's own instruction text
--   RICE_PEST_HOPPER_BUPROFEZIN_DRAFT_002: 5-10 hoppers_per_hill  <- the limit written in this rule's own instruction text
--   RICE_PEST_CASEWORM_001: 10 cases_per_sq_metre  <- public.etl_standards, pest_code CASE_WORM
--   RICE_PEST_STEMBORER_LF_CTPR_GR_001: 10% dead hearts  <- public.etl_standards, pest_code STEM_BORER_RICE
--   RICE_PEST_STEMBORER_LF_CTPR_SC_DRAFT_002: 10% dead hearts OR 10% folded leaves  <- dead hearts: owner's decision 2026-12-28, as public.etl_standards STEM_BORER_RICE; leaves: the rule's own text
--   RICE_PEST_WHORL_MAGGOT_001: 25 percent_damaged_leaves  <- the limit written in this rule's own instruction text
--   RICE_PEST_YSB_002: 5 percent_white_earheads  <- the limit written in this rule's own instruction text
--   SC_PEST_ARMYWORM_MGMT_002: 4 larvae per square metre OR 10% leaf damage  <- the limit written in this rule's own instruction text
--   SOYBEAN_PEST_DEFOLIATOR_INDOXACARB_002: 3 larvae_per_metre_row  <- public.etl_standards, pest_code SOYBEAN_SEMILOOPER
--   SOYBEAN_PEST_GIRDLE_CHLOR_001: 8 percent_damaged_plants  <- public.etl_standards, pest_code SOYBEAN_GIRDLE_BEETLE
--   SOYBEAN_PEST_GIRDLE_THIAMET_001: 8 percent_damaged_plants  <- public.etl_standards, pest_code SOYBEAN_GIRDLE_BEETLE
--   SOYBEAN_PEST_POD_BORER_001: 1 larvae_per_metre_row  <- public.etl_standards, pest_code SOYBEAN_HELICOVERPA
--   SOYBEAN_PEST_STEM_FLY_001: 10 percent_plants_dead  <- public.etl_standards, pest_code SOYBEAN_STEM_FLY
--   SOYBEAN_PEST_THRIPS_001: 10 thrips_per_flower  <- public.etl_standards, pest_code SOYBEAN_THRIPS
--   SOYBEAN_PEST_WHITEFLY_THIAMET_001: 5 adults_per_leaf  <- the limit written in this rule's own instruction text
--   TOMATO_PEST_APHID_IMIDA_001: 5 aphids_per_leaf  <- public.etl_standards, pest_code TOMATO_APHID
--   TOMATO_PEST_FRUIT_BORER_CHLOR_001: 1 larva_or_egg_per_plant  <- public.etl_standards, pest_code TOMATO_FRUIT_BORER
--   TOMATO_PEST_LEAFMINER_CYAN_001: 5 mines_per_leaf  <- public.etl_standards, pest_code TOMATO_LEAFMINER
--   TOMATO_PEST_MITE_SPIROMESIFEN_001: 5 mites_per_leaf  <- public.etl_standards, pest_code TOMATO_MITE
--   TOMATO_PEST_THRIPS_FIPRONIL_001: 5 thrips_per_leaf  <- public.etl_standards, pest_code TOMATO_THRIPS
--   TOMATO_PEST_TUTA_CHLOR_001: 4 mines_per_plant  <- public.etl_standards, pest_code TOMATO_TUTA
--   TOMATO_PEST_TUTA_SPINETORAM_001: 4 mines_per_plant  <- public.etl_standards, pest_code TOMATO_TUTA
--   TOMATO_PEST_WHITEFLY_DIAFEN_001: 5 adults_per_leaf  <- public.etl_standards, pest_code TOMATO_WHITEFLY
-- RICE STEM BORER: the all-India rice rules said 5% dead hearts, etl_standards (ICAR-IIRR) says 10%. The owner chose 10% on
-- 28 December 2026. The three all-India rules are changed below. State rules (Punjab, Assam, Jammu and Kashmir) keep the 5%
-- of their own university. The 1 egg mass per square metre limit and the success signs are not changed.
--
-- No DELETE, no DROP. Only empty limits are filled. Safe to run twice. Undo: rule_versions keeps the row from before.
-- Answers affected: pest answers for chilli, cotton, maize, pigeon pea, rice, sugarcane, soybean and tomato.

UPDATE public.decision_rules d
SET etl_applicable = true, etl_threshold = v.etl_threshold, etl_unit = coalesce(v.etl_unit, d.etl_unit)
FROM (VALUES
  ('CHILI_PEST_APHID_001', '10', 'aphids_per_terminal'),
  ('CHILI_PEST_FRUIT_BORER_HELICOVERPA_001', '1 larva per plant OR 5 eggs per metre row', NULL::text),
  ('CHILI_PEST_SPIDER_MITE_001', '10', 'mites_per_leaf'),
  ('CHILI_PEST_SPODOPTERA_001', '1 larva per plant OR 5 egg masses per acre', NULL::text),
  ('CHILI_PEST_THRIPS_PARVISPINUS_001', '3', 'thrips_per_terminal_or_flower'),
  ('CHILI_PEST_THRIPS_TREATMENT_001', '5', 'thrips_per_leaf'),
  ('CHILI_PEST_WHITEFLY_001', '5', 'adults_per_leaf'),
  ('CHILI_PEST_YELLOW_MITE_001', '3', 'mites_per_leaflet'),
  ('COTTON_PBW_SPRAY_DECISION_001', '8 moths per trap per week OR 5% rosetted flowers', NULL::text),
  ('COTTON_PEST_JASSID_TREATMENT_001', '2', 'nymphs_per_leaf'),
  ('MAIZE_PEST_FAW_CHLOR_001', '5% damaged plants before knee height, 20% at knee height and later, 10% at tasselling', NULL::text),
  ('MAIZE_PEST_FAW_SPINETORAM_001', '5% damaged plants before knee height, 20% at knee height and later, 10% at tasselling', NULL::text),
  ('MAIZE_PEST_STEM_BORER_CARTAP_001', '10', 'percent_plants_dead_heart_or_shot_holes'),
  ('MAIZE_PEST_SHOOT_FLY_001', '10', 'percent_plants_infested'),
  ('PIGEON_PEA_PEST_POD_BORER_INDOXACARB_ETL_001', '1', 'larvae_per_plant'),
  ('RICE_PEST_BPH_DINOTEFURAN_001', '5-10', 'hoppers_per_hill'),
  ('RICE_PEST_BPH_TRIFLUMEZOPYRIM_001', '5-10', 'hoppers_per_hill'),
  ('RICE_PEST_HOPPER_BUPROFEZIN_DRAFT_002', '5-10', 'hoppers_per_hill'),
  ('RICE_PEST_CASEWORM_001', '10', 'cases_per_sq_metre'),
  ('RICE_PEST_STEMBORER_LF_CTPR_GR_001', '10% dead hearts', NULL::text),
  ('RICE_PEST_STEMBORER_LF_CTPR_SC_DRAFT_002', '10% dead hearts OR 10% folded leaves', NULL::text),
  ('RICE_PEST_WHORL_MAGGOT_001', '25', 'percent_damaged_leaves'),
  ('RICE_PEST_YSB_002', '5', 'percent_white_earheads'),
  ('SC_PEST_ARMYWORM_MGMT_002', '4 larvae per square metre OR 10% leaf damage', NULL::text),
  ('SOYBEAN_PEST_DEFOLIATOR_INDOXACARB_002', '3', 'larvae_per_metre_row'),
  ('SOYBEAN_PEST_GIRDLE_CHLOR_001', '8', 'percent_damaged_plants'),
  ('SOYBEAN_PEST_GIRDLE_THIAMET_001', '8', 'percent_damaged_plants'),
  ('SOYBEAN_PEST_POD_BORER_001', '1', 'larvae_per_metre_row'),
  ('SOYBEAN_PEST_STEM_FLY_001', '10', 'percent_plants_dead'),
  ('SOYBEAN_PEST_THRIPS_001', '10', 'thrips_per_flower'),
  ('SOYBEAN_PEST_WHITEFLY_THIAMET_001', '5', 'adults_per_leaf'),
  ('TOMATO_PEST_APHID_IMIDA_001', '5', 'aphids_per_leaf'),
  ('TOMATO_PEST_FRUIT_BORER_CHLOR_001', '1', 'larva_or_egg_per_plant'),
  ('TOMATO_PEST_LEAFMINER_CYAN_001', '5', 'mines_per_leaf'),
  ('TOMATO_PEST_MITE_SPIROMESIFEN_001', '5', 'mites_per_leaf'),
  ('TOMATO_PEST_THRIPS_FIPRONIL_001', '5', 'thrips_per_leaf'),
  ('TOMATO_PEST_TUTA_CHLOR_001', '4', 'mines_per_plant'),
  ('TOMATO_PEST_TUTA_SPINETORAM_001', '4', 'mines_per_plant'),
  ('TOMATO_PEST_WHITEFLY_DIAFEN_001', '5', 'adults_per_leaf')
) AS v(rule_id, etl_threshold, etl_unit)
WHERE d.rule_id = v.rule_id AND coalesce(btrim(d.etl_threshold), '') = '';

UPDATE public.decision_rules
SET etl_threshold = '10% dead hearts OR 1 egg mass/m²',
    action_text = replace(action_text, 'dead-heart ≥ 5%', 'dead-heart ≥ 10%'),
    conditions_json = jsonb_set(conditions_json, '{etl_threshold}', '"10% dead heart or 1 egg mass/m2"')
WHERE rule_id = 'RICE_PEST_YSB_001' AND etl_threshold = '5% dead hearts OR 1 egg mass/m²';

UPDATE public.decision_rules
SET action_text = replace(action_text, 'If dead hearts exceed 5%', 'If dead hearts exceed 10%')
WHERE rule_id = 'RICE_PEST_STEMBORER_LF_CTPR_SC_DRAFT_002' AND action_text LIKE '%If dead hearts exceed 5\%%';

UPDATE public.decision_rules
SET conditions_json = jsonb_set(conditions_json, '{etl_threshold}', '"10% dead hearts"')
WHERE rule_id = 'RICE_PEST_STEMBORER_LF_CTPR_GR_001' AND conditions_json ->> 'etl_threshold' = '5% dead hearts';

-- Read-only check: all three rice rules must start with 10%.
SELECT rule_id, etl_threshold, left(action_text, 60) AS text_starts_with FROM public.decision_rules
WHERE rule_id IN ('RICE_PEST_YSB_001', 'RICE_PEST_STEMBORER_LF_CTPR_SC_DRAFT_002', 'RICE_PEST_STEMBORER_LF_CTPR_GR_001') ORDER BY rule_id;

-- Read-only check: rules_with_limit must be 39.
SELECT count(*) FILTER (WHERE coalesce(btrim(etl_threshold), '') <> '') AS rules_with_limit FROM public.decision_rules
WHERE rule_id IN ('CHILI_PEST_APHID_001', 'CHILI_PEST_FRUIT_BORER_HELICOVERPA_001', 'CHILI_PEST_SPIDER_MITE_001', 'CHILI_PEST_SPODOPTERA_001', 'CHILI_PEST_THRIPS_PARVISPINUS_001', 'CHILI_PEST_THRIPS_TREATMENT_001', 'CHILI_PEST_WHITEFLY_001', 'CHILI_PEST_YELLOW_MITE_001', 'COTTON_PBW_SPRAY_DECISION_001', 'COTTON_PEST_JASSID_TREATMENT_001', 'MAIZE_PEST_FAW_CHLOR_001', 'MAIZE_PEST_FAW_SPINETORAM_001', 'MAIZE_PEST_STEM_BORER_CARTAP_001', 'MAIZE_PEST_SHOOT_FLY_001', 'PIGEON_PEA_PEST_POD_BORER_INDOXACARB_ETL_001', 'RICE_PEST_BPH_DINOTEFURAN_001', 'RICE_PEST_BPH_TRIFLUMEZOPYRIM_001', 'RICE_PEST_HOPPER_BUPROFEZIN_DRAFT_002', 'RICE_PEST_CASEWORM_001', 'RICE_PEST_STEMBORER_LF_CTPR_GR_001', 'RICE_PEST_STEMBORER_LF_CTPR_SC_DRAFT_002', 'RICE_PEST_WHORL_MAGGOT_001', 'RICE_PEST_YSB_002', 'SC_PEST_ARMYWORM_MGMT_002', 'SOYBEAN_PEST_DEFOLIATOR_INDOXACARB_002', 'SOYBEAN_PEST_GIRDLE_CHLOR_001', 'SOYBEAN_PEST_GIRDLE_THIAMET_001', 'SOYBEAN_PEST_POD_BORER_001', 'SOYBEAN_PEST_STEM_FLY_001', 'SOYBEAN_PEST_THRIPS_001', 'SOYBEAN_PEST_WHITEFLY_THIAMET_001', 'TOMATO_PEST_APHID_IMIDA_001', 'TOMATO_PEST_FRUIT_BORER_CHLOR_001', 'TOMATO_PEST_LEAFMINER_CYAN_001', 'TOMATO_PEST_MITE_SPIROMESIFEN_001', 'TOMATO_PEST_THRIPS_FIPRONIL_001', 'TOMATO_PEST_TUTA_CHLOR_001', 'TOMATO_PEST_TUTA_SPINETORAM_001', 'TOMATO_PEST_WHITEFLY_DIAFEN_001');
