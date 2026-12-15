-- 2026-12-15 — fix 5: the farmer-confirmed cause can reach the rule that treats it (rule trigger signs only).
-- The chat brain's rule matcher now matches a farmer's sign to a rule only by the same code (or an observation_aliases
-- row). Until now a loose word/substring match let one confirmed sign "match" about 70 rules of the crop, which hid that
-- these 36 treatment rules, linked to their cause in hypothesis_rule_mapping, never listed that cause's signs: they held a
-- placeholder (management_planning) or the same sign under another code (curled_leaves vs leaf_curling). This adds the
-- cause's own sign codes to conditions_json.observations of each rule, so a farmer who confirms the cause gets that rule.
-- Selection (agronomy review 2026-12-15): the rule's own action text names that pest / disease / deficiency / stress and
-- its action can be taken in the standing crop; only signs unique to that cause within the crop are added, except on the
-- three diagnose-first rules (SC_DIAG_GENERAL_006, SC_DIAG_GENERAL_013, SC_PEST_SHOOT_FLY_001), which tell the farmer to
-- confirm before acting. Existing signs are kept; nothing else in any row changes (no dose, product, stage, text or
-- source); no row is deleted. Triggers refresh version_hash, write the decision_rule snapshot and set updated_at.
DO $mig$
DECLARE
  v_md5 text;
  v_n int;
  v_total int := 0;
