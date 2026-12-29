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

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `allowFuzzyMatch: input.options?.allowFuzzyMatch ?? false,`:

```text
    // FIX-B4a (P1, 2026-08-09): fuzzy matching is now explicit opt-in only.
    // Previously low understanding-confidence (<0.7) auto-enabled fuzzy rule
    // matching — loosening evidence requirements exactly when the farmer was
    // LEAST understood. Correct behaviour for low understanding confidence is
    // clarification, not looser matching. ROLLBACK: restore `?? ((input.
    // understanding?.confidence ?? 0) < 0.7)`.
```

In-code note that stood above `urgencyOverride: false`:

```text
    // P0 (2026-08-27): urgency NEVER enables fuzzy matching.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 313, above: `all_observations: [],`

```text
    // EVIDENCE — this legacy (non-authoritative) fact-builder path does not
    // derive canonical observation-code evidence, so it reports none rather
    // than fabricating values (matches pre-existing behavior of this branch).
```
