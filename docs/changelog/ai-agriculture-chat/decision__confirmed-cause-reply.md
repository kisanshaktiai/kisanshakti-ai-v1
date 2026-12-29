# Archived change log — `supabase/functions/ai-agriculture-chat/decision/confirmed-cause-reply.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
 * 2026-12-22 UTC — New. CONFIRMED CAUSE, NO ADVICE reply.
 *
 * When the farmer's own signs confirm a cause (unique winning hypothesis, no required sign missing) and no
 * rule linked to that cause applies at the field's stage, the brain says so: it names the cause and states
 * that it holds no verified advice for it at this stage. Before, the turn fell through to a card that asked
 * the farmer again what he sees (live 2026-12-22 trace_mxz0geof_u3aj7q).
 *
 * Everything is data:
 *   - the sentence        system_config  confirmed_cause_no_advice_<lang>  (fallback _en);
 *                         placeholders {cause} {crop} {das};
 *   - the cause's name    hypothesis_master.cause_name_<lang>  (fallback cause_name_en);
 *   - the crop's name     crops master via utils/crop-names-cache.
 * No sentence in the database for the language or for English, no cause name, or any error → null, and the
 * caller keeps its previous behaviour. Nothing is invented here and no advice is given.
```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

```text
 * 2026-12-27 UTC — buildNoCauseFoundReply: the honest reply when the farmer's signs lead to no cause the graph
 *   holds for this crop, stage and region and nothing more can be asked. Sentence from system_config
 *   no_cause_found_reply_<lang> (fallback _en), placeholders {signs} {crop}; sign wording from the database.
```

## Entries moved on 2026-12-29

```text
 * 2026-12-27 UTC — STEP 0 SAFETY FIXES (docs/decision-brain/audit-v2/PLAN.md). Also builds the likely-cause reply (textBase); new loadCauseName.
 * 2026-12-27 UTC — buildNoCauseFoundReply: the honest reply when the farmer's signs lead to no cause the graph
 *   holds for this crop, stage and region and nothing more can be asked. Sentence from system_config
 *   no_cause_found_reply_<lang> (fallback _en), placeholders {signs} {crop}; sign wording from the database.
```
