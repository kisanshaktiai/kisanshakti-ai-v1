-- DRY RUN for 20261210135307_brinjal_label_rules_1b.sql - changes nothing: the block ends with RAISE EXCEPTION 'DRYRUN ...'.
-- REPO: kisanshaktiai/kisanshakti-ai-v1 (farmer app). One DO block, no TEMP tables, no session state.
--
-- RESULT of the run on the shared project:
--   DRYRUN brinjal batch 1b, rolled back. statement md5 f4f40843e58b71975d0db52263a6e0ad, rollback md5 09fef9ebf0e2747360a9f6b7726b533d
--   brinjal rules served to farmers: 121 -> 128 (after ROLLBACK: 121)
--   decision_rules rows inserted or changed: 9; held rules changed by the batch: 0
--   trigger and scope fields against the superseded rule: same for all 7 new rules
--   mappings: 8 (aphid rule mapped to aphid only, not mosaic)
--   evidence rows per rule: ALT 3, CERCO 3, LITTLE_LEAF_CULTURAL 1, PHOMOPSIS_SEED_HWT 1, APHID 4, JASSID 4, THRIPS 4 (20 total)
--   qa rows written: LABEL_RECHECK_STILL_HELD 6, LABEL_TEXT_EXTENDED 2, REPORT_CORRECTION 1, SUPERSEDED_BY_LABEL_RULE 7
--   servable rules per hypothesis: ALTERNARIA 6, APHID 7, CERCOSPORA 6, JASSID 9, LACEWING 0, LEAF_CURL_VIRUS 2, LITTLE_LEAF 3, MOSAIC_VIRUS 1, PHOMOPSIS 8, THRIPS 7
--   second run: refused: 7 of the new rules already exist - nothing changed
--   ROLLBACK restores the existing rules: yes - the 13 held rules and the 2 text rules equal the snapshot

DO $dryrun$
DECLARE
  v_fwd constant text := $fwd$DO $mig$
DECLARE
  c_note constant text := 'stepB batch 1b brinjal label rules 2026-12-08';
  n int;
  e record;
  v_old text;
  v_cols text;
