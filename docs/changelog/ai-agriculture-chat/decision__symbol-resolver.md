# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/decision/symbol-resolver.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-07-22 — Phase 3b cutover: shared observation-index is now
 *     AUTHORITATIVE for alias resolution when warm. Legacy per-request DB
 *     round-trips are used only as a fallback when the index reports
 *     `observationIndexReady()===false` (cold boot / preload failure). Shadow
 *     `[OBS_INDEX_DIFF]` calls removed. Master-row check is unchanged since
 *     the index also stores master rows; a `resolveMasterFromIndex()`
 *     helper avoids DB when possible.
 *   2026-07-22 — Phase 2: added shadow dual-read against the shared
 *     observation-index. Legacy result was returned verbatim.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 1, above: `import { SymbolContract } from '../runtime/symbol-contract.ts';`

```text
/**
 * DB-backed graph symbol resolver.
 *
 * Authority lives in public.observation_aliases and public.observation_master.
 * This module performs identity resolution only; it contains no agronomic
 * mappings, crop branches, pest rules, or text-derived diagnosis logic.
 *
 * CHANGE LOG (newest first)
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/decision__symbol-resolver.md; no code changed.
 */
```
