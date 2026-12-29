# Archived change log — `supabase/functions/ai-agriculture-chat/decision/emergence-gate.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
 *   2026-12-21 UTC — Initial (approved by the owner 2026-12-21: "no leaf questions before the
 *     earliest Indian emergence day"). A farmer's symptom question (yellow leaves, spots, wilting …)
 *     on a field whose crop cannot have come up yet gets a short explanation instead of plant
 *     observation cards. Example that started it: wheat sown 3 days earlier was shown lower-leaf
 *     and upper-leaf yellowing cards.
 *
 * WHAT DECIDES (all from the database, nothing agronomic in this file)
 *   1. system_config `emergence_gate` (JSON). Missing or `enabled` not true → the gate is off.
 *        {
 *          "enabled":             true,
 *          "clarification_modes": ["SYMPTOM_DRIVEN", ...],   observation_intent_master.clarification_mode
 *                                                            values the gate applies to
 *          "exempt_intents":      ["EMERGENCE_FAILURE", ...], intents that make sense before emergence
 *                                                            (seed, soil, water, weeds, animals …)
 *          "param_statuses":      ["reviewed", "approved"]    germination_gate_params.verification_status
 *                                                            values whose days may be used
 *        }
 *   2. public.check_germination_gate(land) — the same function the proactive germination question uses:
 *      the land's crop (crop-context authority), the sowing anchor date and whether emergence is already
 *      recorded (farmer confirmation or an applied observation transition).
 *   3. germination_gate_params.question_prompt_min_day for the crop (soil texture of the land first,
 *      then 'any'): the earliest day after sowing on which the crop can be up, from published Indian
 *      sources (source_id). Read whether or not is_enabled is set: is_enabled switches on the stage hold
 *      in resolve_crop_phenology and the proactive question; the published earliest day is a fact either
 *      way.
 *
 * THE GATE APPLIES ONLY WHEN ALL OF THESE HOLD
 *   - the turn's intent has a clarification_mode in the list and is not exempt;
 *   - the land has a crop, an unambiguous sowing anchor, and emergence is not recorded
 *     (gate state is neither 'confirmed' nor 'failure_suspected');
 *   - a usable earliest day exists for the crop, and the whole days since the anchor are below it.
 *   Anything missing, unreadable or failing → the gate does not apply and the turn runs exactly as before.
 *
 * TEXT
 *   The farmer text comes from system_config `emergence_pending_<lang>` (fallback `emergence_pending_en`).
 *   Placeholders: {crop} (crops table display name for the language), {sow_date} (DD-MM-YYYY), {das},
 *   {min_day}. No template → the gate does not apply (no text is ever written in code).
 * ═══════════════════════════════════════════════════════════════════════════
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 54, above: `export function intentOutsideGate(`

```text
/**
 * Pure decision on already-read data. Exported for tests.
 * `gate` is the JSON returned by check_germination_gate; `params` are germination_gate_params rows
 * for the crop.
 */
/** Why the turn's intent is outside the gate, or null when the gate may apply to it. Exported for tests. */
```
