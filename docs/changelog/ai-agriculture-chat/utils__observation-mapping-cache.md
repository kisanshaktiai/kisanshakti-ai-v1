# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/utils/observation-mapping-cache.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-07-09 10:35 UTC — SCOPE-AWARE REFACTOR. The cache no longer collapses
 *     `intent_observation_mapping` down to `intent_code`. It now retains the
 *     full 4-dimensional row set (crop_code, growth_stage, das_min, das_max,
 *     assertion_strength, confidence_rank) and applies scope at lookup time.
 *
 *     Previously `getObservationsForIntent(intent)` returned the UNION of
 *     every crop / stage / DAS row for that intent, which put wrong-crop
 *     observation codes (brinjal, chilli, onion, cotton, sugarcane, …) on
 *     screen for a rice land at DAS=31 stage=transplanting.
 *
 *     Fail-closed: an out-of-scope lookup returns an empty entry. There is
 *     NO fallback to the unscoped union anywhere.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * SSOT: `public.intent_observation_mapping` joined against
 * `public.observation_master` for the modal `affected_plant_part` per intent.
 *
 * CONTRACT (2030 Neuro-Symbolic Brain):
 *  - Loaded ONCE per edge request boot by `orchestrator.ts` alongside
 *    `StageKnowledgeCache.loadStageKnowledge`.
 *  - Consumers call `getObservationsForIntent(intentCode, scope)` where
 *    `scope = { crop_code, growth_stage, das }` from the frozen
 *    BiologicalState / canonical land context.
 *  - Cache MISS or empty scope-filtered result → returns an empty entry —
 *    caller MUST log `[OBS_MAPPING_CACHE_MISS]` and produce NO observation
 *    codes. NEVER fall back to hardcoded agronomy or unscoped unions.
 *
 * FILTER POLICY:
 *  - Row filter:      `is_active=true`
 *  - Assertion order: LITERAL > STRONG_HYPOTHESIS > DIFFERENTIAL
 *  - Crop scope:      cropCode.toLowerCase() ∪ 'all' ∪ 'universal'
 *  - Stage scope:     normalizeStageForDB(stage) ∪ 'all'
 *  - DAS scope:       das === null OR das_min ≤ das ≤ das_max
 *  - Dedup by `observation_code` — keep row with best (lowest) rank
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/utils__observation-mapping-cache.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 419, above: `export function getIntentCodesForLane(cultivationMethod?: string | null): Set<string> | null {`

```text
/**
 * Intents eligible for a given cultivation lane.
 * Reads observation_intent_master.cultivation_method_applicable via the
 * observation-index cache. '{any}' (is_wildcard) is always eligible.
 * Returns null if the intent cache is cold, so callers can fail open.
 */
```

### Line 401, above: `export function hasCropSpecificIntentRows(cropCode?: string | null): boolean | null {`

```text
/**
 * 2026-12-07 — true when `intent_observation_mapping` holds at least one active row written for
 * this crop itself (not a crop-agnostic row). Returns null when the cache is cold.
 * A crop with no rows of its own is a crop the table has not been filled for yet; the crop-agnostic
 * rows alone must not be read as "these are the only question types that apply to this crop".
 */
```

### Line 383, above: `const codes = listActiveIntentCodes();`

```text
  // 2026-12-14 — the crop scope is observation_intent_master.applicable_crops (null or empty = every crop).
  // intent_observation_mapping only says which cards an intent shows; read as the crop authority it hid weeds
  // from 9 of 12 crops and let cotton-only intents through for wheat (audit 13 Dec, B1).
```

### Line 375, above: `export function getIntentCodesForCrop(cropCode?: string | null): Set<string> | null {`

```text
/**
 * P0-B.1 — DB-SSOT crop scope for intents.
 * Returns the set of intent codes that have at least one active
 * `intent_observation_mapping` row applicable to `cropCode`. Rows with a NULL
 * crop_code are crop-agnostic and therefore eligible for every crop.
 * Returns null when the cache is cold (caller must not filter in that case).
 */
```

### Line 153, above: `const iom: IOMRow[] = [];`

```text
  // Paginate IOM to bypass the PostgREST 1000-row cap — 13k+ rows expected.
  // Pages are fetched CONCURRENTLY (bounded) after an exact count; ordering is
  // preserved by writing each page into its slot. Same rows, same order.
```

### Line 116, above: `const CULTIVATION_UNIVERSAL = ['universal', 'all', 'any', '*'];`

```text
/**
 * FIX 5 (2026-08-29) — shared cultivation-method eligibility test.
 * Semantics mirror decision/context-rule-selector.ts `cultivationMatches`
 * (FIX 6 fail-closed convention) and reuse the DB-SSOT lane hierarchy loaded
 * from cultivation_method_master, so sri → transplanted and
 * direct_seeded_dry → direct_seeded resolve without anything hardcoded.
 *
 *   empty / null list          → PASS (rule is universal)
 *   list has universal token   → PASS
 *   list has a DB wildcard     → PASS
 *   method unresolved          → BLOCK (fail-closed; the rule names methods)
 *   otherwise                  → PASS iff laneChain(method) intersects list
 */
```

### Line 71, above: `const laneParent = new Map<string, string | null>();`

```text
// ── CULTIVATION LANE HIERARCHY (DB-SSOT) ─────────────────────────────────────
// `cultivation_method_master.parent_method_code` is the ONLY authority on lane
// ancestry (sri → transplanted, direct_seeded_dry → direct_seeded, …). Nothing
// about lanes is hardcoded here.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 396, above: `for (const intent of listActiveIntentCodes()) {`

```text
  // 2026-12-14 — every active intent, not only intents that have card-mapping rows (an intent with no rows,
  // such as fruit drop, was dropped whenever the land's lane was known; audit 13 Dec, B1).
```
