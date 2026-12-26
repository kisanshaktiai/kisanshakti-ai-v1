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
