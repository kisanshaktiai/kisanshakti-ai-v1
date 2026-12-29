# Archived change log — `supabase/functions/ai-agriculture-chat/decision/hypothesis-evaluator.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
//   2026-08-19 09:10 UTC — FIX 4: turn-scoped memo on evaluateCandidateHypotheses
//     (trace_id + authoritative inputs); the legacy path no longer re-runs the
//     full candidate evaluation a second time per turn.
//   2026-08-07 17:50 UTC — GAP A: CandidateHypothesis carries decision_rules.i18n_key
//     so the clarification UI translates by key, not by English sentence.
```


## Additional older header block

Archived 2026-12-26; no code changed.

```text
/**
 * CHANGE LOG
 * 2026-07-29 10:55 UTC — FIX C1-b: calculateStageRelevance forwards cultivationMethod to calculateStageRelevanceScore.
 * ═══════════════════════════════════════════════════════════════════════════
 * CHANGE LOG
 * 2026-07-11 UTC — v4-P2: generic dotted-path predicate resolver.
 *   `evaluatePartialConditionMatch` now honours `conditions_json.canonical`,
 *   a DB-authored map of `path → predicate` (eq/in/gt/gte/lt/lte/present/ne).
 *   Paths walk the frozen `canonical_context` (soil.moisture_status,
 *   weather.rainfall_after_sowing_mm, biological_state.biological_constraints,
 *   crop_schedule.transplant_date, etc.). No agronomy in TS.
 * 2026-07-11 UTC — Additive: HypothesisEvaluationInput accepts optional
 *   `canonical_context` (frozen CanonicalContext v2.1.0). Forwarded verbatim
 *   from runGraphRuntime; DB rule predicates that reference field-twin fields
 *   (soil moisture, weather forecast, transplant_date, irrigation_type,
 *   biological_state) can now resolve. No agronomic logic change.
 * 2026-07-09 19:38 UTC — Type-shape repair only. Existing i18n metadata fields
 * are declared and observable-characteristic normalization is explicitly typed.
 * ═══════════════════════════════════════════════════════════════════════════
 * HYPOTHESIS-FIRST CLARIFICATION EVALUATOR (v1.2.0)
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * PURPOSE:
 * Pre-evaluate symbolic rules to build candidate hypothesis set BEFORE
 * generating clarification options. This ensures clarifications are
 * sourced strictly from stage-scoped symbolic rule hypotheses.
 * 
 * CONSTRAINTS:
 * - Do not change symbolic rule definitions
 * - Do not add new database tables or schemas
 * - Do not introduce new AI reasoning or LLM diagnosis
 * - Do not alter treatment logic or confidence thresholds
 * - Use only existing rule metadata (conditions_json, observable_characteristics)
 * 
 * STEP 1: Load rules filtered by crop_code, stage_applicable, canonical_group
 * STEP 2: Filter by temporal constraints (crop_age_days_min/max)
 * STEP 3: Evaluate using partial condition matching only
 * STEP 4: Produce max 4 candidate hypotheses ranked by relevance
 * 
 * PHASE-17 UPDATE: Added temporal constraint filtering
 * ═══════════════════════════════════════════════════════════════════════════
 */
```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `const HYP_EVAL_MEMO_TTL_MS = 120_000;`:

```text
// ───────────────────────────────────────────────────────────────────────────
// FIX 4 (2026-08-19) — TURN-SCOPED MEMO
// The candidate set was evaluated TWICE per turn (graph path + legacy path),
// duplicating the full rule scan. Memoize by trace_id + the authoritative
// inputs so the second caller reuses the first evaluation. The legacy path
// itself is untouched.
// ───────────────────────────────────────────────────────────────────────────
```

In-code note that stood above `let effectiveObsChars = observableChars;`:

```text
      // CLARIFICATION ONTOLOGY CONTRACT:
      // 2026-08-13 — condition_code fallback. Verified against live DB: 1,140
      // decision_rules (including every RICE_NUTR_*_DEFICIT_001) have
      // observable_characteristics = null, while their condition_code IS the
      // canonical farmer-observable observation code (e.g. n_deficiency_rice),
      // present in observation_master (is_farmer_observable=true) and
      // observation_translations (mr/hi labels). Without this, the rule yields
      // ZERO farmer-facing options and the clarification layer falls back to the
      // English `cause` sentence. Deriving the observation from condition_code
      // lets each option carry a real observation_key: the farmer-observable
      // gate below still validates it, and the orchestrator's
      // translateClarificationOptions resolves the farmer-language label from
      // observation_translations. No hardcoded codes — condition_code is read
      // from the rule row (rule-repository loads decision_rules with SELECT *).
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 744, above: `let rulesRaw: any[] = [];`

```text
    // STEP 1.5: LOAD CROP-SCOPED RULES FROM THE SHARED SNAPSHOT
    // PERF: replaces a paged `.or(crop_code.ilike.<v>)` query (Seq Scan, ~571 ms).
    // ILIKE without wildcards == case-insensitive equality, and crop_code is
    // stored lowercase, so bucket lookup on lower(crop_code) yields the
    // IDENTICAL row set. Rule matching/scoring below is unchanged.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 510, above: `const getDiagnosticPower = (key: string): 'HIGH' | 'MEDIUM' | 'LOW' => {`

```text
  // P0 FIX: Diagnostic power registry for evidence-weighted confidence boosts
  // Moved inline to avoid circular deps, aligned with diagnostic-weight-registry.ts
```

### Line 43, above: `variety_id?: string | null;`

```text
  // Phase F — variety-aware resistance modulation. Optional; when present,
  // candidate scores get a bounded resistance multiplier from `variety_resistance`.
```
