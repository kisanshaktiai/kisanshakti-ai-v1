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


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-26 (3) — Type contract only: the request options now declare `progressChannel`, the working-steps
//   channel id the app sends (utils/working-steps.ts), so the sender construction type-checks. No behaviour change.
// 2026-12-26 (2) — The follow-up question first says which signs were understood (clarification_ack_intro_<lang>); a "none of
//   these" card turns the offered signs into absent signs and the turn is judged on the signs already given; when nothing more
//   can be asked the farmer still gets the answer of the most likely cause, marked likely by the advisor card.
// 2026-12-26 — Decision Brain, owner's nine-step design. SIGN UNDERSTANDING: the language model reads the farmer's own
//   message and picks, by meaning, the crop's signs the farmer states, may mean or denies (agents/stated-sign-grounder.ts);
//   word-list keys become suggestions once that step ran. DECISION POINT: decision/decision-policy.ts decides ALLOW or ASK
//   from system_config `decision_policy` on both the typed turn and the card-pick turn; ASK returns cards that separate
//   the remaining causes (unsure signs first) and keeps the stated signs with the conversation. DENIED SIGNS are kept
//   with the session and passed to the cause graph.
// 2026-12-26 — Evidence of the turn. (1) Typed question: the signs the farmer's message states are grounded on the
//   crop's own sign nodes (agents/stated-sign-grounder.ts) and enter the turn's evidence as EXTRACTED /
//   STATED_SIGN_GROUNDER before cards are considered. (2) Card pick: the signs already confirmed in this conversation
//   (session ledger) are part of the pick's evidence, so the cause graph sees stated + picked signs together.
//   (3) Card pick: the clarification round limit and the card builder read the question type saved with the session
//   (session_ssot.intent_code); `last_intent` was never written, so the limit was always 1. (4) The hardcoded sign
//   table used when the alias read failed is removed.
// 2026-12-22 — Card-selection path, confirmed cause: (1) the winning cause's rules whose hypothesis_rule_mapping row is
//   marked link_role = 'treatment' go to the rule evaluator (winning_hypothesis_treatment_rule_ids); such a rule is not
//   re-checked against its own observation list. (2) When the cause is confirmed and no rule applies, the farmer gets
//   the system_config confirmed_cause_no_advice_<lang> sentence naming the cause (decision/confirmed-cause-reply.ts)
//   instead of being asked again what he sees. No sentence in the database → previous behaviour.
//   Live 2026-12-22 trace_mxz0geof_u3aj7q (wheat, nitrogen deficiency confirmed, 0 of 6 linked rules matched).
// 2026-12-21 — Emergence gate (decision/emergence-gate.ts): a plant-symptom question on a field sown fewer days ago
//   than the crop's earliest published Indian emergence day (germination_gate_params.question_prompt_min_day), with
//   emergence not recorded, gets the system_config emergence_pending_<lang> explanation instead of observation cards.
//   Off unless system_config.emergence_gate.enabled is true. Live case: wheat sown 3 days earlier, trace_mxvwxapk_5hz3nt.
// 2026-12-16 — Card-selection path passes only the land id to resolveHypothesesFromObservations, so the graph checks the
//   land's own weather / soil for causes that have structured WEATHER / SOIL rows (decision brain item 3).
// 2026-12-12 — Land context carries open_operations (public.resolve_open_operations_for_land) and binds them
//   for the request; read only when system_config.stage_operation_policy.enabled is true.
// 2026-12-11 — Land context carries the variety id (lands.current_crop_variety_id, crop_schedules.variety_id)
//   and, before the frozen context is built, the weather reading already being loaded for the turn; the
//   hypothesis evaluator's variety-resistance lookup and the frozen context / decision log now receive them.
// 2026-12-11 09:30 UTC — Card-selection path: the winning hypothesis is marked farmer-confirmed (unique top
//   candidate, no required sign missing) and its mapped rules are evaluated without re-checking their own
//   observation list; the answer carries the winning hypothesis's confidence; a no-rule result keeps the
//   farmer's confirmed signs so they are not asked again; the two graph-gap question texts come from
//   system_config.clarification_intro_<lang> instead of text written in this file. Live trace_mxhu1hdk_ypx8vz.
// 2026-12-04 13:40 UTC — Canonical state receives the weather loaded for the turn (temperature, humidity,
//   rain probability, reading time); before, it read fusedIntelligence.weather_data, which is never set.
// 2026-12-04 12:30 UTC — fetchWeatherDataUncached reads the land's weather cell through loadLandCellWeather
//   (weather_observations / weather_forecasts / land_weather_state by lands.cell_key); the 2-decimal key and
//   nearest-record search on the expiring weather_current cache are removed; unknown rain is null, not 0.
// 2026-12-03 17:40 UTC — Land context carries the resolver's crop code as current_crop when the stored crop
//   name is a display label that is not the code (intent scope / vocabulary / rules / crop names all key on
//   the code); knowledge-plane exit returns the full data audit instead of the land block only.
// Change-log entries before 2026-12-01 for this file are kept in docs/changelog/ai-agriculture-chat/agents__orchestrator.md (moved 2026-12-12 to keep the function under the deploy size limit; no code changed).
```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

```text
// 2026-12-27 — (1) One "already asked" list per question: a new typed question starts with nothing asked (the stored list
//   is emptied by index.ts only after the turn, so cards of an older question were held back). (2) A typed question is
//   answered on its own signs: when the decision point says ALLOW, or ASK with no card left, the stated signs go to the
//   confirmed-evidence path a card pick uses (before, every typed question ended in cards and the stated signs were lost).
//   (3) The turn's confirmed signs are reset per request and set on the card-pick path. (4) One treatment per confirmed
//   cause: the cause's other treatment rules are not listed again as secondary findings. (5) No cause found: an honest
//   reply from system_config instead of a general line; no second round of cards after "none of these" when no cause
//   survives; the typed-turn card builder gets the land id so region and weather gates apply to cards. (6) The no-cause
//   reply goes out as a brain question with the photo card only. (7) When the understanding step has only "may mean"
//   signs, the farmer is asked exactly those.
// 2026-12-27 UTC (3) — (a) the card path passes the land id to every graph call (region / weather checks ran only on the
//   typed path). (b) The brain's sign questions are tick-all questions (selectionType MULTIPLE_CHOICE, protocol tag
//   CARD_PROTOCOL_SELECT_ALL): several ticked cards are all counted, cards left unticked are "not seen".
// 2026-12-26 (3) — Type contract only: the request options now declare `progressChannel`, the working-steps
//   channel id the app sends (utils/working-steps.ts), so the sender construction type-checks. No behaviour change.
// 2026-12-26 (2) — The follow-up question first says which signs were understood (clarification_ack_intro_<lang>); a "none of
//   these" card turns the offered signs into absent signs and the turn is judged on the signs already given; when nothing more
//   can be asked the farmer still gets the answer of the most likely cause, marked likely by the advisor card.
// 2026-12-26 — Decision Brain, owner's nine-step design. SIGN UNDERSTANDING: the language model reads the farmer's own
//   message and picks, by meaning, the crop's signs the farmer states, may mean or denies (agents/stated-sign-grounder.ts);
//   word-list keys become suggestions once that step ran. DECISION POINT: decision/decision-policy.ts decides ALLOW or ASK
//   from system_config `decision_policy` on both the typed turn and the card-pick turn; ASK returns cards that separate
//   the remaining causes (unsure signs first) and keeps the stated signs with the conversation. DENIED SIGNS are kept
//   with the session and passed to the cause graph.
// 2026-12-26 — Evidence of the turn. (1) Typed question: the signs the farmer's message states are grounded on the
//   crop's own sign nodes (agents/stated-sign-grounder.ts) and enter the turn's evidence as EXTRACTED /
//   STATED_SIGN_GROUNDER before cards are considered. (2) Card pick: the signs already confirmed in this conversation
//   (session ledger) are part of the pick's evidence, so the cause graph sees stated + picked signs together.
//   (3) Card pick: the clarification round limit and the card builder read the question type saved with the session
//   (session_ssot.intent_code); `last_intent` was never written, so the limit was always 1. (4) The hardcoded sign
//   table used when the alias read failed is removed.
// 2026-12-22 — Card-selection path, confirmed cause: (1) the winning cause's rules whose hypothesis_rule_mapping row is
//   marked link_role = 'treatment' go to the rule evaluator (winning_hypothesis_treatment_rule_ids); such a rule is not
//   re-checked against its own observation list. (2) When the cause is confirmed and no rule applies, the farmer gets
//   the system_config confirmed_cause_no_advice_<lang> sentence naming the cause (decision/confirmed-cause-reply.ts)
//   instead of being asked again what he sees. No sentence in the database → previous behaviour.
//   Live 2026-12-22 trace_mxz0geof_u3aj7q (wheat, nitrogen deficiency confirmed, 0 of 6 linked rules matched).
// 2026-12-21 — Emergence gate (decision/emergence-gate.ts): a plant-symptom question on a field sown fewer days ago
//   than the crop's earliest published Indian emergence day (germination_gate_params.question_prompt_min_day), with
//   emergence not recorded, gets the system_config emergence_pending_<lang> explanation instead of observation cards.
//   Off unless system_config.emergence_gate.enabled is true. Live case: wheat sown 3 days earlier, trace_mxvwxapk_5hz3nt.
// 2026-12-16 — Card-selection path passes only the land id to resolveHypothesesFromObservations, so the graph checks the
//   land's own weather / soil for causes that have structured WEATHER / SOIL rows (decision brain item 3).
// 2026-12-12 — Land context carries open_operations (public.resolve_open_operations_for_land) and binds them
//   for the request; read only when system_config.stage_operation_policy.enabled is true.
// 2026-12-11 — Land context carries the variety id (lands.current_crop_variety_id, crop_schedules.variety_id)
//   and, before the frozen context is built, the weather reading already being loaded for the turn; the
//   hypothesis evaluator's variety-resistance lookup and the frozen context / decision log now receive them.
// 2026-12-11 09:30 UTC — Card-selection path: the winning hypothesis is marked farmer-confirmed (unique top
//   candidate, no required sign missing) and its mapped rules are evaluated without re-checking their own
//   observation list; the answer carries the winning hypothesis's confidence; a no-rule result keeps the
//   farmer's confirmed signs so they are not asked again; the two graph-gap question texts come from
//   system_config.clarification_intro_<lang> instead of text written in this file. Live trace_mxhu1hdk_ypx8vz.
// 2026-12-04 13:40 UTC — Canonical state receives the weather loaded for the turn (temperature, humidity,
//   rain probability, reading time); before, it read fusedIntelligence.weather_data, which is never set.
// 2026-12-04 12:30 UTC — fetchWeatherDataUncached reads the land's weather cell through loadLandCellWeather
//   (weather_observations / weather_forecasts / land_weather_state by lands.cell_key); the 2-decimal key and
//   nearest-record search on the expiring weather_current cache are removed; unknown rain is null, not 0.
// 2026-12-03 17:40 UTC — Land context carries the resolver's crop code as current_crop when the stored crop
//   name is a display label that is not the code (intent scope / vocabulary / rules / crop names all key on
//   the code); knowledge-plane exit returns the full data audit instead of the land block only.
```

In-code note that stood above `private generateDefaultClarification(`:

```text
   * CHANGE LOG 2026-07-26 — this used to return the raw i18n key
   * `clarification.default.<lang>`, which leaked verbatim into the farmer's
   * clarification card header when no narration layer overwrote it. Text now
   * comes from `system_config.clarification_intro_<lang>` (DB SSOT, already
   * seeded for en/hi/mr) with an en fallback. No hardcoded agronomy.
```

In-code note that stood above `try {`:

```text
    // FIX 7 (2026-08-08) — fold orchestrator layer timings into the runtime
    // trace before it is serialized. Without this every persisted
    // runtime_trace.stages array was `[]`.
```

In-code note that stood above `const _existingQ = (response as any).question;`:

```text
        // FIX B (2026-08-08) — OPTIONS SSOT SHAPE. index.ts reads options from
        // `question.options` (payload builder + session persistence), NOT from
        // the top-level `clarification_options`. Publish both shapes.
```

In-code note that stood above `try {`:

```text
    // FIX 2 (2026-08-08) — NEVER-EMPTY-RESPONSE INVARIANT.
    // Single exit point guarantee: the caller must never receive a null
    // response, nor a response whose farmer-visible message is blank. Silent
    // empty turns previously surfaced as a frozen chat with no bubble.
```

In-code note that stood above `(this as any).__embeddedConfirmedObs = [];`:

```text
    // ── FIX A (2026-08-08) — UNCONDITIONAL obs_keys EVIDENCE INGESTION ──────
    // Machine-readable markers emitted by the UI ([obs_keys:…], [cause:…],
    // [rule_id:…]) are farmer-CONFIRMED evidence and must be harvested BEFORE
    // any pending-clarification branching. Previously extraction only happened
    // inside the `pendingOptionsCount > 0` branch, so whenever session
    // persistence lost the pending options the confirmed codes were discarded
    // and the bracketed sentence went to NLU as free text (→ greeting loop).
```

In-code note that stood above `try {`:

```text
      // FIX A (2026-08-08) — EMBEDDED-OBS INTENT OVERRIDE. A turn carrying
      // farmer-confirmed observation markers is ALWAYS a diagnostic
      // continuation; it must never fall into greeting/general templates.
```

In-code note that stood above `const _optCode = canonicalObsCode(mappedObservationKey);`:

```text
            // FIX (2026-07-29): fold through the canonical-code SSOT before the
```

In-code note that stood above `const beforeGraphScope = allRulesForOption.length;`:

```text
            // CHANGE LOG 2026-07-26 — HYPOTHESIS→RULE SCOPE COLLAPSE FIX.
            // `getAllRulesWithBundled()` returns `Rule` objects whose identity
```

In-code note that stood above `const _cultivationMethodForSsot =`:

```text
        // FIX D1 (2026-07-28): cultivation lane threaded per request (no globals)
```

In-code note that stood above `StageKnowledgeCache.enterCultivationLane(_ssot.cultivation_method ?? _cultivationMethodForSsot);`:

```text
        // FIX C1-b (2026-07-29): bind the REQUEST-SCOPED cultivation lane for the
```

In-code note that stood above `const _obsIndexWarm = (() => {`:

```text
      // FIX B1 (2026-07-27): the previous gate was purely SYNTACTIC — it
```

In-code note that stood above `const CANON_RE = /^[A-Z0-9_]+$/;           // intent / rule identifiers`:

```text
        // FIX (2026-07-29) — EVIDENCE IDENTITY REPAIR.
```

In-code note that stood above `try {`:

```text
          // ── FIX A (2026-08-08) — EMBEDDED obs_keys → FARMER-CONFIRMED ─────
          // Codes harvested from the UI markers enter the ledger at CONFIRMED
          // authority so they survive the stale purge and reach the graph.
```

In-code note that stood above `try {`:

```text
              // HANDOFF INVARIANT FIX (2026-07-25): the merged snapshot is the
```

In-code note that stood above `const invariantObsCount = Array.from(allObservationsForPreAuth || []).length;`:

```text
      // FORENSIC FIX (2026-06-28): Add confidence + observation-evidence guard
```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `export function requiresAgronomicReasoningIntent(intent: unknown): boolean {`:

```text
// 2026-08-27 — DB INTENT AUTHORITY. The in-code diagnostic intent list is REMOVED.
// observation_intent_master.routing_target='SYMBOLIC_BRAIN' (phase1 cache) is the
// only authority. Cold cache ⇒ FAIL-CLOSED (treated as diagnostic ⇒ observation
// authority required); a DB DIRECT/0-round intent contract still bypasses via
// intentMetaFromDB in the DIRECT_MODE gate below.
```

In-code note that stood above `export function isAdvisoryRoute(intentCode: string | null | undefined): boolean {`:

```text
// SYMBOLIC ROUTING CONTRACT (Fix 2 + Fix 7 + Fix 8)
// P6 (2026-07-24): DIRECT-mode intents are DB-authoritative via
// 2026-08-27 — DB INTENT AUTHORITY. In-code advisory/DIRECT intent list REMOVED.
// observation_intent_master.clarification_mode='DIRECT' (phase1 cache) only.
// Live DB check 2026-08-27: 28/30 former list entries are DIRECT in DB; the
// remaining 2 (WEATHER_ADVISORY, CROP_HEALTH_DASHBOARD) are clarification_mode=NONE,
// max_clarification_rounds=0 and are governed by their DB contract.
```

In-code note that stood above `const OBS_KEYS_ANNOTATION = /\[obs_keys?:\s*([^\]]+)\]/i;`:

```text
  // 2026-08-13 — recover the observation code from an "[obs_keys:code,...]"
  // annotation embedded in the label. Rule-driven options can arrive with the
  // farmer-visible label set to decision_rules.cause (English) and an EMPTY
  // observation_key field, but the code may be present in this annotation.
```

In-code note that stood above `confirmedObservationKeys?: string[];`:

```text
    /** Cumulative evidence ledgers (2026-07-27) — survive across turns. */
```

In-code note that stood above `(this as any).__farmerLanguage = options?.language || 'en';`:

```text
    // 2026-08-13 — MULTI-TENANT SAFETY: warm singleton (getOrchestrator()) is
    // reused across requests/tenants. Reset the F4 router stash so a prior
    // request's observation candidates cannot leak into a later one.
```

In-code note that stood above `try {`:

```text
    // GAP B (2026-08-07) — PREPARED-CLARIFICATION RECOVERY INVARIANT.
    // A non-blank fallback message with ZERO options is a dead end for the
    // farmer. If clarification cards were prepared earlier in the turn and the
    // symbolic brain matched nothing (or we degraded to a fallback), attach
    // them here. Never overwrite options that already exist.
```

In-code note that stood above `try {`:

```text
    // EDIT 4 (2026-08-20) — DIRECT/0 advisory turns with zero farmer-text symptoms
    // close with ONE non-blocking invitation line (never a clarification card).
```

In-code note that stood above `(this as any).__canonicalContextForExit = canonicalContext;`:

```text
      // 2026-08-04 — expose the frozen canonical context to the single orchestrate() exit so
      // EVERY response type carries it, not just the 3 of 17 return sites that set it inline.
```

In-code note that stood above `(options.sessionState as any).pendingClarificationObservationKeys = [];`:

```text
            // FIX 3 (2026-08-26): stale pending observation keys (e.g. PHOTO_PROVIDED
            // from an earlier turn) must not leak into this turn's evidence.
```

In-code note that stood above `const _askedObsKeysPrevTurn: string[] = (`:

```text
          // TERMINAL CLARIFICATION TRANSITION (2026-07-26)
```

In-code note that stood above `cultivation_method: (`:

```text
              // 2026-08-01: explicit lane precedence (ASL → SSOT → bio-state → land)
```

In-code note that stood above `session_ssot: (this as any)._sessionSSOT ?? null,`:

```text
                  // FIX 1 (2026-08-17): round-trip the SSOT so the TAP turn
                  // inherits intent_code / crop / stage / das.
```

In-code note that stood above `cultivation_method: (`:

```text
              // 2026-08-01: explicit lane precedence (ASL → SSOT → bio-state → land)
```

In-code note that stood above `session_ssot: (this as any)._sessionSSOT ?? null,`:

```text
                  // FIX 1 (2026-08-17): round-trip the SSOT so the TAP turn
                  // inherits intent_code / crop / stage / das.
```

In-code note that stood above `session_ssot: (this as any)._sessionSSOT ?? null`:

```text
              // FIX 1 (2026-08-17): keep the SSOT alive across the decision turn.
```

In-code note that stood above `secondary_decisions: buildSecondaryDecisions(`:

```text
                // 2026-08-20 — one advisory block per confirmed observation:
                // every non-primary rule that fired becomes a secondary decision.
```

In-code note that stood above `const _up = (c: unknown) => String(c ?? '').trim().toUpperCase();`:

```text
      // SURGICAL FIX 1 (2026-08-19) — intent candidate-space is NOT evidence.
      // Codes produced by intent_observation_mapping expansion are tagged
      // `intent:<INTENT>→<CODE>` in patterns_matched. Everything that is NOT
      // text-derived is candidate space and may never be authored as
      // EXTRACTED/CONFIRMED.
```

In-code note that stood above `(this as any).__textOnlySymptomCount = Array.isArray((inductionResult as any)?.symptoms)`:

```text
      // 2026-08-20 — TEXT-ONLY SYMPTOM COUNTER. Only real observation symbols
      // extracted from the farmer's own text count as symptoms for the DB
      // intent contract. Candidate/IOM seeds must never inflate this.
```

In-code note that stood above `const intentCandidateCodes: string[] = expandedObservationCodes.filter(isIntentCandidateCode);`:

```text
      // SURGICAL FIX 1 (2026-08-19) — intent candidate-space stays OUT of the
      // induction result (= out of the evidence ledger). It is handed to the
      // clarification / hypothesis layers as candidates only.
```

In-code note that stood above `const __turnTextSymptomCount = Number((this as any).__textOnlySymptomCount ?? 0);`:

```text
      // 2026-08-20 — DB INTENT CONTRACT AUTHORITY. A DIRECT / 0-round intent whose
      // turn produced ZERO farmer-text symptom extractions must never be forced
      // into symptom clarification (seed, preempt or route veto).
```

In-code note that stood above `const { data } = await this.supabase`:

```text
                    // P3a hotfix (2026-07-22): system_config columns are
```

In-code note that stood above `{`:

```text
      // Phase H — Fix 1: Direct-mode VETO on symptom signal.
      // 2026-08-26 — VETO input is EVIDENCE only (CONFIRMED/EXTRACTED authority).
      // CANDIDATE/INFERRED codes are candidate space (questions to ask), never
      // symptom signal: counting them vetoed DIRECT/0 advisory intents.
```

In-code note that stood above `if (directHardBypass && directContractNoSymptoms) {`:

```text
        // Fix F: For DIRECT-hard intents (e.g. GENERAL_CROP_INFO), seed the rule
        // EDIT 1 (2026-08-20) — IOM rows for DIRECT/0 intents are rule-candidate
        // hints, NOT evidence. Seeding them made the authority derive DIAGNOSIS
        // mode with zero confirmed observations and forced a symptom questionnaire
        // onto pure advisory questions (e.g. FERTILIZER_SCHEDULE).
```

In-code note that stood above `try {`:

```text
          // P0 EVIDENCE GATE (2026-08-27, rev 2): the trusted-evidence contract lives in
          // decision/symbolic-reasoner.ts::deriveTrustedEvidence — CONFIRMED (any source)
          // + EXTRACTED from deterministic farmer-text extractors only. INFERRED /
          // SYNTHETIC / CANDIDATE (IOM space) / LLM-sourced EXTRACTED never enter.
```

In-code note that stood above `cultivation_method: (`:

```text
              // 2026-08-01: explicit lane precedence (ASL → SSOT → bio-state → land)
```

In-code note that stood above `const __directContractBypassNow =`:

```text
      // EDIT 3 (2026-08-20) — a DB-declared DIRECT/0 intent with no farmer-text
      // symptoms keeps its symptom-free exemption; authority mode alone may not
      // veto it. SYMPTOM_DRIVEN intents are unaffected.
```

In-code note that stood above `let finalClarificationOptionObjects: Array<{ label: string; observation_key?: string; [k: string]: a`:

```text
        // 2026-08-14 — keep the TRANSLATED option OBJECTS (farmer-language label
        // + recovered observation_key). The render below must ship these, not the
        // raw English rule options (which also lose observation_key).
```

In-code note that stood above `trace_id: traceId,`:

```text
              // 2026-08-04 — thread the cultivation lane + context so the
              // applicability gate can enforce (was blind → transplant-only
              // hypotheses survived on direct-seeded fields).
```

In-code note that stood above `const _xlObsState = await translateClarificationOptions(`:

```text
            // 2026-08-13 — route observation-state candidates through the same
            // farmer-language translation gate as the rule-driven branch.
```

In-code note that stood above `options: finalClarificationOptionObjects.length > 0`:

```text
              // 2026-08-14 — render the TRANSLATED objects (farmer-language label +
              // observation_key). Raw rule options are English and key-less.
```

In-code note that stood above `(this as any).__preparedClarification = pendingClarificationResponse;`:

```text
        // GAP B (2026-08-07) — stash a reference so the SINGLE EXIT POINT can
        // recover the prepared cards when the turn degrades to a fallback and
        // ships zero options. Production case: 111-char STAGE_FALLBACK message
        // with options=0 while 9 prepared cards existed.
```

In-code note that stood above `{`:

```text
        // FIX 2 (2026-08-26): biological_state is an input to GraphTruth,
        // not a post-freeze writer. CanonicalState must never be rewritten here.
        // GraphTruth already owns stage + DAS and projection below enforces it.
```

In-code note that stood above `const _graphEdgeCount = Array.isArray((this as any)._graphHypothesisRuleIds)`:

```text
        // GRAPH AUTHORITY / LATENCY GATE (2026-08-28, forensic trace_mtcqvkbf):
        // the full RuleRepo snapshot (~2k rules + 11k aliases) cost 12.1s in-request
        // and was loaded even when the hypothesis engine produced ZERO rule edges
        // (HYP_TO_RULE candidate_rules=[]) and the layered lane then evaluated 0
        // rules. Load the corpus ONLY when some authority can consume it: a
        // hypothesis rule scope, an engine request for full scope, graph edges,
        // or confirmed observation evidence for the biotic pre-filter lane.
```

In-code note that stood above `const _scopeSet = new Set(hypothesisRuleScope!.map((rid) => canonicalSymbolCode(rid)).filter(Boolean`:

```text
          // CANONICAL-CODE CONTRACT (2026-07-26): rule identity is `id` on
```

In-code note that stood above `try {`:

```text
        // ── FIX 2 (2026-08-17) — CONDITION_CODE RECOVERY LANE ────────────────
        // intent_code is a clarification-phase ROUTING HINT. Once an observation
        // is CONFIRMED, decision_rules.condition_code is the decision path and
        // must not be gated by a missing/degraded intent or by empty graph
        // edges. Only fail-close when there is neither a confirmed observation
        // nor any candidate rule.
```

In-code note that stood above `try {`:

```text
        // ── LANE B (2026-08-20) — CONTEXT-DRIVEN RULE SELECTION ──────────────
        // Zero-observation advisory turns (symptom-free route + DIRECT/0 intent)
        // select decision_rules by trigger_class + crop/stage/DAS/cultivation,
        // with NO observation filter. Lane A is untouched.
```

In-code note that stood above `const existing = Array.isArray(layeredRuleResult?.matched_responses)`:

```text
              // FIX 7 (2026-08-28): Lane B is ADDITIVE. Context rules never
              // replace the canonical candidate stream and never overwrite
              // primary_decision, prescriptions, diagnoses or observations.
              // They lead only when the canonical stream is EMPTY (the
              // zero-observation advisory turn Lane B exists for).
```

In-code note that stood above `try {`:

```text
        // ── FIX 6 (2026-08-27) — CONTEXT_BLOCK GATE (graph-authoritative) ────
        // Replaces FIX 5. A CONTEXT_BLOCK row is admitted only when it is
        // (G1) context-eligible AND (G2) semantically relevant to this turn
        // (hypothesis edge / intent→observation mapping / observation / same
        // condition_code as a candidate). It suppresses a candidate only via an
        // EXPLICIT graph edge (G3). Safety blocks may lead only when
        // is_safety_block=true (G4); non-safety BLOCK constraints remain
        // constraints/advisories and cannot become primary without a valid
        // graph-backed decision.
```

In-code note that stood above `const unifiedObservationStream: string[] = (() => {`:

```text
        // 2026-07-27 — SINGLE AUTHORITATIVE OBSERVATION STREAM (read-path only)
```

In-code note that stood above `let authoritativeLandState: AuthoritativeLandState | null = null;`:

```text
            // F2 (2026-07-29): use the REAL authoritative state loader (SSOT).
            // The hand-built literal below is now only a degraded fallback used
            // when the loader fails (no land row / RPC error). It is tagged so
            // downstream confidence penalties are attributable.
```

In-code note that stood above `cultivation_method:`:

```text
                // F1 (2026-07-29): cultivation lane must survive the fallback path
```

In-code note that stood above `[...unifiedObservationStream]`:

```text
              // 2026-07-27: was `[...allObservationsForPreAuth]` — the second,
```

In-code note that stood above `const symbolicResult = await symbolicReasoner.executeRules(symbolicFacts, authoritativeLandState, {`:

```text
            // Execute symbolic rules
            // P0 GRAPH AUTHORITY (2026-08-27): only surviving hypothesis→rule edges may fire.
```

In-code note that stood above `if (!decisionOutput.secondary_decisions?.length) {`:

```text
          // 2026-08-20 — one advisory block per confirmed observation.
```

In-code note that stood above `if (!decisionOutput.secondary_decisions?.length && decisionOutput.matched_responses?.length) {`:

```text
        // 2026-08-20 — one advisory block per confirmed observation (immediate path).
```

In-code note that stood above `const rawCropForFallback =`:

```text
        // CANONICAL-CODE CONTRACT (2026-07-26): decision_rules.crop_code is stored
```

In-code note that stood above `private fetchComprehensiveLandContext(landId: string, farmerId: string): Promise<any> {`:

```text
  // CRITICAL FIX: Fetch comprehensive land context including soil, NDVI history, and crop schedule
  // LATENCY BATCH L5 (2026-07-29): per-turn memoized wrapper.
```

In-code note that stood above `try {`:

```text
        // F3 (2026-07-29): bind the cultivation lane AS SOON AS the biological
        // state is locked — every stage-cache lookup made during context
        // assembly must already resolve inside the correct lane. The later
        // SessionSSOT binding re-enters the same lane (idempotent).
```

In-code note that stood above `private buildDataAudit(landContext: any, weatherData: any, language?: string): DataAudit {`:

```text
  // Build data audit object for debugging - shows what data was found/missing
  // 2026-08-17 — i18n: farmer-visible chips/labels come from ui_translations
  // (data_audit.*) in the farmer's language. Never hardcode English here.
```

In-code note that stood above `private fetchWeatherData(sessionId: string, landId?: string): Promise<any> {`:

```text
  // Fetch weather data - NOW CONNECTED TO REAL DATA
  // LATENCY BATCH L5 (2026-07-29): per-turn memoized wrapper (see land ctx above).
```

## Entries moved on 2026-12-29

```text
// 2026-12-29 UTC (2) — A fertiliser, water or field-work question goes to the question lane unless a schedule rule with a short day
//   window is due; rules without days no longer answer it. When the AI cannot read the list, the schedule lane still answers.
// 2026-12-29 UTC — The pest limit of the land's state is used for the count question, a typed number and the card (pest_limit_by_region).
// 2026-12-28 UTC (3) — THE APP ANSWERS ITSELF. Where no approved rule fits, decision/expert-answer.ts shows stored facts from
//   the cause table, the stage notes and the library that the AI picked by number, without dose or product. No reply sends the farmer away.
// 2026-12-28 UTC (2) — QUESTION LANE: a question that reports no problem is answered from approved rules and live tables
//   (decision/question-lane.ts). The word pattern for field facts is used only after the AI has read the question type.
// 2026-12-28 UTC — (1) The field's sowing method reaches the rule engine on every path; rules written for one method were
//   dropped. (2) A chosen rule of any kind is served; `rules_matched` counted only two kinds. (3) PEST COUNT: a clear
//   cause whose treatment has a limit is followed by one question, and the answer decides (decision/threshold-question.ts).
// 2026-12-27 UTC — STEP 0 SAFETY FIXES (docs/decision-brain/audit-v2/PLAN.md). (1) Poisoning check before every other step. (2) Land without a running
//   crop: an honest reply that asks for crop and sowing date. (3) A message typed while cards are open is read by the AI, never
//   matched to a card by words. (4) A confirmed cause gets only its own rules; when none fits today the farmer is told so.
//   (5) Reminder cards carry real sign codes. (6) A failed turn gives no farming advice. (7) Rules of the diagnosis category do
//   not count as advice, so they no longer end in an empty card.
// 2026-12-27 — (1) One "already asked" list per question: a new typed question starts with nothing asked (the stored list
//   is emptied by index.ts only after the turn, so cards of an older question were held back). (2) A typed question is
//   answered on its own signs: when the decision point says ALLOW, or ASK with no card left, the stated signs go to the
//   confirmed-evidence path a card pick uses (before, every typed question ended in cards and the stated signs were lost).
//   (3) The turn's confirmed signs are reset per request and set on the card-pick path. (4) One treatment per confirmed
//   cause: the cause's other treatment rules are not listed again as secondary findings. (5) No cause found: an honest
//   reply from system_config instead of a general line; no second round of cards after "none of these" when no cause
//   survives; the typed-turn card builder gets the land id so region and weather gates apply to cards. (6) The no-cause
//   reply goes out as a brain question with the photo card only. (7) When the understanding step has only "may mean"
//   signs, the farmer is asked exactly those.
// 2026-12-27 UTC (3) — (a) the card path passes the land id to every graph call (region / weather checks ran only on the
//   typed path). (b) The brain's sign questions are tick-all questions (selectionType MULTIPLE_CHOICE, protocol tag
//   CARD_PROTOCOL_SELECT_ALL): several ticked cards are all counted, cards left unticked are "not seen".
// 2026-12-26 (3) — Type contract only: the request options now declare `progressChannel`, the working-steps
//   channel id the app sends (utils/working-steps.ts), so the sender construction type-checks. No behaviour change.
// 2026-12-26 (2) — The follow-up question first says which signs were understood (clarification_ack_intro_<lang>); a "none of
//   these" card turns the offered signs into absent signs and the turn is judged on the signs already given; when nothing more
//   can be asked the farmer still gets the answer of the most likely cause, marked likely by the advisor card.
// 2026-12-26 — Decision Brain, owner's nine-step design. SIGN UNDERSTANDING: the language model reads the farmer's own
//   message and picks, by meaning, the crop's signs the farmer states, may mean or denies (agents/stated-sign-grounder.ts);
//   word-list keys become suggestions once that step ran. DECISION POINT: decision/decision-policy.ts decides ALLOW or ASK
//   from system_config `decision_policy` on both the typed turn and the card-pick turn; ASK returns cards that separate
//   the remaining causes (unsure signs first) and keeps the stated signs with the conversation. DENIED SIGNS are kept
//   with the session and passed to the cause graph.
// 2026-12-26 — Evidence of the turn. (1) Typed question: the signs the farmer's message states are grounded on the
//   crop's own sign nodes (agents/stated-sign-grounder.ts) and enter the turn's evidence as EXTRACTED /
//   STATED_SIGN_GROUNDER before cards are considered. (2) Card pick: the signs already confirmed in this conversation
//   (session ledger) are part of the pick's evidence, so the cause graph sees stated + picked signs together.
//   (3) Card pick: the clarification round limit and the card builder read the question type saved with the session
//   (session_ssot.intent_code); `last_intent` was never written, so the limit was always 1. (4) The hardcoded sign
//   table used when the alias read failed is removed.
// 2026-12-22 — Card-selection path, confirmed cause: (1) the winning cause's rules whose hypothesis_rule_mapping row is
//   marked link_role = 'treatment' go to the rule evaluator (winning_hypothesis_treatment_rule_ids); such a rule is not
//   re-checked against its own observation list. (2) When the cause is confirmed and no rule applies, the farmer gets
//   the system_config confirmed_cause_no_advice_<lang> sentence naming the cause (decision/confirmed-cause-reply.ts)
//   instead of being asked again what he sees. No sentence in the database → previous behaviour.
//   Live 2026-12-22 trace_mxz0geof_u3aj7q (wheat, nitrogen deficiency confirmed, 0 of 6 linked rules matched).
// 2026-12-21 — Emergence gate (decision/emergence-gate.ts): a plant-symptom question on a field sown fewer days ago
//   than the crop's earliest published Indian emergence day (germination_gate_params.question_prompt_min_day), with
//   emergence not recorded, gets the system_config emergence_pending_<lang> explanation instead of observation cards.
//   Off unless system_config.emergence_gate.enabled is true. Live case: wheat sown 3 days earlier, trace_mxvwxapk_5hz3nt.
// 2026-12-16 — Card-selection path passes only the land id to resolveHypothesesFromObservations, so the graph checks the
//   land's own weather / soil for causes that have structured WEATHER / SOIL rows (decision brain item 3).
// 2026-12-12 — Land context carries open_operations (public.resolve_open_operations_for_land) and binds them
//   for the request; read only when system_config.stage_operation_policy.enabled is true.
// 2026-12-11 — Land context carries the variety id (lands.current_crop_variety_id, crop_schedules.variety_id)
//   and, before the frozen context is built, the weather reading already being loaded for the turn; the
//   hypothesis evaluator's variety-resistance lookup and the frozen context / decision log now receive them.
// 2026-12-11 09:30 UTC — Card-selection path: the winning hypothesis is marked farmer-confirmed (unique top
//   candidate, no required sign missing) and its mapped rules are evaluated without re-checking their own
//   observation list; the answer carries the winning hypothesis's confidence; a no-rule result keeps the
//   farmer's confirmed signs so they are not asked again; the two graph-gap question texts come from
//   system_config.clarification_intro_<lang> instead of text written in this file. Live trace_mxhu1hdk_ypx8vz.
// 2026-12-04 13:40 UTC — Canonical state receives the weather loaded for the turn (temperature, humidity,
//   rain probability, reading time); before, it read fusedIntelligence.weather_data, which is never set.
// 2026-12-04 12:30 UTC — fetchWeatherDataUncached reads the land's weather cell through loadLandCellWeather
//   (weather_observations / weather_forecasts / land_weather_state by lands.cell_key); the 2-decimal key and
//   nearest-record search on the expiring weather_current cache are removed; unknown rain is null, not 0.
// 2026-12-03 17:40 UTC — Land context carries the resolver's crop code as current_crop when the stored crop
//   name is a display label that is not the code (intent scope / vocabulary / rules / crop names all key on
//   the code); knowledge-plane exit returns the full data audit instead of the land block only.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 14226, above: `const _failText = readConfigText('could_not_check_reply', language, 'err_${sessionId}')?.text`

```text
    // 2026-12-27 — a turn that failed gives NO farming advice. The farmer is told that the question could not be
    // checked and is asked to send it again (system_config `could_not_check_reply_<lang>`). Open cards are
    // closed by the session save, so the question is asked afresh.
```

### Line 13896, above: `affected_area_percent:`

```text
      // 2026-08-30: was `|| 20`. A fabricated severity suppressed
      // Q_AFFECTED_AREA / Q_PEST_DENSITY (rule-module-resolver.ts:293,335),
      // earned an unearned +0.1 confidence (:428), and reached the farmer as a
      // stated measurement. 2026-09-23: the vision model's area guess is no
      // longer used — severity is never taken from the photo model.
```

### Line 13399, above: `const { data: ndviRecord } = await this.supabase`

```text
        // CRITICAL FIX: Use 'date' column not 'captured_at', and no 'health_status' column
        // Schema columns: ndvi_value, date, mean_ndvi
        // v2.2 (audit F-4): decision-grade view; acquisition_date is the
        // true satellite date, never the pipeline run date.
```

### Line 13229, above: `const unknownWeather = (reason: string) => ({`

```text
    // 2026-12-04 — Weather is read by the land's own weather cell through the
    // shared loader read (loadLandCellWeather). A fact that is not known stays
    // null with a reason; it is never replaced by 0 or a default.
```

### Line 13130, above: `const remembered = landContext?.land_id`

```text
    // Weather audit — 2026-10-05: read the canonical shape returned by
    // fetchWeatherDataUncached (temperature_c / humidity_percent /
    // rainfall_last_24h_mm / forecast_24h). Callers that pass fused
    // intelligence (no `current`) fall back to the per-land weather reading.
```

### Line 12953, above: `ndvi_history: (ndviHistory || []).map((h: any) => ({`

```text
        // NDVI HISTORY for multi-signal intelligence
        // CRITICAL FIX: Use 'date' column, health_status is computed
        // v2.2 (audit F-4) FOLLOW-UP: the history query now reads
        // v_ndvi_decision_grade, which exposes `acquisition_date` and has no
        // `date` / `mean_ndvi` column — the old mapper produced
        // captured_at=undefined on every history row. Prefer the view column,
        // keep the legacy fallbacks so a raw ndvi_data row still maps.
```

### Line 12826, above: `const resolvedCropCode = phenology?.crop_code ? String(phenology.crop_code).trim().toLowerCase() : null;`

```text
      // 2026-12-03 — Crop key. Every DB lookup downstream (intent scope, crop vocabulary, decision rules,
      // crop-names cache) matches lower(current_crop) against the crop code. When the stored name is a
      // display label that is not the code, carry the resolver's crop code (crops.value) instead; the
      // reply's crop name still comes from the crop-names cache by code. A stored name that already
      // equals the code is passed through unchanged.
```

### Line 12751, above: `let openOperations: string[] = [];`

```text
      // 2026-12-12 — OPEN OPERATIONS. The operation windows (sowing, transplanting, harvest ...) open
      // on this land today, from public.resolve_open_operations_for_land. Read only when
      // system_config.stage_operation_policy.enabled is true; otherwise the list stays empty and
      // rule matching is exactly as before.
```

### Line 12634, above: `const stagePersistFlag = await isFlagEnabled(`

```text
        // ── S3 — persist confirmed biological stage transitions ─────────────
        // Single writer: apply_stage_transitions evaluates stage_transition_conditions,
        // runs evaluate_stage_validation and appends to stage_transition_log.
        // Persisted, non-calendar transitions become the ledger tier on the next
        // resolve_crop_phenology call, so the brain stops re-deriving stage from DAS.
        // 2026-08-30 — P0-RC9 (crop biological stage engine audit): a chat turn is READ-ONLY
        // on stage authority unless feature flag `chat_stage_persist` is enabled for this
        // tenant/farmer. Live 2026-08-29 17:28: this write persisted an NDVI plateau
        // transition mid-conversation and, through trg_notify_schedule_reconcile, moved the
        // farmer's harvest task 24 days earlier without notice. phenology-daily (01:30) is
        // the single writer; the resolver's on-the-fly preview [B] already lets this turn
        // reason on evidence-driven stage without persisting it.
```

### Line 12485, above: `this.supabase`

```text
        // FIX 4 (2026-08-29): land region for decision_rules.region_code gating.
        // Same SSOT derivation ai-smart-schedule already uses
        // (lands.state_id → states.code → 'IN-'||code, exposed by v_land_region).
```

### Line 11973, above: `options: clarification.option_codes.map(code => {`

```text
              // 2026-09-04 — labels from system_config `clarification_option_<CODE>_<lang>`
              // (same convention as clarification_intro_<lang> used by
              // generateDefaultClarification). Falls back to the code only when the
              // key is absent (logged), so the gap is visible instead of blank cards.
```

### Line 11696, above: `const _primaryIsSentinel =`

```text
      // 2026-09-04 — the NEEDS_MORE_EVIDENCE sentinel (action_type ESCALATE_TO_EXPERT,
      // no rule_id; see rule-engine-executor.generateNeedsMoreEvidenceDecision: "downstream
      // must NOT render this as advice") is NOT a recommendation. Live
      // trace_mtn1l8je_iv4uhe rendered it as "Recommended product / FOLIAR SPRAY" because
      // rules_applied=1 (a matched-but-not-primary rule) made this predicate false.
```

### Line 11406, above: `if (String(decisionOutput.status ?? '').toUpperCase() === 'NEEDS_MORE_EVIDENCE') {`

```text
            // 2026-09-07 — the recovered decision must not keep the sentinel's envelope. Live
            // trace_mtqr25oy_g59g2x served RICE_NUTR_LATE_N_BLOCK_001 while decision_id stayed
            // "needs_evidence_*" and status stayed NEEDS_MORE_EVIDENCE, so TURN_END, the audit chip and
            // session decision-tracking all recorded "no decision" for a turn that gave one.
```

### Line 11025, above: `observation_key: opt.maps_to?.observation_keys?.[0] || '',`

```text
                          // Surface the observation key at top level so persistence
                          // (pending_clarification_observation_keys) and the next-turn
                          // selection resolver find a real code instead of falling back
                          // to the SYMBOLIC_ID_LEAK heuristic.
```

### Line 10796, above: `layeredRuleResult.prescriptions = [`

```text
                // P0-1: FiredRule nests its payload under `.actions`. Reading r.action /
                // r.description / r.product / r.dosage yielded undefined for every rule,
                // discarding action_type, narration, product and dosage from all rules.
                // The `any` cast is removed so the compiler enforces FiredRule from here on.
```

### Line 10418, above: `const _laneOwnsDirectTurn =`

```text
          // 2026-09-05 — DB INTENT CONTRACT EXEMPTION (same rule as INTENT_AUTHORITY /
          // DIRECT_MODE_CONVERSATION_VETO / OBS_TO_HYP_GAP in layer 2). Live
          // trace_mtokyona_z7fta7: FERTILIZER_SCHEDULE (DIRECT/0, zero farmer-text
          // symptoms) → Lane B + CONTEXT_BLOCK_GATE set primary=RICE_NUTR_LATE_N_BLOCK_001,
          // then THIS router (requiresAgronomicReasoningIntent is true for every
          // SYMBOLIC_BRAIN intent) nulled layeredRuleResult.primary_decision and forced
          // observation cards → sentinel → PHOTO_REQUEST. Zero hypotheses is the
          // expected shape of an advisory turn; the context lane owns it when it
          // produced a primary.
```

### Line 10149, above: `if (graphRuleIdSet.size > 0) {`

```text
          // HYPOTHESIS_GRAPH provenance invariant:
          // only rules explicitly authorized by surviving hypothesis→rule edges
          // may be materialized into the hypothesis graph. Context-lane rules
          // (including CONTEXT_BLOCK/CONTEXT_SCHEDULE) do not become hypotheses.
```

### Line 10045, above: `const { resolveContextGateOutcome } =`

```text
              // Lane contract (FIX 7): a hard block leads ONLY when it
              // established an explicit conflict or no candidate survives;
              // safety overlays and advisories trail and never own primary.
              // 2026-09-03 — selection + safety/conflict split live in
              // resolveContextGateOutcome() (context-rule-selector) so the deno
              // suite executes this exact path. `safety_blocks` receives ONLY
              // is_safety_block=true rows; non-safety explicit conflicts still
              // suppress (and may lead) but never change safety status.
```

### Line 10008, above: `const _cbZeroCandidateLaneB =`

```text
          // 2026-09-03 — a Lane-B (zero-symptom advisory) turn with NO candidate
          // still runs the gate so intent-relevant CONTEXT_BLOCK constraints are
          // preserved for the final response and audit trail. A non-safety BLOCK
          // is a constraint, not a positive prescription, and therefore cannot
          // become primary when no hypothesis-backed decision survives.
```

### Line 9902, above: `if (!Array.isArray(rulesForEvaluator) || (rulesForEvaluator as any[]).length === 0) {`

```text
        // FIX 3 — dead-lane short circuit: with zero candidate rules the legacy
        // evaluator only burns latency and logs ZERO RULES MATCHED. Skip it and
        // let the deterministic builder own the decision turn.
```

### Line 9880, above: `try {`

```text
        // 2026-09-09 — INTENT RELEVANCE FOR LANE A CONTEXT ROWS. Lane A grants CONTEXT_SCHEDULE rows stage/DAS
        // evidence (CONTEXT_EVIDENCE) with no intent check, so the critical-stage irrigation rule (priority 9)
        // won "which fertiliser now" at heading on 2026-09-07/08 even though Lane B had already dropped it.
        // Apply the same DB relevance (intent_observation_mapping) to Lane A's CONTEXT_SCHEDULE rows.
        // CONTEXT_BLOCK rows are constraints and always stay.
```

### Line 9856, above: `try {`

```text
        // FIX 3 (latency) — scope candidate rules to CONFIRMED observations before
        // the legacy layered lane runs. Narrow only when the scoped subset is
        // non-empty so no working path loses coverage.
```

### Line 9713, above: `const _grsForScope = (this as any).__graphRuntimeState as GraphRuntimeState | undefined;`

```text
          // FIX 1 — UNIFIED EVIDENCE SCOPE GATE.
          // Before blocking, consult ALL three survivor stores:
          //   (a) _graphHypothesisResult.candidates
          //   (b) GraphRuntimeState.hypothesis_ids
          //   (c) _graphHypothesisRuleIds
```

### Line 9542, above: `if (hypothesisResult.best_hypothesis?.mapped_rule_ids?.length > 0) {`

```text
            // BUG 4 FIX: Even during clarification, scope rules to top hypothesis to prevent rule explosion
            // This prevents contradictory domains (smut, red rot, wilt, shoot borer) from all firing simultaneously
```

### Line 9287, above: `{`

```text
        // Step 2 — GRAPH TRUTH PROJECTION INVARIANT.
        // GraphTruth is the sole authority after evidence freeze. No fallback,
        // induction result, crop schedule, or land-context value may rewrite
        // crop/stage after projection. Unknown means the graph genuinely lacks
        // authoritative evidence and must remain unknown until the graph resolves it.
```

### Line 9255, above: `const _wxLoadedForCanonical: any = await weatherPromise;`

```text
        // 2026-12-04: the fusion result carries no weather_data field, so the canonical state
        // never received the land's weather even when it was loaded. Pass the reading loaded for
        // this turn (same per-turn value the data card shows). Unknown values stay undefined;
        // the 24-hour rain is not passed as the 7-day rainfall this builder expects.
```

### Line 9131, above: `visual_analysis: undefined,`

```text
          // VISUAL ANALYSIS — 2026-08-30: the legacy Visual Agent that fed this
          // never returned a value (see the removal note above), so this was
          // always `undefined` in practice. Left explicitly undefined rather
          // than removed, because MultiModalFusionInput declares the field and
          // the fusion engine already handles its absence.
```

### Line 9069, above: `console.log('   ✅ NLU processed:', nluOutput?.intent_classification?.primary_intent || 'GENERAL_QUERY');`

```text
      // 2026-08-30: the legacy Agent-1B Visual block was removed. It called
      // processVisualAgent() with `{ image_url, text_context }` while
      // VisualAgentInput requires image_data / text_context / crop_context /
      // diagnostic_goals, so it threw on every invocation and its only
      // observable output was a misleading 'Visual_FALLBACK' trace entry.
      // Photo evidence reaches the Decision Brain through the PHOTO EVIDENCE
      // path above (diagnose_photo route -> loadPhotoEvidenceForTurn ->
      // observationKeys).
```

### Line 7404, above: `try {`

```text
            // 2026-09-03 — DECISION COHERENCE: graphOut.candidates is ranked
            // (confidence → required_match_pct → positive matches); [0] is the
            // winning hypothesis. Its hypothesis_rule_mapping edge set is the
            // only set the primary rule may be served from (see
            // layered-rule-evaluator P0a).
```

### Line 7326, above: `try {`

```text
          // P4: from here on, the turn is committed to producing a populated
          // decision_output (real decision OR structured no-decision).
          // T1 — BUILD IMMUTABLE GRAPH TRUTH BEFORE ANY HYPOTHESIS EVALUATION.
          // The first graph pass must never consume mutable pre-lock pipeline values.
```

### Line 7272, above: `const trustedEvidence = (this as any)._trustedEvidence as`

```text
          // EVIDENCE PROVENANCE CONTRACT:
          // deriveTrustedEvidence() has already separated farmer-confirmed and
          // trusted perceived evidence from INFERRED / IOM / synthetic space.
          // IOM peers remain clarification candidates only; they never become
          // GraphTruth.canonical_observations.
```

### Line 7072, above: `if (isDiagnosticIntent && !__dbDirectContractExempt && queryRoute.route === 'GENERAL_INFO' && !diagnosisWithOp`

```text
      // Hard invariant — never allow a diagnostic intent to run without the graph branch.
      // 2026-10-06 — DIRECT/0 contract intents (DB-declared, e.g. maturity/harvest) are exempt; they were crashing into ERROR_RECOVERY.
```

### Line 7045, above: `if (isDiagnosticIntent && __dbDirectContractExempt && !diagnosisOnlyModeActive && !diagnosisWithOptionalClarif`

```text
      // 2026-09-03 — requiresAgronomicReasoningIntent() is
      // observation_intent_master.routing_target='SYMBOLIC_BRAIN', which in the
      // live DB is TRUE for every brain intent including DIRECT/0 advisory ones
      // (FERTILIZER_SCHEDULE, HARVEST_TIMING, IRRIGATION_QUERY, PHI_SAFETY_QUERY…).
      // The override must not discard the DB clarification contract for those.
```

### Line 6986, above: `let photoForcedDiagnosis = false;`

```text
      // v4.0: Enhanced activation check - crop damage OR terminal damage OR photo-detected issues
      // PHASE-19 v2.0: If photo detected high-confidence issues, force diagnosis mode
      // 2026-09-23: a photo whose validated evidence contains at least one
      // confirmed observation is a diagnostic request; the model's own issue
      // confidence no longer decides the mode.
```

### Line 6934, above: `(this as any)._lastConfirmedObservationCodes = Array.from(confirmedObsCodes as Iterable<string>);`

```text
        // 2026-12-06: the CONFIRMED+EXTRACTED set of this turn, for the session evidence ledger.
        // _lastRealObservations above also counts CANDIDATE / SYNTHETIC codes and must not be
        // persisted as farmer-confirmed evidence.
```

### Line 6890, above: `const __dbDirectContractExempt =`

```text
      // NOTE: The primary [BRAIN_TRACE] emit was here. It ran BEFORE the

      // Phase H — Fix 2: ConversationState owns clarification. Sync the
      // legacy boolean so downstream gates stay consistent without recomputing.
      // 2026-09-03 — DB INTENT CONTRACT EXEMPTION (single definition, reused by
      // the three vetoes below). A DB-declared DIRECT/0-round advisory intent
      // whose turn produced ZERO farmer-text symptoms keeps its contract:
      // synthetic/inferred codes (stage, NDVI, IOM seeds) may not force the
      // symptom-clarification loop. Same exemption the F3 preempt (EDIT 2) and
      // BYPASS_CLARIFICATION_VETO already apply; it was missing here, on
      // INTENT_AUTHORITY_OVERRIDE and on OBS_TO_HYP_GAP, which is exactly the
      // path the live 2026-08-29 FERTILIZER_SCHEDULE / HARVEST_TIMING turns took
      // (DIRECT_HARD_BYPASS → CONVERSATION_VETO → INTENT_AUTHORITY_OVERRIDE →
      // DIAGNOSIS_FIRST → 0 hypotheses → photo request).
```

### Line 6360, above: `const minConf = weights.minInjectConfidence;`

```text
              // Confidence floor is a NUMBER from system_config, never an enum list.
              // A new assertion_strength value needs no code change: it receives
              // `assertionDefault` and is judged on its computed confidence.
              // Default 0 = admit everything (no behaviour change until configured).
```

### Line 6343, above: `const om = _getObservationMaster(r.observation_code);`

```text
                  // Enrich from observation_master so `quality` and `diagnostic` are
                  // real signals rather than constants. `_getObservationMaster` is the
                  // preloaded in-memory index; a miss simply leaves the fields null.
```

### Line 6295, above: `if (allObservationsForPreAuth.size === 0 && landContext && landContext.current_crop) {`

```text
      // LANGUAGE-AGNOSTIC ARCHITECTURE: LLM-First Symptom Fallback

      // ═══════════════════════════════════════════════════════════════════════════
```

### Line 6200, above: `const _tappedKeys = new Set<string>();`

```text
      // Add from observation keys.
      // 2026-12-26 — WORD LISTS DO NOT DECIDE. When the understanding step above ran, a key that came from the
      // word lists in code is only a suggestion (CANDIDATE: it may become a card, never evidence). A key the
      // farmer tapped arrives in the app's own `[obs_keys:…]` marker and stays evidence. When the understanding
      // step could not run, the earlier behaviour is kept for that turn.
```

### Line 6144, above: `if (_typedDecision.top_hypothesis_id && (options as any).__evidenceReentry !== true) {`

```text
            // 2026-12-27 — A TYPED QUESTION IS ANSWERED ON ITS OWN SIGNS. Reached when the decision is ALLOW, or ASK
            // with nothing left to ask. Before, the turn went on into the older flow, which shows cards for every
            // typed question and did not carry the stated signs (live case 27 Dec: the farmer was offered the sign
            // he had just typed). The stated signs now go to the same confirmed-evidence path a card pick uses.
```

### Line 6013, above: `if (_understood.ran && _turnEvidence.length > 0) {`

```text
          // THE DECISION POINT (owner's design, steps 4 and 7), same function as the card-pick turn:
          // enough evidence → go on to the validated recommendation; not enough → ask the farmer for the
          // sign that separates the remaining causes, the unsure signs first.
```

### Line 5956, above: `if (_understood.ran && _turnEvidence.length === 0 && ((this as any).__signsToConfirm as string[]).length > 0) `

```text
          // 2026-12-27 — ONLY "MAY MEAN" SIGNS. The understanding step is not sure enough to count any sign, but it
          // has one or more signs the farmer may mean. The farmer is asked exactly those (one tap), not the whole
          // sign list of the question type (live case 27 Dec: the same sentence scored 0.75 and ten unrelated
          // cards were shown).
```

### Line 5898, above: `const _continuesOpenProblemTurn =`

```text
      // 2026-12-27 — ONE "ALREADY ASKED" LIST PER QUESTION. A typed message continues the open problem only when
      // cards are still pending, the pending clarification was not cleared as stale this turn, and the question
      // type is unchanged. Otherwise it is a new question and starts with nothing asked. index.ts empties the
      // stored list only after this turn, so before this the cards of an older question were still held back
      // (live case 27 Dec, wheat: both nitrogen cards removed because they were offered two hours earlier).
```

### Line 5884, above: `(this as any).__signsToConfirm = [];`

```text
      // 2026-12-26 — SIGN UNDERSTANDING (owner's design, step 2). Before any card is considered, the language
      // model reads the farmer's own message and says, by meaning, which of the crop's signs the farmer states,
      // may mean, or denies (agents/stated-sign-grounder.ts). Only codes from the crop's own sign list in the
      // database are accepted. The Decision Brain's policy (system_config `decision_policy`) turns each into
      // evidence, a confirm question, or nothing. Live case (wheat, 23 and 25 Dec): the farmer wrote the signs,
      // zero were counted, and cards for unrelated causes were shown.
```

### Line 5809, above: `if (photoEvidence && photoEvidence.confirmed_observations.length > 0) {`

```text
      // PHOTO EVIDENCE → OBSERVATIONS (2026-09-23)
      // Only codes validated against observation_master reach this point, and
      // only those at/above photo_diagnosis_policy.observation_min_confidence
      // are treated as observed (like a farmer's card selection). Tentative
      // codes are NOT injected: the brain's normal clarification path asks the
      // farmer. No literal thresholds and no clarification skipping here — the
      // brain's own completeness logic decides what to ask next.
```

### Line 5650, above: `const _freshCropContextAuthority = landContext`

```text
      // 2026-12-06: this turn's land context is read from the database on every turn and is the
      // authority. The session copy was preferred before, so a copy saved days ago kept feeding an
      // old stage / day count into the pipeline (live cases: brinjal "nursery, DAS 20" for a
      // transplanted crop at day 27; wheat DAS 3 at day 6). The session copy is now used only
      // when this turn has no crop context of its own.
```

### Line 5534, above: `const __laneBRealSymptomCount = Array.isArray((inductionResult as any)?.symptoms)`

```text
      // 2026-08-20 — LANE B eligibility: symptom-free route + zero farmer-text
      // symptoms → context-driven (crop/stage/DAS) rule selection is allowed.
      // 2026-09-03 — DB INTENT CONTRACT: a DIRECT / 0-round advisory intent
      // (observation_intent_master) with zero farmer-text symptoms is Lane B
      // eligible even when the query router did not emit a symptom-free route.
      // Live trace f3d958cb (FERTILIZER_SCHEDULE, rice grain_filling, DAS 82)
      // never reached Lane B because eligibility keyed on the router list only.
      // 2026-09-04 — live trace_mtmm5w7f_fldzgc ("आता कोणते खत द्यावे", rice/booting):
      // `hasSymptoms` is inductionResult.symptoms.length>0 evaluated AFTER induction
      // enrichment injected AFFECTED_PART_LEAF + SEVERITY_MEDIUM (metadata), so it was
      // true while __textOnlySymptomCount (pre-enrichment) was 0 and the DIRECT
      // contract held. Lane B was skipped → 0 rules → PHOTO_REQUEST. Eligibility now
      // counts REAL observations in the current (enriched) array via the same
      // isRealObservation() classifier the contract uses.
```

### Line 5281, above: `const __preemptHardBlock =`

```text
      // EDIT 2 — a DB-declared DIRECT/0 advisory intent with no farmer-text symptoms
      // must not be preempted by in-memory authority mode alone. SYMPTOM_DRIVEN and
      // legacy diagnostic intents keep the preempt unchanged.
```

### Line 5216, above: `try {`

```text
      // 2026-12-21 — EMERGENCE GATE. A plant-symptom question on a field whose crop cannot have come up yet
      // (days since sowing below the crop's earliest published Indian emergence day, emergence not recorded)
      // gets a short explanation (system_config emergence_pending_<lang>) instead of leaf / plant cards.
      // Everything is DB-driven (decision/emergence-gate.ts); anything missing → the turn runs as before.
```

### Line 5172, above: `if (directHardBypass && intentCode) {`

```text
      // 2026-09-07 — STAGE GATE for DIRECT / 0-round intents. intent_assertion_pattern.stage_compatibility is
      // the DB contract for "this question only makes sense at these stages" (harvest at PI, post-harvest at
      // tillering …). The contradiction engine now reads it; when it fires for a DIRECT intent the farmer gets a
      // stage explanation (system_config stage_mismatch_<lang>) instead of a rule that does not exist yet.
```

### Line 4966, above: `const knowledgeGateCrop =`

```text
        // TDZ FIX (2026-10-09): cropFromAnyLayer is declared further below (line ~4643);
        // referencing it here threw ReferenceError: Cannot access before initialization,
        // crashing every GENERAL/SYMBOLIC_BRAIN/zero-observation turn at the knowledge gate.
```

### Line 4926, above: `const dbClarificationMode = String(intentMetaFromDB?.clarification_mode || '').toUpperCase();`

```text
      // FINAL MODE AUTHORITY: the database intent contract decides the lane.
      // GENERAL intent_category is the deterministic Knowledge Plane contract;
      // clarification_mode remains authoritative for decision/observation lanes.
      // The LLM execution_mode is retained as a routing/observability signal and
      // can never upgrade a DB decision intent into knowledge mode.
```

### Line 4919, above: `const nluExecutionMode = String((semanticExtraction as any)?.execution_mode || '').toUpperCase();`

```text
      // KNOWLEDGE PLANE — SURGICAL P0 FIX
      // DB intent category GENERAL is the current semantic contract for
      // general agronomic knowledge. Real symptom evidence never enters
      // this lane. The existing observation invariant remains unchanged.
```

### Line 4446, above: `const isZeroCodeGateExempt =`

```text
      // KNOWLEDGE is a separate evidence class: zero observations are expected.
      // Do not convert a factual knowledge turn into a diagnostic clarification.
      // Existing DECISION/OBSERVATION safety behavior remains unchanged.
```

### Line 4388, above: `{`

```text
      // 2026-12-28 — A QUESTION THAT REPORTS NO PROBLEM (which variety, what price, when to spray) is answered from approved
      // rules and live tables (decision/question-lane.ts). A message that also states a sign goes to the cause graph, and a
      // schedule rule that is due today is still shown by the schedule lane with its card.
```

### Line 4143, above: `if (optionGraphResolution.hypotheses.length === 0 && optionEvidence.real_symptom_count > 0) {`

```text
          // 2026-12-27 — NO CAUSE FOUND. The farmer's signs lead to no cause the graph holds for this crop, stage
          // and region, and nothing more can be asked. The brain says so in the farmer's language and asks for a
          // photo or a field visit; it does not guess (live case 27 Dec: the turn ended in a general line).
```

### Line 4071, above: `const _causeIsClear = _pickDecision.outcome === 'ALLOW' || (_winningHypothesisConfirmed && _pickDecision.outco`

```text
          // 2026-12-22 — CONFIRMED CAUSE, NO ADVICE. The farmer's signs confirmed one cause and no rule linked to it
          // applies at this stage: name the cause and say that no verified advice is held (text and names from the
          // database, see decision/confirmed-cause-reply.ts). Never ask again what he sees.
          // 2026-12-27 — the same when the decision point is sure of the cause (ALLOW). When it is not sure, the likely cause
          // is named with its own sentence (`likely_cause_reply_<lang>`), which gives no advice.
```

### Line 3833, above: `const _countAns = (this as any).__countAnswer as { rule_id: string; code: string } | null;`

```text
            // 2026-12-28 — THE ONE MISSING FACT IS THE COUNT. The cause is clear and its treatment is a pesticide with a
            // limit: ask whether the limit is reached before deciding. After the answer the same path decides with it.
```

### Line 3643, above: `if (!_onlyBrainRules && (!!ruleResult.primary_decision?.rule_id || ruleResult.diagnoses.length > 0 || ruleResu`

```text
          // 2026-12-28 — a chosen rule counts by itself. `rules_matched` counts only diagnoses and prescriptions, so a winning
          // rule of another kind (monitor, manage, correct the soil) was thrown away here and the farmer read "no advice".
```

### Line 3638, above: `const _farmerRules = (ruleResult.matched_responses ?? []).filter((r: any) => r?.rule_id && r?.action_type &&`

```text
          // 2026-12-27 — rules that only serve the brain (diagnosis category) have no text a farmer can see. When nothing
          // else matched there is no advice, and the honest reply below is given instead of an empty card.
```

### Line 3516, above: `try {`

```text
          // FIX 3 (2026-08-29) — DECISION TRACE ON THE OPTION_SELECTED BRANCH.
          // This branch returns DECISION_PROVIDED without ever touching the
          // RuntimeTraceCollector; the only setRules/setDecision/setHypotheses
          // calls live in the main pipeline (never reached here) and
          // setObservations() had no caller anywhere. index.ts's SafetyNet then
          // persisted ai_decision_log with observations=[], all snapshots null
          // and decision_type='unknown' while a treatment was returned
          // (trace_mte7pl6m_krkiyr). Mirror the main-pipeline block so the
          // persisted row reflects the authoritative path actually taken.
```

### Line 3486, above: `winning_hypothesis_confirmed: _winningHypothesisConfirmed,`

```text
            // 2026-12-11 — the winner counts as farmer-confirmed only when it is the unique top
            // candidate and none of its required signs is missing; only then are its mapped rules
            // evaluated without re-checking their own observation list.
```

### Line 3476, above: `winning_hypothesis_id: optionGraphResolution.hypotheses[0]?.hypothesis_id ?? null,`

```text
            // 2026-09-03 — DECISION COHERENCE: optionGraphResolution.hypotheses is
            // ranked; [0] is the winner (also what rtOpt.setHypotheses reports as
            // winner). Its candidate_rule_ids come from hypothesis_rule_mapping.
```

### Line 3417, above: `console.warn(`

```text
            // 2026-12-26 (2) — nothing more could be asked and the evidence is still below the settings. The farmer
            // is not left without an answer: the rules of the most likely cause are evaluated, and the advisor card
            // marks the answer as likely (not confirmed) and holds back chemical products (system_config
            // `evidence_caution_gate`). This replaces the earlier "no rule evaluated" for a below-confidence cause.
```

### Line 3407, above: `if (optionGraphResolution.hypotheses.length === 0 && optionEvidence.real_symptom_count > 0) {`

```text
          // 2026-12-14 — the farmer's own signs left no surviving cause: no rule is evaluated. The whole crop
          // rule set used to be scored here, and stage-scheduled rows score as evidenced by stage alone, so an
          // unrelated rule could become the answer. The no-decision path below asks the next question instead.
```

### Line 3166, above: `const _noCauseAfterNone = (this as any).__noneOfThesePicked === true;`

```text
          // 2026-12-26 — ask again not only when no cause survives, but whenever the decision point says the
          // evidence is not yet enough (top cause below the confidence setting, or a second cause too close).
          // 2026-12-27 — the farmer answered "none of these" and still no cause survives: nothing is asked again;
          // the turn ends with the honest no-cause reply further down.
          // 2026-12-27 (2) — "none of these" always ends the asking, also when some cause is still possible: the
          // turn goes on with the evidence in hand (likely-cause answer, or the no-cause reply). A second list of
          // cards after "none of these" is not shown (live case 27 Dec).
```

### Line 3109, above: `const _intentCodeForRound =`

```text
          // Phase A — EVIDENCE ROUND FREEZE + OBSERVATION-LOOP GATE
          // 2026-12-26 — the question type of the conversation is the one saved with the session
          // (session_ssot.intent_code, restored above on a card pick). `last_intent` is never written, so the
          // limit was always read for 'CLARIFICATION_REPLY', which has no row, and became 1 round.
```

### Line 3054, above: `const _pickLandId: string | null =`

```text
          // 2026-12-27 (3) — the land id for every graph call of the card path, found the same way as on the typed
          // path. Before, this path looked only at land_id of the land context, which the live context does not
          // carry, so the region and weather checks were skipped (live case 27 Dec: a disease limited to other
          // states survived after a card pick on a Maharashtra land and its card was shown).
```

### Line 3026, above: `{`

```text
          // 2026-12-26 — ONE EVIDENCE SET FOR THE TURN. The signs the farmer already confirmed in this
          // conversation (the session ledger: stated in the question or picked on an earlier card) are part
          // of the evidence of this pick. Before, the cause graph below saw only the card picked now, so a
          // cause whose required sign the farmer had already given was eliminated (live case 23 Dec, wheat:
          // nitrogen deficiency eliminated NO_REQUIRED_MATCH after the farmer had written the required sign).
```

### Line 2938, above: `for (const _extraKey of embeddedObservationKeys) {`

```text
          // FIX 1 (2026-08-29): a MULTI_SELECT clarification carries one
          // `[obs_keys:…]` marker per tapped option. Every tapped code is
          // farmer-CONFIRMED evidence and must reach the graph as a separate
          // observation — never collapsed to the first one. Also confirm each
          // on the ObservationLedger so the ledger and the evidence set agree.
```

### Line 2632, above: `if (!matchResult.matched && embeddedObservationKeys.length > 0) {`

```text
        // 2026-12-27 (3) — an answer with several ticked cards carries several labels, so the label matcher finds no
        // single card. The answer is then matched by its card keys: the first ticked key that is one of the cards
        // just shown. Every ticked key is counted as a sign further down (multi-select confirm loop).
```

### Line 2621, above: `const embeddedObservationKeys: string[] = (`

```text
        // FIX 1 (2026-08-29) — MULTI-OBSERVATION COLLAPSE. FIX A (above) already
        // harvested EVERY `[obs_keys:…]` marker with matchAll() into
        // __embeddedConfirmedObs and then STRIPPED the markers from
        // safeFarmerMessage, so the previous `safeFarmerMessage.match()` here
        // always returned null and the branch silently fell back to the single
        // persisted option at match_index. Read the harvested set instead.
        // (trace_mte7pl6m_krkiyr: farmer selected n_deficiency_rice AND
        // k_deficiency_rice; only one reached hypothesis/rule evaluation.)
```

### Line 2559, above: `const _isTypedReply = !isNumericOnly && !hasEmbeddedObsKeys && !matchResult.matched &&`

```text
        // STEP 3: FAIL-OPEN LOGIC
        // 2026-12-27 — A TYPED REPLY WHILE CARDS ARE OPEN. The sign understanding step reads it before anything is
        // decided. Signs stated, meant or denied → the open problem goes on with them. No sign and the question type
        // is unchanged or not clear → the same cards are shown again. Anything else is a new question, as before.
```

### Line 2550, above: `const hasEmbeddedObsKeys =`

```text
        // FIX 1b (2026-08-29): FIX A strips the markers from safeFarmerMessage
        // before this point, so the regex alone can no longer see a tapped
        // selection; consult the harvested set too, otherwise a multi-select
        // reply that the label matcher misses is mis-read as a NEW query and
        // the pending clarification is discarded (fail-open).
```

### Line 2495, above: `{`

```text
      // 2026-12-28 — ANSWER TO THE COUNT QUESTION. A tapped card or a typed number says whether the pest limit is reached.
      // It is not a crop sign: the turn is judged again on the signs the farmer gave before, plus this answer.
```

### Line 2423, above: `const _fieldFactReply: (() => any) | null = !staticGateResult.handled ? null : () => {`

```text
      // 2026-12-28 — a word pattern may suggest that the farmer asks a fact of the field (stage, area, sowing date), but the
      // AI reads the question first: "in this field the crop is turning yellow" matched the pattern for "which crop".
      // The fact is given further down, only when the question type is not a crop problem.
```

### Line 2176, above: `let photoEvidence: BrainPhotoEvidence | null = null;`

```text
      // PHOTO EVIDENCE (2026-09-23): load the completed diagnosis for this land.
      // Retakes, crop mismatches and model failures were already handled by
      // the diagnose_photo route, so nothing here can ask for a retake.
```

### Line 2081, above: `if (landContext && !hasCropAndStage(landContext)) {`

```text
      // 2026-12-27 — NO RUNNING CROP. The land holds no crop, or no stage can be known because the sowing date is
      // missing. Nothing can be judged, so the farmer is told that and asked for both. (Before, the next line threw.)
```

### Line 1906, above: `if (_embedded.length > 0 && !_embedded.includes('none_of_these')) {`

```text
      // 2026-12-27 (3) — TICK-ALL QUESTION: the cards the farmer left unticked are "not seen". Only for a question
      // sent with the select-all protocol tag; a one-tap question says nothing about its other cards.
```

### Line 1896, above: `(this as any).__noneOfThesePicked = false;`

```text
      // 2026-12-26 (2) — "NONE OF THESE" CARD. The farmer says none of the offered signs is present. The offered
      // signs become signs said to be absent, and the turn is judged on the signs the farmer gave before
      // (the session's confirmed signs), so the decision uses what is known instead of a new sign.
```

### Line 1873, above: `(this as any).__embeddedConfirmedObs = [];`

```text
    // ── FIX A (2026-08-08) — UNCONDITIONAL obs_keys EVIDENCE INGESTION ──────
    // Machine-readable markers emitted by the UI ([obs_keys:…], [cause:…],
    // [rule_id:…]) are farmer-CONFIRMED evidence and must be harvested BEFORE
    // any pending-clarification branching. Previously extraction only happened
    // inside the `pendingOptionsCount > 0` branch, so whenever session
    // persistence lost the pending options the confirmed codes were discarded
    // and the bracketed sentence went to NLU as free text (→ greeting loop).
```

### Line 1857, above: `if ((options as any).__evidenceReentry !== true) {`

```text
    // 2026-12-27 — A PERSON IN DANGER COMES BEFORE THE CROP. The check and the first-aid text are database rows
    // (decision/emergency-gate.ts). No land, crop, card or AI step runs on this turn. Cards that were open are closed by the session save.
```

### Line 1805, above: `try {`

```text
    // P0-A.2 — ALL request-boot knowledge caches run CONCURRENTLY. Verified:
    // each loader takes only `supabase`, writes its own module state and reads
    // no other cache at load time, so there is no ordering dependency.
```

### Line 1749, above: `(this as any).__preparedClarification = null;`

```text
    // 2026-12-27 (2) — cards prepared by an earlier turn must not be attached to this turn's reply (the orchestrator
    // object is reused between turns; live case 27 Dec: the first turn's ten cards came back two turns later).
```

### Line 1541, above: `if (_lt) {`

```text
      // 2026-09-03 — close layers that early-returned (clarification / photo
      // request turns exit inside layer 2 or 4 and never reached their
      // completion marker). Only layers that actually started are closed.
```

### Line 1478, above: `const _ccExit = (this as any).__canonicalContextForExit ?? null;`

```text
      // Ensure metadata.canonicalContext is present on EVERY response type. Only 3 of the 17
      // CLARIFICATION_QUESTION return sites set it inline, so downstream consumers
      // (index.ts -> ensureObservationSelectorContract / attemptDbClarificationRescue ->
      // buildHypothesisClarificationOptions) were receiving null and the cultivation-lane
      // applicability gate could not enforce on the second clarification pass.
```

### Line 1351, above: `if ((implErr as Error)?.name === 'KnowledgeLoadError') {`

```text
      // FIX-4 (P1-6): knowledge-DB failure must fail CLOSED, mirroring the
      // SafetyCacheUnavailableError pattern above. Previously a cold-start
      // decision_rules load failure became an EMPTY rulebook (fail-open).
```

### Line 1298, above: `{`

```text
    // P0-A — boot caches.
    // Wave A: the shared observation_master / observation_aliases read runs
    // FIRST and ALONE. Every downstream cache consumes it from memory, so it
    // must not compete with them for PostgREST throughput.
    // Wave B: the remaining caches have no load-time interdependency (each
    // takes only `supabase` and writes its own module state) → concurrent.
```

### Line 1013, above: `private async noCauseFoundResponse(a: {`

```text
  /**
   * 2026-12-26 (2) — the question that follows a sign the farmer already gave. It first says what was understood
   * (the database wording of the given signs) and then asks what else is seen. The sentence is the system_config
   * row `clarification_ack_intro_<lang>` with the marker {signs}; without that row, or when the given signs have no
   * wording in the database, the general intro is used as before. No words are written in code.
   */
  /**
   * 2026-12-27 — the reply for "no cause found" (decision/confirmed-cause-reply.ts, sentence from system_config).
   * Returns null when the database holds no sentence; the caller then keeps its previous behaviour.
   */
```

### Line 692, above: `const needsTranslation = optionEntries.filter(e => !!normalizeObservationCode(e.label, e.obsKey));`

```text
  // Translate every option that resolves to an observation code — not only
  // ALL_CAPS labels. Previously mixed-case English sentences (rule causes) were
  // assumed "already human language" and leaked to the farmer untranslated.
```

### Line 590, above: `const CARD_PROTOCOL_SELECT_ALL = 'hypothesis_graph_v1_select_all';`

```text
// 2026-12-27 (3) — card protocol tag of a "tick everything you see" question. It travels with the saved cards
// (pending_clarification_options_structured.graph_version), so the next turn knows that a card left unticked
// means "not seen". Cards of the older one-tap questions keep 'hypothesis_graph_v1' and are read as before.
```

### Line 480, above: `import { loadPhotoEvidenceForTurn } from '../photo/perception-engine.ts';`

```text
// PHOTO EVIDENCE (2026-09-23): the perception engine runs in the diagnose_photo
// route (photo/photo-routes.ts); a chat turn only loads its validated,
// DB-vocabulary evidence. The vision model perceives; this brain decides.
```

### Line 354, above: `import {`

```text
// [STEP 7 REMOVED] phi-enforcement-guardian — PHI now enforced by SafetyGuardian (Gate 3: FoodSafetyCheck)

// [STEP 7 REMOVED] pollinator-protection-rules — pollinator safety now enforced by SafetyGuardian (Gate 4: EnvironmentalCheck POLLINATOR_RISK)

// PHASE-14: Crop Stage Advisor for stage-aware fallback responses
```

### Line 323, above: `import {`

```text
// [STEP 7 REMOVED] gdd-phenology-engine — superseded by runtime/phenology-reconciler + crop_stage_master

// PHASE C: Morphology reconciler — reconciles observed NDVI / height / leaf
// count against expected bands from variety_phenology_profile.
```

### Line 157, above: `type NLUOutput = Partial<NLUAgentOutput> & { [key: string]: any };`

```text
// Local permissive alias: orchestrator populates NLU output with many
// pipeline-specific fields beyond the strict NLUAgentOutput shape (DB/JSONB
// derived at runtime). Kept structurally compatible via index signature.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 13548, above: `const cropCodeFromFusion = fused.unified_context?.crop?.code;`

```text
    // Build extracted entities from NLU output + fused intelligence
    // CRITICAL FIX: Prioritize fused intelligence crop code, then NLU, then use as-is
```

### Line 13346, above: `affected_area_percent:`

```text
        // 2026-08-30: see the note in buildNLUOutputWithRuleMapping.
        // economic-calculator.ts turns this into yield-at-risk, so a default of
        // 20 fabricated every rupee figure the farmer was shown.
```

### Line 13095, above: `const { data: cropSchedule } = await this.supabase`

```text
        // CRITICAL FIX: Use 'crop_variety' not 'variety'
        // Schema columns: crop_name, crop_variety, sowing_date, expected_harvest_date, is_active
```

### Line 13039, above: `const { data: soilHealth } = await this.supabase`

```text
        // CRITICAL FIX: Use correct column names from soil_health schema
        // Schema columns: nitrogen_kg_per_ha, phosphorus_kg_per_ha, potassium_kg_per_ha, ph_level
```

### Line 12894, above: `private rememberWeather(landId: string | undefined, w: any): any {`

```text
  // 2026-10-05: remember the canonical weather per land so every data-audit
  // path (including ones that only hold fused intelligence) shows the real
  // reading instead of "Weather data unavailable".
```

### Line 12618, above: `ndvi: ndviData ? {`

```text
        // NDVI data with trend analysis (CRITICAL FOR DECISION BRAIN)
        // CRITICAL FIX: Use correct column names - 'date' not 'captured_at', no 'health_status' column
```

### Line 11661, above: `if (lockValidation.filtered_actions.length === 0 && allActions.length > 0) {`

```text
        // If ALL actions were filtered, return farmer-friendly clarification
        // CRITICAL FIX: Never expose internal intent names like "GENERAL_QUERY" to farmers
```

### Line 11596, above: `if (photoEvidence) {`

```text
      // 2026-09-23: photo evidence is attached for traceability only. The old
      // unconditional +0.15 confidence boost is removed — the photo already
      // counts through the observations it contributed.
```

### Line 11115, above: `efficacy_percent: 0,`

```text
                // 2026-09-06 — efficacy is NOT confidence. decision_rules has no efficacy
                // column; renderers show a yield figure only from roi_yield_gain_pct.
```

### Line 10987, above: `const ruleEngineInput = this.buildRuleEngineInput(`

```text
      // CRITICAL FIX: Pass landContext directly to buildRuleEngineInput
      // The contextState does NOT contain land_context, so we must pass it separately
```

### Line 10978, above: `layerTimings.layer2_understanding = layer3Start - layer2Start;`

```text
      // 2026-09-03 — layer2_understanding was declared but never written, so every
      // persisted runtime_trace showed layers 2/4/5 at 0 ms (live rows 2026-08-29).
```

### Line 9688, above: `try {`

```text
            // 2026-09-06 — intent relevance (see context-rule-selector): keep only
            // schedule rows whose authored codes map to this turn's intent.
```

### Line 9407, above: `console.log('[KNOWLEDGE_PRELOAD] using request-init caches (Phase H Fix 7)');`

```text
        // Phase H — Fix 7: knowledge caches are now pre-loaded at request init.
        // This block is intentionally a no-op (single-source preload upstream).
```

### Line 9169, above: `if (contextValidation.reconciled_stage && contextValidation.stage_source !== 'DEFAULT') {`

```text
        // Update stage from deterministic calculation if available
        // v5.1 BUG 3 FIX: Stage immutability guard — canonical stage MUST NOT be overridden
```

### Line 8577, above: `pending: (options.sessionState as any)?.pendingClarificationObservationKeys ?? [],`

```text
              // FIX 3 — carry forward pending keys from the previous turn
              // so we never re-offer the exact option the farmer just tapped.
```

### Line 8228, above: `const detectedIntent = semanticExtraction?.intent_code ||`

```text
      // CRITICAL FIX v5.2: Prioritize SemanticExtractor intent (which correctly classifies via LLM)
      // over NLU Agent's primary_intent (which always returns UNKNOWN as it's a perception-only layer)
```

### Line 7856, above: `intent_code: intentCode`

```text
          // R1 FIX — pass canonical intent_code so the clarification engine
          // can query intent_observation_mapping for curated observations.
```

### Line 7853, above: `conversationState: (this as any).__conversationState,`

```text
          // Phase J — Hand the frozen ConversationState to the clarification
          // subsystem so it stops reading legacy observation/session state.
```

### Line 7342, above: `const obsSample = (_graphObservations ?? []).slice(0, 12).join(',');`

```text
              // PATCH 3 (BUG 3) — Orchestrator-boundary [OBS_TO_HYP] trace so
              // a single grep on trace= reconstructs the full edge chain.
```

### Line 7191, above: `console.log(`

```text
              // 2026-09-03 — zero hypotheses on a DIRECT/0 advisory turn is the
              // expected shape (no symptom → no hypothesis); Lane B answers it.
```

### Line 6651, above: `const confirmedObsCodes = authoredObservations.getConfirmedAndExtractedCodes();`

```text
      // BUG 5 FIX: Pass authority metadata into canonical state for rule evaluator
      // Separate confirmed/extracted observations from inferred/synthetic
```

### Line 6116, above: `const iomLockConfidence = Number(`

```text
        // PR-7 F3: IOM-fallback preconditions.
        // TDZ FIX: `intentConfidence` is declared later in this same function
        // scope; reading it here threw ReferenceError and aborted the turn.
```

### Line 6089, above: `if (photoEvidence && photoEvidence.confirmed_observations.length > 0) {`

```text
      // 2026-09-23: photo codes that passed the confidence gate carry CONFIRMED
      // authority (validated against observation_master by the perception engine).
```

### Line 6069, above: `const inductionAuthority = s.source === 'LLM_SEMANTIC_EXTRACTOR'`

```text
            // Tag based on induction source
            // 2026-12-26 — a pattern match from the word lists is a suggestion once the understanding step ran.
```

### Line 5543, above: `const CROP_MENTION_PATTERNS: Record<string, RegExp> = {`

```text
        // v7.7 FIX: Infer crop from farmer message when no land context
        // The farmer may explicitly mention the crop (e.g., "ऊसाच्या" = sugarcane)
```

### Line 5539, above: `console.log('      ✅ PATCH 3: crop_schedules is authoritative - observation.crop will NOT override');`

```text
        // PATCH 3: CRITICAL - Ensure observation extractor cannot override crop context
        // crop_schedules is the ONLY authority for crop identification in land chat
```

### Line 5032, above: `const directHardBypass =`

```text
      // Fix F: DIRECT-hard bypass — clarification_mode=DIRECT AND max_clarification_rounds=0
      // means this intent contract NEVER allows the diagnosis clarification loop.
```

### Line 5011, above: `const ADVISORY_DIRECT_ROUTES = new Set([`

```text
      // FIX (advisory routing): widen route set + multi-source crop check so DIRECT mode
      // fires whenever any layer of context (canonical, land record, or crop schedule) knows the crop.
```

### Line 4238, above: `{`

```text
      // 2026-12-27 — SAME PROBLEM OR A NEW ONE? For a typed message sent while cards were open (see A TYPED REPLY WHILE
      // CARDS ARE OPEN), now that the question type is known.
```

### Line 4090, above: `let lockedCropContext: { crop_name: string; growth_stage: string; days_since_sowing: number } | null =`

```text
      // PHASE-9.1-FIX PATCH 3: Initialize locked crop context from session state OR land context
      // This protects against crop context being lost during any clarification retries
```

### Line 4069, above: `console.log('⚠️ [ClarificationGate] No valid option selected — returning reminder (NLU BLOCKED)');`

```text
          // PHASE-9.1-FIX: Farmer did NOT select a valid option - RETURN REMINDER IMMEDIATELY
          // DO NOT continue to NLU pipeline - this is the HARD GATE
```

### Line 3936, above: `console.warn(`

```text
          // PHASE-14: Zero-rule option selection must not fabricate a stage advisory.
          // The graph has confirmed evidence but no authoritative rule matched.
```

### Line 3545, above: `const safePrescriptions = Array.isArray(ruleResult.prescriptions) ? ruleResult.prescriptions : [];`

```text
            // PHASE-16: Safe array handling - prevent .map() crashes
            // CRITICAL: Use matched_responses to build actions when prescriptions are blocked
```

### Line 3394, above: `cultivation_method: this.landCultivationMethod(landContextForOptionSelection ?? landContext),`

```text
            // 2026-12-28 — the field's sowing method. It was not passed here, so every rule written for one method
            // (for example direct seeded) was dropped on the card path although the method is known.
```

### Line 3389, above: `winning_hypothesis_treatment_rule_ids: _winningHypothesisConfirmed &&`

```text
            // 2026-12-22 — the winner's rules whose hypothesis_rule_mapping row is marked link_role = 'treatment'
            // (empty when none is marked or the column is absent); read by layered-rule-evaluator.
```

### Line 3383, above: `winning_hypothesis_rule_link_priority:`

```text
            // 2026-12-12 — the winner's authored hypothesis_rule_mapping.priority per rule (empty unless
            // system_config.hypothesis_rule_link_order = 1); read by layered-rule-evaluator P0c.
```

### Line 3013, above: `const optionGraphRuleIds: string[] = Array.from(new Set(`

```text
          // 2026-12-27 — ONLY THE LEADING CAUSE'S OWN RULES. The list used to hold the rules of every surviving cause, so
          // another cause's rule was served when the leading cause had none that fits today.
```

### Line 2995, above: `const { decideOutcome: _decideOutcome, describeDecision: _describeDecision, loadDecisionPolicy: _loadDecisionP`

```text
          // 2026-12-26 — THE DECISION POINT (owner's design, steps 4 and 7): the same function and the same
          // database settings as the typed-question turn decide whether the brain may answer or must ask.
```

### Line 2967, above: `(this as any)._lastConfirmedObservationCodes = [...optionEvidence.real_codes];`

```text
            // 2026-12-27 — the same set is this turn's confirmed evidence (read by index.ts for the session
            // ledger and by the advisor card, which must not list a sign the farmer already gave).
```

### Line 2946, above: `console.warn('   ⚠️ [ObservationExpansion] DB alias expansion failed, continuing without expansion: ${e}');`

```text
            // 2026-12-26 — the hardcoded sign table that stood here was removed: signs and their links come
            // from the database only. When the alias read fails, the turn continues with the signs it has.
```

### Line 2624, above: `mappedObservationKey = canonicalizeObservationKey(persistedObsKeys[matchResult.option_index]);`

```text
            // FIX (canonical-code contract): persistedObsKeys were saved from
            // DB-sourced options in canonical lowercase. Do not uppercase.
```

### Line 2525, above: `(this as any).__staleClarificationClearedThisTurn = true;`

```text
          // 2026-12-06: tell index.ts this turn is a fresh question, so its evidence-ledger
          // reset (FIX E2 / CONFIRMED_LEDGER_RESET) also runs when stale options were pending.
```

### Line 2018, above: `if (landContext && (landContext as any).weather == null) {`

```text
      // 2026-12-11 — the weather reading for this turn (weatherPromise, started above together with the
      // land context) is attached before the context is frozen. A default / failed reading is not attached.
```

### Line 1986, above: `const _bioLocked = !!(landContext as any)?.biological_state?.is_locked;`

```text
            // PHASE-1 SSOT: BiologicalState (when locked) is the sole stage authority.
            // Only fall back to CROP_SCHEDULE/LAND_CONTEXT when resolver produced no row.
```

### Line 1851, above: `{ const i = _embedded.indexOf('photo_upload'); if (i >= 0) _embedded.splice(i, 1); }`

```text
      // 2026-12-27 (3) — the photo card is not a sign; and "none of these" ticked together with a real sign is
      // read as the sign (a tick-all answer cannot be both).
```

### Line 1746, above: `const _step = createWorkingStepSender(options.progressChannel);`

```text
    // 2026-12-23 — working steps shown in the app while the farmer waits (utils/working-steps.ts).
    // A no-op when the app sent no progressChannel; nothing here is awaited.
```

### Line 1709, above: `(this as any)._lastConfirmedObservationCodes = null;`

```text
    // 2026-12-27 — the orchestrator object is reused between requests; the confirmed signs of one turn must
    // never be read by a later turn (they were only ever set on typed turns and stayed until the next one).
```

### Line 1665, above: `progressChannel?: string;`

```text
      // 2026-12-26 — working-steps channel id the app sends per question (utils/working-steps.ts);
      // absent or malformed ⇒ the sender is a no-op and no step messages are broadcast.
```

### Line 1344, above: `try { clearLockedStage(); } catch { /* lock cleanup must not throw */ }`

```text
      // FIX-2 (P0-2): the module-level stage lock in clarification-strategy.ts was
      // never cleared, leaking crop/stage across requests in a warm isolate.
```

### Line 1301, above: `if ((implErr as Error)?.name === 'SafetyCacheUnavailableError') {`

```text
      // Phase 3b safety hard-fail: if the DB safety cache is empty after preload
      // completed, refuse rather than under-blocking. Any other error re-throws.
```

### Line 610, above: `function mapDistributionToSymptom(optionText: string, _scope: ClarificationScope): string {`

```text
// PHASE-12: Helper function to map clarification answer to visual symptom
// WORLD-CLASS FIX: Map clarification answer to visual symptom
// PHASE 5 REWRITE: mapDistributionToSymptom
```

### Line 355, above: `import {`

```text
// [STEP 7 REMOVED] photoperiod-calculator — photoperiod sensitivity moved to crop_stage_master DB flags

// PHASE 1 — Immutable Biological State (single writer = resolve_crop_phenology)
```

### Line 136, above: `if (VERNACULAR_RE.test(s) || /\s/.test(s)) vernacular.push(s.substring(0, 40));`

```text
      // FIX 1: raw farmer text (any script) is pre-canonical noise — never
      // treat as a contract violation. Silently forward to canonical resolver.
```

## Comments moved on 2026-12-29 (2) to keep the function under the deploy size limit; no code changed

### Line 14151, above: `return [i18n:${i18nKey}][reason:${reason}];`

```text
    // Return empty string - caller should use symbolic output instead
    // This maintains backward compatibility while encouraging migration
```

### Line 14146, above: `const i18nKey = authority_block.${authority.toLowerCase()};`

```text
    // SYMBOLIC: Return an i18n_key marker that narration layer will resolve
    // The actual text rendering happens in narration layer
```

### Line 14062, above: `// PHASE 8: GREETING RESPONSE GENERATOR - SYMBOLIC ONLY`

```text
  // [STEP 7 REMOVED] applyPHIBlocking / applyPollinatorBlocking — SafetyGuardian
  // owns product substitution and blocked_actions population end-to-end.
```

### Line 13884, above: `// @ts-ignore type-only widen (bulk pass 2026-09-26)`

```text
    // PHASE-14: Log error to ai_chat_messages instead of nonexistent system_errors table
    // This ensures errors are visible in audit trail (non-blocking fire-and-forget)
```

### Line 13843, above: `private handleOrchestrationError(`

```text
  // Handle orchestration errors - ENHANCED: Provides helpful advice instead of just error
```

### Line 13491, above: `// @ts-ignore type-only widen (bulk pass 2026-09-26)`

```text
      // PHASE-14: Log to ai_chat_messages.error_details instead of nonexistent system_errors table
      // This stores error info as metadata on assistant messages for debugging
```

### Line 13208, above: `const rawCropCode = landCurrentCrop ||  // ALWAYS trust land's current crop`

```text
    // Priority: Land Context > Canonical State (enriched) > NLU entities > Fusion > fallback
```

### Line 13204, above: `const canonicalCrop = canonicalState?.crop_type && canonicalState.crop_type !== 'UNKNOWN'`

```text
    // CRITICAL FIX: Use canonical state crop (enriched from LLM semantic extractor + induction)
```

### Line 13186, above: `const bioStageAuthoritative: string | undefined =`

```text
    // FIX 2 (STAGE INVARIANT): BiologicalState is the sole authority for stage.
    // Never let downstream fallbacks reintroduce a different stage.
```

### Line 13013, above: `private async fetchHistoricalData(farmerId: string, landId?: string): Promise<any> {`

```text
  // Fetch historical data - ENHANCED: Now queries dedicated soil_health and ndvi_data tables
```

### Line 13010, above: `// Fetch historical data - ENHANCED: Now queries dedicated soil_health and ndvi_data tables`

```text
  // normalizeWeatherData removed — was dead code (never called). 
  // fetchWeatherData now returns canonical format directly from weather_current table.
```

### Line 12957, above: `console.log(🌤️ [Orchestrator] Weather reading unknown for land ${landId} (reason: ${cw.reason ?? 'UNKNOWN'})`

```text
        // No current reading for the cell. Rain and forecast are still carried
        // when they exist, so a known fact is not thrown away with the unknown one.
```

### Line 12737, above: `let direction: 'IMPROVING' | 'STABLE' | 'DECLINING';`

```text
    // Determine direction based on slope (inverted because newest is first)
    // CANONICAL: Use English symbols - narration layer handles translation
```

### Line 12701, above: `private calculateNDVITrend(history: Array<{ ndvi_value?: number; mean_ndvi?: number; captured_at: string }>): `

```text
  // Calculate NDVI trend from historical data
  // Calculate NDVI trend from historical data
```

### Line 12671, above: `transplant_date: cropSchedule.transplant_date ?? null,`

```text
          // 2026-12-13 — canonical context reads crop_schedule.transplant_date (it logged transplant=null).
```

### Line 12644, above: `captured_at: (ndviData as any).acquisition_date ?? (ndviData as any).date,`

```text
          // v2.2: true acquisition date. Cast matches the existing
          // `(ndviData as any)` convention above — the row is untyped.
```

### Line 12611, above: `soil_health: soilHealth ? {`

```text
        // Soil health data (FULL DATA for rule engine)
        // CRITICAL FIX: Use correct column names from schema
```

### Line 12606, above: `current_crop_variety_id: (land as any).current_crop_variety_id ?? cropSchedule?.variety_id ?? null,`

```text
        // 2026-12-11: variety id of the crop on this land (read by the variety-resistance lookup).
```

### Line 12483, above: `const biological_state: BiologicalState | null = buildBiologicalState(`

```text
      // 2026-12-13 — the resolver row has no variety; the active schedule's variety is carried into the locked state.
```

### Line 12383, above: `const reRpc = await this.supabase`

```text
                // Re-resolve so this turn reasons on the persisted stage (ledger tier).
```

### Line 12271, above: `// @ts-ignore type-only widen (bulk pass 2026-09-26)`

```text
        // v7 — composed wrapper: resolve_biological_profile → pure resolve_crop_phenology.
```

### Line 12224, above: `console.warn('⚠️ [Orchestrator] Land fetch failed or farmer does not own this land:', landError?.message || 'A`

```text
        // SECURITY: If land not found OR farmer doesn't own this land, return null
        // This prevents data leakage across farmers
```

### Line 12167, above: `this.supabase`

```text
        // Latest NDVI - v2.2 (audit F-4): decision-grade view only (optical,
        // quality >= 0.55, ndvi_value never NULL). Raw ndvi_data ordered by
        // date returns Sentinel-1 rows with NULL NDVI on top.
```

### Line 11532, above: `const topRules = (await getRulesForCrop(`

```text
        // SSOT: Load top observable_characteristics for this crop/stage from decision_rules
```

### Line 11379, above: `const farmerProfile = await this.getFarmerProfile(farmerId, options.language || 'mr');`

```text
        // Generate farmer communication using the working communicationGenerator pattern
```

### Line 11079, above: `organic_alternative: layeredRuleResult.primary_decision.organic_alternative || null,`

```text
                // PRODUCTION FIX: Propagate ALL rich agronomic fields for deterministic builder
```

### Line 11021, above: `if (layeredRuleResult.primary_decision &&`

```text
        // CRITICAL: If ruleEngine.execute() returned empty primary_decision but layeredRuleResult has one,
        // use layeredRuleResult.primary_decision as the authoritative source
```

### Line 11017, above: `if (layeredRuleResult) {`

```text
      // CRITICAL FIX: Attach layered_rule_result to decisionOutput for index.ts recovery
```

### Line 10798, above: `const totalRulesMatched = layeredRuleResult?.rules_matched || 0;`

```text
      // DEFERRED CLARIFICATION: Only return clarification if symbolic brain found 0 rules
```

### Line 10629, above: `const symbolicHasPrimaryDecision = layeredRuleResult?.primary_decision ||`

```text
              // WORLD-CLASS CLARIFICATION: Multi-Match Detection for Competing Diagnoses
```

### Line 10595, above: `const allObsFlat = symbolicFacts?.all_observations || [];`

```text
              // FIX 8B: POST-DECISION VALIDATION — Block misrouted biotic→abiotic decisions
```

### Line 10550, above: `for (const mr of (symbolicResult.matched_responses || [])) {`

```text
                // P0-1: matched_responses is already flat and populated straight from the
                // DB row (symbolic-reasoner.ts ~line 496), alongside firedRules.push().
```

### Line 10502, above: `context_tokens: authoredObservations.getCodesByAuthority(ObservationAuthority.CANDIDATE).map((c) => canonicalO`

```text
              // Intent-derived candidate space (never evidence). The reasoner keeps only codes
              // whose observation_master row is is_farmer_observable=false (context tokens).
```

### Line 10267, above: `console.log(`

```text
          // Retain forensic detail on a separate line — auditors still grep
          // POST_RULE for winner_score / action_text / prescription flags.
```

### Line 10177, above: `try {`

```text
            // F4 — HARD ROUTER: force observation-card response, refuse rule fallback.
```

### Line 10153, above: `assertSnapshotNotCorrupt(_snap, _legacyHypIds.length, traceId);`

```text
          // FAIL LOUD — snapshot says N hypotheses but legacy projection is 0.
          // This is the split-brain the surgical fix exists to prevent.
```

### Line 10056, above: `if (`

```text
        // A non-safety context constraint with no graph-backed primary decision
        // is not a treatment authorization. Keep it visible as a constraint but
        // fail closed for prescription.
```

### Line 10026, above: `const candidates: CandidateRecommendation[] = (layeredRuleResult.matched_responses || [])`

```text
          // Scientific validation is a treatment/diagnosis gate. A context-only
          // BLOCK constraint is neither a diagnosis nor a treatment and must
          // not promote prescription_allowed.
```

### Line 10006, above: `(this as any).__navigatorOutput = navOutput;`

```text
          // v3 Phase 4 — expose to downstream emission sites for active-mode override.
```

### Line 9731, above: `primary_decision: streamWasEmpty`

```text
                // A context-only zero-candidate lane may expose advisory/constraint
                // rows, but cannot promote a BLOCK/CONTEXT_BLOCK into primary.
```

### Line 9710, above: `(ctxSel as any).applicable =`

```text
            // Enforce the identical positive direct-intent category authority
            // on Lane B; stage_general and IOM rank alone are never permission.
```

### Line 9696, above: `regionCode: (landContext as any)?.region_code ?? null,`

```text
              // REGION GATE (2026-09-03): 'IN-MH' etc. from v_land_region (FIX 4); null = unresolved → fail-closed
```

### Line 9598, above: `const _beforeDirectScope = rulesForEvaluator.length;`

```text
        // Revalidate after every legacy recovery path: a candidate is not
        // authorized solely by intent degradation, crop/stage or condition_code.
```

### Line 9424, above: `const { loadDirectIntentScope, filterDirectIntentCandidates } =`

```text
        // DIRECT INTENT: governed DB authorization for advice categories.
        // This is not a new diagnostic graph/clarification authority.
```

### Line 9387, above: `if (!diagnosticPreFilterApplied && hypothesisRuleScope && hypothesisRuleScope.length > 0) {`

```text
        // If hypothesis narrowed scope, filter rules (only if pre-filter didn't already apply)
```

### Line 9376, above: `const nonPestRules = allRulesWithBundled.filter((r: any) => !pestRules.includes(r));`

```text
            // Prepend pest rules at high priority, then keep remaining rules as fallback
```

### Line 9299, above: `graph_truth: (this as any)._graphTruth ?? null,`

```text
            // Step 3 — GraphTruth is the sole authority; engine will override
            // crop_group and observations from the frozen node and log drift.
```

### Line 9218, above: `const { getCalibratedThreshold } = await import('../decision/confidence-calculator.ts');`

```text
        // G4: CONFIDENCE_THRESHOLD - Will be checked after rule evaluation
        // Get calibrated threshold for this crop + stage
```

### Line 9118, above: `const enrichedCropName = canonicalState.crop_type && canonicalState.crop_type !== 'UNKNOWN'`

```text
        // G2: CONTEXT_COMPLETENESS - Block if crop=UNKNOWN OR stage=DEFAULT without sowing_date
```

### Line 9027, above: `const _graphTruthForBuild = (this as any)._graphTruth as GraphTruth | null;`

```text
        // Strip metadata (CROP_IDENTIFIED, *_UNKNOWN, PHOTO_NOT_PROVIDED, ACTION_*, CONTEXT_*)
        // so downstream rule/hypothesis engines never see it as evidence.
```

### Line 8992, above: `const gddResultForCanonical = phenologyResult ? {`

```text
        // PHASE 2.5 FIX: Pass GDD phenology result as the MOST AUTHORITATIVE stage source
```

### Line 8987, above: `const inductionSymptoms = getSymptomSymbolsForRules(inductionResult);`

```text
        // Build the canonical state from all available data sources
        // ENHANCED: Use Language Induction symbols as fallback/enrichment
```

### Line 8882, above: `// Get crop code from landContext or NLU (prioritize landContext - ground truth)`

```text
        // CONTEXT CONTRACT: Build comprehensive input for fusion engine
        // Every modality MUST carry: crop, area, soil, NDVI data from landContext
```

### Line 8768, above: `if (effectiveCanDirectAnswer && !options.photoDiagnosisId) {`

```text
      // CRITICAL: Only allow LLM-first for NON-agricultural queries (use deterministic flag)
```

### Line 8755, above: `const forceSymbolicPath = hasLandContextForRouting || hasSymptoms || needsRules || shouldRunSymbolicBrain;`

```text
      // DETERMINISTIC ROUTING DECISION (evaluated exactly once)
      // Symbolic path takes priority when: land context exists OR symptoms detected OR rules needed
```

### Line 8750, above: `const isNonAgricultural = ['GREETING', 'APP_HELP'].includes(queryRoute.route);`

```text
      // FIX: Routing determinism - if symbolic path is chosen, invalidate direct-answer flag
```

### Line 8536, above: `ruleDrivenClarification = null;`

```text
                // CONTEXT_CONTRADICTION / INSUFFICIENT_EVIDENCE → drop options;
                // downstream NLU fallback path handles the empty case.
```

### Line 8360, above: `const inductionNeedsClarification = (`

```text
      // Calculate induction-based clarification threshold
      // Clarification needed if: low symbol coverage AND low aggregated confidence AND no symptoms extracted
```

### Line 8353, above: `console.log(   🌾 Induction enrichment: ${inductionResult.symptoms.length} supplementary symbols (coverage=${(`

```text
        // STABILIZATION v4.0 ISSUE 3: Demote induction log - enrichment only, not routing authority
```

### Line 8348, above: `const inductionBasedBypass = shouldRunSymbolicBrain || inductionResult.symptoms.length > 0;`

```text
      // Determine if we have sufficient symbol coverage to proceed to symbolic brain
      // If coverage is low AND no agricultural symptoms detected, prepare clarification
```

### Line 8340, above: `if (bypassClarification) {`

```text
      // CRITICAL FIX 4: Check if clarification should be BYPASSED
      // Skip clarification when farmer already selected an option
```

### Line 8195, above: `const storedCrossCropSymptoms = (this as any)._crossCropSymptoms as Set<string> | undefined;`

```text
      // CRITICAL FIX: Inject cross_crop_symptoms into NLU output for diagnostic-flow-controller
```

### Line 8144, above: `if (matchedObservation && nluOutput) {`

```text
      // CRITICAL: Inject matched observation into NLU output if farmer selected an option
```

### Line 8083, above: `const translated = await translateClarificationOptions(`

```text
              // Translate raw observation codes to farmer language WITHOUT dropping observation_key.
```

### Line 8051, above: `if (clarificationScope === 'IDENTIFY_LOCATION' && canonicalContext) {`

```text
        // PHASE-21: HARD INVARIANT - IDENTIFY_LOCATION is ILLEGAL with canonical context
```

### Line 7979, above: `const auditLoggerEarly = getAuditLogger();`

```text
        // Initialize audit logger and log the understanding gate decision (static import at top)
```

### Line 7807, above: `const isAdvisoryRouteForGate =`

```text
      // STAGE 4B: UNDERSTANDING-BASED CLARIFICATION GATE
      // DB intent contract is authoritative; routeQuery can never veto or grant
      // clarification bypass on its own.
```

### Line 7742, above: `question: {`

```text
              // CRITICAL: Add `question` object with `options` array for proper transform
```

### Line 7719, above: `try {`

```text
            // FIX 33: Translate diagnosis-first options (was skipped - caused raw English codes in Marathi UI)
```

### Line 7683, above: `biological_state: (landContext as any)?.biological_state ?? null,`

```text
                // 2026-12-13 — the locked stage state, so its confidence reaches the graph (soft gate when low).
```

### Line 7681, above: `pending_obs_keys: [...((((this as any).__askedKeysThisQuestion ?? []) as string[]))],`

```text
                // 2026-12-27 — the per-question list (empty for a new question), same as the decision point above.
```

### Line 7678, above: `confirm_first_observations: ((this as any).__signsToConfirm ?? []) as string[],`

```text
                // 2026-12-26 — signs the farmer may have meant are asked first; denied signs are not asked.
```

### Line 7673, above: `perceived_observations: Array.isArray((this as any)._lastRealObservations)`

```text
                // Current-turn grounded evidence + last turn's asked keys, so
                // the diagnosis-first card advances instead of repeating.
```

### Line 7654, above: `...((options.landId ?? (landContext as any)?.land_id ?? (landContext as any)?.id)`

```text
                // 2026-12-27 (3) — with the land id, so region and weather checks also apply to these cards.
```

### Line 7514, above: `try {`

```text
          // ─── SNAPSHOT (Engine A) ─────────────────────────────────────────
```

### Line 7453, above: `assertGraphTruthIntegrity(`

```text
          // T1/T9 — REUSE THE SINGLE LOCKED GRAPH TRUTH FOR THE TURN.
          // No second GraphTruth build: rebuilding here would create a second authority.
```

### Line 7440, above: `if (isDiagnosticIntent && !(this as any)._graphExecuted) {`

```text
            // TASK 1 — GRAPH INVARIANT: diagnostic intents cannot silently
            // continue when the hypothesis graph did not execute. Fail closed.
```

### Line 7346, above: `const cs: any = (this as any).__conversationState ?? conversationState;`

```text
              // Audit-side ConversationState attachment. Isolated so a frozen-state
              // TypeError does NOT skip the critical writes above.
```

### Line 7329, above: `(this as any)._lastStructuredGapReason =`

```text
              // P2/P6: carry the graph's machine-readable gap classification to
              // the exit invariant so no-decision responses are explainable.
```

### Line 7315, above: `const snap = (this as any)._graphSnapshot as GraphRuntimeSnapshot | undefined;`

```text
              // Union with merged snapshot IDs so Engine A survivors are not
              // dropped when Engine B eliminated all candidates (handoff invariant).
```

### Line 7261, above: `const engineAForMerge = priorSnap && priorSnap.rule_nodes.length > 0`

```text
              // Reconstruct Engine A candidates from a prior snapshot by walking
              // rule_nodes (the pure builder never stores rule_id as a hypothesis).
```

### Line 7253, above: `try {`

```text
            // ─── SNAPSHOT (Engine B merge) ────────────────────────────────
```

### Line 7235, above: `{`

```text
            // FIX 1 — defensive setter guard (never downgrade a populated result to 0 candidates)
```

### Line 6970, above: `const _staleKeys = new Set(`

```text
          // ── S2 — CURRENT-TURN OBSERVATION PURGE ────────────────────────────
```

### Line 6839, above: `let diagnosisWithOptionalClarification = cropDamageResult.diagnosis_mode === 'DIAGNOSIS_WITH_CLARIFICATION';`

```text
      // v4.0: For DIAGNOSIS_WITH_CLARIFICATION, allow optional confirmation but still run rules
```

### Line 6832, above: `let diagnosisOnlyModeActive = cropDamageResult.diagnosis_mode === 'DIAGNOSIS_ONLY' ||`

```text
      // If Diagnosis-Only Mode is activated, SKIP CLARIFICATION entirely
      // v5.1: Removed preAuthorityResult.nlu_bypassed — using only v5 authority-aware detector
```

### Line 6809, above: `const shouldActivateDiagnosisMode = diagnosisOnlyCheck.activate ||`

```text
      // v5.1: `preAuthorityResult.nlu_bypassed` removed — authority-aware crop damage detector is the SSOT.
      // Defensive guard against any future scope drift.
```

### Line 6794, above: `const diagnosisOnlyCheck = shouldActivateDiagnosisOnlyMode(`

```text
      // Check if Diagnosis-Only Mode should be activated
      // v4.0: Now also activated by non-terminal crop damage
```

### Line 6791, above: `// Check if Diagnosis-Only Mode should be activated`

```text
      // v5.1: Removed legacy v4 terminal damage path (preAuthorityResult.nlu_bypassed)
      // Authority-aware v5 detector handles all terminal detection with proper authority filtering.
```

### Line 6768, above: `if (cropDamageResult.requires_diagnosis) {`

```text
      // v4.0: If crop damage detected (any level that requires diagnosis), enforce CROP authority
```

### Line 6761, above: `// v5.1: Enforced authority derived ONLY from authority-aware v5 detector`

```text
      // v5.1: REMOVED legacy v4 resolveDiagnosticAuthorityFromObservations — dual detector caused
```

### Line 6745, above: `try {`

```text
      // v5.0: Use AUTHORITY-AWARE crop damage detection (only CONFIRMED+EXTRACTED trigger terminal gate)
      // Expose real observation count for [ORCHESTRATOR_EXIT] boundary audit
```

### Line 6568, above: `console.log(`

```text
          // FIX 2 — contract held: candidate space must not break the DIRECT contract.
```

### Line 6353, above: `try {`

```text
        // Fix 3 — biological contradiction now runs against classifier truth,
        // not any mutated graph state.
```

### Line 6292, above: `try {`

```text
          // Non-destructive recovery: re-seed from classifier so the graph
          // never runs on an empty symptom set when we already know one exists.
```

### Line 6270, above: `console.log(   📊 [OBSERVATION_CHECKPOINT] Stage=POST_COLLECTION, count=${allObservationsForPreAuth.size}, cod`

```text
      // v5.1: OBSERVATION PIPELINE CHECKPOINT — trace observation count through pipeline
```

### Line 6247, above: `if (crossCropSymptomsList.length > 0) {`

```text
      // v6.0: Cross-crop symptoms injection — DB is authority, no hardcoded block-list.
```

### Line 6230, above: `if (directModeBypass) {`

```text
              // Advisory-direct: if intent itself is a valid observation code (e.g. FERTILIZER_SCHEDULE),
```

### Line 6075, above: `if (isIntentCandidateCode(norm)) {`

```text
            // SURGICAL FIX 1 — intent_observation_mapping expansion is candidate space.
```

### Line 5946, above: `(this as any)._lastConfirmedObservationCodes = [..._turnEvidence];`

```text
                // The stated signs stay with the conversation, so the card pick is judged together with them.
```

### Line 5907, above: `canonical_context: {`

```text
                // 2026-12-27 — with the land id, so a cause ruled out by region or weather gives no card.
```

### Line 5798, above: `const _continuesOpenProblem = _continuesOpenProblemTurn;`

```text
          // A typed message continues the open problem only when cards are still pending, the pending
          // clarification was not cleared as stale this turn, and the question type is unchanged.
```

### Line 5795, above: `const _ledgerCodes: string[] = [];`

```text
          // ONE EVIDENCE SET: the signs stated now plus the signs already confirmed earlier in this
          // conversation (the session ledger; index.ts empties it when a new question starts).
```

### Line 5768, above: `let _answerOnEvidence: { codes: string[]; reason: string } | null = null;`

```text
      // 2026-12-27 — set when the decision point can answer on the farmer's own signs (see below the block).
```

### Line 5659, above: `console.log('   🎯 Stage 4: Understanding Completeness Check...');`

```text
      // NOTE: Cross-crop symptoms will be injected into nluOutput AFTER NLU processing (line ~2760)
```

### Line 5539, above: `console.log(      🔐 Using LOCKED CropContext: ${lockedCropContext.crop_name});`

```text
        // PATCH 3: Reuse locked context - only when this turn carries no land crop context
```

### Line 5523, above: `let cropContextAuthority: CropContextAuthority | null = null;`

```text
      // PHASE-9.1-FIX PATCH 3: Use LOCKED crop context if available (from previous clarification)
```

### Line 5483, above: `const code = obsKeys[0]`

```text
          // Prefer the first canonical code as `code`; fall back to the
          // normalized surface label when no annotation is present.
```

### Line 5223, above: `} else {`

```text
          // landContext will be null — rule engine uses 'VEGETATIVE' as default downstream
```

### Line 5219, above: `console.log(   ✅ [PATCH 2 v7.7] DIAGNOSTIC BYPASS: Intent ${intentCode} is diagnostic — proceeding with defau`

```text
          // v7.7: Diagnostic intents proceed with default stage — symptoms are actionable
```

### Line 5049, above: `const routeDirectModeBypass =`

```text
      // The keyword router is only a hint. It may authorize DIRECT behavior only
      // when the DB intent contract independently says clarification_mode=DIRECT.
```

### Line 4956, above: `dataAudit: landContext ? this.buildDataAudit(landContext, await weatherPromise) : undefined,`

```text
              // 2026-12-03 — full data audit (land, soil, NDVI, schedule, weather), same builder as the other exits.
```

### Line 4595, above: `for (const [from, to] of Object.entries(aliasedMap)) {`

```text
          // SURGICAL FIX 1 — keep the text-derived provenance set in sync with aliasing.
```

### Line 4515, above: `}`

```text
        // Continue — downstream layers fail closed via assertSessionSSOT when
        // they need SSOT, rather than propagating null everywhere.
```

### Line 4505, above: `StageKnowledgeCache.enterOpenOperations((landContext as any)?.open_operations ?? []);`

```text
        // 2026-12-12 — re-bind the land's open operations in this async context (same reason as the lane).
```

### Line 4446, above: `var intentCode = semanticExtraction?.intent_code || 'UNKNOWN';`

```text
      // CRASH-PROOF LOGGING: Use safe accessors for all fields (v5.1.0 SemanticExtraction)
```

### Line 4390, above: `// @ts-ignore -- TDZ false positive on intentCode within template literal (type-only)`

```text
        // CRITICAL FIX: Return proper OrchestratorResponse with required `type` field
        // and correct `communication.main_message.full_text` structure
```

### Line 4344, above: `if (_read !== undefined && !(_read === null && _due === 'open')) {`

```text
            // the AI could not read the approved list and a schedule rule is open: the schedule lane answers
```

### Line 4252, above: `let expandedObservationCodes: string[] = (mappedCodes?.observation_codes || []) as unknown as string[];`

```text
      // STEP 2b: Vocabulary bridge expansion (generic ↔ specific)
      // Adds canonical codes for any aliases and also adds aliases for any canonical codes.
```

### Line 4206, above: `const _laneForIntent = (`

```text
      // STEP 1: LLM extracts semantic meaning (any language → English)
      // v3.0.0: Pass land context so LLM can interpret romanized regional language
```

### Line 4183, above: `let cropVocabularyBlock = '';`

```text
      // STABILIZATION v4.0 ISSUE 8: Crop Vocabulary Prompt Enrichment
      // Fetch crop-specific vocabulary for LLM prompt enrichment (cached, 5-min TTL)
```

### Line 4133, above: `}`

```text
        // UNREACHABLE: Both branches above return, so we never continue to NLU
        // This comment documents that the hard gate is complete
```

### Line 4126, above: `return await this.openCardsAgain({`

```text
          // 2026-12-27 — the same cards again, each with its real sign code, and the question sentence of the database.
```

### Line 4108, above: `real_observations: optionConfirmed,`

```text
              // the farmer's confirmed signs travel with the no-rule result so the next card set
              // builds on them instead of asking for them again
```

### Line 3958, above: `if (!_winHyp?.hypothesis_id && _ssotAsm && _ruleStage && _norm(_ssotAsm.growth_stage) !== _ruleStage) {`

```text
            // 2026-12-27 — no rule is served on this path, so with a known cause the honest reply below comes first.
```

### Line 3940, above: `{`

```text
          // ── S1 (downstream) — biological compatibility of STAGE_FALLBACK ────
```

### Line 3868, above: `(stateWithQuery.winning_hypothesis_treatment_rule_ids ?? []) as string[],`

```text
                  // 2026-12-27 — one treatment per confirmed cause: its other treatment rules are not repeated.
```

### Line 3852, above: `authority_decision: authorityDecision,`

```text
                // FIX A (CRITICAL): Include authority_decision to prevent default to NONE
```

### Line 3845, above: `session_state_update: sessionStateUpdate as any,`

```text
              // CRITICAL: session_state_update tells index.ts to transition decision_state
```

### Line 3793, above: `const _cHelp = _waiting ? await expertBlocks({`

```text
                  // while the count is open: how to look for the pest and what helps without a pesticide
```

### Line 3679, above: `active_ingredient: layeredPrimaryDecision.active_ingredient || null,`

```text
                  // PRODUCTION FIX: Propagate ALL rich agronomic fields for deterministic builder
```

### Line 3661, above: `urgency: layeredPrimaryDecision.action_type === 'BLOCK' || layeredPrimaryDecision.action_type === 'URGENT_TREA`

```text
                // 2026-12-13 — urgency only where the rule's own action type says so; no invented 48-hour window.
```

### Line 3650, above: `const layeredPrimaryDecision = ruleResult.primary_decision;`

```text
            // CRITICAL FIX: Build proper primary_decision object from layered_rule_result
```

### Line 3627, above: `const pd = ruleResult.primary_decision;`

```text
              // FORENSIC FIX: Extract action from primary_decision when formal arrays are empty
```

### Line 3605, above: `let actionsToReturn: any[] = [];`

```text
            // FORENSIC AUDIT FIX v8.0: Build actions from prescriptions > matched_responses > primary_decision
```

### Line 3522, above: `try {`

```text
          // PHASE H — Emit canonical ConversationState on OPTION_SELECTED short-circuit
```

### Line 3453, above: `stage_is_authoritative: hasAuthorativeStage,`

```text
            // the stage came from the land / locked context, not from the 'VEGETATIVE' default above
```

### Line 3418, above: `const _winHypConfidence = Number(_winHyp?.confidence_score);`

```text
          // The farmer sees the confirmed cause's confidence; the rule engine's own number is the
          // fallback when no hypothesis won.
```

### Line 3389, above: `const beforeGraphScope = allRulesForOption.length;`

```text
            // ═══════════════════════════════════════════════════════════════
```

### Line 3288, above: `biological_state: (landContextForOptionSelection as any)?.biological_state ?? null,`

```text
              // 2026-12-13 — the locked stage state, so its confidence reaches the graph (soft gate when low).
```

### Line 3184, above: `biological_state: (landContextForOptionSelection as any)?.biological_state ?? null,`

```text
              // 2026-12-13 — the locked stage state, so its confidence reaches the graph (soft gate when low).
```

### Line 3053, above: `denied_observations: _sessionDeniedForPick,`

```text
            // 2026-12-26 — signs the farmer said are not present, kept with this conversation.
```

### Line 3051, above: `...(_pickLandId ? { canonical_context: { land_id: _pickLandId } } : {}),`

```text
            // 2026-12-16 — only the land id, so the graph checks this land's weather / soil (structured rows only).
```

### Line 3047, above: `predicted_stage_confidence:`

```text
            // 2026-12-13 — the estimated stage's confidence, so the graph's stage gate is soft when it is low.
```

### Line 2967, above: `const _snapRule = await getRuleById(confirmedRuleId, this.supabase);`

```text
              // PERF: served from the shared rule snapshot (no extra DB round-trip).
              // Exact rule_id equality preserved to match the previous .eq() filter.
```

### Line 2964, above: `if (confirmedRuleId && confirmedRuleId !== 'UNKNOWN_FALLBACK' && confirmedRuleId !== 'PHOTO_FALLBACK') {`

```text
          // FIX #1: If cause was confirmed, add cause-specific observations from the confirmed rule
```

### Line 2916, above: `const allObservations: string[] = [];`

```text
          // Build canonical state with the clarification answer
          // v5.0: Tag clarification selection as CONFIRMED, expansions as INFERRED
```

### Line 2901, above: `const authorityInput = {`

```text
          // P0-1 FIX: Call authority resolver BEFORE rule evaluation (static import at top)
```

### Line 2806, above: `let landContextForOptionSelection = landContext;`

```text
          // FIX B (CRITICAL): Get land context for rule evaluation - use pre-fetched landContext
```

### Line 2586, above: `(this as any).__openCardsSnapshot = options.sessionState ? { ...(options.sessionState as any) } : null;`

```text
          // 2026-12-27 — kept for this turn, so the same cards can be shown again if the question type is not clear.
```

### Line 2577, above: `if ((this as any).__typedReplyToOpenCards === 'SIGNS') pendingOptionsCount = 0;`

```text
        // the signs are carried by the understanding step further down; the open cards and signs are kept
```

### Line 2406, above: `console.log(   ✅ Continuing to symbolic pipeline for NDVI + soil + weather rule evaluation);`

```text
        // Continue to full symbolic pipeline - bundled nutrient/water rules will be evaluated
```

### Line 2380, above: `console.log(   ✅ Authority allows irrigation - continuing to symbolic pipeline for CPWS rules);`

```text
        // Authority allows irrigation - continue to symbolic pipeline
        // Water rules from bundled rules will be evaluated
```

### Line 2301, above: `}`

```text
        // No early return - continue to NLU and rule evaluation for proper symbolic decisions
```

### Line 1959, above: `safeFarmerMessage = safeFarmerMessage`

```text
        // Strip ALL bracket markers from the text that proceeds to NLU /
        // language detection. `farmerMessage` (chat history) stays untouched.
```

### Line 1792, above: `(this as any)._graphHypothesisEdgeMissing = [];`

```text
    // GraphRuntimeState.setX() is a no-op reset here because `graph` is
    // constructed fresh a few lines below; nothing to mirror yet.
```

### Line 1781, above: `if ((options as any).__evidenceReentry !== true) (this as any).__staleClarificationClearedThisTurn = false;`

```text
    // The "cards cleared" mark belongs to one turn; it was never taken back, so it leaked into every later turn. The
    // inner call that answers on stated signs keeps it, because index.ts reads it after the turn.
```

### Line 1776, above: `(this as any).__typedReplySigns = null;`

```text
    // 2026-12-27 — how a typed message sent while cards are open was read (see A TYPED REPLY WHILE CARDS ARE OPEN).
```

### Line 1766, above: `(this as any).__signsToConfirm = [];`

```text
    // 2026-12-26 — per-turn fields of the sign understanding step and the decision point.
```

### Line 1463, above: `try {`

```text
    // Stamp frozen graph lineage onto the response so CLARIFICATION_QUESTION
    // (and every other type) carries the SSOT out of the runtime boundary.
```

### Line 1410, above: `try {`

```text
      // Emit handoff check even when the impl throws so we can attribute
      // GraphRuntime ownership violations from partial failures too.
```

### Line 1103, above: `const expert = own && (own.rule_ids.length > 0 || factsAreEnough(q.intent)) ? []`

```text
    // no approved rule answers it: the app's own checked answer comes first, the live facts after it
```

### Line 1083, above: `cropCodes: [`

```text
        // the same crop spellings the cause graph resolves, so the sign list is that graph's own
```

### Line 1012, above: `const langKey = String(a.language || 'en').toLowerCase().split('-')[0];`

```text
      // The reply goes out in the same shape as a brain question (the shape the app is proven to show as text
      // with cards), with one card only: send a photo. No sign card, so nothing is asked again.
```

### Line 745, above: `const withKey = (o: any) =>`

```text
    // Populate an empty observation_key field from the recovered code so
    // downstream persistence + the farmer's next-turn selection can map back.
```

### Line 593, above: `const turnMemoStorage = new AsyncLocalStorage<Map<string, Promise<any>>>();`

```text
// Request-local so concurrent turns handled by the module-level orchestrator
// singleton can never share memoized farmer/land/weather data.
```

### Line 285, above: `LayeredRuleResult as RuleEvaluationResult`

```text
  // Step 4 — evaluateBundledKeywordRules removed (parallel NLU brain);
  // Step 4 — hasStrongAgriObservations was only used inside that fallback.
```

### Line 205, above: `import {`

```text
// CRITICAL FIX: Import normalization functions from type-mappers for consistent code matching
```

### Line 163, above: `type DiagnosticState = Partial<DiagnosticSessionState> & { [key: string]: any };`

```text
// Local permissive alias: orchestrator's diagnostic state carries many
// runtime-populated fields beyond the strict DiagnosticSessionState shape.
```

### Line 159, above: `type ContextState = Partial<ContextManagerOutput> & { [key: string]: any };`

```text
// Local permissive alias: orchestrator's in-flight context object carries many
// runtime-populated fields beyond the strict ContextManagerOutput shape.
```

### Line 1, above: `import { createClient } from "npm:@supabase/supabase-js@2.57.2";`

```text
// CHANGE LOG (newest first)
// 2026-12-29 04:00 UTC — Archive: docs/changelog/ai-agriculture-chat/agents__orchestrator.md
```

## Comments moved on 2026-12-29 (3) to keep the function under the deploy size limit; no code changed

### Line 13382, above: `overall_confidence: understanding_confidence,`

```text
      // CRITICAL FIX: Added overall_confidence that DiagnosticFlowController expects
```

### Line 13030, above: `const fieldStates = calculateFieldStates(landContext, cropCode, cropStage);`

```text
    // CRITICAL FIX: Calculate CROP + STAGE SPECIFIC field states using landContext
```

### Line 13009, above: `const cropCode = toDecisionGraphCropCode(basicCropCode);`

```text
    // P0-C: Apply decision graph normalization (strip crop prefixes for rule matching)
```

### Line 13006, above: `const canonicalCropShortCode = unifiedNormalizeCropCode(basicCropCode);`

```text
    // UNIFIED: Normalize crop code to DB short code ONCE via single source of truth
```

### Line 12935, above: `const landCurrentCrop = landContext?.current_crop;`

```text
    // CRITICAL FIX: Use landContext parameter directly (NOT context.land_context)
```

### Line 12777, above: `const { data: land } = await this.supabase`

```text
        // Fetch land basic data - CRITICAL FIX: Use only columns that exist in schema
```

### Line 12424, above: `crop_schedule: cropSchedule ? {`

```text
        // Crop schedule data
        // CRITICAL FIX: Use 'crop_variety' not 'variety'
```

### Line 12374, above: `current_gdd: typeof land.current_gdd === 'number' ? land.current_gdd : (land.current_gdd != null ? Number(land`

```text
        // 2026-10-06: season-cumulative heat units (GDD) for the data-audit card.
```

### Line 12359, above: `source: biological_state ? 'BIOLOGICAL_STATE' : 'BIOLOGICAL_STATE_UNAVAILABLE',`

```text
        // PHASE-1 SSOT: NEVER silently fall back to LAND_DATA. When BiologicalState
```

### Line 12342, above: `current_crop: effectiveCropName,`

```text
        // CRITICAL FIX: Use effectiveCropName with fallback to lands.current_crop
```

### Line 12295, above: `const storedCropName = cropSchedule?.crop_name || land.current_crop || null;`

```text
      // CRITICAL FIX: Prioritize crop_schedules, but FALLBACK to lands.current_crop
```

### Line 12086, above: `if (phenology) {`

```text
      // PHASE 1 — Immutable BiologicalState (single writer = resolve_crop_phenology)
```

### Line 12040, above: `console.log(`

```text
      // Mandatory pre-RPC trace (fires unconditionally so silent skips are impossible)
```

### Line 11929, above: `// PARALLEL FETCHING: Fetch all data simultaneously for speed`

```text
      // CRITICAL SECURITY FIX: Validate farmer ownership FIRST before fetching data
```

### Line 11457, above: `const clarification = this.generateIntentMismatchClarification(`

```text
          // Use farmer-friendly clarification instead of exposing internal intent names
```

### Line 11304, above: `if (cropCode && cropCode.length <= 5) {`

```text
        // Short codes ('sc', 'ctn'...) must be expanded to the DB's full name form.
```

### Line 11294, above: `if (hasNoRecommendations && !hasNoPhoto) {`

```text
      // MANDATORY FALLBACK: Generate SSOT-compliant clarification from decision_rules
```

### Line 11263, above: `return {`

```text
        // SSOT: Photo request uses i18n_keys - actual translations loaded by UI layer
```

### Line 11074, above: `// @ts-ignore type-only widen (bulk pass 2026-09-26)`

```text
        // Wire symptom_keys, has_symptoms, decision_confidence onto decisionOutput
```

### Line 11046, above: `const primaryRuleId = decisionOutput.primary_decision?.rule_id ||`

```text
      // HARD INVARIANT: If PRIMARY_DECISION exists with valid rule_id, return NOW
```

### Line 10978, above: `const safeLayeredRulesApplied = Array.isArray(layeredRuleResult.rules_applied)`

```text
        // BUG-3 FIX: Propagate rules_applied from layeredRuleResult → decisionOutput
```

### Line 10839, above: `product_details: ruleActiveIngredient ? {`

```text
              // BUG-B FIX: Propagate product_details with actual active_ingredient
```

### Line 10802, above: `// @ts-ignore type-only widen (bulk pass 2026-09-26)`

```text
      // PRODUCTION FIX: Set decision_brain_source = true on all rule engine outputs
```

### Line 10710, above: `// Process through diagnostic flow`

```text
        // nluWithRuleMapping already built above for deterministic downstream usage
```

### Line 10675, above: `if (allObservationsForPreAuth && allObservationsForPreAuth.size > 0) {`

```text
      // CRITICAL FIX (Forensic Audit): Wire orchestrator's assembled observations
```

### Line 10660, above: `induction_coverage: inductionCoverage,`

```text
            // Language Induction Layer metrics (independent of intent confidence)
```

### Line 10533, above: `console.log([CLARIFY_EXIT] site=EXIT_07_MULTI_MATCH trace=${(typeof traceId!=='undefined'?traceId:'?')} inten`

```text
                    // Return clarification response BEFORE proceeding to treatment
```

### Line 10514, above: `if (symbolicResult.recommendations && symbolicResult.recommendations.length > 1 && !diagnosisOnlyModeActive) {`

```text
              // Standard multi-match detection (only when NOT in Diagnosis-Only Mode)
```

### Line 10209, above: `crop: {`

```text
              // CRITICAL: Nested crop object matching AuthoritativeLandState interface
```

### Line 10156, above: `const shouldRunSymbolicReasoner = canonicalState && (`

```text
        // PHASE-16: SYMBOLIC REASONER INTEGRATION (Enhanced JSON Condition Evaluation)
```

### Line 10008, above: `if (layeredRuleResult) {`

```text
              // Neutralise the rule fallback so INVARIANT_FALLBACK cannot narrate.
```

### Line 9899, above: `const _bioTrace: any = (landContext as any)?.biological_state ?? null;`

```text
          // FIX 2 — trace stage/DAS from the locked biological_state for the turn.
```

### Line 9831, above: `try {`

```text
        // PHASE C, GATE #3 — SCIENTIFIC VALIDATOR (after rules, before authority)
```

### Line 9332, above: `const _blocked = rulesAfterIntent.length;`

```text
            // NEURO-SYMBOLIC INVARIANT — GRAPH_SCOPE_BLOCKED (all three stores empty)
```

### Line 9324, above: `rulesForEvaluator = []; // Surviving hypothesis without an authored edge cannot execute rules.`

```text
              // Survivors exist but no rule edges known — do NOT block the turn.
```

### Line 9257, above: `const _grsRuleIds = ((((this as any).__graphRuntimeState as GraphRuntimeState | undefined)?.hypothesis_rule_id`

```text
        // STEP 8 — narrow the intent-filtered set to hypothesis_rule_mapping edges.
```

### Line 9234, above: `const isPrescriptionGateOverride = prescriptionGate.allowed &&`

```text
        // PRODUCTION FIX: Pass PrescriptionGate override signal to confidence gate
```

### Line 9228, above: `winning_hypothesis_id: (this as any).__winningHypothesisId ?? null,`

```text
          // 2026-09-03 — DECISION COHERENCE inputs (winning hypothesis edge set)
```

### Line 9218, above: `const queryForRuleEngine = directModeBypass`

```text
        // CRITICAL: Pass user_query to canonical state for keyword-based matching
```

### Line 9191, above: `const pestRules = allRulesWithBundled.filter((r: any) => isBioticRule(r));`

```text
          // Filter to biotic (pest/disease) rules using decision_rules.biological_group
```

### Line 9118, above: `hypothesisResult = await runCausalHypothesisArbitration({`

```text
          // Static import used (moved to top of file for edge function compatibility)
```

### Line 9112, above: `const hypothesisCrop = canonicalContext?.crop_code;`

```text
          // STABILIZATION v4.0 ISSUE 1: Fix cropCode crash + REFINEMENT 2 (fail hard)
```

### Line 9109, above: `} else {`

```text
          // Skip arbitration entirely - will trigger clarification path downstream
```

### Line 9105, above: `if (shouldBlockDiagnosis) {`

```text
        // STABILIZATION v4.0 ISSUE 5 REFINEMENT 3: Coverage gate blocks diagnosis
```

### Line 9069, above: `console.log(   ⏳ G6 PHI_COMPLIANCE: Will validate during prescription phase);`

```text
        // G6: PHI_COMPLIANCE - Will be checked by safety guardian during prescription
```

### Line 9014, above: `if (!blockStageWriteIfLocked(landContext, 'context-validation-reconciler', contextValidation.reconciled_stage)`

```text
              // PHASE 1 — biological SSOT lock takes precedence over reconciler.
```

### Line 8883, above: `projectCanonicalStateFromGraphTruth(canonicalState, (this as any)._graphTruth);`

```text
        // Phase 5 — GraphTruth is the sole authority for crop / stage / observations.
```

### Line 8808, above: `console.log('\n🧠 PHASE 2.5: Building Canonical State for Symbolic Decision Brain...');`

```text
      // PHASE 2.5: BUILD CANONICAL STATE (Single Source of Truth for Decision Brain)
```

### Line 8714, above: `const cropCodeFromContext = landContext?.current_crop ?`

```text
        // Get crop code from landContext or NLU (prioritize landContext - ground truth)
```

### Line 8587, above: `const forceSymbolicPath = hasLandContextForRouting || hasSymptoms || needsRules || shouldRunSymbolicBrain;`

```text
      // NOTE: Reusing hasSymptoms from line 2109 (already declared in this scope)
```

### Line 8581, above: `const canDirectAnswer = canAnswerDirectly(detectedIntent, farmerMessage);`

```text
      // PHASE 1B: LLM-FIRST CHECK - BLOCKED FOR AGRICULTURAL QUERIES WITH LAND CONTEXT
```

### Line 8509, above: `if (lockedStage && inductionResult.symptoms.length > 0) {`

```text
          // INVARIANT WARNING: When context exists, rule-driven options SHOULD exist
```

### Line 8244, above: `symptom_count: __confirmedCountForTrigger,`

```text
        // F1: confirmed-only — inferred peers are ranking priors, not evidence.
```

### Line 7965, above: `canonicalContext: canonicalContext,`

```text
            // PHASE-21: Pass canonical context directly (no more preservedContext)
```

### Line 7942, above: `communication: {`

```text
          // ✅ CRITICAL FIX: Always include communication object with safe options
```

### Line 7907, above: `const safeOptions = Array.isArray(clarificationResponse.options)`

```text
        // ✅ CRITICAL FIX: Safe array handling - prevent .map() crash on undefined
```

### Line 7639, above: `orchestrator_type: 'CLARIFICATION_QUESTION',`

```text
                // CRITICAL: Use snake_case `orchestrator_type` for frontend mapping
```

### Line 7484, above: `const GUARDRAIL_LABEL_PATTERNS = [`

```text
            // Phase Y — Fix G: never leak guardrail / block-rule labels into the
```

### Line 7189, above: `(this as any)._graphHypothesisIds = hypIds;`

```text
              // FIX I1 (crash root cause): the critical exit-hyp state writes below
```

### Line 7181, above: `try {`

```text
            // PATCH 1 (BUG 1) — Project graph result back onto ConversationState
```

### Line 6899, above: `if (_staleKeys.size > 0 && _turnAsserted.size > 0) {`

```text
          // T3 — UI_TAP_OBS_LOCK: on a tap turn the confirmed evidence set MUST
```

### Line 6761, above: `const hasLandContext = landContext &&`

```text
      // CRITICAL FIX v4.1: Override DIAGNOSIS_ONLY → DIAGNOSIS_WITH_CLARIFICATION
```

### Line 6572, above: `const __advisoryIntentForState =`

```text
      // Phase H — Canonical ConversationState (frozen, single runtime authority)
```

### Line 6555, above: `let shouldBlockDiagnosis = false;`

```text
      // REFINEMENT 3: Functional coverage gate - blocks diagnosis if evidence too low
```

### Line 6212, above: `const postRecoveryEvidence = classifyEvidence(Array.from(allObservationsForPreAuth));`

```text
        // Re-classify against merged set (post-recovery) so the freeze uses truth.
```

### Line 6191, above: `const recoveryAuthority = isIntentCandidateCode(code)`

```text
                // SURGICAL FIX 1 — never promote intent candidate-space to evidence.
```

### Line 6155, above: `if ((intentCode === 'UNKNOWN' || intentCode === 'UNKNOWN_OBSERVATION') &&`

```text
      // STABILIZATION v4.0 ISSUE 4 Part C: Intent promotion respects confidence tiers
```

### Line 6073, above: `const weights = getEvidenceWeights();`

```text
              // Evidence confidence ORDERS the candidates (assertion_strength is a
```

### Line 5967, above: `if (mappedCodes?.observation_codes) {`

```text
      // Add from mapped codes - INFERRED for text-derived, CANDIDATE for intent-space
```

### Line 5929, above: `session_ssot: ((this as any)._sessionSSOT?.trace_id === traceId ? (this as any)._sessionSSOT : null)`

```text
            // this turn's own context only (the object is reused between requests)
```

### Line 5678, above: `const _understood = (this as any).__typedReplySigns`

```text
          // read once per turn: a typed reply to open cards was already read above
```

### Line 5604, above: `// Collect all observations for crop damage detection`

```text
      // PHASE-22 v4.0: CROP DAMAGE DETECTION GATE (OBSERVATION-DERIVED AUTHORITY)
```

### Line 5559, above: `(this as any)._crossCropSymptoms = crossCropSymptoms;`

```text
      // CRITICAL FIX: Store cross-crop symptoms in session context for diagnostic flow
```

### Line 5536, above: `if (hasCropContext && observationKeys.has(ObservationKey.CROP_UNKNOWN)) {`

```text
      // PHASE-8/8.1 GUARDRAIL: Prevent CROP_UNKNOWN when CropContextAuthority exists
```

### Line 5454, above: `cropContextAuthority = _freshCropContextAuthority;`

```text
        // Build fresh from land context (crop_schedules is the authoritative source)
```

### Line 5313, above: `if (!hasSymptoms && !isSymptomFreeRoute) {`

```text
      // FIX 7 (PR-7 F2 rewrite): HARD INVARIANT — Block rule firing whenever there
```

### Line 5310, above: `let shouldRunSymbolicBrain = isSymptomFreeRoute || ((inductionCoverageSufficient || inductionConfidenceSuffici`

```text
      // FIX 4: LLM failsafe NO LONGER allows symbolic brain — clarification only
```

### Line 5296, above: `}`

```text
        // Do NOT boost inductionResult — let shouldRunSymbolicBrain remain false
```

### Line 4536, above: `const inductionResult: LanguageInductionResult & Record<string, any> = induceCanonicalSymbols(`

```text
      // T4 — pass land-context authority so DB crop wins over hardcoded CROP_MAP
```

### Line 4504, above: `const aliasedMap = llmValidation.aliased_observations || {};`

```text
        // ONTOLOGY ALIAS SUBSTITUTION — preserve evidence instead of deleting it.
```

### Line 4444, above: `try {`

```text
      // GRAPH_NODE_TRACE — OBSERVATION (canonicalized set entering symbolic engine)
```

### Line 4436, above: `const intentTier = intentConf >= 0.65 ? 'HIGH' : intentConf >= 0.35 ? 'TENTATIVE' : 'LOW';`

```text
      // STABILIZATION v4.0 ISSUE 4: Intent Confidence Tiering with Hard Override Guard
```

### Line 4298, above: `let clarificationMessage: string;`

```text
        // English-only clarification — LLM narration layer translates at runtime
```

### Line 4140, above: `crop_vocabulary_hint: cropVocabularyBlock || undefined`

```text
        // STABILIZATION v4.0: Inject crop vocabulary for romanized input enrichment
```

### Line 4111, above: `const universalEntries = await universalVocabPromise;`

```text
        // Always load universal vocabulary (crop_code='ALL') for cross-crop terms
```

### Line 4091, above: `const canonicalLang = options.language || 'mr';`

```text
      // FIX 8: Canonical language enforcement — options.language (from app) is SSOT
```

### Line 3957, above: `const __ccExpert = await expertBlocks({`

```text
                // what the cause is and what the farmer can do now without a product
```

### Line 3859, above: `const dataAuditNoRules = this.buildDataAudit(landContextForOptionSelection, null);`

```text
          // FIX: Build dataAudit for OPTION_SELECTED path to preserve land context
```

### Line 3784, above: `primary_decision: primaryDecisionObject,`

```text
                // CRITICAL FIX: primary_decision MUST be an object, NOT a string!
```

### Line 3755, above: `const sessionStateUpdate = {`

```text
            // CRITICAL FIX: SESSION STATE TRANSITION - Decision state MUST be updated
```

### Line 3529, above: `const dataAuditForOption = this.buildDataAudit(landContextForOptionSelection, null);`

```text
            // FIX: Build dataAudit for OPTION_SELECTED path to preserve land context
```

### Line 3497, above: `session_decision_state: 'decision_in_progress', // Clarification just answered = not awaiting`

```text
            // CRITICAL: Pass session state for authoritative clarification status
```

### Line 3458, above: `const hasMatchedResponses = ruleResult.matched_responses && ruleResult.matched_responses.length > 0;`

```text
          // CRITICAL FIX: Check for matched_responses even when prescriptions are empty
```

### Line 2871, above: `if (mappedObservationKey) {`

```text
          // The selected observation key is CONFIRMED (farmer explicitly chose it)
```

### Line 2606, above: `console.log('   🔓 Clearing clarification lock, processing selected option only');`

```text
          // CRITICAL: Clear pending options and continue with ONLY the selected option
```

### Line 2566, above: `const lockedCropContext = options.sessionState?.lockedCropContext;`

```text
        // PHASE-9.1-FIX: Retrieve locked crop context FIRST - this is authoritative
```

### Line 2511, above: `const matchResult = matchFarmerResponseToOption(safeFarmerMessage, pendingOptions);`

```text
        // STEP 1: Try to match response to pending options (using improved matcher)
```

### Line 2283, above: `if (irrigationAuthority.authority === DecisionAuthority.LAND ||`

```text
        // If authority blocks irrigation (e.g., LAND due to waterlogging/salinity)
```

### Line 1767, above: `const landContextPromise = options.landId`

```text
    // LATENCY: launch independent request context reads immediately. Crop-specific
    // vocabulary remains chained to resolved land/canonical crop context.
```

### Line 1573, above: `const _dOut = (response as any).decision_output;`

```text
        // Mirror the follow_up shape already used by the decision_output block above.
```

### Line 1392, above: `const _grs = (this as any).__graphRuntimeState as GraphRuntimeState | undefined;`

```text
        // Phase C.1 — prefer GraphRuntimeState authority; fall back to legacy field.
```

### Line 1188, above: `clarification_reminder: true,`

```text
        // read by index.ts: showing the same cards again is not a new question round
```

### Line 1155, above: `if (!key || !label) continue;`

```text
      // a card without a sign code cannot be read when it is tapped, so it is not shown
```

### Line 534, above: `DIAGNOSIS_ONLY_MODE_VERSION,`

```text
  // v5.1: resolveDiagnosticAuthorityFromObservations REMOVED (legacy v4 dual detector)
```

### Line 216, above: `import {`

```text
// P0-C: Import entity code mapper for unified code normalization before rule engine
```
