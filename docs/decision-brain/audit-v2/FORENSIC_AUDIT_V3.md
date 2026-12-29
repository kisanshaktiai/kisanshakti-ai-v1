# Forensic audit 3: the live brain against the owner's ten steps

29 December 2026. Live function version 193: its 215 files are identical to this branch. Database read live (read only). Offline tests ran the same code on a copy of today's rules, causes and stages. No message was sent to the live chat, and no farmer has written since version 193 went live, so there is no live answer to judge yet.

## 1. Result in one view

| Step of the design | State | Main fact |
|---|---|---|
| 1 Question | Works | typed, card and photo enter the same function. Voice uses the phone's speech engine |
| 2 Understand | Works, limited | the AI only picks signs from the stored list. The list itself is weak (finding 3) |
| 3 Farm data | **Blocked** | 26 of 35 fields have no crop stage, so every question there stops (finding 1). Stage is a calendar guess on the other 9 (finding 2) |
| 4 Confidence | **Partly wrong** | one sign is enough for 220 causes (finding 4) |
| 5 Ask and connect | Works in code | one decision point (`decideOutcome`) was used in 878 of 880 test chats |
| 6 Validate | **Data missing** | 307 of 441 causes have no stage or age condition, 384 no weather, 418 no soil (finding 5) |
| 7 Allow, Ask, Block | Works | 1 to 2 of 440 answers came from another cause's rule. Pest limit asked before a pesticide |
| 8 Wording | Works | AI words and translates, a changed number is refused. Not tested live on this version |
| 9 to 10 Monitoring | **Not reaching the farmer** | 4,582 alerts, 0 pushed, 9 acted on (finding 7) |

## 2. Findings, most important first

### Finding 1. 26 of 35 fields can get no answer at all
`resolve_crop_phenology_for_land` returns a stage for 9 fields. The chat stops at `orchestrator.ts` (`hasCropAndStage`) with "no running crop is recorded", before the question is read. 33 fields have a crop name, 9 have an open crop season. The date and crop typed in the chat are not saved: the text tells the farmer to fill the land form. Questions that need no running crop (which variety, when to sow, seed treatment, price, next crop) stop too, so the time before sowing is not served.

### Finding 2. The crop stage can be wrong, and nothing checks it against the crop's age
- One live sugarcane field: sown 10 July 2026, day 172, stage "establishment". The stage table gives that stage for day 0 to 44. Cause: the stage was written at 01:30 on 29 December from a bud-chip schedule that is now cancelled. A new sett-planted schedule is active, but the first stage row is kept (`initialize_crop_cycle_stage` answers "already anchored").
- Test on that field's data, 55 sugarcane causes: right stage 36 right answers, wrong stage 20. The rest became questions.
- All 9 stages have confidence 0.50, source "calendar".
- Two stage calendars exist. `crop_stage_regional_window` holds the MPKV calendar for adsali, pre-seasonal and suru cane. Only the schedule function reads it. The chat uses the general calendar, which starts harvest at day 300. MPKV prints 16 to 18 months for adsali.
- `stage_evidence_policy` has no row, so photos cannot confirm a stage.

### Finding 3. Many stored signs are the name of the disease, not what the farmer sees
For 157 of 441 causes every sign contains the name of the cause. Examples: chilli 29 of 30, soybean 25 of 31, maize 20 of 29, rice 23 of 58. "Fusarium wilt" has one sign: "Fusarium wilt (Fusarium oxysporum)". The Hindi card says "chilli bacterial wilt". So the farmer is asked to make the diagnosis, and the brain repeats it. For insects that can be seen this is acceptable, for diseases and shortages it is not. The count is by text match and includes some visible pests; an agronomist must confirm the list. Wheat (0 of 29) and sugarcane (1 of 55) are clean.

### Finding 4. One symptom confirms a cause
229 causes have one sign. 220 of them have that sign marked `is_discriminator`, and `decision_policy.allow_on_decisive_sign` is true. In the test 174 of 362 causes that fit the stage were confirmed with one sign. This is against step 5 of the design.

### Finding 5. Field conditions hardly take part in the diagnosis
| Condition on a cause | Causes without it (of 441) |
|---|---|
| stage or age | 307 |
| weather | 384 |
| soil | 418 |

Only 7 causes carry a reviewer's name. 53 crops with a stage calendar have no cause at all, among them kidney bean, okra and cowpea. NDVI is not a condition of any cause. Soil: 1 of 35 fields has N, P, K in the land record; soil_health has 10 fields entered by hand, the other rows are SoilGrids estimates.

Rules carry season (371), soil, irrigation and variety limits. No code reads `season_applicable`, `soil_type_applicable`, `irrigation_method_applicable` or `variety_applicable`.

### Finding 6. Single source of truth: what is still double
| Fact | Places |
|---|---|
| Crop stage | stage ledger, general calendar, regional calendar (schedule only), text on the land |
| Fertiliser dose | rules, `fertilizer_recommendation_master`. Seven rows were wrong against the state book; five are corrected, cotton and cowpea wait for PART 4 |
| Crop name | codes, English labels, Marathi labels in `lands.current_crop` |
| Words | 1,792 code lines with Marathi or Hindi, 352 code lines with crop names |

1,878 of 2,779 servable rules have no source row in `rule_source_evidence`. 124 of them carry a product.

**Approval is not proven.** 1,618 servable rules are marked `expert_approved`. In 390 of them, 177 with a product, `approved_by` holds the unfilled placeholder `<<AGRONOMIST_NAME>>`; 267 more have it empty. A real reviewer must confirm them, the 177 product rules first.

