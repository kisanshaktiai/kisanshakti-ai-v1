-- DRY RUN for 20261208163140_brinjal_label_compliance.sql - changes nothing: the block ends with RAISE EXCEPTION 'DRYRUN ...'.
-- REPO: kisanshaktiai/kisanshakti-ai-v1 (farmer app). One DO block, no TEMP tables, no session state.
-- It snapshots the 31 rules, runs the migration statement as written (md5 printed), then reports: brinjal rules served
-- before and after, QA rows written, rows changed, the held rules, the verified spinosad row, that the 23 corrected texts
-- are in place, every served brinjal text that still names one of the unlabelled products, the hypotheses left with no
-- servable rule, that a second run refuses, and that the ROLLBACK statement puts all 31 rules back exactly.
--
-- RESULT of the run on the shared project:
--   Run 2026-12-08 through execute_sql on project qfklkkzxemsbeniyugiz; it ended with the expected exception, so nothing was kept:
--   DRYRUN brinjal label-compliance batch, rolled back. statement md5 4a48914131da7cf0a4e63abb138f4b32, rollback md5 dcd901b93a15c76de6c11a7c25bfd084
--   brinjal rules served to farmers: 133 -> 121
--   qa findings written: DOSE_LABEL_MISMATCH 1, LABEL_CLAIM_ABSENT 13, LABEL_TEXT_CORRECTED 23, PHI_STATUS_ENRICHED 1; decision_rules rows changed: 31; regulatory_status unchanged: true
--   held rules:
--   BRINJAL_DIS_ALT_MANCOZEB_001 servable=false
--   BRINJAL_DIS_CERCO_MANCOZEB_001 servable=false
--   BRINJAL_DIS_LEAFCURL_BUPRO_001 servable=false
--   BRINJAL_DIS_LITTLE_LEAF_001 servable=false
--   BRINJAL_DIS_MOSAIC_001 servable=false
--   BRINJAL_DIS_PHOMOPSIS_FOLIAR_001 servable=false
--   BRINJAL_DIS_PHOMOPSIS_SEED_001 servable=false
--   BRINJAL_DIS_PM_SULPHUR_001 servable=false
--   BRINJAL_PEST_APHID_THIA_001 servable=false
--   BRINJAL_PEST_JASSID_IMID_001 servable=false
--   BRINJAL_PEST_LACEWING_NEEM_001 servable=false
--   BRINJAL_PEST_THRIPS_FIP_001 servable=false
--   BRINJAL_WEED_PRE_EM_PENDI_001 servable=false
--   verified rule: BRINJAL_PEST_BFSB_SPINOSAD_001 servable=true phi=PHI_REQUIRED_VERIFIED/3 dose=65-75 ml
--     phi_source: CIBRC_MAJOR_USES_2025-09-30 Insecticides: Spinosad 45% SC brinjal fruit and shoot borer 73-84 g a.i./ha, 162-187 ml/ha in 500 L water, waiting period 3 d
--     action_text: Spray Spinosad 45 percent SC at 0.33-0.37 ml/L (65-75 ml/acre in 200 L water; label 162-187 ml/ha in 500 L) rotating from Chlorantraniliprole. PHI 3 days (CIB&RC label, brinjal). Bee-toxic 3 hr - spray after 6 PM.
--   corrected texts now in place: 23 of 23
--   served brinjal rules whose text still names one of the off-label products (check each is a warning, not advice):
--   BRINJAL_SAFETY_BEE_001: fipronil
--   BRINJAL_SAFETY_TANK_MIX_001: bordeaux,sulphur
--   BRINJAL_SOIL_PH_LIMING_001: sulphur
--   hypotheses left with no servable rule: HYP_BRINJAL_LACEWING_001
--   second run: refused: expected 13 rules to hold, got 0 - nothing changed
--   ROLLBACK restores the rules: yes - all 31 rules equal the snapshot
--   Agronomy check of the three remaining mentions: BRINJAL_SAFETY_BEE_001 says "Avoid neonicotinoids + Fipronil at peak bloom" (a warning);
--   BRINJAL_SAFETY_TANK_MIX_001 says "Avoid Bordeaux + oils; sulphur + oils" (a warning); BRINJAL_SOIL_PH_LIMING_001 names elemental sulphur as a
--   soil amendment for high-pH soil (not a pesticide use). None is advice to spray an unlabelled product.
--   HYP_BRINJAL_LACEWING_001 (lace wing bug) has no product on any brinjal label, so after this batch the chat gives no chemical advice for it.

DO $dryrun$
DECLARE
  v_fwd constant text := $fwd$DO $mig$
DECLARE
  c_ins constant text := 'CIBRC_MAJOR_USES_2025-09-30 Insecticides';
  c_fun constant text := 'CIBRC_MAJOR_USES_2025-09-30 Fungicides';
  c_bio constant text := 'CIBRC_MAJOR_USES_2025-09-30 Bio-insecticides';
  c_her constant text := 'CIBRC_MAJOR_USES_2025-09-30 Herbicides';
  c_note constant text := 'set by brinjal label-compliance batch';
  n int;
  e record;
  v_old text;
