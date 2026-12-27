# Audit report: KisanShakti Decision Brain

27 December 2026. Code: head `7c4ac59` of `living-farm-ui`. Live function: version 187, which is older than the head. No app code, database row or deployment was changed. No message was sent to the live chat.

Companion files: `PIPELINE_MAP.md` (paths, exits, coverage), `DATA_GAPS.md`, `TARGET_DESIGN.md`, `PLAN.md`.

## 1. Answer first

**The brain does not have one decision point. That is the main root cause.** More than forty places in the brain, and about ten more in `index.ts`, can write or change the reply. When a fact is missing, the code does not stop and say so. It falls to another path, which often answers with less evidence.

Three things follow:

1. A correct decision can be lost or changed later in the same message.
2. A fix on one path does not reach the others. This is why offline fixes did not hold in live chat.
3. More patches on this code will not make it reliable. One new path should replace it, step by step.

**The data is the second root cause.** 229 of 441 causes have only one stored sign. New code alone cannot fix that.

**How good is it today?**

| Measure | Result |
|---|---|
| Stored live questions judged correct | 11 of 104. Partly correct 25. Bad 68 |
| 22 to 27 December | 42 questions: 4 correct, 8 partly, 30 bad |
| After a card tap, 22 to 27 December | 2 of 18 replies usable |
| All 440 causes, offline, one true sign | Right cause's rule 248 (56%), honest "no advice" 109, no answer 66, another cause's rule 13, general text 4 |

Two limits. The 104 questions come from 2 accounts and look like test use, so they are not a farmer sample. And they were judged by one AI reviewer, not by an agronomist.

## 2. Critical bugs

Each was reproduced offline through the real `index.ts`, unless the row says otherwise. Then a fresh reviewer tried to disprove it. The wording below includes their corrections.

"Live" says whether a real stored reply or log shows it. **Most were not seen live yet.** They are proven in the code with real rules, and the live sample is small.

Short names: **O** = `agents/orchestrator.ts`, **I** = `index.ts`. "Offline case" is the id in `tests/edge/ai-agriculture-chat/harness/offline/cases-critical.json`.

### 2.1 List, most dangerous first

| Bug | What the farmer gets | Severity | Live? |
|---|---|---|---|
| **B11** | Tells us he swallowed pesticide. Gets field or schedule text, no first aid | High | Not seen |
| **B1** | Cause not clear, but gets a treatment. The "do not spray" card can still list a pesticide with dose | High | Partly: one card lost its "not confirmed" warning |
| **B2** | Types "upper leaves are **not** yellow". The brain stores "yellow" and gives a sulphur dose | High | Not seen |
| **B3** | Land with no running crop: every question crashes and gets a fixed text | High | **Yes, 10 replies** |
| **B4** | One sign is enough for a "confirmed" cause and a product | High | Not seen |
| **B5** | Right cause, but another cause's treatment | High | Not seen |
| **B15** | Reports a sign that speaks against the cause. The cause stays confirmed | High | **Yes, one unsafe reply** |
| **B8** | Waiting-period and dose protections do not protect. Translation can swap doses | High | Partly: one odd dose text on 10 December |
| **B12** | Gets a pesticide without being asked how many insects he sees. Safety rules that say "do not" cannot stop an answer | High | Not seen |
| **B9** | Says "don't know" or sends a photo. The next card tap crashes, the photo is ignored | High (dead end) | Not seen |
| **B6** | Text and card say different things | Medium | Yes, in version 177. That gate is since removed |
| **B7** | "I do not know the cause", although the cause was known | Medium | Not checked |
| **B10** | Asks why the crop is yellow. Gets crop name and day count | Medium | Not seen |
| **B14** | Is asked again for a sign he already gave | Medium | **Yes** (one-card question, version 187) |
| **B16** | Market, scheme, insurance and 12 crops' fertiliser questions end without an answer | Medium | Not seen |
| **B13** | Nothing yet. Wrong waiting periods are stored in the rules | Hidden risk | No |

### 2.2 Detail

**B11. Poisoning gets no first aid.**
- Where: the check runs only on the rule path (O about 11501 and 11914). When it does run, it returns the text under one name and I (about 4724 and 5552) reads another name, so the text is lost.
- Second fault: the word list matches parts of words. A normal question about fertiliser raised a poisoning alarm. **Repair both together**, or normal questions get poison text.
- Offline case: R12, R30 to R33. False alarm: R13.
- Not tested: the General tab.

