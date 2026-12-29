# Archived comments - `supabase/functions/ai-agriculture-chat/decision/counter-evidence.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 1, above: `import { normalizeStageForDB } from '../utils/stage-normalizer.ts';`

```text
/**
 * CHANGE LOG (newest first)
 * 2026-12-28 UTC — New. The stored evidence AGAINST a cause is used at the one place where causes are scored.
 *
 * Rows come from hypothesis_contradictions:
 *   OBSERVATION  a sign the farmer gave speaks against the cause
 *   STAGE        the cause does not occur at the present crop stage
 * Two problems can occur together, so counter-evidence never deletes a cause. It lowers it by system_config
 * hypothesis_score_weights.counter_evidence and the cause cannot be CONFIRMED on this turn (decision/decision-policy.ts).
 * PATTERN and WEATHER rows have no common format and are not read here (listed in docs/decision-brain/audit-v2/DATA_GAPS.md).
 */
```