### Finding 7. Monitoring runs, but the farmer does not get it
4,582 alerts since the start: push sent 0, seen about 35, acted on 9, almost all expired. 568 decisions are logged: feedback 0, weather 0, soil 0, cause filled in 28. The system cannot learn from outcomes.

### Finding 8. Safety and library
- The poisoning check is in the code, but its table row is missing (`emergency_first_aid_gate`, 0 rows). The check does nothing until the first-aid file is approved and run.
- The document library is empty (`rag_chunks` shows 0 rows). Its log also fails: column `candidates` is missing in `rag_retrieval_logs`.
- Daily temperature history: 1,213 rows from a reanalysis source and 999 with made-up minimum and maximum, of 3,143.

### Finding 9. The orchestrator
One method has 10,328 lines and about 49 exits. The new path (question lane, sign reading, cause graph, one decision point) now takes the normal cases. The older pipeline is still behind it. 56 imported functions are never used. 91 catch blocks hide their error. This is a maintenance risk, not today's main blocker.

## 3. Test numbers (perfect sign reading, right = linked to the cause in the database)

| Test | Result |
|---|---|
| 362 causes at their own stage, one sign | 340 right rule, 6 asking, 14 honest or likely only, 2 other rule |
| same, all signs | 314 right rule, 36 asking, 11 honest or likely only, 1 other rule |
| 252 advice questions, 21 crops | the question lane took 250, a schedule rule that is due took 2, both correct |

These numbers show that the machine follows its data. They do not show that the data is right: findings 3 and 4 make the first test easier than a real field.

## 4. What to do, in order

| # | Work | Kind | Removes |
|---|---|---|---|
| 1 | Run PART 1 to 4 of Krishi Darshani | SQL, ready | missing answers for 21 crops |
| 2 | Field without a season: take crop and sowing date in the chat, save after "yes", and answer questions that need no running crop | code | finding 1 |
| 3 | Stage must fit the crop's age: when it does not, use the calendar of the land's method, state and planting season; reset the stage when the schedule changes; one calendar for chat and schedule | code and SQL | finding 2 |
| 4 | Cause needs two different signs, or one sign plus a fitting stage or weather. One sign alone only for a pest or mark the farmer can see for certain, marked by an agronomist | setting and SQL | finding 4 |
| 5 | Rewrite signs crop by crop: 3 to 6 plain things to see, on which leaf, which pattern, no disease name. Add stage, weather and look-alike signs. Start: rice, chilli, soybean, tomato, brinjal, gram, rajma | SQL with sources, agronomist review | findings 3, 5 |
| 6 | First-aid row; a real agronomist confirms the 177 product rules whose approver is a placeholder | owner | findings 6, 8 |
| 7 | "Did it work?" after 5 to 7 days, saved with the decision; push the alerts that matter | code and app | finding 7 |
| 8 | Test bench with an agronomist's expected answers, run before each deploy | tests | wrong data found before the farmer finds it |
| 9 | Remove the old pipeline when 7 and 8 have run for some weeks | code, with approval | finding 9 |

Step 4 must come together with step 5: with today's signs, asking for two would leave 229 causes without a possible answer.

## 5. How the answers become accurate and authentic

1. **Every fact has a page.** A rule without a source row is shown last and never for a product. State university first, then ICAR.
2. **Evidence from different kinds.** Farmer's sign, crop age, weather of the last 7 to 14 days, photo. Two kinds that agree are stronger than two signs of one kind.
3. **Ask the question that separates.** For each pair of look-alike causes store the one sign that differs (lower or upper leaves, spots or stripes, insect present or not).
4. **Measured confidence.** Compare the brain's confidence with the agronomist's verdict on real cases, per crop, and set the limit from that, not by feeling.
5. **Honest stop.** No clear cause: name the likely one, say what to look for, give no product.
6. **Agronomist's weekly review** of 30 to 50 real chats. Each wrong one becomes a data fix and a permanent test.

## 6. Not checked
- Live behaviour of version 193, real AI sign reading and translation on it, and speed on it (49 logged turns since 15 December, older versions: middle 14.4 s, slowest tenth 23.5 s).
- Photo diagnosis from end to end, the app screens, and the correctness of each rule text.

## 7. Fix of findings 1 and 2 (29 December 2026, written and tested offline, not live yet)

| Part | File |
|---|---|
| Stage: one calendar for chat, nightly job and schedule | `supabase/migrations/20261229180000_stage_one_calendar.sql` |
| The land's own room and the next crop: MPKV sowing windows, rotation, texts, district link | `supabase/migrations/20261229200000_land_room_and_next_crop.sql` |
| Chat | `ai-agriculture-chat`, `decision/land-room.ts` |
| Undo of the stage part | `UNDO_stage_calendar_20261229.sql` |

Stage tests on a private copy: the old functions gave the same nine stages as the live database; with the fix the cane field of day 172 is "tillering" (MPKV
adsali calendar) and the field of day 379 is "harvest"; the other seven keep their stage. The SQL and the schedule engine agreed in 3,650 of 3,650 comparisons.

Land room tests: 24 questions on eight lands through the real handler (Marathi, Hindi, English). 147 diagnosis chats gave the same answers as before.

Correction of finding 5: the 10 "entered by hand" soil tests are test data (`SEEDED_PLACEHOLDER`, note "Testing dataset"). No field has a real soil test.
The diagnosis code still reads these rows as soil values; the land room does not show them.

Limits: the AI's sorting of the question was scripted in the tests. MPKV prints no dates for summer green gram, so only the season is named. The rotation
rules are not yet approved by an agronomist (`expert_approved = false`). Market price is not weighed in the choice. New schedules read the new sowing windows too.
