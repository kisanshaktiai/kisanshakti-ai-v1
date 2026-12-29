# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/agents/biological-state.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-09-26 15:42 UTC — Type-only fix: cast c.severity to keyof typeof
 *   SEVERITY_WEIGHTS to resolve TS7053 index error; no behavior changed.
 * 2026-08-30 — v8 (2nd forensic audit R2, P1): gdd_accumulated now also reads the
 *   resolver's `current_gdd` (was always null from resolver rows). Additive evidence-contract fields —
 *   `authority` (evidence tier, policy vocabulary), `confirmation`
 *   (ESTIMATED | OBSERVED | CONFIRMED | UNKNOWN), `evidence_conflicts` (tier
 *   disagreements recorded by the phenology reconciler) and `evidence_sources`
 *   (resolver v10 tags). Sourced from the reconciled row or parsed from the
 *   resolver's `authority:` / `confirmation:` evidence tags; never inferred here.
 *   A stage is exposed as CONFIRMED only when the ledger/photo contract says so.
 * 2026-07-28 04:45 UTC — FIX C1: removed setActiveCultivationMethod() call and
 *   its import; module-scope stage lane state was deleted upstream.
 * ═══════════════════════════════════════════════════════════════════════════
 * PHASE 1 — IMMUTABLE BIOLOGICAL STATE (Single Source of Truth)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * The BiologicalState object is the ONLY authoritative representation of a
 * crop's biological phenology at request time. It is produced EXACTLY ONCE
 * per turn from the SQL function `resolve_crop_phenology(p_land_id)` and
 * then frozen. No downstream module may mutate growth_stage, DAS, stage_code,
 * or crop identity after this point.
 *
 * Hard invariants:
 *   1. Only `buildBiologicalState()` may construct a BiologicalState.
 *   2. The object is `Object.freeze()`-d — reassignment throws in strict mode.
 *   3. Consumers read `state.growth_stage`, `state.das`, etc. They MUST NOT
 *      overwrite `landContext.growth_stage` when `landContext.biological_state`
 *      is present and `is_locked === true`.
 *   4. Guard callers use `assertBiologicalStateLocked(landContext)` to fail
 *      fast if a code path tries to mutate stage after lock.
 *
 * Producers other than resolve_crop_phenology (GDD engine, contextValidation
 * reconciler, sanity-check overrides in index.ts) must SKIP their write when
 * biological_state is locked and log a `[BIO_STATE_WRITE_BLOCKED]` line.
 * ═══════════════════════════════════════════════════════════════════════════
 * CHANGE LOG
 *   2026-07-12 UTC — v7: cultivation_method now sourced from the composed
 *     wrapper resolve_crop_phenology_for_land, which internally calls
 *     resolve_biological_profile (assembles context from lands/schedules)
 *     and hands it to the pure resolve_crop_phenology. TS shape unchanged.
 *     NULL cultivation_method rows in crop_stage_master are treated as
 *     data-quality issues and never match at runtime (see SQL + cache).
 *   2026-07-11 UTC — v5-P8: activated biological constraint producer.
 *     New export `evaluateBiologicalConstraints(supabase, canonicalDraft,
 *     cropCode)` reads `decision_rules` WHERE category='BIOLOGICAL_CONSTRAINT'
 *     (crop-scoped OR crop_code IS NULL) and evaluates each rule's
 *     `conditions_json.canonical` predicate map via `resolvePath` +
 *     `comparePredicate`. Emits BiologicalConstraint[] whose `code`,
 *     `severity`, and `source` all originate in DB rows — zero TS agronomy.
 *     Orchestrator now passes the result as the 3rd arg to
 *     `buildBiologicalState`, so `predicted_stage_confidence` finally
 *     decays when the field twin contradicts the calendar-picked stage.
 *   2026-07-11 UTC — v4-P1 (generic all-crop): additive fields
 *     `predicted_stage_confidence` and `biological_constraints[]` +
 *     `BiologicalConstraint` DTO. Constraints are DB-authored (opaque codes);
 *     runtime graph-math weights (SEVERITY_WEIGHTS: INFO=0/WARN=0.2/BLOCK=0.6)
 *     decay predicted-stage confidence without ever mutating growth_stage.
 *     `NOT_ESTABLISHED` explicitly rejected as a stage — it is a constraint.
 *     Existing callers unaffected: `buildBiologicalState(landId, phenology)`
 *     still works; `biologicalConstraints` param defaults to [].
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/agents__biological-state.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

In-code note that stood above `const evidenceSources: ReadonlyArray<string> = Object.freeze(`:

```text
  // FIX C1 (2026-07-28): removed setActiveCultivationMethod call —
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 170, above: `gdd_accumulated:`

```text
    // v8 wiring fix: the resolver row exposes GDD as `current_gdd`; `gdd_accumulated` only
    // exists on reconciler-shaped rows. Accept both so the locked state stops reporting null
    // GDD for every land that has one (orchestrator reads state.gdd_accumulated for GDD).
```

### Line 43, above: `readonly authority: string;`

```text
  // v8 (2026-08-30) — evidence contract. `authority` ranks the SOURCE CLASS behind the
  // stage (morphology > farmer_observation > sensor > thermal_model > calendar);
  // `confidence` above stays the source's OWN value. `confirmation` is the field-truth
  // status: only validated photos / farmer events can make a stage OBSERVED, and only the
  // ledger's photo contract can make it CONFIRMED. Consumers narrating the stage MUST
  // hedge anything that is not CONFIRMED.
```
