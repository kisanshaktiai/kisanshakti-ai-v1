# Archived comments - `supabase/functions/ai-agriculture-chat/decision/expert-answer.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 1, above: `import { callAITask } from '../../_shared/aiConfig.ts';`

```text
/**
 * CHANGE LOG (newest first)
 * 2026-12-29 UTC — THE AI PICKS, IT DOES NOT WRITE. The stored sources are split into numbered facts. The AI returns numbers only and
 * code shows the stored fact itself, so the AI cannot add or change a fact. Text written by the AI is allowed only for the question
 * types in `ai_text_intents`, only when no stored fact answers, under stricter checks and with its own label. Never for a crop problem.
 * 2026-12-28 UTC — New. The app itself answers the farmer; no reply sends him to an officer or a centre. This is the last step
 * of the brain, used only where no approved rule fits (a question without a rule, a cause without a treatment, signs without a
 * cause, a pest product that waits).
 *
 *   1 facts    the biology of the cause (hypothesis_master), the stage notes of the crop (crop_stage_knowledge, only rows with a
 *              source) and the document library (ragRetrieval)
 *   2 checks   a stored fact with a dose, a pesticide, a treatment limit or a waiting period is taken out: those come from rules only
 *   3 AI       names the numbers of the facts that answer the farmer. Unknown numbers are ignored
 *   4 answer   the facts as they are stored
 *
 * It decides nothing: it never names a cause and never releases a product.
 * Settings: system_config `expert_answer`; label of AI text: `ai_general_note_<lang>`.
 * The text is English; index.ts puts it into the farmer's language (metadata.text_blocks) with its number check.
 */
```
