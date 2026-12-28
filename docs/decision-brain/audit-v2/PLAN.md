# Plan after your approval

27 December 2026. **Step 0 is written and tested on the branch. It is not deployed.** On 28 December you asked for the brain itself to be repaired in the present code: see `BRAIN_REPAIR_REPORT.md`. Steps 1 to 6 below are the older plan. Each step ends with proof you can check.

I work on the code, tests and SQL files. **You run every SQL file and approve every deploy.** The slow part is agronomy data, because an expert must review it. So data work runs beside the code, crop by crop.

## Step 0. Small safety fixes in the present code

These stop harm while the new path is built. They are small and can be undone.

| Fix | Bug | Proof |
|---|---|---|
| Replace the crash advice (neem, irrigation, fertiliser) with "I could not check this, please try again" | B3 | R01, R02, R43, R44 give no advice |
| Land with no running crop: say so and ask for crop and sowing date | B3 | Same cases, no crash |
| Poisoning message: approved first-aid text before every other step. Fix the word list together with it, because it gives false alarms | B11 | R12, R30 to R33 show first aid. R13 does not |
| Unclear cause: no product and no dose anywhere on the card, notes and saved text included | B1 | 0 products in all held cards |
| Typed "not ..." is not matched to a card by words. It goes to the AI reader | B2 | R05 and three Marathi and Hindi sentences |
| Confirmed cause: only its own rules. If none fits today, say so | B5 | 13 one-sign and 13 all-signs cases |
| Reminder cards carry the real sign codes | B9 | R08, no crash |
| Pesticide only when threshold, age window and block rules have been checked | B12 | New tests for each gate |
| SQL file: correct the pasted 45-day waiting-period text in 14 rows. Run it **before** the B12 fix | B13 | Read-only check at the end of the file |

**State:** you approved Step 0 on 27 December 2026. The code, the SQL files and the tests are on the branch. No SQL was run, nothing was deployed. Details, test results and the order of your steps: `STEP0_REPORT.md`.

## Step 1. Test bench as a gate

- Move the offline runner into the release check. It is ready: 440 causes and the bug cases already run through the real `index.ts`.
- Add an agronomist-reviewed expected answer to each case. Today "right" means "linked in the database".
- Add the test sets of `TARGET_DESIGN.md` section 6.
- Done when: one command gives a pass or fail table per crop, language and question kind.

## Step 2. New path, crop problems only

- Build the ten steps in `ai-agriculture-chat/brain/`, behind a setting. It is off for everyone.
- Card tick, typed text and photo enter by the same door.
- Database additions, as SQL files for you: sign strength per cause, problem ledger, decision record, gap list, first-aid text. Nothing is deleted.
- Done when: safety set has 0 failures and no crop scores lower than today.

## Step 3. Compare, then switch on

- New path runs in silence beside the old one for test accounts. Its decision is saved and not shown.
- An agronomist reviews the differences.
- Switch on for test accounts, then wheat, then sugarcane. One setting switches back.
- Done when: a full week with no safety failure and no repeated question on the switched crop.

## Step 4. Other question kinds

1. Fertiliser, water, weeds, sowing, harvest, from schedule rules.
2. Market price, from the price table you already fill.
3. Greeting, unclear and off-topic: short honest reply.
4. Schemes and insurance only when an approved table exists. Until then: an honest "not available yet", and the gap is saved.
5. Several questions in one message.

## Step 5. Photo, then voice

- Photo signs enter the ledger and the farmer confirms them.
- Voice one language at a time, after a test with real farm speech.

## Step 6. Remove the old code

- Only after every crop is on the new path, and only with your written approval.
- 14,503 lines of `orchestrator.ts` and most of the older helpers would go. I will list each file first.

## Data work, beside steps 0 to 5

| Order | Crop | First job |
|---|---|---|
| 1 | Sugarcane | Termite rule after day 45, heat stress rule. Second signs. Treatment links (15 of 55 done) |
| 2 | Wheat | Clean the contradicting nitrogen and waterlogging rows. Second signs. Harvest rules |
| 3 | Rice | Treatment links (5 of 58 done). Second signs for 32 causes |
| 4 | Jowar | Fertiliser and sowing rules |
| 5 | Kidney bean | All causes. There are none |
| 6 | Brinjal, chickpea, then the others | Schedule rules. Second signs |

I can prepare each file with the source beside every row. An agronomist approves. You run it.

## Decisions needed from you

| # | Question | My recommendation |
|---|---|---|
| 1 | Build one new path and retire the old one step by step? | Yes |
| 2 | Do the Step 0 safety fixes first? | Yes |
| 3 | May one sign alone confirm a cause? | Only signs an expert marked as proof with an Indian source. All others need two |
| 4 | Cause not clear and no question left. What may the farmer see? | Possible cause, what to look for, photo or expert. No product and no dose, fertiliser included |
| 5 | Is an unticked card a "no"? | No. It means "not said". Only a clear denial counts |
| 6 | Who is the agronomist who approves data and expected answers? | You name the person or institute. **This decides the speed** |
| 7 | Which languages first? | Marathi, Hindi, English. Others only after sign text and tests exist |
| 8 | Market, schemes, insurance? | Connect prices. For the others, an honest "not yet" |
| 9 | Emergency text and number | An official Indian source must be approved by you before it goes live |
| 10 | Official central list of approved pesticide uses | Please download it and share it. The site refused my access (error 403) |
