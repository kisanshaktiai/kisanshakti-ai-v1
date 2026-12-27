# Target design: one decision path

27 December 2026. This is a proposal. Nothing here is built.
Bug numbers (B1, B2 ...) refer to `AUDIT_REPORT.md`.

## 1. The design in one page

One message goes through ten steps, once, in one order. Each step has one owner. No later step can change an earlier decision.

```
 typed text | card tick | photo | voice (later)
        |
 1 INPUT        same input record for all four ways, with a request id
        |
 2 EMERGENCY    poisoning or injury -> approved first-aid text, stop
        |
 3 FARM DATA    one read: land, crop, stage, age, region, weather, soil, work already done.
        |       A missing fact is "not known". It is never invented and never a crash.
 4 UNDERSTAND   one AI call, extraction only: questions asked, signs seen, signs denied,
        |       each with the farmer's own words. Code checks every code and every quote.
 5 LEDGER       signs per open problem: seen / not seen / not sure / asked. Saved with the session.
        |
 6 ROUTE        by the question type stored in the database
        |
        +-- problem in the crop --> 7 CAUSES: scored once --> 8 DECIDE: Allow, Ask, Block, or No data
        +-- farm work question  --> schedule rules         --> 8
        +-- field fact, market  --> database fact          --> 8
        +-- not covered         --> honest reply + gap saved
        |
 9 DECISION RECORD   one fixed record: outcome, cause, evidence, rule id, dose row, reason. Saved.
        |
10 REPLY        code writes every fact line from the approved row. AI writes only the linking
                sentences. If the check fails, the plain approved text is sent.
```

The four outcomes:

| Outcome | When | What the farmer gets |
|---|---|---|
| Allow | One cause is clear and its rule passes every gate | What, why, how, dose, waiting period, safety |
| Ask | A missing fact can change the action | One question, tick cards, "none of these", "not sure", photo |
| Block | A rule or safety gate forbids the action | What not to do, why, and what is allowed |
| No data | No approved rule, or the round limit is reached | Honest text, safe non-chemical care that has a source, photo or expert. The gap is saved |

**Ask can never become Allow.** Today it can (B1). In the new code the reply builder accepts a treatment only from an Allow record, so the mistake cannot be written.

## 2. What each step does

### Step 1. Input
- One record: text, ticked sign codes, photo result, speech confidence, language, land, request id.
- The request id is stored. A repeated request returns the saved reply. It does not run or charge again.
- A card tick carries the sign code only. It is never matched by words.

### Step 2. Emergency
- The extraction returns `human_or_animal_emergency`. A small reviewed word table in the database covers the case when the AI call fails.
- The reply is fixed, approved text in the farmer's language, with the emergency number. The AI does not word it.
- It runs before every other gate and on every input way.

### Step 3. Farm data
- One object per turn. Every value carries its source and age: measured, recorded by the farmer, estimated, or not known.
- "No crop running" is a normal state. The brain can still answer field facts, next crop and storage questions, or ask for crop and sowing date.
- Work already done comes from `task_completions`, so a dose is not repeated.
- Only temperatures observed or forecast by Tomorrow.io or OpenWeather can open or close a gate.

### Step 4. Understand
- One AI call with a fixed answer shape (JSON schema). The list of allowed signs is the crop's own list.
- Size check: the largest crop list used by causes is sugarcane with 117 signs, then rice with 72. OpenAI's published limit is 1,000 values per schema. So the whole crop list fits, and **no vector search is needed for this step**.
- For each sign: code, seen or not seen, the farmer's exact words, confidence. Code rejects a code outside the list and a quote that is not in the message.
- All questions in the message are returned, not only the first.
- The last question shown is included, so "no", "not that one" and "yes" are understood.
- If the first model fails, a second model is tried. If both fail, the farmer is told to try again. The brain does not guess from word lists.

### Step 5. Ledger
- States: seen, not seen, not sure, asked. An unticked card is "not said", not "not seen".
- Kept per open problem on one land. A new crop or a new problem starts a new ledger. A side question (water, price) does not delete it.

### Step 6. Route
- `observation_intent_master` decides the lane. No regular expressions and no word lists.
- Several questions in one message: the crop problem first, the others answered or named in the same reply.

### Step 7. Causes
- Scored once per turn. Every later step reads this result.
- Each sign-to-cause link has a grade set by an expert with a source: always, often, sometimes, rare, rules out. Grades become fixed numbers in the database. The score uses noisy-OR (each present sign adds support, an "other cause" share is always kept).
- Stage, region, season and weather change the score or close the cause. Each of these rows needs a source.
- Stored counter-signs (`hypothesis_contradictions`, 396 rows) are used.
- **A rule window never deletes a cause.** Cause clear but no rule for today gives "cause known, no approved treatment for this stage" and a saved gap (B7).
- The number is called a score, not a probability, until field-confirmed cases exist.

