-- ROLLBACK for 20261210135307_brinjal_label_rules_1b.sql - run ONLY if this batch must be undone, and BEFORE any rollback of batch 1.
-- REPO: kisanshaktiai/kisanshakti-ai-v1 (farmer app).
-- Takes the seven new rules off the farmer path (inactive, not approved, deprecated - kept, not deleted), restores the two
-- waiting-period texts and marks the batch's QA rows. The eight mappings, the evidence rows and the three source rows are
-- left in place: they point at inactive rules and do nothing. Raises and changes nothing if the rows are not in the
-- batch's state.
-- Statement md5 (the DO block below, without the final semicolon): 09fef9ebf0e2747360a9f6b7726b533d

DO $rb$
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
$rb$;
