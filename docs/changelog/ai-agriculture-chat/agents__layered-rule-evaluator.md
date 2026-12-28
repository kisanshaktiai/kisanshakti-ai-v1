# Archived change log — `supabase/functions/ai-agriculture-chat/agents/layered-rule-evaluator.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
 * 2026-12-22 — TREATMENT LINK: a rule on the farmer-confirmed winning hypothesis's edge whose link is marked
 *   hypothesis_rule_mapping.link_role = 'treatment' (state.winning_hypothesis_treatment_rule_ids) is handed to the
 *   loader as input.cause_treatment_link, so its own observation list is not re-checked. Stage, region,
 *   cultivation, crop, crop-age window and every other condition of the rule still apply. Unmarked links: unchanged.
 * 2026-12-15 — Fallback evidence scoring compares a rule's sign with the farmer's signs by equal code only (no
 *   substring), the same rule as bundled-rules/loader.ts. The 2026-12-11 "not re-checked" note below no longer
 *   holds: the loader now checks a confirmed hypothesis's rules against the farmer's signs too.
 * 2026-12-12 12:40 UTC — StageGate: a rule whose stage list names an operation (sowing, harvest ...) matches while
 *   that operation's window is open on the land (state.open_operations, else the request-scoped list).
 * 2026-12-12 07:30 UTC — P0c: two rules that both sit on the farmer-confirmed winning hypothesis's edge are
 *   ordered by the authored hypothesis_rule_mapping.priority (lower number = first choice) before
 *   data_authority_rank. Applies only when state.winning_hypothesis_rule_link_priority is filled (the graph
 *   evaluator fills it when system_config.hypothesis_rule_link_order = 1). Live trace 2026-12-12 01:53 UTC.
 * 2026-12-11 09:30 UTC — CONFIRMED HYPOTHESIS: a rule on the farmer-confirmed winning hypothesis's
 *   hypothesis_rule_mapping edge (state.winning_hypothesis_confirmed + winning_hypothesis_rule_ids) is not
 *   re-checked against its own observation list; it must still pass stage, region, cultivation, crop and its
 *   own crop_age_days window. A stage spelled like the legacy default is gated when the caller says the stage
 *   is authoritative (state.stage_is_authoritative) and crop_stage_master has it. Live trace_mxhu1hdk_ypx8vz.
 * 2026-09-26 16:10 UTC — Type-only fix: added local BundledRuleExtended interface (extends loader.ts's ExecutableRule with the response-/agronomic/ROI/weather-gate optional fields actually populated on bundled rule JSONB) and typed convertBundledToRule's `bundled` param with it, instead of casting field-by-field (no logic change)
 * 2026-09-26 15:37 UTC — Type-only fixes: Rule.condition_code, ETL lookup args from state, visual_symptom array coercion, weather/_sourceRule narrow casts (no logic change)
 * 2026-09-05 — BRAIN-ONLY EXCLUSION: candidates that farmer-text-filter would
 *   blank (isDiagnosisRule / isDifferentialText) are not eligible for primary.
 *   They remain matched/applied. Logs [BRAIN_ONLY_EXCLUDED].
 * 2026-09-04 (b) — all PRESCRIPTION-path projections (allowed, blocked-by-graph,
 *   gate-blocked/display-only, minimal) now carry trigger_class / DAS window /
 *   condition_code. Live trace_mtn7mf2w_wyixre: DB category 'nutrition' →
 *   RuleCategory.PRESCRIPTION, so RICE_NUTR_LATE_N_BLOCK_001 reached scoring via
 *   the gate-blocked projection WITHOUT trigger_class and could never earn
 *   context evidence → primary NULL → NEEDS_MORE_EVIDENCE.
 * 2026-09-03 — DECISION COHERENCE (rebased 2026-09-04): primary sort prefers (P0a)
 *   rules on the winning hypothesis's hypothesis_rule_mapping edge set and (P0b)
 *   rules whose decision_rules.condition_code is farmer-confirmed, after the safety
 *   category override and before data_authority_rank/priority. [DECISION_COHERENCE]
 * 2026-09-04 — CONTEXT EVIDENCE: CONTEXT_SCHEDULE / CONTEXT_BLOCK rows
 *   (decision_rules.trigger_class, now carried through loader → action_details
 *   → matched response) score primary evidence on stage+DAS context instead of
 *   observation overlap, so a stage-driven block/schedule can become primary on
 *   a zero-symptom advisory turn. Logs [CONTEXT_EVIDENCE].
 * 2026-08-29 — FIX 2: StageGate "ontology known" now uses isKnownStage()
 *   (crop_stage_master presence) instead of family size. FIX 4: new RegionGate
 *   on decision_rules.region_code vs state.region_code (fail-closed). FIX 5:
 *   new CultivationGate on decision_rules.cultivation_method_applicable
 *   (DB-SSOT lane chain, fail-closed) — the field was loaded but unenforced.
 * 2026-08-17 23:30 UTC — FIX 2: converted rules now carry `condition_code` (top
 *   level + action_details) so the orchestrator can recover rules by
 *   confirmed-observation → condition_code match when intent_code is absent.
 * 2026-08-15 05:05 UTC — ROOT CAUSE FIX: rule_category_master.semantic_class is a string
 *   name but RuleCategory is a numeric enum; the DB map stored the raw string so every
 *   rule fell out of groupRulesByCategory ("loaded=14 evaluated=0", no advisory after
 *   farmer selection). Added semanticClassToRuleCategory coercion + defensive grouping.
 * 2026-07-29 10:55 UTC — FIX C1-b: stagesEquivalent stage-family bridge now runs inside the request-scoped cultivation lane bound by the orchestrator.

 * 2026-07-29 10:30 UTC — LATENCY L3: converted-rule cache per crop (5min TTL);
 *   getAllRulesWithBundled no longer rebuilds every rule closure twice a turn.
```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `condition_code?: string | null;`:

```text
  /**
   * 2026-08-17 — FIX 2: the DB match key (decision_rules.condition_code) is now
   * carried on the converted rule so a confirmed observation can be matched to
   * its rule WITHOUT an intent_code (condition_code is the decision path).
   */
```

In-code note that stood above `const CONVERTED_RULE_TTL_MS = 5 * 60 * 1000;`:

```text
// LATENCY BATCH L3 (2026-07-29): converted-rule cache.
```

In-code note that stood above `const _rawConditionCode = String((bundled as any).conditionCode ?? '').trim();`:

```text
  // FIX 2 (2026-08-17): preserve the DB condition_code on the converted rule.
  // loader.ts maps decision_rules.condition_code → conditionCode (default
  // '() => true' when the column is null — that placeholder is not a code).
```

In-code note that stood above `const _known = isKnownStage(currentStage, stageCropCtx);`:

```text
              // FIX 2 (2026-08-29): "ontology known" = the (crop, stage) row
              // exists in crop_stage_master — NOT "has ≥2 family members".
              // The old test fail-opened the gate for every stage without an
              // equivalence edge. When the cache is unavailable (null) we
              // keep the legacy family-size heuristic so behaviour is
              // unchanged in that degraded mode.
```

In-code note that stood above `const _ruleRegion = String((bundled as any).region_code ?? '').trim().toUpperCase();`:

```text
          // FIX 4 (2026-08-29) — REGION GATE. decision_rules.region_code was
          // never read by this evaluator, so state-package rules (IN-KL,
          // IN-TN, …) reached a Maharashtra land as secondary decisions
          // (trace_mte7pl6m_krkiyr). Policy: region-scoped rules serve ONLY
          // when the land region is resolved AND equal (FAIL-CLOSED when the
          // land region is unknown). Global rules (region_code null) are
          // unaffected. Codes are compared case-insensitively after trim.
```

In-code note that stood above `const _ruleMethods = (bundled as any).cultivation_method_applicable;`:

```text
          // FIX 5 (2026-08-29) — CULTIVATION METHOD GATE.
          // decision_rules.cultivation_method_applicable was loaded but no
          // eligibility gate consumed it, so a transplanted-only rule (39 such
          // rules live) could serve a direct_seeded land. Lane resolution
          // order: explicit state field → request-scoped lane bound by the
          // orchestrator (runWithCultivationLane). Universal rules ({any}, the
          // 1878-rule majority) are unaffected; fail-closed when a rule names
          // methods and the land's method is unresolved, matching the FIX 6
          // convention in decision/context-rule-selector.ts.
```