BEGIN
  -- 0. Guards: nothing of this batch exists yet, and the thirteen rules are still held as batch 1 left them.
  SELECT count(*) INTO n FROM public.decision_rules WHERE rule_id = ANY (ARRAY['BRINJAL_PEST_JASSID_AFIDO_001', 'BRINJAL_PEST_THRIPS_BROF_001', 'BRINJAL_PEST_APHID_FLONI_001', 'BRINJAL_DIS_ALT_TEBUTRIF_001', 'BRINJAL_DIS_CERCO_TEBUTRIF_001', 'BRINJAL_DIS_LITTLE_LEAF_CULTURAL_NIPHM_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_HWT_NIPHM_001']);
  IF n <> 0 THEN
    RAISE EXCEPTION '% of the new rules already exist - nothing changed', n;
  END IF;
  SELECT count(*) INTO n FROM public.decision_rules d
   WHERE d.rule_id = ANY (ARRAY['BRINJAL_PEST_JASSID_IMID_001', 'BRINJAL_PEST_THRIPS_FIP_001', 'BRINJAL_PEST_APHID_THIA_001', 'BRINJAL_DIS_ALT_MANCOZEB_001', 'BRINJAL_DIS_CERCO_MANCOZEB_001', 'BRINJAL_DIS_LITTLE_LEAF_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_001', 'BRINJAL_DIS_LEAFCURL_BUPRO_001', 'BRINJAL_PEST_LACEWING_NEEM_001', 'BRINJAL_DIS_MOSAIC_001', 'BRINJAL_DIS_PHOMOPSIS_FOLIAR_001', 'BRINJAL_WEED_PRE_EM_PENDI_001', 'BRINJAL_DIS_PM_SULPHUR_001']) AND d.is_active AND d.expert_approved IS FALSE AND NOT d.is_farmer_servable
     AND EXISTS (SELECT 1 FROM public.decision_rule_qa_findings x WHERE x.rule_id = d.rule_id AND x.finding_type = 'LABEL_CLAIM_ABSENT' AND x.status = 'open');
  IF n <> 13 THEN
    RAISE EXCEPTION 'expected 13 held rules, found % - nothing changed', n;
  END IF;
  SELECT count(*) INTO n FROM public.knowledge_sources WHERE source_code = ANY (ARRAY['CIBRC_MAJOR_USES_INSECTICIDES_2026_03_31', 'CIBRC_MAJOR_USES_FUNGICIDES_2026_03_31', 'NIPHM_BRINJAL_IPM']) AND is_active;
  IF n <> 3 THEN
    RAISE EXCEPTION 'expected 3 registered sources, found % - nothing changed', n;
  END IF;

  -- 1. Sources: the 30.09.2025 lists (second reading of each label row) and PPDB (mode of action, bee toxicity).
  INSERT INTO public.knowledge_sources (source_code, title, publisher, authority_tier, source_type, url, document_ref, publication_year,
                                        accessed_on, currency_checked_on, notes, is_active)
  VALUES
    ('CIBRC_MAJOR_USES_INSECTICIDES_2025_09_30', 'Major Uses of Pesticides (Insecticides) registered under the Insecticides Act 1968, upto 30.09.2025', 'Central Insecticides Board & Registration Committee (copy hosted by Junagadh Agricultural University)', 1, 'regulatory', 'https://new.jau.in/storage/document/dynamic_document//residue_insecticide_30092025_20251226_783.pdf', NULL, 2025, current_date, current_date, 'Earlier edition, used as the second reading of each brinjal label row.', true),
    ('CIBRC_MAJOR_USES_FUNGICIDES_2025_09_30', 'Major Uses of Pesticides (Fungicides) registered under the Insecticides Act 1968, upto 30.09.2025', 'Central Insecticides Board & Registration Committee (copy hosted by Junagadh Agricultural University)', 1, 'regulatory', 'https://new.jau.in/storage/document/dynamic_document//residue_fungicide_30092025_20251226_781.pdf', NULL, 2025, current_date, current_date, 'Earlier edition, used as the second reading of each brinjal label row.', true),
    ('PPDB_HERTFORDSHIRE', 'PPDB: Pesticide Properties DataBase', 'Agriculture & Environment Research Unit, University of Hertfordshire', 3, 'peer_reviewed', 'https://sitem.herts.ac.uk/aeru/ppdb/', 'reports 2636 afidopyropen, 321 flonicamid, 3091 broflanilide, 610 tebuconazole, 664 trifloxystrobin', NULL, current_date, current_date, 'Used only for mode-of-action class and honeybee acute toxicity. Not a source of dose or waiting period.', true)
  ON CONFLICT (source_code) DO NOTHING;

  -- 2. Seven new rules. Each copies its held rule (crop, stages, trigger, thresholds) and replaces the advice with the
  --    label row or the NIPHM practice. The held rules are not changed.
  -- The column list is read from the table: every column except id, created_at, updated_at, version_hash, last_backup_at
  --    (defaults and triggers set them) and the generated rule_id_lc and is_farmer_servable.
  SELECT string_agg(quote_ident(c.column_name), ', ' ORDER BY c.ordinal_position) INTO v_cols
    FROM information_schema.columns c
   WHERE c.table_schema = 'public' AND c.table_name = 'decision_rules' AND c.is_generated = 'NEVER'
     AND c.column_name NOT IN ('id', 'created_at', 'updated_at', 'version_hash', 'last_backup_at');
  SELECT count(*) INTO n FROM information_schema.columns c
   WHERE c.table_schema = 'public' AND c.table_name = 'decision_rules' AND c.is_generated = 'NEVER'
     AND c.column_name NOT IN ('id', 'created_at', 'updated_at', 'version_hash', 'last_backup_at');
  IF n <> 178 THEN
    RAISE EXCEPTION 'decision_rules has % copyable columns, expected 178 - nothing changed', n;
  END IF;
  FOR e IN SELECT * FROM (VALUES
    ('BRINJAL_PEST_JASSID_IMID_001', 'BRINJAL_PEST_JASSID_AFIDO_001', jsonb_build_object('rule_id', 'BRINJAL_PEST_JASSID_AFIDO_001', 'rule_id_v2', NULL::text, 'i18n_key', 'BRINJAL_PEST_JASSID_AFIDO_001_ACTION', 'supersedes_rule_id', 'BRINJAL_PEST_JASSID_IMID_001', 'cause', 'Jassids (leafhoppers) on brinjal at the level that needs a spray. Afidopyropen 50 g/L DC has a CIB&RC label claim on brinjal for whitefly and jassids.', 'action_text', 'Spray Afidopyropen 50 g/L DC at 400 ml per acre in 200 to 300 litres of water (label: 1000 ml per hectare in 500 to 750 litres). Waiting period before picking: 1 day. The national brinjal IPM package lists NSKE 5 percent spray for jassids and says insecticides should be used only as a last resort.', 'reason_text', 'Afidopyropen is on the CIB&RC brinjal label for jassids with a 1-day waiting period and has low acute toxicity to honeybees (PPDB).', 'scientific_basis', 'Afidopyropen is an IRAC group 9D chordotonal organ TRPV channel modulator that disrupts feeding (PPDB).', 'scientific_source', 'CIB&RC Major Uses of Pesticides (Insecticides) upto 31.03.2026; same row in the 30.09.2025 edition', 'icar_package', NULL::text, 'icar_package_ref', NULL::text, 'university_source', NULL::text, 'research_paper_ref', NULL::text, 'alternatives', NULL::text, 'knowledge_text', NULL::text, 'contraindications', NULL::text, 'compile_notes', NULL::text, 'expert_approved', true, 'approval_date', now(), 'field_validated', false, 'validation_trials', 0, 'deprecated_at', NULL::text, 'deprecation_reason', NULL::text, 'regulatory_status', 'approved', 'reentry_interval_hours', NULL::text, 'phi_source', 'CIBRC_MAJOR_USES_INSECTICIDES_2026_03_31: Afidopyropen 50 g/L DC brinjal whitefly, jassids 50 g a.i./ha, 1000 ml/ha in 500-750 L water, waiting period 1 d; same row in the 30.09.2025 edition', 'input_cost_per_acre_min', NULL::text, 'input_cost_per_acre_max', NULL::text, 'material_cost_per_acre_min', NULL::text, 'material_cost_per_acre_max', NULL::text, 'total_cost_estimated', NULL::text, 'roi_cost_saved_min', NULL::text, 'roi_cost_saved_max', NULL::text, 'roi_yield_gain_pct', NULL::text, 'roi_yield_risk_pct', NULL::text, 'roi_net_score', NULL::text, 'active_ingredient', 'Afidopyropen 50 g/L DC', 'chemical_class', 'IRAC 9D', 'mode_of_action', 'Chordotonal organ TRPV channel modulator, stops feeding (IRAC 9D)', 'resistance_group', '9D', 'dosage_per_acre', '400 ml', 'water_volume_per_acre', '200-300 L', 'phi_days', 1, 'phi_status', 'PHI_REQUIRED_VERIFIED', 'phi_verified_at', now(), 'phi_verified_by', 'agronomy review, owner approved', 'bee_toxicity', 'low', 'aquatic_toxicity', NULL::text, 'input_class', 'synthetic', 'organic_alternative', 'NSKE 5 percent spray (national brinjal IPM package)') || jsonb_build_object('approved_by', 'agronomy review 2026-12-08 (CIB&RC label review: major-uses lists upto 31.03.2026 and 30.09.2025)', 'verification_status', 'verified')),
    ('BRINJAL_PEST_THRIPS_FIP_001', 'BRINJAL_PEST_THRIPS_BROF_001', jsonb_build_object('rule_id', 'BRINJAL_PEST_THRIPS_BROF_001', 'rule_id_v2', NULL::text, 'i18n_key', 'BRINJAL_PEST_THRIPS_BROF_001_ACTION', 'supersedes_rule_id', 'BRINJAL_PEST_THRIPS_FIP_001', 'cause', 'Thrips on brinjal at the level that needs a spray. Broflanilide 300 g/L SC has a CIB&RC label claim on brinjal for thrips.', 'action_text', 'Spray Broflanilide 300 g/L SC at 25 to 33 ml per acre in 200 litres of water (label: 62 to 84 ml per hectare in 500 litres). Waiting period before picking: 1 day. This product is highly toxic to bees. The national brinjal IPM package advises blue sticky traps to monitor thrips at regular intervals.', 'reason_text', 'Broflanilide is on the CIB&RC brinjal label for thrips with a 1-day waiting period.', 'scientific_basis', 'Broflanilide is a meta-diamide, IRAC group 30 GABA-gated chloride channel allosteric modulator; high acute toxicity to honeybees (PPDB).', 'scientific_source', 'CIB&RC Major Uses of Pesticides (Insecticides) upto 31.03.2026; same row in the 30.09.2025 edition', 'icar_package', NULL::text, 'icar_package_ref', NULL::text, 'university_source', NULL::text, 'research_paper_ref', NULL::text, 'alternatives', NULL::text, 'knowledge_text', NULL::text, 'contraindications', NULL::text, 'compile_notes', NULL::text, 'expert_approved', true, 'approval_date', now(), 'field_validated', false, 'validation_trials', 0, 'deprecated_at', NULL::text, 'deprecation_reason', NULL::text, 'regulatory_status', 'approved', 'reentry_interval_hours', NULL::text, 'phi_source', 'CIBRC_MAJOR_USES_INSECTICIDES_2026_03_31: Broflanilide 300 g/l SC brinjal thrips (Thrips tabaci) 18.5-25.2 g a.i./ha, 62-84 ml/ha in 500 L water, waiting period 1 d; same row in the 30.09.2025 edition', 'input_cost_per_acre_min', NULL::text, 'input_cost_per_acre_max', NULL::text, 'material_cost_per_acre_min', NULL::text, 'material_cost_per_acre_max', NULL::text, 'total_cost_estimated', NULL::text, 'roi_cost_saved_min', NULL::text, 'roi_cost_saved_max', NULL::text, 'roi_yield_gain_pct', NULL::text, 'roi_yield_risk_pct', NULL::text, 'roi_net_score', NULL::text, 'active_ingredient', 'Broflanilide 300 g/L SC', 'chemical_class', 'Meta-diamide', 'mode_of_action', 'GABA-gated chloride channel allosteric modulator (IRAC 30)', 'resistance_group', '30', 'dosage_per_acre', '25-33 ml', 'water_volume_per_acre', '200 L', 'phi_days', 1, 'phi_status', 'PHI_REQUIRED_VERIFIED', 'phi_verified_at', now(), 'phi_verified_by', 'agronomy review, owner approved', 'bee_toxicity', 'high', 'aquatic_toxicity', NULL::text, 'input_class', 'synthetic', 'organic_alternative', NULL::text) || jsonb_build_object('approved_by', 'agronomy review 2026-12-08 (CIB&RC label review: major-uses lists upto 31.03.2026 and 30.09.2025)', 'verification_status', 'verified')),
    ('BRINJAL_PEST_APHID_THIA_001', 'BRINJAL_PEST_APHID_FLONI_001', jsonb_build_object('rule_id', 'BRINJAL_PEST_APHID_FLONI_001', 'rule_id_v2', NULL::text, 'i18n_key', 'BRINJAL_PEST_APHID_FLONI_001_ACTION', 'supersedes_rule_id', 'BRINJAL_PEST_APHID_THIA_001', 'cause', 'Aphid colonies on brinjal at the level that needs a spray. Flonicamid 50% WG has a CIB&RC label claim on brinjal for aphids, jassids and whitefly.', 'action_text', 'Spray Flonicamid 50% WG at 80 g per acre in 200 litres of water, that is 0.4 g per litre (label: 200 g per hectare in 500 litres). Waiting period before picking: 15 days, so do not use it when a pick is due within 15 days. The national brinjal IPM package also advises conserving aphid parasitoids and releasing first-instar larvae of green lacewing (Chrysoperla carnea) at 4,000 per acre.', 'reason_text', 'Flonicamid is on the CIB&RC brinjal label for aphids with a 15-day waiting period.', 'scientific_basis', 'Flonicamid is an IRAC group 29 chordotonal organ modulator (PPDB).', 'scientific_source', 'CIB&RC Major Uses of Pesticides (Insecticides) upto 31.03.2026; same row in the 30.09.2025 edition', 'icar_package', NULL::text, 'icar_package_ref', NULL::text, 'university_source', NULL::text, 'research_paper_ref', NULL::text, 'alternatives', NULL::text, 'knowledge_text', NULL::text, 'contraindications', NULL::text, 'compile_notes', NULL::text, 'expert_approved', true, 'approval_date', now(), 'field_validated', false, 'validation_trials', 0, 'deprecated_at', NULL::text, 'deprecation_reason', NULL::text, 'regulatory_status', 'approved', 'reentry_interval_hours', NULL::text, 'phi_source', 'CIBRC_MAJOR_USES_INSECTICIDES_2026_03_31: Flonicamid 50% WG brinjal aphids, jassids, whitefly 100 g a.i./ha, 200 g/ha in 500 L water, waiting period 15 d; same row in the 30.09.2025 edition', 'input_cost_per_acre_min', NULL::text, 'input_cost_per_acre_max', NULL::text, 'material_cost_per_acre_min', NULL::text, 'material_cost_per_acre_max', NULL::text, 'total_cost_estimated', NULL::text, 'roi_cost_saved_min', NULL::text, 'roi_cost_saved_max', NULL::text, 'roi_yield_gain_pct', NULL::text, 'roi_yield_risk_pct', NULL::text, 'roi_net_score', NULL::text, 'active_ingredient', 'Flonicamid 50% WG', 'chemical_class', 'IRAC 29', 'mode_of_action', 'Chordotonal organ modulator (IRAC 29)', 'resistance_group', '29', 'dosage_per_acre', '80 g', 'water_volume_per_acre', '200 L', 'phi_days', 15, 'phi_status', 'PHI_REQUIRED_VERIFIED', 'phi_verified_at', now(), 'phi_verified_by', 'agronomy review, owner approved', 'bee_toxicity', 'moderate', 'aquatic_toxicity', NULL::text, 'input_class', 'synthetic', 'organic_alternative', 'Release first-instar larvae of green lacewing (Chrysoperla carnea) at 4,000 per acre (national brinjal IPM package)') || jsonb_build_object('approved_by', 'agronomy review 2026-12-08 (CIB&RC label review: major-uses lists upto 31.03.2026 and 30.09.2025)', 'verification_status', 'verified')),
    ('BRINJAL_DIS_ALT_MANCOZEB_001', 'BRINJAL_DIS_ALT_TEBUTRIF_001', jsonb_build_object('rule_id', 'BRINJAL_DIS_ALT_TEBUTRIF_001', 'rule_id_v2', NULL::text, 'i18n_key', 'BRINJAL_DIS_ALT_TEBUTRIF_001_ACTION', 'supersedes_rule_id', 'BRINJAL_DIS_ALT_MANCOZEB_001', 'cause', 'Alternaria leaf spot on brinjal. Tebuconazole 50% + Trifloxystrobin 25% WG has a CIB&RC label claim on brinjal for leaf spot (Alternaria and Cercospora).', 'action_text', 'Spray Tebuconazole 50% + Trifloxystrobin 25% WG at 140 g per acre in 200 litres of water, that is 0.7 g per litre (label: 350 g per hectare in 500 litres). Waiting period before picking: 5 days.', 'reason_text', 'This product is on the CIB&RC brinjal label for leaf spot (Alternaria and Cercospora) with a 5-day waiting period.', 'scientific_basis', 'Tebuconazole is a triazole sterol biosynthesis inhibitor (FRAC 3) and trifloxystrobin a strobilurin QoI respiration inhibitor (FRAC 11) (PPDB).', 'scientific_source', 'CIB&RC Major Uses of Pesticides (Fungicides) upto 31.03.2026; same row in the 30.09.2025 edition', 'icar_package', NULL::text, 'icar_package_ref', NULL::text, 'university_source', NULL::text, 'research_paper_ref', NULL::text, 'alternatives', NULL::text, 'knowledge_text', NULL::text, 'contraindications', NULL::text, 'compile_notes', NULL::text, 'expert_approved', true, 'approval_date', now(), 'field_validated', false, 'validation_trials', 0, 'deprecated_at', NULL::text, 'deprecation_reason', NULL::text, 'regulatory_status', 'approved', 'reentry_interval_hours', NULL::text, 'phi_source', 'CIBRC_MAJOR_USES_FUNGICIDES_2026_03_31: Tebuconazole 50% + Trifloxystrobin 25% WG brinjal leaf spot (Alternaria sp. and Cercospora sp.) 175 + 87.5 g a.i./ha, 350 g/ha in 500 L water, waiting period 5 d; same row in the 30.09.2025 edition', 'input_cost_per_acre_min', NULL::text, 'input_cost_per_acre_max', NULL::text, 'material_cost_per_acre_min', NULL::text, 'material_cost_per_acre_max', NULL::text, 'total_cost_estimated', NULL::text, 'roi_cost_saved_min', NULL::text, 'roi_cost_saved_max', NULL::text, 'roi_yield_gain_pct', NULL::text, 'roi_yield_risk_pct', NULL::text, 'roi_net_score', NULL::text, 'active_ingredient', 'Tebuconazole 50% + Trifloxystrobin 25% WG', 'chemical_class', 'Triazole + Strobilurin', 'mode_of_action', 'Sterol biosynthesis inhibitor (FRAC 3) + QoI respiration inhibitor (FRAC 11)', 'resistance_group', '3 + 11', 'dosage_per_acre', '140 g', 'water_volume_per_acre', '200 L', 'phi_days', 5, 'phi_status', 'PHI_REQUIRED_VERIFIED', 'phi_verified_at', now(), 'phi_verified_by', 'agronomy review, owner approved', 'bee_toxicity', 'moderate', 'aquatic_toxicity', NULL::text, 'input_class', 'synthetic', 'organic_alternative', NULL::text) || jsonb_build_object('approved_by', 'agronomy review 2026-12-08 (CIB&RC label review: major-uses lists upto 31.03.2026 and 30.09.2025)', 'verification_status', 'verified')),
    ('BRINJAL_DIS_CERCO_MANCOZEB_001', 'BRINJAL_DIS_CERCO_TEBUTRIF_001', jsonb_build_object('rule_id', 'BRINJAL_DIS_CERCO_TEBUTRIF_001', 'rule_id_v2', NULL::text, 'i18n_key', 'BRINJAL_DIS_CERCO_TEBUTRIF_001_ACTION', 'supersedes_rule_id', 'BRINJAL_DIS_CERCO_MANCOZEB_001', 'cause', 'Cercospora leaf spot on brinjal. Tebuconazole 50% + Trifloxystrobin 25% WG has a CIB&RC label claim on brinjal for leaf spot (Alternaria and Cercospora).', 'action_text', 'Spray Tebuconazole 50% + Trifloxystrobin 25% WG at 140 g per acre in 200 litres of water, that is 0.7 g per litre (label: 350 g per hectare in 500 litres). Waiting period before picking: 5 days.', 'reason_text', 'This product is on the CIB&RC brinjal label for leaf spot (Alternaria and Cercospora) with a 5-day waiting period.', 'scientific_basis', 'Tebuconazole is a triazole sterol biosynthesis inhibitor (FRAC 3) and trifloxystrobin a strobilurin QoI respiration inhibitor (FRAC 11) (PPDB).', 'scientific_source', 'CIB&RC Major Uses of Pesticides (Fungicides) upto 31.03.2026; same row in the 30.09.2025 edition', 'icar_package', NULL::text, 'icar_package_ref', NULL::text, 'university_source', NULL::text, 'research_paper_ref', NULL::text, 'alternatives', NULL::text, 'knowledge_text', NULL::text, 'contraindications', NULL::text, 'compile_notes', NULL::text, 'expert_approved', true, 'approval_date', now(), 'field_validated', false, 'validation_trials', 0, 'deprecated_at', NULL::text, 'deprecation_reason', NULL::text, 'regulatory_status', 'approved', 'reentry_interval_hours', NULL::text, 'phi_source', 'CIBRC_MAJOR_USES_FUNGICIDES_2026_03_31: Tebuconazole 50% + Trifloxystrobin 25% WG brinjal leaf spot (Alternaria sp. and Cercospora sp.) 175 + 87.5 g a.i./ha, 350 g/ha in 500 L water, waiting period 5 d; same row in the 30.09.2025 edition', 'input_cost_per_acre_min', NULL::text, 'input_cost_per_acre_max', NULL::text, 'material_cost_per_acre_min', NULL::text, 'material_cost_per_acre_max', NULL::text, 'total_cost_estimated', NULL::text, 'roi_cost_saved_min', NULL::text, 'roi_cost_saved_max', NULL::text, 'roi_yield_gain_pct', NULL::text, 'roi_yield_risk_pct', NULL::text, 'roi_net_score', NULL::text, 'active_ingredient', 'Tebuconazole 50% + Trifloxystrobin 25% WG', 'chemical_class', 'Triazole + Strobilurin', 'mode_of_action', 'Sterol biosynthesis inhibitor (FRAC 3) + QoI respiration inhibitor (FRAC 11)', 'resistance_group', '3 + 11', 'dosage_per_acre', '140 g', 'water_volume_per_acre', '200 L', 'phi_days', 5, 'phi_status', 'PHI_REQUIRED_VERIFIED', 'phi_verified_at', now(), 'phi_verified_by', 'agronomy review, owner approved', 'bee_toxicity', 'moderate', 'aquatic_toxicity', NULL::text, 'input_class', 'synthetic', 'organic_alternative', NULL::text) || jsonb_build_object('approved_by', 'agronomy review 2026-12-08 (CIB&RC label review: major-uses lists upto 31.03.2026 and 30.09.2025)', 'verification_status', 'verified')),
    ('BRINJAL_DIS_LITTLE_LEAF_001', 'BRINJAL_DIS_LITTLE_LEAF_CULTURAL_NIPHM_001', jsonb_build_object('rule_id', 'BRINJAL_DIS_LITTLE_LEAF_CULTURAL_NIPHM_001', 'rule_id_v2', NULL::text, 'i18n_key', 'BRINJAL_DIS_LITTLE_LEAF_CULTURAL_NIPHM_001_ACTION', 'supersedes_rule_id', 'BRINJAL_DIS_LITTLE_LEAF_001', 'cause', 'Little leaf of brinjal is caused by a phytoplasma and carried by the leafhopper Hishimonus phycitis. The national brinjal IPM package manages it by destroying affected plants early, removing solanaceous weed hosts, tolerant varieties and control of the jassid (leafhopper) vector.', 'action_text', 'Pull out and destroy plants showing little leaf in the early stage. Remove solanaceous weeds in and around the field, which are also hosts. Control jassids (leafhoppers), which carry the disease, as advised for jassids. For the next crop choose a tolerant variety.', 'reason_text', 'Affected plants and weed hosts are where the leafhopper picks up the disease, so removing them and controlling the leafhopper stops the spread.', 'scientific_basis', 'NIPHM brinjal IPM package: "Little leaf disease caused by phytoplasma, and vectored by Hishimonus phycitis".', 'scientific_source', 'NIPHM brinjal IPM package p.34', 'icar_package', NULL::text, 'icar_package_ref', NULL::text, 'university_source', NULL::text, 'research_paper_ref', NULL::text, 'alternatives', NULL::text, 'knowledge_text', NULL::text, 'contraindications', NULL::text, 'compile_notes', NULL::text, 'expert_approved', true, 'approval_date', now(), 'field_validated', false, 'validation_trials', 0, 'deprecated_at', NULL::text, 'deprecation_reason', NULL::text, 'regulatory_status', 'approved', 'reentry_interval_hours', NULL::text, 'phi_source', 'cultural practice - no pesticide applied', 'input_cost_per_acre_min', NULL::text, 'input_cost_per_acre_max', NULL::text, 'material_cost_per_acre_min', NULL::text, 'material_cost_per_acre_max', NULL::text, 'total_cost_estimated', NULL::text, 'roi_cost_saved_min', NULL::text, 'roi_cost_saved_max', NULL::text, 'roi_yield_gain_pct', NULL::text, 'roi_yield_risk_pct', NULL::text, 'roi_net_score', NULL::text, 'active_ingredient', NULL::text, 'chemical_class', NULL::text, 'mode_of_action', NULL::text, 'resistance_group', NULL::text, 'dosage_per_acre', NULL::text, 'water_volume_per_acre', NULL::text, 'phi_days', NULL::text, 'phi_status', 'PHI_NOT_APPLICABLE', 'phi_verified_at', NULL::text, 'phi_verified_by', NULL::text, 'bee_toxicity', 'safe', 'aquatic_toxicity', 'safe', 'farmer_safety_level', 'safe', 'input_class', 'cultural') || jsonb_build_object('organic_alternative', NULL::text, 'action_type', 'recommend', 'rule_intent', 'recommendation', 'approved_by', 'agronomy review 2026-12-08 (NIPHM IPM package review; no CIB&RC label product for this use on brinjal)', 'verification_status', 'conditional')),
    ('BRINJAL_DIS_PHOMOPSIS_SEED_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_HWT_NIPHM_001', jsonb_build_object('rule_id', 'BRINJAL_DIS_PHOMOPSIS_SEED_HWT_NIPHM_001', 'rule_id_v2', NULL::text, 'i18n_key', 'BRINJAL_DIS_PHOMOPSIS_SEED_HWT_NIPHM_001_ACTION', 'supersedes_rule_id', 'BRINJAL_DIS_PHOMOPSIS_SEED_001', 'cause', 'The national brinjal IPM package manages Phomopsis blight and fruit rot at the seed stage: seed taken from healthy fruits, followed by hot water treatment of the seed.', 'action_text', 'Take seed only from healthy fruits. Before sowing, treat the seed in hot water at 50 degrees C for 30 minutes; keep to this temperature and time. The CIB&RC list has no seed-dressing fungicide for Phomopsis on brinjal.', 'reason_text', 'Seed from healthy fruits and hot water treatment are the seed-stage measures the national brinjal IPM package gives for Phomopsis.', 'scientific_basis', 'NIPHM brinjal IPM package: "Procuring seeds from healthy fruits followed by hot water treatment of seed at 50 C for 30 minutes."', 'scientific_source', 'NIPHM brinjal IPM package p.33', 'icar_package', NULL::text, 'icar_package_ref', NULL::text, 'university_source', NULL::text, 'research_paper_ref', NULL::text, 'alternatives', NULL::text, 'knowledge_text', NULL::text, 'contraindications', NULL::text, 'compile_notes', NULL::text, 'expert_approved', true, 'approval_date', now(), 'field_validated', false, 'validation_trials', 0, 'deprecated_at', NULL::text, 'deprecation_reason', NULL::text, 'regulatory_status', 'approved', 'reentry_interval_hours', NULL::text, 'phi_source', 'cultural practice - no pesticide applied', 'input_cost_per_acre_min', NULL::text, 'input_cost_per_acre_max', NULL::text, 'material_cost_per_acre_min', NULL::text, 'material_cost_per_acre_max', NULL::text, 'total_cost_estimated', NULL::text, 'roi_cost_saved_min', NULL::text, 'roi_cost_saved_max', NULL::text, 'roi_yield_gain_pct', NULL::text, 'roi_yield_risk_pct', NULL::text, 'roi_net_score', NULL::text, 'active_ingredient', NULL::text, 'chemical_class', NULL::text, 'mode_of_action', NULL::text, 'resistance_group', NULL::text, 'dosage_per_acre', NULL::text, 'water_volume_per_acre', NULL::text, 'phi_days', NULL::text, 'phi_status', 'PHI_NOT_APPLICABLE', 'phi_verified_at', NULL::text, 'phi_verified_by', NULL::text, 'bee_toxicity', 'safe', 'aquatic_toxicity', 'safe', 'farmer_safety_level', 'safe', 'input_class', 'cultural') || jsonb_build_object('organic_alternative', NULL::text, 'action_type', 'recommend', 'rule_intent', 'recommendation', 'approved_by', 'agronomy review 2026-12-08 (NIPHM IPM package review; no CIB&RC label product for this use on brinjal)', 'verification_status', 'conditional'))
  ) AS t(old_id, new_id, ov) LOOP
    EXECUTE format('INSERT INTO public.decision_rules (%s) SELECT %s FROM jsonb_populate_record(NULL::public.decision_rules, $1)', v_cols, v_cols)
      USING (SELECT to_jsonb(o) || e.ov FROM public.decision_rules o
              WHERE o.rule_id = e.old_id AND o.is_active AND o.expert_approved IS FALSE AND lower(o.crop_code) = 'brinjal');
    IF NOT EXISTS (SELECT 1 FROM public.decision_rules WHERE rule_id = e.new_id) THEN
      RAISE EXCEPTION 'held rule % is not in the audited state - nothing changed', e.old_id;
    END IF;
  END LOOP;

  SELECT count(*) INTO n FROM public.decision_rules d
   WHERE d.rule_id = ANY (ARRAY['BRINJAL_PEST_JASSID_AFIDO_001', 'BRINJAL_PEST_THRIPS_BROF_001', 'BRINJAL_PEST_APHID_FLONI_001', 'BRINJAL_DIS_ALT_TEBUTRIF_001', 'BRINJAL_DIS_CERCO_TEBUTRIF_001', 'BRINJAL_DIS_LITTLE_LEAF_CULTURAL_NIPHM_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_HWT_NIPHM_001']) AND d.is_farmer_servable AND d.regulatory_status = 'approved';
  IF n <> 7 THEN
    RAISE EXCEPTION 'expected 7 new rules servable and approved, found % - nothing changed', n;
  END IF;

  -- 3. Link the new rules to the hypotheses their held rules served (aphid rule: aphid only, not mosaic).
  INSERT INTO public.hypothesis_rule_mapping (hypothesis_id, rule_id, priority, context_notes)
  VALUES
    ('HYP_BRINJAL_JASSID_001', 'BRINJAL_PEST_JASSID_AFIDO_001', 1, 'Label product for jassids'),
    ('HYP_BRINJAL_LITTLE_LEAF_001', 'BRINJAL_DIS_LITTLE_LEAF_CULTURAL_NIPHM_001', 1, 'Destroy affected plants, weed hosts, tolerant variety'),
    ('HYP_BRINJAL_LITTLE_LEAF_001', 'BRINJAL_PEST_JASSID_AFIDO_001', 2, 'Jassid (leafhopper) vector control - NIPHM p.34 refers to the jassid section'),
    ('HYP_BRINJAL_THRIPS_001', 'BRINJAL_PEST_THRIPS_BROF_001', 1, 'Label product for thrips'),
    ('HYP_BRINJAL_APHID_001', 'BRINJAL_PEST_APHID_FLONI_001', 1, 'Label product for aphids'),
    ('HYP_BRINJAL_ALTERNARIA_001', 'BRINJAL_DIS_ALT_TEBUTRIF_001', 1, 'Label product for Alternaria leaf spot'),
    ('HYP_BRINJAL_CERCOSPORA_001', 'BRINJAL_DIS_CERCO_TEBUTRIF_001', 1, 'Label product for Cercospora leaf spot'),
    ('HYP_BRINJAL_PHOMOPSIS_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_HWT_NIPHM_001', 1, 'Healthy seed and hot water seed treatment');

  -- 4. Evidence: label row (primary), the earlier edition, PPDB and NIPHM (corroborating).
  INSERT INTO public.rule_source_evidence (rule_id, source_id, evidence_role, claim_supported, added_by)
  SELECT v.rule_id, s.id, v.role, v.claim, 'agronomy review 2026-12-08'
    FROM (VALUES
    ('BRINJAL_PEST_JASSID_AFIDO_001', 'CIBRC_MAJOR_USES_INSECTICIDES_2026_03_31', 'primary', 'Afidopyropen 50 g/L DC | Brinjal | Whitefly, Jassids | a.i. 50 g | formulation 1000 ml | water 500-750 L | waiting period 01 day (per hectare)'),
    ('BRINJAL_PEST_JASSID_AFIDO_001', 'CIBRC_MAJOR_USES_INSECTICIDES_2025_09_30', 'corroborating', 'Afidopyropen 50 g/L DC | Brinjal | Whitefly, Jassids | a.i. 50 g | formulation 1000 ml | water 500-750 L | waiting period 01 day (per hectare) - same row in this earlier edition'),
    ('BRINJAL_PEST_JASSID_AFIDO_001', 'PPDB_HERTFORDSHIRE', 'corroborating', 'Afidopyropen (report 2636): IRAC 9D, chordotonal organ TRPV channel modulator; honeybee acute contact LD50 >200, oral >100 ug per bee (both rated low).'),
    ('BRINJAL_PEST_JASSID_AFIDO_001', 'NIPHM_BRINJAL_IPM', 'corroborating', 'p.29 jassids: "Spray NSKE 5%."; p.37: "Insecticides should be used only as a last resort"'),
    ('BRINJAL_PEST_THRIPS_BROF_001', 'CIBRC_MAJOR_USES_INSECTICIDES_2026_03_31', 'primary', 'Broflanilide 300 g/l SC | Brinjal | Thrips (Thrips tabaci) | a.i. 18.5- 25.2 g | formulation 62-84 ml | water 500 L | waiting period 1 day (per hectare)'),
    ('BRINJAL_PEST_THRIPS_BROF_001', 'CIBRC_MAJOR_USES_INSECTICIDES_2025_09_30', 'corroborating', 'Broflanilide 300 g/l SC | Brinjal | Thrips (Thrips tabaci) | a.i. 18.5- 25.2 g | formulation 62-84 ml | water 500 L | waiting period 1 day (per hectare) - same row in this earlier edition'),
    ('BRINJAL_PEST_THRIPS_BROF_001', 'PPDB_HERTFORDSHIRE', 'corroborating', 'Broflanilide (report 3091): meta-diamide, IRAC 30; honeybee acute contact LD50 0.01, oral 0.015 ug per bee (both rated high).'),
    ('BRINJAL_PEST_THRIPS_BROF_001', 'NIPHM_BRINJAL_IPM', 'corroborating', 'p.36 thrips: "Use blue sticky traps to monitor thrips at regular intervals."'),
    ('BRINJAL_PEST_APHID_FLONI_001', 'CIBRC_MAJOR_USES_INSECTICIDES_2026_03_31', 'primary', 'Flonicamid 50%WG | Brinjal | Aphids (Aphis gossipy), Jassids (Amrasca bigutulla bigutulla), White fly (Bemisia tabaci) | a.i. 100 g | formulation 200 g | water 500 L | waiting period 15 days (per hectare)'),
    ('BRINJAL_PEST_APHID_FLONI_001', 'CIBRC_MAJOR_USES_INSECTICIDES_2025_09_30', 'corroborating', 'Flonicamid 50%WG | Brinjal | Aphids (Aphis gossipy), Jassids (Amrasca bigutulla bigutulla), White fly (Bemisia tabaci) | a.i. 100 g | formulation 200 g | water 500 L | waiting period 15 days (per hectare) - same row in this earlier edition'),
    ('BRINJAL_PEST_APHID_FLONI_001', 'PPDB_HERTFORDSHIRE', 'corroborating', 'Flonicamid (report 321): IRAC 29, chordotonal organ modulator; honeybee acute contact LD50 >100, oral >60.5 ug per bee (rated low, moderate).'),
    ('BRINJAL_PEST_APHID_FLONI_001', 'NIPHM_BRINJAL_IPM', 'corroborating', 'p.28-29 aphids: "Release 1st instar larvae of green lacewing (Chrysoperla carnea) @ 4,000/acre"; "Conserve parasitoids such as Aphidius colemani, Diaeretiella spp., Aphelinus spp. etc."'),
    ('BRINJAL_DIS_ALT_TEBUTRIF_001', 'CIBRC_MAJOR_USES_FUNGICIDES_2026_03_31', 'primary', 'Tebuconazole 50%+ Trifloxystrobin 25%WG | Brinjal | Leaf spot (Alternaria Sp. and Cercospora sp.) | a.i. 175 + 87.5 g | formulation 350 g | water 500 L | waiting period 5 days (per hectare)'),
    ('BRINJAL_DIS_ALT_TEBUTRIF_001', 'CIBRC_MAJOR_USES_FUNGICIDES_2025_09_30', 'corroborating', 'Tebuconazole 50%+ Trifloxystrobin 25%WG | Brinjal | Leaf spot (Alternaria Sp. and Cercospora sp.) | a.i. 175 + 87.5 g | formulation 350 g | water 500 L | waiting period 5 days (per hectare) - same row in this earlier edition'),
    ('BRINJAL_DIS_ALT_TEBUTRIF_001', 'PPDB_HERTFORDSHIRE', 'corroborating', 'Tebuconazole (report 610): triazole, FRAC 3, honeybee acute contact LD50 >200, oral >83.05 ug per bee (rated low, moderate). Trifloxystrobin (report 664): strobilurin, FRAC 11, contact >200, oral >200 ug per bee (rated low, low).'),
    ('BRINJAL_DIS_CERCO_TEBUTRIF_001', 'CIBRC_MAJOR_USES_FUNGICIDES_2026_03_31', 'primary', 'Tebuconazole 50%+ Trifloxystrobin 25%WG | Brinjal | Leaf spot (Alternaria Sp. and Cercospora sp.) | a.i. 175 + 87.5 g | formulation 350 g | water 500 L | waiting period 5 days (per hectare)'),
    ('BRINJAL_DIS_CERCO_TEBUTRIF_001', 'CIBRC_MAJOR_USES_FUNGICIDES_2025_09_30', 'corroborating', 'Tebuconazole 50%+ Trifloxystrobin 25%WG | Brinjal | Leaf spot (Alternaria Sp. and Cercospora sp.) | a.i. 175 + 87.5 g | formulation 350 g | water 500 L | waiting period 5 days (per hectare) - same row in this earlier edition'),
    ('BRINJAL_DIS_CERCO_TEBUTRIF_001', 'PPDB_HERTFORDSHIRE', 'corroborating', 'Tebuconazole (report 610): triazole, FRAC 3, honeybee acute contact LD50 >200, oral >83.05 ug per bee (rated low, moderate). Trifloxystrobin (report 664): strobilurin, FRAC 11, contact >200, oral >200 ug per bee (rated low, low).'),
    ('BRINJAL_DIS_LITTLE_LEAF_CULTURAL_NIPHM_001', 'NIPHM_BRINJAL_IPM', 'primary', 'p.34 little leaf: "Destruction of affected plants in the early stages."; "Eradication of Solanaceous weed hosts"; "Plant tolerant varieties"; "Vector (jassid/leaf hopper) control by spraying insecticides (see jassid/leafhopper)"'),
    ('BRINJAL_DIS_PHOMOPSIS_SEED_HWT_NIPHM_001', 'NIPHM_BRINJAL_IPM', 'primary', 'p.33 Phomopsis: "Procuring seeds from healthy fruits followed by hot water treatment of seed at 50 C for 30 minutes."')
    ) AS v(rule_id, source_code, role, claim)
    JOIN public.knowledge_sources s ON s.source_code = v.source_code;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 20 THEN
    RAISE EXCEPTION 'expected 20 evidence rows, wrote % - nothing changed', n;
  END IF;

  -- 5. The two served waiting-period texts get the new products. Each must still hold the batch 1 text (md5).
  n := 0;
  FOR e IN SELECT * FROM (VALUES
    ('BRINJAL_HARVEST_PHI_001', '822808eaa86df47d32fd05c66c95127b', 'Do NOT pick within PHI of last spray. Brinjal label waiting periods: Afidopyropen and Broflanilide 1 d; Spinosad, Emamectin benzoate, Diafenthiuron and Azadirachtin 1% EC 3 d; Spiromesifen and Tebuconazole + Trifloxystrobin 5 d; Azadirachtin 0.03% WSP 7 d; Flonicamid 15 d; Chlorantraniliprole 22 d. Farm-made neem spray (NSKE or neem oil): 5 d. Bt and other bio-agents: no waiting period. For any other product, follow the waiting period on its label.'),
    ('BRINJAL_GATE_PHI_COMPLIANCE', '31ece319384099398d3eae2b664e3030', 'Block spray when PHI > days-until-next-pick. Pick due within 2 d: only bio-agents with no waiting period (Bt, Trichogramma). Brinjal label waiting periods: Afidopyropen and Broflanilide 1 d; Spinosad, Emamectin benzoate, Diafenthiuron and Azadirachtin 1% EC 3 d; Spiromesifen and Tebuconazole + Trifloxystrobin 5 d; Azadirachtin 0.03% WSP 7 d; Flonicamid 15 d; Chlorantraniliprole 22 d. Farm-made neem spray (NSKE or neem oil): 5 d.')
  ) AS t(rule_id, old_md5, new_text) LOOP
    SELECT d.action_text INTO v_old FROM public.decision_rules d
     WHERE d.rule_id = e.rule_id AND d.is_active AND d.is_farmer_servable FOR UPDATE;
    IF v_old IS NULL OR md5(v_old) <> e.old_md5 THEN
      RAISE EXCEPTION '% action_text is not in the audited state - nothing changed', e.rule_id;
    END IF;
    UPDATE public.decision_rules SET action_text = e.new_text WHERE rule_id = e.rule_id;
    INSERT INTO public.decision_rule_qa_findings (rule_id, finding_type, detail, detected_value, expected_value, status, resolved_by, resolution_note, resolved_at)
    VALUES (e.rule_id, 'LABEL_TEXT_EXTENDED', '[action_text] Waiting periods added for the products of the new label rules: Afidopyropen 1 d, Broflanilide 1 d, Tebuconazole + Trifloxystrobin 5 d, Flonicamid 15 d.',
            v_old, e.new_text, 'fixed', 'agronomy review', c_note, now());
    n := n + 1;
  END LOOP;
  IF n <> 2 THEN
    RAISE EXCEPTION 'expected 2 text updates, got % - nothing changed', n;
  END IF;

  -- 6. QA record. The batch 1 LABEL_CLAIM_ABSENT rows are left exactly as they are (the batch 1 rollback reads them).
  INSERT INTO public.decision_rule_qa_findings (rule_id, finding_type, detail, detected_value, expected_value, status, resolved_by, resolution_note, resolved_at)
  SELECT v.old_id, 'SUPERSEDED_BY_LABEL_RULE', 'This held rule is replaced on the farmer path by ' || v.new_id || '. It stays held (expert_approved false).',
         'held, no label-compliant rule', v.new_id, 'fixed', 'agronomy review', c_note, now()
    FROM (VALUES
    ('BRINJAL_PEST_JASSID_IMID_001', 'BRINJAL_PEST_JASSID_AFIDO_001'),
    ('BRINJAL_PEST_THRIPS_FIP_001', 'BRINJAL_PEST_THRIPS_BROF_001'),
    ('BRINJAL_PEST_APHID_THIA_001', 'BRINJAL_PEST_APHID_FLONI_001'),
    ('BRINJAL_DIS_ALT_MANCOZEB_001', 'BRINJAL_DIS_ALT_TEBUTRIF_001'),
    ('BRINJAL_DIS_CERCO_MANCOZEB_001', 'BRINJAL_DIS_CERCO_TEBUTRIF_001'),
    ('BRINJAL_DIS_LITTLE_LEAF_001', 'BRINJAL_DIS_LITTLE_LEAF_CULTURAL_NIPHM_001'),
    ('BRINJAL_DIS_PHOMOPSIS_SEED_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_HWT_NIPHM_001')
    ) AS v(old_id, new_id);
  INSERT INTO public.decision_rule_qa_findings (rule_id, finding_type, detail, detected_value, expected_value, status, resolution_note)
  SELECT v.rule_id, 'LABEL_RECHECK_STILL_HELD', v.why, 'held', 'a published source that supports a farmer-safe rule', 'needs_expert_review', c_note
    FROM (VALUES
    ('BRINJAL_DIS_LEAFCURL_BUPRO_001', 'No published source in hand for leaf curl management on brinjal: the NIPHM brinjal IPM package has no leaf curl section, and a whitefly label claim (afidopyropen, flonicamid) is a pest claim, not a disease recommendation. Stays held until an ICAR or SAU brinjal source is read.'),
    ('BRINJAL_PEST_LACEWING_NEEM_001', 'The hypothesis names a leaf beetle (Coleoptera: Chrysomelidae). No product has a brinjal label row for it, and the NIPHM package''s lace bug advice is for a different insect (and names phorate, which is banned). Stays held.'),
    ('BRINJAL_DIS_MOSAIC_001', 'No brinjal label row for mosaic or its aphid vector as a virus measure, and the NIPHM brinjal IPM package does not cover mosaic. Stays held.'),
    ('BRINJAL_DIS_PHOMOPSIS_FOLIAR_001', 'Carbendazim 50% WP (leaf spot, fruit rot: 300 g/ha in 600 L) and Zineb 75% WP (blight) are on the brinjal label and in the NIPHM package, but both lists print no waiting period for these rows. Stays held until the waiting period is read from the registered product leaflet.'),
    ('BRINJAL_WEED_PRE_EM_PENDI_001', 'No herbicide has a brinjal row in the CIB&RC herbicide lists upto 30.09.2025 and upto 31.03.2026. Stays held.'),
    ('BRINJAL_DIS_PM_SULPHUR_001', 'No product has a brinjal row for powdery mildew in the fungicide lists, and the NIPHM brinjal IPM package does not cover powdery mildew. Stays held.')
    ) AS v(rule_id, why);
  INSERT INTO public.decision_rule_qa_findings (rule_id, finding_type, detail, detected_value, expected_value, status, resolved_by, resolution_note, resolved_at)
  VALUES ('BRINJAL_GATE_FRAC_ROTATION', 'REPORT_CORRECTION',
          'Correction to the batch 1 finding on this rule: its list of brinjal fungicide rows left out Tebuconazole 50% + Trifloxystrobin 25% WG, which has a brinjal row for leaf spot (Alternaria and Cercospora), 350 g/ha in 500 L, waiting period 5 d, in the lists upto 30.09.2025 and upto 31.03.2026. The rule text itself needs no change.',
          'brinjal fungicide rows: carbendazim, captan, zineb', 'brinjal fungicide rows: carbendazim, captan, zineb, tebuconazole + trifloxystrobin', 'fixed', 'agronomy review', c_note, now());