**B1. An unclear cause becomes a treatment.**
- Where: O 3339-3348, on purpose since 26 December, so that the farmer is not left without an answer.
- Of 41 such cards, 26 kept their advice, 13 had the product held back, 2 said "do not". Fertiliser doses are not held back.
- In 8 of 21 held-back runs (6 causes) the notes still list a pesticide with dose, for example brinjal aphid. Two of the six are conditional ("only if 10 or more bugs"). Where: `advisor-card.ts` about 118-121.
- The words "not confirmed" can be lost when the AI rewords the card. This happened live on version 184.
- Offline case: R09, R41.

**B2. A typed "no" is stored as "yes".**
- Where: `clarification-generator.ts` 450. The reply counts as a card if it contains the card's words, or shares half of them. "Not" is not checked. No AI reads the message.
- Proven with natural Marathi and Hindi sentences. The three other denials tried, two of them English, were read normally.
- Offline case: R05.

**B3. Land with no running crop crashes.**
- Where: `canonical-context-contract.ts` 200-206 stops the turn, O 12214 and 14184-14190 answer with fixed text by keyword: neem, irrigation, fertiliser, or "send a photo".
- 26 of 26 such lands crashed offline. 26 of 35 lands have no active schedule today.
- Live: 10 replies from 27 November to 17 December. One was neem, one irrigation, two fertiliser, six "send a photo". The crash was not seen on version 187 itself.
- Offline case: R01, R02, R43, R44.

**B4. One sign confirms a cause.**
- Where: setting `allow_on_decisive_sign` in `system_config.decision_policy`, with the "decisive" mark on 543 of 764 sign rows (71%).
- 176 of 440 causes are confirmed from one sign, 103 with a product. 118 of the 176 have only one sign stored.
- The setting is deliberate, and for some signs it is right. In a sample of 30, the reviewer judged 16 signs decisive and 14 not. **An agronomist must confirm this.**

**B5. Another cause's treatment is served.**
- Where: O 3015-3017 and 3349-3371 load the rules of every cause still possible. If the right cause's own rules are blocked or out of time, another cause's rule wins and is still marked confirmed.
- Example: sugarcane termites get the white grub treatment. Sulphur shortage gets iron.
- For sulphur and magnesium the own rule exists, but `nutrition-conflict-arbitrator.ts` 297 removes it.
- When none of the cause's own rules is loaded, O 3362 keeps **all** rules of the crop. A sugarcane mite case then got imidacloprid meant for whitefly, marked confirmed.
- A rule can also match on one shared word, such as "leaf" (`bundled-rules/loader.ts` 938-983). This touched 16 of 523 answers, 2 of them for the wrong cause.
- 13 of 440 causes with one sign, 13 with all signs. Most are sugarcane. The links in the database are correct.

**B15. Evidence against a cause is not used.**
- Where: 396 rows in `hypothesis_contradictions`. Only the old path reads them (`causal-hypothesis-engine.ts` 234). The decision point does not.
- In 37 of 94 tests the cause stayed confirmed although the farmer also gave the stored counter-sign. Example: water test negative, still bacterial wilt.
- Some rows are weak, because two diseases can occur together. They should lower the score or ask, not always remove.
- Offline case: R40.

**B8. Dose and waiting-period protections.**
- Waiting period by crop age: never blocks, because callers do not pass the maturity day. A second check by harvest date only warns.
- Dose limit: compares millilitres of product with grams of active ingredient. 2 false blocks (imidacloprid) and 5 missed rules. 15 more blocks (chlorantraniliprole) follow a table value that disagrees with the label dose quoted in the rule. **Check the table.**
- When the limit does block, the dose still shows (see B6).
- Translation: a changed number is caught. Two swapped doses, or millilitre changed to litre, pass every check.

**B12. Three checks before a pesticide do not act.**
- **Pest count.** `etl-gate.ts` 104 and 156 look for action names that `rule-repository.ts` 55-62 has already changed, and no code passes a pest count. In 53 of 53 offline pest-product answers with a stored limit, the farmer was not asked for a count. In 41 the card shows the number, so he can check himself. In 12 he sees no number (8 synthetic, 4 neem). Example: the onion thrips rule gives fipronil and does not mention its limit of 30 thrips per plant.
- **Safety rules.** `layered-rule-evaluator.ts` 605 reads a field that no code fills. So 118 active safety rules with action "block" can match but never stop an answer. They cover waiting period, bees, rain and wind, and repeat sprays. How many answers they should have stopped is not verified.
- **Crop age.** The age window is checked only for rules of the confirmed cause (`layered-rule-evaluator.ts` 1714-1741). A rule of another cause skips it. None of 523 answers was outside its window at normal crop ages, and 7 of 548 when I varied the age. All 7 also belonged to another cause (B5).
- What still works: banned products are kept out when rules are loaded. Pest and disease rules of type "do not" do reach the farmer. The stage check works.

