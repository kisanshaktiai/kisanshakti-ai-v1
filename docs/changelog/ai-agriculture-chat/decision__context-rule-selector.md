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

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 779, above: `export interface SchedulePositionItem {`

```text
// ═══════════════════════════════════════════════════════════════════════
// SCHEDULE POSITION (2026-12-06)
// A direct question that the brain understood can still find no CONTEXT_SCHEDULE
// row for today's stage/DAS (live case: wheat at germination day 6 — every
// nutrition row is authored for pre_sowing / sowing). The turn then ended in the
// "not understood" message. This helper answers "where is the field in the
// schedule": the nearest in-scope row(s) before today and the nearest after.
// It is DISCOVERY ONLY — it never marks a row applicable today.
//   • scope      : direct_intent_rule_scope (intent → rule category)
//   • rows       : same gates as selectContextRules (active, servable, PHI
//                  invariant, cultivation, region)
//   • position   : the row's own crop_age_days_min, else crop_stage_master.das_min
//                  of the row's authored stage. A row with neither is skipped.
// NO agronomy is encoded here: every value comes from a DB row.
// ═══════════════════════════════════════════════════════════════════════
```

### Line 702, above: `if (ev.suppressed_rule_ids.length > 0) {`

```text
    // G4 — authority. A hard block may LEAD only when it established an
    // explicit conflict with a candidate (it invalidated the requested
    // decision) — relevance alone never demotes an unrelated answer. Hard
    // blocks without an established conflict become SAFETY OVERLAYS; the
    // no-candidate case is resolved after the kept list is known.
    // 2026-09-03 (deno test T5, live rows): a block that ESTABLISHED an explicit
    // graph conflict (blocks_rule_ids / contraindications / mutually_exclusive /
    // rule_conflict_matrix) has invalidated the candidate whether or not the
    // row is flagged is_safety_block — the authored edge is the authority.
    // Leaving it as an advisory let the SUPPRESSED candidate stay primary
    // (RICE_NUTR_LATE_N_BLOCK_001 vs RICE_NUTR_LCC_001 at booting DAS 78).
```

### Line 684, above: `ev.would_have_suppressed.push(cid);`

```text
        // FIX 7: SHADOW MODE ONLY. A shared condition_code is an inferred
        // relationship, not a graph edge — it never suppresses in production.
        // It is logged as telemetry so DB curation authors the missing edge.
```

### Line 536, above: `async function loadConflictMatrix(`

```text
/**
 * Explicit conflict pairs from rule_conflict_matrix. The table keys on
 * decision_rules.id (UUID), so callers pass a uuid→rule_id lookup covering the
 * blocks and candidates; the result maps text rule_ids on both sides.
 */
```

### Line 363, above: `const advisoryLead =`

```text
  // A zero-candidate Lane-B advisory may lead only when it is genuinely
  // advisory. A CONTEXT_BLOCK row with action_type=block is a constraint,
  // not a complete positive decision. Keeping it out of primary prevents a
  // "do not apply X" guard from masquerading as the answer to "what should I apply?"
```

### Line 340, above: `export function resolveContextGateOutcome(`

```text
/**
 * 2026-09-03 — Single selection authority for the orchestrator's post-gate
 * merge (extracted so a test can execute the SAME code the runtime runs).
 *
 *   primary  = hard block (explicit conflict / standalone safety) → kept
 *              candidate → zero-candidate Lane-B advisory lead → prior
 *              primary unless it was suppressed → null.
 *   safety   = is_safety_block === true rows only.
 *   conflict = non-safety hard blocks (candidate suppression, telemetry).
 *
 * A safety block can never fall through to `advisoryLead` (advisories are
 * non-safety by construction, and a safety row that suppressed or stands
 * alone is already a hard block and wins the first branch).
 */
```

### Line 305, above: `safetyBlocks: any[];`

