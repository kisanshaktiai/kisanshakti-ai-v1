# Step 0: safety fixes in the present chat

27 December 2026. On the branch only. **No SQL was run and nothing was deployed.** Function: `supabase/functions/ai-agriculture-chat`.

## What changed for the farmer

| Bug | Before | Now |
|---|---|---|
| B3 | After a crash the chat gave fixed advice (neem, fertiliser, irrigation) | "I could not check this, please send it again" |
| B3 | Land with no running crop: crash | Says that no crop is running, asks for crop and sowing date |
| B11 | Poisoning message went to cards. "Wheat water" raised a poison alarm | First-aid text before every other step. No false alarm in the tested sentences. Works only after file 3 below |
| B1 | Unclear cause still showed product, dose, fertiliser or organic option | Names the likely cause and the signs to check. No product, no dose, in card, text and saved message |
| B2 | "Upper leaves are not yellow" was read as a tap on "upper leaves yellow" | Typed text goes to the AI reader. A denied sign counts against the cause |
| B5 | Confirmed cause got another cause's rule | Only its own rules. If none fits today, the chat says so |
| B9 | Reminder cards had no sign codes, so the next tap failed | The same cards with their real codes |
| B12 | Pesticide shown with the threshold unchecked, or together with a "do not spray" rule | Held. The farmer is told to count first, with the threshold when one is stored |
| B13 | 14 safety rows say "45 days" for every product | File 1 replaces the sentence |

**Important effect:** the chat cannot take a pest count yet. So pesticides for insects, mites and rats are now held in every case, unless the rule itself says that no threshold applies. Fungicides without a threshold and weedicides are not held. To give pest products again, the chat needs a count question (a later step) and the rules need their thresholds.

## Test results

All tests ran offline on a copy of the rule tables. No message was sent to the live chat. The AI was replaced by a script that reads every sentence correctly. So these tests check the decisions, **not how well the real AI understands farmers**.

440 causes, each as a full chat, once with one true sign and once with all signs:

| Result | One sign, before | One sign, now | All signs, before | All signs, now |
|---|---|---|---|---|
| Rule of the right cause | 248 | 232 | 249 | 243 |
| Honest "no approved advice" | 109 | 116 | 80 | 93 |
| Likely cause named, no advice | 0 | 23 | 0 | 6 |
| Still asking, or no cause found | 66 | 65 | 97 | 96 |
| Card built on another cause's rule | 13 | 3 | 13 | 1 |
| Other text | 4 | 1 | 1 | 1 |

The four cards that are left in "another cause's rule" name a wrong likely cause, but say it is not confirmed and give no advice. Some answers moved from "right rule" to "honest": those rules hold only notes for the brain, and the farmer got an empty card.

| Safety check (880 runs) | Before | Now |
|---|---|---|
| Unclear-cause cards that gave advice | 32 | 0 |
| Clear-cause cards with a pest product and no checked threshold | 93 | 0 |
| Held cards with a dose in card, text or saved message | not measured | 0 of 139 |
| Product outside its crop-age window (2,193 further cases) | 6 | 0 |

- Bug cases: 46 chats, 63 turns, all answered without a crash. The poisoning, no-crop, "not" and "don't know" cases answer as planned.
- New unit tests: 31 pass (`tests/step0-safety_test.ts`).
- Older unit tests: 116 pass and 28 fail. The same 28 fail on the code before these changes.
- The SQL files were run twice on a throwaway database. The second run changed nothing.
- The crop-age cases ran before the last edits. Those edits only hold more pesticides, they do not touch the age check.

## Your steps, in this order

1. Run `supabase/migrations/20261228110000_step0_1_waiting_period_text.sql`. The check at the end must show 0 old and 14 new rows.
2. Run `supabase/migrations/20261228110500_step0_2_reply_texts.sql`. It adds the reply sentences in Marathi, Hindi and English and the pesticide setting.
3. Read the first-aid text in `supabase/migrations/STAGED_20261228111000_step0_3_first_aid_NEEDS_OWNER_APPROVAL.sql`. Run it only if you approve it.
4. Deploy `ai-agriculture-chat` from the branch. The code is also safe before the SQL, but then it shows older sentences.
5. Do the six app checks with a test account. The messages are saved in the chat history.

**Answers these can change:** every pest, disease and deficiency answer, every typed reply while cards are open, lands with no crop, error replies and poisoning messages. File 1 changes the text of 14 general safety rules. Any page that shows these rules shows the new text too.

To undo the code, deploy the previous version. Row versions of file 1 are saved in `rule_versions`.

## First-aid text: what you must check

- National Poisons Information Centre, AIIMS: 1800 116 117, 24 hours. The page was last updated on 28 January 2015. **Please call the number once before going live.**
- 112 is the national emergency number (Ministry of Home Affairs).
- **Sources disagree on vomiting.** KVK Yavatmal and TNAU pages tell people to make the patient vomit. The text follows the central (NIPHM) advice: no vomiting unless a doctor says so. I read the NIPHM packages only as search extracts. Please let a doctor approve the text.
- Until file 3 is run, a poisoning message gets the present wrong behaviour. This is the most urgent file.

## New data gaps found

| Gap | Size |
|---|---|
| Pest rules with a synthetic product that do not say whether a threshold applies | 50, and 4 "risk" rules |
| Pesticide rules with a threshold marked. Most hold only a number without words | 63 |
| Rules with a product and dose only in the instruction text, product column empty | 77 |
| Treatment rule and "do not spray" rule for the same cause, both active | 5 pairs: `SC_PEST_SCALE_MEALYBUG_001` / `SC_PEST_MEALYBUG_001`, `COTTON_CLCuV_MGMT_001` / `COTTON_DISEASE_COTTON_LEAF_CURL_VIRUS_001`, `SC_DISEASE_POKKAH_BOENG_003` / `_001`, `SC_PEST_BLACK_BUG_002` / `_003`, `SC_PEST_WHITEFLY_002` / `_003` |
| "Do not" rule that also names a pesticide in its text (no dose) | `SC_PEST_TERMITE_003` names Fipronil 5 SC for later |
| "Organic option" column that also holds insecticides | several, not counted |
| Safety block rules that do not store which products they forbid | all |

In file 1, two product numbers were left out because no label source was found: Fipronil 5% SC alone and Thiamethoxam 25% WG.
