# Data gaps: what the database is missing

27 December 2026. Read-only. Counts come from an export of the live database, and the totals (441 causes, 2,278 rules that may be shown to farmers, 396 counter-sign rows) were checked again against the live database today.

No agronomic value was changed or approved here. Every new row needs a published Indian source: the state university or ICAR institute of the state first, then all-India.

## 1. The gaps that matter most

| # | Gap | Size | What the farmer feels | Fix order |
|---|---|---|---|---|
| G1 | Causes with only one stored sign | 229 of 441 (225 if repeated sign names are merged) | One symptom gives a "confirmed" cause | 1 |
| G2 | Two causes with identical signs, or one cause's signs fully inside another's | 3 pairs and 18 causes | The brain can never separate them | 1 |
| G3 | Causes that can never be confirmed, even with all their signs | 33 | Endless questions or "no cause" | 1 |
| G4 | Signs that no card can ask | 177 of 612 signs in use. 129 causes have none that can be asked | The right question is never shown | 2 |
| G5 | No link marked "treatment" | 361 of 441 causes. Most have some rule linked, but its role is not said | Wrong rule picked, or no advice | 2 |
| G6 | No stage or crop-age row on the cause | 307 of 441 | Causes shown at impossible stages, or removed by accident through their rules | 2 |
| G7 | Farm-work rules (fertiliser, water, weeds, sowing, harvest) | Six crops have them. Twelve crops have none | "No verified schedule advice" | 3 |
| G8 | Sign names and cause names in 11 languages | None in gu, kn, te, ta, pa, bn, or, ml, as, ur, sa | Cards in English | 4 |
| G9 | First-aid text for poisoning in the live path | None that reaches the farmer. Text prepared in Step 0, waits for approval | See bug B11 | now |
| G10 | Causes for kidney bean (2 live lands), and for castor, cowpea, lentil, mustard, ragi, sunflower | No causes at all | "No cause" always | 5 |

### Rows that exist and are ignored

| Table | Ignored rows | Why |
|---|---|---|
| `hypothesis_contradictions` | 396 at the decision point | Only an older path reads it |
| `hypothesis_conditions` | 104 (75 of 76 weather, all 24 soil, 4 yes/no gates, 1 age range) | Stored in a form the engine does not read |
| `intent_observation_mapping` | 7,449 of 14,540 | They point to signs that no active cause uses |
| `crop_stage_aliases`, `rule_source_evidence` | 195 and 1,939 | No reader in the chat function |
| `decision_rules` limits: season (366 rules name one), soil test, humidity, wind, days to harvest, variety and others | Several hundred values | No reader |
| `system_config` | 5 settings the code asks for do not exist | Water stress always "unknown". A photo can never correct the stage |

### Rows that disagree

| What | Rows | Needed |
|---|---|---|
| Waiting period on sugarcane | 14 general safety rows say 45 days for Fipronil 5% SC and Chlorantraniliprole 18.5% SC. 20 sugarcane rows say 270 and 208 days. TNAU's copy of the central list gives **208** for Chlorantraniliprole. I could not confirm 270 for Fipronil, because the official file refused access | Remove the pasted block from the 14 rows. Check 270 on the official list |
| A sign that both supports and contradicts the same cause | Wheat nitrogen shortage / upper leaf yellowing; wheat waterlogging / early leaf drying; rice whitebacked planthopper / hopper burn | One row of each pair is wrong. ICAR text says nitrogen shortage starts on lower leaves |
| "Decisive" mark on signs | 543 of 764 sign rows (71%) | An expert must review. A mark on almost everything means nothing |
| Product written only inside the instruction text | 57 rules | The waiting-period and ban checks cannot see it. Move it to the product column after review |
| Dose of a kind that must not be multiplied by acres | 39 rules start with a per-kg-seed, percent or per-hectare number | Rewrite as in the dose format rule |
| Legal dose table, Chlorantraniliprole: 60 g a.i./ha | 15 rules quote a dose above it | Check the table against the label |
| Rules without an evidence row | 1,398 of 2,278, 124 of them with a product | Add the source row. Do not switch the rule off for this alone |

No banned chemical was found as an active ingredient in the rules shown to farmers.

## 2. By crop

