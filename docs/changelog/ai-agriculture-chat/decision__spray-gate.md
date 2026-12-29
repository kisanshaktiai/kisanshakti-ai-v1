# Archived comments - `supabase/functions/ai-agriculture-chat/decision/spray-gate.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 122, above: `export async function holdUncheckedNotes(supabase: any, decision: any, traceId?: string | null): Promise<strin`

```text
/**
 * The notes of other rules leave the decision before any text is written when their own checks do not pass, so the reply
 * text, the card and the structured data agree. The matched rules stay in the decision record; only the notes go.
 */
```

### Line 1, above: `import { getConfigRaw } from '../utils/db-ssot/system-config-cache.ts';`

```text
/**
 * CHANGE LOG (newest first)
 * 2026-12-29 UTC — PEST LIMIT OF A STATE. `pest_limit_by_region` {region: {rule_id: limit}} replaces the rule's own limit on land in that
 *   region, for the question, the typed number and the card alike. Without a known region the rule's own limit counts.
 * 2026-12-27 UTC — New. A pesticide is not shown as ready to use before its checks are done.
 *
 * Checks for one rule, all from the rule's own row:
 *   threshold   the row says a threshold applies (etl_applicable) and the farmer's count is not known → held
 *               a pest rule that does not say whether a threshold applies (etl_applicable empty) is held the same way
 *   block rule  a block rule matched on the same turn → held
 * (The crop-age window of a product rule is checked earlier, in agents/layered-rule-evaluator.ts, on that rule's own day clock.)
 * Held = product, dose and every other chemical detail are left out; the farmer is told the threshold and asked to count.
 * Settings: system_config `spray_threshold_gate`; sentence: `spray_threshold_text_<lang>` ({threshold}).
 */
```
