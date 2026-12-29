# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/utils/db-ssot/phase1-caches.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-07-24 — Tier 1 audit cutovers: added three DB-SSOT accessors backing
 *   previously hardcoded agri constants:
 *     • `isChemicalClass(name, class)` over chemical_regulatory_status.chemical_class
 *       (replaces NEONICOTINOIDS hardcode in decision-graph-bridge.ts).
 *     • `getRotationFamily(chemical, moa_system)` over chemical_rotation_group
 *       (replaces IRAC/FRAC maps in safety-enhancement.ts).
 *     • `getMaxDosePerHa(chemical)` over system_config.max_safe_doses (JSON map
 *       keyed by active ingredient — replaces MAX_SAFE_DOSES in
 *       deterministic-response-builder.ts).
 *   Enrichment discipline (skip on miss / legacy fallback during cold-boot).
 * 2026-07-24 — P4b: added `findBannedChemicalMention(text, legacyMentionList)`
 *   for the safety-guardian emergency branch. Same hard-fail discipline as
 *   `isBannedChemical` — throws `SafetyCacheUnavailableError` when the
 *   cache is warm but the banned set is empty. Enables removal of the
 *   hardcoded `EMERGENCY_KEYWORDS.banned_used` array in safety-guardian.
 * 2026-07-24 — P6: added `advisoryDirectIntents` DB set (loaded from
 *   observation_intent_master where clarification_mode='DIRECT' and
 *   is_active=true) and `isAdvisoryDirectIntent(intent, legacyFallback)`
 *   enrichment accessor. Cold-boot / miss falls back to caller's legacy set.
 * 2026-07-24 — Phase 3b promotion: `getEmergencyObsCodes` reclassified from
 *   `enrichment` to `safety_hard_fail_on_miss`. Throws
 *   `SafetyCacheUnavailableError` when preload has completed but the set is
 *   empty, matching the discipline of `isBannedChemical` /
 *   `isRestrictedChemical`. Orchestrator emergency detection is P0 critical
 *   and must not silently fail open.
 * 2026-07-22 — Phase 3b cutover: safety accessors (`isBannedChemical`,
 *   `isRestrictedChemical`) now HARD-FAIL via `SafetyCacheUnavailableError`
 *   when the preload has completed but the cache is empty. Legacy fallback
 *   is retained ONLY for the cold-boot window (phase1CacheReady()===false).
 *   Callers MUST catch this error and refuse to emit a chemical
 *   recommendation for the turn rather than silently under-blocking.
 * 2026-07-22 — Phase 1 initial: four DB-SSOT caches replacing hardcoded
 *   TS arrays across decision-graph-bridge, orchestrator, hypothesis-evaluator,
 *   fact-extractor. Boot-time preload with single-flight promise; sync
 *   accessors used by hot-path callers.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * PHASE 1 DB-SSOT CACHES
 * ───────────────────────────────────────────────────────────────────────────
 * Replaces hardcoded agronomic constants with DB-driven Sets. All accessors
 * are SYNCHRONOUS to keep hot-path callers unchanged; freshness is guaranteed
 * by boot-time preload (or first-turn preload with single-flight promise).
 *
 * Two discipline classes per plan v2:
 *   - enrichment_skip_on_miss : safe to skip if DB unreachable (log + noop)
 *   - safety_hard_fail_on_miss: must NOT proceed without DB truth. Phase 1
 *     temporarily degrades to caller-supplied legacy fallback with a loud
 *     warning; Phase 3b will convert to a hard refusal once multilingual
 *     safety-refusal rows land in system_config.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/utils__db-ssot__phase1-caches.md; no code changed.
 * ───────────────────────────────────────────────────────────────────────────
 * ═══════════════════════════════════════════════════════════════════════════
```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `export function findBannedChemicalMention(`:

```text
// P4b (2026-07-24): safety-guardian emergency-branch helper. Scans a free-text
```

In-code note that stood above `export function getEmergencyObsCodes(legacyFallback: readonly string[] = []): Set<string> {`:

```text
// Phase 3b promotion (2026-07-24): emergency observation codes are SAFETY
```

In-code note that stood above `export function isAdvisoryDirectIntent(`:

```text
// P6 (2026-07-24): advisory DIRECT-mode intents from observation_intent_master.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 235, above: `if (phase1CacheReady()) {`

```text
  // Phase 3b: once the cache preload has completed, an empty banned set is a
  // safety-critical failure — hard-fail rather than silently under-blocking.
```
