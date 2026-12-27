# Pipeline map: what really happens to a farmer's message

Code read: repository head `7c4ac59`, 27 December 2026. Live version: 187, which is older. Line numbers are for the head.
`O` = `agents/orchestrator.ts` (14,503 lines). `I` = `index.ts` (5,773 lines). All other names are in `supabase/functions/ai-agriculture-chat/`.

"Seen live" means a log line or stored reply shows it. "Offline" means it was run through the real `index.ts` with exported tables. "Code" means read only.

## 1. Four ways in

| Way | Route | State today |
|---|---|---|
| Typed | App -> `ai-agriculture-chat` with land id and language. The server reads farm data itself | Works. Almost all live messages are Marathi |
| Card tick | App sends text `label [obs_keys:code]` -> O 1840-1981 reads the codes | Works for normal cards. Numbered reminder cards crash (bug B9) |
| Photo | Camera -> upload -> vision model -> `crop_photo_diagnosis` row -> chat message with photo id -> O 2144 loads it | Never reached the brain live: 10 rows, 0 linked to a decision. The photo result is loaded and then ignored when a question is open |
| Voice | Phone's own speech engine -> text box -> farmer presses Send -> typed path | The speech confidence is ignored. No "did you say" step. `transcribe-voice` serves Community posts only |

The General tab uses another function, `ai-general-chat`. There the AI answers with documents. The decision brain is not used.

## 2. The path of a typed message today

Many gates can reply before the farmer's signs are read. Order in O:

1. Login, limits, session, settings words (I 482-960). A plain "no" can be taken as a settings tap (code).
2. Land, stage, weather, photo (O 1990-2161). **A land with no running crop crashes here** (B3).
3. Word-list router and vocabulary (O 2163-2238). English, Hindi and Marathi only.
4. Irrigation block (O 2285).
5. **Regular-expression gate** answers field facts (O 2362-2449) (B10).
6. If a card question is open: match the typed text to a card by words (O 2527-2700). **"Not" is ignored** (B2). Ten letters or fewer with no match gives the reminder (O 4059).
7. AI finds one question type (O 4150-4238). A second question is lost.
8. Gate for "no card row" (O 4240-4335), knowledge answers (4729-4948), stage gate (4950-5024), emergence gate (5029-5072), stage question (5074-5174), fixed reply for market, insurance and similar (5176-5299).
9. **Only now** the AI reads the signs (O 5729-6022), with a 4-second limit and no second model.
10. Causes scored, then `decideOutcome` says Allow or Ask.
11. Allow, or Ask with no card left, calls the same method again with card codes (O 6017), so steps 2 to 6 run twice.
12. If anything above does not return, the older pipeline runs (O 6036-12226).
13. Wrapper checks (O 1410-1655), then `index.ts` gates, card, translation, checks, save (I 1227-3606).

## 3. Who can decide or change the reply

| Place | What it does | On what evidence | Status |
|---|---|---|---|
| O 3165, 5808, 5926, 5967 | Ask | Cause scores and policy | Seen live |
| O 3339-3348 | **Turns Ask into a treatment, "likely only"** | Top cause, even with one sign | Seen live, v184 |
| O 3772 | Treatment | Rule engine over rules of all remaining causes | Seen live |
| O 3966, 4014 | "Cause known, no advice" / "no cause" | Cause scores | 4014 seen live |
| O 4059 | Reminder with numbered cards | Nothing understood | Offline |
| O 12214 -> 14184 | **Any crash -> fixed advice** | Word match on the message | Seen live, 10 stored replies |
| I 1301, 2180, 2288, 2537 | Build another question | A second reading of the tables, without the farmer's "not seen" list | 1301 seen live, v184 |
| I 1489 | Question -> "tell us what you see" with no cards | Round count | 6 of 7 stored replies of this type |
| I 1690-1810 | **Picks a rule itself** if the brain gave none | First valid rule | Code, never seen in the logs held |
| I 2237-2266 | Replaces a blocked treatment text | Gate | Seen live, v177 |
| I 2756, 2778 | "No rule" / "not understood" reply | No rule | 2756 seen live. It is an honest reply, not an override |
| I 2890-2915 | Replaces text with a template after a failed check | Word check, for example any harvest word | Seen live, v182 |
| I 2944-2990 | **Builds the card from the brain's first decision, after all gates** | Does not look at the gate result | Seen live, v177 |
| I 3157-3180 | One-card question marked as advice in the session | Card count below 2 | Seen live, v187 |

