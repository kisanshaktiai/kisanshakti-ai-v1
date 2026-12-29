# Archived change log — `supabase/functions/ai-agriculture-chat/decision/hypothesis-graph-evaluator.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
 * 2026-12-26 UTC (3) — each cause reports decisive_matches: its matched signs whose condition row is marked is_discriminator.
 * 2026-12-26 UTC — (1) Denied signs: `denied_observation_codes` (signs the farmer said are not present). A cause all of
 *   whose required signs are denied is eliminated REQUIRED_SIGN_DENIED. (2) The score weights 0.6 / 0.3 / 0.1 that
 *   were typed in the formula are read from system_config `hypothesis_score_weights` (same values when the row is absent).
 * 2026-12-26 UTC — REGION applicability rows are now checked: when a cause has a REGION row and the caller's context
 *   carries no `region`, the land's region is read from v_land_region by the land id (decision/land-environment.ts
 *   withLandRegion). No caller passed a region before, so the gate always skipped REGION. Unknown land or region: skipped.
 * 2026-12-16 UTC — Land weather and soil (decision brain item 3). A WEATHER / SOIL condition in the structured form
 *   of decision/land-environment.ts is checked against the land's own daily weather and soil (land id from
 *   canonical_context). role rule_out that fails with complete data eliminates the cause as ENV_RULED_OUT (an agronomic
 *   contradiction, like the stage gate); role rank moves confidence by system_config hypothesis_environment_rank_weight
 *   (default 0.05) per row, capped at hypothesis_environment_rank_cap (default 0.15) — graph math, not agronomy. Rows in
 *   any other form are ignored as before; missing data is skipped. The land id is part of the memo key. Each candidate
 *   carries `environment` (checks, no_data fields) for the answer's missing-data note.
 * 2026-12-22 UTC — each candidate carries candidate_treatment_rule_ids: the rules its hypothesis_rule_mapping rows
 *   mark link_role = 'treatment' (the rule is the corrective action for this cause). Read by the rule evaluator
 *   for a farmer-confirmed cause. A missing column or no marked row gives an empty list (previous behaviour).
 * 2026-12-12 07:30 UTC — each candidate carries candidate_rule_link_priority (rule_id → hypothesis_rule_mapping.priority) when system_config.hypothesis_rule_link_order is 1; with no row it stays empty (previous behaviour). Live trace 2026-12-12 01:53 UTC (brinjal weed).
 * 2026-12-11 09:30 UTC — The required-evidence share of a hypothesis that has NO required sign is read from system_config.hypothesis_no_required_sign_share (0..1); with no row it stays 1, the value this file used before. Graph math, not agronomy.
 * 2026-10-05 10:30 UTC — LATENCY: condition codes for ALL anchor hypotheses resolved in ONE buildCanonicalCodeMap call before the loop (was one DB round-trip per hypothesis).
 * 2026-09-26 21:25 UTC — Type-only fix: cast the deduped hypothesis_id array to string[] (Set<unknown> spread otherwise widens to unknown[]); no runtime change.
 * 2026-09-26 00:00 UTC — Type fix: cropHypIds narrowing via resolvedCropHypIds local (fixes possibly-null TS18047); Set unpack typed as string[] (no runtime change)
 * 2026-09-03 — S1 biological stage gate now eliminates ONLY when the failing
 *   STAGE condition has is_required=true (stagePassRaw.required_fail); a
 *   non-required STAGE mismatch is logged [HYP_STAGE_SOFT] and flows to the
 *   existing soft-penalty path. Honours hypothesis_conditions.is_required.
 * 2026-08-19 09:10 UTC — FIX 3: queryAnchorHypotheses() is crop-scoped at the
 *   source (hypothesis_master.crop_code IN crop/all/universal) — stops wheat &
 *   sugarcane hypotheses anchoring on a rice field via generic keys.
 * 2026-07-29 10:30 UTC — LATENCY L2: evaluateHypothesisGraph memoized (20s TTL)
 *   on (crop, group, stage, das, obs-set, stage-conf). One traversal per turn
 *   shared by orchestrator / clarification builder / seed expander. Callers get
 *   a cloned envelope; rejections are never cached.
