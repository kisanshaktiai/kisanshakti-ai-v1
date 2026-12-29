# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/agents/clarification-strategy.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-07-11 UTC — v4-P5: `useHypothesisFallback` no longer emits hardcoded
 *   observation options from `getFailureClassFallbackOptions`. Zero DB
 *   candidates → returns `source: 'WAITING_FOR_OBSERVATION'` with empty
 *   options; OBS_GATE drives ASK-clarification anchored on farmer text.
 *   Applies to all crops / stages / intents — kills the rice
 *   STUNTED_GROWTH/WILTING/LEAF_CURLING regression at the source.
 * 2026-07-11 UTC — Accept optional frozen `canonical_context` on
 *   RuleDrivenClarificationInput and forward it into runGraphRuntime so DB
 *   predicates referencing the field-twin (soil moisture, weather forecast,
 *   transplant_date, irrigation_type, biological_state) can resolve during
 *   hypothesis pre-evaluation. Additive; no logic change.
 * 2026-07-09 19:38 UTC — Type-shape repair only. Stage lock now initializes
 * required observation audit arrays; fallback option ID derives from
 * observation_key; WEED_COMPETITION question added for exhaustive union.
 * ═══════════════════════════════════════════════════════════════════════════
 * HYPOTHESIS-FIRST CLARIFICATION STRATEGY (v4.0.0)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * PURPOSE:
 * Source clarification options strictly from stage-scoped symbolic rule
 * hypotheses instead of generic symptom buckets.
 *
 * ARCHITECTURE:
 * 1. HYPOTHESIS-FIRST: Pre-evaluate rules to build candidate hypothesis set
 * 2. RULE-DRIVEN: Options sourced ONLY from candidate rules' observable_characteristics
 * 3. DIFFERENTIATION: Rank by power to distinguish between hypotheses
 * 4. STAGE-LOCKED: Enforce stage compatibility on all options
 * 5. NON-GENERIC: Block generic output when crop/stage/candidates exist
 *
 * RULES:
 * 1. Stage-Locked: Once crop stage is derived, lock it for entire turn
 * 2. Trigger Rule: If crop+stage known but symptoms partial → clarify BEFORE rules
 * 3. HYPOTHESIS-FIRST: Pre-evaluate rules before generating options
 * 4. Rule-Driven: Options ONLY from candidate hypotheses' observable_characteristics
 * 5. Confidence Timing: Final confidence computed AFTER clarification response
 * 6. Canonical Rebuild: After clarification → map to symbols → re-run brain
 * 7. Decision Gate: Clarification + rule match → MUST return recommendation
 * 8. STAGE COMPATIBLE: All options must be valid for locked growth stage
 * 9. NON-GENERIC: Never show generic symptom options when candidates exist
 *
 * FAILURE CLASSES:
 * - ESTABLISHMENT_FAILURE: Plant death, gaps, poor emergence (NO leaf options)
 * - VEGETATIVE_STRESS: Growth issues during vegetative stage
 * - PEST_DAMAGE: Visible insect/pest activity
 * - DISEASE_SYMPTOM: Fungal, bacterial, viral symptoms
 * - NUTRIENT_DEFICIENCY: Nutrient-related visual symptoms
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/agents__clarification-strategy.md; no code changed.
 *
 * ═══════════════════════════════════════════════════════════════════════════
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 352, above: `known_observations: current_symptoms,`

```text
    // current_symptoms is the farmer-confirmed evidence already accumulated by this turn.
    // Keep the explicit provenance field populated so the graph runtime cannot
    // silently reinterpret candidate observations as evidence.
```
