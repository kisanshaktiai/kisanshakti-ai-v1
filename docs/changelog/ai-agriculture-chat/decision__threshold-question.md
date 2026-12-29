# Archived comments - `supabase/functions/ai-agriculture-chat/decision/threshold-question.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 24, above: `export function thresholdInLanguage(row: RuleGateRow | null | undefined, language: string, options: { reviewed`

```text
/**
 * The threshold in the farmer's language; the English words when no translation is stored. '' = none stored.
 * reviewedOnly: '' also when threshold_unit_words has no entry, because some stored limits are not a count ("preventive treatment").
 */
```

### Line 1, above: `import { getConfigJson } from '../utils/db-ssot/system-config-cache.ts';`

```text
/**
 * CHANGE LOG (newest first)
 * 2026-12-28 UTC (2) — "Not counted yet" keeps the two answer cards open (waiting), so the farmer can come back with the count.
 * 2026-12-28 UTC — New. When the cause is clear and its treatment is a pesticide with a threshold, the one missing fact is
 * the farmer's count. The brain asks for it instead of ending with "count first", and decides on the answer:
 *   at or above the limit → the rule's product is released;  below → no pesticide now;  not counted → held, as before.
 *
 * The three answer cards carry context codes (context_ = not a crop sign, see runtime/evidence-classifier.ts), so an
 * answer never enters the cause graph. The rule asked about travels on the card (hypothesis_condition_id) and the answer
 * counts only for that rule. A typed number is compared with the stored limit when that limit is one number.
 * Sentences: system_config threshold_question_<lang>, threshold_option_{reached|below|not_counted}_<lang>,
 * threshold_below_text_<lang>; unit words: threshold_unit_words. Without them nothing is asked.
 */
```
