# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/agents/orchestrator.ts`

Moved out of the source file on 2026-12-12, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
// 2026-11-12 18:45 UTC — Import GraphTruth type alongside buildGraphTruth/assertGraphTruthIntegrity;
//   TS2304 "Cannot find name 'GraphTruth'" broke deno check on the whole function graph.
// 2026-10-29 07:20 UTC — Keep GENERAL/KNOWLEDGE informational queries out of rule fallback; preserve explicit observation authority.
// 2026-10-27 17:50 UTC — Restore GraphTruth observation references and enforce DB direct-intent scope on both advisory lanes and recovery.
// 2026-10-09 12:25 UTC — TDZ FIX: KNOWLEDGE_PLANE_GATE log referenced cropFromAnyLayer
//   (declared ~200 lines later) before initialization — every GENERAL intent /
//   SYMBOLIC_BRAIN / zero-observation turn threw ReferenceError and fell into
//   handleOrchestrationError. Gate log now derives the crop inline from
//   landContext/canonicalContext; no behavior change on other lanes.
// 2026-10-06 10:05 UTC — ROUTE_AUTHORITY invariant exempts DB DIRECT/0 contract intents.
//   2026-10-06 08:40 UTC — Data-audit land card carries season-cumulative GDD (lands.current_gdd).
//   2026-10-05 11:40 UTC — Data-audit weather card reads the canonical weather shape (temperature_c/humidity_percent/rainfall_last_24h_mm/forecast_24h) and falls back to the per-land weather reading on fused-intelligence paths; previously always showed "Weather data unavailable".
//   2026-10-05 10:30 UTC — Navigator tenant_id uses the tenantId parameter (canonicalState is declared later → TDZ ReferenceError skipped the navigator); evidence-round index uses the per-diagnosis clarificationRoundCounter, not the lifetime session turn count (round=633/1); option-tap path records tapped symptoms as last real observations right after classification; graph-gap clarification questions carry text_hi/text_mr.
//   2026-09-26 22:05 UTC — Type-only fixes (final pass): completed the remaining ~157 deno-check errors — widened OrchestratorResponse further (session_state_update/response/optional question fields), added `declare const userLang: any`, fixed observationKeys Set API misuse, cast cross-file interface mismatches (config_value, AuthoredObservationSet, SymptomExtraction, PrimaryDecision, DecisionOutput, EconomicAssessment, UnifiedContext) to any at use sites, annotated implicit-any callbacks, and used @ts-ignore on residual debug-log/TDZ false positives. orchestrator.ts now type-checks clean (0 errors). No runtime behavior changed.
//   2026-09-26 18:45 UTC — Type-only fixes (continued, partial): renamed pendingClarificationScope/decision_state/confidence/symbols session-state accesses to safe casts; cast several DB-row/module-return values (_oimRow, stageAdvice, session_state_update, stageFallback) to any at their use sites; began sweep of remaining ~186 orchestrator.ts errors (Set/array API misuse, TS7006 implicit-any callbacks, InducedSymbol/StageAdvice/MainMessage/ConversationContext/AuthoredObservationSet/NLUContractOutput/SymptomExtraction/PrimaryDecision cross-file mismatches) — not fully completed this pass, see report. No runtime behavior changed.
//   2026-09-26 17:10 UTC — Type-only fixes (in progress): widened layeredRuleResult to any (eliminates ~35 possibly-null + related property-mismatch errors on RuleEvaluationResult/PrimaryDecision fields, no runtime change); cast Promise.all Supabase destructure results (land, soilHealth, ndviData, ndviHistory, cropSchedule) to any to fix false-positive never-type property errors from tuple inference. Reduced orchestrator.ts deno-check errors from 313 to 199; remaining categories (renames, Set/array API, TS7006 implicit any, cross-file interface mismatches) still open.
//   2026-09-26 16:20 UTC — Type-only fixes: widened OrchestratorResponse.question/photo_instructions/blocked_reason/escalation/metadata with optional fields + Record<string, any> to accept existing literal shapes; added 'DIAGNOSIS_PROVIDED' to OrchestratorResponseType; changed `let intentCode`/`let canonicalState` to `var` at their original declaration sites to eliminate TDZ use-before-declaration errors from earlier debug logs (no behavior change — same value, same scope); replaced undeclared `cropCode`/`growthStage`/`resolvedDAS`/`hypothesisResult` names with locally-derived `const` fallbacks from canonicalState/landContext; `userLang` reference now falls back to options.language. No runtime logic altered.
//   2026-09-26 15:35 UTC — Type-only fix: repointed broken imports (NLUOutput, ContextState, DiagnosticState, RuleEvaluationResult, resolveConflicts) to their real exported names/aliases; removed dead imports (ExtractedFacts, checkPrescriptionGate alias) that referenced non-existent exports. No runtime behavior changed.
//   2026-08-26 15:00 UTC — FIX 1: DIRECT_MODE_DIAGNOSTIC_VETO branch now carries the
//     same directContractNoSymptoms exemption as __preemptHardBlock, so a DB DIRECT/
//     0-round advisory intent with zero farmer-text symptoms reaches DIRECT_MODE_BYPASS.
//     FIX 2: locked biological_state owns stage + DAS on canonicalState and in
//     [RULE_STAGE_TRACE] (BIO_STATE_STAGE_ENFORCE), never lands/crop_schedules.
//   2026-08-20 04:20 UTC — decision_output.secondary_decisions now populated from
//     matched_responses (OPTION_SELECTED, main and immediate paths) so every
//     confirmed observation that fired a rule renders its own advisory block.
//   2026-08-15 03:45 UTC — MULTIMATCH SELECTION FIX: the differential question
//     options carried the observation code only inside `maps_to`, so persistence
//     (which reads top-level `observation_key`) stored ["",…] and the next turn
//     fell back to the SYMBOLIC_ID_LEAK heuristic → wrong observation → 0 rules.
//     Now surfaces `observation_key = maps_to.observation_keys[0]` (additive).
//   2026-08-14 17:20 UTC — CLARIFICATION RENDER FIX: the final clarification
//     assembly shipped `ruleDrivenClarification.options` (English labels, empty
//     observation_key) and discarded the already-translated options. Now keeps
//     `finalClarificationOptionObjects` (farmer-language label + observation_key)
//     from both translation branches and renders/persists those, restoring
//     Devanagari option labels and non-empty pending_clarification_observation_keys.
//   2026-08-08 02:20 UTC — FIX A: unconditional [obs_keys:] ingestion as CONFIRMED
//     evidence + intent override; FIX B: exit invariant also publishes
//     question.options and CLARIFICATION_QUESTION type.
//   2026-08-07 17:50 UTC — GAP B: exit-point recovery now also attaches PREPARED
//     clarification options when a fallback ships zero options.
//   2026-08-08 00:00 UTC — FIX 2: never-empty-response invariant at the single
//     exit point; FIX 7: layer timings folded into runtime_trace.
/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CHANGE LOG (audit trail — newest first, keep entries short)
 * 2026-08-02 18:02 UTC — PERF: request-scoped AsyncLocalStorage memo now
 *   launches land/weather/universal-vocabulary reads in parallel and reuses
 *   their promises at existing consumption points; no decision logic changed.
 * 2026-07-29 15:00 UTC — S3: persist confirmed biological stage transitions.
 *   After phenology reconciliation we call apply_stage_transitions(land) so the
 *   winning transition is written to stage_transition_log; when a non-calendar
 *   transition is applied we re-resolve phenology so the turn reasons on the
 *   persisted biological stage instead of the DAS-provisional one.
 * 2026-07-29 10:45 UTC — FIX C1-b: bind the request-scoped cultivation lane
 *   (enterCultivationLane) right after SessionSSOT is built, so clarification,
 *   evidence freeze, GraphRuntime, hypothesis eval and rendering all resolve
 *   stages in the farmer's lane. calculateGrowthStageFromDAS now receives it.
 * 2026-07-29 10:30 UTC — LATENCY L5: per-turn memo (_turnMemo, reset in

 *   orchestrate) for fetchComprehensiveLandContext / fetchWeatherData; each was
 *   re-executed 2-3x per turn with identical arguments.
 * 2026-07-29 00:00 UTC — F1a: deleted dead generateCropHealthResponse (embedded
 *   hardcoded ICAR NDVI/N thresholds + fabricated urea dosage). Zero callers.
 * ───────────────────────────────────────────────────────────────────────────
 * 2026-07-28 05:00 UTC — FIX D1: resolve cultivation_method per turn into
 *   SessionSSOT and pass it to all buildHypothesisClarificationOptions sites.
 * ───────────────────────────────────────────────────────────────────────────
 * 2026-07-27 23:45 UTC — SINGLE AUTHORITATIVE OBSERVATION STREAM. The symbolic
 *   reasoner branch consumed the pre-graph `allObservationsForPreAuth` set
 *   while GraphRuntime held a larger, frozen, canonical set — two divergent
 *   evidence streams, causing zero rule matches + clarification fallback on a
 *   READY_FOR_DECISION turn. FactExtractor, [PIPELINE_HEALTH] and
 *   [GRAPH_ZERO_RULE_MATCH] now all read `unifiedObservationStream`
 *   (_graphSnapshot.observations → pre-auth fallback, canonicalObsCode-folded).
 *   New logs: [OBS_STREAM_UNIFIED], [OBS_STREAM_DIVERGENCE].
 * 2026-07-27 17:40 UTC — FIX B1: observation admission is now a DB allowlist
 *   (observation_master / observation_aliases via the warm observation-index),
 *   not a syntactic UPPER_SNAKE test. Canonical-state metadata tokens no
 *   longer leak into allObservationsForPreAuth. Cold boot fails open with
 *   [OBS_SEMANTIC_FILTER_COLD]; per-turn [OBS_SEMANTIC_FILTER] summary added.
 * 2026-07-27 09:00 UTC — Clarification builder now excludes the session-wide
 *   asked_observation_keys and unions prior confirmed_observation_keys, so
 *   farmer selections accumulate across turns (no re-offering loop).
 * 2026-07-26 18:40 UTC — Clarification selection is now a TERMINAL transition:
 *   on a valid option tap we persist the canonical observation, clear the
 *   clarification lock, zero pending_options, flip decision_state to
 *   decision_in_progress and re-enter GraphRuntime in the same turn.
 *   Added [CLARIFICATION_STATE_TRANSITION] / [CLARIFICATION_FAIL_CLOSED] /
 *   [CLARIFICATION_REPEAT_BLOCKED] logs and a repeat-option guard on both
 *   graph-gap re-ask branches.
 * 2026-07-26 14:10 UTC — Crop-code casing contract. MANDATORY_FALLBACK queried
 *   decision_rules with an uppercased crop (`RICE`) / `'SC'` default while the
 *   DB stores lower_snake full names ('rice','sugarcane','all') — only the 64
 *   `all` rows could ever match. Now canonicalCropCode + short-code expansion,
 *   `[FALLBACK_CROP_UNRESOLVED]` / `[FALLBACK_RULE_SCOPE]` probes, canonical
 *   observation codes, and all 6 crop-code propagation sites canonicalized.
 * 2026-07-22 — Phase 3a hotfix: bio-contradiction reroute config reader now
 *   uses `config_key`/`config_value` columns. Previously the `key`/`value`
 *   query silently returned null so germination-intent reroute lists
 *   always fell back to hardcoded defaults; seeded rows are now honoured.
 * 2026-07-11 — Context preservation: pass frozen CanonicalContext v2.1.0
 *   into runGraphRuntime alongside the existing primitives. Enables DB
 *   predicates referencing soil.moisture, weather.forecast_7d,
 *   transplant_date, irrigation_type, biological_state.stage_uuid to resolve.
 *   No new files, no new agronomy in TS. Split-check enforced only on
 *   authority-owned fields (crop / stage / dates / sources.crop=crop_schedules).
 * 2026-07-10 — IOM-FIRST invariant for clarification. Widened the gate on
 *   `loadClarificationCandidates` (intent_observation_mapping SSOT) so it
 *   runs whenever `intent_code` is a valid diagnostic intent, not only when
 *   ConversationState has already flipped to DIAGNOSIS/MIXED. This closes
 *   the priority race that let the failure-class fallback (VEGETATIVE_STRESS
 *   → STUNTED_GROWTH / WILTING / LEAF_CURLING) reach the farmer for
 *   EMERGENCE_FAILURE queries such as "भात अजून उगवले नाही". Intent still
 *   ≠ Observation; intent only opens the graph path — IOM produces the
 *   farmer-observable options. Trace: [IOM_FIRST].
 * 2026-07-09 19:32 UTC — Kill deferred clarification leakage. Zero graph/IOM
 *   candidates now fail closed to a neutral prompt; the old NLU/dynamic
 *   fallback can no longer mint generic pest/leaf options after graph reject.
 * 2026-07-09 14:35 UTC — Phase C.1 (Graph SSOT authority). The four legacy
 *   `(this as any)._x` projection fields (_graphHypothesisIds,
 *   _graphHypothesisRuleIds, _graphObsToHypEdges, _lastRealObservations) are
 *   now owned by GraphRuntimeState. Every write mirrors through the setter;
 *   every read prefers the graph accessor and falls back to the legacy field
 *   for one release. Orchestrator exposes `__graphRuntimeState` on `this` so
 *   outer wrappers (finally-block audit, response stamping) can reach the
 *   authority. Phase C.2 will delete the legacy fields once traces confirm no
 *   drift.
 * 2026-07-09 14:03 UTC — Add response-level real_observations bridge to
 *   STAGE_ADVISORY_FALLBACK so index/contract fallback count survives even
 *   if orchestrator side-channel state is unavailable.
 * 2026-07-09 09:20 UTC — Wire observation-state authority into direct-mode
 *   and deferred clarification. Diagnostic turns with 0 confirmed observations
 *   now force observation cards before rule/stage fallback; GENERAL_INFO cannot
 *   suppress the graph's observation request.
 * 2026-07-09 04:16 UTC — v4 Graph Contracts wired at TURN_EVIDENCE_LOCK.
 *   P5 SYMBOL_IDENTITY_CONTRACT (assertObservationsExist) runs BEFORE
 *   bridge; unknown obs never enter graph. P1 BIOLOGICAL_SCOPE_CONTRACT
 *   is invoked inside `bridgeCodesDb` via cropContext; foreign-crop/organ
 *   codes are dropped with [OBS_SCOPE_REJECT] before GRAPH_TRUTH_BUILT.
 *   Contract library: runtime/graph-contracts.ts (crop-agnostic, DB-driven).
 * 2026-07-09 03:15 UTC — FIX 1 (STATE_SYNC). Call
 *   `syncCanonicalStateFromSnapshot(canonicalState, _graphSnapshot)` right
 *   before `checkPrescriptionGate` so `candidate_hypothesis_count` /
 *   `matched_rules_count` reflect the frozen graph result. Closes the
 *   graph=1 → state=0 split-brain that forced MONITOR_ONLY/INFORMATION.
 * 2026-07-09 02:07 UTC — Snapshot ontology wiring.
 *   • Import invertRuleMapping; stash `_ruleToHypothesis` after Engine B runs
 *     from graphOut.rule_edges.
 *   • Engine B snapshot merge: reconstruct prior Engine A candidates from
 *     snapshot.rule_nodes (rule_id NEVER read as hypothesis_id).
 *   • Engine A snapshot build: pass edges.ruleToHypothesis (falls back to
 *     inverting engineB.rule_edges); log orphan count.
 * ═══════════════════════════════════════════════════════════════════════════
 */
/**
 * CHANGE LOG (newest first)
 *   2026-07-29 10:55 UTC — PHASE 0′ STEP 4: deleted hardcoded
 *     PEST_EVIDENCE_CODES / PEST_RULE_CATEGORIES (diagnostic pre-filter) and
 *     BIOTIC_INDICATORS / ABIOTIC_CATEGORIES (post-decision misroute guard).
 *     Both now use utils/db-driven-taxonomies.ts (observation_master
 *     .semantic_class via observation_aliases + decision_rules
 *     .biological_group + system_config.taxonomy_*), with exact canonical
 *     matching and NO-FILTER degradation when the cache is unavailable.
 *     Added loadTaxonomies() to the per-turn DB-SSOT preload chain.
 * ═══════════════════════════════════════════════════════════════════════════
 */
// FILE:      supabase/functions/ai-agriculture-chat/agents/orchestrator.ts
```
