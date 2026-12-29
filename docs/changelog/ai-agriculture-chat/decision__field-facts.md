# Archived comments - `supabase/functions/ai-agriculture-chat/decision/field-facts.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 1, above: `import { getConfigJson } from '../utils/db-ssot/system-config-cache.ts';`

```text
/**
 * CHANGE LOG (newest first)
 * 2026-12-29 UTC — waiting_period: days between spraying and harvest, from the verified rows of decision_rules.
 * 2026-12-28 UTC — New. Facts a farmer asks for that are already in the database: mandi price, weather forecast, varieties,
 * crop stage, harvest date, satellite view of the field. Each reader returns plain English lines made only of table
 * values, with their date and source, or [] when the table has nothing for this land. No advice and no rule is made here.
 *
 * Which question type shows which facts: system_config `question_fact_sources` {intent_code: [reader, ...]}.
 * Mandi commodity codes of a crop: system_config `market_commodity_codes` {crop_code: [code, ...]}.
 */
```
