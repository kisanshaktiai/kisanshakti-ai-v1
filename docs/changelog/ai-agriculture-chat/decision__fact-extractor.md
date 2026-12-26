# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/decision/fact-extractor.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
//   2026-08-27 — P0 FINAL PRODUCTION FIX (fact-extractor lane of the
//     graph-authority fix). ZERO agronomic constants in this file.
//     (a) critical_stage: hardcoded stage-name list REMOVED. Read only from
//         authoritative stage metadata (`landState.crop.is_critical_stage`,
//         boolean, supplied by the state loader / phenology SSOT). Absent ⇒
//         critical_stage=false, critical_stage_known=false ⇒ NON-EVALUABLE.
//     (b) soil_moisture_estimated: rainfall-derived WET/MOIST/DRY REMOVED.
//         Read `landState.soil.moisture_status` (validated measurement/model)
//         or UNKNOWN.
//     (c) soil_*_status / ndvi_status / stress_level: local N-P-K and NDVI
//         bands REMOVED. Read `landState.derived.*` — the SSOT interpretation
//         computed by authoritative-state-loader from `system_config` rows —
//         or UNKNOWN.
//     (d) recent_rain: no mm threshold. true iff a measured 24h rainfall
//         value > 0 exists. The raw value is exposed as `rainfall_24h_mm` so
//         rules threshold it in `conditions_json` (data in DB, not code).
//     (e) has_pest_evidence: legacy in-code pest code list REMOVED. DB-SSOT
//         `isPestIndicator` (observation_master) only; false when unloaded.
//     (f) risk_level: in-code stress/severity heuristic REMOVED. Read
//         `landState.derived.risk_level` or UNKNOWN.
//     (h) 4.2.0: exposes `cultivation_method` (landState.crop.cultivation_method,
//         canonical) so CONTEXT_SUFFICIENT rules can evaluate it exactly.
//     (g) EVIDENCE LEAK CLOSED: primary_symptom is no longer pushed into
//         all_observations. all_observations = caller-supplied codes only;
//         the SymbolicReasoner re-gates them to CONFIRMED ∪ PERCEIVED.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/decision__fact-extractor.md; no code changed.

```
