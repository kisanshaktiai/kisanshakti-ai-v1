# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/utils/db-ssot/observation-source.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-08-02 — P0-A.1 CREATED. Single shared read of `observation_master` and
 *   `observation_aliases` per isolate. Previously OBS_INDEX, TAXONOMY and
 *   OBS_CLASSIFICATION each issued their own paginated read of both tables
 *   (~9.5 s of a 22.6 s cold request). This module reads each table EXACTLY
 *   ONCE (TTL-gated, single-flight, same in-flight-lock pattern as
 *   `utils/crop-vocabulary-cache.ts`) and hands the raw rows to each consumer,
 *   which keeps its own projection/filter logic verbatim.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * CONTRACT — this file adds NO agronomic knowledge and NO filtering opinion.
 *   - `observation_master` is loaded WITHOUT an `is_active` filter (the
 *     taxonomy consumer legitimately needs all 2550 rows; OBS_INDEX and
 *     OBS_CLASSIFICATION filter `is_active === true` in memory → 2007).
 *   - `observation_aliases` is loaded WITH `active = true`, because all three
 *     consumers apply exactly that filter today — keeping it in SQL preserves
 *     the identical row set and avoids paging inactive rows.
 *   - Column sets are the SUPERSET of what the three consumers select.
 *   - On error the arrays stay empty and `partial` is true; every consumer
 *     degrades exactly as it did when its own query failed.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/utils__db-ssot__observation-source.md; no code changed.
 * ───────────────────────────────────────────────────────────────────────────
 * ═══════════════════════════════════════════════════════════════════════════
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 67, above: `const MAX_CONCURRENT_PAGES = 6;`

```text
/**
 * PARALLEL PAGINATION. PostgREST hard-caps a response at 1000 rows, so a 14k
 * row table needs 15 requests. Issuing them serially cost ~10 s; here we ask
 * for the exact count once and then fetch the pages concurrently (bounded),
 * preserving page order when assembling. Row set and ordering are identical
 * to the serial version — this is purely a transport-level change.
 */
```