```


## Additional older header block

Archived 2026-12-26; no code changed.

```text
/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CHANGE LOG (audit trail — newest first, keep entries short)
 * ───────────────────────────────────────────────────────────────────────────
 * 2026-07-28 UTC — S2 (Step 3): generic applicability gate. Reads
 *   hypothesis_conditions rows of types CULTIVATION_METHOD, SEASON,
 *   CLIMATE_ZONE, WATER_REGIME, SOIL_TEXTURE, REGION, VARIETY_TYPE
 *   from the DB (governed by hypothesis_master.applicability jsonb via
 *   the sync_hypothesis_applicability trigger). Eliminates hypotheses
 *   whose applicability contradicts the current biological context.
 *   Crop-agnostic, dimension-extensible, safe on unknown context.
 *   Emits [HYP_APPLICABILITY_GATE] for observability.
 * 2026-07-27 UTC — Loop fix: (a) is_required=true STAGE conditions now demand
 *   an EXACT stage match; `crop_stage_graph` adjacency no longer satisfies
 *   them (transplanting-only hypotheses were surviving at tillering).
 *   (b) New rule/stage coherence invariant `[HYP_RULE_STAGE_INCOHERENT]`
 *   drops survivors whose every mapped rule is scoped out of the current
 *   stage / crop-age, via DB-only `queryRuleStageScope`.
 * 2026-07-25 UTC — Batch A / P2: added `structured_gap_reason` to
 *   GraphHypothesisResult (NO_OBSERVATION_EVIDENCE | NO_DISCOVERY_SEEDS |
 *   NO_STAGE_VALID_HYPOTHESES | PARTIAL_MATCH_ONLY | ALL_ELIMINATED) plus a
 *   `[GRAPH_STRUCTURED_GAP]` trace. Additive only — no scoring or
 *   elimination behaviour changed.
 * 2026-07-11 UTC — v5-P8: STAGE hard-gate is now confidence-aware.
 *   `GraphHypothesisInput.predicted_stage_confidence` (0..1) is compared to
 *   a runtime graph threshold (`system_config.bio_stage_hard_gate_threshold`
 *   with fallback constant DEFAULT_BIO_STAGE_HARD_GATE_THRESHOLD = 0.6).
 *   When confidence >= threshold the DB SSOT is honored (HARD elimination
 *   on `is_required=true` STAGE mismatch). When confidence < threshold the
 *   stage gate downgrades to a SOFT penalty (STAGE_CONTEXT_CONFLICT warning)
 *   so hypotheses can survive when the field twin contradicts the calendar.
 *   Threshold is graph math, not agronomy.
 * 2026-07-11 UTC — Additive: GraphHypothesisInput accepts optional
 *   `canonical_context`. Stored on the evaluation context so DB rule
 *   predicates that reference field-twin fields can resolve. No logic change.
 * 2026-07-09 02:07 UTC — Expose `rule_edges` (Map<hypothesis_id, rule_id[]>)
 *   on evaluator return value so the orchestrator can invert it into
 *   `edges.ruleToHypothesis` for the pure graph-snapshot builder. No logic
 *   change; additive field only.
 * ═══════════════════════════════════════════════════════════════════════════
 */
```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

```text
 * 2026-12-27 UTC (3) — WEATHER rows with window "since_sowing" (land-environment.ts): the land read covers the crop's
 *   life so far and the crop age is passed to the check.
 * 2026-12-27 UTC (2) — (a) STAGE rows: a cause with more than one STAGE row was judged by the first failing row,
 *   so a non-required row placed before a required row hid the required one (live data: a wheat cause that needs
 *   flowering stayed alive at seedling and tillering and was removed only at jointing). Every row is now checked and
 *   a failed required row decides. (b) A failed DAS_RANGE row marked is_required removes the cause when
 *   system_config hypothesis_required_das_gate is 1 (crop age comes from the sowing date); with no row it only lowers
 *   the cause, as before.
 * 2026-12-27 UTC — (1) ABSENT SIGNS COUNT. A sign of a cause that the farmer said is not there lowers that cause by
 *   system_config hypothesis_score_weights.denied × (weight of its denied signs ÷ weight of all its signs). With no
 *   `denied` value the score is as before. (2) DECISIVE-SIGN GUARD, system_config `decisive_sign_guard`
 *   {shared_sign_not_decisive, all_decisive_min_signs}: a matched sign marked is_discriminator does not count as
 *   decisive when another surviving cause of the same evaluation also has that sign, or when every sign of the cause
 *   (at least all_decisive_min_signs of them) is marked is_discriminator — a marking on every sign separates nothing.
 *   With no row the marking is used as before. Graph facts only; no agronomic value is read or changed.
```

In-code note that stood above `const ok = compatibility.unknown ||`:

```text
    // FIX (2026-07-27): `crop_stage_graph` edges are ADJACENCY, not identity.