"Confirmed by one sign" comes from the real engine at any stage. The last five columns are full offline turns through the real `index.ts`: one true sign, truthful card answers, one stage per crop.

| Crop | Active causes | Only one sign stored | No stage or age row | Confirmed by one sign (engine) | Never confirmable | Link marked treatment | One true sign, full turn: right-cause rule | honest "no advice" | "no cause"/still asking | rule of another cause | generic text |
|---|---|---|---|---|---|---|---|---|---|---|---|
| all | 1 | 0 | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| bajra | 3 | 2 | 0 | 3 | 0 | 3 | 2 | 1 | 0 | 0 | 0 |
| black_gram | 5 | 1 | 5 | 3 | 1 | 5 | 1 | 4 | 0 | 0 | 0 |
| brinjal | 29 | 14 | 25 | 16 | 8 | 1 | 21 | 5 | 1 | 2 | 0 |
| chickpea | 4 | 3 | 1 | 4 | 0 | 4 | 4 | 0 | 0 | 0 | 0 |
| chilli | 30 | 30 | 19 | 30 | 0 | 0 | 28 | 2 | 0 | 0 | 0 |
| cotton | 26 | 5 | 15 | 14 | 2 | 0 | 19 | 5 | 2 | 0 | 0 |
| green_gram | 5 | 1 | 5 | 3 | 1 | 5 | 1 | 4 | 0 | 0 | 0 |
| groundnut | 26 | 2 | 26 | 11 | 2 | 2 | 7 | 17 | 2 | 0 | 0 |
| jowar | 8 | 4 | 1 | 8 | 0 | 7 | 7 | 1 | 0 | 0 | 0 |
| maize | 29 | 23 | 27 | 27 | 0 | 0 | 6 | 3 | 19 | 0 | 1 |
| onion | 30 | 25 | 29 | 27 | 0 | 0 | 17 | 7 | 6 | 0 | 0 |
| pigeon_pea | 3 | 1 | 1 | 3 | 0 | 3 | 3 | 0 | 0 | 0 | 0 |
| potato | 35 | 23 | 34 | 30 | 1 | 0 | 20 | 11 | 4 | 0 | 0 |
| rice | 58 | 32 | 7 | 45 | 7 | 5 | 33 | 20 | 2 | 1 | 2 |
| soybean | 31 | 25 | 28 | 28 | 0 | 1 | 6 | 7 | 18 | 0 | 0 |
| sugarcane | 55 | 2 | 44 | 6 | 5 | 15 | 30 | 10 | 5 | 9 | 1 |
| tomato | 34 | 30 | 32 | 34 | 0 | 0 | 26 | 7 | 1 | 0 | 0 |
| wheat | 29 | 6 | 7 | 13 | 5 | 29 | 17 | 5 | 6 | 1 | 0 |
| **Total** | **441** | **229** | **307** | **305** | **33** | **80** | **248** | **109** | **66** | **13** | **4** |

("all" is one general safety cause. It was not tested as a farm problem, so 440 causes were run.)

How to read it: chilli and tomato look good because almost every cause has one sign and one rule. That is a weakness of the data, not a proof of accuracy. Soybean and maize fail mostly because a cause is removed when its treatment rule does not cover the present stage (bug B7).

## 3. Farm-work rules by crop

Number of rules / number of stages covered. Region and cultivation limits are not applied, so real cover is lower.

| Crop (stages) | Fertiliser | Water | Weeds | Harvest, storage | Sowing | Variety, seed | "Due now" |
|---|---|---|---|---|---|---|---|
| Sugarcane (27) | 21/16 | 13/11 | 4/6 | 3/5 | 12/6 | 4/3 | 5/8 |
| Rice (16) | 15/6 | 11/9 | 1/2 | 9/3 | 0 | 0 | 37/12 |
| Wheat (15) | 11/5 | 6/3 | 2/2 | 0 | 5/1 | 0 | 7/3 |
| Groundnut (12) | 7/4 | 3/7 | 3/4 | 0 | 0 | 0 | 16/7 |
| Jowar (9) | 0 | 2/2 | 3/3 | 0 | 0 | 0 | 1/1 |
| Soybean | 20 rules in all. The split was not counted | | | | | | |
| Brinjal, tomato, maize, chickpea, cotton, onion, potato, chilli, bajra, black gram, green gram, pigeon pea | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

