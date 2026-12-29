# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/utils/db-ssot/observation-index.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-08-02 — P0-A.1: observation_master / observation_aliases are no longer
 *   read here. Both come from the shared `db-ssot/observation-source.ts`
 *   loader (one read per isolate); the projections below are unchanged —
 *   `is_active === true` is now applied in memory instead of in SQL.
 * 2026-07-22 — Phase 2 initial: unified observation index (SHADOW mode).
 *   Boot-time paginated load of four observation tables into a single
 *   in-memory index with sync accessors. Publishes `observationIndexDiff()`
 *   so per-site legacy queries can be dual-read-compared without changing
 *   their result. Zero routing / decision change in this phase — index is
 *   populated but NOT authoritative. After a 7-day clean window with zero
 *   `[OBS_INDEX_DIFF]` findings the per-site queries will be cut over
 *   (Phase 3b task, gated on this signal).
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * SSOT tables:
 *   - public.observation_master        (2540 active rows, PostgREST-paginated)
 *   - public.observation_aliases       (paginated; alias_code / alias_normalized / alias_text → canonical_code)
 *   - public.observation_translations  (paginated; per-language labels)
 *   - public.observation_intent_master (paginated; intent_code metadata)
 *
 * DISCIPLINE: enrichment_skip_on_miss. This loader is a READ-THROUGH INDEX
 * and MUST NOT hard-fail anything in Phase 2. If a table load errors, the
 * corresponding accessor returns null / empty and one warn line is emitted.
 * No caller may branch on this index in Phase 2 — all consumers still make
 * their existing queries. `observationIndexDiff()` merely LOGS divergence.
 *
 * INVARIANT: DB is brain. This file never encodes agronomic classification.
 * It only mirrors DB rows verbatim (with case-normalised lookup keys).
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/utils__db-ssot__observation-index.md; no code changed.
 * ───────────────────────────────────────────────────────────────────────────
 * ═══════════════════════════════════════════════════════════════════════════
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 276, above: `export function resolveCropPeer(code: string, applicableUpper: Set<string>): string | null {`

```text
/**
 * 2026-09-07 — CROP-PEER BRIDGE. A perceived universal code (crop_group 'universal') is resolved to the
 * crop-scoped code that shares its symptom_type when that crop code is in the caller's applicable set.
 * Live trace_mtqr3uk2_alf6wb: "pik valat aahe" → LLM perceived `lodging` (universal) → rejected as not
 * applicable to rice although `rice_lodging` (same symptom_type after data fix) is the rice hypothesis input.
 */
```
