# Archived change log — `supabase/functions/ai-agriculture-chat/decision/decision-policy.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
// 2026-12-26 (2) — A decisive sign: when the top cause is matched on a sign that the graph marks as identifying it alone
//   (hypothesis_conditions.is_discriminator), one sign is enough (setting allow_on_decisive_sign, on when absent).
// 2026-12-26 — New. The single place that says when the Decision Brain may answer and when it must ask.
//   Owner's design, steps 4 and 7: with enough evidence the brain goes on to the validated recommendation
//   (ALLOW); without it the brain asks the farmer for the sign that separates the remaining causes (ASK).
//   BLOCK stays with the safety, regulatory and rule gates that already exist.
//   Every number is a setting in system_config (key `decision_policy`); the values below are only what the
//   code uses when that row is absent. Nothing here names a crop, a sign, a cause or a language.
//   Pure functions: no database, no model, no clock.

```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 92, above: `export function decideOutcome(candidates: ReadonlyArray<DecisionCandidate>, policy: DecisionPolicy): BrainDeci`

```text
/**
 * The decision for one set of surviving causes, already sorted or not.
 * ALLOW: the top cause is confident enough, far enough ahead, and matched on enough signs.
 * ASK: anything else — the caller asks for the sign that separates the remaining causes.
 */
```
