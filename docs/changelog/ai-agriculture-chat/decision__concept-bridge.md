# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/decision/concept-bridge.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-07-26 — F1/F3 audit: removed the `assertion_strength='LITERAL'`
 *     exclusion from `resolveCropCanonicalObservations` (it hid 98.5% of the
 *     curated IOM evidence). Peer injection is now ordered by
 *     `decision/evidence-confidence.ts`. All code comparisons routed through
 *     `utils/canonical-code.ts` (lower_snake SSOT).
 *   2026-07-22 — Phase 3b cutover: `bridgeToCropVocab` now uses the shared

 *     observation-index as the authoritative alias resolver when warm.
 *     Legacy per-request `observation_aliases` query is retained ONLY as a
 *     cold-boot fallback (index not yet preloaded). Shadow `[OBS_INDEX_DIFF]`
 *     instrumentation removed.
 *   2026-07-09 04:12 UTC — Wired BIOLOGICAL_SCOPE_CONTRACT (P1). New optional
 *     `cropContext` on `bridgeCodesDb` triggers a post-bridge scope filter
 *     via `runtime/graph-contracts.ts::filterByBiologicalScope`. Cross-crop
 *     organ-specific codes are dropped with [OBS_SCOPE_REJECT] before they
 *     enter GRAPH_TRUTH_BUILT. Backward compatible: no context → no filter.
 *   2026-07-04 — DB-wired v3.0 using public.observation_aliases.
 *
 * Runtime bridge from raw extractor labels into canonical observation
 * codes using the `public.observation_aliases` table as the ONLY source
 * of truth. NO hardcoded crop/stage/symptom/pest/disease mappings.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/decision__concept-bridge.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `try {`:

```text
  // Phase 3b cutover (2026-07-22): shared observation-index is authoritative
```
