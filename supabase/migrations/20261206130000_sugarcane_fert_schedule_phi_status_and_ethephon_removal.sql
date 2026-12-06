-- Farmer app repo (kisanshakti-ai-v1) - shared Supabase project qfklkkzxemsbeniyugiz.
-- ALREADY APPLIED to the live database on 2026-12-06. Kept in the repo as the record; do not run again
-- (it refuses to run twice: the guards raise an exception when the rows are no longer in the old state).
-- What it does: (1) marks three sugarcane fertiliser-only schedule rules as "waiting period not applicable";
-- (2) removes the Ethephon ripener advice from SC_FERT_SCHEDULE_MATURITY_001 and marks it the same way.
-- Basis: CIB&RC "Major Uses of Pesticides (Registered under the Insecticides Act, 1968) - Plant Growth
-- Regulators", up to 31/03/2024 - Ethephon 39% SL is approved for mango, pineapple, coffee, tomato, rubber,
-- pomegranate and grape; sugarcane is not listed. No row is deleted.
DO $mig$
DECLARE
  r public.decision_rules%ROWTYPE;
  n int;
  v_action text; v_reason text; v_class text; v_know text; v_moa text; v_dose text;
  v_basis text; v_ai text; v_method text; v_water text; v_fail text[];
  c_src constant text := 'fertiliser only (Fertiliser (Control) Order 1985) - PHI not applicable';
BEGIN
  -- PART 1: three sugarcane fertiliser-only schedule rules (urea, DAP, MOP; phi_days = 0).
  UPDATE public.decision_rules
     SET phi_status = 'PHI_NOT_APPLICABLE', phi_source = c_src, phi_verified_at = now()
   WHERE rule_id IN ('SC_FERT_SCHEDULE_GERMINATION_001','SC_FERT_SCHEDULE_TILLERING_001','SC_FERT_SCHEDULE_GRAND_GROWTH_001')
     AND phi_status = 'PHI_REQUIRED_UNVERIFIED' AND coalesce(phi_days,0) = 0
     AND input_class = 'nutrient_synthetic' AND active_ingredient !~* '(ethephon|ethrel)';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 3 THEN RAISE EXCEPTION 'PART 1 expected 3 rows, got % - nothing changed', n; END IF;

  -- PART 2: SC_FERT_SCHEDULE_MATURITY_001 - remove the Ethephon ripener advice. Ethephon 39% SL has no
  -- approved use on sugarcane in the CIB&RC "Major Uses of Pesticides - PGR" list (up to 31/03/2024).
  -- Every other sentence of the rule is kept exactly as it was.
  SELECT * INTO r FROM public.decision_rules WHERE rule_id = 'SC_FERT_SCHEDULE_MATURITY_001' FOR UPDATE;
  IF NOT FOUND OR r.phi_status <> 'PHI_REQUIRED_UNVERIFIED' OR r.active_ingredient !~* 'ethephon' THEN
    RAISE EXCEPTION 'PART 2 rule not in the audited state - nothing changed';
  END IF;

  v_action := replace(r.action_text, ' For late-maturing or slow-maturing varieties: optional Ethephon 500 ppm foliar spray 30-45 days before planned harvest (2.5 ml Ethrel 39% per litre × 200L/acre in morning).', '');
  v_reason := replace(r.reason_text, ' Ethephon is an optional tool for yield improvement in late-maturing crops.', '');
  v_class  := replace(r.chemical_class, '; Ethylene releasing compound (Ethephon — maturity promoter, optional)', '');
  v_know   := replace(replace(r.knowledge_text, ' (4) Optional: Ethephon 500 ppm at 30-45 days pre-harvest for varieties showing delayed maturity or green top.', ''), ' (5) Monitor:', ' (4) Monitor:');
  v_moa    := left(r.mode_of_action, position(' Ethephon: degrades' in r.mode_of_action) - 1);
  v_dose   := left(r.dosage_per_acre, position(' Maturity promoter (optional):' in r.dosage_per_acre) - 1);
  v_basis  := substr(r.scientific_basis, position('N APPLICATION AT MATURITY' in r.scientific_basis));
  v_ai     := left(r.active_ingredient, position(' Optional maturity promoter:' in r.active_ingredient) - 1);
  v_method := left(r.application_method, position(' Ethephon spray (optional' in r.application_method) - 1);
  v_water  := replace(r.water_volume_per_acre, '200 litres per acre for Ethephon foliar spray (complete canopy coverage needed). ', '');
  v_fail   := array_remove(r.failure_indicators, 'Ethephon scorch — temperature was too high at application');

  IF concat_ws(' ', v_action, v_reason, v_class, v_know, v_moa, v_dose, v_basis, v_ai, v_method, v_water, array_to_string(v_fail, ' ')) ~* '(ethephon|ethrel|ethylene)'
     OR least(length(v_action), length(v_reason), length(v_class), length(v_know), length(v_moa), length(v_dose), length(v_basis), length(v_ai), length(v_method), length(v_water)) < 20
     OR v_action = r.action_text OR v_reason = r.reason_text OR v_know = r.knowledge_text OR v_water = r.water_volume_per_acre
     OR coalesce(array_length(v_fail, 1), 0) <> 2 THEN
    RAISE EXCEPTION 'PART 2 text did not match the audited wording - nothing changed';
  END IF;

  UPDATE public.decision_rules
     SET action_text = v_action, reason_text = v_reason, chemical_class = v_class, knowledge_text = v_know,
         mode_of_action = v_moa, dosage_per_acre = v_dose, scientific_basis = v_basis, active_ingredient = v_ai,
         application_method = v_method, water_volume_per_acre = v_water, research_paper_ref = NULL,
         failure_indicators = v_fail,
         input_class = 'nutrient_synthetic', phi_days = 0,
         phi_status = 'PHI_NOT_APPLICABLE', phi_source = c_src, phi_verified_at = now()
   WHERE rule_id = 'SC_FERT_SCHEDULE_MATURITY_001';
END
$mig$;
