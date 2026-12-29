# Maharashtra data gaps, filled from Krishi Darshani 2026

Source: Krishi Darshani 2026, MPKV Rahuri, 526 PDF pages (printed page = PDF page - 19). Read on 29 December 2026: the chapters of 21 field and vegetable crops, 90 page images.

SQL: `supabase/migrations/20261229120000_brain_8_krishi_darshani_2026.sql`. All facts with page: `krishi-darshani-2026-facts.csv`.

## 1. Rules for Maharashtra

1329 facts were read. 228 new rules were written from 588 of them.

| Crop | Before | New | After |
|---|---|---|---|
| cotton | 0 | 20 | 20 |
| maize | 0 | 15 | 15 |
| pigeon_pea | 0 | 14 | 14 |
| wheat | 11 | 14 | 25 |
| tomato | 0 | 14 | 14 |
| chickpea | 0 | 12 | 12 |
| green_gram | 0 | 12 | 12 |
| black_gram | 0 | 12 | 12 |
| bajra | 0 | 12 | 12 |
| soybean | 3 | 11 | 14 |
| brinjal | 0 | 10 | 10 |
| groundnut | 0 | 10 | 10 |
| jowar | 6 | 9 | 15 |
| onion | 0 | 9 | 9 |
| okra | 0 | 9 | 9 |
| kidney_bean | 0 | 8 | 8 |
| rice | 34 | 8 | 42 |
| sugarcane | 34 | 8 | 42 |
| cowpea | 0 | 7 | 7 |
| chilli | 0 | 7 | 7 |
| potato | 0 | 7 | 7 |

## 2. Wrong doses in the schedule table (kg N : P2O5 : K2O per hectare)

| Crop | Before | State book | Page |
|---|---|---|---|
| Soybean | 30:60:30 | 50:75:45 | 73 |
| Groundnut | 20:40:60 | 25:50:0, gypsum apart | 71 |
| Cotton, rainfed Bt | 100:50:50 | 125:65:65; nitrogen 20/40/40% at day 0, 30, 60 | 118 |
| Brinjal | 150:100:50 | 150:75:75; nitrogen 50/25/25% at day 0, 30, 45 | 167-168 |
| Cowpea | 20:40:0 | 25:50:0 | 69 |
| Gram | 25:50:0 | 25:50:30 | 62 |
| Onion | nitrogen one third three times | nitrogen half, quarter, quarter at day 0, 30, 45 | 165 |

63 national rules are replaced on Maharashtra lands by a state rule. They stay for other states.
Girdle beetle of soybean: the national limit is 8% damaged plants, the state limit is 3 to 5 infested plants in one metre of row (page 75).

## 3. Code bug found with the new data

"Which fertiliser and how much" on rice and soybean was answered with a micronutrient mix or a seed culture. A schedule rule without days, or open for many weeks, was treated as due today and answered before the question was read. Now a schedule card comes first only when its window is at most 15 days (`question_due_window_days`).

## 4. Not loaded, and why

- 171 pesticide, fungicide and weedicide facts. The book prints no waiting period and still lists methyl parathion (page 39), which is banned in India.
- 67 facts where the print is unclear or contradicts another page. Examples: potato fertiliser (kilos and bags differ, page 177), potash for ordinary rice varieties (page 35), topdress of early rice (page 35).
- Not printed in the book: water, pests, diseases and harvest of rajma; intercrops of vegetables, wheat, gram and rajma; rabi sowing time of rajma.
- Sugarcane pre-seasonal dose: the season table prints 340:170:170 and a 2025 advice prints 380:190:190 kg per hectare (page 99). The stored dose was not changed.

## 5. Checks

- Every number in a farmer text was compared by script with the cited facts. Converted or calculated figures are explained in `knowledge_text`.
- Pages 39, 62, 69, 71, 73, 118 and 168 were read a second time by eye against the facts used.
- The SQL ran twice on a local test database with the live rules and checks; the second run changed nothing.
- 252 questions (21 crops x 12) through the chat code, offline: for every topic that has a new rule, the rule was on the list the AI picks from.
- 57 critical cases: 55 same; 2 differ because no AI runs in the offline test. Unit tests: 188 pass, the same 28 fail as before.
- Not tested: the live AI choosing among the rules, and translation of the new texts to Marathi and Hindi.
- The rule texts are written by AI from the book and need an agronomist's review; `expert_approved` is false. The short reason line of each rule is general agronomy, not a printed sentence.
