-- ROLLBACK for 20261208163140_brinjal_label_compliance.sql - run ONLY if this batch must be undone. REPO: kisanshaktiai/kisanshakti-ai-v1 (farmer app).
-- The note it writes names this file by its dry-run name (ROLLBACK_20261208123000_brinjal_label_compliance.sql) so the statement stays byte-for-byte the
-- one the dry run tested.
-- Restores the 23 texts from the QA rows the batch wrote, puts the 13 held rules back to expert_approved true and the
-- spinosad rule back to its audited PHI and dose; the batch's QA rows are kept and marked (status values allowed by the
-- table: open / fixed / needs_expert_review / accepted_as_is; nothing is deleted). Raises and changes nothing if the rows
-- are not in the batch's state.
-- Statement md5 (the DO block below, without the final semicolon): dcd901b93a15c76de6c11a7c25bfd084

DO $rb$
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
$rb$;
