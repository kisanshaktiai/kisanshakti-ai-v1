# Decision brain repair

28 December 2026. On the branch only. **No SQL was run and nothing was deployed.** Function: `supabase/functions/ai-agriculture-chat`.

## What was wrong and what is repaired

| Fault | Repair | Where |
|---|---|---|
| Stored evidence against a cause was never used (225 signs, 99 stages). A yellow rust reply with a dose went out although the farmer had ticked a sign against it | It lowers the cause and stops a confirmation. The brain asks instead | `decision/counter-evidence.ts`, graph evaluator, `decision-policy.ts` |
| A known cause was deleted when its rule was for another stage. The farmer read "no cause found" | It stays when nothing else explains the signs. It is named as likely, without a treatment | graph evaluator |
| The sowing method never reached the rule engine. Rules written for one method were dropped | Passed on every path | orchestrator |
| The engine chose a rule and a later line threw it away, because a counter counted only two kinds of rules | The chosen rule counts | orchestrator |
| 99 of 2,267 links said "this rule treats this cause". For the others the brain compared sign lists and often gave nothing | 602 links added or marked, from the rule texts (file 1) | `hypothesis_rule_mapping` |
| Pest products were held always, because the chat could not take a count | New question: "is this limit reached?" At or above the limit: product. Below: no spray. A typed number works too | `decision/threshold-question.ts` |
| 39 pest rules had no limit in their columns | Filled from the rule's own text or from `etl_standards` (file 2) | `decision_rules` |
| Price, weather, variety, spray time and other questions ended in one stored sentence | **Question lane.** The AI reads the question and picks from the approved rules of the crop. Code checks stage, age, region and method. Prices, forecast, varieties, stage, harvest date and field greenness come from your tables | `decision/question-lane.ts`, `decision/field-facts.ts` |
| A word pattern answered before the AI had read the question ("this field turns yellow" got the crop name) | The AI reads first | orchestrator |
| One 4-second try to read the farmer's signs. A timeout lost them | 5 s, then a second model (file 4) | `stated-sign-grounder.ts`, `nlu-agent.ts` |
| A translation could add a number. A correct dose x area was refused | Added numbers are refused. Dose x area is allowed | `index.ts`, `llm-response-formatter.ts` |
| A one-card question lost the farmer's answer | Its state is saved | `index.ts` |

The AI never chooses a dose, product or cause. It reads the farmer, picks from a list, and words the text.

## Test results

All tests ran offline through the real `index.ts` on a copy of your tables. No message went to the live chat.

**1. Every cause, at a crop age where one of its approved rules can apply** (362 of 440 causes; the first message holds one true sign, then cards and the count question are answered truthfully)

| Result | Before (27 Dec code and data) | Now |
|---|---|---|
| Right cause and its approved rule | 287 (79%) | 340 (94%) |
| Right cause named, no advice | 56 | 9 |
| Likely cause named, no advice | not possible | 4 |
| Asks again, or no cause | 7 | 6 |
| Card built on another cause's rule | 10 | 2 (marked "not confirmed", no advice) |
| Other | 2 | 1 |

Many of the 287 also showed a pesticide without asking for the count. Now none does. Several of the 6 are correct: yellow rust, Karnal bunt, hill bunt and frost are ruled out for this Maharashtra field by region or weather.

**2. The other 78 causes** have no approved rule that treats a standing crop. The right cause ranks first in 77. The farmer reads the cause and an honest "no approved advice", or an older linked rule (17).

**3. One true sign plus one wrong sign** (362 cases): advice for the true cause 168, for a cause of the second sign 12, held or honest 179, asks 3. Advice that fits neither sign: **0**.

**4. Other questions** (24 kinds x 7 crops = 168): real answer 126, honest "I have no checked information" 42, stored filler 0, errors 0. A small AI model that had not seen the code picked the rules from the real prompts. Before, about 18 of 24 kinds ended in the same stored sentence for wheat.

**5. Reading farmers' sentences** (144 messages, Marathi and Hindi, 6 crops, written by one AI model and read by another with the chat's real instructions): of 144 signs, 136 accepted, 8 sent to "please confirm", 0 missed, 1 wrong extra sign. 23 of 23 "it is not there" statements understood.

**6. Unit tests:** 155 pass. 28 older tests fail, the same 28 as before this work. The SQL files ran twice on a throwaway database and the second run changed nothing.

## What these tests do not prove

