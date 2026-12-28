# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/decision/hypothesis-clarification-builder.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-07-28 05:00 UTC — FIX D1: accept `cultivation_method` (SessionSSOT
 *   authority), log [CULTIVATION_LANE], and thread the lane into
 *   evaluateHypothesisGraph + stagesEquivalent for lane-correct options.
 * 2026-07-27 — Track B/D invariants: [CLARIFICATION_LABEL_COLLISION] drops a
 *   second option whose farmer label is textually identical to one already on
 *   the card; [HYPOTHESIS_UNDISCRIMINABLE] logs candidate hypotheses that
 *   contributed no UI-eligible discriminator.
 * 2026-07-26 18:20 UTC — Clarification UX batch: (a) farmer labels are now
 *   strictly DB-sourced (translation[lang] → translation[en] → description);
 *   an option with no text is DROPPED and logged [OBS_LABEL_MISSING] instead of
 *   rendering a raw observation_code. (b) Added [OBS_LABEL_SOURCE] trace.
 *   (c) Added DB-sourced photo option (`photo_upload`, text from
 *   system_config.clarification_photo_option_<lang>) appended last on every
 *   clarification card. (d) Added [CLARIFICATION_REPEAT_VIOLATION] invariant.
 *   (e) Translation lookup is now case-insensitive.
 * 2026-07-26 17:05 UTC — RC-1: IOM demoted from exclusive allowlist to weight.

 *   Seed is now UNION(confirmed, perceived, IOM-ranked); added [IOM_WEIGHT]
 *   trace and the [IOM_OBS_SUPPRESSION] invariant. Fixes the log-99
 *   rice/tillering/DAS-48 collapse to `rice_lodging`.
 * 2026-07-26 14:10 UTC — S3: added CLARIFICATION_DIVERSITY_VIOLATION invariant +
 *   diversity=<emitted>/<candidates> in the structured trace.
 * 2026-07-26 12:00 UTC — R3b: accept optional `session_ssot` and use it as the
 *   primary crop/stage/DAS/language source (explicit args first, land_context
 *   last), so the builder can never silently reason on a partial context.
 * 2026-07-22 — Phase 3a hotfix: system_config tunable loader now queries
 *   `config_key` / `config_value` (the real column names). Previously the
 *   `key`/`value` query silently returned zero rows, so every seeded
 *   `clarification_*` tunable fell back to the TS default. With this fix the
 *   Phase 3a rows land in the reasoner as intended.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Hypothesis-first clarification builder.
 *
 * IOM is used only as a discovery seed. Farmer UI options are emitted only
 * after traversing hypothesis_conditions and hypothesis_master for the locked
 * crop/stage/DAS context.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-26 UTC (2) — a "none of these" card (system_config clarification_none_option_<lang>) is added before the photo card when
 *   the farmer has already given at least one sign; loadSignLabels returns the database wording of given signs.
 * 2026-12-26 UTC — confirm_first_observations (signs to confirm are offered first) and denied_observations (never offered
 *   again, passed to the graph).
 * 2026-12-26 UTC — the applicability gate at the card surface reads the land's region for REGION rows (withLandRegion).
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/decision__hypothesis-clarification-builder.md; no code changed.
 * ───────────────────────────────────────────────────────────────────────────
 * 2026-12-22 UTC — Plant-part gate (decision/plant-part-gate.ts): when system_config.plant_part_gate.enabled
 *   is true, a card whose observation_master.visible_plant_part does not exist on the crop at the current
 *   stage (crop_stage_plant_part) is not offered, logged [OBS_PLANT_PART_DROPPED] site=graph. Switch off,
 *   no part on the sign or an unclassified stage: unchanged.
 * 2026-12-20 UTC — The stage-scope test of a card is one exported function (observationStageScopeDrop) and
 *   readTunables is exported, so the observation-selector fallbacks apply the same test under the same
 *   system_config switch. No behaviour change here.
 * 2026-12-16 UTC — Land weather and soil (decision brain item 3): after the applicability gate, each cause's
 *   structured WEATHER / SOIL rows (decision/land-environment.ts) are checked against the land's own weather
 *   and soil. A rule_out row that fails with complete data drops the cause ([HYP_CLARIFICATION_ENV_RULED_OUT]);
 *   rank rows move a card's aggregate_score by the best shift among its causes (system_config
 *   hypothesis_environment_rank_weight / _cap, defaults 0.05 / 0.15). The land id (and only the land id) is
 *   passed to the resolver and the seed graph so they apply the same check. Rows in any other form are ignored,
 *   so nothing changes until sourced rows exist. ENV_RULED_OUT joins CONTRADICTION_PREFIXES.
 * 2026-12-16 UTC — extractObservationCodes is exported so the observation-selector fallbacks read a
 *   cause's sign codes exactly as this builder does. No behaviour change here.
 * 2026-12-11 09:30 UTC — STAGE SCOPE (off unless system_config.clarification_stage_scope
 *   is 1): a card whose observation_master.applies_to_stages names stages of this crop
 *   (crop_stage_master) and does not include the current stage is not offered; logs
 *   [OBS_STAGE_SCOPE_DROPPED]. Unknown stage, unknown crop or a scope that names no
 *   stage of this crop never drops a card. Kept off by default because the stage scope
 *   stored today is not yet checked against published sources.
```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

In-code note that stood above `cultivation_method?: string | null;`:

```text
  // FIX D1 (2026-07-28) — per-request cultivation lane (e.g. 'direct_seeded',
```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `perceived_observations?: ReadonlyArray<unknown>;`:

```text
  // RC-1 (2026-07-26) — observations the perception layer grounded THIS turn
```

In-code note that stood above `canonical_context?: any;`:

```text
  /** 2026-08-01 — canonical field-twin used by the generic applicability gate. */
```

In-code note that stood above `const { data } = await supabase`:

```text
    // P3a hotfix (2026-07-22): system_config columns are `config_key`/`config_value`,
```

In-code note that stood above `const cultivationMethod =`:

```text
  // 2026-08-01 — explicit lane precedence chain (NO module-scope state).
```

In-code note that stood above `const perceivedIn = Array.isArray((input as any).perceived_observations)`:

```text
  // RC-1 (2026-07-26) — IOM IS A WEIGHT, NEVER A FILTER.
```

In-code note that stood above `if (hypothesisIds.length === 0 && crop && stage) {`:

```text
  // Step 4 (2026-07-26) — STAGE-SCOPED DIFFERENTIAL RECOVERY.
```

In-code note that stood above `const condsByHyp = new Map<string, ConditionRow[]>();`:

```text
  // 2026-08-01 — GENERIC APPLICABILITY GATE at the clarification surface.
  // Same DB-driven gate the main graph runs; reuses the rows already in memory.
```

In-code note that stood above `const emittedLabels = new Map<string, string>(); // normalized label → owning code`:

```text
  // Track D (2026-07-27) — one card must never carry two identical labels.
```

In-code note that stood above `const undiscriminable = hypothesisIds.filter((h) => !optionsByHypothesis[h]);`:

```text
  // Track B step 4 (2026-07-27) — a candidate hypothesis that contributed no
  // UI-eligible option can never be confirmed or ruled out in the field.
```