**B9. "Don't know" and photos hit a dead end.**
- Where: O 2494 and 4050-4090. A reply of up to 10 characters that matches no card gets reminder cards numbered 1 to 6. Tapping a sign card, or "none", crashes. The photo card opens the camera.
- A photo sent without words while cards are open gets the same reminder. Its result is loaded and ignored.
- Offline case: R08, R23. The photo result in this test was made by us, not by a real photo.

**B6. Text and card can disagree.**
- Where: I 2942-2990 builds the card from the first decision. It does not read the result of the later gates or the dose limit. The app shows the card.
- 33 offline turns were blocked by a gate and still showed a dose. In 26 turns the dose limit fired and the dose was shown.
- Most of those blocks look false, so no harmful dose is proven. But a true block would not protect the farmer.

**B7. A known cause is deleted because its rule is for another stage.**
- Where: `hypothesis-graph-evaluator.ts` 848-893.
- 1,071 of 3,681 cause and stage pairs (29%), 293 causes. In 59 one-sign runs the right cause was deleted, and all 59 ended with "no exact cause, I will not guess".
- The reply is honest and safe, but often wrong about what is known. In a sample of 40 pairs the reviewer judged 15 deletions wrong, 13 right and 12 unsure. **An agronomist must confirm this.**
- Related: `rule-repository.ts` 102-115 renames sugarcane stages in code. For ratoon cane at day 60 this changed the main advice for 4 of 55 causes. Grassy shoot and ratoon stunting wrongly got "no verified advice". No land has an active ratoon schedule in my data export, and removing the rename alone also gives one wrong answer (downy mildew).

**B10. A word pattern answers before the question is understood.**
- Where: `static-data-gate.ts`, called at O 2364.
- "In this field the crop is turning yellow", in Marathi or Hindi, gets crop name, stage and day.
- In stored texts the pattern caught 3 questions, all truly about stage. So it depends on the wording.
- Offline case: R03, R04.

**B14. Repeated questions.**
- One-card question: I 3157-3180 turns it into advice, so the farmer's answer finds no open question. Confirmed live.
- Sign reader: one AI model, 4 seconds, no second model. If it fails, the older path also drops the signs, because it writes codes in capitals (O 5688) and the database holds small letters. They are then asked again. It worked 9 of 9 times live. A sister call timed out 4 of 94 times.
- Offline case: R10 against R11.

**B16. Dead ends.**
- Schedule advice exists for 6 crops (273 rows). 12 crops have none, although brinjal, tomato, onion, maize and cotton hold 19 to 22 nutrition and irrigation rules that this path cannot use.
- Market, scheme, insurance and similar questions always get "give more details and I will give accurate advice" (O 5177-5190). That answer never comes.
- These gaps are not recorded anywhere for filling.
- Offline case: R16, R17, R19.

**B13. Contradicting waiting periods in the data.**
- 14 active safety rules hold a pasted text with 45 days for Fipronil and Chlorantraniliprole. Other rows say 270 and 208 days.
- The text appeared in 0 of 3,789 offline outputs and in no exported chat, because safety rules are recorded but not shown.
- **Correct the data before the safety rules are repaired (B12).** Otherwise that repair could bring this text to farmers.

## 3. Root causes and symptoms

| Root cause | Symptoms it creates |
|---|---|
| **R1. No single decision.** Many deciders, and later code can replace the decision | B1, B5, B6, B14 |
| **R2. Missing data falls through** instead of ending in an honest outcome | B3, B9, B16 |
| **R3. Words are matched before meaning is read** | B2, B10, B11, half of B9 |
| **R4. Gates exist but do not act.** They log, or their input is never filled | B8, B12, B15 |
| **R5. Knowledge is thin or contradicts itself** | B4, B7, B13, B16 |
| **R6. Tests did not run the real path.** Earlier tests started in the middle of the pipeline | Fixes that worked offline and failed live |

R6 is from the handover file and the order of the live versions. I did not test the older test files myself.

## 4. Real conversations, 22 to 27 December

30 of 42 replies were bad. One main cause each:

| Main cause | Bad replies | At the head |
|---|---|---|
| The typed sign was not kept as evidence | 11 | Reading works since version 183. The 4-second limit stays |
| Cards came from the question type's list, not from the farmer's sign | 9 | Fixed in code. Version 187 cards were narrower |
| The region check was missing on the card path (yellow rust, Maharashtra) | 3 | Fixed at the head, **not deployed** |
| The sign was accepted, but another path asked for it again | 2 | Looks fixed |
| A schedule rule was linked as if it were a cause | 2 | Link changed on 26 December |
| Counter-evidence was not used (unsafe yellow rust reply) | 1 | **Still there**, B15 |
| A rule fired, but the reply showed standard text | 1 | Not proven fixed |
| Knowledge gap: brinjal, plain yellowing | 1 | **Still there** |