```text
  /**
   * 2026-09-03 — SAFETY vs CONFLICT SEPARATION.
   * `safetyBlocks`: the ONLY rows allowed into runtime `safety_blocks` —
   *   hardBlocks ∪ overlays restricted to is_safety_block === true.
   * `conflictBlocks`: hardBlocks with is_safety_block !== true — they
   *   suppressed a candidate through an authored edge (telemetry / lead
   *   only, never safety status).
   */
```

### Line 211, above: `if (kept.length === 0) {`

```text
  // 2026-10-06 — when the intent maps SPECIFIC codes and no schedule row carries one, NO schedule row is
  // relevant (fail-open here served harvest timing for "which fertiliser"). Fail-open stays only for
  // generic intents that map nothing specific.
```

### Line 204, above: `const iomSpecific = new Set(Array.from(iom).filter((c) => !PLACEHOLDER.has(c)));`

```text
  // Placeholders never establish relevance on their own: a rule is relevant when one of its SPECIFIC codes is
  // mapped to the intent. Only when the intent itself maps nothing specific (a generic advisory intent) do
  // placeholder-coded rules qualify.
```

### Line 192, above: `const PLACEHOLDER = new Set(['stage_general', 'management_planning']);`

```text
  // 2026-09-07 — live trace_mtqr25oy_g59g2x: "which fertiliser now" at heading was answered by the weekly
  // pest-scouting rule because its observations list carried the catch-all `management_planning`, which
  // FERTILIZER_SCHEDULE also maps. The authored condition_code is the rule's intent contract: when it is a
  // real code it decides relevance alone; observations are consulted only when condition_code is absent
  // or is itself a contract placeholder (stage_general / management_planning).
```

### Line 172, above: `export async function filterScheduleCandidatesByIntent(`

```text
/** Project a decision_rules row into the evaluator's matched_response shape. */
/**
 * 2026-09-06 — INTENT RELEVANCE for CONTEXT_SCHEDULE candidates (same G2 rule the
 * block gate applies). Lane B is additive and had NO intent check, so once the
 * advisory lane holds irrigation / harvest / weed rows for a stage, a fertiliser
 * question would receive them as candidates. A schedule row is relevant when its
 * condition_code or any conditions_json.observations code is mapped to the intent
 * in intent_observation_mapping (crop or universal). If the intent maps nothing,
 * or no candidate matches, the candidate list is returned unchanged (fail-open:
 * an unmapped intent must not silence the lane).
 */
```

### Line 27, above: `function regionMatches(row: any, landRegion: string): boolean {`

```text
/** SERVABILITY: farmer-servable rows, plus block rows - the filter string is data/rule-repository.ts SERVABILITY_OR. */
/** PHI INVARIANT: the filter is built by data/rule-repository.ts (phiInvariantOr), one definition for both lanes.
 *  2026-12-06: the direct lane read decision_rules without it, so a schedule rule with an unverified
 *  waiting period could be served here while the symptom lane already withheld it. */

/**
 * REGION GATE (2026-09-03). decision_rules.region_code null/'' = global (passes);
 * otherwise it must equal the land region. Unknown land region → region-scoped
 * rows fail closed. No agronomy: both values are DB columns.
 */
```

### Line 18, above: `regionCode?: string | null;`

```text
  /**
   * REGION GATE (2026-09-03): land region ('IN-MH' …) resolved from
   * v_land_region. null/undefined = unresolved → region-scoped rows are
   * dropped (fail-closed, same semantics as layered-rule-evaluator FIX 4).
   */
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 135, above: `if (!regionMatches(r, landRegion)) { droppedByRegion.push(String(r?.rule_id ?? '')); return false; }`

```text
    // REGION GATE (2026-09-03): a state-PoP row (IN-TN, IN-KL …) must never be
    // offered to a land in another state; unresolved land region fails closed.
```

### Line 76, above: `if (!method) return false;`

```text
  // FIX 6: fail-CLOSED. A row that names specific methods is NOT applicable
  // when the farmer's method is unknown; only rows the DB marks universal pass.
```