```

In-code note that stood above `if (r.is_required === true) {`:

```text
      // FIX (2026-07-08): Honor DB SSOT — is_required=true STAGE mismatch
      // is a HARD elimination, not a soft penalty. See hypothesis_conditions.
```

In-code note that stood above `return { pass: false, reason: failReason, required_fail: r.is_required === true };`:

```text
      // FIX (2026-07-08): Hard-eliminate on is_required=true DAS_RANGE fail.
```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `interface ApplicabilityDimension {`:

```text
// S2 (2026-07-28) — GENERIC APPLICABILITY GATE
```

In-code note that stood above `const GRAPH_MEMO_TTL_MS = 20_000;`:

```text
// LATENCY BATCH L2 (2026-07-29): single graph traversal per turn.
```

In-code note that stood above `const applicability = APPLICABILITY_DIMENSIONS`:

```text
  // 2026-07-30 — the S2 applicability gate reads these fields off
  // canonical_context, so they MUST be part of the cache identity. Without them
  // a DSR farmer could inherit a transplanted-rice farmer's eliminated set.
```

In-code note that stood above `const _applicabilityGate = checkApplicabilityConditions(conds, applicabilityContext);`:

```text
    // ── S2 — APPLICABILITY GATE (2026-07-28) ──────────────────────────────
```

In-code note that stood above `{`:

```text
  // ── RULE/STAGE COHERENCE INVARIANT (2026-07-27) ─────────────────────────
```

In-code note that stood above `const CONTRADICTION_PREFIXES = ['IMPOSSIBLE_CROP', 'APPLICABILITY_MISMATCH', 'ENV_RULED_OUT'];`:

```text
  // S2 (2026-07-28): applicability mismatch is a true agronomic contradiction —
```

In-code note that stood above `let cropHypIds: string[] | null = null;`:

```text
    // SURGICAL FIX 3 (2026-08-19) — crop scoping at the SOURCE.
    // Previously every OBSERVATION condition row (565+) was scanned, so a
    // generic key like `leaf_yellowing` anchored wheat/sugarcane hypotheses on
    // a rice field. Restrict to the crop's own hypotheses (+ universal ones)
    // inside the query itself.
```

## Entries moved on 2026-12-29

```text
 * 2026-12-28 UTC — (1) COUNTER-EVIDENCE: rows of hypothesis_contradictions lower a cause and it cannot be confirmed
 *   (counter-evidence.ts). (2) A CAUSE IS NOT DELETED BECAUSE ITS RULE IS FOR ANOTHER STAGE. When its rules do not fit
 *   today it stays when no other cause is left, or when it explains more of the farmer's signs than every other cause.
 *   Unless its own stage or age row fits today, it is lowered (hypothesis_score_weights.rule_scope) and not confirmed.
 * 2026-12-27 UTC (3) — WEATHER rows with window "since_sowing" (land-environment.ts): the land read covers the crop's
 *   life so far and the crop age is passed to the check.
 * 2026-12-27 UTC (2) — (a) STAGE rows: a cause with more than one STAGE row was judged by the first failing row,
 *   so a non-required row placed before a required row hid the required one (live data: a wheat cause that needs
 *   flowering stayed alive at seedling and tillering and was removed only at jointing). Every row is now checked and
 *   a failed required row decides. (b) A failed DAS_RANGE row marked is_required removes the cause when
 *   system_config hypothesis_required_das_gate is 1 (crop age comes from the sowing date); with no row it only lowers
 *   the cause, as before.
 * 2026-12-27 UTC — (1) ABSENT SIGNS COUNT. A sign of a cause that the farmer said is not there lowers that cause by
 *   system_config hypothesis_score_weights.denied × (weight of its denied signs ÷ weight of all its signs). With no
 *   `denied` value the score is as before. (2) DECISIVE-SIGN GUARD, system_config `decisive_sign_guard`
 *   {shared_sign_not_decisive, all_decisive_min_signs}: a matched sign marked is_discriminator does not count as
 *   decisive when another surviving cause of the same evaluation also has that sign, or when every sign of the cause
 *   (at least all_decisive_min_signs of them) is marked is_discriminator — a marking on every sign separates nothing.
 *   With no row the marking is used as before. Graph facts only; no agronomic value is read or changed.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 570, above: `const _biologicallyImpossible =`

```text
    // 2026-09-03 — S1 must honour hypothesis_conditions.is_required. A STAGE
    // row with is_required=false is a soft preference (penalty later), not a
    // biological impossibility. Live: HYP_RICE_N_DEFICIT_001 (STAGE
    // is_required=false, {tillering,panicle_initiation}) was hard-eliminated
    // at booting, so N deficiency could never be offered for a yellow crop.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 413, above: `const _scoreWeightsRow = getConfigJson<Record<string, unknown>>('hypothesis_score_weights', {});`

```text
  // 2026-12-26 — score weights from system_config `hypothesis_score_weights`; the fallbacks are the values that
  // were typed in the formula before (required 0.6, supporting 0.3, negative 0.1).
```