- Spray timing, dose questions, waiting-period questions, next crop and yield: **0 rows for every crop**, although rules in these categories exist under another type.
- Brinjal, tomato, onion, maize and cotton have 19 to 22 nutrition and water rules each. They are stored as symptom rules, so these questions cannot reach them. An agronomist must decide which ones are truly schedule rules.
- Water questions also get a check from the field's own weather, satellite and watering records. That part works for all crops tested.

## 4. By question kind

| Kind | What happens today | Data available? |
|---|---|---|
| Disease, pest, deficiency | Signs, causes, rule | Yes, with the gaps above |
| Weather damage | Same path, but weather is almost never used as evidence (1 working row) | Weak |
| Fertiliser, water, weeds, sowing, harvest | Schedule rules | 6 crops |
| Variety | "Not in our records", although variety tables exist | Table not connected |
| Storage | Harvest rules only | Rice, sugarcane |
| Market price | Fixed "give more details or a photo" text | `market_prices` is fresh (26 December), not connected |
| Schemes, insurance | Same fixed text | **No table exists** |
| Equipment, labour, crop rotation, seed treatment, sugar factory | Same fixed text | Some rules exist, not reachable |
| Greeting, general, off-topic | Crop facts or an English "no verified fact" text | - |
| Several in one message | Only the first is handled | - |
| Human poisoning | Field or schedule text | **No reachable first-aid text** |

Unanswered questions are not saved anywhere that a person can review.

## 5. What to fill first

Order by lands in use (37 crop entries): sugarcane 14, rice 6, wheat 6, jowar 2, kidney bean 2, brinjal 1, chickpea 1.

For each crop, in this order. The code cannot replace this work.

1. For each cause: two or more signs a farmer can see, each with a strength (always, often, sometimes, rare, rules out) and a source.
2. One separating sign for every pair that looks alike.
3. The stage or age window of the **cause**, with a source.
4. The state or region where the cause does not occur.
5. The treatment link, in order: cultural, biological, chemical with its threshold.
6. Schedule rules per stage: fertiliser, water, weeds, sowing, harvest.
7. Sign text in the launch languages, checked by a person who farms in that language.

**Sugarcane first fixes:** at tillering and vegetative stage four causes end with another cause's rule (bug B5). Sulphur and magnesium have their own rules, but code removes them. Termite rules are "do not" rules or cover only days 0 to 45. No heat stress rule passes. Establishment and harvest stages have no cause with an action rule. Rules for ratoon cane (day 36 to 90) are hidden by a stage rename in code (bug B7), not missing. The same rename touches planting rules, but a land is normally not given that stage.

## 6. Every crop and stage

"Causes possible" is at the middle age of the stage, with full signs. "With a rule that can act" means a linked action rule that covers the stage. Rules are the crop's own all-India rules. Zero anywhere is a gap. The cells were calculated without region, season and weather.

