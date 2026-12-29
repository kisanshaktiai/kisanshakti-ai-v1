# Archived comments - `supabase/functions/ai-agriculture-chat/decision/question-lane.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 217, above: `export async function scheduleRuleDueNow(q: QuestionInput): Promise<'due' | 'open' | null> {`

```text
/** 'due' = a schedule rule of this question type with a short day window is due today, and the schedule lane answers with its card.
 *  'open' = only rules without days or with a long window are open; the schedule lane answers only when the AI could not read the list. */
```

### Line 1, above: `import { callAITask } from '../../_shared/aiConfig.ts';`

```text
/**
 * CHANGE LOG (newest first)
 * 2026-12-29 UTC (2) — scheduleRuleDueNow: "due today" needs a short day window (setting question_due_window_days). Rules without
 *   days, or open for many weeks, answered "which fertiliser, how much" with a micronutrient mix in place of the crop's dose.
 *   A dose that stands only in the dose column is shown under the rule's text.
 * 2026-12-29 UTC — For question types in `question_any_time_types` (insurance, schemes, price, next crop) the crop's age does not matter.
 *   The fit scale is explained to the AI, and its limit is a setting of its own (question_pick_min_fit).
 *   A state rule that names a national rule in `supersedes_rule_id` replaces it in that state.
 * 2026-12-28 UTC (2) — factsAreEnough: for which question types a live fact is the whole answer (question_facts_enough).
 * 2026-12-28 UTC — New. Answers a question that reports no problem on the crop ("which variety", "when to spray", "what is
 * the price", "how do I treat the seed"). Before, most of these ended in one fixed sentence.
 *
 *   1 facts   the tables set up for the question type (decision/field-facts.ts)
 *   2 rules   approved rules of this crop that fit the land's region and sowing method, each marked now / later / earlier
 *             from its own stage and age window
 *   3 AI      reads the farmer's question and names the rules on that list that answer it. It can only pick from the list.
 *   4 answer  the picked rules' own texts with their timing, and the facts. Nothing else.
 *
 * Not offered here: diagnosis and gate rules, block rules, and pesticides (they need a confirmed cause, see spray-gate.ts).
 * A weedicide is offered only inside its own window.
 */
```
