# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/decision/failure-class-detector.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-07-29 10:55 UTC — FIX C1-b: isEarly/isVegetativeStageFromDB accept cultivationMethod and forward it to getStageRow.
 * ═══════════════════════════════════════════════════════════════════════════
 * FAILURE CLASS DETECTOR - CANONICAL SYMBOL VERSION
 * ═══════════════════════════════════════════════════════════════════════════
 * CHANGE LOG
 *   2026-07-11 UTC — v4-P4: `getFailureClassFallbackOptions` no longer
 *     returns per-class hardcoded observation lists (STUNTED_GROWTH / WILTING
 *     / LEAF_CURLING / etc.). Symptom generation is DB territory. Empty [] is
 *     returned; callers must fall through to WAITING_FOR_OBSERVATION.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * PURPOSE:
 * Determine primary failure class before generating clarification options.
 * Uses ONLY canonical ObservationKeys - NO hardcoded language strings.
 *
 * REFACTORED: Phase-1 SSOT Compliance
 * - Removed all hardcoded Marathi/Hindi/English keyword arrays
 * - Now operates exclusively on pre-extracted canonical symbols
 * - Language-agnostic logic for production readiness
 *
 * FAILURE CLASSES:
 * - ESTABLISHMENT_FAILURE: Plant death, gaps, poor emergence
 * - VEGETATIVE_STRESS: Growth issues during vegetative stage
 * - PEST_DAMAGE: Visible insect/pest activity
 * - DISEASE_SYMPTOM: Fungal, bacterial, viral symptoms
 * - NUTRIENT_DEFICIENCY: Nutrient-related visual symptoms
 *
 * RULES:
 * 1. Derive failure class from canonical observations only
 * 2. No language-dependent logic - pure canonical symbol matching
 * 3. Used to scope clarification domain
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/decision__failure-class-detector.md; no code changed.
 *
 * ═══════════════════════════════════════════════════════════════════════════
```