- The live AI models (`gpt-5.6-luna`, `gemini-3.5-flash-lite`) could not be called from here. Tests 4 and 5 used other AI models. Live results can be lower.
- "Right rule" means that the database links the rule to the cause. No agronomist has checked these answers. The new treatment links were judged by AI review.
- The AI's final wording and translation were not tested. Offline replies show the raw rule text.
- Languages other than Marathi and Hindi were not tested.

100% cannot be promised. A wrong or missing rule in the tables gives a wrong or missing answer.

## Your steps, in this order

All files are in `supabase/migrations/`. Each ends with a check. Each can be run twice.

1. `20261228110000_step0_1_waiting_period_text.sql`
2. `20261228110500_step0_2_reply_texts.sql`
3. `20261229100000_brain_1_treatment_links.sql`: `treatment_links` must be 701 or more
4. `20261229101000_brain_2_pest_limits.sql`: `rules_with_limit` must be 39
5. `20261229102000_brain_3_count_question_texts.sql`
6. `20261229103000_brain_4_question_lane.sql`
7. Deploy `ai-agriculture-chat` from the branch.

Without files 5 and 6 the count question and the honest reply do not appear. Pest products then stay held.

## Gaps that only data can close

| Gap | Size |
|---|---|
| Causes without an approved rule for a standing crop | 78: onion 11, cotton 10, potato 10, groundnut 10, soybean 9, rice 7, brinjal 6, maize 5, others 10 |
| Jowar has almost no fertiliser, seed or general rules. Kidney bean has no causes | as before |
| Brinjal and soybean have no ordinary "fertiliser now" rule at flowering, only shortage cures | |
| Rice stem borer limit | decided by the owner on 28 December: 10% dead hearts in the three all-India rules (file 2). Punjab, Assam and Jammu and Kashmir rules keep the 5% of their own university |
| Pest rules still without a limit, so the product stays held | 10, for example rats, maize pink borer, chilli murda |
| Prices are from MSAMB, so Maharashtra only. No sugarcane price | |
| Schemes: only crop insurance (PMFBY) is stored, for some crops | |
| 72 weather and pattern rows of `hypothesis_contradictions` have no common format | not used |

## Second round, 28 December: the app answers itself

The owner found that replies ended in "ask your agriculture officer". That was a design fault. A farmer who opens the app must get his answer in the app.

- **New last step:** `decision/expert-answer.ts`. It runs only where no approved rule fits: a question without a rule, a cause without a treatment, a likely cause, signs without a cause, and a pest that is not counted yet.
- **What it uses:** the biology of the cause (`hypothesis_master`), the stage notes (`crop_stage_knowledge`), the document library, and the AI's own farming knowledge where these are silent.
- **What code removes from it, sentence by sentence:** doses, pesticide names and advice, waiting periods, numbers that are not in the sources, other causes, "ask an officer", and "I cannot".
- **All reply texts and 13 rule texts** that sent the farmer away are changed (file 5, `20261229104000_brain_5_app_answers_itself.sql`, after file 4 and before the deploy).
- **Pest count:** after "not counted yet" the two answer cards stay open. The farmer can come back with a tap or a number.
- **Kept on purpose:** medical help for poisoning, the soil laboratory address, CCI and Cotton Mission service points, reporting a zero-tolerance cane disease.

| Test (offline) | Before | Now |
|---|---|---|
| 168 other questions: real answer | 126 | 168 (89 from rules and live tables, 79 with the expert answer) |
| 38 crop problems without a ready treatment: practical steps given | not available | 38 |
| Replies in these 206 that send the farmer away | about 70 (counted from the old reply texts, not a separate run) | 0 (one approved rule gives the soil laboratory address) |
| Right cause and its rule (362 causes) | 340 | 340 |

The answers in this test were written by a small AI model from the chat's real instructions, not by the live models. The agronomy in them was not checked by an agronomist.

**Rule to confirm:** about a third of the sentences came from the AI's general knowledge and have no published source. The earlier rule asked for an Indian source for every fact. To go back to it, set `allow_general_knowledge` to `false` in the `system_config` row `expert_answer`.

**Gaps:** the library holds documents only for soybean, rice, sugarcane and some oilseeds. Its keyword search function `rag_search_bm25` is not in the live database, so only the meaning search runs. The stage notes are still marked "pending agronomist review". Unit tests over the whole folder: 176 pass, and the same 31 fail with and without this change.
