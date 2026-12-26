# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/layers/rule-evaluation-layer.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
//   2026-09-26 16:15 UTC — Filled previously-missing required SymbolicFact fields (all_observations, has_pest_evidence, soil micronutrient ppm fields) with safe defaults in the legacy non-authoritative fact-builder branch so the literal satisfies SymbolicFact (type-only; this branch never sourced those values before either).
// RULE EVALUATION LAYER - Layer 3 in 5-Layer Symbolic Brain Architecture
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/layers__rule-evaluation-layer.md; no code changed.
//   2026-12-04 12:30 UTC — Legacy fact builder: missing 24-hour rain gives recent_rain=false and soil_moisture_estimated='UNKNOWN' instead of treating it as 0 mm ('DRY').

```
