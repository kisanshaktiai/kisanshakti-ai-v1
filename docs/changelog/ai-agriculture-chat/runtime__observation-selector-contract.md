# Archived change log — `supabase/functions/ai-agriculture-chat/runtime/observation-selector-contract.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
 * 2026-12-22 UTC — Fallback cards obey the plant-part gate (decision/plant-part-gate.ts), as the
 *   hypothesis-graph cards do: with system_config.plant_part_gate.enabled true, the router fallback and the
 *   intent-group fallback drop a card whose observation_master.visible_plant_part does not exist on the crop
 *   at the current stage, logged [OBS_PLANT_PART_DROPPED]. Switch off or anything unknown: unchanged.
 * 2026-12-20 UTC — Fallback cards obey the card stage scope. When system_config.clarification_stage_scope is 1,
 *   the router fallback and the intent-group fallback drop a card whose observation_master.applies_to_stages
 *   names stages of this crop and not the current one — the builder's own test (observationStageScopeDrop),
 *   logged [OBS_STAGE_SCOPE_DROPPED] site=fallback. Switch off, unknown stage or crop, or an empty scope:
 *   unchanged. Before, only the hypothesis-graph cards read the scope (a wheat field at crown root
 *   initiation was offered a grain-stage card).
 * 2026-12-16 UTC — Fallback cards are bound to the field's crop. When the hypothesis graph gives no card,
 *   the router fallback and the intent-group fallback offer only a sign that is an OBSERVATION condition
 *   of an active cause of this crop (hypothesis_master.crop_group, as the builder's stage recovery reads it)
 *   whose required STAGE condition, if any, admits the current stage. Before, the intent-group fallback read
 *   observation_master for every crop (a brinjal fruit-drop question got rice emergence cards) and the router
 *   fallback rendered card-table codes that lead to no cause. Unknown crop: unchanged. No such sign: no card.
 * 2026-12-03 18:19 UTC — Preserve nonempty DB knowledge replies regardless of length; rescue or escalate empty decisions instead of throwing HTTP 500.
 * 2026-09-26 18:20 UTC — Empty CLARIFICATION options with zero confirmed observations no longer throw (HTTP 500); logs the violation, tries DB rescue, then true escalation.
 * 2026-09-26 21:40 UTC — Type-only fix: literal 'hypothesis_graph' in graphOptions map now uses `as const` so it matches ObservationOption.source's string-literal type instead of widening to `string`.
 * 2026-07-27 — Track A: retired clarification_fallback_questions; rescue path
 *   now reads observation_intent_master.allowed_observation_groups →
 *   observation_master → observation_translations, with a label-collision guard.
 * 2026-07-26 18:20 UTC — Fallback questions never fall back to the raw code as
 *   a farmer label (dropped + [OBS_LABEL_MISSING]); DB-sourced photo option is
 *   appended to rescued option lists.
 * 2026-07-26 12:00 UTC — R3a: hydrate crop/stage/DAS/intent/language from the
 *   canonical SessionSSOT (response.metadata.session_ssot or orchestrator
 *   state) before any contract check; SSOT_LOCK_LOST now only fires on a real
 *   upstream lock loss. SessionSSOT is forwarded to the clarification builder.
 * 2026-07-26 00:00 UTC — Q1/Q2: SSOT-lock invariant on the degrade path plus a
 *   two-stage DB rescue (hypothesis-graph options → intent-group observations)
 *   before any DIAGNOSTIC_ESCALATION degrade. Escalation is now last resort only.
 * 2026-07-09 13:58 UTC — Derive confirmed observations from response metadata
 *   before enforcing empty DECISION_PROVIDED/CLARIFICATION contracts, and pass
 *   those confirmed codes into the hypothesis clarification builder.
```
