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

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `observationCandidateCodes?: ReadonlyArray<string> | null;`:

```text
  // 2026-08-12 — codes the F4 OBS_TO_HYP_GAP hard-router computed via
  // getObservationsForIntent (IOM). Previously stashed on the orchestrator as
  // write-only __observationCandidateCodes and never rendered (candidate_options=9
  // → options=0 dead end). Threaded here so the rescue renders them when the
  // hypothesis-graph path yields 0 options.
```

In-code note that stood above `perceivedObservationCodes?: ReadonlyArray<string> | null;`:

```text
  // RC-1 (2026-07-26) — codes the perception layer grounded this turn but the
```

In-code note that stood above `cultivation_method?: string | null;`:

```text
  // 2026-08-04 — lane/context threading for the applicability gate.
```

In-code note that stood above `const routerCodes = (ctx.observationCandidateCodes ?? [])`:

```text
    // 2026-08-12 — FIX (candidate_options=N → options=0 dead end). When the
    // hypothesis-graph path yields nothing (F4 OBS_TO_HYP_GAP: confirmed obs
    // has no hypothesis edge), render the router's IOM candidate codes instead
    // of returning []. Fail-closed: only ever ADDS options where there were 0.
```

In-code note that stood above `async function renderObservationCodeOptions(`:

```text
// 2026-08-12 — Render a fixed list of observation codes into farmer-facing
// options. Mirrors loadIntentGroupOptions exactly (same tables, same
// farmer-lang→en labels, [OBS_LABEL_MISSING] drop, label dedupe, photo option)
// — only the code source differs: the F4 router's IOM candidates.
```

In-code note that stood above `async function loadIntentGroups(`:

```text
// Track A (2026-07-27) — `clarification_fallback_questions` retired.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 655, above: `const knowledge = response?.decision_output?.knowledge_result;`

```text
    // Knowledge replies contain facts, not treatment actions. Their DB provider
    // may legitimately return a short crop-master label; length is not evidence
    // of an empty answer. Require the provider result as well as its source tag
    // so an arbitrary message cannot bypass the decision contract.
```

### Line 626, above: `console.error(`

```text
      // No confirmed observations AND no options loadable — contract leak.
      // Log loudly (greppable), then try the DB rescue and fall back to a true
      // escalation instead of failing the whole farmer request with HTTP 500.
```

### Line 122, above: `async function loadCropCauseSigns(ctx: ObservationContractContext): Promise<Set<string> | null> {`

```text
// 2026-12-16 — Signs a fallback card may carry for this crop: OBSERVATION condition codes of the
// crop's active causes (hypothesis_master.crop_group = crop or 'all', or empty — the same test as the
// builder's stage recovery), skipping a cause whose required STAGE condition rejects the current stage
// (the graph's REQUIRED_STAGE_FAILED gate). Returns null when the crop is unknown, so callers keep their
// old behaviour; an empty set means this crop has no such sign and the fallback offers no card.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 340, above: `const cropSigns = await loadCropCauseSigns(ctx);`

```text
    // 2026-12-16 — read only the signs of this crop's active causes (see loadCropCauseSigns); the
    // whole observation_master is read only when the crop is unknown.
```

### Line 162, above: `function fallbackCardInStageScope(`

```text
// 2026-12-20 — Card stage scope for the fallbacks: true when the card stays. Same switch and same test as
// the hypothesis-graph cards (see observationStageScopeDrop in the builder).
```
