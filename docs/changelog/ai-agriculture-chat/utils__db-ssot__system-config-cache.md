# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/utils/db-ssot/system-config-cache.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-07-24 — Initial. Loads all rows from public.system_config into an
 *     in-memory map. TTL 10 min, single-flight preload. Synchronous typed
 *     accessors (`getConfigNumber`, `getConfigJson`) for hot-path callers.
 *     Callers pass a `legacyFallback` used ONLY when the cache is not yet
 *     ready (cold-boot) OR the key is missing. Once the cache has loaded
 *     successfully, missing keys log a `[SYSCFG_MISS]` warning and return the
 *     provided legacy value so behavior stays identical to the pre-migration
 *     baseline. No safety-hard-fail semantics here — these are tunables, not
 *     regulatory truth.
```