END
$mig$$fwd$;
  v_rb constant text := $rbk$DO $rb$
DECLARE
  c_note constant text := 'stepB batch 1b brinjal label rules 2026-12-08';
  c_rb constant text := 'rolled back by ROLLBACK_20261208180000_brinjal_label_rules_1b.sql';
  n int;
BEGIN
  -- 1. The seven new rules are taken off the farmer path (kept, not deleted).
  UPDATE public.decision_rules d
     SET is_active = false, expert_approved = false, canonical_status = 'deprecated', deprecated_at = now(), deprecation_reason = c_rb
   WHERE d.rule_id = ANY (ARRAY['BRINJAL_PEST_JASSID_AFIDO_001', 'BRINJAL_PEST_THRIPS_BROF_001', 'BRINJAL_PEST_APHID_FLONI_001', 'BRINJAL_DIS_ALT_TEBUTRIF_001', 'BRINJAL_DIS_CERCO_TEBUTRIF_001', 'BRINJAL_DIS_LITTLE_LEAF_CULTURAL_NIPHM_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_HWT_NIPHM_001']) AND d.is_active AND d.expert_approved IS TRUE
     AND d.approved_by IN ('agronomy review 2026-12-08 (CIB&RC label review: major-uses lists upto 31.03.2026 and 30.09.2025)', 'agronomy review 2026-12-08 (NIPHM IPM package review; no CIB&RC label product for this use on brinjal)');
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 7 THEN
    RAISE EXCEPTION 'expected 7 batch rules, found % - nothing changed', n;
  END IF;

  -- 2. The two waiting-period texts go back to the batch 1 text.
  UPDATE public.decision_rules d SET action_text = f.detected_value
    FROM public.decision_rule_qa_findings f
   WHERE f.rule_id = d.rule_id AND f.finding_type = 'LABEL_TEXT_EXTENDED' AND f.status = 'fixed' AND f.resolution_note = c_note
     AND d.rule_id = ANY (ARRAY['BRINJAL_HARVEST_PHI_001', 'BRINJAL_GATE_PHI_COMPLIANCE']) AND d.action_text = f.expected_value;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 2 THEN
    RAISE EXCEPTION 'expected 2 batch texts, found % - nothing changed', n;
  END IF;

  -- 3. The batch's QA rows are kept and marked.
  UPDATE public.decision_rule_qa_findings x SET status = 'open', resolution_note = c_note || '; ' || c_rb
   WHERE x.resolution_note = c_note
     AND x.finding_type IN ('LABEL_TEXT_EXTENDED', 'SUPERSEDED_BY_LABEL_RULE', 'LABEL_RECHECK_STILL_HELD', 'REPORT_CORRECTION');