| Crop | Stage | Mid age (days) | Causes possible | Can be confirmed | Confirmed by one sign | With a rule that can act | Rules for this stage | pest | disease | weed | nutrition | irrigation | other |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| bajra | germination | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| bajra | seedling | 12 | 2 | 2 | 2 | 2 | 2 | 1 | 1 | 0 | 0 | 0 | 0 |
| bajra | vegetative | 28 | 2 | 2 | 2 | 2 | 2 | 1 | 1 | 0 | 0 | 0 | 0 |
| bajra | panicle_initiation | 43 | 1 | 1 | 1 | 1 | 1 | 0 | 1 | 0 | 0 | 0 | 0 |
| bajra | flowering | 54 | 2 | 2 | 2 | 2 | 2 | 0 | 2 | 0 | 0 | 0 | 0 |
| bajra | grain_filling | 71 | 2 | 2 | 2 | 2 | 2 | 0 | 2 | 0 | 0 | 0 | 0 |
| bajra | maturity | 89 | 1 | 1 | 1 | 1 | 1 | 0 | 1 | 0 | 0 | 0 | 0 |
| bajra | harvest | 100 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| black_gram | germination | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| black_gram | seedling | 11 | 5 | 4 | 3 | 5 | 5 | 1 | 4 | 0 | 0 | 0 | 0 |
| black_gram | vegetative | 24 | 5 | 4 | 3 | 5 | 5 | 1 | 4 | 0 | 0 | 0 | 0 |
| black_gram | flowering | 40 | 5 | 4 | 3 | 5 | 5 | 1 | 4 | 0 | 0 | 0 | 0 |
| black_gram | pod_development | 55 | 5 | 4 | 3 | 5 | 5 | 1 | 4 | 0 | 0 | 0 | 0 |
| black_gram | pod_filling | 67 | 5 | 4 | 3 | 5 | 5 | 1 | 4 | 0 | 0 | 0 | 0 |
| black_gram | maturity | 77 | 2 | 1 | 1 | 2 | 2 | 0 | 2 | 0 | 0 | 0 | 0 |
| black_gram | harvest | 86 | 2 | 1 | 1 | 2 | 2 | 0 | 2 | 0 | 0 | 0 | 0 |
| brinjal | transplanting | 3 | 20 | 15 | 11 | 10 | 45 | 6 | 5 | 2 | 8 | 5 | 19 |
| brinjal | nursery | 15 | 17 | 11 | 9 | 8 | 33 | 3 | 7 | 0 | 3 | 1 | 19 |
| brinjal | vegetative | 21 | 29 | 19 | 16 | 21 | 76 | 15 | 9 | 1 | 7 | 6 | 38 |
| brinjal | flowering | 42 | 28 | 17 | 15 | 22 | 80 | 18 | 8 | 1 | 6 | 7 | 40 |
| brinjal | fruiting | 65 | 26 | 17 | 15 | 16 | 69 | 13 | 7 | 0 | 4 | 7 | 38 |
| brinjal | harvest | 120 | 23 | 17 | 14 | 6 | 34 | 6 | 0 | 0 | 1 | 4 | 23 |
| castor | germination | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| castor | seedling | 20 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| castor | vegetative | 42 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| castor | primary_spike_initiation | 64 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| castor | primary_flowering | 87 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| castor | capsule_development | 120 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| castor | secondary_spike_flowering | 154 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| castor | capsule_maturity | 175 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| castor | maturity | 182 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| castor | harvest | 202 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| chickpea | germination | 4 | 1 | 1 | 1 | 1 | 1 | 0 | 1 | 0 | 0 | 0 | 0 |
| chickpea | seedling | 16 | 2 | 2 | 2 | 2 | 2 | 0 | 2 | 0 | 0 | 0 | 0 |
| chickpea | vegetative | 35 | 3 | 3 | 3 | 3 | 3 | 1 | 2 | 0 | 0 | 0 | 0 |
| chickpea | flowering | 58 | 3 | 3 | 3 | 3 | 3 | 1 | 2 | 0 | 0 | 0 | 0 |
| chickpea | pod_development | 86 | 3 | 3 | 3 | 3 | 3 | 1 | 2 | 0 | 0 | 0 | 0 |
| chickpea | pod_filling | 110 | 3 | 3 | 3 | 3 | 3 | 1 | 2 | 0 | 0 | 0 | 0 |
| chickpea | maturity | 130 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| chickpea | harvest | 145 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| chilli | transplant_establishment | 7 | 14 | 14 | 14 | 5 | 24 | 1 | 1 | 2 | 2 | 2 | 16 |
| chilli | nursery | 15 | 15 | 15 | 15 | 8 | 22 | 1 | 1 | 0 | 0 | 0 | 20 |
| chilli | vegetative | 27 | 27 | 27 | 27 | 20 | 50 | 10 | 7 | 3 | 2 | 4 | 24 |
| chilli | flowering_initiation | 47 | 28 | 28 | 28 | 24 | 59 | 10 | 9 | 2 | 4 | 4 | 30 |
| chilli | fruit_setting | 73 | 26 | 26 | 26 | 22 | 59 | 10 | 10 | 1 | 3 | 5 | 30 |
| chilli | first_picking | 83 | 22 | 22 | 22 | 15 | 53 | 8 | 6 | 0 | 1 | 4 | 34 |
| chilli | successive_harvest | 135 | 22 | 22 | 22 | 15 | 54 | 8 | 6 | 0 | 1 | 4 | 35 |
| chilli | red_ripe_dry | 175 | 2 | 2 | 2 | 0 | 9 | 0 | 1 | 0 | 0 | 0 | 8 |
| cotton | germination | 5 | 0 | 0 | 0 | 0 | 3 | 1 | 0 | 0 | 0 | 0 | 2 |
| cotton | seedling | 17 | 3 | 3 | 2 | 3 | 22 | 1 | 0 | 3 | 3 | 1 | 14 |
| cotton | vegetative | 35 | 19 | 17 | 12 | 14 | 45 | 5 | 1 | 5 | 4 | 2 | 28 |
| cotton | squaring | 55 | 19 | 15 | 11 | 13 | 49 | 6 | 1 | 3 | 4 | 3 | 32 |
| cotton | flowering | 82 | 16 | 13 | 9 | 10 | 42 | 8 | 1 | 0 | 4 | 3 | 26 |
| cotton | boll_development | 120 | 8 | 8 | 5 | 6 | 39 | 8 | 2 | 0 | 2 | 3 | 24 |
| cotton | boll_opening | 160 | 3 | 3 | 1 | 2 | 19 | 3 | 1 | 0 | 1 | 0 | 14 |
| cotton | harvest | 180 | 1 | 1 | 0 | 1 | 11 | 1 | 0 | 0 | 0 | 0 | 10 |
| cowpea | germination | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| cowpea | seedling | 10 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| cowpea | vegetative | 22 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| cowpea | flowering | 37 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| cowpea | pod_development | 51 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| cowpea | pod_filling | 62 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| cowpea | maturity | 70 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| cowpea | harvest | 76 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| green_gram | germination | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| green_gram | seedling | 10 | 5 | 4 | 3 | 5 | 5 | 1 | 4 | 0 | 0 | 0 | 0 |
| green_gram | vegetative | 21 | 5 | 4 | 3 | 5 | 5 | 1 | 4 | 0 | 0 | 0 | 0 |
| green_gram | flowering | 35 | 5 | 4 | 3 | 5 | 5 | 1 | 4 | 0 | 0 | 0 | 0 |
| green_gram | pod_development | 48 | 5 | 4 | 3 | 5 | 5 | 1 | 4 | 0 | 0 | 0 | 0 |
| green_gram | pod_filling | 59 | 5 | 4 | 3 | 5 | 5 | 1 | 4 | 0 | 0 | 0 | 0 |
| green_gram | maturity | 67 | 2 | 1 | 1 | 2 | 2 | 0 | 2 | 0 | 0 | 0 | 0 |
| green_gram | harvest | 73 | 2 | 1 | 1 | 2 | 2 | 0 | 2 | 0 | 0 | 0 | 0 |
| groundnut | germination | 5 | 19 | 18 | 7 | 3 | 7 | 3 | 0 | 2 | 0 | 0 | 2 |
| groundnut | seedling | 15 | 20 | 19 | 7 | 6 | 9 | 4 | 1 | 1 | 0 | 0 | 3 |
| groundnut | vegetative | 32 | 24 | 22 | 9 | 12 | 17 | 7 | 6 | 0 | 1 | 0 | 3 |
| groundnut | flowering | 55 | 22 | 20 | 8 | 10 | 10 | 1 | 5 | 0 | 2 | 0 | 2 |
| groundnut | pegging | 68 | 22 | 20 | 8 | 9 | 9 | 1 | 5 | 0 | 1 | 0 | 2 |
| groundnut | pod_development | 87 | 21 | 20 | 8 | 4 | 4 | 2 | 2 | 0 | 0 | 0 | 0 |
| groundnut | pod_filling | 110 | 19 | 18 | 7 | 2 | 2 | 1 | 0 | 0 | 0 | 0 | 1 |
| groundnut | maturity | 128 | 19 | 18 | 7 | 2 | 2 | 1 | 0 | 0 | 0 | 0 | 1 |
| groundnut | harvest | 133 | 19 | 18 | 7 | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 2 |
| jowar | germination | 3 | 1 | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| jowar | seedling | 13 | 4 | 3 | 4 | 3 | 4 | 3 | 1 | 0 | 0 | 0 | 0 |
| jowar | vegetative | 27 | 4 | 3 | 4 | 3 | 5 | 3 | 1 | 1 | 0 | 0 | 0 |
| jowar | panicle_initiation | 42 | 3 | 3 | 3 | 2 | 4 | 2 | 1 | 1 | 0 | 0 | 0 |
| jowar | booting | 56 | 3 | 3 | 3 | 2 | 4 | 2 | 1 | 1 | 0 | 0 | 0 |
| jowar | flowering | 67 | 4 | 4 | 4 | 3 | 3 | 2 | 1 | 0 | 0 | 0 | 0 |
| jowar | grain_filling | 83 | 6 | 6 | 6 | 5 | 5 | 2 | 3 | 0 | 0 | 0 | 0 |
| jowar | maturity | 103 | 5 | 5 | 5 | 4 | 4 | 1 | 3 | 0 | 0 | 0 | 0 |
| jowar | harvest | 118 | 2 | 2 | 2 | 1 | 1 | 0 | 1 | 0 | 0 | 0 | 0 |
| lentil | germination | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| lentil | seedling | 14 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| lentil | vegetative | 33 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| lentil | flowering | 57 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| lentil | pod_development | 82 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| lentil | pod_filling | 104 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| lentil | maturity | 122 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| lentil | harvest | 135 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| maize | emergence | 5 | 17 | 17 | 17 | 12 | 45 | 3 | 4 | 3 | 6 | 5 | 24 |
| maize | early_vegetative | 20 | 24 | 23 | 23 | 18 | 41 | 7 | 4 | 2 | 3 | 5 | 20 |
| maize | knee_high | 37 | 24 | 22 | 23 | 20 | 51 | 6 | 7 | 1 | 4 | 6 | 27 |
| maize | tasseling | 53 | 23 | 22 | 22 | 18 | 42 | 4 | 4 | 0 | 3 | 3 | 28 |
| maize | silking | 63 | 19 | 17 | 18 | 16 | 40 | 3 | 5 | 0 | 1 | 4 | 27 |
| maize | grain_filling | 82 | 20 | 18 | 18 | 14 | 32 | 1 | 5 | 0 | 1 | 3 | 22 |
| maize | maturity | 110 | 7 | 6 | 5 | 4 | 10 | 0 | 2 | 0 | 0 | 0 | 8 |
| maize | harvest | 123 | 2 | 2 | 1 | 1 | 10 | 0 | 0 | 0 | 0 | 0 | 10 |
| mustard | germination | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| mustard | seedling | 14 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| mustard | vegetative | 30 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| mustard | stem_elongation | 42 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| mustard | flowering | 60 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| mustard | siliqua_development | 84 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| mustard | seed_filling | 108 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| mustard | maturity | 126 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| mustard | harvest | 140 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| onion | transplanting | 3 | 19 | 19 | 17 | 6 | 25 | 3 | 2 | 3 | 7 | 2 | 8 |
| onion | establishment | 16 | 18 | 18 | 16 | 10 | 17 | 3 | 4 | 1 | 0 | 4 | 5 |
| onion | nursery | 28 | 15 | 15 | 13 | 4 | 19 | 1 | 2 | 0 | 0 | 0 | 16 |
| onion | vegetative | 40 | 23 | 23 | 21 | 17 | 38 | 3 | 8 | 1 | 4 | 4 | 18 |
| onion | bulb_initiation | 65 | 24 | 24 | 22 | 16 | 40 | 3 | 7 | 0 | 5 | 5 | 20 |
| onion | bulb_development | 88 | 26 | 26 | 23 | 14 | 37 | 3 | 6 | 0 | 4 | 4 | 20 |
| onion | maturation_harvest | 115 | 15 | 15 | 12 | 3 | 23 | 2 | 2 | 0 | 0 | 1 | 18 |
| pigeon_pea | germination | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| pigeon_pea | seedling | 17 | 1 | 1 | 1 | 1 | 1 | 0 | 1 | 0 | 0 | 0 | 0 |
| pigeon_pea | vegetative | 42 | 2 | 2 | 2 | 2 | 2 | 0 | 2 | 0 | 0 | 0 | 0 |
| pigeon_pea | flower_initiation | 75 | 3 | 3 | 3 | 3 | 3 | 1 | 2 | 0 | 0 | 0 | 0 |
| pigeon_pea | flowering | 105 | 3 | 3 | 3 | 3 | 4 | 2 | 2 | 0 | 0 | 0 | 0 |
| pigeon_pea | pod_development | 135 | 3 | 3 | 3 | 3 | 4 | 2 | 2 | 0 | 0 | 0 | 0 |
| pigeon_pea | pod_filling | 162 | 2 | 2 | 2 | 2 | 3 | 2 | 1 | 0 | 0 | 0 | 0 |
| pigeon_pea | maturity | 183 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| pigeon_pea | harvest | 195 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| potato | sprouting | 7 | 20 | 20 | 17 | 10 | 49 | 5 | 7 | 2 | 6 | 4 | 25 |
| potato | vegetative | 22 | 31 | 30 | 26 | 20 | 56 | 14 | 9 | 3 | 3 | 4 | 23 |
| potato | tuber_initiation | 37 | 33 | 32 | 28 | 22 | 54 | 15 | 10 | 1 | 3 | 5 | 20 |
| potato | tuber_bulking | 62 | 34 | 33 | 29 | 21 | 55 | 13 | 11 | 0 | 4 | 5 | 22 |
| potato | maturation | 90 | 23 | 23 | 20 | 8 | 14 | 5 | 2 | 0 | 0 | 3 | 4 |
| potato | harvest | 105 | 18 | 18 | 15 | 5 | 17 | 4 | 2 | 0 | 0 | 1 | 10 |
| ragi | germination | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| ragi | seedling | 12 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| ragi | vegetative | 30 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| ragi | ear_head_emergence | 46 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| ragi | flowering | 58 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| ragi | grain_filling | 77 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| ragi | maturity | 98 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| ragi | harvest | 110 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| rice | transplant_establishment | 5 | 31 | 22 | 21 | 12 | 9 | 3 | 0 | 5 | 0 | 0 | 1 |
| rice | germination | 5 | 25 | 23 | 16 | 3 | 6 | 0 | 1 | 2 | 0 | 0 | 3 |
| rice | nursery | 12 | 34 | 32 | 24 | 13 | 22 | 8 | 4 | 1 | 0 | 1 | 8 |
| rice | seedling | 15 | 37 | 35 | 29 | 24 | 38 | 13 | 2 | 7 | 2 | 4 | 11 |
| rice | tillering | 22 | 45 | 40 | 37 | 35 | 53 | 18 | 3 | 9 | 3 | 4 | 17 |
| rice | early_vegetative | 28 | 26 | 24 | 19 | 3 | 3 | 0 | 0 | 3 | 0 | 0 | 0 |
| rice | panicle_initiation | 42 | 35 | 33 | 26 | 27 | 64 | 18 | 6 | 4 | 5 | 7 | 25 |
| rice | booting | 55 | 35 | 33 | 25 | 23 | 46 | 13 | 8 | 1 | 4 | 4 | 16 |
| rice | heading | 65 | 33 | 31 | 23 | 17 | 28 | 5 | 6 | 1 | 0 | 4 | 12 |
| rice | flowering | 75 | 36 | 34 | 27 | 19 | 33 | 4 | 9 | 0 | 1 | 5 | 14 |
| rice | grain_filling | 90 | 32 | 30 | 22 | 13 | 24 | 6 | 7 | 0 | 0 | 3 | 8 |
| rice | maturity | 108 | 27 | 25 | 17 | 3 | 7 | 1 | 2 | 0 | 0 | 1 | 3 |
| soybean | emergence | 5 | 19 | 17 | 16 | 12 | 45 | 2 | 4 | 2 | 7 | 6 | 24 |
| soybean | early_vegetative | 20 | 21 | 20 | 19 | 14 | 37 | 4 | 5 | 4 | 2 | 6 | 16 |
| soybean | late_vegetative | 35 | 17 | 16 | 15 | 12 | 37 | 5 | 4 | 1 | 2 | 4 | 21 |
| soybean | flowering | 47 | 25 | 22 | 22 | 17 | 43 | 4 | 7 | 0 | 2 | 3 | 27 |
| soybean | pod_formation | 62 | 25 | 22 | 22 | 14 | 39 | 2 | 8 | 0 | 1 | 3 | 25 |
| soybean | seed_fill | 80 | 22 | 20 | 19 | 12 | 31 | 1 | 7 | 0 | 0 | 4 | 19 |
| soybean | begin_maturity | 97 | 10 | 10 | 7 | 3 | 7 | 0 | 1 | 0 | 0 | 0 | 6 |
| soybean | maturity | 110 | 8 | 8 | 6 | 0 | 7 | 0 | 0 | 0 | 0 | 0 | 7 |
| soybean | harvest | 113 | 7 | 7 | 6 | 1 | 11 | 0 | 1 | 0 | 0 | 0 | 10 |
| sugarcane | early_ratoon | 18 | 11 | 9 | 0 | 5 | 56 | 2 | 3 | 2 | 1 | 2 | 46 |
| sugarcane | establishment | 22 | 7 | 5 | 0 | 0 | 49 | 1 | 0 | 1 | 1 | 1 | 45 |
| sugarcane | germination | 22 | 29 | 23 | 2 | 16 | 153 | 22 | 6 | 7 | 15 | 15 | 88 |
| sugarcane | ratoon | 63 | 14 | 11 | 0 | 6 | 67 | 2 | 4 | 2 | 1 | 2 | 56 |
| sugarcane | tillering | 90 | 46 | 39 | 5 | 33 | 215 | 38 | 14 | 7 | 38 | 23 | 98 |
| sugarcane | grand_growth | 171 | 50 | 40 | 4 | 40 | 226 | 39 | 16 | 2 | 39 | 31 | 103 |
| sugarcane | maturity | 291 | 34 | 27 | 4 | 16 | 114 | 8 | 11 | 2 | 6 | 8 | 79 |
| sugarcane | harvest | 348 | 10 | 9 | 0 | 0 | 70 | 1 | 1 | 1 | 1 | 1 | 65 |
| sunflower | germination | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| sunflower | seedling | 13 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| sunflower | vegetative | 30 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| sunflower | bud_initiation | 44 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| sunflower | flowering | 57 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| sunflower | seed_filling | 74 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| sunflower | maturity | 90 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| sunflower | harvest | 100 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| tomato | transplanting | 3 | 18 | 18 | 18 | 9 | 23 | 3 | 5 | 2 | 6 | 2 | 5 |
| tomato | establishment | 13 | 18 | 18 | 18 | 11 | 16 | 3 | 6 | 0 | 0 | 2 | 5 |
| tomato | nursery | 15 | 14 | 14 | 14 | 10 | 25 | 1 | 6 | 0 | 0 | 0 | 18 |
| tomato | vegetative | 30 | 31 | 30 | 31 | 25 | 64 | 12 | 14 | 2 | 4 | 6 | 26 |
| tomato | flowering | 48 | 27 | 26 | 27 | 16 | 37 | 7 | 8 | 0 | 1 | 4 | 17 |
| tomato | fruit_development | 75 | 27 | 27 | 27 | 18 | 54 | 9 | 8 | 0 | 3 | 3 | 31 |
| wheat | germination | 5 | 6 | 6 | 2 | 3 | 23 | 4 | 4 | 0 | 0 | 0 | 15 |
| wheat | seedling | 14 | 10 | 9 | 3 | 8 | 12 | 4 | 2 | 0 | 0 | 0 | 6 |
| wheat | cri | 21 | 12 | 10 | 3 | 9 | 14 | 4 | 2 | 0 | 2 | 0 | 6 |
| wheat | tillering | 37 | 16 | 12 | 5 | 13 | 42 | 8 | 3 | 5 | 5 | 1 | 20 |
| wheat | jointing | 60 | 20 | 13 | 8 | 17 | 36 | 5 | 6 | 0 | 3 | 0 | 22 |
| wheat | booting | 77 | 20 | 14 | 8 | 15 | 33 | 4 | 8 | 0 | 1 | 0 | 20 |
| wheat | heading | 90 | 20 | 16 | 11 | 16 | 37 | 6 | 9 | 0 | 1 | 0 | 21 |
| wheat | flowering | 100 | 23 | 17 | 13 | 20 | 42 | 6 | 10 | 0 | 1 | 1 | 24 |
| wheat | grain_filling | 117 | 21 | 16 | 12 | 14 | 35 | 4 | 7 | 0 | 0 | 1 | 23 |
| wheat | maturity | 140 | 7 | 7 | 5 | 3 | 10 | 1 | 3 | 0 | 0 | 0 | 6 |
| wheat | harvest | 153 | 2 | 2 | 2 | 2 | 8 | 0 | 2 | 0 | 0 | 0 | 6 |