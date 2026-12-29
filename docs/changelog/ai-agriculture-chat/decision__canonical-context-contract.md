# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/decision/canonical-context-contract.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-07-12 — v2.2.0 biological_profile authority. cultivation_method is now
 *   sourced from the biological_state produced by resolve_crop_phenology_for_land
 *   (which composes resolve_biological_profile → pure resolve_crop_phenology).
 *   Falls back through crop_schedules → landContext.cultivation_method for
 *   pre-v7 call paths. Contract shape unchanged (still optional/nullable).
 * 2026-07-11 — v2.1.0 context-preservation extension. Added additive optional
 *   field-twin fields (crop lifecycle dates from crop_schedules, biological_state
 *   ref, soil extras, water/irrigation, weather forecast + rainfall_after_sowing,
 *   ndvi reliability, geo, area_acres) plus a `sources` provenance sub-tree.
 *   Strict authority: crop identity / variety / lifecycle dates MUST originate
 *   from `crop_schedules`; stage from `biological_state`. Soil / NDVI / weather
 *   may legitimately fall back to `lands_cache` — logged, not errored. Existing
 *   lock invariants untouched; all additions are optional/nullable.
```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

```text
 * 2026-12-11 — The builder reads the field names the orchestrator's land context
 *   really carries: soil N/P/K as *_kg_per_ha, organic carbon as organic_carbon,
 *   soil confidence as confidence_level, NDVI trend as ndvi_trend, longitude as
 *   center_lon, and the turn's weather reading as current.temperature_c /
 *   current.humidity_percent. Before, these stayed null in the frozen context
 *   (and in ai_decision_log.context_snapshot) although the land had the data.
 *   The 24-hour rain is not copied into rainfall_mm, whose window is not defined.
 *   Contract shape unchanged.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 173, above: `export function hasCropAndStage(landContext: any): boolean {`

```text
// BUILDER FUNCTION: Creates canonical context from landContext

/** 2026-12-27 — true when the land has a crop and a stage; without both, buildCanonicalContext below refuses the turn. */
```