BEGIN
  -- 1. Thirteen rules prescribe a chemical use with no CIB&RC label row on brinjal. They stay active and linked to their
  --    hypotheses; expert_approved false takes them off the farmer path (is_farmer_servable is a generated column).
  WITH hold(rule_id, ai, finding, detected, served) AS (VALUES
    ('BRINJAL_PEST_JASSID_IMID_001', 'Imidacloprid 17.8% SL', 'Imidacloprid 17.8% SL has no brinjal row; its rows are cotton, rice, chilli, sugarcane, mango, sunflower, okra, citrus, groundnut, tomato and grapes. The rule text calling it labelled for brinjal is wrong. Other products do carry brinjal jassid rows (new rules after review).' || ' Source: ' || c_ins, 'served to farmers: Imidacloprid 17.8% SL on brinjal', true),
    ('BRINJAL_DIS_LITTLE_LEAF_001', 'Imidacloprid 17.8% SL', 'Imidacloprid 17.8% SL has no brinjal row (here used against the leafhopper vector of little leaf).' || ' Source: ' || c_ins, 'served to farmers: Imidacloprid 17.8% SL on brinjal', true),
    ('BRINJAL_DIS_LEAFCURL_BUPRO_001', 'Buprofezin 25% SC', 'Buprofezin 25% SC has no brinjal row; its rows are cotton, chilli, mango, grapes and rice.' || ' Source: ' || c_ins, 'served to farmers: Buprofezin 25% SC on brinjal', true),
    ('BRINJAL_PEST_THRIPS_FIP_001', 'Spinosad 45% SC / Fipronil 5% SC', 'Fipronil 5% SC has no brinjal row (rice, cabbage, chilli, sugarcane, cotton); Spinosad 45% SC is on the brinjal label only for fruit and shoot borer, not thrips.' || ' Source: ' || c_ins, 'served to farmers: Spinosad 45% SC / Fipronil 5% SC on brinjal', true),
    ('BRINJAL_PEST_APHID_THIA_001', 'Thiamethoxam 25% WG', 'Thiamethoxam 25% WG is on the brinjal label only for whitefly (foliar, 200 g/ha, waiting period 3 d), not aphids.' || ' Source: ' || c_ins, 'served to farmers: Thiamethoxam 25% WG on brinjal', true),
    ('BRINJAL_DIS_MOSAIC_001', 'Thiamethoxam 25% WG', 'Thiamethoxam 25% WG is on the brinjal label only for whitefly; this rule uses it against the aphid vector of mosaic.' || ' Source: ' || c_ins, 'served to farmers: Thiamethoxam 25% WG on brinjal', true),
    ('BRINJAL_DIS_PHOMOPSIS_FOLIAR_001', 'Hexaconazole 5% EC', 'Hexaconazole 5% EC has no brinjal row (apple, rice, groundnut, mango, soybean, tea, grapes).' || ' Source: ' || c_fun, 'served to farmers: Hexaconazole 5% EC on brinjal', true),
    ('BRINJAL_DIS_ALT_MANCOZEB_001', 'Mancozeb 75% WP', 'Mancozeb 75% WP has no brinjal row; the brinjal leaf-spot row in the list is Carbendazim 50% WP (300 g/ha in 600 L, waiting period not printed).' || ' Source: ' || c_fun, 'served to farmers: Mancozeb 75% WP on brinjal', true),
    ('BRINJAL_DIS_CERCO_MANCOZEB_001', 'Mancozeb 75% WP', 'Mancozeb 75% WP has no brinjal row; the brinjal leaf-spot row in the list is Carbendazim 50% WP (300 g/ha in 600 L, waiting period not printed).' || ' Source: ' || c_fun, 'served to farmers: Mancozeb 75% WP on brinjal', true),
    ('BRINJAL_PEST_LACEWING_NEEM_001', 'Azadirachtin 1500 ppm', 'Azadirachtin 0.15% EC (1500 ppm) is registered on cotton and rice only, and no product lists brinjal lace wing bug; the brinjal neem rows are Azadirachtin 1% EC (shoot and fruit borer, waiting period 3 d) and 0.03% WSP (shoot and fruit borer and beetles, waiting period 7 d).' || ' Source: ' || c_bio, 'served to farmers: Azadirachtin 1500 ppm on brinjal', true),
    ('BRINJAL_DIS_PHOMOPSIS_SEED_001', 'Carboxin 37.5% + Thiram 37.5% WP', 'Carboxin 37.5% + Thiram 37.5% WS is registered for wheat, soybean, cotton, groundnut, pigeon pea and potato only; no brinjal row. Carbendazim 50% WP, the rule text''s other option, is on the brinjal label only as a spray for leaf spot and fruit rot, not as a seed dressing.' || ' Source: ' || c_fun, 'served to farmers: Carboxin 37.5% + Thiram 37.5% WP on brinjal', true),
    ('BRINJAL_WEED_PRE_EM_PENDI_001', 'Pendimethalin 30% EC', 'No herbicide in the list has a brinjal row. Pendimethalin 30% EC is registered on wheat, rice, cotton, soybean and pigeon pea (38.7% CS: soybean, cotton, chilli, onion, groundnut, mustard, cumin). The rule''s own phi_source already said there is no brinjal row; its dose came from a university package only. Manual weeding, mulch and intercrop rules stay served.' || ' Source: ' || c_her, 'served to farmers: Pendimethalin 30% EC on brinjal', true),
    ('BRINJAL_DIS_PM_SULPHUR_001', 'Sulphur 80% WP', 'No sulphur product in the list has a brinjal row (Sulphur 80% WP: apple, grapes, groundnut, cowpea, moong, urid, pea, sorghum, chillies and okra, mango, citrus). Not served today (no PHI); held so it cannot become servable if a PHI is filled in later.' || ' Source: ' || c_fun, 'not served today (no PHI) but marked expert-approved: Sulphur 80% WP on brinjal', false)
  ), upd AS (
    UPDATE public.decision_rules d SET expert_approved = false
      FROM hold h
     WHERE d.rule_id = h.rule_id AND d.is_active AND d.expert_approved IS TRUE
       AND d.active_ingredient = h.ai AND lower(d.crop_code) = 'brinjal' AND d.is_farmer_servable = h.served
    RETURNING d.rule_id
  )
  INSERT INTO public.decision_rule_qa_findings (rule_id, finding_type, detail, detected_value, expected_value, status)
  SELECT h.rule_id, 'LABEL_CLAIM_ABSENT', h.finding, h.detected,
         'held (expert_approved false) until a label-compliant rule covers this problem', 'open'
    FROM hold h JOIN upd u ON u.rule_id = h.rule_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 13 THEN
    RAISE EXCEPTION 'expected 13 rules to hold, got % - nothing changed', n;
  END IF;

  -- 2. Spinosad 45% SC against fruit and shoot borer is on the brinjal label: PHI verified, dose set to the label rate.
  UPDATE public.decision_rules d
     SET phi_status = 'PHI_REQUIRED_VERIFIED',
         phi_days = 3,
         phi_source = c_ins || ': Spinosad 45% SC brinjal fruit and shoot borer 73-84 g a.i./ha, 162-187 ml/ha in 500 L water, waiting period 3 d',
         phi_verified_at = now(),
         phi_verified_by = 'agronomy review, owner approved',
         dosage_per_acre = '65-75 ml'
   WHERE d.rule_id = 'BRINJAL_PEST_BFSB_SPINOSAD_001' AND d.is_active AND d.active_ingredient = 'Spinosad 45% SC'
     AND d.dosage_per_acre = '60 ml' AND d.phi_days = 3 AND d.phi_status = 'PHI_REQUIRED_UNVERIFIED' AND d.phi_source IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN
    RAISE EXCEPTION 'expected the spinosad rule in its audited state, got % - nothing changed', n;
  END IF;
  INSERT INTO public.decision_rule_qa_findings (rule_id, finding_type, detail, detected_value, expected_value, status, resolved_by, resolution_note, resolved_at)
  VALUES
    ('BRINJAL_PEST_BFSB_SPINOSAD_001', 'PHI_STATUS_ENRICHED', 'Label waiting period confirmed. Source: ' || c_ins,
     'PHI 3 d unverified', 'PHI 3 d verified', 'fixed', 'agronomy review', c_note, now()),
    ('BRINJAL_PEST_BFSB_SPINOSAD_001', 'DOSE_LABEL_MISMATCH', 'Label rate 162-187 ml/ha = 65-75 ml per acre (per-acre = per-ha / 2.5, the convention of the other brinjal rules). Source: ' || c_ins,
     '60 ml per acre', '65-75 ml per acre', 'fixed', 'agronomy review', c_note, now());

  -- 3. Farmer-facing text on rules that stay served: remove products with no brinjal row and put label waiting periods.
  --    Each text must still be exactly the one audited (md5); the old text is kept in the QA row so ROLLBACK can restore it.
  n := 0;
  FOR e IN SELECT * FROM (VALUES
    ('BRINJAL_PEST_BFSB_SPINOSAD_001', 'action_text', '2f8a1ddfc0836e542902893e7e5975f1', 'Spray Spinosad 45 percent SC at 0.33-0.37 ml/L (65-75 ml/acre in 200 L water; label 162-187 ml/ha in 500 L) rotating from Chlorantraniliprole. PHI 3 days (CIB&RC label, brinjal). Bee-toxic 3 hr - spray after 6 PM.', 'Label rate is 162-187 ml/ha (65-75 ml per acre); the text said 60 ml per acre, below the label rate.' || ' Source: ' || c_ins),
    ('BRINJAL_PEST_WHITEFLY_DIAF_001', 'action_text', '6f124f3191587fbf8d71752539e96c26', 'Spray Diafenthiuron 50 percent WP at 1 g/L (240 g/acre in 240 L; label 600 g/ha). PHI 3 days (CIB&RC label, brinjal). Install yellow sticky traps at 12/acre.', 'Buprofezin 25% SC has no brinjal row; diafenthiuron row confirmed (whitefly, 600 g/ha in 500-750 L, waiting period 3 d).' || ' Source: ' || c_ins),
    ('BRINJAL_DIS_DAMPING_OFF_001', 'action_text', 'ef984eec23299e090ec8d3ee54255ab6', 'Solarize nursery bed with transparent polythene 4-6 weeks pre-sowing. Drench with Trichoderma viride at 5 g/L. Raise beds 15 cm; add 25 pct sand for drainage.', 'Copper oxychloride 50% WP has no brinjal row; the 4 L per sq m rate belonged to that copper drench.' || ' Source: ' || c_fun),
    ('BRINJAL_DIS_DAMPING_OFF_001', 'cause', 'ec4305fb6d9c1a49a6c1bc74696602b8', 'Damping-off prevention: solarization + Trichoderma + drainage.', 'No copper fungicide in the list has a brinjal row.' || ' Source: ' || c_fun),
    ('BRINJAL_PEST_MITE_SPIRO_001', 'organic_alternative', '827c7b36b40285b2872361240eb10002', 'Neoseiulus longispinosus', 'No sulphur product in the list has a brinjal row (Sulphur 85% DP: grape, groundnut, beans, pea, rubber, cumin and coriander, tobacco, sorghum).' || ' Source: ' || c_fun),
    ('BRINJAL_DIAG_HOPPER_ID_001', 'action_text', '05161ea87560896e2ed18016433be820', 'Jassid (Amrasca biguttula biguttula): green, wedge-shaped, runs SIDEWAYS on leaf underside. Hishimonus phycitis: gray-brown spotted, vector of little-leaf phytoplasma.', 'Imidacloprid 17.8% SL has no brinjal row.' || ' Source: ' || c_ins),
    ('BRINJAL_DIAG_MITE_THRIPS_001', 'action_text', '58fea9d66836b49c8c9acde8386e7f43', 'Mite: tiny webbing + bronzing on UPPER surface + temp>30C/RH<50 pct. Thrips: silvery scratches with black fecal spots + on flowers + lens shows fast slim insects. Mite needs an acaricide; thrips needs an insecticide - only a product whose label covers that pest on brinjal.', 'Spinosad 45% SC is on the brinjal label only for fruit and shoot borer; Fipronil 5% SC has no brinjal row.' || ' Source: ' || c_ins),
    ('BRINJAL_GATE_FRAC_ROTATION', 'action_text', 'fa5c604ba9ef5372d5d73664f69c7b7f', 'Block fungicide spray with same FRAC code as previous. Rotate FRAC groups, using only fungicides whose label covers brinjal.', 'Mancozeb 75% WP, Hexaconazole 5% EC, Chlorothalonil 75% WP and the copper fungicides have no brinjal row; the brinjal rows are Carbendazim 50% WP (leaf spot, fruit rot), Captan 75% WP (nursery damping off) and Zineb 75% WP (blight).' || ' Source: ' || c_fun),
    ('BRINJAL_GATE_IRAC_ROTATION', 'action_text', '59dba57ef42d7663d8c81582427cd580', 'Block spray with same IRAC mode-of-action group as previous. Rotate: 28 (Chlorantraniliprole) - 5 (Spinosad) - 6 (Emamectin).', 'Tebufenozide is not in the insecticide list; chlorantraniliprole, spinosad and emamectin benzoate all carry brinjal fruit and shoot borer rows.' || ' Source: ' || c_ins),
    ('BRINJAL_GATE_MULTI_PEST', 'action_text', '86a67d34bf37f9c2630c07bd85b4f34a', 'When 2 or more pests are at ETL, do not mix products in one tank on your own. Prefer one product whose brinjal label covers all those pests; otherwise spray each labelled product separately at its own dose, keeping each product''s spray interval and waiting period.', 'Imidacloprid 17.8% SL has no brinjal row, and no tank mix is covered by a brinjal label.' || ' Source: ' || c_ins),
    ('BRINJAL_GATE_MULTI_PEST', 'cause', '9ccac356e57bf59eca93a95801d14413', '2+ pests at ETL - no self-made tank mix; treat each pest with a labelled product.', 'No tank mix is covered by a brinjal label.' || ' Source: ' || c_ins),
    ('BRINJAL_GATE_PHI_COMPLIANCE', 'action_text', '11fd6093cfd16102d7f254e5f135be1f', 'Block spray when PHI > days-until-next-pick. Pick due within 2 d: only bio-agents with no waiting period (Bt, Trichogramma). Brinjal label waiting periods: Spinosad, Emamectin benzoate, Diafenthiuron and Azadirachtin 1% EC 3 d; Spiromesifen 5 d; Azadirachtin 0.03% WSP 7 d; Chlorantraniliprole 22 d. Farm-made neem spray (NSKE or neem oil): 5 d.', 'Chlorantraniliprole 18.5% SC on brinjal has a 22 d waiting period, not 3 d; azadirachtin products carry 3 d (1% EC) and 7 d (0.03% WSP), not zero; fipronil and hexaconazole have no brinjal row. Farm-made neem 5 d matches BRINJAL_ORG_BOTANICALS_001.' || ' Source: ' || c_ins),
    ('BRINJAL_HARVEST_PHI_001', 'action_text', 'ad42fb9cec7c69934b74aed41c5e8399', 'Do NOT pick within PHI of last spray. Brinjal label waiting periods: Spinosad, Emamectin benzoate, Diafenthiuron and Azadirachtin 1% EC 3 d; Spiromesifen 5 d; Azadirachtin 0.03% WSP 7 d; Chlorantraniliprole 22 d. Farm-made neem spray (NSKE or neem oil): 5 d. Bt and other bio-agents: no waiting period. For any other product, follow the waiting period on its label.', 'Chlorantraniliprole 18.5% SC on brinjal has a 22 d waiting period, not 3 d; azadirachtin products carry 3 d and 7 d, not zero; imidacloprid, fipronil, hexaconazole, mancozeb and sulphur have no brinjal row.' || ' Source: ' || c_ins),
    ('BRINJAL_MGT_NURSERY_PREP_001', 'action_text', '8caebc9aeae180079b6ec894dbd74959', 'Raised nursery bed 1 m wide x 15 cm high. Mix 2 kg FYM + 30 g NPK + 5 g Trichoderma per sq m. Provide light shade. Maintain moist but not wet soil.', 'Copper oxychloride 50% WP has no brinjal row.' || ' Source: ' || c_fun),
    ('BRINJAL_MGT_SEED_TREATMENT_001', 'action_text', '041867bc4d554744ee71b67342f94869', 'Treat seed with Trichoderma viride at 4 g/kg seed. Organic: Beejamrut soak + Trichoderma 4 g/kg dust.', 'Carboxin + Thiram has no brinjal row (WS: wheat, soybean, cotton, groundnut, pigeon pea, potato).' || ' Source: ' || c_fun),
    ('BRINJAL_MGT_SEED_TREATMENT_001', 'cause', '37e3b22819bd34790e3481bc4721c471', 'Seed treatment with Trichoderma is advised for Phomopsis prevention.', 'Carboxin + Thiram has no brinjal row.' || ' Source: ' || c_fun),
    ('BRINJAL_SAFETY_BANNED_CHEMS', 'action_text', '77f916eef28726252fa2e40c53daebce', 'Do NOT use on brinjal: Monocrotophos (banned veg 2020), Phorate (banned veg), Phosphamidon (banned), Endosulfan (banned 2011), Methyl parathion (banned). Use registered: Chlorantraniliprole 18.5 pct SC for BFSB.', 'Imidacloprid 17.8% SL is not registered on brinjal.' || ' Source: ' || c_ins),
    ('BRINJAL_SAFETY_BEE_001', 'action_text', '37d788a6024adf615a3f1d20e19bf913', 'At flowering spray after 6 PM OR before 8 AM. Avoid neonicotinoids + Fipronil at peak bloom. Prefer Bt, neem, Trichogramma.', 'No sulphur product in the list has a brinjal row.' || ' Source: ' || c_fun),
    ('BRINJAL_SAFETY_REENTRY_001', 'action_text', '5ab2adae376f6d4830fa9b343e1641d3', 'REI: Chlorantraniliprole 12 hr; Spinosad 4 hr. For other products, keep people out of the sprayed field until the spray has dried and follow the label.', 'Imidacloprid, mancozeb, hexaconazole and fipronil have no brinjal row.' || ' Source: ' || c_ins),
    ('BRINJAL_SAFETY_TANK_MIX_001', 'action_text', '9be1953b5f5c239b560a0521381527bc', 'No tank mix is approved on a brinjal label: spray one labelled product at a time. If mixing cannot be avoided, jar-test first. Avoid Bordeaux + oils; sulphur + oils.', 'The ''approved combos'' were not approved: imidacloprid, mancozeb and hexaconazole have no brinjal row, and no tank mix is covered by a brinjal label.' || ' Source: ' || c_ins),
    ('BRINJAL_SAFETY_TANK_MIX_001', 'cause', '8a17148a6de3026ec178f54b48d0f45f', 'Tank-mix safety.', 'No tank mix is covered by a brinjal label.' || ' Source: ' || c_ins),
    ('BRINJAL_STR_HAIL_001', 'action_text', '2ae0ebe460211b52db3b507697c23065', 'Assess broken stems. If >50 pct of plants broken: report PMFBY claim within 72 hours. If <50 pct: remove broken parts; foliar urea 2 pct for recovery.', 'No copper fungicide (including copper sulphate for Bordeaux mixture) has a brinjal row.' || ' Source: ' || c_fun),
    ('BRINJAL_STR_HAIL_001', 'organic_alternative', 'e2c6a24a5ff5f18c4e2820b405c7af8a', 'Cow dung paste on stem wounds - NPOP allowed', 'No copper fungicide (including copper sulphate for Bordeaux mixture) has a brinjal row.' || ' Source: ' || c_fun)
  ) AS t(rule_id, field, old_md5, new_text, finding) LOOP
    IF e.field NOT IN ('action_text', 'cause', 'organic_alternative') THEN
      RAISE EXCEPTION 'field % is not allowed - nothing changed', e.field;
    END IF;
    v_old := NULL;
    EXECUTE format('SELECT %I FROM public.decision_rules WHERE rule_id = $1 AND is_active AND lower(crop_code) = ''brinjal'' AND is_farmer_servable FOR UPDATE', e.field)
       INTO v_old USING e.rule_id;
    IF v_old IS NULL OR md5(v_old) <> e.old_md5 THEN
      RAISE EXCEPTION '% % is not in the audited state - nothing changed', e.rule_id, e.field;
    END IF;
    EXECUTE format('UPDATE public.decision_rules SET %I = $1 WHERE rule_id = $2', e.field) USING e.new_text, e.rule_id;
    INSERT INTO public.decision_rule_qa_findings (rule_id, finding_type, detail, detected_value, expected_value, status, resolved_by, resolution_note, resolved_at)
    VALUES (e.rule_id, 'LABEL_TEXT_CORRECTED', '[' || e.field || '] ' || e.finding, v_old, e.new_text, 'fixed', 'agronomy review', c_note, now());
    n := n + 1;
  END LOOP;
  IF n <> 23 THEN
    RAISE EXCEPTION 'expected 23 text corrections, got % - nothing changed', n;
  END IF;