BEGIN
  SELECT md5(string_agg(rule_id || '=' || coalesce(conditions_json::text,'null'), '|' order by rule_id)), count(*) INTO v_md5, v_n
  FROM public.decision_rules WHERE rule_id IN ('BRINJAL_WEED_MANUAL_001', 'BRINJAL_WEED_MULCH_001', 'SC_DIAG_GENERAL_013', 'SC_DIAG_GENERAL_009', 'SC_DIAG_GENERAL_019', 'SC_DIAG_GENERAL_004', 'SC_DIAG_GENERAL_007', 'COTTON_PBW_SPRAY_DECISION_001', 'COTTON_PBW_TRAP_INSTALL_001', 'SC_DIAG_GENERAL_017', 'SC_DIAG_GENERAL_006', 'GROUNDNUT_DIS_TIKKA_RUST_CHLOROTHALONIL_TNAU_001', 'GROUNDNUT_DIS_TIKKA_RUST_DIFENOCONAZOLE_CIBRC_001', 'GROUNDNUT_DIS_TIKKA_RUST_PROPICONAZOLE_CIBRC_001', 'MAIZE_ORG_NEEM_OIL_001', 'ONION_IRR_HARVEST_TAPER_001', 'RICE_NUTR_SI_001', 'SC_MICRO_CA_DEFICIENCY_001', 'SC_STRESS_COLD_001', 'SC_WEATHER_COLD_001', 'SC_MICRO_FE_DEFICIENCY_URGENT_001', 'SC_MICRO_FE_CHLOROSIS_002', 'SC_STRESS_HEAT_001', 'SC_PEST_PINK_BORER_001', 'SUGARCANE_GRAND_PYRILLA_EPIRICANIA_001', 'SC_IPM_BIOLOGICAL_PREDATOR_001', 'SC_DISEASE_RED_ROT_MANAGEMENT_001', 'SUGARCANE_DISEASED_CROP_EARLY_HARVEST_001', 'SC_NUTRITION_S_DEFICIENCY_URGENT_001', 'SC_PEST_SHOOT_FLY_001', 'SUGARCANE_ESTAB_TERMITE_WHITEGRUB_NONCHEM_001', 'SC_PEST_TOP_BORER_004', 'SC_STRESS_WATERLOGGING_001', 'SC_WATERLOGGING_PLANT_URGENT_001', 'TOMATO_NUT_K_FOLIAR_FRUIT_001', 'WHEAT_PEST_ARMYWORM_IPM_NIPHM_001');
  IF v_n <> 36 OR v_md5 IS DISTINCT FROM '4c89ca64c40bb55fcb98d865d8890c7f' THEN
    RAISE EXCEPTION 'fix5 refused: rules are not in the audited state (rows=%, md5=%)', v_n, v_md5;
  END IF;

  -- BRINJAL_WEED_MANUAL_001 <- HYP_BRINJAL_WEED_COMPETITION_001
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('broadleaf_weeds_present', 'broadleaf_weeds_visible', 'grass_weeds_present', 'weed_density', 'weeds_between_rows', 'weeds_emerging'))
   WHERE rule_id = 'BRINJAL_WEED_MANUAL_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- BRINJAL_WEED_MULCH_001 <- HYP_BRINJAL_WEED_COMPETITION_001
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('broadleaf_weeds_present', 'broadleaf_weeds_visible', 'grass_weeds_present', 'weed_density', 'weeds_between_rows', 'weeds_emerging'))
   WHERE rule_id = 'BRINJAL_WEED_MULCH_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_DIAG_GENERAL_013 <- CT_AMERICAN_BOLLWORM
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('boll_entry_hole', 'shedding_of_squares'))
   WHERE rule_id = 'SC_DIAG_GENERAL_013' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_DIAG_GENERAL_009 <- CT_APHID
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('leaf_curling'))
   WHERE rule_id = 'SC_DIAG_GENERAL_009' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_DIAG_GENERAL_019 <- CT_GREY_MILDEW_HYP
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('white_powdery_leaf_underside'))
   WHERE rule_id = 'SC_DIAG_GENERAL_019' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_DIAG_GENERAL_004 <- CT_MEALYBUG
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('white_cottony_masses_at_nodes'))
   WHERE rule_id = 'SC_DIAG_GENERAL_004' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_DIAG_GENERAL_007 <- CT_PINK_BOLLWORM
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('pink_larva_inside_boll', 'rosetted_flower'))
   WHERE rule_id = 'SC_DIAG_GENERAL_007' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- COTTON_PBW_SPRAY_DECISION_001 <- CT_PINK_BOLLWORM
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('pink_larva_inside_boll', 'rosetted_flower'))
   WHERE rule_id = 'COTTON_PBW_SPRAY_DECISION_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- COTTON_PBW_TRAP_INSTALL_001 <- CT_PINK_BOLLWORM
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('pink_larva_inside_boll', 'rosetted_flower'))
   WHERE rule_id = 'COTTON_PBW_TRAP_INSTALL_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_DIAG_GENERAL_017 <- CT_SPODOPTERA
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('egg_masses_leaf_underside'))
   WHERE rule_id = 'SC_DIAG_GENERAL_017' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_DIAG_GENERAL_006 <- CT_THRIPS
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('leaf_edge_curl', 'stippled_leaves'))
   WHERE rule_id = 'SC_DIAG_GENERAL_006' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- GROUNDNUT_DIS_TIKKA_RUST_CHLOROTHALONIL_TNAU_001 <- HYP_GROUNDNUT_RUST_001
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('groundnut_obs_rust'))
   WHERE rule_id = 'GROUNDNUT_DIS_TIKKA_RUST_CHLOROTHALONIL_TNAU_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- GROUNDNUT_DIS_TIKKA_RUST_DIFENOCONAZOLE_CIBRC_001 <- HYP_GROUNDNUT_RUST_001
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('groundnut_obs_rust'))
   WHERE rule_id = 'GROUNDNUT_DIS_TIKKA_RUST_DIFENOCONAZOLE_CIBRC_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- GROUNDNUT_DIS_TIKKA_RUST_PROPICONAZOLE_CIBRC_001 <- HYP_GROUNDNUT_RUST_001
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('groundnut_obs_rust'))
   WHERE rule_id = 'GROUNDNUT_DIS_TIKKA_RUST_PROPICONAZOLE_CIBRC_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- MAIZE_ORG_NEEM_OIL_001 <- HYP_MAIZE_THRIPS_001
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('maize_obs_thrips'))
   WHERE rule_id = 'MAIZE_ORG_NEEM_OIL_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- ONION_IRR_HARVEST_TAPER_001 <- HYP_ONION_NECK_ROT_001
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('onion_obs_neck_rot'))
   WHERE rule_id = 'ONION_IRR_HARVEST_TAPER_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- RICE_NUTR_SI_001 <- HYP_RICE_SI_DEFICIT_001
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('si_deficiency_rice'))
   WHERE rule_id = 'RICE_NUTR_SI_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_MICRO_CA_DEFICIENCY_001 <- SC_CA_DEFICIENCY
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('leaf_tip_burn_young'))
   WHERE rule_id = 'SC_MICRO_CA_DEFICIENCY_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_STRESS_COLD_001 <- SC_COLD_STRESS
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('bud_damage', 'chilling_injury'))
   WHERE rule_id = 'SC_STRESS_COLD_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_WEATHER_COLD_001 <- SC_COLD_STRESS
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('bud_damage', 'chilling_injury'))
   WHERE rule_id = 'SC_WEATHER_COLD_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_MICRO_FE_DEFICIENCY_URGENT_001 <- SC_FE_DEFICIENCY
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('white_young_leaves'))
   WHERE rule_id = 'SC_MICRO_FE_DEFICIENCY_URGENT_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_MICRO_FE_CHLOROSIS_002 <- SC_FE_DEFICIENCY
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('white_young_leaves'))
   WHERE rule_id = 'SC_MICRO_FE_CHLOROSIS_002' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_STRESS_HEAT_001 <- SC_HEAT_STRESS
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('leaf_scorching'))
   WHERE rule_id = 'SC_STRESS_HEAT_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_PEST_PINK_BORER_001 <- SC_PINK_BORER
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('pink_larvae'))
   WHERE rule_id = 'SC_PEST_PINK_BORER_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SUGARCANE_GRAND_PYRILLA_EPIRICANIA_001 <- SC_PYRILLA
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('insects_jumping'))
   WHERE rule_id = 'SUGARCANE_GRAND_PYRILLA_EPIRICANIA_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_IPM_BIOLOGICAL_PREDATOR_001 <- SC_RAT
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('burrows_visible', 'gnaw_marks'))
   WHERE rule_id = 'SC_IPM_BIOLOGICAL_PREDATOR_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_DISEASE_RED_ROT_MANAGEMENT_001 <- SC_RED_ROT
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('red_discoloration', 'stem_rot', 'white_patches_in_stem'))
   WHERE rule_id = 'SC_DISEASE_RED_ROT_MANAGEMENT_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SUGARCANE_DISEASED_CROP_EARLY_HARVEST_001 <- SC_RED_ROT
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('red_discoloration', 'stem_rot', 'white_patches_in_stem'))
   WHERE rule_id = 'SUGARCANE_DISEASED_CROP_EARLY_HARVEST_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_NUTRITION_S_DEFICIENCY_URGENT_001 <- SC_S_DEFICIENCY
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('leaf_uniform_yellowing'))
   WHERE rule_id = 'SC_NUTRITION_S_DEFICIENCY_URGENT_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_PEST_SHOOT_FLY_001 <- SC_SHOOT_FLY
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('dead_heart'))
   WHERE rule_id = 'SC_PEST_SHOOT_FLY_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SUGARCANE_ESTAB_TERMITE_WHITEGRUB_NONCHEM_001 <- SC_TERMITES
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('white_ant_visible'))
   WHERE rule_id = 'SUGARCANE_ESTAB_TERMITE_WHITEGRUB_NONCHEM_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_PEST_TOP_BORER_004 <- SC_TOP_SHOOT_BORER
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('bunchy_top'))
   WHERE rule_id = 'SC_PEST_TOP_BORER_004' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_STRESS_WATERLOGGING_001 <- SC_WATERLOGGING
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('field_waterlogged', 'root_soft', 'waterlogging_yellowing'))
   WHERE rule_id = 'SC_STRESS_WATERLOGGING_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- SC_WATERLOGGING_PLANT_URGENT_001 <- SC_WATERLOGGING
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('field_waterlogged', 'root_soft', 'waterlogging_yellowing'))
   WHERE rule_id = 'SC_WATERLOGGING_PLANT_URGENT_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- TOMATO_NUT_K_FOLIAR_FRUIT_001 <- HYP_TOMATO_K_DEFICIT_001
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('tomato_obs_k_deficit_tomato'))
   WHERE rule_id = 'TOMATO_NUT_K_FOLIAR_FRUIT_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  -- WHEAT_PEST_ARMYWORM_IPM_NIPHM_001 <- WH_ARMYWORM
  UPDATE public.decision_rules SET conditions_json = jsonb_set(conditions_json, '{observations}', (conditions_json->'observations') || jsonb_build_array('leaves_chewed_at_night'))
   WHERE rule_id = 'WHEAT_PEST_ARMYWORM_IPM_NIPHM_001' AND jsonb_typeof(conditions_json->'observations') = 'array';
  GET DIAGNOSTICS v_n = ROW_COUNT; v_total := v_total + v_n;
  IF v_total <> 36 THEN
    RAISE EXCEPTION 'fix5: expected 36 rows updated, got %', v_total;
  END IF;
END
$mig$;