END
$rb$$rbk$;
  v_before jsonb; v_after jsonb;
  v_serv_before int; v_serv_mid int; v_serv_after int;
  v_new text; v_copy text; v_map text; v_ev text; v_qa text; v_hyp text; v_txt text; v_second text; v_same text; v_newoff int; v_touched int;
BEGIN
  SELECT jsonb_object_agg(d.rule_id, to_jsonb(d) - 'updated_at' - 'version_hash' - 'last_backup_at')
    FROM public.decision_rules d WHERE d.rule_id = ANY (ARRAY['BRINJAL_PEST_JASSID_IMID_001', 'BRINJAL_PEST_THRIPS_FIP_001', 'BRINJAL_PEST_APHID_THIA_001', 'BRINJAL_DIS_ALT_MANCOZEB_001', 'BRINJAL_DIS_CERCO_MANCOZEB_001', 'BRINJAL_DIS_LITTLE_LEAF_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_001', 'BRINJAL_DIS_LEAFCURL_BUPRO_001', 'BRINJAL_PEST_LACEWING_NEEM_001', 'BRINJAL_DIS_MOSAIC_001', 'BRINJAL_DIS_PHOMOPSIS_FOLIAR_001', 'BRINJAL_WEED_PRE_EM_PENDI_001', 'BRINJAL_DIS_PM_SULPHUR_001', 'BRINJAL_HARVEST_PHI_001', 'BRINJAL_GATE_PHI_COMPLIANCE']) INTO v_before;
  SELECT count(*) INTO v_serv_before FROM public.decision_rules d WHERE lower(d.crop_code) = 'brinjal' AND d.is_farmer_servable;

  EXECUTE v_fwd;

  SELECT count(*) INTO v_serv_mid FROM public.decision_rules d WHERE lower(d.crop_code) = 'brinjal' AND d.is_farmer_servable;
  SELECT count(*) INTO v_touched FROM public.decision_rules d WHERE d.updated_at = now() OR d.created_at = now();
  SELECT string_agg(d.rule_id || ' | servable=' || d.is_farmer_servable || ' | reg=' || d.regulatory_status || ' | ' || coalesce(d.active_ingredient, '(no product)')
           || ' | ' || coalesce(d.dosage_per_acre, '-') || ' in ' || coalesce(d.water_volume_per_acre, '-') || ' | PHI ' || coalesce(d.phi_days::text, 'n/a') || ' ' || d.phi_status
           || ' | bee ' || coalesce(d.bee_toxicity, '-') || ' | group ' || coalesce(d.resistance_group, '-') || ' | supersedes ' || d.supersedes_rule_id
           || ' | stages ' || array_to_string(d.stage_applicable, ',') || ' | etl ' || coalesce(d.etl_threshold, '-') || ' ' || coalesce(d.etl_unit, ''),
           E'\n' ORDER BY d.rule_id) INTO v_new
    FROM public.decision_rules d WHERE d.rule_id = ANY (ARRAY['BRINJAL_PEST_JASSID_AFIDO_001', 'BRINJAL_PEST_THRIPS_BROF_001', 'BRINJAL_PEST_APHID_FLONI_001', 'BRINJAL_DIS_ALT_TEBUTRIF_001', 'BRINJAL_DIS_CERCO_TEBUTRIF_001', 'BRINJAL_DIS_LITTLE_LEAF_CULTURAL_NIPHM_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_HWT_NIPHM_001']);
  -- fields a new rule must share with the rule it supersedes (trigger and scope wiring)
  SELECT string_agg(nw.rule_id || ': ' || CASE WHEN nw.conditions_json = o.conditions_json AND nw.condition_code IS NOT DISTINCT FROM o.condition_code
            AND nw.stage_applicable = o.stage_applicable AND nw.category = o.category AND nw.crop_code = o.crop_code AND nw.priority = o.priority
            AND nw.crop_age_days_min IS NOT DISTINCT FROM o.crop_age_days_min AND nw.crop_age_days_max IS NOT DISTINCT FROM o.crop_age_days_max
            AND nw.trigger_class IS NOT DISTINCT FROM o.trigger_class AND nw.canonical_group = o.canonical_group THEN 'same' ELSE 'DIFFERENT' END,
           ', ' ORDER BY nw.rule_id) INTO v_copy
    FROM public.decision_rules nw JOIN public.decision_rules o ON o.rule_id = nw.supersedes_rule_id WHERE nw.rule_id = ANY (ARRAY['BRINJAL_PEST_JASSID_AFIDO_001', 'BRINJAL_PEST_THRIPS_BROF_001', 'BRINJAL_PEST_APHID_FLONI_001', 'BRINJAL_DIS_ALT_TEBUTRIF_001', 'BRINJAL_DIS_CERCO_TEBUTRIF_001', 'BRINJAL_DIS_LITTLE_LEAF_CULTURAL_NIPHM_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_HWT_NIPHM_001']);
  SELECT string_agg(m.hypothesis_id || ' -> ' || m.rule_id || ' (p' || m.priority || ')', E'\n' ORDER BY m.hypothesis_id, m.priority) INTO v_map
    FROM public.hypothesis_rule_mapping m WHERE m.rule_id = ANY (ARRAY['BRINJAL_PEST_JASSID_AFIDO_001', 'BRINJAL_PEST_THRIPS_BROF_001', 'BRINJAL_PEST_APHID_FLONI_001', 'BRINJAL_DIS_ALT_TEBUTRIF_001', 'BRINJAL_DIS_CERCO_TEBUTRIF_001', 'BRINJAL_DIS_LITTLE_LEAF_CULTURAL_NIPHM_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_HWT_NIPHM_001']);
  SELECT string_agg(z.rule_id || ' ' || z.c, ', ' ORDER BY z.rule_id) INTO v_ev
    FROM (SELECT e.rule_id, count(*) c FROM public.rule_source_evidence e WHERE e.rule_id = ANY (ARRAY['BRINJAL_PEST_JASSID_AFIDO_001', 'BRINJAL_PEST_THRIPS_BROF_001', 'BRINJAL_PEST_APHID_FLONI_001', 'BRINJAL_DIS_ALT_TEBUTRIF_001', 'BRINJAL_DIS_CERCO_TEBUTRIF_001', 'BRINJAL_DIS_LITTLE_LEAF_CULTURAL_NIPHM_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_HWT_NIPHM_001']) GROUP BY e.rule_id) z;
  SELECT string_agg(z.finding_type || ' ' || z.c, ', ' ORDER BY z.finding_type) INTO v_qa
    FROM (SELECT f.finding_type, count(*) c FROM public.decision_rule_qa_findings f WHERE f.created_at = now() GROUP BY f.finding_type) z;
  SELECT string_agg(z.hypothesis_id || ': ' || z.s || ' servable', ', ' ORDER BY z.hypothesis_id) INTO v_hyp
    FROM (SELECT h.hypothesis_id, (SELECT count(*) FROM public.hypothesis_rule_mapping m JOIN public.decision_rules d ON d.rule_id = m.rule_id
                                    WHERE m.hypothesis_id = h.hypothesis_id AND d.is_farmer_servable) s
            FROM public.hypothesis_master h WHERE h.hypothesis_id = ANY (ARRAY['HYP_BRINJAL_ALTERNARIA_001', 'HYP_BRINJAL_APHID_001', 'HYP_BRINJAL_CERCOSPORA_001', 'HYP_BRINJAL_JASSID_001', 'HYP_BRINJAL_LACEWING_001', 'HYP_BRINJAL_LEAF_CURL_VIRUS_001', 'HYP_BRINJAL_LITTLE_LEAF_001', 'HYP_BRINJAL_MOSAIC_VIRUS_001', 'HYP_BRINJAL_PHOMOPSIS_001', 'HYP_BRINJAL_THRIPS_001'])) z;
  SELECT string_agg(d.rule_id || ': ' || d.action_text, E'\n' ORDER BY d.rule_id) INTO v_txt FROM public.decision_rules d WHERE d.rule_id = ANY (ARRAY['BRINJAL_HARVEST_PHI_001', 'BRINJAL_GATE_PHI_COMPLIANCE']);
  SELECT jsonb_object_agg(d.rule_id, to_jsonb(d) - 'updated_at' - 'version_hash' - 'last_backup_at')
    FROM public.decision_rules d WHERE d.rule_id = ANY (ARRAY['BRINJAL_PEST_JASSID_IMID_001', 'BRINJAL_PEST_THRIPS_FIP_001', 'BRINJAL_PEST_APHID_THIA_001', 'BRINJAL_DIS_ALT_MANCOZEB_001', 'BRINJAL_DIS_CERCO_MANCOZEB_001', 'BRINJAL_DIS_LITTLE_LEAF_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_001', 'BRINJAL_DIS_LEAFCURL_BUPRO_001', 'BRINJAL_PEST_LACEWING_NEEM_001', 'BRINJAL_DIS_MOSAIC_001', 'BRINJAL_DIS_PHOMOPSIS_FOLIAR_001', 'BRINJAL_WEED_PRE_EM_PENDI_001', 'BRINJAL_DIS_PM_SULPHUR_001', 'BRINJAL_HARVEST_PHI_001', 'BRINJAL_GATE_PHI_COMPLIANCE']) INTO v_after;
  SELECT count(*) INTO v_newoff FROM jsonb_object_keys(v_before) k
   WHERE k <> ALL (ARRAY['BRINJAL_HARVEST_PHI_001', 'BRINJAL_GATE_PHI_COMPLIANCE']) AND (v_before->k) IS DISTINCT FROM (v_after->k);

  BEGIN
    EXECUTE v_fwd;
    v_second := 'RAN AGAIN - the guard did not stop it';
  EXCEPTION WHEN OTHERS THEN
    v_second := 'refused: ' || SQLERRM;
  END;

  EXECUTE v_rb;
  SELECT jsonb_object_agg(d.rule_id, to_jsonb(d) - 'updated_at' - 'version_hash' - 'last_backup_at')
    FROM public.decision_rules d WHERE d.rule_id = ANY (ARRAY['BRINJAL_PEST_JASSID_IMID_001', 'BRINJAL_PEST_THRIPS_FIP_001', 'BRINJAL_PEST_APHID_THIA_001', 'BRINJAL_DIS_ALT_MANCOZEB_001', 'BRINJAL_DIS_CERCO_MANCOZEB_001', 'BRINJAL_DIS_LITTLE_LEAF_001', 'BRINJAL_DIS_PHOMOPSIS_SEED_001', 'BRINJAL_DIS_LEAFCURL_BUPRO_001', 'BRINJAL_PEST_LACEWING_NEEM_001', 'BRINJAL_DIS_MOSAIC_001', 'BRINJAL_DIS_PHOMOPSIS_FOLIAR_001', 'BRINJAL_WEED_PRE_EM_PENDI_001', 'BRINJAL_DIS_PM_SULPHUR_001', 'BRINJAL_HARVEST_PHI_001', 'BRINJAL_GATE_PHI_COMPLIANCE']) INTO v_after;
  SELECT count(*) INTO v_serv_after FROM public.decision_rules d WHERE lower(d.crop_code) = 'brinjal' AND d.is_farmer_servable;
  SELECT CASE WHEN v_after = v_before THEN 'yes - the 13 held rules and the 2 text rules equal the snapshot' ELSE 'NO - they differ' END INTO v_same;

  RAISE EXCEPTION 'DRYRUN %', 'brinjal batch 1b, rolled back. statement md5 ' || md5(v_fwd) || ', rollback md5 ' || md5(v_rb)
    || E'\n' || 'brinjal rules served to farmers: ' || v_serv_before || ' -> ' || v_serv_mid || ' (after ROLLBACK: ' || v_serv_after || ')'
    || E'\n' || 'decision_rules rows inserted or changed: ' || v_touched || '; held rules changed by the batch: ' || v_newoff
    || E'\n' || 'new rules:' || E'\n' || v_new
    || E'\n' || 'trigger and scope fields against the superseded rule: ' || v_copy
    || E'\n' || 'mappings:' || E'\n' || v_map
    || E'\n' || 'evidence rows per rule: ' || v_ev
    || E'\n' || 'qa rows written: ' || coalesce(v_qa, 'none')
    || E'\n' || 'servable rules per hypothesis: ' || v_hyp
    || E'\n' || 'waiting-period texts:' || E'\n' || v_txt
    || E'\n' || 'second run: ' || v_second
    || E'\n' || 'ROLLBACK restores the existing rules: ' || v_same;
END
$dryrun$;
