# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/decision/context-rule-selector.ts`

Moved out of the source file on 2026-12-12, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-10-06 10:30 UTC — intent relevance is strict when the intent maps specific codes and none match.
 *   2026-09-06 — filterScheduleCandidatesByIntent(): Lane B schedule candidates
 *     are kept only when their condition_code / observations map to the turn's
 *     intent in intent_observation_mapping (fail-open when nothing maps).
 *   2026-09-03 — SAFETY/CONFLICT SEPARATION: gate result now carries
 *     `safetyBlocks` (is_safety_block=true only) and `conflictBlocks`
 *     (non-safety hard blocks). `resolveContextGateOutcome()` is the single
 *     post-gate selection used by the orchestrator (nextMatched / nextPrimary /
 *     safety_blocks entries / advisory lead), so tests execute the runtime path.
 *   2026-09-03 — EXPLICIT-EDGE LEAD (deno test T5 on live rows): a CONTEXT_BLOCK
 *     that suppressed a candidate through an authored graph edge now leads
 *     even when is_safety_block=false; previously it was demoted to an
 *     advisory and the suppressed candidate stayed primary_decision.
 *     hardBlockResponses.is_safety_block now reports the row's real flag.
 *   2026-09-03 — SERVABILITY + REGION GATES (live-DB verified). (a) Both
 *     decision_rules reads now require is_farmer_servable OR block rows
 *     (RICE_NUTR_ORGANIC_001 is an active, non-servable CONTEXT_SCHEDULE row
 *     that was previously selectable). (b) New ContextRuleQuery.regionCode:
 *     rows with a region_code must match the land's v_land_region code;
 *     unresolved region fails closed. All 8 rice grain_filling
 *     CONTEXT_SCHEDULE rows in the live DB are state-scoped (IN-TN/KL/JK/AS)
 *     and were being offered to IN-MH lands. Mirrors layered-rule-evaluator
 *     FIX 4 so Lane A and Lane B share one region semantics.
 *   2026-08-28 — FIX 7 (single context authority + strict override):
 *     (a) selectContextRules() is DISCOVERY ONLY — no condition_code
 *         suppression, no blocks-first ordering, CONTEXT_BLOCK rows never
 *         enter the candidate stream from Lane B. applyContextBlockGate() is
 *         the one context-decision authority.
 *     (b) condition_code_dose_fallback is SHADOW MODE — telemetry only
 *         (would_have_suppressed), never suppresses. No explicit graph edge
 *         → no suppression, without exception.
 *     (c) A hard safety block may LEAD only when it established an explicit
 *         graph conflict with a candidate, or when no candidate survives.
 *         A merely-relevant safety block becomes a CONTEXT_SAFETY_OVERLAY —
 *         farmer-visible, never primary.
 *   2026-08-27 — FIX 6 (P1 decision-correctness): CONTEXT_BLOCK GATE REWRITE.
 *     Root cause of "pest question answered with an unrelated late-N warning":
 *     applyContextBlockGate() treated *context eligibility* (crop/stage/DAS)
 *     as *decision authority* — any applicable block was prepended to
 *     matched_responses and became primary_decision, and candidates were
 *     suppressed on loose identity tokens (category / cause). The gate now
 *     enforces the decision-brain invariant:
 *       A rule may override or suppress another rule ONLY when the graph
 *       explicitly establishes the relationship AND the block is
 *       semantically relevant to this turn AND (for primary override) the
 *       row is an authorised hard safety block (is_safety_block = true).
 *     Gates G1 context / G2 relevance / G3 explicit conflict / G4 authority —
 *     see the FIX 6 section at the bottom of this file. category / cause /
 *     observation_code are never conflict keys any more.
 *     cultivationMatches() is now fail-CLOSED for an unknown method.
 *   2026-08-26 14:40 UTC — Fix 5 (agronomic safety): added
 *     `selectContextBlocks()` + `applyContextBlockGate()`. CONTEXT_BLOCK rows
 *     applicable to the current crop/stage/DAS/cultivation now suppress ANY
 *     emitted rule that carries the same condition_code or category, in every
 *     lane (not only Lane B). The block row itself becomes the primary
 *     response so the farmer receives the prohibition, never the dose.
 *     NO agronomy is hardcoded: applicability and identity come from the DB row.
 *   2026-08-20 10:10 UTC — Initial. Selects decision_rules rows whose
 *     trigger_class is CONTEXT_SCHEDULE / CONTEXT_BLOCK by crop + stage + DAS +
 *     cultivation method, with NO observation / condition_code filter. Lane A
 *     (symptom-driven) is untouched. CONTEXT_BLOCK wins over a CONTEXT_SCHEDULE
 *     row that carries the same condition_code (same nutrient) — the block
 *     message is kept and the conflicting dose suppressed.
 *     NO agronomy is encoded here: every value comes from the DB row.
 * ═══════════════════════════════════════════════════════════════════════════
 */
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-25 UTC — the two rule-serving filters come from data/rule-repository.ts (SERVABILITY_OR, phiInvariantOr); the copies of
 *   both filter strings kept in this file are removed. phiInvariantOr reads the system_config row `phi_warning_gate`; no row keeps
 *   the gate exactly as before.
 * Change-log entries before 2026-12-01 for this file are kept in docs/changelog/ai-agriculture-chat/decision__context-rule-selector.md (moved 2026-12-12 to keep the function under the deploy size limit; no code changed).