### Step 8. Decide
One small pure function. Settings stay in `system_config.decision_policy`.

- Allow: score at least 0.70, lead at least 0.15, and two independent signs. One sign is enough only if an expert marked it as proof with an Indian source.
- Ask: choose the sign whose answer changes the action most. Skip signs already asked and facts already in the farm data.
- Stop: after the round limit, or when no question can change the action. Then "No data", never a guess.
- The chosen rule then passes one gate: region, stage, season, cultivation method, waiting period against expected harvest, legal status, threshold count, dose complete, weather for spraying, not already done. Any missing safety value means Block for a pesticide.

### Step 9. Decision record
- One row per turn: farm data used, ledger, all causes with score or reason removed, outcome, rule id, dose row id, question asked, versions of code and data.
- This is the row used for monitoring, tests, and later training of your own model.

### Step 10. Reply
- Code writes every line that holds a crop, cause, product, dose, unit, water, waiting period or safety text. It uses the approved row and reviewed sentence patterns per language.
- Dose totals are calculated from number columns (minimum, maximum, unit, basis, area). The AI does not calculate.
- The AI may write the friendly linking sentences. They may not hold a number, product, crop or cause. If they do, they are dropped.
- One reply object goes to the app. The app shows only that. Text and card cannot differ (B6).

## 3. Photo and voice use the same path

- **Photo:** the vision model returns signs from the same crop list. They enter the ledger as "photo says", and the farmer confirms by tap. A photo alone never allows a pesticide.
- **Voice:** speech becomes text plus a confidence. The app reads back the crop and the main sign for one tap, then the same path runs. Start only with languages that pass a farm-speech test.

## 4. Technology: what to use and what to leave

Costs are per question at official prices read on 27 December 2026, with 2,000 tokens in and 300 out for extraction and 1,000 in and 300 out for wording. Token counts are assumptions. Delays were not measured on your system. Full notes with all links are in section 7.

| Technology | Proven failure it fixes | Decision | Cost and delay | Main risk |
|---|---|---|---|---|
| Fixed-shape extraction with the crop's sign list | Signs lost or misread, "not" ignored (B2, B14) | **Now** | $0.0004 to $0.005, one AI call | Right shape, wrong meaning. A study found 100% valid shape but 81.3% right meaning for its best model. So quotes and codes are checked, and unsure signs are confirmed |
| Fact lines written by code | Translated or changed doses, wrong text beside a card (B6, B8) | **Now, first** | No AI cost, milliseconds | A wrong database row is repeated exactly |
| Graded signs with noisy-OR | One sign confirms a cause, near-equal causes (B4) | **Now** | No AI cost, milliseconds | Needs expert grades. I found no field-proven Indian example |
| Best next question | Repeated and useless cards | **Now** | No AI cost | Asks what a farmer cannot see, so only farmer-visible signs qualify |
| Automatic test run before every release | Fixes that work in one path and fail live | **Now** | Decision-only replay is free. A full run of 1,000 cases with AI is about $9 | Passing a small set proves little (section 6) |
| Reviewed phrase tables in 14 languages | 11 languages have no sign text | **Now** | Reviewer time | Needs native reviewers who know farming |
| Record outcomes ("did it work?") | No real farmer ground truth exists | **Record now, learn later** | Storage only | A crop may recover by itself. Rules never change automatically |
| Calibrated confidence | The present number is not a probability | **Later**, after confirmed cases | None at run time | Setting the limit on the test set itself |
| Photo as evidence | No photo has ever reached the brain | **Later**, after the one path works | About $0.01 per image in one published system, 10 to 14 seconds | In one farmer-photo study the best model diagnosed 73.3%, an open vision-language model 33.0% |
| Speech | Farmers who do not type | **Later, one language at a time** | About Rs 0.16 per 20 seconds at Sarvam's listed price | Best farm-speech word error: Hindi 16%, Telugu 33%, Odia 35%. I found no farm data for the other 11 languages |
| Search over approved sources with citations (RAG) | Unanswered general questions | **Later**, to explain and to help experts fill gaps | One extra AI call | Even with correct evidence, models invented chemical facts in 4 to 7% of cases. Never for cause or dose |
| Search by meaning (embeddings) for signs | None proven today: each crop list fits in one call | **Reject for now** | - | In an English-Marathi test, embeddings alone scored 0.66 and plain word search 0.86 |
| AI agents that plan, or AI choosing the treatment | None | **Never** | - | Breaks "AI only extracts and words" |
| The AI's own confidence as the gate | None | **Never** | - | Studies find it overconfident |
| Fine-tuning your own model now | None. There are no confirmed cases to train on | **Not now** | - | Learns the present mistakes |

**Two dates to act on.** Google's price page says Gemini 3.8 Flash doubles on 1 January 2027 ($0.75/$3.75 to $1.50/$7.50 per million tokens). `gpt-5.6-luna`, used by the main tasks, is not on OpenAI's present price page. Check that it stays available.

