# Archived change log — `supabase/functions/ai-agriculture-chat/agents/stated-sign-grounder.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
// 2026-12-26 (2) — Type contract only: the AI registry client is read once and checked before the model call, so a
//   missing credential returns the same ran=false empty result the step already returns when it cannot run.
// 2026-12-26 — New. Sign understanding for the neuro-symbolic decision brain graph (owner's design, step 2).
//   The language model reads the farmer's own message, in the farmer's own language, and says which of the
//   crop's signs the farmer is describing. It understands by MEANING: there is no word list, no translation
//   step and no word-by-word matching anywhere in this file.
//   What keeps it honest is symbolic and comes from the database:
//     - the model may answer only with codes from the crop's own sign list (observation_master rows that the
//       crop's causes use); any other code is discarded;
//     - each answer carries the model's confidence; the Decision Brain's policy (system_config
//       `decision_policy`) turns it into evidence, a confirm question to the farmer, or nothing;
//     - a sign the farmer says is NOT present is returned separately, so it can remove causes.
//   The model never names a cause, a product or a number.
//   Live case behind this file (wheat, 23 and 25 Dec 2026): the farmer wrote the signs in the question, the
//   brain kept only the question type, counted zero signs and showed cards for unrelated causes.
//   No crop, sign, stage or language is named here. The sign list and its texts come from hypothesis_master,
//   hypothesis_conditions, observation_master and observation_translations; the model from AI registry
//   task `brain.nlu`.

```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 187, above: `export async function understandStatedSigns(input: UnderstandSignsInput): Promise<SignUnderstanding> {`

```text
/**
 * The signs the farmer's message states, may mean, or denies — by meaning, from the crop's own sign list.
 * Never throws: when the step cannot run the result has ran=false and empty lists, and the brain asks as before.
 */
```

### Line 42, above: `export function sortUnderstoodSigns(`

```text
/**
 * Symbolic side of the step. Pure: no database, no model.
 * Keeps only codes from the database list, clamps the confidence, and sorts each sign into its band by policy.
 * A sign both stated and denied in one answer is treated as unsure and goes to the confirm list.
 */
```
