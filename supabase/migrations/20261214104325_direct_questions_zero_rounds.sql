-- 2026-12-14 — fix 2: management questions get the direct answer, not a symptom question.
-- 13 active intents are clarification_mode DIRECT (answered from the land's own context: schedule rules, field facts,
-- the land's water check) but carry max_clarification_rounds = 1. The chat brain only lets a DIRECT question skip the
-- symptom question when rounds = 0, so with no symptom in the farmer's words these 13 were always sent to symptom
-- cards drawn from unrelated disorders (live 14 Dec 15:11 IST, wheat: "should I water now?" was answered with
-- "white earhead / hail / terminal heat" cards). Rounds 0 puts them on the same direct path FERTILIZER_SCHEDULE,
-- IRRIGATION_QUERY and HARVEST_TIMING already use. A question whose words describe a symptom is unchanged: it still
-- goes to diagnosis. No agronomy value changes; no row is deleted.
DO $mig$
DECLARE
  v_md5 text;
  v_n int;
BEGIN
  SELECT md5(string_agg(intent_code||'|'||clarification_mode||'|'||routing_target||'|'||max_clarification_rounds||'|'||is_active, ',' order by intent_code)), count(*) INTO v_md5, v_n
  FROM public.observation_intent_master WHERE intent_code IN ('DOSAGE_CALCULATION_QUERY', 'INTERCROPPING_QUERY', 'IPM_STRATEGY_QUERY', 'IRRIGATION_METHOD_SELECTION', 'IRRIGATION_SCHEDULING_QUERY', 'NEXT_CROP_RECOMMENDATION', 'ORGANIC_FARMING_QUERY', 'PLANTING_METHOD_QUERY', 'RESISTANCE_MANAGEMENT_QUERY', 'SOIL_HEALTH_RESTORATION', 'SOIL_TYPE_MANAGEMENT', 'SPRAY_TIMING_QUERY', 'VARIETY_SELECTION_QUERY');
  IF v_n <> 13 OR v_md5 IS DISTINCT FROM 'b3ffee63e69260749ca36b15f5956822' THEN
    RAISE EXCEPTION 'fix2 refused: intents are not in the audited state (rows=%, md5=%)', v_n, v_md5;
  END IF;

  UPDATE public.observation_intent_master
     SET max_clarification_rounds = 0
   WHERE intent_code IN ('DOSAGE_CALCULATION_QUERY', 'INTERCROPPING_QUERY', 'IPM_STRATEGY_QUERY', 'IRRIGATION_METHOD_SELECTION', 'IRRIGATION_SCHEDULING_QUERY', 'NEXT_CROP_RECOMMENDATION', 'ORGANIC_FARMING_QUERY', 'PLANTING_METHOD_QUERY', 'RESISTANCE_MANAGEMENT_QUERY', 'SOIL_HEALTH_RESTORATION', 'SOIL_TYPE_MANAGEMENT', 'SPRAY_TIMING_QUERY', 'VARIETY_SELECTION_QUERY')
     AND clarification_mode = 'DIRECT'
     AND routing_target = 'SYMBOLIC_BRAIN'
     AND max_clarification_rounds = 1
     AND is_active = true;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 13 THEN
    RAISE EXCEPTION 'fix2: expected 13 rows updated, got %', v_n;
  END IF;
END
$mig$;