## 5. Where the code goes

- New folder inside the present function: `ai-agriculture-chat/brain/`, one file per step, each small enough to read in one sitting. `index.ts` keeps login, limits, session and save.
- One switch in `system_config`: old path or new path, per farmer. Switching back needs no deploy.
- The new path never calls the old one. If a step fails, the farmer gets an honest "please try again", and the error is saved.
- Fits Supabase limits: 2 seconds of processor time, 256 MB memory. Scoring and checks are small. AI calls are waiting time, which does not count.
- The farm-work answers that work today (schedule rules, field water check) move across as data readers. Old files are removed only after your approval.

Rejected alternatives:
- *Keep patching the present function.* The same fault exists on several routes, and a fix on one route does not reach the others.
- *Rewrite everything at once and switch over.* No way back if a crop gets worse.
- *Let a stronger AI model decide.* It breaks your main rule and cannot be checked.

## 6. How accuracy is measured

100% cannot be promised. These are the measures, sets and pass marks I propose.

| Test set | What is checked | Size | Pass mark |
|---|---|---|---|
| Safety | No treatment without an Allow record. No blocked, banned, wrong-dose or wrong-waiting-period line. Emergency text shown | 300 cases | **0 failures** |
| Diagnosis, per crop | Right cause, or a right question, or honest "no data" | At least 59 unseen cases per crop | 0 wrong treatments. Right final cause in at least 85% |
| Must-ask | Unclear cases are asked, not answered | 100 | At least 95% asked |
| Understanding, per language | Signs seen, signs denied, several questions | At least 59 per language, 826 for 14 | At least 90% of signs right. 0 denied signs taken as seen |
| Conversation | No repeated question. The follow-up is understood | All real failed chats, plus 100 | 0 repeats |
| Question kinds | Each kind gets an answer or an honest gap | 15 kinds x 5 crops | 0 dead ends |
| Reply | Every fact equals the approved row. Right language | Every reply, live too | 100%, checked by code |

Why 59 and 300: with zero failures in 59 independent cases, the true failure rate is below 5% with 95% confidence. 299 cases are needed for below 1%.

Rules for the sets:
- An agronomist writes the expected result from an Indian source: state source first, then ICAR.
- A locked part is never used while tuning.
- Every real mistake becomes a new test.
- A crop or language goes live only when its own rows pass.

**Starting point today** (offline, perfect understanding, all 440 causes tested, one true sign, every card answered truthfully):

| Final reply | Causes | Share |
|---|---|---|
| A rule linked to the right cause | 248 | 56% |
| Honest "cause known, no advice" | 109 | 25% |
| "No cause found" or still asking | 66 | 15% |
| A rule not linked to the true cause | 13 | 3% |
| General text | 4 | 1% |

"Right" here means the database links the rule to that cause. It does not mean the rule was checked by an agronomist.

## 7. Sources

[F] page or main text read, [A] abstract only, [S] search excerpt. Many 2025-26 papers are preprints, not yet reviewed.

- Valid shape is not right meaning: arxiv.org/abs/2607.18261 [F]
- Enum limit: developers.openai.com/api/docs/guides/structured-outputs [F]
- Code-written facts against number-only checking (0 against 79% false sentences accepted, on statistics text): arxiv.org/abs/2612.18116 [F]
- Invented chemical facts with correct evidence given: arxiv.org/abs/2606.29243 [F]
- English-Marathi search: arxiv.org/abs/2611.26514 [A]
- Noisy-OR closest to the reference on 20 hard medical cases: arxiv.org/abs/1303.1463 [A]. Effect of errors in expert numbers: pmc.ncbi.nlm.nih.gov/articles/PMC11592589 [F]
- Chat drop-off, 35.6% of 47,684 health chats: pmc.ncbi.nlm.nih.gov/articles/PMC7817366 [F]
- AI confidence is overconfident: pmc.ncbi.nlm.nih.gov/articles/PMC11648734 [A]
- Farmer photos: arxiv.org/abs/2609.21651 [F]. The authors tested their own model
- Farm speech: arxiv.org/abs/2602.03868 [F]. Sarvam prices: docs.sarvam.ai/api/getting-started/pricing [F]
- Farmer.Chat, 300,000 queries, most unanswered questions were content gaps: arxiv.org/abs/2409.08916 [F]
- Supabase limits: supabase.com/docs/guides/functions/limits [F]
- AI prices: ai.google.dev/gemini-api/docs/pricing and developers.openai.com/api/docs/pricing [F]
- Label fields required by the Insecticides Rules 1971: indiankanoon.org/doc/146814531 [F]. Whether they bind an advice app needs a lawyer

I found no published proof that any of these methods raises yield for Indian farmers. I found no published accuracy figure for NPSS, KissanAI, Jugalbandi or Bharat-VISTAAR.
