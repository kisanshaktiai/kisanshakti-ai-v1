# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/utils/canonical-code.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-07-26 (RC-2) — Added `canonicalRuleId` / `canonicalHypothesisId`
 *     (UPPER_SNAKE) after DB verification proved rule/hypothesis identifiers
 *     are uppercase, contradicting this file's original header. Deprecated
 *     `canonicalSymbolCode`.
 *   2026-07-26 — CREATED. Forensic audit F3: `canonicalizeObservationKey`
 *     existed in `runtime/clarification-contract.ts` but was imported by only
 *     4 files. Every other matching layer re-implemented its own normalizer
 *     with a DIFFERENT shape (`.toUpperCase()`, `/[\s-]/g` without `+`, or no
 *     separator folding at all). Any comparison where one side was uppercased
 *     and the other was DB-lowercase silently returned no match — the
 *     "rules blocked by normalization" defect.
 *
 * DB-VERIFIED CANONICAL FORMS (re-queried 2026-07-26):
 *   observation_master.observation_code     2549 rows / 0 upper → lower_snake
 *   observation_translations.observation_code 5172 rows / 0 upper → lower_snake
 *   hypothesis_conditions.condition_key      736 rows / 0 upper → lower_snake
 *   decision_rules.rule_id                  1853 rows / all upper → UPPER_SNAKE
 *   hypothesis_rule_mapping.rule_id         1820 rows / all upper → UPPER_SNAKE
 *   intent_observation_mapping.intent_code   all uppercase        → UPPER_SNAKE
 *   intent_observation_mapping.crop_code     all lowercase        → lower_snake
 *   intent_observation_mapping.growth_stage  all lowercase        → lower_snake

 *
 * This file contains ZERO agronomy. It is pure string framework.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/utils__canonical-code.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
```