The app shows the card instead of the text (`ModernChatUI.tsx` 642). So the last builder wins, whatever the gates said.

## 4. Coverage of `orchestrator.ts`

All 14,503 lines were read, split between four readers. A few lines longer than 400 to 900 characters were cut in their view.

| Lines | Purpose | Reachable? |
|---|---|---|
| 1-1058 | Imports, constants, 12 fixed emergency codes, label translation, class | Yes |
| 1068-1682 | Default question, "no cause" reply, wrapper `orchestrate()` | Yes, every turn |
| 1686-1981 | Reset, caches, card codes, tick-all, none-of-these | Yes |
| 1990-2161 | Land, stage, weather, context, photo | Yes |
| 2163-2449 | Word router, irrigation, field-fact gate | Yes |
| 2451-4092 | Answer to an open card question | Yes, if cards are open. 2565-2571 and 2898-2928 are dead |
| 4093-4727 | Typed message: AI question type, card codes, old word-list sign reader | Yes |
| 4729-5299 | Knowledge, stage gate, emergence gate, fixed replies | By question type |
| 5301-5646 | Old extraction, 12-crop word list, photo codes | Yes. The crop list only when no crop is known |
| 5648-6022 | New brain path | Crop-problem question types with a known crop |
| 6024-7300 | Older pipeline: evidence hand-off, first cause wins | Fall-through |
| 7301-7498 | Joins a second cause engine to the first, order checks | Yes |
| 7499-7590 | First cause engine runs again and replaces the snapshot | Yes |
| 7591-7648 | Card map check (log only), "diagnosis first" text | Runs about 3 seconds, result thrown away |
| 7649-7845 | Its exit | **Dead** |
| 7857-8178 | Old "please explain" exit | Nearly dead |
| 8180-8409 | Old language step, Marathi and Hindi word check, intent lock | Yes |
| 8410-8838 | Old question builder and routing | Yes |
| 8839-8939 | AI answers directly | **Dead** (its test always says no). One changed line would let the AI decide. Remove it |
| 8940-9201 | Farm data and canonical state | Yes |
| 9202-9371 | "8 mandatory gates" | Mostly log only. Only the crop check can stop a turn |
| 9372-9424 | Third cause engine | Sometimes |
| 9425-9794 | Load rules, filter, run rule engine | Yes |
| 9795-10030 | Rules by stage and age, 17 context block rules | Yes |
| 10031-10100 | Copy rule ids into the snapshot | Yes |
| 10101-10518 | End of the older cause step, scientific gate, gap router | Yes, seen in v182 and v185 |
| 10522-10968 | Older symbolic reasoner | Reachable by code, not in the logs held |
| 10974-11162 | Older question and photo exits | Yes |
| 11164-11442 | Rule engine, recovery of a main rule | Yes, 24 December turns |
| 11444-12226 | Immediate decision, safety, wording, save, last catch | The catch is used. The safety and wording tags appear in 0 of 851 audit rows |
| 12227-14160 | Helpers: farm state, soil, NDVI, rule-engine inputs | Mostly yes |
| 14084-14503 | Crash reply, unused weather-history helper | Crash reply yes. 14251 is dead |

## 5. Exits of the big method (O 1686-12226)

The earlier audit counted 44 exits, 17 of them questions. A script in this audit finds 41 typed returns and 17 questions. Throws and helper returns explain the difference, so 44 is not confirmed exactly. The point stands: more than forty exits.