END
$mig$$fwd$;
  v_rb constant text := $rbk$DO $rb$
DECLARE
  c_note constant text := 'set by brinjal label-compliance batch';
  c_rb constant text := 'rolled back by ROLLBACK_20261208123000_brinjal_label_compliance.sql';
  n int;
  k int;
  f record;
BEGIN
  -- 1. Text: restore each field from the QA row the batch wrote (only if the field still holds the batch's text).
  n := 0;
  FOR f IN SELECT x.id, x.rule_id, substring(x.detail from '^\[([a-z_]+)\]') AS field, x.detected_value, x.expected_value
             FROM public.decision_rule_qa_findings x
            WHERE x.finding_type = 'LABEL_TEXT_CORRECTED' AND x.status = 'fixed' AND x.resolution_note = c_note
              AND x.rule_id = ANY (ARRAY['BRINJAL_DIAG_HOPPER_ID_001', 'BRINJAL_DIAG_MITE_THRIPS_001', 'BRINJAL_DIS_DAMPING_OFF_001', 'BRINJAL_GATE_FRAC_ROTATION', 'BRINJAL_GATE_IRAC_ROTATION', 'BRINJAL_GATE_MULTI_PEST', 'BRINJAL_GATE_PHI_COMPLIANCE', 'BRINJAL_HARVEST_PHI_001', 'BRINJAL_MGT_NURSERY_PREP_001', 'BRINJAL_MGT_SEED_TREATMENT_001', 'BRINJAL_PEST_BFSB_SPINOSAD_001', 'BRINJAL_PEST_MITE_SPIRO_001', 'BRINJAL_PEST_WHITEFLY_DIAF_001', 'BRINJAL_SAFETY_BANNED_CHEMS', 'BRINJAL_SAFETY_BEE_001', 'BRINJAL_SAFETY_REENTRY_001', 'BRINJAL_SAFETY_TANK_MIX_001', 'BRINJAL_STR_HAIL_001'])
  LOOP
    IF f.field IS NULL OR f.field NOT IN ('action_text', 'cause', 'organic_alternative') THEN
      RAISE EXCEPTION 'QA row % names no allowed field - nothing changed', f.id;
    END IF;
    EXECUTE format('UPDATE public.decision_rules SET %I = $1 WHERE rule_id = $2 AND %I = $3', f.field, f.field)
      USING f.detected_value, f.rule_id, f.expected_value;
    GET DIAGNOSTICS k = ROW_COUNT;
    IF k <> 1 THEN
      RAISE EXCEPTION '% % no longer holds the batch text - nothing changed', f.rule_id, f.field;
    END IF;
    UPDATE public.decision_rule_qa_findings SET status = 'open', resolution_note = c_note || '; ' || c_rb WHERE id = f.id;
    n := n + 1;
  END LOOP;
  IF n <> 23 THEN
    RAISE EXCEPTION 'expected 23 corrected texts, found % - nothing changed', n;
  END IF;

  -- 2. Holds.
  UPDATE public.decision_rules d SET expert_approved = true
   WHERE d.rule_id = ANY (ARRAY['BRINJAL_PEST_JASSID_IMID_001', 'BRINJAL_DIS_LITTLE_LEAF_001', 'BRINJAL_DIS_LEAFCURL_BUPRO_001', 'BRINJAL_PEST_THRIPS_FIP_001', 'BRINJAL_PEST_APHID_THIA_001', 'BRINJAL_DIS_MOSAIC_001', 'BRINJAL_DIS_PHOMOPSIS_FOLIAR_001', 'BRINJAL_DIS_ALT_MANCOZEB_001', 'BRINJAL_DIS_CERCO_MANCOZEB_001', 'BRINJAL_PEST_LACEWING_NEEM_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_001', 'BRINJAL_WEED_PRE_EM_PENDI_001', 'BRINJAL_DIS_PM_SULPHUR_001']) AND d.expert_approved IS FALSE
     AND EXISTS (SELECT 1 FROM public.decision_rule_qa_findings x
                  WHERE x.rule_id = d.rule_id AND x.finding_type = 'LABEL_CLAIM_ABSENT' AND x.status = 'open' AND x.resolution_note IS NULL);
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 13 THEN
    RAISE EXCEPTION 'expected 13 held rules, found % - nothing changed', n;
  END IF;
  UPDATE public.decision_rule_qa_findings x
     SET resolution_note = 'hold ' || c_rb || '; the label finding itself still stands'
   WHERE x.rule_id = ANY (ARRAY['BRINJAL_PEST_JASSID_IMID_001', 'BRINJAL_DIS_LITTLE_LEAF_001', 'BRINJAL_DIS_LEAFCURL_BUPRO_001', 'BRINJAL_PEST_THRIPS_FIP_001', 'BRINJAL_PEST_APHID_THIA_001', 'BRINJAL_DIS_MOSAIC_001', 'BRINJAL_DIS_PHOMOPSIS_FOLIAR_001', 'BRINJAL_DIS_ALT_MANCOZEB_001', 'BRINJAL_DIS_CERCO_MANCOZEB_001', 'BRINJAL_PEST_LACEWING_NEEM_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_001', 'BRINJAL_WEED_PRE_EM_PENDI_001', 'BRINJAL_DIS_PM_SULPHUR_001']) AND x.finding_type = 'LABEL_CLAIM_ABSENT' AND x.status = 'open' AND x.resolution_note IS NULL;

  -- 3. Spinosad PHI and dose.
  UPDATE public.decision_rules d
     SET phi_status = 'PHI_REQUIRED_UNVERIFIED', phi_source = NULL, phi_verified_at = NULL, phi_verified_by = NULL,
         dosage_per_acre = '60 ml'
   WHERE d.rule_id = 'BRINJAL_PEST_BFSB_SPINOSAD_001' AND d.phi_status = 'PHI_REQUIRED_VERIFIED' AND d.dosage_per_acre = '65-75 ml'
     AND d.phi_verified_by = 'agronomy review, owner approved';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN
    RAISE EXCEPTION 'expected the spinosad rule in its batch state, found % - nothing changed', n;
  END IF;
  UPDATE public.decision_rule_qa_findings x
     SET status = 'open', resolution_note = c_note || '; ' || c_rb
   WHERE x.rule_id = 'BRINJAL_PEST_BFSB_SPINOSAD_001' AND x.finding_type IN ('PHI_STATUS_ENRICHED', 'DOSE_LABEL_MISMATCH')
     AND x.status = 'fixed' AND x.resolution_note = c_note;
END
$rb$$rbk$;
  v_before jsonb;
  v_after jsonb;
  v_serv_before int;
  v_serv_after int;
  v_qa text;
  v_touched int;
  v_held text;
  v_spin text;
  v_texts int;
  v_mentions text;
  v_orphans text;
  v_reg_same boolean;
  v_second text;
  v_rb_same text;
BEGIN
  SELECT jsonb_object_agg(d.rule_id, jsonb_build_object('ea', d.expert_approved, 'phi_status', d.phi_status, 'phi_days', d.phi_days,
         'phi_source', d.phi_source, 'phi_by', d.phi_verified_by, 'phi_at', d.phi_verified_at, 'dose', d.dosage_per_acre,
         'reg', d.regulatory_status, 'active', d.is_active, 'act', md5(d.action_text), 'cause', md5(d.cause), 'org', md5(d.organic_alternative)))
    FROM public.decision_rules d WHERE d.rule_id = ANY (ARRAY['BRINJAL_DIAG_HOPPER_ID_001', 'BRINJAL_DIAG_MITE_THRIPS_001', 'BRINJAL_DIS_ALT_MANCOZEB_001', 'BRINJAL_DIS_CERCO_MANCOZEB_001', 'BRINJAL_DIS_DAMPING_OFF_001', 'BRINJAL_DIS_LEAFCURL_BUPRO_001', 'BRINJAL_DIS_LITTLE_LEAF_001', 'BRINJAL_DIS_MOSAIC_001', 'BRINJAL_DIS_PHOMOPSIS_FOLIAR_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_001', 'BRINJAL_DIS_PM_SULPHUR_001', 'BRINJAL_GATE_FRAC_ROTATION', 'BRINJAL_GATE_IRAC_ROTATION', 'BRINJAL_GATE_MULTI_PEST', 'BRINJAL_GATE_PHI_COMPLIANCE', 'BRINJAL_HARVEST_PHI_001', 'BRINJAL_MGT_NURSERY_PREP_001', 'BRINJAL_MGT_SEED_TREATMENT_001', 'BRINJAL_PEST_APHID_THIA_001', 'BRINJAL_PEST_BFSB_SPINOSAD_001', 'BRINJAL_PEST_JASSID_IMID_001', 'BRINJAL_PEST_LACEWING_NEEM_001', 'BRINJAL_PEST_MITE_SPIRO_001', 'BRINJAL_PEST_THRIPS_FIP_001', 'BRINJAL_PEST_WHITEFLY_DIAF_001', 'BRINJAL_SAFETY_BANNED_CHEMS', 'BRINJAL_SAFETY_BEE_001', 'BRINJAL_SAFETY_REENTRY_001', 'BRINJAL_SAFETY_TANK_MIX_001', 'BRINJAL_STR_HAIL_001', 'BRINJAL_WEED_PRE_EM_PENDI_001']) INTO v_before;
  SELECT count(*) INTO v_serv_before FROM public.decision_rules d WHERE lower(d.crop_code) = 'brinjal' AND d.is_farmer_servable;

  EXECUTE v_fwd;

  SELECT count(*) INTO v_serv_after FROM public.decision_rules d WHERE lower(d.crop_code) = 'brinjal' AND d.is_farmer_servable;
  SELECT string_agg(z.finding_type || ' ' || z.c, ', ' ORDER BY z.finding_type) INTO v_qa
    FROM (SELECT f.finding_type, count(*) c FROM public.decision_rule_qa_findings f
           WHERE f.created_at = now() AND f.rule_id = ANY (ARRAY['BRINJAL_DIAG_HOPPER_ID_001', 'BRINJAL_DIAG_MITE_THRIPS_001', 'BRINJAL_DIS_ALT_MANCOZEB_001', 'BRINJAL_DIS_CERCO_MANCOZEB_001', 'BRINJAL_DIS_DAMPING_OFF_001', 'BRINJAL_DIS_LEAFCURL_BUPRO_001', 'BRINJAL_DIS_LITTLE_LEAF_001', 'BRINJAL_DIS_MOSAIC_001', 'BRINJAL_DIS_PHOMOPSIS_FOLIAR_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_001', 'BRINJAL_DIS_PM_SULPHUR_001', 'BRINJAL_GATE_FRAC_ROTATION', 'BRINJAL_GATE_IRAC_ROTATION', 'BRINJAL_GATE_MULTI_PEST', 'BRINJAL_GATE_PHI_COMPLIANCE', 'BRINJAL_HARVEST_PHI_001', 'BRINJAL_MGT_NURSERY_PREP_001', 'BRINJAL_MGT_SEED_TREATMENT_001', 'BRINJAL_PEST_APHID_THIA_001', 'BRINJAL_PEST_BFSB_SPINOSAD_001', 'BRINJAL_PEST_JASSID_IMID_001', 'BRINJAL_PEST_LACEWING_NEEM_001', 'BRINJAL_PEST_MITE_SPIRO_001', 'BRINJAL_PEST_THRIPS_FIP_001', 'BRINJAL_PEST_WHITEFLY_DIAF_001', 'BRINJAL_SAFETY_BANNED_CHEMS', 'BRINJAL_SAFETY_BEE_001', 'BRINJAL_SAFETY_REENTRY_001', 'BRINJAL_SAFETY_TANK_MIX_001', 'BRINJAL_STR_HAIL_001', 'BRINJAL_WEED_PRE_EM_PENDI_001']) GROUP BY f.finding_type) z;
  SELECT count(*) INTO v_touched FROM public.decision_rules d WHERE d.updated_at = now();
  SELECT string_agg(d.rule_id || ' servable=' || d.is_farmer_servable, E'\n' ORDER BY d.rule_id) INTO v_held
    FROM public.decision_rules d WHERE d.rule_id = ANY (ARRAY['BRINJAL_PEST_JASSID_IMID_001', 'BRINJAL_DIS_LITTLE_LEAF_001', 'BRINJAL_DIS_LEAFCURL_BUPRO_001', 'BRINJAL_PEST_THRIPS_FIP_001', 'BRINJAL_PEST_APHID_THIA_001', 'BRINJAL_DIS_MOSAIC_001', 'BRINJAL_DIS_PHOMOPSIS_FOLIAR_001', 'BRINJAL_DIS_ALT_MANCOZEB_001', 'BRINJAL_DIS_CERCO_MANCOZEB_001', 'BRINJAL_PEST_LACEWING_NEEM_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_001', 'BRINJAL_WEED_PRE_EM_PENDI_001', 'BRINJAL_DIS_PM_SULPHUR_001']);
  SELECT d.rule_id || ' servable=' || d.is_farmer_servable || ' phi=' || d.phi_status || '/' || d.phi_days || ' dose=' || d.dosage_per_acre
         || E'\n  phi_source: ' || d.phi_source || E'\n  action_text: ' || d.action_text
    INTO v_spin FROM public.decision_rules d WHERE d.rule_id = 'BRINJAL_PEST_BFSB_SPINOSAD_001';
  SELECT count(*) INTO v_texts FROM public.decision_rule_qa_findings f
   WHERE f.created_at = now() AND f.finding_type = 'LABEL_TEXT_CORRECTED'
     AND f.expected_value = (SELECT CASE substring(f.detail from '^\[([a-z_]+)\]') WHEN 'action_text' THEN d.action_text WHEN 'cause' THEN d.cause ELSE d.organic_alternative END
                               FROM public.decision_rules d WHERE d.rule_id = f.rule_id);
  SELECT coalesce(string_agg(d.rule_id || ': ' || (SELECT string_agg(DISTINCT lower(m[1]), ',') FROM regexp_matches(
           coalesce(d.action_text, '') || ' ' || coalesce(d.cause, '') || ' ' || coalesce(d.organic_alternative, ''), '(imidacloprid|buprofezin|fipronil|mancozeb|hexaconazole|chlorothalonil|copper|bordeaux|sulphur|sulfur|carboxin|thiram|tebufenozide|pendimethalin|thiamethoxam|epoxiconazole|difenoconazole)', 'gi') m),
           E'\n' ORDER BY d.rule_id), 'none') INTO v_mentions
    FROM public.decision_rules d
   WHERE lower(d.crop_code) = 'brinjal' AND d.is_farmer_servable
     AND (coalesce(d.action_text, '') || ' ' || coalesce(d.cause, '') || ' ' || coalesce(d.organic_alternative, '')) ~* '(imidacloprid|buprofezin|fipronil|mancozeb|hexaconazole|chlorothalonil|copper|bordeaux|sulphur|sulfur|carboxin|thiram|tebufenozide|pendimethalin|thiamethoxam|epoxiconazole|difenoconazole)';
  SELECT jsonb_object_agg(d.rule_id, jsonb_build_object('ea', d.expert_approved, 'phi_status', d.phi_status, 'phi_days', d.phi_days,
         'phi_source', d.phi_source, 'phi_by', d.phi_verified_by, 'phi_at', d.phi_verified_at, 'dose', d.dosage_per_acre,
         'reg', d.regulatory_status, 'active', d.is_active, 'act', md5(d.action_text), 'cause', md5(d.cause), 'org', md5(d.organic_alternative)))
    FROM public.decision_rules d WHERE d.rule_id = ANY (ARRAY['BRINJAL_DIAG_HOPPER_ID_001', 'BRINJAL_DIAG_MITE_THRIPS_001', 'BRINJAL_DIS_ALT_MANCOZEB_001', 'BRINJAL_DIS_CERCO_MANCOZEB_001', 'BRINJAL_DIS_DAMPING_OFF_001', 'BRINJAL_DIS_LEAFCURL_BUPRO_001', 'BRINJAL_DIS_LITTLE_LEAF_001', 'BRINJAL_DIS_MOSAIC_001', 'BRINJAL_DIS_PHOMOPSIS_FOLIAR_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_001', 'BRINJAL_DIS_PM_SULPHUR_001', 'BRINJAL_GATE_FRAC_ROTATION', 'BRINJAL_GATE_IRAC_ROTATION', 'BRINJAL_GATE_MULTI_PEST', 'BRINJAL_GATE_PHI_COMPLIANCE', 'BRINJAL_HARVEST_PHI_001', 'BRINJAL_MGT_NURSERY_PREP_001', 'BRINJAL_MGT_SEED_TREATMENT_001', 'BRINJAL_PEST_APHID_THIA_001', 'BRINJAL_PEST_BFSB_SPINOSAD_001', 'BRINJAL_PEST_JASSID_IMID_001', 'BRINJAL_PEST_LACEWING_NEEM_001', 'BRINJAL_PEST_MITE_SPIRO_001', 'BRINJAL_PEST_THRIPS_FIP_001', 'BRINJAL_PEST_WHITEFLY_DIAF_001', 'BRINJAL_SAFETY_BANNED_CHEMS', 'BRINJAL_SAFETY_BEE_001', 'BRINJAL_SAFETY_REENTRY_001', 'BRINJAL_SAFETY_TANK_MIX_001', 'BRINJAL_STR_HAIL_001', 'BRINJAL_WEED_PRE_EM_PENDI_001']) INTO v_after;
  SELECT bool_and((v_before->k->>'reg') IS NOT DISTINCT FROM (v_after->k->>'reg')) INTO v_reg_same FROM jsonb_object_keys(v_before) k;
  SELECT coalesce(string_agg(z.hypothesis_id, ', ' ORDER BY z.hypothesis_id), 'none') INTO v_orphans
    FROM (SELECT m.hypothesis_id FROM public.hypothesis_rule_mapping m JOIN public.decision_rules d ON d.rule_id = m.rule_id
           WHERE m.hypothesis_id IN (SELECT m2.hypothesis_id FROM public.hypothesis_rule_mapping m2 WHERE m2.rule_id = ANY (ARRAY['BRINJAL_DIAG_HOPPER_ID_001', 'BRINJAL_DIAG_MITE_THRIPS_001', 'BRINJAL_DIS_ALT_MANCOZEB_001', 'BRINJAL_DIS_CERCO_MANCOZEB_001', 'BRINJAL_DIS_DAMPING_OFF_001', 'BRINJAL_DIS_LEAFCURL_BUPRO_001', 'BRINJAL_DIS_LITTLE_LEAF_001', 'BRINJAL_DIS_MOSAIC_001', 'BRINJAL_DIS_PHOMOPSIS_FOLIAR_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_001', 'BRINJAL_DIS_PM_SULPHUR_001', 'BRINJAL_GATE_FRAC_ROTATION', 'BRINJAL_GATE_IRAC_ROTATION', 'BRINJAL_GATE_MULTI_PEST', 'BRINJAL_GATE_PHI_COMPLIANCE', 'BRINJAL_HARVEST_PHI_001', 'BRINJAL_MGT_NURSERY_PREP_001', 'BRINJAL_MGT_SEED_TREATMENT_001', 'BRINJAL_PEST_APHID_THIA_001', 'BRINJAL_PEST_BFSB_SPINOSAD_001', 'BRINJAL_PEST_JASSID_IMID_001', 'BRINJAL_PEST_LACEWING_NEEM_001', 'BRINJAL_PEST_MITE_SPIRO_001', 'BRINJAL_PEST_THRIPS_FIP_001', 'BRINJAL_PEST_WHITEFLY_DIAF_001', 'BRINJAL_SAFETY_BANNED_CHEMS', 'BRINJAL_SAFETY_BEE_001', 'BRINJAL_SAFETY_REENTRY_001', 'BRINJAL_SAFETY_TANK_MIX_001', 'BRINJAL_STR_HAIL_001', 'BRINJAL_WEED_PRE_EM_PENDI_001']))
           GROUP BY m.hypothesis_id HAVING count(*) FILTER (WHERE d.is_farmer_servable) = 0) z;

  BEGIN
    EXECUTE v_fwd;
    v_second := 'RAN AGAIN - the guard did not stop it';
  EXCEPTION WHEN OTHERS THEN
    v_second := 'refused: ' || SQLERRM;
  END;

  EXECUTE v_rb;
  SELECT jsonb_object_agg(d.rule_id, jsonb_build_object('ea', d.expert_approved, 'phi_status', d.phi_status, 'phi_days', d.phi_days,
         'phi_source', d.phi_source, 'phi_by', d.phi_verified_by, 'phi_at', d.phi_verified_at, 'dose', d.dosage_per_acre,
         'reg', d.regulatory_status, 'active', d.is_active, 'act', md5(d.action_text), 'cause', md5(d.cause), 'org', md5(d.organic_alternative)))
    FROM public.decision_rules d WHERE d.rule_id = ANY (ARRAY['BRINJAL_DIAG_HOPPER_ID_001', 'BRINJAL_DIAG_MITE_THRIPS_001', 'BRINJAL_DIS_ALT_MANCOZEB_001', 'BRINJAL_DIS_CERCO_MANCOZEB_001', 'BRINJAL_DIS_DAMPING_OFF_001', 'BRINJAL_DIS_LEAFCURL_BUPRO_001', 'BRINJAL_DIS_LITTLE_LEAF_001', 'BRINJAL_DIS_MOSAIC_001', 'BRINJAL_DIS_PHOMOPSIS_FOLIAR_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_001', 'BRINJAL_DIS_PM_SULPHUR_001', 'BRINJAL_GATE_FRAC_ROTATION', 'BRINJAL_GATE_IRAC_ROTATION', 'BRINJAL_GATE_MULTI_PEST', 'BRINJAL_GATE_PHI_COMPLIANCE', 'BRINJAL_HARVEST_PHI_001', 'BRINJAL_MGT_NURSERY_PREP_001', 'BRINJAL_MGT_SEED_TREATMENT_001', 'BRINJAL_PEST_APHID_THIA_001', 'BRINJAL_PEST_BFSB_SPINOSAD_001', 'BRINJAL_PEST_JASSID_IMID_001', 'BRINJAL_PEST_LACEWING_NEEM_001', 'BRINJAL_PEST_MITE_SPIRO_001', 'BRINJAL_PEST_THRIPS_FIP_001', 'BRINJAL_PEST_WHITEFLY_DIAF_001', 'BRINJAL_SAFETY_BANNED_CHEMS', 'BRINJAL_SAFETY_BEE_001', 'BRINJAL_SAFETY_REENTRY_001', 'BRINJAL_SAFETY_TANK_MIX_001', 'BRINJAL_STR_HAIL_001', 'BRINJAL_WEED_PRE_EM_PENDI_001']) INTO v_after;
  SELECT CASE WHEN v_after = v_before THEN 'yes - all 31 rules equal the snapshot' ELSE 'NO - they differ' END INTO v_rb_same;

  RAISE EXCEPTION 'DRYRUN %', 'brinjal label-compliance batch, rolled back. statement md5 ' || md5(v_fwd) || ', rollback md5 ' || md5(v_rb)
    || E'\n' || 'brinjal rules served to farmers: ' || v_serv_before || ' -> ' || v_serv_after
    || E'\n' || 'qa findings written: ' || coalesce(v_qa, 'none') || '; decision_rules rows changed: ' || v_touched
    || '; regulatory_status unchanged: ' || coalesce(v_reg_same::text, 'null')
    || E'\n' || 'held rules:' || E'\n' || v_held
    || E'\n' || 'verified rule: ' || v_spin
    || E'\n' || 'corrected texts now in place: ' || v_texts || ' of 23'
    || E'\n' || 'served brinjal rules whose text still names one of the off-label products (check each is a warning, not advice):' || E'\n' || v_mentions
    || E'\n' || 'hypotheses left with no servable rule: ' || v_orphans
    || E'\n' || 'second run: ' || v_second
    || E'\n' || 'ROLLBACK restores the rules: ' || v_rb_same;
END
$dryrun$;
