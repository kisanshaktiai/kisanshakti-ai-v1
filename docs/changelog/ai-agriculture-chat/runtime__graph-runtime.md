# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/runtime/graph-runtime.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-07-11 UTC — v4-P7: added `assertNotAnIntentCode(code, site)` +
 *     `registerIntentCodeSet(codes)` intent-leak guard. Non-throwing log
 *     `[OBS_INTENT_LEAK]` so `confirmed_observations` / `known_observations`
 *     never absorb intent codes (e.g. EMERGENCE_FAILURE becoming an
 *     "observation"). Wire callers on push sites; flip to throw once clean.
 *   2026-07-11 UTC — Context preservation: accept optional `canonical_context`
 *     (frozen CanonicalContext v2.1.0), enforce strict split-check on
 *     authority-owned fields (crop_code, growth_stage, DAS, variety_id, NDVI
 *     primitives + sources.crop === 'crop_schedules' + sources.stage present),
 *     forward the full canonical object into the evaluator via `passthrough`
 *     so DB predicates that reference soil.moisture, weather.forecast_7d,
 *     transplant_date, irrigation_type, biological_state.stage_uuid can now
 *     resolve. Soil/NDVI/weather fallback to lands_cache is legitimate — logged,
 *     never errored. Emits one additive audit line [CANONICAL_CONTEXT_FLOW].
 *   2026-07-09 09:25 UTC — Added final OBS_GATE runtime invariant: diagnostic
 *     calls with zero confirmed observations return WAITING_FOR_OBSERVATION
 *     and do not execute evaluateCandidateHypotheses.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 1, above: `import {`

```text
/**
 * ═══════════════════════════════════════════════════════════════════════════
 * FILE:      supabase/functions/ai-agriculture-chat/runtime/graph-runtime.ts
 * ROLE:      SINGLE mandatory entrypoint to the hypothesis graph.
 * AUTHORITY: RUNTIME SSOT — only `runGraphRuntime` may call
 *            `evaluateCandidateHypotheses`. Any other direct import is a P0.
 * STATUS:    ACTIVE
 * VERSION:   v1.0 (introduced by PR-2)
 * LAST_PR:   PR-6 (header stamping, 2026-07-06)
 * STAMPED:   2026-07-06
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Architecture invariant (PR-2, 2026-07-06):
 *   DB  = Agriculture Brain (SSOT)
 *   TS  = Deterministic Graph Runtime            ← this file
 *   LLM = Farmer Language Narrator (never reasons)
 *
 * CONTRACT
 *   • `evaluateCandidateHypotheses` is called from EXACTLY ONE place in the
 *     entire codebase: `runGraphRuntime` below. Any other direct import of
 *     `evaluateCandidateHypotheses` is a P0 violation of the graph pipeline
 *     and must be rewritten to call `runGraphRuntime`.
 *
 *   • Every successful run flips `graphExecuted = true` via the optional
 *     `markExecuted` hook the caller supplies. This is what the downstream
 *     clarification-authority uses to enforce "clarification cannot fire
 *     before the hypothesis graph has run".
 *
 *   • Emits ONE canonical trace line per invocation:
 *         [GRAPH_RUNTIME] loader=HypothesisEvaluator trace=… winner=… ms=…
 *     Auditors grep this to reconstruct any turn.
 *
 * NON-GOALS
 *   • No scoring, no SQL, no agronomy. Heavy retrieval stays in
 *     `../decision/hypothesis-evaluator.ts` until the loader-based SSOT
 *     collapse lands (tracked separately).
 * ═══════════════════════════════════════════════════════════════════════════
 * CHANGE LOG
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/runtime__graph-runtime.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
 */
```