| Line | Reply | Decided by | Can later code change it? |
|---|---|---|---|
| 2285 | Irrigation answer | Words and soil | Yes, `index.ts` |
| 2393 | Field fact | Regular expression | Yes |
| 3165, 3268 | Question | Causes | Yes: round limit, one-card change |
| 3772 | Treatment | Rules of the remaining causes | Yes: gates change the text but not the card |
| 3896, 4018 | Decision with no farmer text | Default | Yes: general text fills it |
| 3966, 4014 | Honest reply | Causes | 4014 loses its photo card in the session |
| 4059 | Reminder | Default | Yes |
| ~4289 | Question in English, no cards | Default | Yes |
| 4804, 4864 | Knowledge gap / knowledge answer | AI question type and tables | Yes |
| 5004, 5050 | Wrong stage / not yet emerged | Table row | Yes |
| 5156 | "What is the stage?" in English, no cards | Default | Yes |
| 5192, 5253 | "Give more details" | Nobody | Translation only |
| 5808, 5926, 5967 | Question | Signs, causes, policy | Yes |
| 6017 | Whatever the second pass returns | Causes. Ask can be overruled | Yes |
| 7789, 8869 | Question / direct AI answer | Dead | - |
| 8118 | "Please explain" question | Default words | Yes |
| 9236 | Missing crop question | Crop check | Yes |
| 10865, 10918 | Diagnosis / "which one" question | Older reasoner, fixed 0.15 gap | Yes |
| 11016, 11123, 11141, 11770, 11874 | Question or photo request | Older controller, or first ten rules of the crop | Yes |
| 11517, 11537, 11577 | Escalation, blocked, advice | Older rule engine and safety | Yes |
| 11638, 11669 | No decision / photo | Default | Yes |
| 11934, 11955, 11975 | Escalation or blocked | Word list and safety tables | Yes |
| 12191 | Main advice | Older rule engine | Yes |
| 12214 -> 14200 | Fixed advice after a crash | Words | Translation only |

## 6. Coverage of `index.ts`

All 5,773 lines were read by one reader. Lines longer than 400 to 600 characters were cut in view.

| Lines | Purpose |
|---|---|
| 1-480 | Set-up, 5-second duplicate check, trace, audit safety net |
| 482-484 | Training-data marking **before login check** (code) |
| 486-960 | Login, limits, quota, session, last 6 messages, settings words |
| 1017-1207 | Proactive alert, worded by AI from what the app sends. Never seen in the logs |
| 1213-1625 | Calls the brain, second question builder, ledger reset, round limit |
| 1627-1960 | Rule filter and "recovery" of a main rule |
| 1960-2622 | Gate, rescue, wording, translation |
| 2624-3105 | Dose check, validation, fallback, card, save |
| 3108-3675 | Reply object, one-card change, session, end log, errors |
| 3680-5615 | Translation and checking helpers, reply builders. 4982, 5017 and 5133 have no caller |
| 5630-5773 | English quick replies, training handler |

HTTP exits: 200 normal (3606), settings taps (897, 932), alert (1173); 400 bad or empty body; 403 identity; 429 rate, duplicate and quota; 500 in English (658, 3645).

## 7. Farm data: what is read and what is lost

| Data | State today |
|---|---|
| Stage | Always the calendar guess, confidence 0.50. The heat-unit check never runs (upper-case and lower-case crop code differ). The photo check has no settings row |
| Weather now and forecast | OpenWeather and Tomorrow.io, fresh. The card path does not read it |
| Daily temperature history | **Not only the two approved providers**: 1,213 rows from Open-Meteo, 990 rows with made-up minimum and maximum, 98 observed. One wheat frost check reads this table |
| Soil | 24 lands: an undated row with empty N, P, K hides the dated one, and still counts as a soil test |
| Satellite | Fixed limits in code differ from the limits in `system_config` |
| Work already done | Not read. The brain can repeat a dose already given |
| Season, soil, irrigation, climate and variety limits on rules | Stored, never read. 366 rules name a season |
| Lands without a running season | 26 of 35. Crop names there are labels such as "Jowar (Sorghum)", which match no code |

## 8. Speed

From 25 live turns with an end log: middle value 19.9 seconds, slowest tenth above 30.7 seconds. The stored `response_time_ms` says 12.4 seconds for the same turns, so any report built on it is too good.

## 9. Turn-by-turn list, 22 to 27 December

T is the number of the question in time order (1 to 104). Seconds are the end-log time where it exists, else the stored time. All on one wheat land sown 30 November unless noted. Verdicts are one AI reviewer's judgement.

