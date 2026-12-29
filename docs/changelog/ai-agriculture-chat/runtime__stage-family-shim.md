# Archived change log — `supabase/functions/ai-agriculture-chat/runtime/stage-family-shim.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
 * 2026-12-12 — openOperations(): the operation windows open on this land for this request (read from the stage-knowledge cache).
 * 2026-08-19 09:10 UTC — FIX 3: STAGE_GRAPH_MISS logs de-duplicated per (crop,stage) per 60s — stops the per-hypothesis log flood.
 * 2026-07-29 10:55 UTC — FIX C1-b: cultivationMethod arg resolves against the request-scoped lane (AsyncLocalStorage in stage-knowledge-cache) when omitted. No hardcoded families.
 * ═══════════════════════════════════════════════════════════════════════════
 * STAGE GRAPH READER — DB-backed replacement for the old shim
 * ═══════════════════════════════════════════════════════════════════════════
 * SSOT: `public.crop_stage_graph` joined against `public.crop_stage_master`.
 * Loaded by `utils/stage-knowledge-cache.ts` at request boot; this module
 * only READS from that cache via the `__stageKnowledgeCacheRef` global that
 * the orchestrator publishes.
 *
 * REMOVED (2026-07-08 forensic audit): the previous hardcoded
 * `STAGE_FAMILIES` map violated the "no hardcoded agri logic" contract by
 * duplicating what `crop_stage_graph` already curates in the database. That
 * map is GONE. If the DB has no entry for a `(crop, stage)`, callers get a
 * singleton family (`[stage]`) and strict equality — no TS-side substitution.
 *
 * PUBLIC API (backwards-compatible signatures):
 *   - normalizeStageKey(s)                    canonical lowercase snake form
 *   - stageFamily(stage, crop?)               DB adjacency or singleton
 *   - stagesEquivalent(a, b, crop?)           DB check or strict equality
 * ═══════════════════════════════════════════════════════════════════════════
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 79, above: `export function isKnownStage(`

```text
// FIX 2 (2026-08-29) — "is this (crop, stage) curated in crop_stage_master?"
// The StageGate used `stageFamily().length > 1` as its "ontology known" test,
// which conflated "has equivalence edges" with "exists". Now that ordering
// edges no longer widen families, most stages have singleton families and
// that test would fail-open on every rule. This is the correct predicate.
// Returns null when the cache is unavailable (caller decides the policy).
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 93, above: `export function openOperations(): readonly string[] {`

```text
// 2026-12-12 — operation names (sowing, harvest ...) whose window is open on this land now.
// Empty when the cache is unavailable, nothing is bound, or stage_operation_policy is off.
```