The unsafe case: the farmer ticked stripes, foot rot and dark stem pustules. The reply was yellow rust with a fungicide dose. Dark stem pustules are stored as evidence against yellow rust. Extracts of ICAR wheat institute newsletters also place yellow rust in the north, and brown and black rust in central and south India. I read these as search extracts, not full papers.

The turn-by-turn list is in `PIPELINE_MAP.md` section 9.

## 5. Your earlier findings, checked

| Finding | Result |
|---|---|
| `_orchestrateImpl` is one method of 10,541 lines (1686 to 12226) | Confirmed |
| It has 44 exits, 17 of them questions | 17 roughly right. I find 41 typed returns. The rest are throws and helper returns, so 44 is not confirmed exactly |
| Lines 6036 to 12226 are an older pipeline, still live | Confirmed. All lines are now read. Two of its exits are dead |
| Fields kept between requests can leak one farmer into another | **Disproved.** A new object is made per request. Most uncleared fields are harmless |
| Three generations are live. `index.ts` changes the reply type in six places | Confirmed, and there are three more places |
| `index.ts` 3157-3180 loses a one-card question | Confirmed live in version 187. The card does appear, but its answer has no open question to join |
| 1,807 code lines with Marathi or Hindi | Confirmed (1,831 with a slightly different count) |
| 378 code lines with crop names | Undercount. I find 613 |
| 441 active causes | Confirmed |
| 361 without a treatment rule | Partly. 361 have no link **marked** treatment. 439 have some linked rule |
| 307 without a stage or age row | Confirmed. But their rules' stage removes them, see B7 |
| 221 confirmed by one sign | Undercount. The real engine confirms 305 at some stage |
| List of unused code | Spot-checked only. The seven "unused" files are still imported, so they are still loaded. The 525 declarations were not checked one by one |
| Rule choice and validation "work for wheat" | Not supported, see B5 and B12 |

## 6. Other findings that matter

- **Speed:** middle time 19.9 seconds, slowest tenth above 30.7 seconds. The stored `response_time_ms` is too low (12.4 seconds for the same turns).
- **Weather is not checked at the "weather safety" step.** A log from version 184 shows weather was loaded, and then this step skipped with "no weather data" (O 9322). This one was not given to a second reviewer.
- **Season is ignored.** 366 rules name a season and no code reads it.
- **Work already done is not read**, so a dose can be repeated.
- **A soil test that does not exist raises confidence**, because an empty value counts as a value.
- **Weather history:** the daily table holds data from sources you did not approve (1,213 Open-Meteo rows) and 990 rows with made-up minimum and maximum. One wheat frost check reads this table. Current weather and forecast do come from the two approved sources.
- **AI does arithmetic.** The wording prompt tells the AI to multiply the dose by the area. It also tells the AI "ICAR Validated" for every rule, although 1,143 of 2,278 rules are not marked expert-approved. None of those 1,143 is a product rule.
- **A request without login** can start a write that marks training data (`index.ts` 482). Found by reading only.
- **Proactive alert wording** failed 10 of 10 times in 14 days, because its model was retired.
- **Duplicate protection** covers 5 seconds, but a reply takes 7 to 33. A second tap can run the brain twice. Found by reading only.

## 7. What works

- Rules that lack approval or a verified waiting period are filtered in the database query.
- Crop, region and cultivation limits on rules hold when they are reached.
- No banned chemical was found as an active ingredient.
- The water check from the field's own data worked for all crops tested.
- Honest replies exist: "cause known, no approved advice" (109 of 440 causes).
- Reading signs with the AI worked in 9 of 9 live calls since 26 December.

## 8. Limits of this audit

- Offline runs use a scripted AI. They prove what the code does with a given understanding. They do not measure how often the AI understands.
- The 440-cause run used one wheat field with the crop changed, one stage per crop and Marathi. "Right rule" means linked in the database, not approved by an agronomist.
- Version 187's own source was not compared line by line with the head. "Same live" is a conclusion from the last commit, which touches only the card path.
- Very long code lines were cut in the readers' view.
- The official pesticide list (ppqs.gov.in) refused access (error 403). The 208 days for Chlorantraniliprole come from a TNAU copy.
- A newer commit (`b71390b3`, sowing layout) arrived at the end of the audit. It changes the schedule function and screens, not `ai-agriculture-chat`, so I did not repeat the audit on it.
- `graphify` is not installed here, so the project map was not used or updated.
- Function logs before 22 December do not exist. Causes before that date are not proven.