| T | Version | Day, stage | Seconds | Question | Reply | Verdict |
|---|---|---|---|---|---|---|
| 63 | 177 | 22 cri | 26.8 | leaves turning yellow | lower / upper / stunted? | CORRECT q. |
| 64 | 177 | 22 | 9.2 | card: upper yellow + stunted | "keep watching, tell us what you see"; S advice only in side card, English | NO ANSWER |
| 65 | 177 | 22 | 14.2 | lower leaves yellow, drying | asks lower or upper | REPEATED |
| 66 | 177 | 22 | 6.0 | card: lower leaf | "tell us what you see" | NO ANSWER |
| 67 | 177 | 22 | 10.7 | irrigate now? | irrigate in 1-2 days, also "no work today" | PARTLY |
| 68 | 177 | 23 | 25.8 | same | same | PARTLY |
| 69 | 177 | 6 germination | 18.3 | wheat leaves yellow (English) | lower/upper card, in Marathi | PARTLY |
| 70 | 177 | brinjal ~46 | 24.8 | leaves yellow | wilt, little leaf, stem canker; no yellowing option | IRRELEVANT |
| 71 | 178 | 23 | 33.8 | irrigate now? | as T67 | PARTLY |
| 72 | 179 | 23 | 23.7 | lower leaves yellow, drying | asks lower/upper | REPEATED |
| 73,74 | 180 | 23 | 23.0, 20.4 | same | same | REPEATED x2 |
| 75,77,79 | 181 | 23 | 22.8, 36.6, 24.2 | same | same | REPEATED x3 |
| 76,78,80 | 181 | 23 | 6.9, 23.6, 8.5 | card: stunted pale tillers | "tell us what you see" | NO ANSWER x3 |
| 81 | 182 | 25 tillering | 24.8 | lower yellow + stunted pale | 8 disease cards, no nitrogen | IRRELEVANT |
| 82 | 182 | 25 | 22.7 | card: stripes, foot rot, dark stem pustules | yellow rust, fungicide + dose | UNSAFE |
| 83 | 182 | 25 | 18.2 | first irrigation when? | right core, contradicts itself | PARTLY |
| 84 | 183 | 26 | 14.7 | lower yellow | asks upper / stunted | PARTLY |
| 85 | 184 | 26 | 16.7 | lower yellow | waterlogging? early drying? | CORRECT q. |
| 86 | 184 | 26 | 7.7 | card | asks upper / stunted | PARTLY |
| 87 | 184 | 26 | 30.7 | card: stunted | "cause: second N dose", wait to 40-45 DAS | WRONG |
| 88 | 184 | 26 | 29.2 | lower yellow | offers the sign just typed | REPEATED |
| 89 | 184 | 26 | 18.2 | card: lower yellow | same schedule rule; lists "upper", never reported | WRONG |
| 90 | 185 | 26 | 32.8 | lower yellow | offers the sign just typed | REPEATED |
| 91 | 185 | 26 | 21.5 | card: drying, stunted, lower | N deficiency; check 21-day urea; dose or 3% spray | PARTLY (best) |
| 92,93 | 186 | 26 | 14.6, 9.5 | yellow stripes; then card | 9-12 cards incl. aphid, armyworm, shootfly | IRRELEVANT x2 |
| 94 | 186 | 26 | 17.0 | none of these | "tell us what you see" | NO ANSWER |
| 95 | 186 | 26 | 19.2 | yellow stripes | scored 0.75, below 0.8: full list | REPEATED |
| 96,97 | 186 | 26 | 12.3, 8.2 | stripes; card | same long list | IRRELEVANT x2 |
| 98 | 186 | 26 | 13.5 | none of these | same cards again | REPEATED |
| 99 | 186 | 26 | 19.9 | none of these | "tell us what you see" | NO ANSWER |
| 100,102 | 187 | 27 | 20.7, 19.3 | yellow stripes | grey-tan spots? yellow between veins? | CORRECT q. x2 |
| 101,103 | 187 | 27 | 12.3, 7.6 | card: between veins | "yellow powder on hands?" | IRRELEVANT x2 |
| 104 | 187 | 27 | 12.2 | yes, powder | no cause matches, send photo | NO ANSWER |