```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `const landRegion = String(q.regionCode ?? '').trim().toUpperCase();`:

```text
  // AUDIT FIX (2026-08-28, live-DB verified): applicability semantics follow the
  // AUTHORING of each row, generically. All 52 active CONTEXT rows author
  // stage_applicable; 6 (all N-schedule rows incl. RICE_NUTR_N_TOP1/TOP2/BASAL,
  // LCC, ORGANIC, LATE_N_BLOCK) ALSO author crop_age_days_min/max; 0 author DAS
  // alone. The previous OR let a calendar-DAS window override a biological-stage
  // mismatch (stage SSOT), e.g. a tillering-only top-dress offered at DAS 50
  // while the field is at panicle_initiation. Rule: every authored dimension
  // must pass — stage when authored, DAS window when authored; a dimension the
  // author left empty does not constrain.
```

In-code note that stood above `const blocks = applicableRaw.filter((r) => norm(r?.trigger_class) === 'context_block');`:

```text
  // FIX 7 (2026-08-28): Lane B is DISCOVERY ONLY. This selector no longer
  // suppresses by condition_code and no longer leads with blocks — there is
  // exactly ONE context-decision authority (applyContextBlockGate). Only
  // CONTEXT_SCHEDULE rows enter the candidate stream; CONTEXT_BLOCK rows are
  // returned in `blocks` for telemetry and are injected (or not) by the gate
  // under its G1–G4 contract.
```

In-code note that stood above `export interface ContextBlockTurnContext {`:

```text
/* ═══════════════════════════════════════════════════════════════════════════
 * FIX 6 (2026-08-27) — CONTEXT_BLOCK GATE (graph-authoritative rewrite)
 *
 * Invariant enforced here:
 *   A rule may override or suppress another rule only when the decision graph
 *   explicitly establishes the relationship and the overriding rule is
 *   semantically relevant to the farmer's turn. Everything else is advisory.
 *
 * Nothing agronomic is encoded: crops, nutrients, stages, hypotheses, intents
 * and every edge come from decision_rules / hypothesis_rule_mapping /
 * intent_observation_mapping / rule_conflict_matrix rows.
 * ═════════════════════════════════════════════════════════════════════════ */
```

In-code note that stood above `((): boolean => {`:

```text
      // AUDIT FIX (2026-08-28): same authored-dimension conjunction as Lane B
      // discovery. A CONTEXT_BLOCK (e.g. RICE_NUTR_LATE_N_BLOCK_001, which
      // authors BOTH stages and DAS 75-130) must not become applicable from a
      // calendar-DAS window when the biological stage disagrees with the SSOT.
```
