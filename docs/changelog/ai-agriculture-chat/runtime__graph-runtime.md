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
