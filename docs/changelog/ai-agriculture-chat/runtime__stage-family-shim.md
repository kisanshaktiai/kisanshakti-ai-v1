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
