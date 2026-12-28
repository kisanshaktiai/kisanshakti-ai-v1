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

## Second round: the app answers itself, and the AI has strict limits

**First fault (owner, 28 December):** replies ended in "ask your agriculture officer". All of these reply texts and 13 rule texts are changed (file 5, `20261229104000_brain_5_app_answers_itself.sql`, after file 4 and before the deploy). Kept on purpose: medical help for poisoning, the soil laboratory address, CCI and Cotton Mission service points, reporting a zero-tolerance cane disease.

**Second fault (owner, 29 December):** the first repair let the AI write the missing facts. That goes around the brain. It was replaced before it was ever deployed.

| Step | Who decides | What the AI may do |
|---|---|---|
| 1 Cause | the graph | read the farmer's signs from the stored list |
| 2 Product, dose, waiting period, limit | approved rules only | nothing |
| 3 Price, weather, variety, stage | live tables | nothing |
| 4 No rule fits: stored facts (`decision/expert-answer.ts`) | the database holds the fact, code shows it | name the numbers of the facts that fit; it cannot write or change one |
| 5 No stored fact fits | code | write a short general note, only for the question types in `expert_answer.ai_text_intents` (soil testing, cost, yield, storage), always under a label, never for a crop problem. Refused: every number, product, fertiliser, nutrient, pest, disease, scheme |
| 6 Nothing fits | code | nothing. An honest reply that asks for more detail. The gap is recorded |

In steps 1 to 4 the AI also words and translates the text. A translation that changes or adds a number is refused.

| Test (offline, picks by a small AI model) | Result |
|---|---|
| 168 other questions | 89 rules or live data, 18 field data only, 13 stored facts, 22 labelled AI text, 26 honest "no exact answer" |
| 38 crop problems without a ready treatment | 33 with stored facts, 5 ask for a photo or give the known facts of the card only |
| Critical conversations (63 turns) | same as before |
| Unit tests of the folder | 178 pass, the same 31 older tests fail |

The 26 without an answer are the data to add next: waiting period (all 7 crops), intercropping, next crop, schemes, insurance, organic pest control, and several jowar questions.

**Data faults seen:** 50 rice stage notes are stored as codes (`apply_carbendazim_2g_per_kg_seed_treatment`) and need real sentences. Some cause texts are short scientific notes ("RH>80%, 20-30°C") and need farmer words. Stage notes of 13 crops (and one rice stage) are not yet reviewed by an agronomist. The library covers only soybean, rice, sugarcane and some oilseeds, and its keyword search function `rag_search_bm25` is not in the live database.

## Third round, 29 December: the 26 questions without an answer

Most of the data was already there. The chat could not reach it.

| Cause | Questions | Repair |
|---|---|---|
| Verified waiting days exist in the approved rules, but nothing read them | waiting period, 7 crops | new reader `waiting_period` in `decision/field-facts.ts`. Rows that name several products are left out |
| The answer existed, but was marked "time has passed" for the crop's age | insurance, schemes, price, next crop | setting `question_any_time_types` |
| `INTERCROPPING_QUERY` was allowed only for sett-planted cane | intercropping, every other crop | one value in `observation_intent_master` |
| The AI's fit score had no fixed meaning, so the result changed from run to run | organic control, next crop | the scale is explained in the prompt, with its own limit `question_pick_min_fit` (0.6) |
| Data really missing | jowar, rice intercrop, insurance and schemes | 21 rules with 33 source links (file 6, `20261229105000_brain_6_missing_answers.sql`) |

| 168 questions (offline, picks by a small AI model) | Round 2 | Now |
|---|---|---|
| Approved rules or live tables | 89 | 131 |
| Live field data only | 18 | 15 |
| Stored facts | 13 | 4 |
| AI text with label | 22 | 17 |
| No exact answer | 26 | 1 (wheat intercrop: Krishi Darshani 2026 prints none and no official recommendation was found) |

"Answered" is not the same as "fully answered": 38 of the picks answer only a part. Two of them miss the question (cost of tomato, cost of brinjal). Disease and pest results did not change (340 of 362). The 63 critical turns did not change. Unit tests: 181 pass, the same 31 older tests fail.

**State first:** in Maharashtra the jowar doses come from MPKV Rahuri, Krishi Darshani 2026 (printed pages 36 and 40 to 43, read from the page images). Kharif jowar gets 40 kg nitrogen per hectare there, ICAR prints 80. ICAR figures stay for other states. A state rule replaces the national one through `supersedes_rule_id`.

**Old facts corrected from PIB releases:** support prices of paddy, soybean, maize, cotton and wheat, sugarcane FRP (Rs 340 to Rs 365), tomato insurance share. These prices change every year and must be renewed.

**Not checked by an agronomist.** All 21 new rules have `expert_approved = false`. Six carry fertiliser doses.

**Rice stem borer limit (owner, 29 December):** 5% dead hearts or one egg mass per square metre in Maharashtra (Krishi Darshani 2026, page 36), 10% in all other states. The setting `pest_limit_by_region` holds a state's own limit (file 7, `20261229106000_brain_7_rice_borer_limit_maharashtra.sql`). The question, a typed number and the card use the same limit. When the region of a land is not known, the 10% limit counts. Tested on one rice field as Maharashtra and as another state: every question showed 5 and 10.
