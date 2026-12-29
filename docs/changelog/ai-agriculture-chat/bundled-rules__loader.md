# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/bundled-rules/loader.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-09-26 21:00 UTC — Type-only fixes: annotated map callback return as BundledRule, cast normalizeActionType() result to BundledRule['action_type'], removed duplicate ExecutableRule re-export (already exported via its own `export interface`).
 *   2026-08-02 18:02 UTC — decision-rule loading remains delegated exclusively
 *       to rule-repository; the client import is retained for alias loading.
 *   2026-07-17 08:55 UTC — filterRulesByIntent: forensic fix. `rule_intent`
 *       (action type: recommendation/command/block/education/warning) was
 *       being compared to farmer diagnostic intent codes, guaranteeing
 *       kept=0 and collapsing the rule graph. Gate now applies
 *       INTENT_INCOMPATIBLE against `category`, preserves _genericPenalty
 *       for rule_intent=null, and no longer drops rules on intent mismatch.
 *       LEAKAGE_GUARD block removed (premise no longer represented).
 *   2026-07-06 — PR-6 header stamping.
```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

```text
 *   2026-12-22 — evaluateConditionsJson: (1) TREATMENT LINK. A rule whose hypothesis_rule_mapping row for the
 *       farmer-confirmed winning cause is marked link_role = 'treatment' (input.cause_treatment_link, set by
 *       convertBundledToRule) passes its own observation list: the cause, confirmed by the farmer's signs, is the
 *       evidence. Every other condition of the rule is still evaluated. Unmarked links are unchanged (the
 *       2026-12-15 rule holds for them). Live 2026-12-22 trace_mxz0geof_u3aj7q: nitrogen deficiency confirmed,
 *       6 linked rules, 0 matched, because the top-dress rule's own list holds a planning token no farmer confirms.
 *       (2) STAGE KEY. A stage written in conditions_json also matches the field's stage when crop_stage_master /
 *       crop_stage_graph say the two names are the same stage of this crop (alias or concurrent), the same test
 *       the evaluator's stage gate uses; before, only the literal spelling matched.
 *   2026-12-15 — evaluateConditionsJson: ONE sign-matching rule. A farmer's sign matches a rule's sign only when
 *       the two codes are the same (case, space and dash folded) or are joined by an observation_aliases row.
 *       Removed: substring matching and the "shared word longer than 3 letters" match. Every crop-prefixed code
 *       shares its crop word (brinjal_obs_sudden_wilt "matched" brinjal_obs_waterlog_damage), so one confirmed
 *       sign matched ~70 rules of the crop; live 14 Dec trace_mxndzi1b_tdq9ls served "drain the standing water"
 *       for a wilt on a dry field. The alias map is now keyed in the same folded form as the input (its rows are
 *       lower case, the input was upper case, so the alias step never fired). The 2026-12-11 bypass is removed:
 *       a rule linked to the farmer-confirmed hypothesis still has to share one of the farmer's signs.
 *   2026-12-11 09:30 UTC — evaluateConditionsJson: a rule mapped to the farmer-confirmed hypothesis no longer
 *       re-checks its own `observations` list (input.hypothesis_confirmed, set by convertBundledToRule); a stage
 *       spelled like the legacy default is gated when the caller marks it authoritative (input.stage_known).
```

In-code note that stood above `const INTENT_INCOMPATIBLE: Record<string, ReadonlySet<string>> = {`:

```text
// PHASE C, gate #2 — INTENT GATING ON RULES  (2026-07-17 CORRECTED)
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 680, above: `if (obsList.length > 0 && (input as any).cause_treatment_link === true) {`

```text
      // 2026-12-15 — no bypass for a rule mapped to the farmer-confirmed hypothesis: it must share
      // one of the farmer's signs like every other rule (see CHANGE LOG).
      // 2026-12-22 — except a rule whose link to that cause is marked link_role = 'treatment': the confirmed
      // cause is its evidence, so its own observation list is not re-checked.
```

### Line 229, above: `trigger_class: row.trigger_class ?? null,`

```text
        // 2026-09-04 — CONTEXT EVIDENCE: decision_rules.trigger_class tells the
        // evaluator whether a rule is evidenced by crop/stage/DAS context
        // (CONTEXT_SCHEDULE / CONTEXT_BLOCK) rather than by observations.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 1006, above: `const fold = (s: string) => String(s ?? '').toUpperCase().replace(/[\s-]/g, '_');`

```text
          // 2026-12-15 — keys and values folded the same way as the input signs (upper case, space/dash → _);
          // the rows are lower case and the input is upper case, so unfolded keys were never found.
```

### Line 855, above: `if (key === 'requires_diagnosis_confidence') {`

```text
    // ─── FORENSIC FIX 1C: Handle `requires_diagnosis_confidence` as threshold ───
    // v7.6: Moved to CATEGORY_G_KEYS but keep explicit handler as safety net
```

### Line 765, above: `ledger.push({ key, status: ConditionStatus.SKIPPED_NO_DATA, required: false, ruleValue: condValue });`

```text
        // v7.6 BUG 4 FIX: etl_range as string (e.g., "8-10") is informational metadata
        // Cannot be evaluated without pest_count — treat as non-blocking context
```

### Line 700, above: `required: isRequiredSymptoms ? false : true,`

```text
            // FORENSIC FIX 1A: required_symptoms is soft (required: false) since farmers
            // describe symptoms in lay terms, not clinical confirmation codes
```

### Line 556, above: `return { key, status: obsMatch ? ConditionStatus.PASSED : ConditionStatus.FAILED, required: true, ruleValue: c`

```text
    // PHASE 2 FIX: Return FAILED (not SKIPPED_NO_DATA) for unmatched observation flags
    // This prevents rules with unrecognized condition keys from silently passing
```
