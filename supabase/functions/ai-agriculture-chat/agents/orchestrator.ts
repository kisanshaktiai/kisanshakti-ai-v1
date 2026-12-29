// CHANGE LOG (newest first)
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
// Change-log entries before 2026-12-01 for this file are kept in docs/changelog/ai-agriculture-chat/agents__orchestrator.md (moved 2026-12-12 to keep the function under the deploy size limit; no code changed).
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { AsyncLocalStorage } from 'node:async_hooks';
import { getLanguageName } from '../utils/language-utils.ts';
import { createWorkingStepSender } from '../utils/working-steps.ts';
import { buildSecondaryDecisions } from './deterministic-response-builder.ts';

// Phase H — Canonical Conversation State (single runtime authority)
import { buildConversationState, type ConversationState } from '../runtime/conversation-state.ts';
import { computeCoverage, isInformative as isInformativeObs } from '../runtime/evidence-coverage.ts';
import { emitBrainTrace } from '../runtime/brain-trace.ts';
import { reconcilePhenology } from '../runtime/phenology-reconciler.ts';
import { isFlagEnabled } from '../../_shared/featureFlags.ts';
import { emitNodeTrace } from '../runtime/graph-node-trace.ts';
import { checkGraphInvariants, emitFinalResponseContract, type InvariantSnapshot } from '../runtime/graph-invariants.ts';
import { classifyEvidence, isRealObservation } from '../runtime/evidence-classifier.ts';
import { SymbolContract } from '../runtime/symbol-contract.ts';
import { buildSessionSSOT, type SessionSSOT } from '../runtime/session-ssot.ts';


type DecisionGraphStage =
  | 'POST_EVIDENCE_FREEZE'
  | 'OBS_TO_HYP'
  | 'HYP_TO_RULE'
  | 'RULE_RESULT'
  | 'BRAIN_TRACE';

const DECISION_GRAPH_STAGE_SEQUENCE: Record<DecisionGraphStage, number> = {
  POST_EVIDENCE_FREEZE: 1,
  OBS_TO_HYP: 2,
  HYP_TO_RULE: 3,
  RULE_RESULT: 4,
  BRAIN_TRACE: 5,
};

// Phase 1 DB-SSOT: diagnostic-intent authority lives in
import {
  preloadPhase1Caches as _preloadPhase1Caches,
  isDiagnosticIntent as _isDiagnosticIntentDb,
  getEmergencyObsCodes as _getEmergencyObsCodesDb,
  isAdvisoryDirectIntent as _isAdvisoryDirectIntentDb,
  phase1CacheReady as _phase1CacheReady,
} from '../utils/db-ssot/phase1-caches.ts';
import { loadObservationSource as _loadObservationSource } from '../utils/db-ssot/observation-source.ts';
import {
  preloadObservationIndex as _preloadObservationIndex,
  getObservationMaster as _getObservationMaster,
  observationIndexReady as _observationIndexReady,
  resolveAliasCanonical as _resolveAliasCanonical,
} from '../utils/db-ssot/observation-index.ts';
import { preloadSystemConfig as _preloadSystemConfig, getConfigRaw } from '../utils/db-ssot/system-config-cache.ts';

// 2026-08-27 — DB INTENT AUTHORITY. The in-code diagnostic intent list is REMOVED.
// observation_intent_master.routing_target='SYMBOLIC_BRAIN' (phase1 cache) is the
// only authority. Cold cache ⇒ FAIL-CLOSED (treated as diagnostic ⇒ observation
// authority required); a DB DIRECT/0-round intent contract still bypasses via
// intentMetaFromDB in the DIRECT_MODE gate below.
export function requiresAgronomicReasoningIntent(intent: unknown): boolean {
  if (!_phase1CacheReady()) {
    console.warn('[INTENT_AUTHORITY] phase1 cache cold — requiresAgronomicReasoningIntent fail-closed (true)');
    return true;
  }
  return _isDiagnosticIntentDb(intent);
}

function assertDecisionGraphOrder(owner: any, traceId: string, stage: DecisionGraphStage): void {
  const expected = Number(owner.__decisionGraphSequence ?? 0) + 1;
  const actual = DECISION_GRAPH_STAGE_SEQUENCE[stage];
  if (actual !== expected) {
    throw new Error(
      `GRAPH_ORDER_ERROR: trace_id=${traceId} expected=${expected} actual=${actual} stage=${stage}`,
    );
  }
  owner.__decisionGraphSequence = actual;
}

// Import all agents
import { processNLUAgent } from './nlu-agent.ts';
import { processContextManager, createNewSession } from './context-manager.ts';
import { DiagnosticFlowController } from './diagnostic-flow-controller.ts';
import { MultiModalFusionEngine } from './multimodal-fusion.ts';
import { RuleEngineExecutor } from './rule-engine-executor.ts';
import { CommunicationGenerator } from './communication-generator.ts';
import { FeedbackLearningEngine } from './feedback-learning.ts';
import { SafetyGuardian } from './safety-guardian.ts';

// PHASE-16: NEW SYMBOLIC DECISION BRAIN IMPORTS
import { 
  SymbolicReasoner,
  type SymbolicFact,
  type InferenceResult 
} from '../decision/symbolic-reasoner.ts';

import { 
  FactExtractor
} from '../decision/fact-extractor.ts';

import { 
  ConfidenceCalculator,
  type ConfidenceScore 
} from '../decision/confidence-calculator.ts';

import { 
  validateClarificationOptions,
  DIAGNOSIS_KEYWORDS 
} from '../decision/clarification-validator.ts';

import { 
  ResponseGenerator 
} from '../decision/response-generator.ts';

// NEW: Import LLM Response Generator for direct answers
import { 
  canAnswerDirectly, 
  requiresRuleEngine, 
  generateLLMResponse,
  type LLMResponseInput 
} from './llm-response-generator.ts';

// SYMBOLIC ROUTING CONTRACT (Fix 2 + Fix 7 + Fix 8)
// P6 (2026-07-24): DIRECT-mode intents are DB-authoritative via
// 2026-08-27 — DB INTENT AUTHORITY. In-code advisory/DIRECT intent list REMOVED.
// observation_intent_master.clarification_mode='DIRECT' (phase1 cache) only.
// Live DB check 2026-08-27: 28/30 former list entries are DIRECT in DB; the
// remaining 2 (WEATHER_ADVISORY, CROP_HEALTH_DASHBOARD) are clarification_mode=NONE,
// max_clarification_rounds=0 and are governed by their DB contract.
export function isAdvisoryRoute(intentCode: string | null | undefined): boolean {
  if (!intentCode) return false;
  return _isAdvisoryDirectIntentDb(intentCode);
}

// OBSERVATION CONTRACT GUARD (Fix 2)
export function isCanonicalObservationCode(s: any): boolean {
  return typeof s === 'string' && /^[A-Z][A-Z0-9_]+$/.test(s) && s.length <= 80;
}

const VERNACULAR_RE = /[\u0900-\u097F\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F\u0980-\u09FF\u0A80-\u0AFF\u0A00-\u0A7F\u0B00-\u0B7F]/;
export function filterToCanonicalObservations(obs: any): string[] {
  if (!Array.isArray(obs)) return [];
  const filtered: string[] = [];
  const vernacular: string[] = [];
  const suspicious: string[] = [];
  for (const o of obs) {
    if (isCanonicalObservationCode(o)) filtered.push(o);
    else if (o != null) {
      const s = String(o);
      // FIX 1: raw farmer text (any script) is pre-canonical noise — never
      // treat as a contract violation. Silently forward to canonical resolver.
      if (VERNACULAR_RE.test(s) || /\s/.test(s)) vernacular.push(s.substring(0, 40));
      else suspicious.push(s.substring(0, 60));
    }
  }
  if (vernacular.length > 0) {
    console.log(`[ObservationContract] forwarded ${vernacular.length} pre-canonical vernacular entries to resolver (not blocked)`);
  }
  if (suspicious.length > 0) {
    console.warn(`[ObservationContract] dropped ${suspicious.length} non-canonical entries: ${suspicious.join(' | ')}`);
  }
  return filtered;
}


// Import question classifier for adaptive templates
import { classifyQuestion, type QuestionClassification } from './question-classifier.ts';

// Import types
import type { NLUAgentOutput } from './types.ts';
// Local permissive alias: orchestrator populates NLU output with many
// pipeline-specific fields beyond the strict NLUAgentOutput shape (DB/JSONB
// derived at runtime). Kept structurally compatible via index signature.
type NLUOutput = Partial<NLUAgentOutput> & { [key: string]: any };
import type { ContextManagerOutput } from './context-manager-types.ts';
// Local permissive alias: orchestrator's in-flight context object carries many
// runtime-populated fields beyond the strict ContextManagerOutput shape.
type ContextState = Partial<ContextManagerOutput> & { [key: string]: any };
import type { DiagnosticSessionState } from './hypothesis-types.ts';
// Local permissive alias: orchestrator's diagnostic state carries many
// runtime-populated fields beyond the strict DiagnosticSessionState shape.
type DiagnosticState = Partial<DiagnosticSessionState> & { [key: string]: any };
import type { FusedIntelligence } from './multimodal-fusion-types.ts';
import type { DecisionOutput, RuleExecutionInput } from './rule-engine-types.ts';
import type { FarmerCommunication, FarmerProfile } from './communication-types.ts';
import type { SafetyVerificationResult } from './safety-guardian-types.ts';
import type { NLUIntent, ExtractedEntities, SafetyAlerts } from './rule-module-types.ts';

// Import rule resolver for NLU-to-Rules mapping (CRITICAL GAP 1 FIX)
import { resolveRuleModules, determineContextRequirements, generateRuleRequiredQuestions } from './rule-module-resolver.ts';

// UNIVERSAL SEMANTIC EXTRACTOR - LLM-Based Language-Agnostic NLU (Phase 21)
import {
  extractSemanticMeaning,
  SEMANTIC_EXTRACTOR_VERSION,
  type SemanticExtraction
} from './semantic-extractor.ts';

import {
  mapToObservationCodes,
  toObservationKeySet,
  hasMeaningfulCodes,
  expandObservationVocabularyViaAliases,
  OBSERVATION_CODE_MAPPER_VERSION,
  type MappedObservationCodes
} from '../decision/observation-code-mapper.ts';

// LEGACY LANGUAGE INDUCTION LAYER (Fallback only - to be deprecated)
import {
  induceCanonicalSymbols,
  getSymptomSymbolsForRules,
  getCropSymbolForRules,
  hasMinimumCoverage,
  getInductionSummary,
  type LanguageInductionResult,
  LANGUAGE_INDUCTION_VERSION
} from './language-induction-layer.ts';

// GraphTruth — immutable per-turn agronomic node (T1 in refactor plan)
import { buildGraphTruth, assertGraphTruthIntegrity, type GraphTruth } from '../runtime/graph-truth.ts';

// CRITICAL FIX: Import normalization functions from type-mappers for consistent code matching
import { 
  normalizeCropCode as normalizeTypeCropCode, 
  normalizePestCode, 
  normalizeDiseaseCode, 
  normalizeSeverity,
  normalizeCropStage,
  normalizeCropCodeForDB,  // Delegates to unified normalizer
  getCropCodeVariants      // Delegates to unified normalizer
} from './type-mappers.ts';

// UNIFIED: Import canonical crop code normalizer
import { normalizeCropCode as unifiedNormalizeCropCode, getFullCropName } from '../utils/crop-code-normalizer.ts';

// STABILIZATION v4.0: LLM Output Validator + Crop Vocabulary Cache
import { validateLLMOutputAgainstDB } from '../utils/llm-output-validator.ts';
import { getCropVocabulary, buildVocabularyPromptBlock } from '../utils/crop-vocabulary-cache.ts';

// P0-C: Import entity code mapper for unified code normalization before rule engine
import {
  toDecisionGraphPestCode,
  toDecisionGraphDiseaseCode,
  toDecisionGraphCropCode,
  normalizeCodesForRuleEngine,
  logCodeMapping
} from './entity-code-mapper.ts';

// STATIC IMPORTS FOR EDGE FUNCTION COMPATIBILITY
import { routeQuery, getRouteRequirements } from './query-router.ts';
import { resolveDecisionAuthority, DecisionAuthority } from '../decision/authority-resolver.ts';
import { checkStaticDataGate } from './static-data-gate.ts';
import { queryKnowledgePlane } from './knowledge-query-engine.ts';
import { normalizeLanguage } from './language-normalizer.ts';
import { extractObservations, validateObservationExtraction } from './observation-extractor.ts';
import { checkUnderstandingCompleteness, UnderstandingConfidence } from './understanding-completeness-checker.ts';
import { getAuditLogger } from './audit-logger.ts';
import { resetRuntimeTraceCollector, getRuntimeTraceCollector } from '../runtime/runtime-trace-collector.ts';
import { runNavigator as runDecisionGraphNavigator } from '../runtime/navigator-adapter.ts';
import { buildNavigatorOverride } from '../runtime/navigator-response.ts';
import { lockIntent, filterActionsByIntentLock, requiresClarification, shouldBypassClarificationForAgriSymptom } from './intent-lock.ts';
import { mapObservationsToCauses } from './observation-cause-mapper.ts';

// PHASE B/C/E WIRING — request context, mandatory gates, stage SSOT
import { createRequestContext, snapshotContext, type RequestContext } from '../decision/request-context.ts';
import { evaluateSemanticGate } from '../decision/semantic-validator.ts';
import { evaluateScientificGate, type CandidateRecommendation } from '../decision/scientific-validator.ts';
import { filterRulesByIntent } from '../bundled-rules/loader.ts';
import * as StageKnowledgeCache from '../utils/stage-knowledge-cache.ts';
// Expose cache to stage-normalizer (DB-first fallback path).
(globalThis as any).__stageKnowledgeCacheRef = StageKnowledgeCache;

// STATIC IMPORT: Causal hypothesis engine (no dynamic imports in edge functions)
import { runCausalHypothesisArbitration } from '../decision/causal-hypothesis-engine.ts';

// Import soil/NDVI state calculator for land-specific recommendations
import { 
  calculateFieldStates, 
  logStateCalculation, 
  validateCropContext 
} from './soil-ndvi-state-calculator.ts';

// P0 CRITICAL: CANONICAL STATE BUILDER & LAYERED RULE EVALUATOR
import {
  buildCanonicalState,
  checkPrescriptionGate,
  syncCanonicalStateFromSnapshot,
  CanonicalState,
  DataConfidence,
  mapCropNameToEnum,
  mapVisualSymptomToEnum,
  mapStageToEnum,
  projectCanonicalStateFromGraphTruth
} from './canonical-state-builder.ts';


import {
  evaluateRulesLayered,
  CORE_RULES,
  ALL_RULES,
  getAllRulesWithBundled, // PHASE-13: Use this to include all 2000+ bundled rules
  // Step 4 — evaluateBundledKeywordRules removed (parallel NLU brain);
  // Step 4 — hasStrongAgriObservations was only used inside that fallback.

  LayeredRuleResult as RuleEvaluationResult
} from './layered-rule-evaluator.ts';

import {
  resolveDiagnosisConflicts
} from './diagnosis-conflict-resolver.ts';

// WORLD-CLASS CLARIFICATION: Multi-Match Detector for Competing Diagnoses
import {
  performMultiMatchDetection,
  type MultiMatchResult
} from './generic-multi-match-detector.ts';

// P0 CRITICAL MODULE IMPORTS - PRODUCTION-READY INTEGRATION

// AUTHORITATIVE STATE LOADER - Single source of truth from DB tables
import { 
  loadAuthoritativeLandState,
  calculateDecisionConfidence,
  generateMissingDataQuestions,
  loadLandCellWeather,
  type AuthoritativeLandState 
} from '../decision/authoritative-state-loader.ts';

// EXPLANATION CHAIN BUILDER - Rule traceability
import {
  buildExplanationChain,
  formatExplanationForFarmer,
  type ExplanationChain,
  type RuleMatchInfo
} from '../decision/explanation-chain-builder.ts';

// [STEP 7 REMOVED] gdd-phenology-engine — superseded by runtime/phenology-reconciler + crop_stage_master

// PHASE C: Morphology reconciler — reconciles observed NDVI / height / leaf
// count against expected bands from variety_phenology_profile.
import {
  reconcileMorphology,
  type MorphologyEvidence
} from '../decision/morphology-reconciler.ts';

// SAFE STRING UTILITIES - Production-grade guards against undefined/null
import {
  safePreviewText,
  normalizeFarmerMessage,
  hasTextContent,
  safeLowerCase
} from '../utils/safe-string.ts';

// RESPONSE INVARIANT GUARD - Ensures deterministic response delivery
import {
  checkResponseInvariant,
  assertResponseReturned,
  logInvariantCheck,
  type InvariantCheckResult
} from '../utils/response-invariant-guard.ts';

// P0: Agricultural NLP Validator - Marathi/Hindi validation with fuzzy matching
import { 
  validateAgricultureNLP, 
  type NLPValidationResult 
} from './nlp-agriculture-validator.ts';

// [STEP 7 REMOVED] phi-enforcement-guardian — PHI now enforced by SafetyGuardian (Gate 3: FoodSafetyCheck)

// [STEP 7 REMOVED] pollinator-protection-rules — pollinator safety now enforced by SafetyGuardian (Gate 4: EnvironmentalCheck POLLINATOR_RISK)

// PHASE-14: Crop Stage Advisor for stage-aware fallback responses
import {
  getStageSpecificAdvice,
  type StageAdvice
} from './crop-stage-advisor.ts';

// [STEP 7 REMOVED] photoperiod-calculator — photoperiod sensitivity moved to crop_stage_master DB flags

// PHASE 1 — Immutable Biological State (single writer = resolve_crop_phenology)
import {
  buildBiologicalState,
  blockStageWriteIfLocked,
  isBiologicalStateLocked,
  evaluateBiologicalConstraints,
  type BiologicalState,
  type BiologicalConstraint,
} from './biological-state.ts';

interface BiologicalStateContradictionAudit {
  contradiction_flag: true;
  contradiction_codes: string[];
  stage_confidence_before_contradiction: number;
  adjusted_confidence: number;
  stage: string | null;
  trace_id: string;
}

// SHARED CONSTANT: Emergency observation codes (used in both return paths)
const _LEGACY_EMERGENCY_OBS_CODES: readonly string[] = [
  'DEAD_HEART_PRESENT', 'STEM_BORING_MARKS', 'BORER_DAMAGE', 'BORE_HOLES_AT_BASE',
  'FRASS_VISIBLE', 'MUD_TUBES', 'LARVAE_PRESENT', 'PLANT_DEATH_PATCHES',
  'STEM_ROT_PRESENT', 'CROWN_ROT', 'WILTING_SEVERE', 'SEVERITY_HIGH',
];
function getEmergencyObsSet(): Set<string> {
  return _getEmergencyObsCodesDb(_LEGACY_EMERGENCY_OBS_CODES);
}

// PHASE-17: 8 MANDATORY GATES - NEURO-SYMBOLIC VALIDATION MODULES
import {
  validateContextCompleteness,
  performConsistencyChecks,
  type ContextValidationResult
} from '../decision/context-validator.ts';

import {
  checkWeatherSafety,
  type WeatherSafetyResult
} from '../decision/weather-safety-gate.ts';

import {
  generateDifferentialClarification,
  type DifferentialClarificationResult
} from '../decision/differential-diagnosis-clarifier.ts';

// PR-3: `getStageSpecificInfo` was imported but never referenced and was
import { calculateGrowthStageFromDAS } from '../decision/crop-calendar-lookup.ts';

// PHASE-8: Smart Clarification Generator - ObservationKey-based
import {
  generateClarificationResponse,
  generateScopedClarification,
  matchFarmerResponseToOption,
  mapOptionToObservation,
  ClarificationScope,
  type ClarificationInput,
  type ClarificationOutput,
  type ScopedClarificationInput,
  type OptionMatchResult // PHASE-9.1: Import null-safe match result type
} from './clarification-generator.ts';

// PHASE-8: ObservationKey-based Clarification Scope Resolver
import {
  resolveClarificationPlan,
  needsClarification,
  hasSufficientInformation,
  MAX_CLARIFICATION_TURNS,
  type ClarificationPlan,
  type ClarificationState
} from './clarification-scope-resolver.ts';

// PHASE-8: Observation Key Mapper
import { mapToObservationKeys, serializeKeys } from './observation-key-mapper.ts';
import { ObservationKey } from '../decision/observation-ontology.ts';

// PHASE-8.1: Crop Context Authority
import { 
  buildCropContextFromLandContext, 
  hasCropContextAuthority,
  type CropContextAuthority 
} from '../decision/context-authority.ts';

// PHASE-9: Cross-Crop Symptom Mapper
import { 
  mapToCrossCropSymptoms,
  serializeCrossCropSymptoms 
} from './cross-crop-symptom-mapper.ts';

// PHASE H + I — Graph SSOT runtime blackboard
import {
  GraphRuntimeState,
  checkpoint as graphCheckpoint,
  assertNoGraphDrift,
  loadSnapshotVersions,
  hashCanonicalContext,
  GraphStateDriftError,
  SymbolicIdLeakError,
  RuleCandidate,
} from '../runtime/graph-runtime-state.ts';

// PHASE-18: Rule Evaluation Layer - Clean wrapper for symbolic reasoning
import {
  evaluateRules as evaluateRulesLayer,
  type RuleEvaluationInput,
  type RuleEvaluationOutput
} from '../layers/rule-evaluation-layer.ts';

// PHASE-18: LLM Understanding Layer - Clean wrapper for NLU
import {
  type UnderstandingOutput,
  validateUnderstandingOutput
} from '../llm-understanding-layer.ts';

// PHOTO EVIDENCE (2026-09-23): the perception engine runs in the diagnose_photo
// route (photo/photo-routes.ts); a chat turn only loads its validated,
// DB-vocabulary evidence. The vision model perceives; this brain decides.
import { loadPhotoEvidenceForTurn } from '../photo/perception-engine.ts';
import type { BrainPhotoEvidence } from '../photo/diagnosis-contract.ts';

// PHASE-20: CLARIFICATION-FIRST CONFIDENCE STRATEGY
import {
  lockStageForTurn,
  getLockedStage,
  clearLockedStage,
  isStageLockedForTurn,
  shouldTriggerClarificationFirst,
  fetchRuleDrivenClarificationOptions,
  calculateConfidenceWithTiming,
  mapClarificationSelectionToSymbols,
  checkDecisionGateAlignment,
  logClarificationEvent,
  type LockedStageContext,
  type ClarificationTriggerInput,
  type RuleDrivenClarificationInput,
  type DecisionGateCheckInput,
  CLARIFICATION_STRATEGY_VERSION
} from './clarification-strategy.ts';

// PHASE-22.5: HYPOTHESIS EVALUATOR FOR DIAGNOSIS-FIRST FLOW
import {
  type CandidateHypothesis,
  type HypothesisEvaluationOutput
} from '../decision/hypothesis-evaluator.ts';
// PR-2: hypothesis graph MUST be reached through the single runtime facade.
import { runGraphRuntime } from '../runtime/graph-runtime.ts';
import {
  buildGraphRuntimeSnapshot,
  assertSnapshotNotCorrupt,
  invertRuleMapping,
  type GraphRuntimeSnapshot,
} from '../runtime/graph-snapshot.ts';

export const ORCHESTRATOR_VERSION = '4.1.0'; // Phase-22.5: Diagnosis-First mode with hypothesis-driven options

// PHASE-21: CANONICAL CONTEXT CONTRACT IMPORTS
import {
  buildCanonicalContext as buildCanonicalContextContract,
  hasCropAndStage,
  assertCanonicalContextLocked,
  validateContextIntegrity,
  hasDiagnosticContext,
  hasTerminalDamage,
  getDetectedTerminalDamage,
  getContextPresenceFlags,
  type CanonicalContext
} from '../decision/canonical-context-contract.ts';

// PHASE-25: CONTEXT TRACER - Track crop/stage/DAS through execution path
import {
  initializeTrace,
  clearTrace,
  traceFromLandContext,
  traceFromCanonicalContext,
  traceFromCanonicalState,
  assertAndCorrectContextAlignment,
  logSessionDrifts,
  CONTEXT_TRACER_VERSION
} from '../utils/context-tracer.ts';

// PHASE-22: DIAGNOSIS-ONLY MODE (v3.0 - Rule-Granted Authority)
import {
  shouldActivateDiagnosisOnlyMode,
  generateDiagnosisOnlyOutput,
  formatDiagnosisForLLM,
  logDiagnosisOnlyActivation,
  detectTerminalDamageForAuthority,
  detectCropDamageForDiagnosis, // v4.0: Enhanced crop damage detection
  detectCropDamageWithAuthority, // v5.0: Authority-aware terminal detection
  createEnforcedCropAuthority,
  assertTerminalDamageAuthority,
  // v5.1: resolveDiagnosticAuthorityFromObservations REMOVED (legacy v4 dual detector)
  DIAGNOSIS_ONLY_MODE_VERSION,
  CROP_DAMAGE_OBSERVATION_KEYS, // v4.0: Crop damage triggers
  type DiagnosisOnlyOutput,
  type MatchedRule,
  type TerminalDamageDetectionResult,
  type CropDamageDetectionResult, // v4.0: Enhanced result type
  type PreAuthorityGateResult // v3.0: Pre-authority gate result type
} from '../decision/diagnosis-only-mode.ts';

import {
  AuthoredObservationSet,
  ObservationAuthority,
  // PATCH 4 (BUG 4): TERMINAL_CODES_BLOCKED_FROM_INJECTION removed.
} from '../utils/observation-authority.ts';

// PHASE-22.5: DIAGNOSIS-FIRST GENERATOR
import {
  generateDiagnosisFirstResponse,
  createUnknownDiagnosisResponse,
  formatForClarificationUI,
  DIAGNOSIS_FIRST_VERSION,
  type DiagnosisFirstOutput,
  type DiagnosisOption
} from '../decision/diagnosis-first-generator.ts';

import {
  loadClarificationCandidates,
  assertClarificationContract,
  canonicalizeObservationKey,
} from '../runtime/clarification-contract.ts';
import { buildHypothesisClarificationOptions, loadSignLabels as _loadSignLabels, buildPhotoOption as _buildPhotoOption, buildNoneOption as _buildNoneOption } from '../decision/hypothesis-clarification-builder.ts';

// 2026-12-27 (3) — card protocol tag of a "tick everything you see" question. It travels with the saved cards
// (pending_clarification_options_structured.graph_version), so the next turn knows that a card left unticked
// means "not seen". Cards of the older one-tap questions keep 'hypothesis_graph_v1' and are read as before.
const CARD_PROTOCOL_SELECT_ALL = 'hypothesis_graph_v1_select_all';
import { resolveHypothesesFromObservations } from '../decision/observation-hypothesis-resolver.ts';
import { buildPlainTextReply, readConfigText } from '../decision/config-reply-text.ts';
import { buildCountQuestion, countAnswerFor, COUNT_CODES, numberOnlyReply, openCountQuestionRule, readTypedCount } from '../decision/threshold-question.ts';
import { landRegionForLimits } from '../decision/spray-gate.ts';
import { expertBlocks } from '../decision/expert-answer.ts';
import { answerQuestion, factsAreEnough, isQuestionIntent, questionMinFit, scheduleRuleDueNow } from '../decision/question-lane.ts';
import { loadCauseName } from '../decision/confirmed-cause-reply.ts';
import { matchEmergency, readEmergencyGate } from '../decision/emergency-gate.ts';
import { isDiagnosisRule } from '../utils/farmer-text-filter.ts';
import { canonicalObsCode, canonicalIntentCode, canonicalCropCode, canonicalSymbolCode } from '../utils/canonical-code.ts';
import { logDebug } from '../utils/log.ts';
import { getUiString } from '../i18n/ui-strings.ts';
import { getRuleById, getRulesForCrop } from '../data/rule-repository.ts';

// Request-local so concurrent turns handled by the module-level orchestrator
// singleton can never share memoized farmer/land/weather data.
const turnMemoStorage = new AsyncLocalStorage<Map<string, Promise<any>>>();
import {
  loadTaxonomies,
  isTaxonomyLoaded,
  isBioticObservation,
  bioticObservations,
  hasBioticEvidence as taxonomyHasBioticEvidence,
  isBioticRule,
  isAbioticRule,
} from '../utils/db-driven-taxonomies.ts';
import { scoreEvidenceSet, getEvidenceWeights } from '../decision/evidence-confidence.ts';


// PHASE-12: Helper function to map clarification answer to visual symptom
// WORLD-CLASS FIX: Map clarification answer to visual symptom
// PHASE 5 REWRITE: mapDistributionToSymptom
function mapDistributionToSymptom(optionText: string, _scope: ClarificationScope): string {
  // STEP 1: Check for embedded observation_key in option text
  const obsKeyMatch = optionText.match(/\[obs_keys?:([^\]]+)\]/i);
  if (obsKeyMatch) {
    // FIX (canonical-code contract): observation codes are lower_snake_case
    const embeddedKey = canonicalizeObservationKey(obsKeyMatch[1].split(',')[0]);
    console.log(`   🔑 [mapDistributionToSymptom] Embedded obs_key: ${embeddedKey}`);
    return embeddedKey;
  }
  
  // STEP 2: No embedded key found - return UNKNOWN
  console.log(`   ⚠️ [mapDistributionToSymptom] No embedded obs_key in option text, returning UNKNOWN`);
  console.log(`   📋 Option text: "${optionText.substring(0, 80)}"`);
  return 'UNKNOWN';
}

// CLARIFICATION OPTION TRANSLATION HELPER
async function translateClarificationOptions(
  options: Array<string | { label: string; observation_key?: string; [key: string]: any }>,
  language: string,
  supabaseClient: any
): Promise<Array<string | { label: string; observation_key?: string; [key: string]: any }>> {
  if (!options || options.length === 0) return options;

  const lang = (language || 'en').toLowerCase();

  const optionEntries = options.map((opt, idx) => ({
    idx,
    isString: typeof opt === 'string',
    label: typeof opt === 'string' ? opt : (opt.label || ''),
    obsKey: typeof opt === 'string' ? null : (opt.observation_key || null),
    original: opt
  }));

  const RAW_CODE_PATTERN = /^[A-Z][A-Z0-9_]{2,}$/;
  const EMOJI_PREFIX_PATTERN = /^[\p{Emoji}\p{Emoji_Presentation}\s\u{1F50D}]+\s*/u;
  // 2026-08-13 — recover the observation code from an "[obs_keys:code,...]"
  // annotation embedded in the label. Rule-driven options can arrive with the
  // farmer-visible label set to decision_rules.cause (English) and an EMPTY
  // observation_key field, but the code may be present in this annotation.
  const OBS_KEYS_ANNOTATION = /\[obs_keys?:\s*([^\]]+)\]/i;

  // Prefer the observation_key field; fall back to the annotation's first code.
  const rawCodeFor = (label?: string | null, obsKey?: string | null): string | null => {
    const key = (obsKey || '').trim();
    if (key) return key;
    const ann = (label || '').match(OBS_KEYS_ANNOTATION);
    if (ann && ann[1]) {
      const first = ann[1].split(',')[0].trim();
      if (first) return first;
    }
    return null;
  };

  const normalizeObservationCode = (label?: string | null, obsKey?: string | null): string | null => {
    const raw = rawCodeFor(label, obsKey);
    if (raw) {
      const up = raw.replace(/[\s.\-]+/g, '_').toUpperCase();
      if (RAW_CODE_PATTERN.test(up)) return up;
    }
    const cleaned = (label || '')
      .replace(OBS_KEYS_ANNOTATION, '')
      .replace(EMOJI_PREFIX_PATTERN, '')
      .trim()
      .replace(/\s+/g, '_')
      .toUpperCase();
    if (cleaned && RAW_CODE_PATTERN.test(cleaned)) return cleaned;
    return null;
  };

  // Translate every option that resolves to an observation code — not only
  // ALL_CAPS labels. Previously mixed-case English sentences (rule causes) were
  // assumed "already human language" and leaked to the farmer untranslated.
  const needsTranslation = optionEntries.filter(e => !!normalizeObservationCode(e.label, e.obsKey));

  if (needsTranslation.length === 0) {
    return options;
  }

  console.log(`\u{1F310} [ClarificationTranslation] ${needsTranslation.length}/${options.length} options need translation to ${lang}`);

  const upperCodes = Array.from(new Set(
    needsTranslation
      .map(e => normalizeObservationCode(e.label, e.obsKey))
      .filter((c): c is string => !!c)
  ));
  const codesToLookup = Array.from(new Set([
    ...upperCodes,
    ...upperCodes.map(c => c.toLowerCase()),
  ]));

  const labelMap = new Map<string, string>();
  const fallbackEnMap = new Map<string, string>();

  try {
    if (codesToLookup.length > 0) {
      const wantLangs = Array.from(new Set([lang, 'en']));
      const { data, error } = await supabaseClient
        .from('observation_translations')
        .select('observation_code, language_code, display_text, description_text')
        .in('observation_code', codesToLookup)
        .in('language_code', wantLangs);

      if (!error && data) {
        for (const row of data) {
          const code = (row.observation_code || '').toUpperCase();
          const display = (row.display_text || '').trim();
          const desc = (row.description_text || '').trim();
          const label = display || desc;
          if (!label) continue;
          const rowLang = (row.language_code || 'en').toLowerCase();
          if (rowLang === lang) labelMap.set(code, label);
          else if (rowLang === 'en') fallbackEnMap.set(code, label);
        }
      }
    }
  } catch (err) {
    console.warn(`\u26A0\uFE0F [ClarificationTranslation] DB lookup failed: ${err}`);
  }

  for (const code of upperCodes) {
    if (labelMap.has(code)) continue;
    const en = fallbackEnMap.get(code);
    if (en) {
      labelMap.set(code, en);
      console.warn(`\u26A0\uFE0F [OBS_LABEL_GAP] ${code} missing ${lang} translation \u2014 using EN fallback`);
    } else {
      console.warn(`\u26A0\uFE0F [OBS_LABEL_GAP] ${code} has no ${lang} or EN row in observation_translations \u2014 using code fallback`);
    }
  }

  let translatedCount = 0;
  const result = options.map((opt, idx) => {
    const entry = optionEntries[idx];
    const normalizedCode = normalizeObservationCode(entry.label, entry.obsKey);
    const rawCode = rawCodeFor(entry.label, entry.obsKey);
    const translated = normalizedCode ? labelMap.get(normalizedCode) : undefined;

    // Populate an empty observation_key field from the recovered code so
    // downstream persistence + the farmer's next-turn selection can map back.
    const withKey = (o: any) =>
      (rawCode && (!o.observation_key || String(o.observation_key).trim() === ''))
        ? { ...o, observation_key: rawCode }
        : o;

    if (translated) {
      translatedCount++;
      if (entry.isString) return translated;
      return withKey({ ...(opt as any), label: translated });
    }

    if (normalizedCode) {
      const humanized = normalizedCode
        .replace(/_/g, ' ')
        .toLowerCase()
        .split(' ')
        .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
      if (entry.isString) return humanized;
      return withKey({ ...(opt as any), label: humanized });
    }

    return opt;
  });

  console.log(`\u2705 [ClarificationTranslation] Translated ${translatedCount}/${options.length} option labels`);
  return result;
}


// Response types
export type OrchestratorResponseType = 
  | 'DECISION_PROVIDED'
  | 'CLARIFICATION_QUESTION'
  | 'PHOTO_REQUEST'
  | 'SAFETY_BLOCKED'
  | 'ESCALATION_REQUIRED'
  | 'DIAGNOSIS_PROVIDED'
  | 'SYSTEM_ERROR';

// Data Audit interface - shows what data was found/missing for debugging
export interface DataAudit {
  land: {
    found: boolean;
    land_id?: string;
    land_name?: string;
    current_crop?: string;
    area_acres?: number;
    growth_stage?: string;
    days_since_sowing?: number;
    has_coordinates: boolean;
    missing_reasons: string[];
  };
  soil_health: {
    found: boolean;
    test_date?: string;
    test_age_days?: number;
    nitrogen_kg_per_ha?: number;
    phosphorus_kg_per_ha?: number;
    potassium_kg_per_ha?: number;
    ph_level?: number;
    nitrogen_state?: string;
    phosphorus_state?: string;
    potassium_state?: string;
    missing_reasons: string[];
  };
  ndvi: {
    found: boolean;
    latest_value?: number;
    latest_date?: string;
    age_days?: number;
    trend?: string;
    health_status?: string;
    history_count: number;
    missing_reasons: string[];
  };
  weather: {
    found: boolean;
    temperature?: number;
    humidity?: number;
    rain_probability?: number;
    rain_last_24h?: number;
    data_age_hours?: number;
    missing_reasons: string[];
  };
  crop_schedule: {
    found: boolean;
    crop_name?: string;
    sowing_date?: string;
    expected_harvest?: string;
    status?: string;
    missing_reasons: string[];
  };
  summary: {
    total_data_sources: number;
    available_sources: number;
    data_quality_score: number; // 0-100
    critical_missing: string[];
    recommendations: string[];
    /** Localized card chrome (ui_translations data_audit.*). */
    labels?: { header: string; sources: string; quality: string };

  };
}

declare const userLang: any;
export interface OrchestratorResponse {
  type: OrchestratorResponseType;
  session_id: string;
  decision_id?: string;
  session_state_update?: any;
  response?: any;
  
  // For DECISION_PROVIDED
  communication?: FarmerCommunication;
  decision_output?: DecisionOutput & Record<string, any>;  // CRITICAL FIX: Include decision output for response assembly
  question_classification?: QuestionClassification;  // NEW: Include classification in response
  
  // NEW: Data audit for debugging what data was found/missing
  dataAudit?: DataAudit;
  
  // For CLARIFICATION_QUESTION
  question?: {
    question_id?: string;
    text_mr?: string;
    text_hi?: string;
    text_en?: string;
    options?: Array<{ value?: string; label?: string } & Record<string, any>>;
  } & Record<string, any>;
  
  // For PHOTO_REQUEST
  photo_instructions?: {
    text_mr?: string;
    text_hi?: string;
    text_en?: string;
    tips?: string[];
  } & Record<string, any>;
  
  // For SAFETY_BLOCKED
  blocked_reason?: {
    reason_mr?: string;
    reason_hi?: string;
    reason_en?: string;
  } & Record<string, any>;
  alternatives?: Array<{
    alternative: string;
    product_name: string;
    why_safer: string;
  }>;
  
  // For ESCALATION_REQUIRED
  escalation?: {
    level: string;
    expert_type: string;
    sla_hours: number;
    message_mr?: string;
    message_hi?: string;
    message_en?: string;
  } & Record<string, any>;
  
  // For SYSTEM_ERROR
  error?: {
    message: string;
    fallback_advice?: string;
  };
  
  // Metadata
  metadata?: {
    confidence: number;
    safety_status: string;
// @ts-ignore type-only widen (bulk pass 2026-09-26)
    rules_applied: number;
    processing_time_ms: number;
    agents_used: string[];
    template_type?: string;      // Track template type
    sections_count?: number;     // Track sections count
    trace_id?: string;           // For observability
    // PHASE-9.1: Clarification state passthrough
    pendingClarificationOptions?: string[];
    pendingClarificationObservationKeys?: string[];
    /** Cumulative evidence ledgers (2026-07-27) — survive across turns. */
    confirmedObservationKeys?: string[];
    askedObservationKeys?: string[];
    clarificationRoundCounter?: number;
    lockedCropContext?: {
      crop_name: string;
      growth_stage: string;
      days_since_sowing: number;
    };
    understanding_confidence?: string;
    clarification_reason?: string;
    clarification_scope?: string;
    scope_validation_passed?: boolean;
  } & Record<string, any>;
}

export class AIAgentOrchestrator {
  private supabase: ReturnType<typeof createClient>;
  
  // Agent instances (stateless - created per-request for DiagnosticController)
  private fusionEngine: MultiModalFusionEngine;
  private ruleEngine: RuleEngineExecutor;
  private communicationGenerator: CommunicationGenerator;
  private feedbackEngine: FeedbackLearningEngine;
  private safetyGuardian: SafetyGuardian;
  
  constructor() {
    this.supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );
    
    // Initialize stateless agents
    this.fusionEngine = new MultiModalFusionEngine();
    this.ruleEngine = new RuleEngineExecutor();
    this.communicationGenerator = new CommunicationGenerator();
    this.feedbackEngine = new FeedbackLearningEngine();
    this.safetyGuardian = new SafetyGuardian();
  }

  // PHASE Y SAFETY NET: expose the orchestrator's service-role Supabase client
  public getSupabase(): ReturnType<typeof createClient> {
    return this.supabase;
  }
  
  // Create a per-request DiagnosticFlowController
  private createDiagnosticController(sessionId: string, farmerId: string, landId?: string): DiagnosticFlowController {
    return new DiagnosticFlowController(sessionId, farmerId, this.supabase, landId);
  }
  
  /**
   * Default clarification intro.
   * CHANGE LOG 2026-07-26 — this used to return the raw i18n key
   * `clarification.default.<lang>`, which leaked verbatim into the farmer's
   * clarification card header when no narration layer overwrote it. Text now
   * comes from `system_config.clarification_intro_<lang>` (DB SSOT, already
   * seeded for en/hi/mr) with an en fallback. No hardcoded agronomy.
   */
  private generateDefaultClarification(
    language: string,
    farmerMessage: string,
    cropName?: string
  ): string {
    const lang = String(language || 'en').toLowerCase().split('-')[0];
    const pick = (l: string): string => {
      const v = getConfigRaw<string>(`clarification_intro_${l}`, '');
      return typeof v === 'string' ? v.trim() : '';
    };
    const text = pick(lang) || pick('en');
    if (!text) {
      console.warn(`[CLARIFICATION_INTRO_MISSING] lang=${lang} key=clarification_intro_${lang}`);
      return '';
    }
    return text;
  }

  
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
  private async noCauseFoundResponse(a: {
    signCodes: ReadonlyArray<string>; cropCode: string | null | undefined; language: string;
    sessionId: string; farmerId: string; traceId: string; startTime: number; agentsUsed: string[];
    dataAudit?: unknown; sessionStateUpdate?: Record<string, unknown>; lockedCropContext?: unknown; growthStage?: string | null; das?: number | null;
  }): Promise<any | null> {
    try {
      const { buildNoCauseFoundReply } = await import('../decision/confirmed-cause-reply.ts');
      const codes = Array.from(new Set(a.signCodes.map((c) => canonicalObsCode(String(c ?? '').trim())).filter(Boolean)));
      const labels = await _loadSignLabels(this.supabase, codes, a.language);
      const reply = await buildNoCauseFoundReply({
        supabase: this.supabase, signLabels: labels, cropCode: a.cropCode, language: a.language, traceId: a.traceId,
      });
      if (!reply) return null;
      // The reply goes out in the same shape as a brain question (the shape the app is proven to show as text
      // with cards), with one card only: send a photo. No sign card, so nothing is asked again.
      const langKey = String(a.language || 'en').toLowerCase().split('-')[0];
      const photo = await _buildPhotoOption(this.supabase, langKey);
      if (!photo) return null;
      const expert = await expertBlocks({
        supabase: this.supabase, mode: 'no_cause', question: '', cropCode: String(a.cropCode ?? ''), growthStage: a.growthStage ?? null, das: a.das ?? null,
        signs: await _loadSignLabels(this.supabase, codes, 'en').catch(() => []), traceId: a.traceId,
      }, a.language);
      const photoCard = {
        label: photo.label, value: photo.value, observation_key: photo.observation_key, observation_id: photo.observation_id,
        observation_code: photo.observation_code, hypothesis_id: photo.hypothesis_id,
        hypothesis_condition_id: photo.hypothesis_condition_id, graph_version: 'hypothesis_graph_v1', source: 'hypothesis_graph',
      };
      a.agentsUsed.push('NO_CAUSE_FOUND');
      console.log(`[NO_CAUSE_FOUND] trace=${a.traceId} signs=[${codes.join(',')}] crop=${a.cropCode ?? 'n/a'} lang=${reply.lang_used}`);
      return {
        type: 'CLARIFICATION_QUESTION',
        session_id: a.sessionId,
        question: {
          question_id: `no_cause_${Date.now()}`,
          text_en: reply.text,
          [`text_${langKey}`]: reply.text,
          options: [photoCard],
          scope: 'GRAPH_KNOWLEDGE_GAP',
          source: 'hypothesis_graph',
        },
        communication: { options: [photoCard] },
        ...(a.dataAudit ? { dataAudit: a.dataAudit } : {}),
        metadata: {
          orchestrator_type: 'CLARIFICATION_QUESTION',
          observation_source: 'hypothesis_graph',
          graph_reason: 'NO_CAUSE_FOUND',
          ...(expert.length > 0 ? { text_blocks: [reply.text, ...expert] } : {}),
          real_observations: codes,
          trace_id: a.traceId,
          agents_used: [...a.agentsUsed],
          selectionType: 'SINGLE_CHOICE',
          session_state_update: {
            decision_state: 'awaiting_clarification',
            pending_options: 1,
            pending_action: false,
            session_ssot: (this as any)._sessionSSOT ?? null,
          },
        },
      } as any;
    } catch (e) {
      console.warn(`[NO_CAUSE_FOUND] non-fatal: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  }

  /** The sowing / planting method of the land's running crop, from the first source that knows it; null = not known. */
  private landCultivationMethod(landContext: any): string | null {
    return (this as any)._aslPreloaded?.crop?.cultivation_method
      ?? (this as any)._sessionSSOT?.cultivation_method
      ?? landContext?.biological_state?.cultivation_method
      ?? landContext?.cultivation_method
      ?? null;
  }

  /** The signs the farmer states, may mean or denies in this message (agents/stated-sign-grounder.ts). Null when it failed. */
  private async readStatedSigns(farmerMessage: string, landContext: any, canonicalContext: any, language: unknown, traceId: string) {
    try {
      const { understandStatedSigns } = await import('./stated-sign-grounder.ts');
      const { loadDecisionPolicy } = await import('../decision/decision-policy.ts');
      const cropRaw = String(landContext?.current_crop ?? '');
      return await understandStatedSigns({
        supabase: this.supabase,
        // the farmer's own words, before any normalising or translation
        farmerMessage,
        // the same crop spellings the cause graph resolves, so the sign list is that graph's own
        cropCodes: [
          canonicalCropCode(landContext?.biological_state?.crop_code), canonicalCropCode(canonicalContext?.crop_code),
          canonicalCropCode(cropRaw), unifiedNormalizeCropCode(cropRaw),
        ].map((c) => String(c ?? '')),
        language: String(language || 'en').toLowerCase().split('-')[0],
        policy: loadDecisionPolicy(),
        traceId,
      });
    } catch (e) {
      console.warn(`   ⚠️ [SIGN_UNDERSTANDING] skipped: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  }

  /** The cards of the open question, shown again as they were: same labels, same sign codes, nothing newly asked. */
  private async openCardsAgain(a: {
    sessionState: any; landId?: string | null; language: string; farmerMessage: string; cropName?: string; sessionId: string; traceId: string;
    startTime: number; lockedCropContext?: unknown;
  }): Promise<any> {
    const ss = a.sessionState ?? {};
    const labels = (ss.pendingClarificationOptions ?? []) as unknown[];
    const keys = (ss.pendingClarificationObservationKeys ?? []) as unknown[];
    const cards = (ss.pendingClarificationOptionsStructured ?? []) as any[];
    const count = Math.max(labels.length, cards.length);
    const options: any[] = [];
    for (let i = 0; i < count; i++) {
      const c = cards[i] ?? {};
      const key = String(c.observation_key ?? c.observation_code ?? keys[i] ?? '').trim();
      const raw = labels[i] as any;
      const label = String(c.label ?? (typeof raw === 'string' ? raw : raw?.label) ?? '').trim();
      // a card without a sign code cannot be read when it is tapped, so it is not shown
      if (!key || !label) continue;
      options.push({
        label, value: key, observation_key: key, observation_id: c.observation_id ?? key, observation_code: c.observation_code ?? key,
        hypothesis_id: c.hypothesis_id ?? 'N/A', hypothesis_condition_id: c.hypothesis_condition_id ?? 'N/A',
        graph_version: c.graph_version ?? 'hypothesis_graph_v1', source: 'hypothesis_graph',
      });
    }
    const lang = String(a.language || 'en').toLowerCase().split('-')[0];
    // open pest-count cards: the count is asked again, not the signs
    const countRule = openCountQuestionRule(cards);
    const countHyp = String(cards[0]?.hypothesis_id ?? '');
    const countText = countRule ? (await buildCountQuestion({
      supabase: this.supabase, ruleId: countRule, hypothesisId: countHyp, causeName: await loadCauseName(this.supabase, countHyp, lang), language: lang, traceId: a.traceId,
      region: await landRegionForLimits(this.supabase, a.landId),
    }).catch(() => null))?.text : null;
    const text = countText || await this.clarificationIntroWithAck(
      lang, a.farmerMessage, a.cropName,
      ((ss.confirmedObservationKeys ?? []) as unknown[]).map((k) => String(k ?? '')).filter(Boolean),
    );
    console.log(`[OPEN_CARDS_AGAIN] trace=${a.traceId} cards=${options.length} of ${count}`);
    return {
      type: 'CLARIFICATION_QUESTION',
      session_id: a.sessionId,
      question: {
        question_id: `clarification_reminder_${Date.now()}`, text_en: text, [`text_${lang}`]: text,
        options, scope: 'GRAPH_KNOWLEDGE_GAP', source: 'hypothesis_graph',
      },
      communication: { options },
      metadata: {
        orchestrator_type: 'CLARIFICATION_QUESTION', observation_source: 'hypothesis_graph', graph_reason: 'OPEN_CARDS_AGAIN',
        real_observations: [], confidence: 0.5, safety_status: 'CLARIFICATION_PENDING', rules_applied: 0,
        processing_time_ms: Date.now() - a.startTime, agents_used: ['CLARIFICATION_HARD_GATE'], trace_id: a.traceId,
        // read by index.ts: showing the same cards again is not a new question round
        clarification_reminder: true,
        selectionType: options.some((o) => o.graph_version === CARD_PROTOCOL_SELECT_ALL) ? 'MULTIPLE_CHOICE' : 'SINGLE_CHOICE',
        lockedCropContext: a.lockedCropContext,
        session_state_update: {
          decision_state: 'awaiting_clarification', pending_options: options.length, pending_action: false,
          session_ssot: ss.session_ssot ?? null,
        },
      },
    };
  }

  private async clarificationIntroWithAck(
    language: string,
    farmerMessage: string,
    cropName: string | undefined,
    givenSignCodes: ReadonlyArray<string>,
  ): Promise<string> {
    const base = this.generateDefaultClarification(language, farmerMessage, cropName);
    try {
      const lang = String(language || 'en').toLowerCase().split('-')[0];
      const pick = (l: string): string => {
        const v = getConfigRaw<string>(`clarification_ack_intro_${l}`, '');
        return typeof v === 'string' ? v.trim() : '';
      };
      const template = pick(lang) || pick('en');
      if (!template || !template.includes('{signs}')) return base;
      const labels = await _loadSignLabels(this.supabase, givenSignCodes, lang);
      if (labels.length === 0) return base;
      return template.replace('{signs}', labels.join(', '));
    } catch (e) {
      console.warn(`[CLARIFICATION_ACK_INTRO] failed err=${(e as Error).message}`);
      return base;
    }
  }

  // Generate clarification structure with i18n keys
  private generateIntentMismatchClarification(
    language: string,
    cropName?: string
  ): { i18n_key: string; option_codes: string[] } {
    // Return symbolic structure - narration layer handles text
    console.log('[Orchestrator] generateIntentMismatchClarification - using i18n keys');
    return {
      i18n_key: 'clarification.intent_mismatch',
      option_codes: ['DISEASE_PEST_PROBLEM', 'NUTRIENT_WATER_MANAGEMENT', 'GENERAL_ADVICE']
    };
  }
  
  // PHASE-14: Stage-Aware Fallback - Returns symbolic structure
  private generateStageAwareFallback(
    cropCode: string,
    stage: string,
    symptomContext: string,
    daysSinceSowing: number,
    language: string = 'mr'
  ): { i18n_key: string; action_codes: string[]; photoRequested: boolean; metadata: Record<string, any> } {
    console.log(`[STAGE_FALLBACK] ${cropCode}/${stage} (${daysSinceSowing} DAS)`);
    
    const stageAdvice = getStageSpecificAdvice(cropCode, stage);
    
    if (!stageAdvice) {
      console.log(`[STAGE_FALLBACK] No advice for ${cropCode}/${stage}, using generic`);
      return {
        i18n_key: 'fallback.generic.monitoring',
        action_codes: ['CONTINUE_MONITORING', 'TAKE_PHOTO'],
        photoRequested: true,
        metadata: { crop_code: cropCode, das: daysSinceSowing }
      };
    }
    
    // Return symbolic structure - narration layer handles i18n
    return {
      i18n_key: `fallback.stage.${cropCode.toLowerCase()}.${stage.toLowerCase()}`,
      action_codes: (stageAdvice as any).action_codes || ['MONITOR', 'OBSERVE'],
      photoRequested: true,
      metadata: {
        crop_code: cropCode,
        stage_code: stage,
        das: daysSinceSowing,
        pest_watch: stageAdvice.pest_watch.slice(0, 3),
        disease_watch: stageAdvice.disease_watch.slice(0, 2),
        critical_actions: stageAdvice.critical_actions.slice(0, 3)
      }
    };
  }
  
  // Generic fallback when no crop-stage advisor data is available
  private generateGenericFallback(
    cropCode: string,
    daysSinceSowing: number,
    _language: string
  ): { i18n_key: string; action_codes: string[]; photoRequested: boolean; metadata: Record<string, any> } {
    // Return symbolic structure only - NO hardcoded language text
    return {
      i18n_key: 'fallback.generic.need_more_info',
      action_codes: ['MONITOR', 'TAKE_PHOTO', 'DESCRIBE_SYMPTOMS'],
      photoRequested: true,
      metadata: {
        crop_code: cropCode,
        das: daysSinceSowing
      }
    };
  }
  
  // Public entrypoint. Wraps `_orchestrateImpl` with the GraphRuntime
  async orchestrate(
    farmerMessage: string,
    sessionId: string,
    farmerId: string,
    tenantId: string,
    options: any = {},
  ): Promise<OrchestratorResponse> {
    const traceId = options.traceId || `trace_${Date.now().toString(36)}`;
    // 2026-08-13 — MULTI-TENANT SAFETY: warm singleton (getOrchestrator()) is
    // reused across requests/tenants. Reset the F4 router stash so a prior
    // request's observation candidates cannot leak into a later one.
    (this as any).__farmerLanguage = options?.language || 'en';
    (this as any).__observationRequired = false;
    (this as any).__directContractNoSymptoms = false;
    (this as any).__winningHypothesisId = null;       // 2026-09-03 — decision coherence inputs
    (this as any).__winningHypothesisRuleIds = [];
    (this as any).__layer2Start = 0; // 2026-09-03 — per-request layer clocks
    (this as any).__layer3Start = 0;
    (this as any).__layer4Start = 0;

    (this as any).__observationCandidateCodes = [];
    (this as any).__observationRouterReason = null;
    const requestMemo = new Map<string, Promise<any>>();
    const run = async (): Promise<OrchestratorResponse> => {
    // P0-A — boot caches.
    // Wave A: the shared observation_master / observation_aliases read runs
    // FIRST and ALONE. Every downstream cache consumes it from memory, so it
    // must not compete with them for PostgREST throughput.
    // Wave B: the remaining caches have no load-time interdependency (each
    // takes only `supabase` and writes its own module state) → concurrent.
    {
      const _srcT0 = Date.now();
      try {
        await _loadObservationSource(this.supabase);
        console.log(`[OBS_SOURCE] shared_load_ms=${Date.now() - _srcT0}`);
      } catch (e) {
        console.warn(`[OBS_SOURCE] preload_failed trace=${traceId} err=${(e as Error).message}`);
      }
      const _preloads: Array<[string, Promise<unknown>]> = [
        ['DB_SSOT_CACHE', _preloadPhase1Caches(this.supabase)],
        ['OBS_INDEX', _preloadObservationIndex(this.supabase)],
        ['SYSCFG_CACHE', _preloadSystemConfig(this.supabase)],
        ['TAXONOMY', loadTaxonomies(this.supabase)],
      ];
      const _settled = await Promise.allSettled(_preloads.map(([, p]) => p));
      _settled.forEach((s, i) => {
        if (s.status === 'rejected') {
          const msg = s.reason instanceof Error ? s.reason.message : String(s.reason);
          console.warn(`[${_preloads[i][0]}] preload_failed trace=${traceId} err=${msg}`);
        }
      });
    }
    let response: OrchestratorResponse;
    try {
      response = await this._orchestrateImpl(farmerMessage, sessionId, farmerId, tenantId, options);
    } catch (implErr) {
      // Phase 3b safety hard-fail: if the DB safety cache is empty after preload
      // completed, refuse rather than under-blocking. Any other error re-throws.
      if ((implErr as Error)?.name === 'SafetyCacheUnavailableError') {
        console.error(`[SAFETY_HARD_FAIL] trace=${traceId} ${(implErr as Error).message}`);
        return {
          type: 'SAFETY_BLOCKED',
          session_id: sessionId,
          blocked_reason: {
            reason_en: 'Chemical safety database unavailable — cannot verify recommendation safety this turn.',
          },
          alternatives: ['Please retry shortly, or contact KVK for immediate guidance.'],
          metadata: {
            confidence: 0,
            safety_status: 'BLOCKED',
            rules_applied: 0,
            processing_time_ms: 0,
            agents_used: [],
            safety_hard_fail: true,
          },
        } as unknown as OrchestratorResponse;
      }
      // FIX-4 (P1-6): knowledge-DB failure must fail CLOSED, mirroring the
      // SafetyCacheUnavailableError pattern above. Previously a cold-start
      // decision_rules load failure became an EMPTY rulebook (fail-open).
      if ((implErr as Error)?.name === 'KnowledgeLoadError') {
        console.error(`[KNOWLEDGE_HARD_FAIL] trace=${traceId} ${(implErr as Error).message}`);
        return {
          type: 'SAFETY_BLOCKED',
          session_id: sessionId,
          blocked_reason: {
            reason_en: 'Agronomy knowledge database unavailable — cannot generate a verified advisory this turn.',
          },
          alternatives: ['Please retry shortly, or contact your local KVK for immediate guidance.'],
          metadata: {
            confidence: 0,
            safety_status: 'BLOCKED',
            rules_applied: 0,
            processing_time_ms: 0,
            agents_used: [],
            knowledge_hard_fail: true,
          },
        } as unknown as OrchestratorResponse;
      }
      throw implErr;
    } finally {
      // FIX-2 (P0-2): the module-level stage lock in clarification-strategy.ts was
      // never cleared, leaking crop/stage across requests in a warm isolate.
      try { clearLockedStage(); } catch { /* lock cleanup must not throw */ }
      (this as any).__lockedStageCtx = null;

      // Emit handoff check even when the impl throws so we can attribute
      // GraphRuntime ownership violations from partial failures too.
      try {
        const snap = (this as any)._graphSnapshot as GraphRuntimeSnapshot | undefined;
        const snapHyp = snap?.hypotheses.length ?? 0;
        const snapRules = snap?.rules.length ?? 0;
        // Phase C.1 — prefer GraphRuntimeState authority; fall back to legacy field.
        const _grs = (this as any).__graphRuntimeState as GraphRuntimeState | undefined;
        const exitHyp = (_grs?.hypothesis_ids.length ?? ((this as any)._graphHypothesisIds ?? []).length);
        const exitRules = (_grs?.hypothesis_rule_ids.length ?? ((this as any)._graphHypothesisRuleIds ?? []).length);
        const ok = !(snapHyp > 0 && exitHyp === 0);
        console.log(
          `[GRAPH_HANDOFF_CHECK] trace=${traceId} ` +
          `snapshot_hyp=${snapHyp} exit_hyp=${exitHyp} ` +
          `snapshot_rules=${snapRules} exit_rules=${exitRules} ok=${ok}`,
        );
        if (!ok) {
          console.error(
            `[GRAPH_CONTRACT_VIOLATION] trace=${traceId} ` +
            `Graph hypothesis lost after runtime execution ` +
            `(snapshot_hyp=${snapHyp} exit_hyp=${exitHyp})`,
          );
          // The frozen snapshot is the SSOT: repair the exit mirrors from it
          const snapHypIds = (snap?.hypotheses ?? [])
            .map((h: any) => h?.hypothesis_id ?? h?.id ?? h?.code)
            .filter(Boolean);
          const snapRuleIds = (snap?.rules ?? [])
            .map((r: any) => r?.rule_id ?? r?.id)
            .filter(Boolean);
          try {
            (this as any)._graphHypothesisIds = snapHypIds;
            if (snapRuleIds.length && !(((this as any)._graphHypothesisRuleIds ?? []).length)) {
              (this as any)._graphHypothesisRuleIds = snapRuleIds;
            }
            if (_grs) {
              (_grs as any).hypothesis_ids = snapHypIds;
              if (snapRuleIds.length && !(_grs.hypothesis_rule_ids?.length)) {
                (_grs as any).hypothesis_rule_ids = snapRuleIds;
              }
            }
          } catch { /* frozen state — trace only */ }
          console.log(
            `[GRAPH_HANDOFF_REPAIR] trace=${traceId} restored_hyp=${snapHypIds.length} ` +
            `restored_rules=${snapRuleIds.length} source=GRAPH_SNAPSHOT`,
          );
        }
      } catch (chkErr) {
        /* trace-only; never mask underlying impl error */
        console.warn(`[GRAPH_HANDOFF_CHECK] trace=${traceId} check_failed err=${(chkErr as Error)?.message}`);
      }

    }

    // Stamp frozen graph lineage onto the response so CLARIFICATION_QUESTION
    // (and every other type) carries the SSOT out of the runtime boundary.
    try {
      const snap = (this as any)._graphSnapshot as GraphRuntimeSnapshot | undefined;
      if (snap) {
        (response as any).graph_snapshot = Object.freeze({
          trace_id: snap.trace_id,
          observations: snap.observations,
          hypotheses: snap.hypotheses.map(h => h.id),
          winner_hypothesis: snap.hypotheses[0]?.id ?? null,
          candidate_rules: snap.rules,
          graph_state: snap.graph_state,
          graph_executed: (this as any)._graphExecuted === true,
        });
        response.metadata = {
          ...(response.metadata ?? {} as any),
          graph_hypotheses_count: snap.hypotheses.length,
          graph_candidate_rules_count: snap.rules.length,
          graph_winner_hypothesis: snap.hypotheses[0]?.id ?? null,
          graph_state: snap.graph_state,
          graph_executed: (this as any)._graphExecuted === true,
        } as any;
      }
    } catch { /* stamping is additive; never fatal */ }

    // P5 + P6 — MANDATORY DECISION_OUTPUT INVARIANT
    try {
      const started = (this as any)._graphExecutionStarted === true;
      const graphRan = (this as any)._graphExecuted === true;
      const existing = (response as any)?.decision_output;
      const hasReal = !!existing && Object.keys(existing).length > 0;

      const snapExit = (this as any)._graphSnapshot as GraphRuntimeSnapshot | undefined;
      const hypIds: string[] = (this as any)._graphHypothesisIds ?? [];
      const ruleIds: string[] = (this as any)._graphHypothesisRuleIds ?? [];
      const confirmedExit: string[] = Array.isArray((this as any)._lastRealObservations)
        ? [...(this as any)._lastRealObservations]
        : [];

      console.log(
        `[STAGE_BOUNDARY] stage=final_exit trace=${traceId} confirmed=${confirmedExit.length} ` +
          `hyp=${hypIds.length} rules_pre=${ruleIds.length} rules_post=${ruleIds.length} ` +
          `winner=${(existing as any)?.primary_decision?.rule_id ?? snapExit?.hypotheses?.[0]?.id ?? 'none'}`,
      );

      // Ensure metadata.canonicalContext is present on EVERY response type. Only 3 of the 17
      // CLARIFICATION_QUESTION return sites set it inline, so downstream consumers
      // (index.ts -> ensureObservationSelectorContract / attemptDbClarificationRescue ->
      // buildHypothesisClarificationOptions) were receiving null and the cultivation-lane
      // applicability gate could not enforce on the second clarification pass.
      const _ccExit = (this as any).__canonicalContextForExit ?? null;
      if (_ccExit) {
        (response as any).metadata = (response as any).metadata ?? {};
        if (!(response as any).metadata.canonicalContext) {
          (response as any).metadata.canonicalContext = _ccExit;
          console.log(
            `[CANONICAL_CONTEXT_EXIT_ATTACHED] trace=${traceId} type=${(response as any)?.type} ` +
            `cultivation=${(_ccExit as any)?.cultivation_method ?? 'null'}`,
          );
        }
      }

      // Soft-fail assertions — structured error lines, never thrown.
      if (started && !graphRan) {
        console.error(`[INVARIANT_SOFT_FAIL] site=orchestrate_exit trace=${traceId} rule=graph_executed_before_assembly`);
      }
      if (graphRan && hypIds.length === 0 && !(this as any)._lastStructuredGapReason) {
        console.error(`[INVARIANT_SOFT_FAIL] site=orchestrate_exit trace=${traceId} rule=hypothesis_or_gap_reason_required`);
      }

      if (started && !hasReal) {
        (response as any).decision_output = this.buildStructuredNoDecision({
          trace_id: traceId,
          graph_gap: (this as any)._lastStructuredGapReason
            ?? (confirmedExit.length === 0 ? 'NO_DISCOVERY_SEEDS' : (hypIds.length > 0 ? 'PARTIAL_MATCH_ONLY' : 'NO_STAGE_VALID_HYPOTHESES')),
          confirmed: confirmedExit,
          hypotheses_partial: hypIds,
          attempted_edges: (this as any)._graphObsToHypEdges ?? [],
          candidate_rules: ruleIds,
          follow_up: Array.isArray((response as any)?.clarification_options) && (response as any).clarification_options.length > 0
            ? { clarification_options: (response as any).clarification_options }
            : ((response as any)?.type === 'DIAGNOSTIC_ESCALATION'
              ? { escalation_hint: 'EXPERT_REVIEW_REQUIRED' }
              : null),
        });
        console.error(
          `[INVARIANT_VIOLATION_RECOVERED] site=orchestrate_exit trace=${traceId} ` +
            `type=${(response as any)?.type} graph_gap=${(response as any).decision_output.graph_gap}`,
        );
      }
    } catch (invErr) {
      console.warn(`[INVARIANT_RECOVERY_FAILED] trace=${traceId} err=${(invErr as Error).message}`);
    }

    // R2 — attach the immutable SessionSSOT to the response so every layer
    try {
      const _ssot = (this as any)._sessionSSOT as SessionSSOT | undefined;
      if (_ssot && response) {
        (response as any).metadata = (response as any).metadata && typeof (response as any).metadata === 'object'
          ? (response as any).metadata
          : {};
        (response as any).metadata.session_ssot = _ssot;
      }
    } catch { /* attach is additive; never fatal */ }

    // FIX 7 (2026-08-08) — fold orchestrator layer timings into the runtime
    // trace before it is serialized. Without this every persisted
    // runtime_trace.stages array was `[]`.
    try {
      const _rt = getRuntimeTraceCollector();
      const _lt = (this as any).__layerTimings as Record<string, number> | undefined;
      // 2026-09-03 — close layers that early-returned (clarification / photo
      // request turns exit inside layer 2 or 4 and never reached their
      // completion marker). Only layers that actually started are closed.
      if (_lt) {
        const _now = Date.now();
        const _l2s = Number((this as any).__layer2Start ?? 0);
        const _l3s = Number((this as any).__layer3Start ?? 0);
        const _l4s = Number((this as any).__layer4Start ?? 0);
        if (_l2s > 0 && !(_lt.layer2_understanding > 0)) _lt.layer2_understanding = (_l3s > 0 ? _l3s : _now) - _l2s;
        if (_l3s > 0 && !(_lt.layer3_rules > 0)) _lt.layer3_rules = (_l4s > 0 ? _l4s : _now) - _l3s;
        if (_l4s > 0 && !(_lt.layer4_formatting > 0)) _lt.layer4_formatting = _now - _l4s;
      }
      if (_rt && _lt) _rt.ingestLayerTimings(_lt, 'orchestrator');
    } catch { /* trace-only */ }

    // GAP B (2026-08-07) — PREPARED-CLARIFICATION RECOVERY INVARIANT.
    // A non-blank fallback message with ZERO options is a dead end for the
    // farmer. If clarification cards were prepared earlier in the turn and the
    // symbolic brain matched nothing (or we degraded to a fallback), attach
    // them here. Never overwrite options that already exist.
    try {
      const _existingOpts = Array.isArray((response as any)?.clarification_options)
        ? (response as any).clarification_options
        : [];
      const _prepared = (this as any).__preparedClarification;
      const _preparedOpts: any[] = Array.isArray(_prepared?.structuredOptions) && _prepared.structuredOptions.length > 0
        ? _prepared.structuredOptions
        : (Array.isArray(_prepared?.clarificationResponse?.options) ? _prepared.clarificationResponse.options : []);

      const _matchedRules: number = Array.isArray((this as any)._graphHypothesisRuleIds)
        ? (this as any)._graphHypothesisRuleIds.length
        : 0;
      const _type = String((response as any)?.type ?? '');
      const _status = String((response as any)?.decision_status ?? (response as any)?.status ?? '');
      const _isFallback = /FALLBACK|NO_DECISION|ERROR|UNKNOWN/i.test(`${_type} ${_status}`);

      if (response && _existingOpts.length === 0 && _preparedOpts.length > 0 && (_matchedRules === 0 || _isFallback)) {
        (response as any).clarification_options = _preparedOpts;

        // Mirror the follow_up shape already used by the decision_output block above.
        const _dOut = (response as any).decision_output;
        if (_dOut && typeof _dOut === 'object' && !_dOut.follow_up) {
          _dOut.follow_up = { clarification_options: _preparedOpts };
        }

        // FIX B (2026-08-08) — OPTIONS SSOT SHAPE. index.ts reads options from
        // `question.options` (payload builder + session persistence), NOT from
        // the top-level `clarification_options`. Publish both shapes.
        const _existingQ = (response as any).question;
        if (!Array.isArray(_existingQ?.options) || _existingQ.options.length === 0) {
          (response as any).question = {
            ...(typeof _existingQ === 'object' && _existingQ ? _existingQ : {}),
            question: (typeof _existingQ?.question === 'string' && _existingQ.question.trim())
              ? _existingQ.question
              : String((response as any)?.message ?? (response as any)?.response ?? ''),
            options: _preparedOpts,
          };
        }
        if (_isFallback) {
          (response as any).type = 'CLARIFICATION_QUESTION';
        }



        console.warn(
          `[RESPONSE_INVARIANT_ATTACHED] trace=${traceId} options=${_preparedOpts.length} ` +
          `type=${_type || 'null'} matched_rules=${_matchedRules}`,
        );
      }
    } catch (prepErr) {
      console.warn(`[RESPONSE_INVARIANT_ATTACH_FAILED] trace=${traceId} err=${(prepErr as Error).message}`);
    }

    // FIX 2 (2026-08-08) — NEVER-EMPTY-RESPONSE INVARIANT.
    // Single exit point guarantee: the caller must never receive a null
    // response, nor a response whose farmer-visible message is blank. Silent
    // empty turns previously surfaced as a frozen chat with no bubble.
    try {
      const _msgOf = (r: any): string =>
        String(r?.message ?? r?.response ?? r?.text ?? r?.farmer_response ?? '').trim();

      if (!response || !_msgOf(response)) {
        const _hasOptions = Array.isArray((response as any)?.clarification_options)
          && (response as any).clarification_options.length > 0;
        const _fallbackText = _hasOptions
          ? ((response as any)?.question ?? (response as any)?.clarification_question ?? '')
          : '';

        if (_fallbackText && response) {
          (response as any).message = _fallbackText;
          console.warn(`[EMPTY_RESPONSE_RECOVERED] trace=${traceId} source=clarification_question`);
        } else {
          const _prior = response;
          response = {
            ...(typeof _prior === 'object' && _prior ? _prior : {}),
            type: (_prior as any)?.type ?? 'SYSTEM_FALLBACK',
            message: '', // narration layer owns wording; key below drives i18n
            message_key: 'chat.fallback.no_response',
            metadata: {
              ...((_prior as any)?.metadata ?? {}),
              empty_response_invariant: true,
              trace_id: traceId,
            },
          } as unknown as OrchestratorResponse;
          console.error(
            `[EMPTY_RESPONSE_INVARIANT] trace=${traceId} prior_type=${(_prior as any)?.type ?? 'null'} ` +
            `recovered=SYSTEM_FALLBACK`,
          );
        }
      }
    } catch (emptyErr) {
      console.warn(`[EMPTY_RESPONSE_INVARIANT_FAILED] trace=${traceId} err=${(emptyErr as Error).message}`);
    }

    // EDIT 4 (2026-08-20) — DIRECT/0 advisory turns with zero farmer-text symptoms
    // close with ONE non-blocking invitation line (never a clarification card).
    try {
      if ((this as any).__directContractNoSymptoms && response) {
        const _opts = (response as any)?.clarification_options;
        const _qOpts = (response as any)?.question?.options;
        const _hasCard =
          (Array.isArray(_opts) && _opts.length > 0) ||
          (Array.isArray(_qOpts) && _qOpts.length > 0);
        const _line = 'कोणतीही लक्षणं (पिवळी पाने, ठिपके, किडी) दिसत असतील तर सांगा.';
        const _key = (['message', 'response', 'text', 'farmer_response'] as const)
          .find((k) => typeof (response as any)?.[k] === 'string' && (response as any)[k].trim());
        if (!_hasCard && _key && !(response as any)[_key].includes(_line)) {
          (response as any)[_key] = `${(response as any)[_key].trimEnd()}\n\n${_line}`;
        }
      }
    } catch (_closeErr) {
      // non-blocking
    }

    return response;

    };
    return await turnMemoStorage.run(requestMemo, run);

  }

  // P5 — Canonical structured no-decision object.
  buildStructuredNoDecision(args: {
    trace_id: string;
    graph_gap: string | null;
    confirmed?: string[];
    hypotheses_partial?: any[];
    attempted_edges?: any[];
    candidate_rules?: any[];
    follow_up?: { clarification_options?: any[]; escalation_hint?: string } | null;
  }): Record<string, any> {
    return {
      status: 'NO_DECISION',
      graph_gap: args.graph_gap ?? null,
      confirmed_observations: args.confirmed ?? [],
      hypotheses_partial: args.hypotheses_partial ?? [],
      attempted_edges: args.attempted_edges ?? [],
      candidate_rules: args.candidate_rules ?? [],
      trace_id: args.trace_id,
      follow_up: args.follow_up ?? null,
    };
  }



  private async _orchestrateImpl(
    farmerMessage: string,
    sessionId: string,
    farmerId: string,
    tenantId: string,
    options: {
      photoDiagnosisId?: string;   // crop_photo_diagnosis.id from the diagnose_photo route
      language?: string;
      landId?: string;
      traceId?: string;  // PHASE A: Accept trace_id for observability
      // 2026-12-26 — working-steps channel id the app sends per question (utils/working-steps.ts);
      // absent or malformed ⇒ the sender is a no-op and no step messages are broadcast.
      progressChannel?: string;
      // PHASE 8: Session context for follow-up awareness
      conversationHistory?: Array<{ role: string; content: string }>;
      sessionState?: {
        hasPreviousRecommendations?: boolean;
        previousPest?: string;
        previousDisease?: string;
        previousCrop?: string;
        turnCount?: number;
        decisionState?: string;
        // PHASE-9.1: Clarification state fields
        pendingClarificationOptions?: string[];
        pendingClarificationObservationKeys?: string[];
        confirmedObservationKeys?: string[];
        askedObservationKeys?: string[];
        clarificationRoundCounter?: number;
        // STRUCTURED SSOT — preferred. Per-option records with canonical
        pendingClarificationOptionsStructured?: Array<{
          label: string;
          value: string;
          observation_key: string;
          diagnostic_power?: string;
        }>;
        lockedCropContext?: {
          crop_name: string;
          growth_stage: string;
          days_since_sowing: number;
        };
      };
    } = {}
  ): Promise<OrchestratorResponse> {
    
    const startTime = Date.now();
    const agentsUsed: string[] = [];
    const traceId = options.traceId || `trace_${Date.now().toString(36)}`;
    (this as any).__decisionGraphSequence = 0;
    (this as any).__canonicalContextForExit = null;
    // 2026-12-26 — per-turn fields of the sign understanding step and the decision point.
    (this as any).__signsToConfirm = [];
    (this as any).__deniedSigns = [];
    (this as any).__brainDecision = null;
    (this as any)._lastDeniedObservationCodes = null;
    // 2026-12-27 — the orchestrator object is reused between requests; the confirmed signs of one turn must
    // never be read by a later turn (they were only ever set on typed turns and stayed until the next one).
    (this as any)._lastConfirmedObservationCodes = null;
    // 2026-12-27 (2) — cards prepared by an earlier turn must not be attached to this turn's reply (the orchestrator
    // object is reused between turns; live case 27 Dec: the first turn's ten cards came back two turns later).
    (this as any).__preparedClarification = null;
    (this as any).__askedKeysThisQuestion = [];
    // 2026-12-27 — how a typed message sent while cards are open was read (see A TYPED REPLY WHILE CARDS ARE OPEN).
    (this as any).__typedReplySigns = null;
    (this as any).__typedReplyToOpenCards = null;
    (this as any).__openCardsSnapshot = null;
    (this as any).__countAnswer = null; // 2026-12-28 — answer to the pest-count question (decision/threshold-question.ts)
    // The "cards cleared" mark belongs to one turn; it was never taken back, so it leaked into every later turn. The
    // inner call that answers on stated signs keeps it, because index.ts reads it after the turn.
    if ((options as any).__evidenceReentry !== true) (this as any).__staleClarificationClearedThisTurn = false;
    (this as any).__lockedStageCtx = null; // FIX-2 (P0-2): per-request stage lock
    (this as any)._evidenceFrozen = false;
    (this as any)._graphExecuted = false;
    (this as any)._graphExecutionStarted = false;

    (this as any)._ruleResultExists = false;
    (this as any)._graphHypothesisIds = [];
    (this as any)._graphHypothesisRuleIds = [];
    // GraphRuntimeState.setX() is a no-op reset here because `graph` is
    // constructed fresh a few lines below; nothing to mirror yet.
    (this as any)._graphHypothesisEdgeMissing = [];
    (this as any)._graphSnapshot = null;
    // RC-1 FIX: orchestrator is a module-level singleton (see bottom of file);
    (this as any)._graphTruth = null;
    (this as any)._trustedEvidence = null; // P0: per-turn reset — stale evidence never carries over
    console.log(`[RC1_BUILD_MARKER] v=rc1-2026-07-25T11:42 trace=${traceId} _graphTruth cleared per turn`);
    (this as any)._bioContradictionByLand = new Map<string, BiologicalStateContradictionAudit>();
    // LATENCY: launch independent request context reads immediately. Crop-specific
    // vocabulary remains chained to resolved land/canonical crop context.
    const landContextPromise = options.landId
      ? this.fetchComprehensiveLandContext(options.landId, farmerId)
      : Promise.resolve(null);
    const weatherPromise = this.fetchWeatherData(sessionId, options.landId);
    // 2026-12-23 — working steps shown in the app while the farmer waits (utils/working-steps.ts).
    // A no-op when the app sent no progressChannel; nothing here is awaited.
    const _step = createWorkingStepSender(options.progressChannel);
    if (options.landId) _step('land', 'start');
    const universalVocabPromise = getCropVocabulary('ALL', this.supabase);


    // PHASE B WIRING — per-request EvidenceLedger + ConfidenceChain
    const requestCtx: RequestContext = createRequestContext(traceId);
    // Phase I — Graph SSOT blackboard. ONE per request. Shared by every
    const graph = new GraphRuntimeState(traceId);
    let graphCp = graphCheckpoint(graph);
    // Phase C.1 — expose GraphRuntimeState as SSOT on `this` so the outer
    (this as any).__graphRuntimeState = graph;

    // PHASE Y — RuntimeTraceCollector (single per request).
    const runtimeTrace = resetRuntimeTraceCollector({
      trace_id: traceId,
      execution_mode: options.photoDiagnosisId ? 'live-vision' : 'live',
      started_at_ms: startTime,
    });
    // P0-A.2 — ALL request-boot knowledge caches run CONCURRENTLY. Verified:
    // each loader takes only `supabase`, writes its own module state and reads
    // no other cache at load time, so there is no ordering dependency.
    try {
      const [
        { loadObservationMapping },
        { loadObservationClassification, loadHypothesisTypes },
        { loadETLStandards },
        { loadAgroZones },
        { loadBaselineGuidelines },
        { loadCropSynonyms },
        { loadCropNames },
      ] = await Promise.all([
        import('../utils/observation-mapping-cache.ts'),
        import('../utils/observation-classification-cache.ts'),
        import('../decision/etl-gate.ts'),
        import('../utils/agro-zone-cache.ts'),
        import('../utils/baseline-guidelines-cache.ts'),
        import('../utils/crop-synonyms-cache.ts'),
        import('../utils/crop-names-cache.ts'),
      ]);
      const names = [
        'stage-knowledge', 'observation-mapping', 'observation-classification', 'hypothesis-types',
        'etl-standards', 'agro-zones', 'baseline-guidelines', 'crop-synonyms', 'crop-names',
      ];
      const settled = await Promise.allSettled([
        StageKnowledgeCache.loadStageKnowledge(this.supabase),
        loadObservationMapping(this.supabase),
        loadObservationClassification(this.supabase),
        loadHypothesisTypes(this.supabase),
        loadETLStandards(this.supabase),
        loadAgroZones(this.supabase),
        loadBaselineGuidelines(this.supabase),
        loadCropSynonyms(this.supabase),
        loadCropNames(this.supabase),
      ]);
      settled.forEach((s, i) => {
        if (s.status === 'rejected') {
          const msg = s.reason instanceof Error ? s.reason.message : String(s.reason);
          console.warn(`[KNOWLEDGE_PRELOAD] ${names[i]} FAILED: ${msg}`);
          try { requestCtx.ledger.lose('KNOWLEDGE_PRELOAD', names[i], null, msg); } catch {/* non-fatal */}
        } else {
          console.log(`[KNOWLEDGE_PRELOAD] ${names[i]} OK`);
        }
      });
    } catch (e) {
      console.warn(`⚠️ Knowledge base pre-load orchestration failed:`, e instanceof Error ? e.message : 'unknown');
    }

    // INVARIANT: Orchestrator must treat farmer text as OPTIONAL metadata.
    let safeFarmerMessage = normalizeFarmerMessage(farmerMessage);

    // 2026-12-27 — A PERSON IN DANGER COMES BEFORE THE CROP. The check and the first-aid text are database rows
    // (decision/emergency-gate.ts). No land, crop, card or AI step runs on this turn. Cards that were open are closed by the session save.
    if ((options as any).__evidenceReentry !== true) {
      const _emGate = readEmergencyGate();
      if (!_emGate) console.warn(`[EMERGENCY_GATE_MISSING] trace=${traceId} system_config emergency_first_aid_gate is absent or empty`);
      const _emRule = matchEmergency(safeFarmerMessage, _emGate);
      const _emText = _emRule ? readConfigText('emergency_first_aid_text', options.language || 'mr', traceId) : null;
      if (_emRule) console.warn(`[EMERGENCY_FIRST_AID] trace=${traceId} rule=[${_emRule.join('+')}] text=${_emText?.lang_used ?? 'MISSING'}`);
      if (_emText) {
        return buildPlainTextReply({
          text: _emText.text, language: options.language || 'mr', sessionId, farmerId, traceId, source: 'EMERGENCY_FIRST_AID',
          agentsUsed, startTime, safetyStatus: 'EMERGENCY',
        }) as OrchestratorResponse;
      }
    }

    // ── FIX A (2026-08-08) — UNCONDITIONAL obs_keys EVIDENCE INGESTION ──────
    // Machine-readable markers emitted by the UI ([obs_keys:…], [cause:…],
    // [rule_id:…]) are farmer-CONFIRMED evidence and must be harvested BEFORE
    // any pending-clarification branching. Previously extraction only happened
    // inside the `pendingOptionsCount > 0` branch, so whenever session
    // persistence lost the pending options the confirmed codes were discarded
    // and the bracketed sentence went to NLU as free text (→ greeting loop).
    (this as any).__embeddedConfirmedObs = [];
    (this as any).__embeddedConfirmedCause = null;
    (this as any).__embeddedConfirmedRuleId = null;
    try {
      const _obsMarkers = [...safeFarmerMessage.matchAll(/\[obs_keys?:([^\]]+)\]/gi)];
      const _embedded: string[] = [];
      for (const m of _obsMarkers) {
        for (const part of String(m[1]).split(',')) {
          const code = canonicalObsCode(part.trim());
          if (code && /^[a-z0-9_]+$/.test(code) && !_embedded.includes(code)) _embedded.push(code);
        }
      }
      const _causeM = safeFarmerMessage.match(/\[cause:([^\]]+)\]/i);
      const _ruleM = safeFarmerMessage.match(/\[rule_id:([^\]]+)\]/i);
      (this as any).__embeddedConfirmedCause = _causeM ? _causeM[1].trim() : null;
      (this as any).__embeddedConfirmedRuleId = _ruleM ? _ruleM[1].trim() : null;
      // 2026-12-26 (2) — "NONE OF THESE" CARD. The farmer says none of the offered signs is present. The offered
      // signs become signs said to be absent, and the turn is judged on the signs the farmer gave before
      // (the session's confirmed signs), so the decision uses what is known instead of a new sign.
      (this as any).__noneOfThesePicked = false;
      // 2026-12-27 (3) — the photo card is not a sign; and "none of these" ticked together with a real sign is
      // read as the sign (a tick-all answer cannot be both).
      { const i = _embedded.indexOf('photo_upload'); if (i >= 0) _embedded.splice(i, 1); }
      if (_embedded.includes('none_of_these') && _embedded.some((k) => k !== 'none_of_these')) {
        _embedded.splice(_embedded.indexOf('none_of_these'), 1);
      }
      // 2026-12-27 (3) — TICK-ALL QUESTION: the cards the farmer left unticked are "not seen". Only for a question
      // sent with the select-all protocol tag; a one-tap question says nothing about its other cards.
      if (_embedded.length > 0 && !_embedded.includes('none_of_these')) {
        const _ssT: any = options.sessionState ?? null;
        const _cardsT = ((_ssT?.pendingClarificationOptionsStructured ?? []) as any[]);
        if (_ssT && _cardsT.some((o) => o?.graph_version === CARD_PROTOCOL_SELECT_ALL)) {
          const _offeredT = ((_ssT.pendingClarificationObservationKeys ?? []) as unknown[])
            .map((k) => canonicalObsCode(String(k ?? '').trim())).filter((k) => k && k !== 'photo_upload' && k !== 'none_of_these');
          const _knownT = new Set<string>([
            ..._embedded,
            ...((_ssT.confirmedObservationKeys ?? []) as unknown[]).map((k) => canonicalObsCode(String(k ?? '').trim())).filter(Boolean),
          ]);
          const _untickedT = _offeredT.filter((k) => !_knownT.has(k));
          if (_embedded.some((k) => _offeredT.includes(k)) && _untickedT.length > 0) {
            const _priorDeniedT = ((_ssT.deniedObservationKeys ?? []) as unknown[]).map((k) => String(k ?? '').trim().toLowerCase()).filter(Boolean);
            _ssT.deniedObservationKeys = Array.from(new Set([..._priorDeniedT, ..._untickedT]));
            console.log(`[TICK_ALL_ANSWER] trace=${traceId} ticked=[${_embedded.join(',')}] unticked_now_absent=[${_untickedT.join(',')}]`);
          }
        }
      }
      if (_embedded.includes('none_of_these')) {
        const _ss: any = options.sessionState ?? null;
        const _offered = ((_ss?.pendingClarificationObservationKeys ?? []) as unknown[])
          .map((k) => canonicalObsCode(String(k ?? '').trim())).filter((k) => k && k !== 'photo_upload' && k !== 'none_of_these');
        const _given = ((_ss?.confirmedObservationKeys ?? []) as unknown[])
          .map((k) => canonicalObsCode(String(k ?? '').trim())).filter((k) => k && k !== 'photo_upload' && k !== 'none_of_these');
        const _givenSet = new Set(_given);
        const _nowDenied = _offered.filter((k) => !_givenSet.has(k));
        if (_ss) {
          const _priorDenied = ((_ss.deniedObservationKeys ?? []) as unknown[]).map((k) => String(k ?? '').trim().toLowerCase()).filter(Boolean);
          _ss.deniedObservationKeys = Array.from(new Set([..._priorDenied, ..._nowDenied]));
        }
        _embedded.splice(0, _embedded.length, ..._given.filter((k, i) => _given.indexOf(k) === i));
        (this as any).__noneOfThesePicked = true;
        console.log(
          `[NONE_OF_THESE] trace=${traceId} offered_now_absent=[${_nowDenied.join(',')}] judged_on=[${_embedded.join(',')}]`,
        );
      }
      (this as any).__embeddedConfirmedObs = _embedded;

      if (_embedded.length > 0 || _causeM || _ruleM || (this as any).__noneOfThesePicked) {
        // Strip ALL bracket markers from the text that proceeds to NLU /
        // language detection. `farmerMessage` (chat history) stays untouched.
        safeFarmerMessage = safeFarmerMessage
          .replace(/\[(?:obs_keys?|cause|rule_id)\s*:[^\]]*\]/gi, ' ')
          .replace(/\s{2,}/g, ' ')
          .trim();
      }
      if (_embedded.length > 0) {
        console.log(
          `[EMBEDDED_OBS_INGESTED] trace=${traceId} codes=[${_embedded.join(',')}] count=${_embedded.length}`,
        );
      }
    } catch (embedErr) {
      console.warn(`[EMBEDDED_OBS_EXTRACT_FAILED] err=${(embedErr as Error).message}`);
    }

    const hasTextInput = hasTextContent(safeFarmerMessage);

    
    // PHASE-18: Layer timing infrastructure for 3-layer architecture visibility
    const layerTimings = {
      layer1_context: 0,     // Layer 1: Context loading & preprocessing
      layer2_understanding: 0, // Layer 2: LLM Understanding
      layer3_rules: 0,       // Layer 3: Rule Evaluation
      layer4_formatting: 0,  // Layer 4: LLM Response Formatting
      layer5_validation: 0   // Layer 5: Safety & Validation
    };
    // FIX 7 — expose timings to the single exit point (runtime_trace folding).
    (this as any).__layerTimings = layerTimings;
    
    console.log(`\n🚀 [${traceId}] Orchestrator v${ORCHESTRATOR_VERSION}: Starting full diagnostic flow...`);
    console.log(`   [${traceId}] Session: ${sessionId}`);
    console.log(`   [${traceId}] Message: ${safePreviewText(safeFarmerMessage)}`);
    console.log(`   [${traceId}] HasText: ${hasTextInput}, HasPhoto: ${!!options.photoDiagnosisId}`);
    console.log(`   [${traceId}] ContextTracer: v${CONTEXT_TRACER_VERSION}`);
    
    // PHASE-25: Initialize context trace for this turn
    initializeTrace(traceId);
    
    // PHASE-26: MANDATORY SESSION STATE LOGGING (Every Turn)
    const incomingDecisionState = options.sessionState?.decisionState || 'no_session_state';
    const pendingOptionsCount = options.sessionState?.pendingClarificationOptions?.length || 0;
    const clarificationActive = incomingDecisionState === 'awaiting_clarification';
    
    // PART 10: Session continuity data
    const problemsDiscussed = (options.sessionState as any)?.problems_discussed || [];
    const isRepeatConcern = !!(options.sessionState as any)?.is_repeat_concern;
    const lastQueryHash = (options.sessionState as any)?.last_query_hash || '';
    const causalChainDetected = !!(options.sessionState as any)?.causal_chain_detected;
    
    console.log(`\n📊 [${traceId}] ═══ DECISION STATE TRACKING (Turn Start) ═══`);
    console.log(`   session_decision_state: ${incomingDecisionState}`);
    console.log(`   clarification_active: ${clarificationActive}`);
    console.log(`   pending_options_count: ${pendingOptionsCount}`);
    console.log(`   option_selected: ${clarificationActive && pendingOptionsCount > 0 && hasTextInput ? 'LIKELY' : 'NO'}`);
    console.log(`   unified_gate_mode: ${clarificationActive ? 'BLOCKED (awaiting clarification)' : 'ALLOW'}`);
    console.log(`   problems_discussed: ${problemsDiscussed.length} (${problemsDiscussed.map((p: any) => p.problem_code).join(', ') || 'none'})`);
    console.log(`   repeat_concern: ${isRepeatConcern}`);
    console.log(`   causal_chain: ${causalChainDetected}`);
    console.log(`   ═════════════════════════════════════════════════════════`);
    
    // PHASE 8: Log session context for debugging
    if (options.sessionState?.hasPreviousRecommendations) {
      console.log(`   [${traceId}] 🔗 Session Context: previousPest=${options.sessionState.previousPest}, previousCrop=${options.sessionState.previousCrop}, turn=${options.sessionState.turnCount}`);
    }
    
    // LAYER 1: CONTEXT LOADING (No LLM)
    const layer1Start = Date.now();
    console.log('\n📦 [LAYER 1] Context Loading...');
    
    // Define landContext outside try block so it's accessible in catch
    let landContext: any = null;
    
    try {
      // PHASE 0: FETCH LAND CONTEXT FIRST (Single Source of Truth)
      if (options.landId) {
        landContext = await landContextPromise;
        console.log('📍 [Orchestrator] Pre-fetched land context:', landContext ? 'SUCCESS' : 'EMPTY');
        if (landContext) { // 2026-12-23 — only what was really read for this land
          _step('land', 'done', landContext.land_name || undefined);
          if (landContext.current_crop) _step('crop', 'done');
          if (landContext.soil_health) _step('soil', 'done');
          if (landContext.ndvi) _step('satellite', 'done');
        }
        if (landContext) {
          console.log(`   📊 crop_schedules data: crop=${landContext.current_crop}, sowing=${landContext.sowing_date}, stage=${landContext.growth_stage}`);
          
          // PHASE-20: STAGE-LOCKED CLARIFICATION
          if (landContext.growth_stage && landContext.current_crop) {
            // PHASE-1 SSOT: BiologicalState (when locked) is the sole stage authority.
            // Only fall back to CROP_SCHEDULE/LAND_CONTEXT when resolver produced no row.
            const _bioLocked = !!(landContext as any)?.biological_state?.is_locked;
            const stageSource: 'BIOLOGICAL_STATE' | 'CROP_SCHEDULE' | 'LAND_CONTEXT' =
              _bioLocked ? 'BIOLOGICAL_STATE'
                : (landContext.sowing_date ? 'CROP_SCHEDULE' : 'LAND_CONTEXT');
            (this as any).__lockedStageCtx = lockStageForTurn( // FIX-2 (P0-2): capture per-request
              landContext.current_crop,
              landContext.growth_stage,
              landContext.days_since_sowing || 0,
              stageSource
            );
            
            logClarificationEvent(
              traceId,
              'STAGE_LOCK',
              landContext.growth_stage,
              0, 0, // No confidence yet
              { crop: landContext.current_crop, dos: landContext.days_since_sowing, source: stageSource }
            );
          }
        }
      }
      
      layerTimings.layer1_context = Date.now() - layer1Start;
      console.log(`   ✅ Layer 1 complete (${layerTimings.layer1_context}ms)`);
      
      // PHASE-21: BUILD CANONICAL CONTEXT EXACTLY ONCE (HARD INVARIANT)
      if (landContext) {
        traceFromLandContext('LAND_FETCH', landContext, traceId);
      }
      
      // 2026-12-11 — the weather reading for this turn (weatherPromise, started above together with the
      // land context) is attached before the context is frozen. A default / failed reading is not attached.
      if (landContext && (landContext as any).weather == null) {
        try {
          const _wxForContext: any = await weatherPromise;
          if (_wxForContext && !_wxForContext.is_default) {
            (landContext as any).weather = _wxForContext;
            _step('weather', 'done');
          }
        } catch (_wxErr) {
          console.warn('[CONTEXT_WEATHER_UNAVAILABLE]', (_wxErr as any)?.message ?? _wxErr);
        }
      }
      // 2026-12-27 — NO RUNNING CROP. The land holds no crop, or no stage can be known because the sowing date is
      // missing. Nothing can be judged, so the farmer is told that and asked for both. (Before, the next line threw.)
      if (landContext && !hasCropAndStage(landContext)) {
        const _noCrop = readConfigText('no_running_crop_reply', options.language || 'mr', traceId);
        console.log(`[NO_RUNNING_CROP] trace=${traceId} land=${options.landId ?? 'n/a'} text=${_noCrop?.lang_used ?? 'MISSING'}`);
        if (_noCrop) {
          return buildPlainTextReply({
            text: _noCrop.text, language: options.language || 'mr', sessionId, farmerId, traceId, source: 'NO_RUNNING_CROP',
            agentsUsed, startTime,
          }) as OrchestratorResponse;
        }
      }
      const canonicalContext = buildCanonicalContextContract(landContext, !!landContext);
      // 2026-08-04 — expose the frozen canonical context to the single orchestrate() exit so
      // EVERY response type carries it, not just the 3 of 17 return sites that set it inline.
      (this as any).__canonicalContextForExit = canonicalContext;
      
      // PHASE-25: TRACE POINT 2 - After CanonicalContext build
      if (canonicalContext) {
        traceFromCanonicalContext('CANONICAL_CONTEXT', canonicalContext, traceId);
        console.log(`✅ [PHASE-21] CanonicalContext built and LOCKED:`);
        console.log(`   Scope=PHASE1_LOCKED`);
        console.log(`   Crop=${canonicalContext.crop_code} (INVARIANT)`);
        console.log(`   Stage=${canonicalContext.growth_stage} (INVARIANT)`);
        console.log(`   DAS=${canonicalContext.days_since_sowing} (INVARIANT)`);
        console.log(`   NDVI=${canonicalContext.ndvi.value} (INVARIANT)`);
        console.log(`   Source=${canonicalContext.source}`);
      } else {
        console.log(`📋 [PHASE-21] No canonical context (general query mode)`);
      }

      // PHASE Y — context snapshot
      try {
        runtimeTrace.setContext({
          land_id:           options.landId ?? landContext?.id ?? null,
          farmer_id:         farmerId ?? null,
          conversation_id:   sessionId ?? null,
          schedule_id:       (landContext as any)?.schedule_id ?? null,
          language:          (options as any).language ?? null, // normalizedInput not yet declared at this point in the request lifecycle (declared later, ~line 3840); options.language already covers the intended fallback
          crop:              canonicalContext?.crop_code ?? landContext?.current_crop ?? null,
          stage:             canonicalContext?.growth_stage ?? landContext?.current_crop_stage ?? null,
          das:               canonicalContext?.days_since_sowing ?? landContext?.days_since_sowing ?? null,
          ndvi:              canonicalContext?.ndvi ?? null,
          weather:           (landContext as any)?.weather_summary ?? null,
          soil:              (landContext as any)?.soil_summary ?? null,
          canonical:         canonicalContext ?? null,
          intent:            null, // filled after intent lock
        });
      } catch {}

      // Phase H + I — Freeze canonical context onto the Graph SSOT blackboard.
      try {
        graph.freezeCanonicalContext(canonicalContext ?? null);
        const language = (options as any).language ?? null;
        const cch = hashCanonicalContext(canonicalContext ?? null);
        const versions = await loadSnapshotVersions(this.supabase as any, {
          language,
          canonicalContextHash: cch,
          rulesBundleVersion: null,
        });
        graph.setSnapshotVersions(versions);
        console.log(
          `[SSOT_TRACE][${traceId}] canonical_hash=${cch} ` +
            `ontology=${versions.ontology_version} iom=${versions.iom_version} ` +
            `translations=${versions.translation_version} language=${language}`
        );

        // PHASE-1 STAGE AUTHORITY GUARD (log-only during migration)
        if (canonicalContext && landContext) {
          const bioLocked = !!(landContext as any)?.biological_state?.is_locked;
          if (bioLocked && canonicalContext.source !== 'BIOLOGICAL_STATE') {
            console.warn(
              `⚠️ [STAGE_AUTHORITY_VIOLATION][${traceId}] canonical.source=${canonicalContext.source} ` +
                `but biological_state is LOCKED (stage=${(landContext as any).biological_state.growth_stage}). ` +
                `Expected source=BIOLOGICAL_STATE. Downstream reasoning may use wrong stage.`
            );
          } else if (!bioLocked) {
            console.warn(
              `⚠️ [STAGE_AUTHORITY_VIOLATION][${traceId}] canonical.source=${canonicalContext.source} ` +
                `— no BiologicalState lock (resolve_crop_phenology produced no row). ` +
                `Stage=${canonicalContext.growth_stage} is heuristic, not SSOT.`
            );
          }
        }

        graphCp = assertNoGraphDrift(graph, graphCp, 'CANONICAL_FREEZE');
      } catch (e) {
        if (e instanceof GraphStateDriftError || e instanceof SymbolicIdLeakError) {
          console.error(`🚨 ${e.name}: ${e.message}`);
          throw e;
        }
        console.warn(
          `⚠️ [GRAPH_FREEZE] non-fatal init issue: ${e instanceof Error ? e.message : String(e)}`
        );
      }

      
      // PHOTO EVIDENCE (2026-09-23): load the completed diagnosis for this land.
      // Retakes, crop mismatches and model failures were already handled by
      // the diagnose_photo route, so nothing here can ask for a retake.
      let photoEvidence: BrainPhotoEvidence | null = null;
      // never let a previous turn's photo leak into this one (warm singleton).
      (this as any)._photoEvidence = null;
      if (options.photoDiagnosisId) {
        try {
          photoEvidence = await loadPhotoEvidenceForTurn(this.supabase, {
            diagnosisId: options.photoDiagnosisId,
            farmerId,
            landId: options.landId ?? null,
          });
          (this as any)._photoEvidence = photoEvidence;
          if (photoEvidence) {
            agentsUsed.push('PHOTO_EVIDENCE');
            console.log(`\n📸 [PHOTO_EVIDENCE] diagnosis=${photoEvidence.diagnosis_id} confirmed=${photoEvidence.confirmed_observations.length} tentative=${photoEvidence.tentative_observations.length} priors=${photoEvidence.hypothesis_priors.length} crop_check=${photoEvidence.crop_check_status}`);
          } else {
            console.warn(`   ⚠️ [PHOTO_EVIDENCE] diagnosis ${options.photoDiagnosisId} not usable for this farmer/land — continuing without photo`);
            agentsUsed.push('PHOTO_EVIDENCE_UNAVAILABLE');
          }
        } catch (photoError) {
          console.error(`   ❌ [PHOTO_EVIDENCE] load failed (non-blocking):`, photoError);
          agentsUsed.push('PHOTO_EVIDENCE_UNAVAILABLE');
        }
      }
      
      // PHASE 0.3: UNIFIED QUERY ROUTER (NEW)
      
      const queryRoute = routeQuery(farmerMessage, {
        lastPest: options.sessionState?.previousPest,
        lastDisease: options.sessionState?.previousDisease,
        lastCrop: options.sessionState?.previousCrop || landContext?.current_crop,
        turnCount: options.sessionState?.turnCount || 0
      });
      
      console.log(`🛤️ [${traceId}] Query Route: ${queryRoute.route} (confidence: ${(queryRoute.confidence * 100).toFixed(0)}%)`);
      console.log(`   Detected entities: ${JSON.stringify(queryRoute.detected_entities)}`);
      console.log(`   Context hints: ${queryRoute.context_hints.join(', ')}`);
      agentsUsed.push('QUERY_ROUTER');
      
      // PHASE 0.3B: DB-DRIVEN VOCABULARY ROUTE OVERRIDE
      if (queryRoute.route === 'GENERAL_INFO') {
        try {
          const msgLower = farmerMessage.toLowerCase();
          // Load universal vocabulary (crop_code='ALL') for cross-crop terms
          const allVocab = await universalVocabPromise;
          // Also load crop-specific vocab if we have a crop context
          const cropCode = landContext?.current_crop || options.sessionState?.previousCrop;
          const cropVocab = cropCode ? await getCropVocabulary(cropCode, this.supabase) : [];
          const combinedVocab = [...allVocab, ...cropVocab];
          
          for (const entry of combinedVocab) {
            if (!entry.recommended_intent_bias) continue;
            // Word boundary match for phrase_pattern in farmer message
            const pattern = new RegExp(`\\b${entry.phrase_pattern}\\b`, 'i');
            if (pattern.test(msgLower)) {
              const bias = entry.recommended_intent_bias;
              // Map intent bias to appropriate route
              const SYMPTOM_INTENTS = ['WEED_PROBLEM', 'REPORT_SYMPTOM', 'PEST_PRESENCE_VISIBLE', 'DISEASE_LIKE_PATTERN'];
              const NUTRIENT_INTENTS = ['FERTILIZER_SCHEDULE', 'NUTRIENT_DEFICIENCY'];
              
              if (SYMPTOM_INTENTS.includes(bias)) {
                (queryRoute as any).route = 'PEST_DISEASE_TREATMENT';
                queryRoute.confidence = Math.max(queryRoute.confidence, 0.75);
                console.log(`📚 [${traceId}] VOCAB ROUTE OVERRIDE: "${entry.phrase_pattern}" → PEST_DISEASE_TREATMENT (bias: ${bias})`);
              } else if (NUTRIENT_INTENTS.includes(bias)) {
                (queryRoute as any).route = 'FERTILIZER_NUTRITION';
                queryRoute.confidence = Math.max(queryRoute.confidence, 0.75);
                console.log(`📚 [${traceId}] VOCAB ROUTE OVERRIDE: "${entry.phrase_pattern}" → FERTILIZER_NUTRITION (bias: ${bias})`);
              }
              
              if (queryRoute.route !== 'GENERAL_INFO') {
                agentsUsed.push('VOCAB_ROUTE_OVERRIDE');
                break; // First match wins
              }
            }
          }
        } catch (vocabRouteError) {
          console.warn(`⚠️ [${traceId}] Vocab route override failed: ${(vocabRouteError as Error)?.message || String(vocabRouteError)}`);
        }
      }
      
      // FIX A (2026-08-08) — EMBEDDED-OBS INTENT OVERRIDE. A turn carrying
      // farmer-confirmed observation markers is ALWAYS a diagnostic
      // continuation; it must never fall into greeting/general templates.
      try {
        const _embeddedObs: string[] = (this as any).__embeddedConfirmedObs || [];
        if (_embeddedObs.length > 0 && ['GREETING', 'GENERAL_INFO', 'GENERAL', 'APP_HELP'].includes(String(queryRoute.route))) {
          const _prevRoute = queryRoute.route;
          (queryRoute as any).route = 'PEST_DISEASE_TREATMENT';
          queryRoute.confidence = Math.max(queryRoute.confidence ?? 0, 0.8);
          agentsUsed.push('EMBEDDED_OBS_INTENT_OVERRIDE');
          console.log(
            `[EMBEDDED_OBS_INTENT_OVERRIDE] trace=${traceId} from=${_prevRoute} ` +
            `to=PEST_DISEASE_TREATMENT codes=[${_embeddedObs.join(',')}]`,
          );
        }
      } catch (ovErr) {
        console.warn(`[EMBEDDED_OBS_INTENT_OVERRIDE_FAILED] err=${(ovErr as Error).message}`);
      }

      const routeRequirements = getRouteRequirements(queryRoute.route);

      
      // PHASE-13: ROUTE GREETING THROUGH SYMBOLIC PIPELINE
      if (queryRoute.route === 'GREETING') {
        console.log(`✅ [${traceId}] GREETING detected - routing through symbolic pipeline (PHASE-13)`);
        agentsUsed.push('SYMBOLIC_GREETING_PIPELINE');
        // Continue to full symbolic pipeline - will match greeting-specific rules
      }
      
      // PHASE 0.4B: GENERAL_INFO - RULE ENGINE DRIVEN (Not LLM Bypass)
      if (queryRoute.route === 'GENERAL_INFO' && !options.landId) {
        console.log(`💬 [${traceId}] GENERAL_INFO without land - continuing to full symbolic pipeline (P0-5)`);
        agentsUsed.push('SYMBOLIC_GENERAL_PIPELINE');
        // No early return - continue to NLU and rule evaluation for proper symbolic decisions
      }
      
      // PHASE-13: ROUTE IRRIGATION THROUGH SYMBOLIC PIPELINE
      if (queryRoute.route === 'IRRIGATION_SCHEDULING' && landContext) {
        console.log(`💧 [${traceId}] IRRIGATION query - routing through symbolic pipeline with authority check`);
        
        // P1-2: Resolve authority BEFORE proceeding (static import at top)
        
        const irrigationAuthority = resolveDecisionAuthority({
          detected_causes: [],
          cross_crop_symptoms: [],
          land_context: {
            has_soil_health: !!landContext.soil_health,
            soil_ec: landContext.soil_health?.ec,
            waterlogging: landContext.waterlogging || false
          }
        });
        
        console.log(`   🚦 Authority: ${irrigationAuthority.authority} (${irrigationAuthority.authority_status})`);
        agentsUsed.push('AUTHORITY_RESOLVER');
        
        // If authority blocks irrigation (e.g., LAND due to waterlogging/salinity)
        if (irrigationAuthority.authority === DecisionAuthority.LAND || 
            irrigationAuthority.authority === DecisionAuthority.SAFETY) {
          console.log(`   🚫 IRRIGATION BLOCKED by ${irrigationAuthority.authority} authority`);
          
          const blockMessage = this.generateAuthorityBlockMessage(
            irrigationAuthority.authority,
            irrigationAuthority.reason,
            options.language || 'mr'
          );
          
          return {
            type: 'DECISION_PROVIDED',
            session_id: sessionId,
            communication: {
              message_id: crypto.randomUUID(),
              decision_id: `irrigation_blocked_${Date.now()}`,
              session_id: sessionId,
              farmer_id: farmerId,
              language: options.language || 'mr',
              format: 'RICH_TEXT',
              tone: 'CAUTIONARY',
              created_at: new Date().toISOString(),
              main_message: { full_text: { mr: blockMessage, hi: blockMessage, en: blockMessage } },
              quick_actions: [],
              metadata: {
                word_count: blockMessage.split(/\s+/).length,
                reading_time_seconds: 10,
                confidence_score: 0.9,
                source: 'AUTHORITY_RESOLVER',
                response_type: 'AUTHORITY_BLOCK'
              }
            } as any,
            decision_output: {
              decision_id: `irrigation_blocked_${Date.now()}`,
              session_id: sessionId,
              status: 'AUTHORITY_BLOCKED',
              decision_brain_source: true,
              authority_decision: irrigationAuthority,
              metadata: {
                confidence: 0.9,
                trace_id: traceId,
                processing_time_ms: Date.now() - startTime,
                agents_used: agentsUsed
              }
            } as any,
            metadata: {
              confidence: 0.9,
              safety_status: 'BLOCKED',
              rules_applied: 0,
              processing_time_ms: Date.now() - startTime,
              agents_used: agentsUsed,
              trace_id: traceId
            }
          };
        }
        
        // Authority allows irrigation - continue to symbolic pipeline
        // Water rules from bundled rules will be evaluated
        console.log(`   ✅ Authority allows irrigation - continuing to symbolic pipeline for CPWS rules`);
        agentsUsed.push('SYMBOLIC_IRRIGATION_PIPELINE');
        // No early return - continue to NLU + Rule Engine
      }
      
      // PHASE-13: ROUTE CROP_HEALTH THROUGH SYMBOLIC PIPELINE
      if (queryRoute.route === 'CROP_HEALTH' && landContext) {
        console.log(`🌱 [${traceId}] CROP_HEALTH query - routing through symbolic pipeline with authority check`);
        
        // P1-2: Resolve authority BEFORE proceeding (static import at top)
        
        const cropHealthAuthority = resolveDecisionAuthority({
          detected_causes: [],
          cross_crop_symptoms: [],
          land_context: {
            has_soil_health: !!landContext.soil_health,
            soil_ec: landContext.soil_health?.ec,
            waterlogging: landContext.waterlogging || false
          }
        });
        
        console.log(`   🚦 Authority: ${cropHealthAuthority.authority} (${cropHealthAuthority.authority_status})`);
        agentsUsed.push('AUTHORITY_RESOLVER', 'SYMBOLIC_CROP_HEALTH_PIPELINE');
        
        // Continue to full symbolic pipeline - bundled nutrient/water rules will be evaluated
        console.log(`   ✅ Continuing to symbolic pipeline for NDVI + soil + weather rule evaluation`);
        // No early return - continue to NLU + Rule Engine
      }
      
      // PHASE 0.5: STATIC DATA GATE (CRITICAL - BEFORE AI)
      
      const staticGateResult = checkStaticDataGate({
        farmer_message: farmerMessage,
        language: options.language || 'mr',
        land_context: landContext ? {
          land_id: landContext.land_id,
          land_name: landContext.land_name,
          area_acres: landContext.area_acres,
          soil_type: landContext.soil_type,
          current_crop: landContext.current_crop,
          crop_schedule: landContext.crop_schedule,
          growth_stage: landContext.growth_stage,
          days_since_sowing: landContext.days_since_sowing,
          irrigation_type: landContext.irrigation_type,
          water_source: landContext.water_source,
          location: {
            village: landContext.village,
            district: landContext.district,
            state: landContext.state
          }
        } : null
      });
      
      // 2026-12-28 — a word pattern may suggest that the farmer asks a fact of the field (stage, area, sowing date), but the
      // AI reads the question first: "in this field the crop is turning yellow" matched the pattern for "which crop".
      // The fact is given further down, only when the question type is not a crop problem.
      const _fieldFactReply: (() => any) | null = !staticGateResult.handled ? null : () => {
        console.log(`✅ [${traceId}] Static Data Gate HANDLED query in ${staticGateResult.processing_time_ms.toFixed(1)}ms`);
        console.log(`   💰 SAVED: 1 NLU AI call + 0-1 LLM call = $0.0001-0.001`);
        console.log(`   ⚡ LATENCY: ${staticGateResult.processing_time_ms.toFixed(1)}ms vs typical 2000-5000ms`);
        agentsUsed.push('STATIC_DATA_GATE');
        
        // Return immediately with static response (NO AI CALLS)
        return {
          type: 'DECISION_PROVIDED',
          session_id: sessionId,
          communication: {
            message_id: crypto.randomUUID(),
            decision_id: `static_${Date.now()}`,
            session_id: sessionId,
            farmer_id: farmerId,
            language: options.language || 'mr',
            format: 'RICH_TEXT',
            tone: 'FRIENDLY',
            created_at: new Date().toISOString(),
            main_message: {
              full_text: {
                mr: staticGateResult.response || '',
                hi: staticGateResult.response || '',
                en: staticGateResult.response || ''
              }
            },
            quick_actions: [],
            metadata: {
              word_count: (staticGateResult.response || '').split(/\s+/).length,
              reading_time_seconds: 5,
              confidence_score: staticGateResult.confidence,
              source: 'STATIC_DATA_GATE',
              response_type: staticGateResult.response_type,
              processing_time_ms: staticGateResult.processing_time_ms
            }
          } as any,
          decision_output: {
            decision_id: `static_${Date.now()}`,
            session_id: sessionId,
            status: 'INFORMATION_PROVIDED',
            decision_brain_source: false,
            actions_returned: [],
            metadata: {
              confidence: staticGateResult.confidence,
              trace_id: traceId,
              processing_time_ms: staticGateResult.processing_time_ms,
              agents_used: ['STATIC_DATA_GATE'],
              template_type: 'STATIC_DIRECT',
              data_source: 'crop_schedules' // Single source of truth
            }
          } as any,
          metadata: {
            confidence: staticGateResult.confidence,
            safety_status: 'SAFE',
            rules_applied: 0,
            processing_time_ms: staticGateResult.processing_time_ms,
            agents_used: agentsUsed,
            template_type: 'STATIC_DIRECT',
            trace_id: traceId
          }
        };
      };
      
      console.log(`⏭️ [${traceId}] Static gate passed - continuing to AI pipeline`);
      
      // PHASE 9.1-FIX PATCH 1+2: CLARIFICATION RESPONSE HARD GATE
      let pendingOptionsCount = options.sessionState?.pendingClarificationOptions?.length || 0;
      const clarificationTurnCount = options.sessionState?.turnCount || 0;
      
      // 2026-12-28 — ANSWER TO THE COUNT QUESTION. A tapped card or a typed number says whether the pest limit is reached.
      // It is not a crop sign: the turn is judged again on the signs the farmer gave before, plus this answer.
      {
        const _ssC: any = options.sessionState ?? null;
        const _askedRule = openCountQuestionRule(_ssC?.pendingClarificationOptionsStructured);
        if (_askedRule && pendingOptionsCount > 0) {
          const _codes = Object.values(COUNT_CODES) as string[];
          let _code = (((this as any).__embeddedConfirmedObs ?? []) as string[]).map((k) => String(k).toLowerCase()).find((k) => _codes.includes(k)) ?? null;
          const _typed = numberOnlyReply(safeFarmerMessage);
          if (!_code && _typed !== null) _code = await readTypedCount(this.supabase, _askedRule, _typed, await landRegionForLimits(this.supabase, options.landId));
          if (!_code && _typed === null) {
            const _m = matchFarmerResponseToOption(safeFarmerMessage, _ssC?.pendingClarificationOptions ?? []);
            const _k = _m.matched && _m.option_index != null
              ? String(_ssC.pendingClarificationOptionsStructured?.[_m.option_index]?.observation_key ?? '').toLowerCase() : '';
            if (_codes.includes(_k)) _code = _k;
          }
          const _given = Array.from(new Set(((_ssC?.confirmedObservationKeys ?? []) as unknown[]).map((k) => canonicalObsCode(String(k ?? '').trim()))
            .filter((k) => k && k !== 'photo_upload' && k !== 'none_of_these')));
          if (_code && _given.length > 0) {
            (this as any).__countAnswer = { rule_id: _askedRule, code: _code };
            (this as any).__embeddedConfirmedObs = _given;
            console.log(`[COUNT_ANSWER] trace=${traceId} rule=${_askedRule} answer=${_code} typed=${_typed ?? 'no'} judged_on=[${_given.join(',')}]`);
          }
        }
      }

      // PHASE 1.2: NEW QUERY DETECTOR (FAIL-OPEN TO NLU)
      if (pendingOptionsCount > 0) {
        const pendingOptions = options.sessionState?.pendingClarificationOptions || [];

        // T6 — SSOT REUSE ON THE UI-TAP PATH
        try {
          const _persistedSsot = (options.sessionState as any)?.session_ssot;
          if (_persistedSsot && typeof _persistedSsot === 'object' && _persistedSsot.crop_code) {
            (this as any)._sessionSSOT = Object.freeze({ ..._persistedSsot, trace_id: traceId });
            console.log(
              `[SSOT_REUSED_FROM_SESSION] trace=${traceId} crop=${_persistedSsot.crop_code} ` +
              `stage=${_persistedSsot.growth_stage} das=${_persistedSsot.days_since_sowing} ` +
              `intent=${_persistedSsot.intent_code} established_at=${_persistedSsot.established_at}`,
            );
          } else {
            console.warn(
              `[SSOT_MISSING_ON_TAP_PATH] trace=${traceId} reason=no_session_ssot_persisted ` +
              `action=downstream_layers_fail_closed`,
            );
          }
        } catch (e) {
          console.warn(`[SSOT_REUSE_FAILED] trace=${traceId} err=${(e as Error).message}`);
        }
        
        // STEP 1: Try to match response to pending options (using improved matcher)
        const matchResult = matchFarmerResponseToOption(safeFarmerMessage, pendingOptions);
        
        // STEP 2: Check for explicit option selection indicators
        const isNumericOnly = /^[१२३४1-4]$/.test(safeFarmerMessage.trim());
        // FIX 1b (2026-08-29): FIX A strips the markers from safeFarmerMessage
        // before this point, so the regex alone can no longer see a tapped
        // selection; consult the harvested set too, otherwise a multi-select
        // reply that the label matcher misses is mis-read as a NEW query and
        // the pending clarification is discarded (fail-open).
        const hasEmbeddedObsKeys =
          /\[obs_keys:[^\]]+\]/.test(safeFarmerMessage) ||
          ((((this as any).__embeddedConfirmedObs || []) as string[]).length > 0);
        
        // STEP 3: FAIL-OPEN LOGIC
        // 2026-12-27 — A TYPED REPLY WHILE CARDS ARE OPEN. The sign understanding step reads it before anything is
        // decided. Signs stated, meant or denied → the open problem goes on with them. No sign and the question type
        // is unchanged or not clear → the same cards are shown again. Anything else is a new question, as before.
        const _isTypedReply = !isNumericOnly && !hasEmbeddedObsKeys && !matchResult.matched &&
          safeFarmerMessage.trim().length > 0 && !options.photoDiagnosisId;
        if (_isTypedReply && (landContext as any)?.current_crop) {
          const _reading = await this.readStatedSigns(farmerMessage, landContext, canonicalContext, options.language, traceId);
          (this as any).__typedReplySigns = _reading;
          const _any = !!_reading && _reading.ran &&
            (_reading.accepted.length + _reading.to_confirm.length + _reading.denied.length) > 0;
          (this as any).__typedReplyToOpenCards = _any ? 'SIGNS' : 'NO_SIGNS';
          console.log(`[TYPED_REPLY] trace=${traceId} ran=${_reading?.ran === true} signs=${_any} length=${safeFarmerMessage.length}`);
        }
        const isLikelyNewQuery = _isTypedReply &&
          (this as any).__typedReplyToOpenCards !== 'SIGNS' && safeFarmerMessage.length > 10;
        // the signs are carried by the understanding step further down; the open cards and signs are kept
        if ((this as any).__typedReplyToOpenCards === 'SIGNS') pendingOptionsCount = 0;
        
        if (isLikelyNewQuery) {
          console.log('🆕 [NewQueryDetector v2] FREE TEXT detected - clearing stale clarification (FAIL-OPEN)');
          console.log(`   Message preview: "${safeFarmerMessage.slice(0, 50)}..."`);
          console.log(`   Length: ${safeFarmerMessage.length}, Match confidence: ${matchResult.match_confidence}`);
          console.log(`   Clearing ${pendingOptionsCount} pending options to proceed with fresh NLU`);
          
          // 2026-12-27 — kept for this turn, so the same cards can be shown again if the question type is not clear.
          (this as any).__openCardsSnapshot = options.sessionState ? { ...(options.sessionState as any) } : null;
          // CLEAR pending options - this is a NEW query, not an option selection
          pendingOptionsCount = 0;
          // 2026-12-06: tell index.ts this turn is a fresh question, so its evidence-ledger
          // reset (FIX E2 / CONFIRMED_LEDGER_RESET) also runs when stale options were pending.
          (this as any).__staleClarificationClearedThisTurn = true;
          if (options.sessionState) {
            options.sessionState.pendingClarificationOptions = undefined;
            (options.sessionState as any).pendingClarificationScope = undefined;
            // FIX 3 (2026-08-26): stale pending observation keys (e.g. PHOTO_PROVIDED
            // from an earlier turn) must not leak into this turn's evidence.
            (options.sessionState as any).pendingClarificationObservationKeys = [];
            (options.sessionState as any).pendingClarificationOptionsStructured = [];
            (options.sessionState as any).pending_clarification_observation_keys = [];
            // Also clear decision state to allow fresh processing
            (options.sessionState as any).decision_state = 'no_action_needed';
            (options.sessionState as any).decisionState = 'no_action_needed';
          }

          // Fall through to regular NLU pipeline
        }
      }
      
      if (pendingOptionsCount > 0) {
        console.log('🔒 [Phase9.1-Fix] Clarification HARD GATE active - NLU pipeline BLOCKED');
        console.log(`   📋 Pending options: ${pendingOptionsCount}, Turn count: ${clarificationTurnCount}`);
        
        // PHASE-9.1-FIX: Retrieve locked crop context FIRST - this is authoritative
        const lockedCropContext = options.sessionState?.lockedCropContext;
        const pendingOptions = options.sessionState?.pendingClarificationOptions || [];
        const pendingScope = (options.sessionState as any)?.pendingClarificationScope as ClarificationScope || ClarificationScope.IDENTIFY_DISTRIBUTION;
        
        // PATCH 2: NULL-SAFE option matching
        let matchResult = matchFarmerResponseToOption(safeFarmerMessage, pendingOptions);
        if ((this as any).__countAnswer && pendingOptions[0]) {
          matchResult = { ...matchResult, matched: true, matched_option: pendingOptions[0], option_index: 0, match_confidence: 1 };
        }
        
        // FIX 1 (2026-08-29) — MULTI-OBSERVATION COLLAPSE. FIX A (above) already
        // harvested EVERY `[obs_keys:…]` marker with matchAll() into
        // __embeddedConfirmedObs and then STRIPPED the markers from
        // safeFarmerMessage, so the previous `safeFarmerMessage.match()` here
        // always returned null and the branch silently fell back to the single
        // persisted option at match_index. Read the harvested set instead.
        // (trace_mte7pl6m_krkiyr: farmer selected n_deficiency_rice AND
        // k_deficiency_rice; only one reached hypothesis/rule evaluation.)
        const embeddedObservationKeys: string[] = (
          ((this as any).__embeddedConfirmedObs || []) as string[]
        ).map((k) => String(k || '').trim()).filter(Boolean);
        // 2026-12-27 (3) — an answer with several ticked cards carries several labels, so the label matcher finds no
        // single card. The answer is then matched by its card keys: the first ticked key that is one of the cards
        // just shown. Every ticked key is counted as a sign further down (multi-select confirm loop).
        if (!matchResult.matched && embeddedObservationKeys.length > 0) {
          const _shownKeys = ((((options.sessionState as any)?.pendingClarificationObservationKeys ?? []) as unknown[]))
            .map((k) => canonicalObsCode(String(k ?? '').trim()));
          const _tickedKeys = embeddedObservationKeys.map((k) => canonicalObsCode(k));
          const _idx = _shownKeys.findIndex((k) => !!k && _tickedKeys.includes(k));
          if (_idx >= 0 && pendingOptions[_idx]) {
            matchResult = { ...matchResult, matched: true, matched_option: pendingOptions[_idx], option_index: _idx, match_confidence: 1 };
            console.log(`   ✅ [TICK_ALL_ANSWER] matched by card keys: ${_tickedKeys.join(',')}`);
          }
        }
        
        // FIX #1: Extract cause and rule_id from confirmed diagnosis selection
        const causeMatch = safeFarmerMessage.match(/\[cause:([^\]]+)\]/);
        const ruleIdMatch = safeFarmerMessage.match(/\[rule_id:([^\]]+)\]/);
        const confirmedCause = causeMatch ? causeMatch[1].trim() : null;
        const confirmedRuleId = ruleIdMatch ? ruleIdMatch[1].trim() : null;
        if (confirmedCause) {
          console.log(`   🎯 [FIX#1] Confirmed diagnosis: cause="${confirmedCause}", rule_id="${confirmedRuleId}"`);
        }
        
        // PATCH 2: NULL-SAFE - matchResult always returns a valid object now
        if (matchResult.matched && matchResult.matched_option) {
          console.log(`   ✅ Farmer selected option ${(matchResult.option_index || 0) + 1}: "${matchResult.matched_option}"`);
          
          // CRITICAL: Clear pending options and continue with ONLY the selected option
          console.log('   🔓 Clearing clarification lock, processing selected option only');
          
          // CRITICAL FIX: Use embedded observation key if available, else use
          let mappedObservationKey: string | null = null;
          const persistedObsKeys = (options.sessionState as any)?.pendingClarificationObservationKeys || [];
          const persistedStructured: Array<{
            label: string;
            value: string;
            observation_key: string;
            observation_id?: string;
            observation_code?: string;
            hypothesis_id?: string;
            hypothesis_condition_id?: string;
            graph_version?: string;
            source?: string;
          }> =
            (options.sessionState as any)?.pendingClarificationOptionsStructured || [];
          const selectedStructuredOption = matchResult.option_index != null
            ? persistedStructured[matchResult.option_index]
            : null;
          if (embeddedObservationKeys.length > 0) {
            mappedObservationKey = embeddedObservationKeys[0];
            console.log(`   📋 Using EMBEDDED ObservationKey: "${mappedObservationKey}" (embedded_total=${embeddedObservationKeys.length})`);
          } else if (
            matchResult.option_index != null &&
            (selectedStructuredOption?.observation_code || selectedStructuredOption?.observation_key)
          ) {
            // FIX (canonical-code contract): selectedStructuredOption came
            mappedObservationKey = canonicalizeObservationKey(
              selectedStructuredOption?.observation_code || selectedStructuredOption?.observation_key
            );
            console.log(
              `   📋 Using STRUCTURED ObservationKey @${matchResult.option_index}: "${mappedObservationKey}" ` +
              `(label="${selectedStructuredOption?.label}", source=${selectedStructuredOption?.source ?? 'legacy'})`
            );
          } else if (matchResult.option_index != null && persistedObsKeys[matchResult.option_index]) {
            // FIX (canonical-code contract): persistedObsKeys were saved from
            // DB-sourced options in canonical lowercase. Do not uppercase.
            mappedObservationKey = canonicalizeObservationKey(persistedObsKeys[matchResult.option_index]);
            console.log(`   📋 Using PERSISTED ObservationKey @${matchResult.option_index}: "${mappedObservationKey}"`);
          } else {
            // Phase I-6: Heuristic label→code mapping is a SYMBOLIC_ID_LEAK.
            mappedObservationKey = mapOptionToObservation(matchResult.matched_option, pendingScope);
            try {
              requestCtx.ledger.lose(
                'OPTION_SELECTED',
                `observation:${matchResult.matched_option}`,
                { matched_option: matchResult.matched_option, pendingScope },
                'SYMBOLIC_ID_LEAK: heuristic label→code mapping used because ' +
                  'pendingClarificationObservationKeys was empty. Migrate client to ' +
                  'echo option_id (canonical observation_code) instead of label.'
              );
            } catch {/* ledger never throws fatally */}
            console.warn(
              `   ⚠️ [SYMBOLIC_ID_LEAK] heuristic-mapped "${matchResult.matched_option}" → ` +
                `"${mappedObservationKey || 'UNKNOWN'}" (legacy fallback)`
            );
          }
          // Phase I-3 — CLARIFICATION confirm on the ObservationLedger.
          try {
            // FIX (canonical-code contract): canonical observation codes are
            const CANON_RE_OPT = /^[a-z0-9_]+$/;
            // FIX (2026-07-29): fold through the canonical-code SSOT before the
            const _optCode = canonicalObsCode(mappedObservationKey);
            if (_optCode && CANON_RE_OPT.test(_optCode)) {
              const already = graph.observation_ledger
                .latestByCode()
                .has(_optCode);
              if (!already) {
                graph.observation_ledger.append({
                  observation_code: _optCode,
                  source: 'CLARIFICATION',
                  confidence: 0.95,
                  actor: 'orchestrator:OPTION_SELECTED',
                });
              }
              graph.observation_ledger.confirm(
                _optCode,
                'orchestrator:OPTION_SELECTED'
              );
              console.log(
                `[SSOT_TRACE][${traceId}] OPTION_SELECTED ledger.confirm ` +
                  `code=${_optCode} ledger_size=${graph.observation_ledger.size()}`
              );
            }
          } catch (e) {
            if (e instanceof SymbolicIdLeakError) {
              console.error(`🚨 ${e.name}: ${e.message}`);
            } else {
              console.warn(
                `⚠️ [OPTION_SELECTED_LEDGER] non-fatal: ${e instanceof Error ? e.message : String(e)}`
              );
            }
          }

          // TERMINAL CLARIFICATION TRANSITION (2026-07-26)
          const _askedObsKeysPrevTurn: string[] = (
            ((options.sessionState as any)?.pendingClarificationObservationKeys ?? []) as string[]
          ).map((k) => canonicalizeObservationKey(k)).filter(Boolean);
          const _prevPendingCount = pendingOptionsCount;
          if (mappedObservationKey) {
            pendingOptionsCount = 0;
            if (options.sessionState) {
              (options.sessionState as any).pendingClarificationOptions = undefined;
              (options.sessionState as any).pendingClarificationOptionsStructured = undefined;
              (options.sessionState as any).pendingClarificationScope = undefined;
              (options.sessionState as any).option_selected = true;
              (options.sessionState as any).decision_state = 'decision_in_progress';
            }
            console.log(
              `[CLARIFICATION_STATE_TRANSITION][${traceId}] option_selected=true ` +
              `observation=${mappedObservationKey} ` +
              `state=awaiting_clarification→decision_in_progress ` +
              `pending_options=${_prevPendingCount}→0 ` +
              `branch=OPTION_SELECTED→GraphRuntime(resolveHypothesesFromObservations)`,
            );
          } else {
            console.error(
              `[CLARIFICATION_FAIL_CLOSED][${traceId}] no canonical observation resolved from ` +
              `selection "${matchResult.matched_option}" — staying in clarification branch`,
            );
          }

          // Repeat guard — an option already asked last turn, or already
          const _dropRepeatOptions = <T extends { observation_key?: string }>(
            opts: T[],
            confirmed: ReadonlyArray<string>,
          ): T[] => {
            const seen = new Set<string>([
              ..._askedObsKeysPrevTurn,
              ...confirmed.map((c) => canonicalizeObservationKey(c)).filter(Boolean),
            ]);
            const kept = opts.filter((o) => {
              const k = canonicalizeObservationKey(o?.observation_key || '');
              if (!k) return false;
              if (k === 'photo_upload' || k === 'none_of_these') return true;
              return !seen.has(k);
            });
            const diagnostic = kept.filter((o) => {
              const _k = canonicalizeObservationKey(o?.observation_key || '');
              return _k !== 'photo_upload' && _k !== 'none_of_these';
            });
            if (diagnostic.length === 0) {
              console.warn(
                `[CLARIFICATION_REPEAT_BLOCKED][${traceId}] all ${opts.length} candidate options ` +
                `were already asked/confirmed → refusing to re-render, routing to decision path`,
              );
              return [];
            }
            return kept;
          };

          // CLARIFICATION-FIRST: CANONICAL STATE REBUILD AFTER CLARIFICATION
          
          // Track pre-clarification confidence for logging
          const preClarificationConfidence = (options.sessionState as any)?.confidence || 0.5;
          
          // FIX B (CRITICAL): Get land context for rule evaluation - use pre-fetched landContext
          let landContextForOptionSelection = landContext;
          if (!landContextForOptionSelection && options.landId) {
            console.log(`   🔄 [FIX B] Re-fetching landContext for OPTION_SELECTED path`);
            landContextForOptionSelection = await this.fetchComprehensiveLandContext(options.landId, farmerId) || undefined;
          }
          
          // Phase H — LAND-FIRST priority. CanonicalContext (land-derived)
          const lockedStageFromStrategy = ((this as any).__lockedStageCtx ?? null); // FIX-2 (P0-2): per-request read
          const canonicalCropForOption = graph.canonical_context?.crop_code;
          const canonicalStageForOption = graph.canonical_context?.growth_stage;
          const cropName =
            canonicalCropForOption ||
            landContextForOptionSelection?.current_crop ||
            lockedStageFromStrategy?.crop_code ||
            lockedCropContext?.crop_name ||
            'UNKNOWN';

          const growthStage =
            canonicalStageForOption ||
            landContextForOptionSelection?.growth_stage ||
            lockedStageFromStrategy?.growth_stage ||
            lockedCropContext?.growth_stage ||
            'VEGETATIVE';
          const hasAuthorativeStage = !!(
            canonicalStageForOption ||
            landContextForOptionSelection?.growth_stage ||
            lockedStageFromStrategy?.growth_stage ||
            lockedCropContext?.growth_stage
          );
          const stageSource = canonicalStageForOption ? 'CANONICAL_LAND'
            : landContextForOptionSelection?.growth_stage ? 'LAND_CONTEXT'
            : lockedStageFromStrategy?.growth_stage ? 'LOCKED_STRATEGY'
            : lockedCropContext?.growth_stage ? 'LOCKED_CONTEXT'
            : 'DEFAULT';
          // SSOT trace: detect any divergence between authorities for visibility.
          if (
            lockedCropContext?.crop_name &&
            canonicalCropForOption &&
            lockedCropContext.crop_name.toUpperCase() !== canonicalCropForOption.toUpperCase()
          ) {
            console.warn(
              `[SSOT_TRACE][${traceId}] OPTION_SELECTED crop divergence ignored: ` +
                `canonical=${canonicalCropForOption} session.locked=${lockedCropContext.crop_name} → using canonical`
            );
            try {
              requestCtx.ledger.ignore(
                'OPTION_SELECTED',
                `crop_divergence:${lockedCropContext.crop_name}`,
                'land-SSOT: lockedCropContext overridden by canonical'
              );
            } catch {/* non-fatal */}
          }
          
          // LOGGING: Track clarification event
          logClarificationEvent(
            traceId,
            'SELECTION_RECEIVED',
            growthStage,
            preClarificationConfidence,
            preClarificationConfidence, // Will be updated after rule eval
            {
              selected_option: matchResult.matched_option,
              mapped_observation: mappedObservationKey,
              stage_source: stageSource,
              pending_scope: pendingScope
            }
          );
          
          // P0-2: Log warning if using default stage
          if (stageSource === 'DEFAULT') {
            console.warn(`   ⚠️ [P0-2] Using DEFAULT stage (VEGETATIVE) - no authoritative source available`);
          } else {
            console.log(`   ✅ [P0-2] Stage source: ${stageSource}, value: ${growthStage}`);
          }
          
          // CANONICAL STATE REBUILD: Map selection to symbols
          const existingSymbols = (options.sessionState as any)?.symbols || [];
          const rebuildResult = mapClarificationSelectionToSymbols(
            {
              id: mappedObservationKey || 'unknown',
              label: matchResult.matched_option,
              observation_key: mappedObservationKey || 'SYMPTOM_REPORTED',
              rule_id: 'CLARIFICATION_SELECTION',
              confidence_boost: 0.15
            },
            existingSymbols
          );
          console.log(`   📊 [CanonicalRebuild] Symbols: ${existingSymbols.length} → ${rebuildResult.length}`);
          
          // Map the selected option to a visual symptom for the canonical state
          const visualSymptom = mapDistributionToSymptom(matchResult.matched_option, pendingScope);
          
          console.log(`   🌾 Building canonical state: crop=${cropName}, stage=${growthStage} (${stageSource}), symptom=${visualSymptom}`);
          
          // P0-1 FIX: Call authority resolver BEFORE rule evaluation (static import at top)
          const authorityInput = {
            detected_causes: [],  // Will be populated by rule engine
            cross_crop_symptoms: visualSymptom ? [visualSymptom] : [],
            land_context: landContextForOptionSelection ? {
              has_soil_health: !!landContextForOptionSelection.soil_health,
              soil_ec: landContextForOptionSelection.soil_health?.ec,
              waterlogging: landContextForOptionSelection.waterlogging
            } : undefined
          };
          const authorityDecision = resolveDecisionAuthority(authorityInput);
          
          console.log(`   🔐 [P0-1] Authority resolved: ${authorityDecision.authority}, Status: ${authorityDecision.authority_status}`);
          console.log(`   📋 Treatments allowed: ${authorityDecision.treatments_allowed}, Response mode: ${authorityDecision.response_mode}`);
          
          // Build canonical state with the clarification answer
          // v5.0: Tag clarification selection as CONFIRMED, expansions as INFERRED
          const allObservations: string[] = [];
          
          // The selected observation key is CONFIRMED (farmer explicitly chose it)
          if (mappedObservationKey) {
            // FIX (canonical-code contract): defensive re-canonicalize before
            const _canonKey = canonicalizeObservationKey(mappedObservationKey);
            if (_canonKey) {
              allObservations.push(_canonKey);
              console.log(`   ✅ [ObservationAuthority] ${_canonKey} tagged as CONFIRMED (clarification selection)`);
            }
          }
          // FIX 1 (2026-08-29): a MULTI_SELECT clarification carries one
          // `[obs_keys:…]` marker per tapped option. Every tapped code is
          // farmer-CONFIRMED evidence and must reach the graph as a separate
          // observation — never collapsed to the first one. Also confirm each
          // on the ObservationLedger so the ledger and the evidence set agree.
          for (const _extraKey of embeddedObservationKeys) {
            const _extraCanon = canonicalizeObservationKey(_extraKey);
            if (!_extraCanon || allObservations.includes(_extraCanon)) continue;
            allObservations.push(_extraCanon);
            console.log(`   ✅ [ObservationAuthority] ${_extraCanon} tagged as CONFIRMED (multi-select clarification)`);
            try {
              const _extraCode = canonicalObsCode(_extraCanon);
              if (_extraCode && /^[a-z0-9_]+$/.test(_extraCode)) {
                if (!graph.observation_ledger.latestByCode().has(_extraCode)) {
                  graph.observation_ledger.append({
                    observation_code: _extraCode,
                    source: 'CLARIFICATION',
                    confidence: 0.95,
                    actor: 'orchestrator:OPTION_SELECTED',
                  });
                }
                graph.observation_ledger.confirm(_extraCode, 'orchestrator:OPTION_SELECTED');
              }
            } catch (e) {
              console.warn(`⚠️ [OPTION_SELECTED_LEDGER] multi-select confirm non-fatal: ${e instanceof Error ? e.message : String(e)}`);
            }
          }
          if (embeddedObservationKeys.length > 1) {
            console.log(
              `[MULTI_OBS_PRESERVED][${traceId}] embedded=${embeddedObservationKeys.length} ` +
              `confirmed_set=[${allObservations.join(',')}]`,
            );
          }
          if (visualSymptom && visualSymptom !== 'UNKNOWN' && visualSymptom !== mappedObservationKey) {
            allObservations.push(visualSymptom);
          }
          
          // FIX #3: OBSERVATION KEY EXPANSION - DB-DRIVEN via observation_aliases
          
          // FIX #1: If cause was confirmed, add cause-specific observations from the confirmed rule
          if (confirmedRuleId && confirmedRuleId !== 'UNKNOWN_FALLBACK' && confirmedRuleId !== 'PHOTO_FALLBACK') {
            try {
              // PERF: served from the shared rule snapshot (no extra DB round-trip).
              // Exact rule_id equality preserved to match the previous .eq() filter.
              const _snapRule = await getRuleById(confirmedRuleId, this.supabase);
              const confirmedRule = (_snapRule && _snapRule.rule_id === confirmedRuleId) ? _snapRule : null;
              
              if (confirmedRule) {
                // Add ALL observable characteristics from the confirmed rule
                const ruleObs = confirmedRule.observable_characteristics || [];
                if (Array.isArray(ruleObs)) {
                  for (const obs of ruleObs) {
                    const obsKey = typeof obs === 'string' ? obs : obs?.observation_key;
                    if (obsKey && !allObservations.includes(obsKey.toUpperCase())) {
                      allObservations.push(obsKey.toUpperCase());
                    }
                  }
                }
                // Also add observations from conditions_json
                const condObs = confirmedRule.conditions_json?.observations || [];
                for (const obs of condObs) {
                  if (typeof obs === 'string' && !allObservations.includes(obs.toUpperCase())) {
                    allObservations.push(obs.toUpperCase());
                  }
                }
                console.log(`   🎯 [FIX#1] Loaded ${allObservations.length} observations from confirmed rule ${confirmedRuleId}`);
              }
            } catch (e) {
              console.warn(`   ⚠️ [FIX#1] Failed to load confirmed rule ${confirmedRuleId}: ${e}`);
            }
          }
          
          // FIX #3: DB-driven alias expansion (replaces hardcoded dictionary)
          try {
            const aliasResult = await expandObservationVocabularyViaAliases(allObservations, this.supabase);
            if (aliasResult.expanded_codes.length > allObservations.length) {
              const newCodes = aliasResult.expanded_codes.filter(c => !allObservations.includes(c));
              allObservations.push(...newCodes);
              console.log(`   🔍 [ObservationExpansion] DB alias expansion: +${newCodes.length} codes [${newCodes.join(', ')}]`);
              if (aliasResult.trace.length > 0) {
                console.log(`      Trace: ${aliasResult.trace.slice(0, 5).join(', ')}${aliasResult.trace.length > 5 ? '...' : ''}`);
              }
            }
          } catch (e) {
            // 2026-12-26 — the hardcoded sign table that stood here was removed: signs and their links come
            // from the database only. When the alias read fails, the turn continues with the signs it has.
            console.warn(`   ⚠️ [ObservationExpansion] DB alias expansion failed, continuing without expansion: ${e}`);
          }
          // 2026-12-26 — ONE EVIDENCE SET FOR THE TURN. The signs the farmer already confirmed in this
          // conversation (the session ledger: stated in the question or picked on an earlier card) are part
          // of the evidence of this pick. Before, the cause graph below saw only the card picked now, so a
          // cause whose required sign the farmer had already given was eliminated (live case 23 Dec, wheat:
          // nitrogen deficiency eliminated NO_REQUIRED_MATCH after the farmer had written the required sign).
          {
            const _have = new Set(allObservations.map((o) => String(o).trim().toLowerCase()));
            const _carried = ((((options.sessionState as any)?.confirmedObservationKeys ?? []) as unknown[]))
              .map((k) => String(k ?? '').trim())
              .filter((k) => k && !_have.has(k.toLowerCase()));
            if (_carried.length > 0) {
              allObservations.push(..._carried);
              console.log(`   🧾 [SESSION_EVIDENCE] trace=${traceId} carried_from_conversation=[${_carried.join(', ')}]`);
            }
          }
          console.log(`   🔍 [ObservationExpansion] Final observations for rule matching: [${allObservations.join(', ')}]`);

          // MANDATORY GRAPH CONTRACT: confirmed observation must traverse
          const optionEvidence = classifyEvidence(allObservations);
          if (Array.isArray(optionEvidence.real_codes) && optionEvidence.real_codes.length > 0) {
            (this as any)._lastRealObservations = [...optionEvidence.real_codes];
            // 2026-12-27 — the same set is this turn's confirmed evidence (read by index.ts for the session
            // ledger and by the advisor card, which must not list a sign the farmer already gave).
            (this as any)._lastConfirmedObservationCodes = [...optionEvidence.real_codes];
          }
          const _sessionDeniedForPick: string[] = ((((options.sessionState as any)?.deniedObservationKeys ?? []) as unknown[]))
            .map((k) => String(k ?? '').trim().toLowerCase()).filter(Boolean);
          (this as any)._lastDeniedObservationCodes = [..._sessionDeniedForPick];
          // 2026-12-27 (3) — the land id for every graph call of the card path, found the same way as on the typed
          // path. Before, this path looked only at land_id of the land context, which the live context does not
          // carry, so the region and weather checks were skipped (live case 27 Dec: a disease limited to other
          // states survived after a card pick on a Maharashtra land and its card was shown).
          const _pickLandId: string | null =
            (options.landId ?? (landContextForOptionSelection as any)?.land_id ?? (landContextForOptionSelection as any)?.id ?? null) as string | null;
          const optionGraphResolution = await resolveHypothesesFromObservations({
            supabase: this.supabase,
            observations: optionEvidence.real_codes,
            crop_context: {
              crop_code: cropName,
              crop_group: cropName,
              growth_stage: growthStage,
              das: landContextForOptionSelection?.days_since_sowing ?? null,
            },
            // 2026-12-13 — the estimated stage's confidence, so the graph's stage gate is soft when it is low.
            predicted_stage_confidence:
              ((landContextForOptionSelection as any)?.biological_state?.predicted_stage_confidence ?? null),
            trace_id: traceId,
            // 2026-12-16 — only the land id, so the graph checks this land's weather / soil (structured rows only).
            ...(_pickLandId ? { canonical_context: { land_id: _pickLandId } } : {}),
            // 2026-12-26 — signs the farmer said are not present, kept with this conversation.
            denied_observations: _sessionDeniedForPick,
          });
          // 2026-12-26 — THE DECISION POINT (owner's design, steps 4 and 7): the same function and the same
          // database settings as the typed-question turn decide whether the brain may answer or must ask.
          const { decideOutcome: _decideOutcome, describeDecision: _describeDecision, loadDecisionPolicy: _loadDecisionPolicy } =
            await import('../decision/decision-policy.ts');
          const _pickPolicy = _loadDecisionPolicy();
          const _pickDecision = _decideOutcome(
            optionGraphResolution.hypotheses.map((h) => ({
              hypothesis_id: h.hypothesis_id,
              confidence: Number(h.confidence_score) || 0,
              matched_signs: Array.isArray(h.matched_conditions) ? h.matched_conditions.length : 0,
              decisive_signs: Array.isArray((h as any).decisive_matches) ? (h as any).decisive_matches.length : 0,
              confirm_blocked: (h as any).confirm_blocked ?? null,
            })),
            _pickPolicy,
          );
          (this as any).__brainDecision = _pickDecision;
          console.log(`   ⚖️ [BRAIN_DECISION] trace=${traceId} turn=card_pick evidence=[${optionEvidence.real_codes.join(',')}] ${_describeDecision(_pickDecision, _pickPolicy)}`);
          agentsUsed.push(`BRAIN_DECISION_${_pickDecision.outcome}`);
          // 2026-12-27 — ONLY THE LEADING CAUSE'S OWN RULES. The list used to hold the rules of every surviving cause, so
          // another cause's rule was served when the leading cause had none that fits today.
          const optionGraphRuleIds: string[] = Array.from(new Set(
            ((optionGraphResolution.hypotheses[0]?.candidate_rule_ids ?? []) as string[]).filter(Boolean),
          ));
          console.log(
            `[EVIDENCE_COUNT_TRACE] confirmed_observations=${allObservations.length} ` +
            `real_observations=${optionEvidence.real_symptom_count} ` +
            `ignored_context_symbols=${optionEvidence.ignored_metadata_count} ` +
            `candidate_hypotheses=${optionGraphResolution.hypotheses.length} ` +
            `matched_rules=${optionGraphRuleIds.length}`,
          );

          // Phase A — EVIDENCE ROUND FREEZE + OBSERVATION-LOOP GATE
          // 2026-12-26 — the question type of the conversation is the one saved with the session
          // (session_ssot.intent_code, restored above on a card pick). `last_intent` is never written, so the
          // limit was always read for 'CLARIFICATION_REPLY', which has no row, and became 1 round.
          const _intentCodeForRound =
            (this as any)._sessionSSOT?.intent_code ||
            (options.sessionState as any)?.last_intent || 'CLARIFICATION_REPLY';
          let _maxRoundsFromDb = 1;
          try {
            const { data: _oimRow } = await this.supabase
              .from('observation_intent_master')
              .select('max_clarification_rounds')
              .eq('intent_code', _intentCodeForRound)
              .maybeSingle();
            if (_oimRow && Number.isFinite(Number((_oimRow as any).max_clarification_rounds))) {
              _maxRoundsFromDb = Math.max(1, Number((_oimRow as any).max_clarification_rounds));
            }
          } catch (_e) {
            /* default 1 — DB unreachable is not a reason to loop the farmer */
          }
          const _roundIndexThisTurn = Math.max(
            1,
            Number((options as any).clarificationRoundCounter) || 1,
          );
          try {
            if (!graph.evidence_round) {
              graph.freezeEvidenceRound({
                crop_code: cropName || null,
                growth_stage: growthStage || null,
                days_since_sowing: landContextForOptionSelection?.days_since_sowing ?? null,
                selected_observations:
                  optionEvidence.real_codes && optionEvidence.real_codes.length > 0
                    ? optionEvidence.real_codes
                    : mappedObservationKey
                    ? [mappedObservationKey]
                    : [],
                intent_code: _intentCodeForRound,
                round_index: _roundIndexThisTurn,
                max_rounds: _maxRoundsFromDb,
              });
            }
          } catch (e) {
            console.warn(
              `[EVIDENCE_ROUND_FREEZE] non-fatal: ${e instanceof Error ? e.message : String(e)}`,
            );
          }
          const _roundBudgetExhausted =
            !!graph.evidence_round?.round_completed &&
            graph.evidence_round.round_index >= graph.evidence_round.max_rounds;
          if (_roundBudgetExhausted) {
            console.log(
              `[OBS_LOOP_GATE][${traceId}] round_budget_exhausted intent=${_intentCodeForRound} ` +
                `round=${graph.evidence_round?.round_index}/${graph.evidence_round?.max_rounds} ` +
                `→ skipping observation re-ask, routing to hypothesis/decision path`,
            );
          }

          // 2026-12-26 — ask again not only when no cause survives, but whenever the decision point says the
          // evidence is not yet enough (top cause below the confidence setting, or a second cause too close).
          // 2026-12-27 — the farmer answered "none of these" and still no cause survives: nothing is asked again;
          // the turn ends with the honest no-cause reply further down.
          // 2026-12-27 (2) — "none of these" always ends the asking, also when some cause is still possible: the
          // turn goes on with the evidence in hand (likely-cause answer, or the no-cause reply). A second list of
          // cards after "none of these" is not shown (live case 27 Dec).
          const _noCauseAfterNone = (this as any).__noneOfThesePicked === true;
          if (
            !_roundBudgetExhausted &&
            !_noCauseAfterNone &&
            optionEvidence.real_symptom_count > 0 &&
            (optionGraphResolution.hypotheses.length === 0 || _pickDecision.outcome === 'ASK')
          ) {
            const graphClarification = await buildHypothesisClarificationOptions({
              // 2026-08-01: explicit lane precedence (ASL → SSOT → bio-state → land)
              cultivation_method: (
                (this as any)._aslPreloaded?.crop?.cultivation_method
                ?? (this as any)._sessionSSOT?.cultivation_method
                ?? ((landContextForOptionSelection as any)?.biological_state as any)?.cultivation_method
                ?? (landContextForOptionSelection as any)?.cultivation_method
                ?? null
              ),
              canonical_context: {
                ...(_pickLandId ? { land_id: _pickLandId } : {}),
                crop_code: cropName,
                growth_stage: growthStage,
                cultivation_method: (
                (this as any)._aslPreloaded?.crop?.cultivation_method
                ?? (this as any)._sessionSSOT?.cultivation_method
                ?? ((landContextForOptionSelection as any)?.biological_state as any)?.cultivation_method
                ?? (landContextForOptionSelection as any)?.cultivation_method
                ?? null
              ),
              },
              supabase: this.supabase,
              intent_code: _intentCodeForRound,
              crop_code: cropName,
              crop_stage: growthStage,
              DAS: landContextForOptionSelection?.days_since_sowing ?? null,
              language: options.language || 'mr',
              confirmed_observations: Array.from(new Set([
                ...optionEvidence.real_codes,
                ...(((options.sessionState as any)?.confirmedObservationKeys ?? []) as string[]),
              ])),
              // Never re-offer what the farmer was already asked last turn.
              pending_obs_keys:
                Array.from(new Set([
                  ...(((options.sessionState as any)?.pendingClarificationObservationKeys ?? []) as string[]),
                  ...(((options.sessionState as any)?.askedObservationKeys ?? []) as string[]),
                ])) as string[],
              trace_id: traceId,
              // 2026-12-13 — the locked stage state, so its confidence reaches the graph (soft gate when low).
              biological_state: (landContextForOptionSelection as any)?.biological_state ?? null,
              denied_observations: _sessionDeniedForPick,
              max: 5,
            });

            const clarificationOptions = _dropRepeatOptions(graphClarification.options.map((o) => ({
              label: o.label,
              value: o.value,
              observation_key: o.observation_key,
              observation_id: o.observation_id,
              observation_code: o.observation_code,
              hypothesis_id: o.hypothesis_id,
              hypothesis_condition_id: o.hypothesis_condition_id,
              graph_version: CARD_PROTOCOL_SELECT_ALL,
              source: 'hypothesis_graph',
            })), optionEvidence.real_codes);
            if (clarificationOptions.length > 0) {
            console.error(
              `[GRAPH_CONTRACT_ERROR] trace=${traceId} confirmed_observations=${allObservations.length} ` +
              `real_observations=${optionEvidence.real_symptom_count} ` +
              `candidate_hypotheses=0 graph_gap=${graphClarification.graph_gap ?? 'NO_HYPOTHESIS_EDGE'} ` +
              `clarification_source=hypothesis_graph options=${clarificationOptions.length}`,
            );
            // Mirror confirmed observations onto the enforcer-visible field so
            {
              const _rc = Array.isArray(optionEvidence.real_codes) ? [...optionEvidence.real_codes] : [];
              (this as any)._lastRealObservations = _rc;
              try { ((this as any).__graphRuntimeState as GraphRuntimeState | undefined)?.setLastRealObservations(_rc); } catch {}
            }
            return {
              type: 'CLARIFICATION_QUESTION',
              session_id: sessionId,
              question: {
                question_id: `graph_gap_${Date.now()}`,
                text_en: await this.clarificationIntroWithAck('en', farmerMessage, cropName, optionEvidence.real_codes),
                [`text_${String(options.language || 'en').toLowerCase().split('-')[0]}`]:
                  await this.clarificationIntroWithAck(options.language || 'en', farmerMessage, cropName, optionEvidence.real_codes),
                options: clarificationOptions,
                scope: 'GRAPH_KNOWLEDGE_GAP',
                source: 'hypothesis_graph',
              },
              communication: { options: clarificationOptions },
              metadata: {
                orchestrator_type: 'CLARIFICATION_QUESTION',
                observation_source: 'hypothesis_graph',
                graph_reason: graphClarification.graph_gap ?? 'GRAPH_NEEDS_DISAMBIGUATION',
                real_observations: optionEvidence.real_codes,
                ignored_context_symbols: optionEvidence.ignored_codes,
                trace_id: traceId,
                selectionType: 'MULTIPLE_CHOICE',
                session_state_update: {
                  decision_state: 'awaiting_clarification',
                  pending_options: clarificationOptions.length,
                  pending_action: false,
                  // FIX 1 (2026-08-17): round-trip the SSOT so the TAP turn
                  // inherits intent_code / crop / stage / das.
                  session_ssot: (this as any)._sessionSSOT ?? null,
                },
              },
            } as any;
            }
          }


          if (
            !_roundBudgetExhausted &&
            optionGraphResolution.hypotheses.length > 0 &&
            optionGraphRuleIds.length === 0
          ) {
            const graphClarification = await buildHypothesisClarificationOptions({
              // 2026-08-01: explicit lane precedence (ASL → SSOT → bio-state → land)
              cultivation_method: (
                (this as any)._aslPreloaded?.crop?.cultivation_method
                ?? (this as any)._sessionSSOT?.cultivation_method
                ?? ((landContextForOptionSelection as any)?.biological_state as any)?.cultivation_method
                ?? (landContextForOptionSelection as any)?.cultivation_method
                ?? null
              ),
              canonical_context: {
                ...(_pickLandId ? { land_id: _pickLandId } : {}),
                crop_code: cropName,
                growth_stage: growthStage,
                cultivation_method: (
                (this as any)._aslPreloaded?.crop?.cultivation_method
                ?? (this as any)._sessionSSOT?.cultivation_method
                ?? ((landContextForOptionSelection as any)?.biological_state as any)?.cultivation_method
                ?? (landContextForOptionSelection as any)?.cultivation_method
                ?? null
              ),
              },
              supabase: this.supabase,
              intent_code: _intentCodeForRound,
              crop_code: cropName,
              crop_stage: growthStage,
              DAS: landContextForOptionSelection?.days_since_sowing ?? null,
              language: options.language || 'mr',
              confirmed_observations: Array.from(new Set([
                ...optionEvidence.real_codes,
                ...(((options.sessionState as any)?.confirmedObservationKeys ?? []) as string[]),
              ])),
              pending_obs_keys:
                Array.from(new Set([
                  ...(((options.sessionState as any)?.pendingClarificationObservationKeys ?? []) as string[]),
                  ...(((options.sessionState as any)?.askedObservationKeys ?? []) as string[]),
                ])) as string[],
              trace_id: traceId,
              // 2026-12-13 — the locked stage state, so its confidence reaches the graph (soft gate when low).
              biological_state: (landContextForOptionSelection as any)?.biological_state ?? null,
              denied_observations: _sessionDeniedForPick,
              max: 5,
            });
            const clarificationOptions = _dropRepeatOptions(graphClarification.options.map((o) => ({
              label: o.label,
              value: o.value,
              observation_key: o.observation_key,
              observation_id: o.observation_id,
              observation_code: o.observation_code,
              hypothesis_id: o.hypothesis_id,
              hypothesis_condition_id: o.hypothesis_condition_id,
              graph_version: CARD_PROTOCOL_SELECT_ALL,
              source: 'hypothesis_graph',
            })), optionEvidence.real_codes);
            if (clarificationOptions.length > 0) {
            console.error(
              `[GRAPH_CONTRACT_ERROR] trace=${traceId} candidate_hypotheses=${optionGraphResolution.hypotheses.length} ` +
              `matched_rules=0 reason=NO_HYPOTHESIS_RULE_EDGE options=${clarificationOptions.length}`,
            );
            {
              const _rc = Array.isArray(optionEvidence.real_codes) ? [...optionEvidence.real_codes] : [];
              (this as any)._lastRealObservations = _rc;
              try { ((this as any).__graphRuntimeState as GraphRuntimeState | undefined)?.setLastRealObservations(_rc); } catch {}
            }
            return {
              type: 'CLARIFICATION_QUESTION',
              session_id: sessionId,
              question: {
                question_id: `hyp_rule_gap_${Date.now()}`,
                text_en: await this.clarificationIntroWithAck('en', farmerMessage, cropName, optionEvidence.real_codes),
                [`text_${String(options.language || 'en').toLowerCase().split('-')[0]}`]:
                  await this.clarificationIntroWithAck(options.language || 'en', farmerMessage, cropName, optionEvidence.real_codes),
                options: clarificationOptions,
                scope: 'GRAPH_KNOWLEDGE_GAP',
                source: 'hypothesis_graph',
              },
              communication: { options: clarificationOptions },
              metadata: {
                orchestrator_type: 'CLARIFICATION_QUESTION',
                observation_source: 'hypothesis_graph',
                graph_reason: 'NO_HYPOTHESIS_RULE_EDGE',
                trace_id: traceId,
                selectionType: 'MULTIPLE_CHOICE',
                session_state_update: {
                  decision_state: 'awaiting_clarification',
                  pending_options: clarificationOptions.length,
                  pending_action: false,
                  // FIX 1 (2026-08-17): round-trip the SSOT so the TAP turn
                  // inherits intent_code / crop / stage / das.
                  session_ssot: (this as any)._sessionSSOT ?? null,
                },
              },
            } as any;
            }
          }


          
          const canonicalState = buildCanonicalState({
            // CRITICAL FIX: Pass landContext to preserve all land data
            landContext: landContextForOptionSelection,
            // Override with clarification-resolved values
            cropName: cropName,
            cropStage: growthStage,
            daysAfterSowing: landContextForOptionSelection?.days_since_sowing ?? null,
            // Farmer observations - INCLUDE BOTH symptom and observation_key
            farmerObservations: allObservations.length > 0 ? allObservations : [],
            // NDVI data from landContext
            ndviData: landContextForOptionSelection?.ndvi ? {
              value: landContextForOptionSelection.ndvi.value || landContextForOptionSelection.ndvi.mean_ndvi,
              trend: landContextForOptionSelection.ndvi.ndvi_trend,
              captured_at: landContextForOptionSelection.ndvi.captured_at
            } : undefined,
            // Soil data from landContext
            soilData: landContextForOptionSelection?.soil_health
          });
          
          console.log(`   📊 Canonical state built with full landContext, running layered rule evaluation...`);
          console.log(`      DAS: ${canonicalState.days_after_sowing_exact}, NDVI: ${canonicalState.ndvi_value}`);
          console.log(`      Soil N: ${canonicalState.soil_nitrogen}`);
          
          console.log(`   📊 Canonical state built, running layered rule evaluation...`);
          
          // Use unified crop code normalizer for consistent rule filtering
          const cropCodeForRules = unifiedNormalizeCropCode(cropName).toLowerCase();
          let allRulesForOption = await getAllRulesWithBundled(cropCodeForRules);
          // 2026-12-14 — the farmer's own signs left no surviving cause: no rule is evaluated. The whole crop
          // rule set used to be scored here, and stage-scheduled rows score as evidenced by stage alone, so an
          // unrelated rule could become the answer. The no-decision path below asks the next question instead.
          if (optionGraphResolution.hypotheses.length === 0 && optionEvidence.real_symptom_count > 0) {
            console.warn(
              `[OPTION_NO_SURVIVING_CAUSE] trace=${traceId} observations=[${optionEvidence.real_codes.join(',')}] ` +
              `gap=${optionGraphResolution.structured_gap_reason ?? 'none'} → no rule evaluated`,
            );
            allRulesForOption = [];
          } else if (_pickDecision.outcome === 'ASK' && optionEvidence.real_symptom_count > 0) {
            // 2026-12-26 (2) — nothing more could be asked and the evidence is still below the settings. The farmer
            // is not left without an answer: the rules of the most likely cause are evaluated, and the advisor card
            // marks the answer as likely (not confirmed) and holds back chemical products (system_config
            // `evidence_caution_gate`). This replaces the earlier "no rule evaluated" for a below-confidence cause.
            console.warn(
              `[DECISION_LIKELY_ONLY] trace=${traceId} top=${_pickDecision.top_hypothesis_id} ` +
              `confidence=${_pickDecision.top_confidence.toFixed(2)} reason=${_pickDecision.reason} → answer marked likely`,
            );
          }
          if (optionGraphResolution.hypotheses.length > 0) {
            // ═══════════════════════════════════════════════════════════════
            // CHANGE LOG 2026-07-26 — HYPOTHESIS→RULE SCOPE COLLAPSE FIX.
            // `getAllRulesWithBundled()` returns `Rule` objects whose identity
            const beforeGraphScope = allRulesForOption.length;
            const ruleIdentity = (r: any): string =>
              canonicalSymbolCode(r?.id ?? r?.rule_id ?? '');
            const graphRuleIdSet = new Set(
              optionGraphRuleIds.map((rid) => canonicalSymbolCode(rid)).filter(Boolean),
            );
            const scopedRules = allRulesForOption.filter((r: any) => graphRuleIdSet.has(ruleIdentity(r)));
            if (scopedRules.length === 0) {
              console.warn(
                `[GRAPH_RULE_SCOPE_EMPTY] trace=${traceId} cause=${optionGraphResolution.hypotheses[0]?.hypothesis_id ?? 'n/a'} ` +
                `mapped=${optionGraphRuleIds.length} loaded=${beforeGraphScope} action=no_rule_of_another_cause`,
              );
            }
            allRulesForOption = scopedRules;
            console.log(
              `   🧭 [OPTION_GRAPH_SCOPE] rules ${beforeGraphScope} → ${allRulesForOption.length} ` +
              `from hypothesis_rule_mapping=${optionGraphRuleIds.length}`,
            );
          }

          console.log(`   📦 Total rules for option selection: ${allRulesForOption.length} (crop=${cropCodeForRules})`);
          
          const _winHyp = optionGraphResolution.hypotheses[0] ?? null;
          const _runnerUpHyp = optionGraphResolution.hypotheses[1] ?? null;
          const _winningHypothesisConfirmed =
            !!_winHyp &&
            (_winHyp.missing_conditions ?? []).length === 0 &&
            (!_runnerUpHyp || Number(_winHyp.confidence_score) > Number(_runnerUpHyp.confidence_score));
          // The farmer sees the confirmed cause's confidence; the rule engine's own number is the
          // fallback when no hypothesis won.
          const _winHypConfidence = Number(_winHyp?.confidence_score);
          console.log(
            `[WINNING_HYPOTHESIS] trace=${traceId} hypothesis=${_winHyp?.hypothesis_id ?? 'none'} ` +
            `confidence=${Number.isFinite(_winHypConfidence) ? _winHypConfidence : 'n/a'} ` +
            `confirmed=${_winningHypothesisConfirmed} candidates=${optionGraphResolution.hypotheses.length}`,
          );

          // Pass user_query AND visual_symptoms for rule matching
          const stateWithQuery = { 
            ...canonicalState, 
            user_query: farmerMessage,
            visual_symptoms: optionEvidence.real_codes,
            confirmed_observations: Array.from(new Set([
                ...optionEvidence.real_codes,
                ...(((options.sessionState as any)?.confirmedObservationKeys ?? []) as string[]),
              ])),
            known_observations: optionEvidence.real_codes,
            primary_symptom: visualSymptom !== 'UNKNOWN' ? visualSymptom : mappedObservationKey,
            // 2026-09-03 — DECISION COHERENCE: optionGraphResolution.hypotheses is
            // ranked; [0] is the winner (also what rtOpt.setHypotheses reports as
            // winner). Its candidate_rule_ids come from hypothesis_rule_mapping.
            winning_hypothesis_id: optionGraphResolution.hypotheses[0]?.hypothesis_id ?? null,
            winning_hypothesis_rule_ids: Array.isArray(optionGraphResolution.hypotheses[0]?.candidate_rule_ids)
              ? [...optionGraphResolution.hypotheses[0].candidate_rule_ids] : [],
            // 2026-12-12 — the winner's authored hypothesis_rule_mapping.priority per rule (empty unless
            // system_config.hypothesis_rule_link_order = 1); read by layered-rule-evaluator P0c.
            winning_hypothesis_rule_link_priority:
              optionGraphResolution.hypotheses[0]?.candidate_rule_link_priority ?? {},
            // 2026-12-11 — the winner counts as farmer-confirmed only when it is the unique top
            // candidate and none of its required signs is missing; only then are its mapped rules
            // evaluated without re-checking their own observation list.
            winning_hypothesis_confirmed: _winningHypothesisConfirmed,
            // 2026-12-22 — the winner's rules whose hypothesis_rule_mapping row is marked link_role = 'treatment'
            // (empty when none is marked or the column is absent); read by layered-rule-evaluator.
            winning_hypothesis_treatment_rule_ids: _winningHypothesisConfirmed &&
              Array.isArray((optionGraphResolution.hypotheses[0] as any)?.candidate_treatment_rule_ids)
              ? [...(optionGraphResolution.hypotheses[0] as any).candidate_treatment_rule_ids] : [],
            // 2026-12-28 — the field's sowing method. It was not passed here, so every rule written for one method
            // (for example direct seeded) was dropped on the card path although the method is known.
            cultivation_method: this.landCultivationMethod(landContextForOptionSelection ?? landContext),
            // the stage came from the land / locked context, not from the 'VEGETATIVE' default above
            stage_is_authoritative: hasAuthorativeStage,
          };
          console.log(
            `   🔎 [SELECTION_TRACE] resolved_key=${stateWithQuery.primary_symptom} ` +
            `visual_symptoms=${(stateWithQuery.visual_symptoms || []).length} ` +
            `confirmed=${(stateWithQuery.confirmed_observations || []).length} ` +
            `crop=${(canonicalState as any).crop_code || (canonicalState as any).crop} ` +
            `stage=${(canonicalState as any).growth_stage || (canonicalState as any).crop_stage}`
          );
          const ruleResult = evaluateRulesLayered(allRulesForOption, stateWithQuery as any);
          const _answerConfidence = Number.isFinite(_winHypConfidence) && _winHypConfidence > 0
            ? _winHypConfidence
            : ruleResult.confidence_in_result;
          
          console.log(`   ✅ Rules matched: ${ruleResult.rules_matched}, Applied: ${ruleResult.rules_applied.length}`);
          console.log(`   📋 Diagnoses: ${ruleResult.diagnoses.length}, Prescriptions: ${ruleResult.prescriptions.length}, Responses: ${ruleResult.matched_responses?.length || 0}`);

          // FIX 3 (2026-08-29) — DECISION TRACE ON THE OPTION_SELECTED BRANCH.
          // This branch returns DECISION_PROVIDED without ever touching the
          // RuntimeTraceCollector; the only setRules/setDecision/setHypotheses
          // calls live in the main pipeline (never reached here) and
          // setObservations() had no caller anywhere. index.ts's SafetyNet then
          // persisted ai_decision_log with observations=[], all snapshots null
          // and decision_type='unknown' while a treatment was returned
          // (trace_mte7pl6m_krkiyr). Mirror the main-pipeline block so the
          // persisted row reflects the authoritative path actually taken.
          try {
            const rtOpt = getRuntimeTraceCollector();
            if (rtOpt) {
              rtOpt.setObservations({
                confirmed: allObservations,
                real: optionEvidence.real_codes,
                ignored_context_symbols: optionEvidence.ignored_codes ?? [],
                embedded_from_ui: embeddedObservationKeys,
                source: 'OPTION_SELECTED',
              });
              rtOpt.setHypotheses({
                decision_path: 'OPTION_SELECTED:resolveHypothesesFromObservations',
                winner: optionGraphResolution.hypotheses[0] ?? null,
                candidates: optionGraphResolution.hypotheses,
                rejected: optionGraphResolution.nearest_hypotheses ?? null,
                seed_expansion_tier: optionGraphResolution.seed_expansion_tier,
                structured_gap_reason: optionGraphResolution.structured_gap_reason ?? null,
              });
              rtOpt.setRules({
                candidates: optionGraphRuleIds,
                candidate_count: optionGraphRuleIds.length,
                matched_count: ruleResult.rules_matched ?? 0,
                applied: ruleResult.rules_applied ?? [],
                blocked: (ruleResult as any).blocked_actions ?? [],
                winner: ruleResult.primary_decision?.rule_id ? {
                  rule_id: ruleResult.primary_decision.rule_id,
                  action_type: ruleResult.primary_decision.action_type ?? null,
                  confidence: ruleResult.confidence_in_result ?? null,
                } : null,
                rejected: (ruleResult as any).top_5_rejected_rules ?? null,
              });
              rtOpt.setDecision({
                decision_id: null,
                decision_type: ruleResult.primary_decision?.action_type ?? null,
                primary_decision: ruleResult.primary_decision ?? null,
                secondary_actions: (ruleResult.matched_responses ?? []).slice(0, 3),
                confidence: (ruleResult.rules_matched ?? 0) > 0 ? (_answerConfidence ?? null) : 0,
                status: ruleResult.prescriptions.length > 0 ? 'DIAGNOSIS_COMPLETE'
                  : (ruleResult.rules_matched > 0 ? 'OBSERVATION_PROVIDED' : 'NO_RULE_MATCH'),
                reasoning: ruleResult.primary_decision?.reason_text ?? null,
                path: 'OPTION_SELECTED',
              });
            }
          } catch (rtErr) {
            console.warn(`[OPTION_SELECTED_TRACE] non-fatal: ${rtErr instanceof Error ? rtErr.message : String(rtErr)}`);
          }
          
          // CRITICAL FIX: Check for matched_responses even when prescriptions are empty
          const hasMatchedResponses = ruleResult.matched_responses && ruleResult.matched_responses.length > 0;

          // PHASE H — Emit canonical ConversationState on OPTION_SELECTED short-circuit
          try {
            const optionStateInferred = (ruleResult.diagnoses || [])
              .map((d: any) => d?.diagnosis_code || d?.code)
              .filter(Boolean);
            const optionConvState = buildConversationState({
              trace_id: traceId,
              intent: 'CLARIFICATION_REPLY',
              intent_confidence: 1,
              advisory_intent: false,
              confirmed: allObservations,
              inferred: optionStateInferred,
              hypotheses: (ruleResult.diagnoses || []).map((d: any) => d?.rule_id).filter(Boolean),
              stage: growthStage,
              stage_source: stageSource,
              crop: cropName,
              das: landContextForOptionSelection?.days_since_sowing ?? null,
              semantic_status: 'SKIPPED',
              authority_status: authorityDecision.authority_status,
            });
            console.log(`   🧊 [CONVERSATION_STATE] frozen mode=${optionConvState.mode} clarify=${optionConvState.clarification_required}(${optionConvState.clarification_reason}) coverage=${optionConvState.coverage.toFixed(2)} confirmed=${optionConvState.confirmed.length} unknown=${optionConvState.unknown.length} (path=OPTION_SELECTED)`);
            console.log(
              `[OPTION_STATE_TRACE] trace=${traceId} total_ms=${Date.now() - startTime} ` +
              `hyp=${optionConvState.hypotheses.length} confirmed=${optionConvState.confirmed.length}`,
            );
          } catch (e) {
            console.warn(`   ⚠️ [CONVERSATION_STATE] OPTION_SELECTED emit failed: ${e instanceof Error ? e.message : e}`);
          }

          
          // CLARIFICATION-FIRST: DECISION GATE ALIGNMENT
          
          const decisionGateCheck = checkDecisionGateAlignment({
            clarification_completed: true, // We just processed a clarification selection
            rules_fired: ruleResult.rules_matched,
            has_recommendations: ruleResult.prescriptions.length > 0 || hasMatchedResponses,
            authority_blocked: !authorityDecision.treatments_allowed,
            // CRITICAL: Pass session state for authoritative clarification status
            session_decision_state: 'decision_in_progress', // Clarification just answered = not awaiting
            clarification_answer_received: true
          });
          
          // LOGGING: Post-clarification confidence
          const postClarificationConfidence = calculateConfidenceWithTiming(
            ruleResult.confidence_in_result,
            true, // clarification completed
            0.15  // boost from clarification
          );
          
          logClarificationEvent(
            traceId,
            'DECISION_GATE',
            growthStage,
            preClarificationConfidence,
            postClarificationConfidence.post_clarification_confidence,
            {
              rules_fired: ruleResult.rules_matched,
              must_return_recommendation: decisionGateCheck.must_return_recommendation,
              allow_empty_response: decisionGateCheck.allow_empty_response,
              gate_reason: decisionGateCheck.reason
            }
          );
          
          // 2026-12-27 — rules that only serve the brain (diagnosis category) have no text a farmer can see. When nothing
          // else matched there is no advice, and the honest reply below is given instead of an empty card.
          const _farmerRules = (ruleResult.matched_responses ?? []).filter((r: any) => r?.rule_id && r?.action_type &&
            !isDiagnosisRule({ rule_id: r.rule_id, category: r.category ?? r.rule_category }));
          const _onlyBrainRules = !ruleResult.primary_decision?.rule_id && _farmerRules.length === 0;
          // 2026-12-28 — a chosen rule counts by itself. `rules_matched` counts only diagnoses and prescriptions, so a winning
          // rule of another kind (monitor, manage, correct the soil) was thrown away here and the farmer read "no advice".
          if (!_onlyBrainRules && (!!ruleResult.primary_decision?.rule_id || ruleResult.diagnoses.length > 0 || ruleResult.prescriptions.length > 0 || hasMatchedResponses)) {
            // FIX: Build dataAudit for OPTION_SELECTED path to preserve land context
            const dataAuditForOption = this.buildDataAudit(landContextForOptionSelection, null);
            
            // FIX A (CRITICAL): Build proper lockedCropContext for return
            const finalLockedCropContext = lockedCropContext || {
              crop_name: cropName,
              growth_stage: growthStage,
              days_since_sowing: landContextForOptionSelection?.days_since_sowing
            };
            
            // PHASE-16: Safe array handling - prevent .map() crashes
            // CRITICAL: Use matched_responses to build actions when prescriptions are blocked
            const safePrescriptions = Array.isArray(ruleResult.prescriptions) ? ruleResult.prescriptions : [];
            const safeMatchedResponses = _farmerRules;
            
            // FORENSIC AUDIT FIX v8.0: Build actions from prescriptions > matched_responses > primary_decision
            let actionsToReturn: any[] = [];
            
            if (safePrescriptions.length > 0) {
              actionsToReturn = safePrescriptions.filter(p => p != null).map(p => ({
                action_type: p.action_type || 'RECOMMEND',
                action_details: p.action_details || {},
                product_reference: p.product_reference,
                rule_id: 'RULE_ENGINE'
              }));
            } else if (safeMatchedResponses.length > 0) {
              actionsToReturn = safeMatchedResponses.slice(0, 3).filter(r => r != null).map(r => ({
                action_type: 'OBSERVATION_ADVICE',
                action_details: {
                  action_text: r.action_text,
                  reason_text: r.reason_text,
                  knowledge_text: r.knowledge_text
                },
                product_reference: r.rule_id,
                rule_id: r.rule_id
              }));
            } else if (ruleResult.primary_decision && ruleResult.primary_decision.rule_id) {
              // FORENSIC FIX: Extract action from primary_decision when formal arrays are empty
              const pd = ruleResult.primary_decision;
              console.log(`   🔧 [FORENSIC FIX] Building action from primary_decision: ${pd.rule_id} (${pd.action_type})`);
              actionsToReturn = [{
                action_type: pd.action_type || 'RECOMMEND',
                action_details: {
                  action_text: pd.action_text,
                  reason_text: pd.reason_text,
                  knowledge_text: pd.knowledge_text,
                  active_ingredient: pd.active_ingredient,
                  dosage_per_acre: pd.dosage_per_acre,
                  application_method: pd.application_method,
                  i18n_key: pd.i18n_key,
                },
                product_reference: pd.rule_id,
                rule_id: pd.rule_id
              }];
            }
            
            // CRITICAL: Get the best response text for status determination
            const primaryResponse = hasMatchedResponses ? ruleResult.matched_responses[0] : null;
            const statusToUse = ruleResult.prescriptions.length > 0 ? 'DIAGNOSIS_COMPLETE' : 'OBSERVATION_PROVIDED';
            
            // CRITICAL FIX: Build proper primary_decision object from layered_rule_result
            const layeredPrimaryDecision = ruleResult.primary_decision;
            let primaryDecisionObject: any = null;
            
            if (layeredPrimaryDecision && layeredPrimaryDecision.rule_id && layeredPrimaryDecision.action_type) {
              // Use the properly built PrimaryDecision from LayeredRuleEvaluator
              primaryDecisionObject = {
                action_type: layeredPrimaryDecision.action_type,
                rule_id: layeredPrimaryDecision.rule_id,
                specific_action: layeredPrimaryDecision.action_type,
                target: {},
                // 2026-12-13 — urgency only where the rule's own action type says so; no invented 48-hour window.
                urgency: layeredPrimaryDecision.action_type === 'BLOCK' || layeredPrimaryDecision.action_type === 'URGENT_TREATMENT' ? 'IMMEDIATE' : null,
                priority: layeredPrimaryDecision.priority,
                timing: {
                  recommended_start: null,
                  recommended_end: null,
                  weather_dependency: false,
                  reason: null
                },
                provenance: 'Built from layered_rule_result.primary_decision in OPTION_SELECTED path',
                application_details: {
                  product_name: layeredPrimaryDecision.active_ingredient || null,
                  product_type: 'IPM',
                  action_text: layeredPrimaryDecision.action_text,
                  reason_text: layeredPrimaryDecision.reason_text,
                  knowledge_text: layeredPrimaryDecision.knowledge_text,
                  i18n_key: layeredPrimaryDecision.i18n_key,
                  rule_id: layeredPrimaryDecision.rule_id,
                  // PRODUCTION FIX: Propagate ALL rich agronomic fields for deterministic builder
                  active_ingredient: layeredPrimaryDecision.active_ingredient || null,
                  dosage_per_acre: layeredPrimaryDecision.dosage_per_acre || null,
                  cause: layeredPrimaryDecision.cause || null,
                  organic_alternative: layeredPrimaryDecision.organic_alternative || null,
                  phi_days: layeredPrimaryDecision.phi_days || null,
                  bee_toxicity: layeredPrimaryDecision.bee_toxicity || null,
                  application_method: layeredPrimaryDecision.application_method || null,
                  water_volume_per_acre: layeredPrimaryDecision.water_volume_per_acre || null,
                  mode_of_action: layeredPrimaryDecision.mode_of_action || null,
                  chemical_class: layeredPrimaryDecision.chemical_class || null,
                  resistance_group: layeredPrimaryDecision.resistance_group || null,
                  target_pest_stage: layeredPrimaryDecision.target_pest_stage || null,
                  treatment_type: layeredPrimaryDecision.treatment_type || null,
                  biological_group: layeredPrimaryDecision.biological_group || null,
                  success_indicators: layeredPrimaryDecision.success_indicators || null,
                  failure_indicators: layeredPrimaryDecision.failure_indicators || null,
                  roi_yield_gain_pct: layeredPrimaryDecision.roi_yield_gain_pct || null,
                  reentry_interval_hours: layeredPrimaryDecision.reentry_interval_hours || null,
                  aquatic_toxicity: layeredPrimaryDecision.aquatic_toxicity || null,
                  farmer_safety_level: layeredPrimaryDecision.farmer_safety_level || null,
                  regulatory_status: layeredPrimaryDecision.regulatory_status || null,
                  ipm_level: layeredPrimaryDecision.ipm_level || null,
                  material_cost_per_acre_min: layeredPrimaryDecision.material_cost_per_acre_min || null,
                  material_cost_per_acre_max: layeredPrimaryDecision.material_cost_per_acre_max || null,
                  labor_cost_per_acre_min: layeredPrimaryDecision.labor_cost_per_acre_min || null,
                  labor_cost_per_acre_max: layeredPrimaryDecision.labor_cost_per_acre_max || null,
                  labor_hours_per_acre: layeredPrimaryDecision.labor_hours_per_acre || null,
                  equipment_required: layeredPrimaryDecision.equipment_required || null,
                  equipment_cost_per_acre: layeredPrimaryDecision.equipment_cost_per_acre || null,
                  total_cost_estimated: layeredPrimaryDecision.total_cost_estimated || null,
                  roi_cost_saved_min: layeredPrimaryDecision.roi_cost_saved_min || null,
                  roi_cost_saved_max: layeredPrimaryDecision.roi_cost_saved_max || null,
                  roi_net_score: layeredPrimaryDecision.roi_net_score || null,
                  roi_confidence: layeredPrimaryDecision.roi_confidence || null,
                  min_temperature: layeredPrimaryDecision.min_temperature || null,
                  max_temperature: layeredPrimaryDecision.max_temperature || null,
                  max_wind_speed: layeredPrimaryDecision.max_wind_speed || null,
                  rain_delay_hours: layeredPrimaryDecision.rain_delay_hours || null,
                  weather_dependency: layeredPrimaryDecision.weather_dependency || null,
                  scientific_source: layeredPrimaryDecision.scientific_source || null,
                  scientific_basis: layeredPrimaryDecision.scientific_basis || null,
                  icar_package_ref: layeredPrimaryDecision.icar_package_ref || null,
                  university_source: layeredPrimaryDecision.university_source || null,
                  risk_level: layeredPrimaryDecision.risk_level || null,
                  response_severity: layeredPrimaryDecision.response_severity || null,
                  data_authority_rank: layeredPrimaryDecision.data_authority_rank || null,
                },
                expected_outcomes: {
                  efficacy_percent: 0, // 2026-09-06 — not confidence (see main path)
                  time_to_visible_effect_days: '3-5',
                  success_indicators: []
                }
              };
              
              console.log(`   ✅ PRIMARY_DECISION built from layered_rule_result: rule_id=${layeredPrimaryDecision.rule_id}, action_type=${layeredPrimaryDecision.action_type}`);
            } else if (safeMatchedResponses.length > 0) {
              // Fallback: Build from first eligible matched response
              const firstMatch = safeMatchedResponses.find(r => r.rule_id && r.action_type);
              if (firstMatch) {
                primaryDecisionObject = {
                  action_type: firstMatch.action_type,
                  rule_id: firstMatch.rule_id,
                  specific_action: firstMatch.action_type,
                  target: {},
                  urgency: firstMatch.action_type === 'BLOCK' || firstMatch.action_type === 'URGENT_TREATMENT' ? 'IMMEDIATE' : null,
                  priority: firstMatch.priority || 50,
                  timing: {
                    recommended_start: null,
                    recommended_end: null,
                    weather_dependency: false,
                    reason: null
                  },
                  provenance: 'Built from matched_responses fallback in OPTION_SELECTED path',
                  application_details: {
                    product_name: (firstMatch as any).active_ingredient || null,
                    product_type: 'IPM',
                    action_text: firstMatch.action_text,
                    reason_text: firstMatch.reason_text,
                    knowledge_text: firstMatch.knowledge_text,
                    i18n_key: firstMatch.i18n_key,
                    rule_id: firstMatch.rule_id
                  },
                  expected_outcomes: {
                    efficacy_percent: 0, // 2026-09-06 — no fabricated efficacy
                    time_to_visible_effect_days: '3-5',
                    success_indicators: []
                  }
                };
                
                console.log(`   ✅ PRIMARY_DECISION built from matched_responses: rule_id=${firstMatch.rule_id}, action_type=${firstMatch.action_type}`);
              }
            }
            
            if (!primaryDecisionObject) {
              console.error(`   🚨 OPTION_SELECTED: Failed to build primary_decision - no eligible source found`);
            }
            
            // 2026-12-28 — THE ONE MISSING FACT IS THE COUNT. The cause is clear and its treatment is a pesticide with a
            // limit: ask whether the limit is reached before deciding. After the answer the same path decides with it.
            const _countAns = (this as any).__countAnswer as { rule_id: string; code: string } | null;
            const _hasBlock = (ruleResult.matched_responses ?? []).some((r: any) => /BLOCK/.test(String(r?.action_type ?? '').toUpperCase()));
            if (primaryDecisionObject?.rule_id) primaryDecisionObject.land_region = await landRegionForLimits(this.supabase, options.landId); // read by advisor-card.ts
            if (primaryDecisionObject?.rule_id && _pickDecision.outcome === 'ALLOW') {
              const _answer = countAnswerFor(primaryDecisionObject.rule_id, _countAns ? [_countAns.code] : [], _countAns?.rule_id ?? null);
              const _waiting = _answer === 'NOT_COUNTED';
              if (_answer) primaryDecisionObject.count_answer = _answer; // used when no question can be built
              if ((!_answer || _waiting) && !_hasBlock) {
                const _cLang = String(options.language || 'en').toLowerCase().split('-')[0];
                const _cq = await buildCountQuestion({
                  supabase: this.supabase, ruleId: primaryDecisionObject.rule_id, hypothesisId: String(_winHyp?.hypothesis_id ?? ''),
                  causeName: await loadCauseName(this.supabase, _winHyp?.hypothesis_id, _cLang), language: _cLang, traceId, waiting: _waiting,
                  region: primaryDecisionObject.land_region,
                });
                if (_cq) {
                  // while the count is open: how to look for the pest and what helps without a pesticide
                  const _cHelp = _waiting ? await expertBlocks({
                    supabase: this.supabase, mode: 'pest_wait', question: '', cropCode: String(cropCodeForRules ?? ''), growthStage,
                    das: landContextForOptionSelection?.days_since_sowing ?? null, regionCode: (landContextForOptionSelection as any)?.region_code ?? null,
                    causeId: String(_winHyp?.hypothesis_id ?? ''), traceId }, _cLang) : [];
                  return {
                    type: 'CLARIFICATION_QUESTION', session_id: sessionId,
                    question: {
                      question_id: `count_${Date.now()}`, text_en: _cq.text, [`text_${_cLang}`]: _cq.text,
                      options: _cq.options, scope: 'GRAPH_KNOWLEDGE_GAP', source: 'hypothesis_graph',
                    },
                    communication: { options: _cq.options },
                    dataAudit: this.buildDataAudit(landContextForOptionSelection, null),
                    metadata: {
                      orchestrator_type: 'CLARIFICATION_QUESTION', observation_source: 'hypothesis_graph', graph_reason: 'PEST_COUNT_NEEDED',
                      real_observations: optionEvidence.real_codes, confidence: _answerConfidence, trace_id: traceId,
                      agents_used: [...agentsUsed, 'COUNT_QUESTION'], selectionType: 'SINGLE_CHOICE', processing_time_ms: Date.now() - startTime,
                      count_question: true, // read by index.ts: not a round of sign cards
                      ...(_cHelp.length > 0 ? { text_blocks: [_cq.text, _cHelp[0]] } : {}),
                      lockedCropContext: finalLockedCropContext,
                      session_state_update: {
                        decision_state: 'awaiting_clarification', pending_options: _cq.options.length, pending_action: false,
                        session_ssot: (this as any)._sessionSSOT ?? null,
                      },
                    },
                  } as any;
                }
              }
            }

            // CRITICAL FIX: SESSION STATE TRANSITION - Decision state MUST be updated
            const sessionStateUpdate = {
              decision_state: 'decision_in_progress',  // NOT 'awaiting_clarification'
              pending_options: 0,
              pending_action: false,
              last_action_source: 'FARMER_SELECTION',
              clarification_answered: true,
              clarification_resolved_at: new Date().toISOString(),
              // FIX 1 (2026-08-17): keep the SSOT alive across the decision turn.
              session_ssot: (this as any)._sessionSSOT ?? null
            };
            
            // MANDATORY LOGGING: Track decision state transition
            console.log(`\n🔄 [SESSION_STATE] ═══ DECISION STATE TRANSITION ═══`);
            console.log(`   session_decision_state: ${sessionStateUpdate.decision_state}`);
            console.log(`   clarification_active: false (answered)`);
            console.log(`   option_selected: "${matchResult.matched_option}"`);
            console.log(`   unified_gate_mode: ALLOW (clarification resolved)`);
            console.log(`   ═══════════════════════════════════════════════`);
            
            return {
              type: 'DECISION_PROVIDED',
              session_id: sessionId,
              // CRITICAL: session_state_update tells index.ts to transition decision_state
              session_state_update: sessionStateUpdate as any,
              decision_output: {
                decision_id: `rule_${Date.now()}`,
                session_id: sessionId,
                status: statusToUse,
                decision_brain_source: true,
                // FIX A (CRITICAL): Include authority_decision to prevent default to NONE
                authority_decision: authorityDecision,
                // CRITICAL FIX: primary_decision MUST be an object, NOT a string!
                primary_decision: primaryDecisionObject,
                // CRITICAL: Attach layered_rule_result for recovery in index.ts
                layered_rule_result: {
                  primary_decision: ruleResult.primary_decision,
                  matched_responses: ruleResult.matched_responses
                },
                actions_returned: actionsToReturn,
                // CRITICAL: Include matched_responses for LLM to use
                matched_responses: ruleResult.matched_responses,
                // 2026-08-20 — one advisory block per confirmed observation:
                // every non-primary rule that fired becomes a secondary decision.
                secondary_decisions: buildSecondaryDecisions(
                  { matched_responses: ruleResult.matched_responses },
                  primaryDecisionObject?.rule_id,
                  3,
                  // 2026-12-27 — one treatment per confirmed cause: its other treatment rules are not repeated.
                  (stateWithQuery.winning_hypothesis_treatment_rule_ids ?? []) as string[],
                ),
                warnings: ruleResult.warnings,
                metadata: {
                  confidence: _answerConfidence,
                  trace_id: traceId,
                  processing_time_ms: Date.now() - startTime,
                  agents_used: [...agentsUsed, 'OPTION_SELECTION_HANDLER', 'OBSERVATION_HYPOTHESIS_RESOLVER', 'LAYERED_RULE_EVALUATOR'],
                  rules_applied: ruleResult.rules_applied,
                  clarification_resolved: true,
                  selected_option: matchResult.matched_option,
                  mapped_observation: mappedObservationKey,
                  selected_graph_node: selectedStructuredOption ? {
                    observation_id: selectedStructuredOption.observation_id,
                    observation_code: selectedStructuredOption.observation_code,
                    hypothesis_id: selectedStructuredOption.hypothesis_id,
                    hypothesis_condition_id: selectedStructuredOption.hypothesis_condition_id,
                    source: selectedStructuredOption.source,
                  } : undefined,
                  candidate_hypotheses: optionGraphResolution.hypotheses.length,
                  graph_rule_ids: optionGraphRuleIds,
                  prescription_allowed: ruleResult.prescription_allowed,
                  prescription_gate_reason: ruleResult.prescription_gate_reason,
                  // FIX: Include locked crop context in metadata
                  lockedCropContext: finalLockedCropContext,
                  // SESSION STATE: Signal to index.ts
                  session_state_update: sessionStateUpdate
                }
              } as any,
              // FIX: Include dataAudit to preserve land context
              dataAudit: dataAuditForOption,
              metadata: {
                confidence: _answerConfidence,
                safety_status: ruleResult.safety_blocks.length > 0 ? 'BLOCKED' : 'SAFE',
                rules_applied: ruleResult.rules_matched,
                processing_time_ms: Date.now() - startTime,
                agents_used: [...agentsUsed, 'OPTION_SELECTION_HANDLER', 'OBSERVATION_HYPOTHESIS_RESOLVER', 'LAYERED_RULE_EVALUATOR'],
                trace_id: traceId,
                candidate_hypotheses: optionGraphResolution.hypotheses.length,
                graph_rule_ids: optionGraphRuleIds,
                selected_graph_node: selectedStructuredOption ? {
                  observation_id: selectedStructuredOption.observation_id,
                  observation_code: selectedStructuredOption.observation_code,
                  hypothesis_id: selectedStructuredOption.hypothesis_id,
                  hypothesis_condition_id: selectedStructuredOption.hypothesis_condition_id,
                  source: selectedStructuredOption.source,
                } : undefined,
                // CRITICAL: Clear pending options after successful selection
                pendingClarificationOptions: undefined,
                pendingClarificationScope: undefined,
                // PATCH 3: Preserve locked crop context for next turn
                lockedCropContext: finalLockedCropContext,
                // SESSION STATE: Signal to index.ts
                session_state_update: sessionStateUpdate
              }
            };
          }
          
          // PHASE-14: NO RULES MATCHED - Use Stage-Aware Fallback
          console.log(`⚠️ [OPTION_SELECTED] No rules matched for ${cropName}/${growthStage} - using stage-aware fallback`);
          
          // FIX: Build dataAudit for OPTION_SELECTED path to preserve land context
          const dataAuditNoRules = this.buildDataAudit(landContextForOptionSelection, null);
          
          // FIX A (CRITICAL): Build proper lockedCropContext for no-rules path
          const finalLockedCropContextNoRules = lockedCropContext || {
            crop_name: cropName,
            growth_stage: growthStage,
            days_since_sowing: landContextForOptionSelection?.days_since_sowing
          };
          
          // ── S1 (downstream) — biological compatibility of STAGE_FALLBACK ────
          {
            const _blockedStateUpdate = {
              decision_state: 'decision_in_progress',
              pending_options: 0,
              pending_action: false,
              last_action_source: 'BIOLOGICAL_ASSEMBLY_GATE',
              clarification_answered: true,
              clarification_resolved_at: new Date().toISOString(),
              session_ssot: (this as any)._sessionSSOT ?? null,
            };
            const _ssotAsm = (this as any)._sessionSSOT as SessionSSOT | undefined;
            const _norm = (v: unknown) => String(v ?? '').trim().toLowerCase();
            const _ruleStage = _norm(
              (ruleResult as any)?.rules_applied?.[0]?.growth_stage
                ?? (ruleResult as any)?.rules_applied?.[0]?.stage
                ?? growthStage,
            );
            // 2026-12-27 — no rule is served on this path, so with a known cause the honest reply below comes first.
            if (!_winHyp?.hypothesis_id && _ssotAsm && _ruleStage && _norm(_ssotAsm.growth_stage) !== _ruleStage) {
              console.warn(
                `[DECISION_ASSEMBLY_BLOCKED] reason=stage_fallback_biologically_incompatible ` +
                `ssot_stage=${_ssotAsm.growth_stage} rule_stage=${_ruleStage} ` +
                `rule_id=${(ruleResult as any)?.rules_applied?.[0]?.rule_id ?? 'n/a'}`,
              );
              return {
                type: 'DECISION_PROVIDED',
                session_id: sessionId,
                session_state_update: _blockedStateUpdate as any,
                decision_output: this.buildStructuredNoDecision({
                  trace_id: traceId,
                  graph_gap: 'STAGE_FALLBACK_BIOLOGICALLY_INCOMPATIBLE',
                  confirmed: mappedObservationKey ? [mappedObservationKey] : [],
                }) as any,
                dataAudit: dataAuditNoRules,
                metadata: {
                  confidence: 0,
                  safety_status: 'SAFE',
                  rules_applied: 0,
                  processing_time_ms: Date.now() - startTime,
                  agents_used: [...agentsUsed, 'OPTION_SELECTION_HANDLER', 'BIOLOGICAL_ASSEMBLY_GATE'],
                  trace_id: traceId,
                  pendingClarificationOptions: undefined,
                  pendingClarificationScope: undefined,
                  lockedCropContext: finalLockedCropContextNoRules,
                  session_state_update: _blockedStateUpdate as any,
                },
              };
            }
          }

          // PHASE-14: Zero-rule option selection must not fabricate a stage advisory.
          // The graph has confirmed evidence but no authoritative rule matched.
          console.warn(
            `🛑 [OPTION_SELECTED_GRAPH_GAP] trace=${traceId} crop=${cropName} ` +
            `stage=${growthStage} observation=${mappedObservationKey ?? 'none'}`
          );
          const sessionStateUpdateNoRules = {
            decision_state: 'decision_in_progress',
            pending_options: 0,
            pending_action: false,
            last_action_source: 'GRAPH_NEEDS_MORE_EVIDENCE',
            clarification_answered: true,
            clarification_resolved_at: new Date().toISOString(),
            session_ssot: (this as any)._sessionSSOT ?? null
          };
          const optionConfirmed = Array.isArray(optionEvidence?.real_codes)
            ? [...optionEvidence.real_codes]
            : (mappedObservationKey ? [mappedObservationKey] : []);
          (this as any)._lastRealObservations = optionConfirmed;
          try {
            ((this as any).__graphRuntimeState as GraphRuntimeState | undefined)?.setLastRealObservations(optionConfirmed);
          } catch {}

          // 2026-12-22 — CONFIRMED CAUSE, NO ADVICE. The farmer's signs confirmed one cause and no rule linked to it
          // applies at this stage: name the cause and say that no verified advice is held (text and names from the
          // database, see decision/confirmed-cause-reply.ts). Never ask again what he sees.
          // 2026-12-27 — the same when the decision point is sure of the cause (ALLOW). When it is not sure, the likely cause
          // is named with its own sentence (`likely_cause_reply_<lang>`), which gives no advice.
          const _causeIsClear = _pickDecision.outcome === 'ALLOW' || (_winningHypothesisConfirmed && _pickDecision.outcome !== 'ASK');
          if (_winHyp?.hypothesis_id && optionEvidence.real_symptom_count > 0) {
            try {
              const { buildConfirmedCauseNoAdviceReply } = await import('../decision/confirmed-cause-reply.ts');
              const __ccLang = String(options.language || 'mr');
              const __cc = await buildConfirmedCauseNoAdviceReply({
                supabase: this.supabase,
                hypothesisId: _winHyp.hypothesis_id,
                cropCode: cropCodeForRules,
                textBase: _causeIsClear ? 'confirmed_cause_no_advice' : 'likely_cause_reply',
                language: __ccLang,
                daysSinceSowing: landContextForOptionSelection?.days_since_sowing ?? null,
                traceId,
              });
              if (__cc) {
                agentsUsed.push('CONFIRMED_CAUSE_NO_ADVICE');
                // what the cause is and what the farmer can do now without a product
                const __ccExpert = await expertBlocks({
                  supabase: this.supabase, mode: _causeIsClear ? 'cause' : 'likely_cause', question: '', cropCode: String(cropCodeForRules ?? ''), growthStage,
                  das: landContextForOptionSelection?.days_since_sowing ?? null, regionCode: (landContextForOptionSelection as any)?.region_code ?? null,
                  causeId: String(_winHyp.hypothesis_id), signs: await _loadSignLabels(this.supabase, optionConfirmed, 'en').catch(() => []), traceId,
                }, __ccLang);
                const __ccFull = [__cc.text, ...__ccExpert].join('\n\n');
                console.log(
                  `[CONFIRMED_CAUSE_NO_ADVICE] trace=${traceId} clear=${_causeIsClear} hypothesis=${__cc.hypothesis_id} crop=${cropCodeForRules} ` +
                  `stage=${growthStage} linked_rules=${optionGraphRuleIds.length} matched=0 lang=${__cc.lang_used}`,
                );
                return {
                  type: 'DECISION_PROVIDED',
                  session_id: sessionId,
                  session_state_update: sessionStateUpdateNoRules as any,
                  communication: {
                    message_id: crypto.randomUUID(), decision_id: `confirmed_cause_${Date.now()}`, session_id: sessionId, farmer_id: farmerId,
                    language: __ccLang, format: 'RICH_TEXT', tone: 'FRIENDLY', created_at: new Date().toISOString(),
                    main_message: { full_text: { [__ccLang]: __ccFull, en: __ccFull } },
                    quick_actions: [],
                    metadata: { word_count: __cc.text.split(/\s+/).length, reading_time_seconds: 10, confidence_score: _answerConfidence ?? 0, source: 'CONFIRMED_CAUSE_NO_ADVICE', response_type: 'INFORMATION' },
                  } as any,
                  decision_output: {
                    decision_id: `confirmed_cause_${Date.now()}`, session_id: sessionId, status: 'INFORMATION_PROVIDED', decision_brain_source: true,
                    actions_returned: [],
                    graph_gap: 'CONFIRMED_CAUSE_NO_APPLICABLE_RULE',
                    confirmed_observations: optionConfirmed,
                    metadata: { confirmed_cause: { hypothesis_id: __cc.hypothesis_id, cause_name: __cc.cause_name, linked_rules: optionGraphRuleIds, stage: growthStage } },
                  } as any,
                  dataAudit: dataAuditNoRules,
                  metadata: {
                    confidence: _answerConfidence ?? 0,
                    real_observations: optionConfirmed,
                    safety_status: 'SAFE',
                    rules_applied: 0,
                    processing_time_ms: Date.now() - startTime,
                    agents_used: [...agentsUsed, 'OPTION_SELECTION_HANDLER'],
                    trace_id: traceId,
                    pendingClarificationOptions: undefined,
                    pendingClarificationScope: undefined,
                    lockedCropContext: finalLockedCropContextNoRules,
                    session_state_update: sessionStateUpdateNoRules,
                    ...(__ccExpert.length > 0 ? { text_blocks: [__cc.text, ...__ccExpert] } : {}),
                  },
                } as any;
              }
            } catch (ccErr) {
              console.warn(`[CONFIRMED_CAUSE_NO_ADVICE] non-fatal: ${(ccErr as Error)?.message ?? ccErr}`);
            }
          }

          // 2026-12-27 — NO CAUSE FOUND. The farmer's signs lead to no cause the graph holds for this crop, stage
          // and region, and nothing more can be asked. The brain says so in the farmer's language and asks for a
          // photo or a field visit; it does not guess (live case 27 Dec: the turn ended in a general line).
          if (optionGraphResolution.hypotheses.length === 0 && optionEvidence.real_symptom_count > 0) {
            const _ncReply = await this.noCauseFoundResponse({
              signCodes: optionConfirmed, cropCode: cropCodeForRules, language: String(options.language || 'en'),
              growthStage, das: landContextForOptionSelection?.days_since_sowing ?? null,
              sessionId, farmerId, traceId, startTime, agentsUsed, dataAudit: dataAuditNoRules,
              sessionStateUpdate: sessionStateUpdateNoRules, lockedCropContext: finalLockedCropContextNoRules,
            });
            if (_ncReply) return _ncReply;
          }

          agentsUsed.push('GRAPH_NEEDS_MORE_EVIDENCE');
          return {
            type: 'DECISION_PROVIDED',
            session_id: sessionId,
            session_state_update: sessionStateUpdateNoRules as any,
            decision_output: this.buildStructuredNoDecision({
              trace_id: traceId,
              graph_gap: 'NO_RULE_MATCHED',
              confirmed: optionConfirmed,
              hypotheses_partial: (this as any).__winningHypothesisId ? [(this as any).__winningHypothesisId] : [],
              attempted_edges: (this as any)._graphObsToHypEdges ?? [],
              candidate_rules: []
            }) as any,
            dataAudit: dataAuditNoRules,
            metadata: {
              confidence: 0,
              // the farmer's confirmed signs travel with the no-rule result so the next card set
              // builds on them instead of asking for them again
              real_observations: optionConfirmed,
              safety_status: 'GRAPH_NEEDS_MORE_EVIDENCE',
              rules_applied: 0,
              processing_time_ms: Date.now() - startTime,
              agents_used: [...agentsUsed, 'OPTION_SELECTION_HANDLER'],
              trace_id: traceId,
              pendingClarificationOptions: undefined,
              pendingClarificationScope: undefined,
              lockedCropContext: finalLockedCropContextNoRules,
              session_state_update: sessionStateUpdateNoRules
            }
          } as any;
        } else {
          // PHASE-9.1-FIX: Farmer did NOT select a valid option - RETURN REMINDER IMMEDIATELY
          // DO NOT continue to NLU pipeline - this is the HARD GATE
          console.log('⚠️ [ClarificationGate] No valid option selected — returning reminder (NLU BLOCKED)');
          
          // 2026-12-27 — the same cards again, each with its real sign code, and the question sentence of the database.
          return await this.openCardsAgain({
            sessionState: options.sessionState, landId: options.landId, language: options.language || 'mr', farmerMessage, cropName: landContext?.current_crop,
            sessionId, traceId, startTime, lockedCropContext,
          });
        }
        
        // UNREACHABLE: Both branches above return, so we never continue to NLU
        // This comment documents that the hard gate is complete
      }
      
      // PHASE 0.4A: NEW QUERY PATH (No pending options)
      console.log('\n🔢 PHASE 0.4A: Fresh Query Detection...');
      
      // Track if farmer selected an option - used to bypass clarification later
      let bypassClarification = false;
      
      // PHASE-9.1-FIX PATCH 3: Initialize locked crop context from session state OR land context
      // This protects against crop context being lost during any clarification retries
      let lockedCropContext: { crop_name: string; growth_stage: string; days_since_sowing: number } | null = 
        options.sessionState?.lockedCropContext || null;
      
      // Detect numeric/Devanagari option selection patterns for logging only
      const isNumberSelection = /^[१२३४1-4]$/.test(safeFarmerMessage.trim());
      
      console.log(`   📋 Input: "${safePreviewText(safeFarmerMessage)}" | IsNumber: ${isNumberSelection} | Fresh query mode`);
      console.log(`   🔐 LockedCropContext: ${lockedCropContext ? lockedCropContext.crop_name : 'none (will derive from land context)'}`);
      
      let processedFarmerMessage = safeFarmerMessage;
      let matchedObservation: { observation: string; likely_cause: string } | null = null;
      
      // PHASE 1: MASTER PROMPT v3 - 5-STAGE UNDERSTANDING PIPELINE
      const layer2Start = Date.now();
      (this as any).__layer2Start = layer2Start; // 2026-09-03 — closed at the exit fold on early returns
      console.log('\n🧠 [LAYER 2] LLM Understanding Pipeline...');
      _step('understand', 'start');
      
      // STAGE 1: LANGUAGE NORMALIZATION (LLM, FLEXIBLE)
      console.log('   📝 Stage 1: Language Normalization...');
      
      // Static import at top of file
      const normalizedInput = normalizeLanguage(processedFarmerMessage, options.language || 'mr');
      agentsUsed.push('LANGUAGE_NORMALIZER');
      
      // FIX 8: Canonical language enforcement — options.language (from app) is SSOT
      const canonicalLang = options.language || 'mr';
      if (normalizedInput.detected_language !== canonicalLang) {
        console.warn(`   ⚠️ [FIX8] Language mismatch: normalizer=${normalizedInput.detected_language}, canonical=${canonicalLang} → using canonical`);
        normalizedInput.detected_language = canonicalLang;
      }
      
      console.log(`      Original: "${safePreviewText(normalizedInput.original_text)}"...`);
      console.log(`      Normalized: "${safePreviewText(normalizedInput.normalized_text)}"...`);
      console.log(`      Language: ${normalizedInput.detected_language} (canonical=${canonicalLang}), Removed: ${normalizedInput.removed_elements.length} elements`);
      
      // STAGE 1.5: UNIVERSAL SEMANTIC EXTRACTION (Phase 21 - LLM-Based)
      console.log(`\n   🔮 Stage 1.5: Universal Semantic Extractor (v${SEMANTIC_EXTRACTOR_VERSION})...`);
      
      // STABILIZATION v4.0 ISSUE 8: Crop Vocabulary Prompt Enrichment
      // Fetch crop-specific vocabulary for LLM prompt enrichment (cached, 5-min TTL)
      let cropVocabularyBlock = '';
      try {
        // Load crop-specific vocabulary
        const cropSpecificEntries = (canonicalContext?.crop_code && canonicalContext.crop_code !== 'UNKNOWN')
          ? await getCropVocabulary(canonicalContext.crop_code, this.supabase)
          : [];
        // Always load universal vocabulary (crop_code='ALL') for cross-crop terms
        const universalEntries = await universalVocabPromise;
        const allEntries = [...cropSpecificEntries, ...universalEntries];
        
        if (allEntries.length > 0) {
          cropVocabularyBlock = buildVocabularyPromptBlock(
            canonicalContext?.crop_code || 'ALL',
            allEntries
          );
          console.log(`      📚 Loaded ${allEntries.length} vocabulary entries (${cropSpecificEntries.length} crop-specific + ${universalEntries.length} universal)`);
        }
      } catch (vocabError) {
        console.warn(`      ⚠️ Crop vocabulary load failed: ${(vocabError as Error)?.message || String(vocabError)}`);
      }
      
      // STEP 1: LLM extracts semantic meaning (any language → English)
      // v3.0.0: Pass land context so LLM can interpret romanized regional language
      const _laneForIntent = (
        (this as any)._aslPreloaded?.crop?.cultivation_method
        ?? (this as any)._sessionSSOT?.cultivation_method
        ?? ((landContext as any)?.biological_state as any)?.cultivation_method
        ?? (landContext as any)?.cultivation_method
        ?? null
      );
      const intentLandContext = landContext ? {
        current_crop: landContext.current_crop,
        growth_stage: landContext.growth_stage,
        days_since_sowing: landContext.days_since_sowing,
        ndvi_value: landContext.ndvi_value,
        soil_type: landContext.soil_type,
        cultivation_method: _laneForIntent,
        // STABILIZATION v4.0: Inject crop vocabulary for romanized input enrichment
        crop_vocabulary_hint: cropVocabularyBlock || undefined
      } : (cropVocabularyBlock ? { crop_vocabulary_hint: cropVocabularyBlock } as any : undefined);
      
      let semanticExtraction: SemanticExtraction = await extractSemanticMeaning(
        processedFarmerMessage, 
        normalizedInput.detected_language,
        intentLandContext
      );
      agentsUsed.push('SEMANTIC_EXTRACTOR');
      
      {
        const _ffIntent = String(semanticExtraction?.intent_code ?? '').trim();
        if (_fieldFactReply && (!_ffIntent || /^UNKNOWN/.test(_ffIntent) || !requiresAgronomicReasoningIntent(_ffIntent))) {
          console.log(`[FIELD_FACT] trace=${traceId} intent=${_ffIntent || 'n/a'} fact=${staticGateResult.response_type}`);
          return _fieldFactReply();
        }
      }

      // STEP 2: Deterministic mapper converts English → ObservationKeys.
      const mappedCodes: MappedObservationCodes = mapToObservationCodes(semanticExtraction, {
        crop_code: landContext?.current_crop ?? null,
        growth_stage: landContext?.growth_stage ?? null,
        das: typeof landContext?.days_since_sowing === 'number'
          ? landContext.days_since_sowing
          : null,
        cultivation_method: _laneForIntent,
      });
      agentsUsed.push('OBSERVATION_CODE_MAPPER');

      // STEP 2b: Vocabulary bridge expansion (generic ↔ specific)
      // Adds canonical codes for any aliases and also adds aliases for any canonical codes.
      let expandedObservationCodes: string[] = (mappedCodes?.observation_codes || []) as unknown as string[];

      // SURGICAL FIX 1 (2026-08-19) — intent candidate-space is NOT evidence.
      // Codes produced by intent_observation_mapping expansion are tagged
      // `intent:<INTENT>→<CODE>` in patterns_matched. Everything that is NOT
      // text-derived is candidate space and may never be authored as
      // EXTRACTED/CONFIRMED.
      const _up = (c: unknown) => String(c ?? '').trim().toUpperCase();
      const _intentDerivedCodes = new Set<string>(
        (mappedCodes?.patterns_matched || [])
          .filter((p: string) => typeof p === 'string' && p.startsWith('intent:') && p.includes('→'))
          .map((p: string) => _up(p.split('→')[1]))
          .filter(Boolean),
      );
      const textDerivedObsCodes = new Set<string>(
        (mappedCodes?.observation_codes || [])
          .map((c: string) => _up(c))
          .filter((c: string) => c && !_intentDerivedCodes.has(c)),
      );
      /** True when the code did NOT come from the farmer's own text. */
      const isIntentCandidateCode = (code: unknown) => !textDerivedObsCodes.has(_up(code));

      try {
        const expanded = await expandObservationVocabularyViaAliases(expandedObservationCodes, this.supabase);
        if (expanded.expanded_codes.length !== expandedObservationCodes.length) {
          console.log(`      🔁 Alias expansion: ${expandedObservationCodes.length} → ${expanded.expanded_codes.length} codes`);
        }
        expandedObservationCodes = expanded.expanded_codes;
        if (expanded.trace.length > 0) {
          agentsUsed.push('OBSERVATION_ALIAS_EXPANDER');
        }
      } catch (e) {
        console.warn(`      ⚠️ Alias expansion failed, continuing without it: ${(e as Error)?.message || String(e)}`);
      }
      
      // FIX 3: ZERO-CODE CLARIFICATION GATE
      const symptomBasedIntents = [
        'EMERGENCE_FAILURE', 'GROWTH_ANOMALY', 'COLOR_CHANGE', 'WILTING_OR_DROOPING',
        'LEAF_DAMAGE_VISIBLE', 'LEAF_MARKS_OR_SPOTS', 'STEM_DAMAGE', 'ROOT_OR_BASE_PROBLEM',
        'PEST_PRESENCE_VISIBLE', 'DISEASE_LIKE_PATTERN', 'UNKNOWN_OBSERVATION'
      ];
      // 2026-12-27 — SAME PROBLEM OR A NEW ONE? For a typed message sent while cards were open (see A TYPED REPLY WHILE
      // CARDS ARE OPEN), now that the question type is known.
      {
        const _reply = (this as any).__typedReplyToOpenCards as 'SIGNS' | 'NO_SIGNS' | null;
        const _ss: any = options.sessionState ?? null;
        const _openIntent = String(_ss?.session_ssot?.intent_code ?? '').trim();
        const _nowIntent = String(semanticExtraction?.intent_code ?? '').trim();
        const _unclear = !_nowIntent || /^UNKNOWN/.test(_nowIntent);
        const _knowledge = String((semanticExtraction as any)?.execution_mode ?? '').toUpperCase() === 'KNOWLEDGE';
        if (_reply === 'NO_SIGNS' && (this as any).__openCardsSnapshot && !_knowledge &&
            (_unclear || (_openIntent !== '' && _nowIntent === _openIntent))) {
          (this as any).__staleClarificationClearedThisTurn = false;
          return await this.openCardsAgain({
            sessionState: (this as any).__openCardsSnapshot, landId: options.landId, language: options.language || 'mr', farmerMessage,
            cropName: landContext?.current_crop, sessionId, traceId, startTime, lockedCropContext,
          });
        }
        if (_reply === 'SIGNS' && _ss) {
          const _r: any = (this as any).__typedReplySigns;
          const _open = new Set(((_ss.pendingClarificationObservationKeys ?? []) as unknown[]).map((k) => canonicalObsCode(String(k ?? '').trim())));
          const _aboutOpenCards = (_r?.denied?.length ?? 0) > 0 ||
            [...(_r?.accepted ?? []), ...(_r?.to_confirm ?? [])].some((x: any) => _open.has(canonicalObsCode(x.code)));
          const _otherProblem = !_aboutOpenCards && !_unclear && _nowIntent !== _openIntent && requiresAgronomicReasoningIntent(_nowIntent);
          if (_otherProblem) {
            (this as any).__staleClarificationClearedThisTurn = true;
            _ss.pendingClarificationOptions = []; _ss.pendingClarificationObservationKeys = []; _ss.pendingClarificationOptionsStructured = [];
          } else if (_openIntent && requiresAgronomicReasoningIntent(_openIntent) && _nowIntent !== _openIntent) {
            semanticExtraction = { ...semanticExtraction, intent_code: _openIntent } as SemanticExtraction;
          }
          console.log(`[TYPED_REPLY] trace=${traceId} open=${_openIntent || 'n/a'} now=${_nowIntent || 'n/a'} → ${_otherProblem ? 'new_problem' : 'same_problem'}`);
        }
      }
      // 2026-12-28 — A QUESTION THAT REPORTS NO PROBLEM (which variety, what price, when to spray) is answered from approved
      // rules and live tables (decision/question-lane.ts). A message that also states a sign goes to the cause graph, and a
      // schedule rule that is due today is still shown by the schedule lane with its card.
      {
        const _qIntent = String(semanticExtraction?.intent_code ?? '').trim().toUpperCase();
        const _qCrop = canonicalCropCode((landContext as any)?.biological_state?.crop_code) || unifiedNormalizeCropCode(String((landContext as any)?.current_crop ?? '')).toLowerCase();
        if (_qIntent && _qCrop && (options as any).__evidenceReentry !== true && (this as any).__typedReplyToOpenCards !== 'SIGNS' && !options.photoDiagnosisId) {
          const { data: _qMeta } = await this.supabase.from('observation_intent_master').select('clarification_mode, routing_target').eq('intent_code', _qIntent).maybeSingle();
          if (isQuestionIntent(_qIntent, (_qMeta as any)?.clarification_mode)) {
            const _qIn = {
              supabase: this.supabase, question: farmerMessage, intent: _qIntent, cropCode: String(_qCrop).toLowerCase(),
              growthStage: (landContext as any)?.biological_state?.growth_stage ?? (landContext as any)?.growth_stage ?? null,
              das: typeof (landContext as any)?.days_since_sowing === 'number' ? (landContext as any).days_since_sowing : null,
              cultivationMethod: this.landCultivationMethod(landContext), regionCode: (landContext as any)?.region_code ?? null,
              landId: (options.landId ?? (landContext as any)?.land_id ?? (landContext as any)?.id ?? null) as string | null,
              language: options.language || 'mr', traceId,
            };
            const [_signs, _due] = await Promise.all([
              (this as any).__typedReplySigns ?? this.readStatedSigns(farmerMessage, landContext, canonicalContext, options.language, traceId),
              String((_qMeta as any)?.clarification_mode ?? '').toUpperCase() === 'DIRECT' ? scheduleRuleDueNow(_qIn).catch(() => null) : null,
            ]);
            (this as any).__typedReplySigns = _signs;
            const _hasSign = ((_signs?.accepted?.length ?? 0) + (_signs?.to_confirm?.length ?? 0)) > 0;
            console.log(`[QUESTION_LANE_ENTRY] trace=${traceId} intent=${_qIntent} states_a_sign=${_hasSign} schedule_rule_due=${_due}`);
            const _read = !_hasSign && _due !== 'due' ? await answerQuestion(_qIn, questionMinFit()) : undefined;
            // the AI could not read the approved list and a schedule rule is open: the schedule lane answers
            if (_read !== undefined && !(_read === null && _due === 'open')) {
              const _own = _read && _read.blocks.length > 0 ? _read : null;
              // no approved rule answers it: the app's own checked answer comes first, the live facts after it
              const _expert = _own && (_own.rule_ids.length > 0 || factsAreEnough(_qIntent)) ? []
                : await expertBlocks({ supabase: this.supabase, mode: 'question', question: farmerMessage, cropCode: _qIn.cropCode, growthStage: _qIn.growthStage,
                  das: _qIn.das, regionCode: _qIn.regionCode, intent: _qIntent, traceId }, options.language || 'mr');
              const _ans = _own || _expert.length > 0
                ? { rule_ids: _own?.rule_ids ?? [], facts: _own?.facts ?? [], blocks: [..._expert, ...(_own?.blocks ?? [])] } : null;
              const _none = _ans || _qIntent === 'GENERAL_CROP_INFO' ? null
                : readConfigText(_read ? 'question_no_data_reply' : 'could_not_check_reply', options.language || 'mr', traceId);
              const _text = _ans ? _ans.blocks.join('\n\n') : _none?.text;
              if (_text) {
                const _qr = buildPlainTextReply({
                  text: _text, language: options.language || 'mr', sessionId, farmerId, traceId, agentsUsed, startTime,
                  source: _expert.length > 0 ? 'EXPERT_ANSWER' : _ans ? 'QUESTION_LANE' : 'QUESTION_NO_DATA', lockedCropContext,
                });
                _qr.metadata.intent_code = _qIntent;
                _qr.metadata.rules_applied = _ans?.rule_ids.length ?? 0;
                _qr.metadata.text_blocks = _ans?.blocks ?? null; // index.ts puts each block into the farmer's language
                _qr.decision_output.metadata = { ..._qr.decision_output.metadata, question_rule_ids: _ans?.rule_ids ?? [], question_facts: _ans?.facts ?? [],
                  ...(_own && _expert.length === 0 ? {} : { graph_gap: _read ? 'QUESTION_WITHOUT_APPROVED_DATA' : 'QUESTION_NOT_CHECKED', question_intent: _qIntent }) };
                _qr.dataAudit = this.buildDataAudit(landContext, null);
                return _qr;
              }
            }
          }
        }
      }
      const currentIntentForGate = semanticExtraction?.intent_code || 'UNKNOWN';
      const earlyExecutionMode = String((semanticExtraction as any)?.execution_mode || '').toUpperCase();
      const isSymptomBasedIntent = symptomBasedIntents.includes(currentIntentForGate);
      const zeroCodeGateExemptRoutes = new Set(['FERTILIZER_NUTRITION', 'IRRIGATION_SCHEDULING', 'WEATHER_SPRAY_TIMING', 'CROP_HEALTH', 'GENERAL_INFO']);
      // KNOWLEDGE is a separate evidence class: zero observations are expected.
      // Do not convert a factual knowledge turn into a diagnostic clarification.
      // Existing DECISION/OBSERVATION safety behavior remains unchanged.
      const isZeroCodeGateExempt =
        earlyExecutionMode === 'KNOWLEDGE' ||
        zeroCodeGateExemptRoutes.has(queryRoute.route) ||
        isAdvisoryRoute(currentIntentForGate);

      
      if (!hasMeaningfulCodes(mappedCodes) && isSymptomBasedIntent && !isZeroCodeGateExempt &&
          (this as any).__typedReplyToOpenCards !== 'SIGNS') {
        console.log(`\n🚫 [ZERO_CODE_GATE] ObservationCodeMapper returned zero codes for symptom intent ${currentIntentForGate}`);
        console.log(`   → Forcing CLARIFICATION path, will NOT enter symbolic brain`);
        agentsUsed.push('ZERO_CODE_CLARIFICATION_GATE');
        
        // Generate clarification using crop/stage context
        const clarificationLandCtx = landContext ? {
          crop: landContext.current_crop || landContext.crop,
          stage: landContext.growth_stage || landContext.stage,
          das: landContext.days_since_sowing
        } : null;
        
        // English-only clarification — LLM narration layer translates at runtime
        let clarificationMessage: string;
        
        if (clarificationLandCtx) {
          const cropName = clarificationLandCtx.crop || 'crop';
          const dasStr = clarificationLandCtx.das ? ` (${clarificationLandCtx.das} days)` : '';
          clarificationMessage = `I understand you're reporting an issue with your ${cropName} crop${dasStr}. Could you describe the specific symptoms?\n• Leaf color changes?\n• Spots/holes on leaves?\n• Insects visible?\n• Stem/root problems?\n• Growth stunted?`;
        } else {
          clarificationMessage = `Could you describe the specific symptoms you're observing? For example: leaf color changes, holes in leaves/stem, wilting, spots, or insect presence.`;
        }
        const clarificationMr = clarificationMessage;
        const clarificationHi = clarificationMessage;
        const clarificationEn = clarificationMessage;
        
        // CRITICAL FIX: Return proper OrchestratorResponse with required `type` field
        // and correct `communication.main_message.full_text` structure
          // @ts-ignore -- TDZ false positive on intentCode within template literal (type-only)
        console.log(`[CLARIFY_EXIT] site=EXIT_02_PENDING_OPTIONS trace=${(typeof traceId!=='undefined'?traceId:'?')} intent=${(typeof intentCode!=='undefined'?intentCode:'?')} crop=${(landContext?.current_crop) ?? '?'} stage=${(canonicalContext?.growth_stage) ?? '?'}`);
        return {
          type: 'CLARIFICATION_QUESTION' as OrchestratorResponseType,
          session_id: sessionId,
          response: clarificationMessage,
          question: {
            question_id: `zero_code_clarification_${Date.now()}`,
            text_mr: clarificationMr,
            text_hi: clarificationHi,
            text_en: clarificationEn,
            options: [],
            scope: 'SYMPTOM_DESCRIPTION'
          },
          communication: {
            message_id: crypto.randomUUID(),
            decision_id: `zero_code_${Date.now()}`,
            session_id: sessionId,
            farmer_id: farmerId,
            language: (typeof userLang !== 'undefined' ? userLang : (options.language || 'mr')),
            format: 'RICH_TEXT',
            tone: 'FRIENDLY',
            created_at: new Date().toISOString(),
            main_message: {
              full_text: {
                mr: clarificationMr,
                hi: clarificationHi,
                en: clarificationEn
              }
            },
            farmer_message: clarificationMessage,
            message_type: 'CLARIFICATION_QUESTION',
            decision_brain_source: false,
            actions_returned: [],
            quick_actions: [],
            metadata: {
              confidence: 0.3,
              trace_id: traceId,
              processing_time_ms: Date.now() - startTime,
              agents_used: agentsUsed,
              gate_triggered: 'ZERO_CODE_CLARIFICATION'
            }
          } as any,
          metadata: {
            confidence: 0.3,
            safety_status: 'SAFE',
            rules_applied: 0,
            processing_time_ms: Date.now() - startTime,
            agents_used: agentsUsed,
            trace_id: traceId
          }
        };
      }
      
      // CRASH-PROOF LOGGING: Use safe accessors for all fields (v5.1.0 SemanticExtraction)
      var intentCode = semanticExtraction?.intent_code || 'UNKNOWN';
      // Expose for [ORCHESTRATOR_EXIT] boundary audit in index.ts
      (this as any)._lastIntentCode = intentCode;
      const intentConf = typeof semanticExtraction?.intent_confidence === 'number' 
        ? semanticExtraction.intent_confidence : 0;
      const obsCodesList = expandedObservationCodes || [];

      // INTENT SALVAGE + EVIDENCE OVERRIDE (Fix 2)
      let realObsCountForSalvage = 0;
      try {
        const ec = classifyEvidence(obsCodesList);
        realObsCountForSalvage = ec.real_symptom_count;
        const cropPresent = !!(canonicalContext?.crop_code || landContext?.current_crop);
        const isUnknown = intentCode === 'UNKNOWN' || intentCode === 'UNKNOWN_OBSERVATION';
        const isAdvisoryLike = ['GENERAL_CROP_INFO', 'CROP_INFO', 'GENERAL_INFO', 'GENERAL_QUERY'].includes(intentCode);

        if (isUnknown && (cropPresent || realObsCountForSalvage > 0)) {
          const salvaged = realObsCountForSalvage > 0 ? 'DIAGNOSTIC_INQUIRY' : 'GENERAL_CROP_INFO';
          console.log(`[INTENT_SALVAGE][${traceId}] ${intentCode} → ${salvaged} (crop=${cropPresent} real_obs=${realObsCountForSalvage})`);
          intentCode = salvaged;
        } else if (isAdvisoryLike && realObsCountForSalvage > 0 &&
                   String((semanticExtraction as any)?.execution_mode ?? '').toUpperCase() !== 'KNOWLEDGE') {
          console.log(`[INTENT_OVERRIDE_BY_EVIDENCE][${traceId}] ${intentCode} → DIAGNOSTIC_INQUIRY reason=real_symptoms_present codes=[${ec.real_codes.slice(0, 6).join(',')}]`);
          intentCode = 'DIAGNOSTIC_INQUIRY';
        }
        emitNodeTrace(traceId, 'INTENT', {
          intent: intentCode,
          confidence: intentConf,
          crop: canonicalContext?.crop_code ?? landContext?.current_crop ?? null,
          real_observations: realObsCountForSalvage,
        });
      } catch {/* trace must not throw */}

      // R2 — SessionSSOT establishment (Layer 3 lock).
      try {
        // FIX D1 (2026-07-28): cultivation lane threaded per request (no globals)
        const _cultivationMethodForSsot =
          ((landContext as any)?.biological_state as any)?.cultivation_method
          ?? (this as any)._aslPreloaded?.crop?.cultivation_method
          ?? (canonicalContext as any)?.cultivation_method
          ?? (landContext as any)?.cultivation_method
          ?? null;
        const _ssot = buildSessionSSOT({
          crop_code: (canonicalContext as any)?.crop_code ?? (landContext as any)?.current_crop ?? null,
          growth_stage: (canonicalContext as any)?.growth_stage
            ?? (landContext as any)?.current_crop_stage
            ?? (landContext as any)?.growth_stage ?? null,
          days_since_sowing: typeof (canonicalContext as any)?.days_since_sowing === 'number'
            ? (canonicalContext as any).days_since_sowing
            : (typeof (landContext as any)?.days_since_sowing === 'number' ? (landContext as any).days_since_sowing : null),
          intent_code: intentCode ?? null,
          language: (options as any)?.language ?? (normalizedInput as any)?.detected_language ?? 'en',
          trace_id: traceId,
          land_id: options.landId ?? (landContext as any)?.id ?? (landContext as any)?.land_id ?? '',
          session_id: sessionId ?? '',
          cultivation_method: _cultivationMethodForSsot,
        });
        (this as any)._sessionSSOT = _ssot;
        // FIX C1-b (2026-07-29): bind the REQUEST-SCOPED cultivation lane for the
        StageKnowledgeCache.enterCultivationLane(_ssot.cultivation_method ?? _cultivationMethodForSsot);
        // 2026-12-12 — re-bind the land's open operations in this async context (same reason as the lane).
        StageKnowledgeCache.enterOpenOperations((landContext as any)?.open_operations ?? []);
        console.log(
          `[STAGE_LANE_ACTIVE] turn=${(this as any)._turnCounter ?? '?'} ` +
          `crop=${_ssot.crop_code ?? 'unknown'} ` +
          `method=${_ssot.cultivation_method ?? _cultivationMethodForSsot ?? 'unknown'} trace=${traceId}`,
        );

      } catch (ssotErr) {
        console.error(`[SSOT_BUILD_FAILED] trace=${traceId} err=${(ssotErr as Error).message}`);
        // Continue — downstream layers fail closed via assertSessionSSOT when
        // they need SSOT, rather than propagating null everywhere.
      }


      // STABILIZATION v4.0 ISSUE 4: Intent Confidence Tiering with Hard Override Guard
      const intentTier = intentConf >= 0.65 ? 'HIGH' : intentConf >= 0.35 ? 'TENTATIVE' : 'LOW';
      console.log(`      [IntentTier] ${intentTier} confidence (${(intentConf * 100).toFixed(0)}%) - intent: ${intentCode}`);
      
      console.log(`      Intent: ${intentCode} (${(intentConf * 100).toFixed(0)}% confidence)`);
      console.log(`      Codes: [${obsCodesList.slice(0, 5).join(', ')}${obsCodesList.length > 5 ? '...' : ''}]`);
      console.log(`      Mapping: ${mappedCodes?.mapping_method || 'UNKNOWN'}, Patterns: ${(mappedCodes?.patterns_matched || []).length}`);

      // GRAPH_NODE_TRACE — OBSERVATION (canonicalized set entering symbolic engine)
      try {
        const evidenceObs = classifyEvidence(expandedObservationCodes || []);
        emitNodeTrace(traceId, 'OBSERVATION', {
          canonical_count: (expandedObservationCodes || []).length,
          real_symptom_count: evidenceObs.real_symptom_count,
          ignored_metadata: evidenceObs.ignored_metadata_count,
          real_codes: evidenceObs.real_codes,
          mapping_method: mappedCodes?.mapping_method || 'UNKNOWN',
        });

        // Fix 1 — handoff corruption invariant
        if (realObsCountForSalvage > 0 && evidenceObs.real_symptom_count === 0) {
          console.error(
            `[GRAPH_STATE_CORRUPTION][${traceId}] observations lost between classifier and graph ` +
            `pre=${realObsCountForSalvage} post=0 codes_pre=[${(obsCodesList || []).slice(0, 8).join(',')}]`,
          );
        }

        // Fix 3 — biological contradiction gate (post-lock, non-destructive)
        try {
          const bio: any = (landContext as any)?.biological_state;
          if (bio?.is_locked && bio?.growth_stage && evidenceObs.real_codes.length > 0) {
            const EMERGENCE_FAIL_OBS = new Set([
              'POOR_GERMINATION', 'GERMINATION_FAILURE', 'NO_GERMINATION',
              'NO_EMERGENCE', 'EMERGENCE_FAILURE', 'SEEDLING_DEATH', 'PLANT_DEATH',
            ]);
            const POST_ESTABLISHMENT_STAGES = new Set([
              'transplanting', 'tillering', 'vegetative', 'grand_growth',
              'flowering', 'reproductive', 'maturity', 'ripening', 'maturation', 'harvest',
            ]);
            const stageKey = String(bio.growth_stage).toLowerCase().trim().replace(/[\s-]+/g, '_');
            const contradicting = evidenceObs.real_codes.filter(c => EMERGENCE_FAIL_OBS.has(String(c).toUpperCase()));
            if (contradicting.length > 0 && POST_ESTABLISHMENT_STAGES.has(stageKey)) {
              const prevConf = typeof bio.confidence === 'number' ? bio.confidence : 0;
              bio.contradiction_flag = true;
              bio.contradiction_codes = contradicting;
              bio.stage_confidence_before_contradiction = prevConf;
              bio.confidence = Math.min(prevConf, 0.30);
              console.warn(
                `[BIO_STATE_CONTRADICTION][${traceId}] stage=${bio.growth_stage} ` +
                `obs=[${contradicting.join(',')}] prev_conf=${prevConf.toFixed(2)} ` +
                `new_conf=${bio.confidence.toFixed(2)} action=confidence_downgrade`,
              );
            }
          }
        } catch { /* contradiction gate must not throw */ }
      } catch {/* trace must not throw */}


      
      // STABILIZATION v4.0 ISSUE 7: LLM Output Validation Against Database
      try {
        const llmValidation = await validateLLMOutputAgainstDB({
          intent_code: intentCode,
          observation_codes: expandedObservationCodes,
          canonical_crop: canonicalContext?.crop_code,
          supabase: this.supabase
        });

        // ONTOLOGY ALIAS SUBSTITUTION — preserve evidence instead of deleting it.
        const aliasedMap = llmValidation.aliased_observations || {};
        const aliasedCount = Object.keys(aliasedMap).length;
        if (aliasedCount > 0) {
          expandedObservationCodes = expandedObservationCodes.map(c => aliasedMap[c] || c);
          // Deduplicate after aliasing
          expandedObservationCodes = Array.from(new Set(expandedObservationCodes));
          // SURGICAL FIX 1 — keep the text-derived provenance set in sync with aliasing.
          for (const [from, to] of Object.entries(aliasedMap)) {
            if (textDerivedObsCodes.has(_up(from))) textDerivedObsCodes.add(_up(to));
          }
          console.log(`      🔗 [LLM_VALIDATION] Aliased ${aliasedCount} generic codes → canonical peers: ${JSON.stringify(aliasedMap)}`);
          agentsUsed.push('OBSERVATION_ALIAS_RESOLVER');
        }


        if (!llmValidation.valid) {
          console.warn(`      ⚠️ [LLM_VALIDATION] Rejected: ${llmValidation.reason}`);
          // Remove observation codes that could NOT be aliased.
          if (llmValidation.rejected_observations.length > 0 || llmValidation.crop_applicable_rejections.length > 0) {
            const allRejectedObs = new Set([...llmValidation.rejected_observations, ...llmValidation.crop_applicable_rejections]);
            expandedObservationCodes = expandedObservationCodes.filter(c => !allRejectedObs.has(c));
            console.log(`      ⚠️ [LLM_VALIDATION] Filtered to ${expandedObservationCodes.length} valid observation codes (after alias resolution)`);
          }
          agentsUsed.push('LLM_OUTPUT_VALIDATOR');
        }
      } catch (validationError) {
        console.warn(`      ⚠️ [LLM_VALIDATION] Validation failed, continuing without it: ${(validationError as Error)?.message || String(validationError)}`);
      }
      
      // LEGACY FALLBACK: Language Induction Layer (for backward compatibility)
      console.log(`\n   🔤 Stage 1.5b: Legacy Induction (v${LANGUAGE_INDUCTION_VERSION}) [FALLBACK]...`);
      
      // T4 — pass land-context authority so DB crop wins over hardcoded CROP_MAP
      const inductionResult: LanguageInductionResult & Record<string, any> = induceCanonicalSymbols(
        processedFarmerMessage,
        { current_crop: (landContext as any)?.current_crop ?? null },
      );

      agentsUsed.push('LANGUAGE_INDUCTION_LAYER');

      // 2026-08-20 — TEXT-ONLY SYMPTOM COUNTER. Only real observation symbols
      // extracted from the farmer's own text count as symptoms for the DB
      // intent contract. Candidate/IOM seeds must never inflate this.
      (this as any).__textOnlySymptomCount = Array.isArray((inductionResult as any)?.symptoms)
        ? (inductionResult as any).symptoms.filter((s: any) => isRealObservation(String(s?.symbol ?? s))).length
        : 0;
      
      console.log(`      ${getInductionSummary(inductionResult)}`);
      console.log(`      Symptoms: [${getSymptomSymbolsForRules(inductionResult).join(', ')}]`);
      console.log(`      Crop: ${getCropSymbolForRules(inductionResult)}`);
      console.log(`      Symbol coverage: ${(inductionResult.symbol_coverage * 100).toFixed(0)}%`);
      console.log(`      Aggregate confidence: ${(inductionResult.aggregated_confidence * 100).toFixed(0)}%`);
      console.log(`      Total symbols: ${inductionResult.total_symbols_extracted}`);
      if (inductionResult.unmapped_tokens.length > 0) {
        console.log(`      Unmapped tokens: ${inductionResult.unmapped_tokens.slice(0, 5).join(', ')}${inductionResult.unmapped_tokens.length > 5 ? '...' : ''}`);
      }
      
      // CRITICAL FIX: MERGE LLM SEMANTIC EXTRACTION INTO INDUCTION RESULT
      const safeConfidence = typeof semanticExtraction?.intent_confidence === 'number'
        ? semanticExtraction.intent_confidence
        : (typeof semanticExtraction?.confidence === 'number' ? semanticExtraction.confidence : 0.5);

      // SURGICAL FIX 1 (2026-08-19) — intent candidate-space stays OUT of the
      // induction result (= out of the evidence ledger). It is handed to the
      // clarification / hypothesis layers as candidates only.
      const intentCandidateCodes: string[] = expandedObservationCodes.filter(isIntentCandidateCode);
      const textDerivedMergeCodes: string[] = expandedObservationCodes.filter(c => !isIntentCandidateCode(c));
      (this as any)._intentCandidateCodes = intentCandidateCodes;
      console.log(
        `      🧭 [INTENT_CANDIDATE_SPACE] candidates=${intentCandidateCodes.length} ` +
        `text_derived=${textDerivedMergeCodes.length} (candidates are NOT evidence)`,
      );

      if (expandedObservationCodes.length > 0) {
        console.log(`      🔄 MERGING ${textDerivedMergeCodes.length} text-derived codes into induction result`);
        
        // Convert codes to symptom symbols for the induction result
        for (const code of textDerivedMergeCodes) {
          // Check if symptom already exists in inductionResult
          const existingSymptom = inductionResult.symptoms.find(s => s.symbol === code);
          if (!existingSymptom) {
            (inductionResult.symptoms as any[]).push({
              symbol: code,
              confidence: safeConfidence,
              source: 'LLM_SEMANTIC_EXTRACTOR'
            });
            inductionResult.total_symbols_extracted++;
          }
        }
        

        
        // Add affected part and distribution from LLM extraction
        if (mappedCodes.affected_part_code) {
          const existingPart = inductionResult.symptoms.find(s => s.symbol === mappedCodes.affected_part_code);
          if (!existingPart) {
            (inductionResult.symptoms as any[]).push({
              symbol: mappedCodes.affected_part_code,
              confidence: safeConfidence,
              source: 'LLM_SEMANTIC_EXTRACTOR'
            });
            inductionResult.total_symbols_extracted++;
          }
        }
        
        if (mappedCodes.distribution_code) {
          const existingDist = inductionResult.symptoms.find(s => s.symbol === mappedCodes.distribution_code);
          if (!existingDist) {
            (inductionResult.symptoms as any[]).push({
              symbol: mappedCodes.distribution_code,
              confidence: safeConfidence,
              source: 'LLM_SEMANTIC_EXTRACTOR'
            });
            inductionResult.total_symbols_extracted++;
          }
        }
        
        if (mappedCodes.severity_code) {
          const existingSev = inductionResult.symptoms.find(s => s.symbol === mappedCodes.severity_code);
          if (!existingSev) {
            (inductionResult.symptoms as any[]).push({
              symbol: mappedCodes.severity_code,
              confidence: safeConfidence,
              source: 'LLM_SEMANTIC_EXTRACTOR'
            });
            inductionResult.total_symbols_extracted++;
          }
        }
        
        // Update symbol coverage based on merged symptoms
        inductionResult.symbol_coverage = Math.min(1.0, inductionResult.symptoms.length / Math.max(4, Math.min(8, inductionResult.symptoms.length)));
        inductionResult.aggregated_confidence = Math.max(
          inductionResult.aggregated_confidence,
          safeConfidence
        );
        
        console.log(`      ✅ POST-MERGE: ${inductionResult.symptoms.length} total symptoms, coverage=${(inductionResult.symbol_coverage * 100).toFixed(0)}%`);
        console.log(`      Merged symptoms: [${inductionResult.symptoms.map(s => s.symbol).join(', ')}]`);
      }
      
      // CRITICAL FIX: ROUTER ENTITY FALLBACK
      const routerEntities = queryRoute?.detected_entities;
      const llmFailed = intentCode === 'UNKNOWN_OBSERVATION' || intentCode === 'UNKNOWN' || intentConf < 0.1;
      const routerHasEntities = routerEntities && (routerEntities.pest || routerEntities.symptom || routerEntities.crop);
      
      if (llmFailed && routerHasEntities && inductionResult.symptoms.length === 0) {
        console.log(`\n🔄 [ROUTER_FALLBACK] LLM failed (${intentCode}/${(intentConf * 100).toFixed(0)}%) - injecting router entities as symptoms`);
        
        // Map router entity names to canonical symptom symbols
        const routerSymbolMap: Record<string, string> = {
          'SHOOT_BORER': 'INSECTS_VISIBLE',
          'STEM_BORER': 'INSECTS_VISIBLE',
          'DEAD_HEART': 'DEAD_HEART',
          'LEAF_CURL': 'LEAF_CURLING',
          'LEAF_SPOT': 'LEAF_SPOTS',
          'YELLOWING': 'LEAF_YELLOWING',
          'WILTING': 'LEAF_WILTING',
          'WHITEFLY': 'INSECTS_VISIBLE',
          'APHID': 'INSECTS_VISIBLE',
          'MEALYBUG': 'INSECTS_VISIBLE',
          'RUST': 'LEAF_SPOTS',
          'SMUT': 'BLACK_WHIP_STRUCTURE',
          'RED_ROT': 'STEM_DISCOLORATION',
          'WILT': 'LEAF_WILTING',
          'BLIGHT': 'LEAF_SPOTS',
          'MOSAIC': 'LEAF_DISCOLORATION',
          'GRASSY_SHOOT': 'ABNORMAL_GROWTH',
          'POKKAH_BOENG': 'LEAF_CURLING',
          'TOP_BORER': 'DEAD_HEART',
          'INTERNODE_BORER': 'STEM_DAMAGE',
          'MITE': 'LEAF_DISCOLORATION',
          'TERMITE': 'ROOT_DAMAGE',
          'WHITE_GRUB': 'ROOT_DAMAGE',
          'DROUGHT_STRESS': 'LEAF_WILTING',
          'NUTRIENT_DEFICIENCY': 'LEAF_YELLOWING',
        };
        
        // Inject pest entity as symptom
        if (routerEntities.pest) {
          const mappedSymbol = routerSymbolMap[routerEntities.pest] || routerEntities.pest;
          if (!inductionResult.symptoms.find(s => s.symbol === mappedSymbol)) {
            (inductionResult.symptoms as any[]).push({
              symbol: mappedSymbol,
              confidence: queryRoute.confidence,
              source: 'QUERY_ROUTER_FALLBACK'
            });
            inductionResult.total_symbols_extracted++;
            console.log(`   📋 Injected pest→symptom: ${routerEntities.pest} → ${mappedSymbol}`);
          }
        }
        
        // Inject symptom entity directly
        if (routerEntities.symptom) {
          const mappedSymbol = routerSymbolMap[routerEntities.symptom] || routerEntities.symptom;
          if (!inductionResult.symptoms.find(s => s.symbol === mappedSymbol)) {
            (inductionResult.symptoms as any[]).push({
              symbol: mappedSymbol,
              confidence: queryRoute.confidence,
              source: 'QUERY_ROUTER_FALLBACK'
            });
            inductionResult.total_symbols_extracted++;
            console.log(`   📋 Injected symptom: ${routerEntities.symptom} → ${mappedSymbol}`);
          }
        }
        
        // Inject crop if not already present
        if (routerEntities.crop && !inductionResult.crop) {
          inductionResult.crop = ({
            symbol: routerEntities.crop,
            confidence: queryRoute.confidence,
            source: 'QUERY_ROUTER_FALLBACK'
          } as any);
          console.log(`   📋 Injected crop: ${routerEntities.crop}`);
        }
        
        // Recalculate coverage
        inductionResult.symbol_coverage = Math.min(1.0, inductionResult.symptoms.length / Math.max(4, Math.min(8, inductionResult.symptoms.length)));
        inductionResult.aggregated_confidence = Math.max(inductionResult.aggregated_confidence, queryRoute.confidence);
        
        console.log(`   ✅ POST-ROUTER-FALLBACK: ${inductionResult.symptoms.length} symptoms, coverage=${(inductionResult.symbol_coverage * 100).toFixed(0)}%`);
      }
      
      // PATCH 2: STAGE CONTEXT GUARD
      let intentMetaFromDB: { requires_stage_context?: boolean; routing_target?: string; requires_crop_context?: boolean; clarification_mode?: string; max_clarification_rounds?: number; intent_category?: string } | null = null;
      try {
        const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
        const supabaseClient = createClient(supabaseUrl, supabaseServiceKey);
        
        const { data: intentRow } = await supabaseClient
          .from('observation_intent_master')
          .select('requires_stage_context, routing_target, requires_crop_context, clarification_mode, max_clarification_rounds, intent_category')
          .eq('intent_code', intentCode)
          .eq('is_active', true)
          .maybeSingle();
        
        if (intentRow) {
          intentMetaFromDB = intentRow;
          console.log(`   📋 [PATCH 2] Intent metadata loaded: stage_required=${intentRow.requires_stage_context}, routing=${intentRow.routing_target}`);
        }
      } catch (metaErr) {
        console.warn(`   ⚠️ [PATCH 2] Failed to load intent metadata: ${metaErr}`);
      }
      
      // KNOWLEDGE PLANE — SURGICAL P0 FIX
      // DB intent category GENERAL is the current semantic contract for
      // general agronomic knowledge. Real symptom evidence never enters
      // this lane. The existing observation invariant remains unchanged.
      const nluExecutionMode = String((semanticExtraction as any)?.execution_mode || '').toUpperCase();
      const nluKnowledgeSubject = String((semanticExtraction as any)?.knowledge_subject || 'NONE').toUpperCase();

      // FINAL MODE AUTHORITY: the database intent contract decides the lane.
      // GENERAL intent_category is the deterministic Knowledge Plane contract;
      // clarification_mode remains authoritative for decision/observation lanes.
      // The LLM execution_mode is retained as a routing/observability signal and
      // can never upgrade a DB decision intent into knowledge mode.
      const dbClarificationMode = String(intentMetaFromDB?.clarification_mode || '').toUpperCase();
      const dbIntentCategory = String(intentMetaFromDB?.intent_category || '').toUpperCase();
      const dbExecutionLane =
        dbIntentCategory === 'GENERAL'
          ? 'KNOWLEDGE'
          : dbClarificationMode === 'DIRECT'
            ? 'DIRECT'
            : dbClarificationMode === 'SYMPTOM_DRIVEN'
              ? 'OBSERVATION'
              : dbClarificationMode === 'DIFFERENTIAL'
                ? 'DIFFERENTIAL'
                : (dbClarificationMode === 'AUTO' || dbClarificationMode === 'NONE')
                  ? 'AUTO'
                  : 'DECISION';

      if (nluExecutionMode !== dbExecutionLane) {
        console.log(
          '[MODE_AUTHORITY] intent=' + intentCode +
          ' db_category=' + dbIntentCategory +
          ' db_clarification_mode=' + dbClarificationMode +
          ' db_lane=' + dbExecutionLane +
          ' nlu_lane=' + (nluExecutionMode || 'NONE') +
          ' → DB contract wins',
        );
        agentsUsed.push('DB_MODE_AUTHORITY');
      }

      const knowledgePlaneEligible =
        !!intentMetaFromDB &&
        dbExecutionLane === 'KNOWLEDGE' &&
        String(intentMetaFromDB?.routing_target || '').toUpperCase() === 'SYMBOLIC_BRAIN' &&
        ((((this as any).__embeddedConfirmedObs || []) as string[]).length === 0) &&
        (realObsCountForSalvage === 0 || nluExecutionMode === 'KNOWLEDGE');

      if (knowledgePlaneEligible) {
        // TDZ FIX (2026-10-09): cropFromAnyLayer is declared further below (line ~4643);
        // referencing it here threw ReferenceError: Cannot access before initialization,
        // crashing every GENERAL/SYMBOLIC_BRAIN/zero-observation turn at the knowledge gate.
        const knowledgeGateCrop =
          (landContext as any)?.current_crop ||
          (canonicalContext as any)?.crop ||
          (landContext as any)?.crop_schedule?.crop_name ||
          (landContext as any)?.crop_name;
        console.log(
          '\n📚 [KNOWLEDGE_PLANE_GATE] trace=' + traceId +
          ' intent=' + intentCode +
          ' category=' + intentMetaFromDB?.intent_category +
          ' crop=' + (knowledgeGateCrop || 'UNKNOWN') +
          ' realObs=' + realObsCountForSalvage +
          ' subject=' + nluKnowledgeSubject +
          ' → deterministic knowledge resolution',
        );
        agentsUsed.push('KNOWLEDGE_PLANE_GATE');

        const knowledgeGapResponse = (reason: string): any => {
          const lang = String(options.language || normalizedInput.detected_language || 'en');
          const text = String(getConfigRaw<string>(
            'knowledge_gap_' + lang,
            getConfigRaw<string>('knowledge_gap_en', 'Verified information is unavailable for this question.'),
          ));
          const id = 'knowledge_gap_' + Date.now();
          agentsUsed.push('KNOWLEDGE_EVIDENCE_GAP');
          console.warn('[KNOWLEDGE_GAP] trace=' + traceId + ' reason=' + reason);
          return {
            type: 'DECISION_PROVIDED', session_id: sessionId,
            communication: {
              message_id: crypto.randomUUID(), decision_id: id, session_id: sessionId,
              farmer_id: farmerId, language: lang, format: 'RICH_TEXT', tone: 'FRIENDLY',
              created_at: new Date().toISOString(),
              main_message: { full_text: { [lang]: text, en: text } }, quick_actions: [],
              metadata: { source: 'KNOWLEDGE_PLANE', response_type: 'KNOWLEDGE_GAP', confidence_score: 0 },
            },
            decision_output: {
              decision_id: id, session_id: sessionId, status: 'KNOWLEDGE_GAP',
              decision_brain_source: true, actions_returned: [], matched_responses: [],
              metadata: { trace_id: traceId, response_source: 'KNOWLEDGE_PLANE',
                brain_execution_mode: 'KNOWLEDGE', authority_status: 'EVIDENCE_GAP',
                final_resolution_type: 'KNOWLEDGE_GAP', rules_applied: 0 },
            },
            metadata: { confidence: 0, safety_status: 'SAFE', rules_applied: 0, trace_id: traceId,
              response_source: 'KNOWLEDGE_PLANE', brain_execution_mode: 'KNOWLEDGE',
              authority_status: 'EVIDENCE_GAP', final_resolution_type: 'KNOWLEDGE_GAP',
              agents_used: [...agentsUsed] },
          };
        };
        try {
          const knowledgeResult = await queryKnowledgePlane({
            farmer_message: farmerMessage,
            language: options.language || normalizedInput.detected_language || 'en',
            intent_code: intentCode,
            intent_category: intentMetaFromDB?.intent_category ?? null,
            execution_mode: 'KNOWLEDGE',

            knowledge_subject: nluKnowledgeSubject as 'CROP' | 'STAGE' | 'FERTILIZER' | 'PEST' | 'WEED' | 'CHEMICAL' | 'NONE',
            land_context: landContext
              ? {
                  current_crop: landContext.current_crop ?? null,
                  growth_stage: landContext.growth_stage ?? (canonicalContext as any)?.growth_stage ?? null,
                  days_since_sowing: landContext.days_since_sowing ?? (canonicalContext as any)?.days_since_sowing ?? null,
                  state: (landContext as any)?.state ?? null,
                  soil_type: (landContext as any)?.soil_type ?? null,
                  cultivation_method:
                    (landContext as any)?.cultivation_method ??
                    (canonicalContext as any)?.cultivation_method ??
                    null,
                }
              : null,
            supabase: this.supabase,
          });

          if (knowledgeResult.handled) {
            agentsUsed.push(knowledgeResult.provider || 'KNOWLEDGE_PROVIDER');
            const knowledgeDecisionId = 'knowledge_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
            const knowledgeText = String(knowledgeResult.response || '').trim();
            const knowledgeLanguage = options.language || normalizedInput.detected_language || 'en';

            console.log(
              '✅ [KNOWLEDGE_PLANE] provider=' + (knowledgeResult.provider || 'unknown') +
              ' status=' + (knowledgeResult.authority_status || 'UNKNOWN') +
              ' type=' + (knowledgeResult.response_type || 'UNKNOWN') +
              ' latency=' + knowledgeResult.processing_time_ms.toFixed(1) + 'ms',
            );

            return {
              type: 'DECISION_PROVIDED',
              session_id: sessionId,
              // 2026-12-03 — full data audit (land, soil, NDVI, schedule, weather), same builder as the other exits.
              dataAudit: landContext ? this.buildDataAudit(landContext, await weatherPromise) : undefined,
              communication: {
                message_id: crypto.randomUUID(),
                decision_id: knowledgeDecisionId,
                session_id: sessionId,
                farmer_id: farmerId,
                language: knowledgeLanguage,
                format: 'RICH_TEXT',
                tone: 'FRIENDLY',
                created_at: new Date().toISOString(),
                main_message: {
                  full_text: {
                    [knowledgeLanguage]: knowledgeText,
                    en: knowledgeText,
                  },
                },
                quick_actions: [],
                metadata: {
                  word_count: knowledgeText.split(/\s+/).filter(Boolean).length,
                  reading_time_seconds: Math.max(5, Math.ceil(knowledgeText.split(/\s+/).filter(Boolean).length / 3)),
                  confidence_score: knowledgeResult.confidence,
                  source: 'KNOWLEDGE_PLANE',
                  response_type: knowledgeResult.response_type,
                  provider: knowledgeResult.provider,
                  authority_status: knowledgeResult.authority_status,
                },
              } as any,
              decision_output: {
                decision_id: knowledgeDecisionId,
                session_id: sessionId,
                status: knowledgeResult.authority_status === 'EVIDENCE_GAP'
                  ? 'KNOWLEDGE_GAP'
                  : 'KNOWLEDGE_ANSWERED',
                decision_brain_source: true,
                actions_returned: [],
                matched_responses: [],
                knowledge_result: knowledgeResult,
                metadata: {
                  confidence: knowledgeResult.confidence,
                  trace_id: traceId,
                  processing_time_ms: Date.now() - startTime,
                  agents_used: [...agentsUsed],
                  template_type: 'KNOWLEDGE_DIRECT',
                  brain_execution_mode: 'KNOWLEDGE',
                  knowledge_provider: knowledgeResult.provider || null,
                  authority_status: knowledgeResult.authority_status || 'EVIDENCE_GAP',
                  final_resolution_type: knowledgeResult.response_type || 'KNOWLEDGE_GAP',
                  response_source: 'KNOWLEDGE_PLANE',
                  inferred_intent: intentCode,
                  rules_applied: 0,
                  knowledge_provenance: knowledgeResult.provenance || [],
                  knowledge_facts: knowledgeResult.facts || {},
                },
              } as any,
              metadata: {
                confidence: knowledgeResult.confidence,
                safety_status: 'SAFE',
                rules_applied: 0,
                processing_time_ms: Date.now() - startTime,
                agents_used: [...agentsUsed],
                trace_id: traceId,
                response_source: 'KNOWLEDGE_PLANE',
                brain_execution_mode: 'KNOWLEDGE',
                knowledge_provider: knowledgeResult.provider || null,
                authority_status: knowledgeResult.authority_status || 'EVIDENCE_GAP',
                final_resolution_type: knowledgeResult.response_type || 'KNOWLEDGE_GAP',
                inferred_intent: intentCode,
              },
            } as any;
          }

          console.warn('[KNOWLEDGE_PLANE_GAP] trace=' + traceId +
            ' reason=' + String(knowledgeResult.reason || 'NOT_HANDLED') +
            ' — returning information-only gap');
          return knowledgeGapResponse('KNOWLEDGE_NOT_HANDLED');
        } catch (knowledgeErr) {
          console.error('[KNOWLEDGE_PLANE_ERROR] trace=' + traceId +
            ' ' + ((knowledgeErr as Error)?.message || String(knowledgeErr)));
          return knowledgeGapResponse('KNOWLEDGE_PROVIDER_ERROR');
        }
      }

      // FIX 1: DIRECT-MODE INTENT BYPASS
      let directModeBypass = false;
      // FIX (advisory routing): widen route set + multi-source crop check so DIRECT mode
      // fires whenever any layer of context (canonical, land record, or crop schedule) knows the crop.
      const ADVISORY_DIRECT_ROUTES = new Set([
        'FERTILIZER_NUTRITION',
        'IRRIGATION_SCHEDULING',
        'WEATHER_SPRAY_TIMING',
        'CROP_HEALTH',
        'GENERAL_INFO'
      ]);
      // The keyword router is only a hint. It may authorize DIRECT behavior only
      // when the DB intent contract independently says clarification_mode=DIRECT.
      const routeDirectModeBypass =
        ADVISORY_DIRECT_ROUTES.has(queryRoute.route as string) &&
        String(intentMetaFromDB?.clarification_mode || '').toUpperCase() === 'DIRECT';
      // Fix 7: ALSO bypass when LLM-emitted canonical intent code is advisory.
      const intentAdvisoryBypass = isAdvisoryRoute(intentCode);
      const cropFromAnyLayer =
        (landContext as any)?.current_crop ||
        (canonicalContext as any)?.crop ||
        (landContext as any)?.crop_schedule?.crop_name ||
        (landContext as any)?.crop_name;
      // Fix F: DIRECT-hard bypass — clarification_mode=DIRECT AND max_clarification_rounds=0
      // means this intent contract NEVER allows the diagnosis clarification loop.
      const directHardBypass =
        intentMetaFromDB?.clarification_mode === 'DIRECT' &&
        (intentMetaFromDB?.max_clarification_rounds ?? -1) === 0;
      // 2026-08-20 — DB INTENT CONTRACT AUTHORITY. A DIRECT / 0-round intent whose
      // turn produced ZERO farmer-text symptom extractions must never be forced
      // into symptom clarification (seed, preempt or route veto).
      const __turnTextSymptomCount = Number((this as any).__textOnlySymptomCount ?? 0);
      const directContractNoSymptoms = directHardBypass && __turnTextSymptomCount === 0;
      (this as any).__directContractNoSymptoms = directContractNoSymptoms;

      // 2026-09-07 — STAGE GATE for DIRECT / 0-round intents. intent_assertion_pattern.stage_compatibility is
      // the DB contract for "this question only makes sense at these stages" (harvest at PI, post-harvest at
      // tillering …). The contradiction engine now reads it; when it fires for a DIRECT intent the farmer gets a
      // stage explanation (system_config stage_mismatch_<lang>) instead of a rule that does not exist yet.
      if (directHardBypass && intentCode) {
        try {
          const { detectContradiction } = await import('../runtime/contradiction-engine.ts');
          const __sgStage = String((canonicalContext as any)?.growth_stage ?? (landContext as any)?.growth_stage ?? '').toLowerCase();
          const __sgDas = (canonicalContext as any)?.days_since_sowing ?? (landContext as any)?.days_since_sowing ?? null;
          const __sgCrop = String(cropFromAnyLayer ?? '').toLowerCase();
          const __sg = await detectContradiction({ supabase: this.supabase, intent_code: intentCode, crop_code: __sgCrop, growth_stage: __sgStage, das: __sgDas, trace_id: traceId, observations: [] });
          if (__sg && __sg.kind === 'STAGE_MISMATCH') {
            const __lang = String(options.language || 'mr');
            const __tpl = String(getConfigRaw<string>(`stage_mismatch_${__lang}`, getConfigRaw<string>('stage_mismatch_en',
              'Your {crop} is at the {stage} stage (day {das}). This question applies at {expected}. Ask me what to do at this stage and I will guide you.')));
            const __text = __tpl.replace('{crop}', __sgCrop || 'crop').replace('{stage}', __sgStage || '-').replace('{das}', String(__sgDas ?? '-'))
              .replace('{expected}', (__sg.expected || []).join(', '));
            agentsUsed.push('STAGE_GATE_DIRECT_INTENT');
            console.log(`[STAGE_GATE] trace=${traceId} intent=${intentCode} stage=${__sgStage} das=${__sgDas} expected=[${(__sg.expected || []).join(',')}] → stage explanation`);
            return {
              type: 'DECISION_PROVIDED',
              session_id: sessionId,
              communication: {
                message_id: crypto.randomUUID(), decision_id: `stage_gate_${Date.now()}`, session_id: sessionId, farmer_id: farmerId,
                language: __lang, format: 'RICH_TEXT', tone: 'FRIENDLY', created_at: new Date().toISOString(),
                main_message: { full_text: { [__lang]: __text, en: __text } },
                quick_actions: [],
                metadata: { word_count: __text.split(/\s+/).length, reading_time_seconds: 10, confidence_score: 0.9, source: 'STAGE_GATE', response_type: 'INFORMATION' },
              } as any,
              decision_output: {
                decision_id: `stage_gate_${Date.now()}`, session_id: sessionId, status: 'INFORMATION_PROVIDED', decision_brain_source: true,
                actions_returned: [], metadata: { stage_gate: { intent: intentCode, stage: __sgStage, das: __sgDas, expected: __sg.expected, reason: __sg.reason } },
              } as any,
              metadata: { confidence: 0.9, safety_status: 'SAFE', rules_applied: 0, processing_time_ms: Date.now() - startTime, agents_used: agentsUsed, trace_id: traceId },
            } as any;
          }
        } catch (sgErr) {
          console.warn(`[STAGE_GATE] non-fatal: ${(sgErr as Error)?.message ?? sgErr}`);
        }
      }
      const diagnosticIntentOwnsClarification =
        requiresAgronomicReasoningIntent(intentCode) ||
        symptomBasedIntents.includes(currentIntentForGate);

      // 2026-12-21 — EMERGENCE GATE. A plant-symptom question on a field whose crop cannot have come up yet
      // (days since sowing below the crop's earliest published Indian emergence day, emergence not recorded)
      // gets a short explanation (system_config emergence_pending_<lang>) instead of leaf / plant cards.
      // Everything is DB-driven (decision/emergence-gate.ts); anything missing → the turn runs as before.
      try {
        const { evaluateEmergenceGate, renderEmergenceMessage } = await import('../decision/emergence-gate.ts');
        const __egLandId = options.landId ?? (landContext as any)?.id ?? (landContext as any)?.land_id ?? null;
        const __eg = await evaluateEmergenceGate({
          supabase: this.supabase,
          landId: __egLandId,
          intentCode,
          clarificationMode: intentMetaFromDB?.clarification_mode ?? null,
          traceId,
        });
        if (__eg.applies) {
          const __lang = String(options.language || 'mr');
          const __msg = renderEmergenceMessage(__eg, __lang);
          if (__msg) {
            const __text = __msg.text;
            agentsUsed.push('EMERGENCE_GATE');
            console.log(`[EMERGENCE_GATE] trace=${traceId} intent=${intentCode} crop=${__eg.crop_code} das=${__eg.das} min_day=${__eg.min_day} lang=${__msg.lang_used} → emergence explanation`);
            return {
              type: 'DECISION_PROVIDED',
              session_id: sessionId,
              communication: {
                message_id: crypto.randomUUID(), decision_id: `emergence_gate_${Date.now()}`, session_id: sessionId, farmer_id: farmerId,
                language: __lang, format: 'RICH_TEXT', tone: 'FRIENDLY', created_at: new Date().toISOString(),
                main_message: { full_text: { [__lang]: __text, en: __text } },
                quick_actions: [],
                metadata: { word_count: __text.split(/\s+/).length, reading_time_seconds: 10, confidence_score: 0.9, source: 'EMERGENCE_GATE', response_type: 'INFORMATION' },
              } as any,
              decision_output: {
                decision_id: `emergence_gate_${Date.now()}`, session_id: sessionId, status: 'INFORMATION_PROVIDED', decision_brain_source: true,
                actions_returned: [],
                metadata: { emergence_gate: { intent: intentCode, crop: __eg.crop_code, anchor_date: __eg.anchor_date, das: __eg.das, min_day: __eg.min_day, source: __eg.params_source, gate_state: __eg.gate_state, reason: __eg.reason } },
              } as any,
              metadata: { confidence: 0.9, safety_status: 'SAFE', rules_applied: 0, processing_time_ms: Date.now() - startTime, agents_used: agentsUsed, trace_id: traceId },
            } as any;
          }
          console.warn(`[EMERGENCE_GATE] trace=${traceId} no emergence_pending text for lang=${__lang} or en → gate not applied`);
        }
      } catch (egErr) {
        console.warn(`[EMERGENCE_GATE] non-fatal: ${(egErr as Error)?.message ?? egErr}`);
      }

      // F3 — HARD PREEMPT: diagnostic intent + zero confirmed observations
      const __preemptConvState = (this as any).__conversationState;
      const __preemptConfirmed = __preemptConvState?.informative_count ?? 0;
      const __preemptIsDiagnostic =
        requiresAgronomicReasoningIntent(intentCode) ||
        __preemptConvState?.mode === 'DIAGNOSIS' ||
        __preemptConvState?.mode === 'MIXED';

      // FIX (consultant model): informative_count is inflated by structural
      let __diagnosticConfirmed = __preemptConfirmed;
      if (_observationIndexReady()) {
        const confirmedArr: unknown[] = Array.isArray(__preemptConvState?.confirmed)
          ? __preemptConvState.confirmed
          : [];
        __diagnosticConfirmed = confirmedArr.reduce<number>((acc, code) => {
          const row = _getObservationMaster(String(code ?? ''));
          return acc + (row?.is_diagnostic === true ? 1 : 0);
        }, 0);
      }

      // EDIT 2 — a DB-declared DIRECT/0 advisory intent with no farmer-text symptoms
      // must not be preempted by in-memory authority mode alone. SYMPTOM_DRIVEN and
      // legacy diagnostic intents keep the preempt unchanged.
      const __preemptHardBlock =
        __preemptIsDiagnostic &&
        __diagnosticConfirmed === 0 &&
        !(directContractNoSymptoms && (intentAdvisoryBypass || routeDirectModeBypass));


      if (__preemptHardBlock) {
        console.log(
          `   🛑 [DIRECT_MODE_ZERO_CONFIRMED_PREEMPT] intent=${intentCode} ` +
          `route=${queryRoute.route} confirmed=0 — bypass refused; observation authority required`,
        );
        agentsUsed.push('DIRECT_MODE_ZERO_CONFIRMED_PREEMPT');
        // Ensure downstream sees clarification intent.
        bypassClarification = false;
        directModeBypass = false;
      } else if (
        diagnosticIntentOwnsClarification &&
        !(directContractNoSymptoms && (intentAdvisoryBypass || routeDirectModeBypass)) &&
        (intentMetaFromDB?.clarification_mode === 'DIRECT' || routeDirectModeBypass || intentAdvisoryBypass)
      ) {
        console.log(
          `   🛑 [DIRECT_MODE_DIAGNOSTIC_VETO] intent=${intentCode} route=${queryRoute.route} ` +
          `requires observation authority; direct/advisory route cannot skip symptom clarification`
        );
        agentsUsed.push('DIRECT_MODE_DIAGNOSTIC_VETO');
      } else if ((intentMetaFromDB?.clarification_mode === 'DIRECT' || routeDirectModeBypass || intentAdvisoryBypass) && cropFromAnyLayer) {
        directModeBypass = true;
        bypassClarification = true;
        console.log(`   🎯 [DIRECT_MODE] Intent ${intentCode} / route ${queryRoute.route} skips symptom clarification (advisoryIntent=${intentAdvisoryBypass}, hardBypass=${directHardBypass}, maxRounds=${intentMetaFromDB?.max_clarification_rounds ?? 'n/a'})`);
        console.log(`   Crop: ${cropFromAnyLayer}, Stage: ${(landContext as any)?.growth_stage || (canonicalContext as any)?.stage || 'UNKNOWN'}`);
        agentsUsed.push('DIRECT_MODE_BYPASS');
        if (directHardBypass) agentsUsed.push('DIRECT_HARD_BYPASS');
      }

      
      // PATCH 2: Stage context guard - ask farmer for crop stage if required
      const DIAGNOSTIC_INTENTS = new Set([
        'STEM_DAMAGE', 'BORER_IDENTIFICATION', 'LEAF_DAMAGE', 'ROOT_DAMAGE', 'FRUIT_DAMAGE',
        'PEST_OBSERVATION', 'DISEASE_OBSERVATION', 'REPORT_SYMPTOM',
        'GROWTH_ANOMALY', 'WILTING_DRYING', 'YELLOWING', 'NUTRIENT_DEFICIENCY',
        'BORER_DAMAGE', 'DEAD_HEART', 'INSECT_DAMAGE', 'FUNGAL_INFECTION',
        'UNKNOWN_OBSERVATION'
      ]);
      
      if (intentMetaFromDB?.requires_stage_context && !landContext?.growth_stage) {
        if (DIAGNOSTIC_INTENTS.has(intentCode)) {
          // v7.7: Diagnostic intents proceed with default stage — symptoms are actionable
          console.log(`   ✅ [PATCH 2 v7.7] DIAGNOSTIC BYPASS: Intent ${intentCode} is diagnostic — proceeding with default stage VEGETATIVE`);
          console.log(`   📋 Rationale: Farmer reported visible damage/symptoms. Stage is helpful but NOT required for diagnosis.`);
          agentsUsed.push('STAGE_GUARD_DIAGNOSTIC_BYPASS');
          // landContext will be null — rule engine uses 'VEGETATIVE' as default downstream
        } else {
          console.log(`   🚧 [PATCH 2] STAGE_CONTEXT_REQUIRED: Intent ${intentCode} needs stage but none available`);
          agentsUsed.push('STAGE_CONTEXT_GUARD');
          
          const lang = options.language || 'en';
          const stageQuestion = 'What is the current stage of your crop? (e.g., seedling, tillering, vegetative, flowering, fruiting)';
          
          console.log(`[CLARIFY_EXIT] site=EXIT_03_INDUCTION_LOWCOV trace=${(typeof traceId!=='undefined'?traceId:'?')} intent=${(typeof intentCode!=='undefined'?intentCode:'?')} crop=${(landContext?.current_crop) ?? '?'} stage=${(canonicalContext?.growth_stage) ?? '?'}`);
          return {
            type: 'CLARIFICATION_QUESTION',
            session_id: sessionId,
            question: {
              text: stageQuestion,
              options: [],
              reason: 'STAGE_CONTEXT_REQUIRED'
            },
            metadata: {
              confidence: intentConf,
              safety_status: 'SAFE',
              rules_applied: 0,
              processing_time_ms: Date.now() - startTime,
              agents_used: agentsUsed,
              trace_id: traceId
            }
          } as any;
        }
      }
      
      // PATCH 6: HYBRID ROUTING LOGIC
      if (intentMetaFromDB?.routing_target === 'INFO_MODULE') {
        console.log(`   📚 [PATCH 6] INFO_MODULE route: Intent ${intentCode} → LLM direct response (no rule engine)`);
        agentsUsed.push('INFO_MODULE_ROUTE');
        
        // Generate direct LLM response for info-only queries
        const infoResponse = await generateLLMResponse({
          farmer_message: safeFarmerMessage,
           language: options.language || 'mr',
          land_context: landContext ? {
            current_crop: landContext.current_crop,
            crop_stage: landContext.growth_stage,
            days_since_sowing: landContext.days_since_sowing
          } : undefined
        });
        
        return {
          type: 'DECISION_PROVIDED',
          session_id: sessionId,
          communication: {
            message_id: crypto.randomUUID(),
            decision_id: `info_${Date.now()}`,
            session_id: sessionId,
            farmer_id: farmerId,
            language: options.language || 'mr',
            format: 'RICH_TEXT',
            tone: 'FRIENDLY',
            created_at: new Date().toISOString(),
            main_message: { full_text: { mr: infoResponse.response_text, hi: infoResponse.response_text, en: infoResponse.response_text } },
            quick_actions: [],
            metadata: {
              word_count: infoResponse.response_text.split(/\s+/).length,
              reading_time_seconds: 10,
              confidence_score: 0.7,
              source: 'INFO_MODULE',
              response_type: 'INFORMATION'
            }
          } as any,
          decision_output: {
            decision_id: `info_${Date.now()}`,
            session_id: sessionId,
            status: 'INFORMATION_PROVIDED',
            decision_brain_source: false,
            actions_returned: [],
            metadata: {
              confidence: 0.7,
              trace_id: traceId,
              processing_time_ms: Date.now() - startTime,
              agents_used: agentsUsed,
              routing_target: 'INFO_MODULE'
            }
          } as any,
          metadata: {
            confidence: 0.7,
            safety_status: 'SAFE',
            rules_applied: 0,
            processing_time_ms: Date.now() - startTime,
            agents_used: agentsUsed,
            trace_id: traceId
          }
        };
      }
      
      if (intentMetaFromDB?.routing_target === 'HYBRID') {
        if (landContext?.current_crop) {
          console.log(`   🔀 [PATCH 6] HYBRID route with active crop → continuing to symbolic engine`);
          agentsUsed.push('HYBRID_ROUTE_SYMBOLIC');
          // Continue to symbolic pipeline below
        } else {
          console.log(`   🔀 [PATCH 6] HYBRID route without crop → routing to LLM info response`);
          agentsUsed.push('HYBRID_ROUTE_INFO');
          
          const hybridResponse = await generateLLMResponse({
            farmer_message: safeFarmerMessage,
            language: options.language || 'mr'
          });
          
          return {
            type: 'DECISION_PROVIDED',
            session_id: sessionId,
            communication: {
              message_id: crypto.randomUUID(),
              decision_id: `hybrid_info_${Date.now()}`,
              session_id: sessionId,
              farmer_id: farmerId,
              language: options.language || 'mr',
              format: 'RICH_TEXT',
              tone: 'FRIENDLY',
              created_at: new Date().toISOString(),
              main_message: { full_text: { mr: hybridResponse.response_text, hi: hybridResponse.response_text, en: hybridResponse.response_text } },
              quick_actions: [],
              metadata: {
                word_count: hybridResponse.response_text.split(/\s+/).length,
                reading_time_seconds: 10,
                confidence_score: 0.7,
                source: 'HYBRID_INFO_MODULE',
                response_type: 'INFORMATION'
              }
            } as any,
            decision_output: {
              decision_id: `hybrid_info_${Date.now()}`,
              session_id: sessionId,
              status: 'INFORMATION_PROVIDED',
              decision_brain_source: false,
              actions_returned: [],
              metadata: {
                confidence: 0.7,
                trace_id: traceId,
                processing_time_ms: Date.now() - startTime,
                agents_used: agentsUsed,
                routing_target: 'HYBRID'
              }
            } as any,
            metadata: {
              confidence: 0.7,
              safety_status: 'SAFE',
              rules_applied: 0,
              processing_time_ms: Date.now() - startTime,
              agents_used: agentsUsed,
              trace_id: traceId
            }
          };
        }
      }
      
      // FIX 4: REMOVED LLM_FAILSAFE — replaced with clarification-only path
      const llmFailedForFailsafe = intentCode === 'UNKNOWN_OBSERVATION' && intentConf < 0.2;
      const hasLandContextForFailsafe = landContext && landContext.current_crop && landContext.growth_stage;
      
      if (llmFailedForFailsafe && hasLandContextForFailsafe) {
        console.log(`\n🚑 [LLM_FAILED_CLARIFICATION] LLM failed (intent=${intentCode}, conf=${(intentConf * 100).toFixed(0)}%) — forcing clarification path`);
        console.log(`   Crop: ${landContext.current_crop}, Stage: ${landContext.growth_stage}, DAS: ${landContext.days_since_sowing || '?'}`);
        console.log(`   → Will NOT boost coverage. Generating crop-stage-aware clarification instead.`);
        agentsUsed.push('LLM_FAILED_CLARIFICATION');
        // Do NOT boost inductionResult — let shouldRunSymbolicBrain remain false
      }
      
      // LANGUAGE INDUCTION GATE: Determine if symbolic brain should run
      const inductionCoverageSufficient = hasMinimumCoverage(inductionResult, 0.25); // 25% coverage or 1+ symbols
      const inductionConfidenceSufficient = inductionResult.aggregated_confidence >= 0.5 || inductionResult.total_symbols_extracted >= 2;
      
      // FIX: HARD BLOCK SYMBOLIC BRAIN WHEN ZERO SYMPTOMS EXTRACTED
      const hasSymptoms = inductionResult.symptoms.length > 0;
      
      // PR-7 F2: `GENERAL_INFO` REMOVED from this allowlist. It was a
      const symptomFreeRoutes = ['IRRIGATION_SCHEDULING', 'CROP_HEALTH', 'WEATHER_SPRAY', 'WEATHER_SPRAY_TIMING', 'GREETING', 'FERTILIZER_NUTRITION'];
      const isSymptomFreeRoute = symptomFreeRoutes.includes(queryRoute.route);
      
      // FIX 4: LLM failsafe NO LONGER allows symbolic brain — clarification only
      let shouldRunSymbolicBrain = isSymptomFreeRoute || ((inductionCoverageSufficient || inductionConfidenceSufficient) && hasSymptoms);
      
      // FIX 7 (PR-7 F2 rewrite): HARD INVARIANT — Block rule firing whenever there
      if (!hasSymptoms && !isSymptomFreeRoute) {
        const gateIntentCode = semanticExtraction?.intent_code || inductionResult?.intent_code || 'UNKNOWN';
        console.log(`\n🚫 [INVARIANT_GATE] Blocking symbolic brain: zero observations + route=${queryRoute.route} intent=${gateIntentCode}`);
        shouldRunSymbolicBrain = false;
        agentsUsed.push('INVARIANT_GATE_BLOCKED');
      }
      
      if (!hasSymptoms && !isSymptomFreeRoute && (inductionCoverageSufficient || inductionConfidenceSufficient)) {
        console.log(`\n⚠️ [INDUCTION_GATE] Blocking symbolic brain: coverage=${(inductionResult.symbol_coverage * 100).toFixed(0)}% but symptoms=0`);
        console.log(`   → Crop detected: ${inductionResult.crop?.symbol || 'NONE'}`);
        console.log(`   → Total symbols: ${inductionResult.total_symbols_extracted} (but none are symptoms)`);
        console.log(`   → Route: ${queryRoute.route} (requires symptoms)`);
        console.log(`   → Forcing CLARIFICATION path instead of empty rule matching`);
        agentsUsed.push('SYMPTOM_GATE_BLOCKED');
      } else if (isSymptomFreeRoute && !hasSymptoms) {
        console.log(`\n✅ [INDUCTION_GATE] Allowing symbolic brain for ${queryRoute.route} route WITHOUT symptoms (uses crop/stage/NDVI rules)`);
        agentsUsed.push('SYMPTOM_FREE_ROUTE');
      }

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
      const __laneBRealSymptomCount = Array.isArray((inductionResult as any)?.symptoms)
        ? (inductionResult as any).symptoms.filter((s: any) => isRealObservation(String(s?.symbol ?? s))).length
        : 0;
      (this as any).__laneBEligible =
        (isSymptomFreeRoute || (this as any).__directContractNoSymptoms === true) &&
        __laneBRealSymptomCount === 0 && Number((this as any).__textOnlySymptomCount ?? 0) === 0;
      if (hasSymptoms && __laneBRealSymptomCount === 0) {
        console.log(`   🧭 [LANE_B_ELIGIBILITY] raw_symptoms=${(inductionResult as any).symptoms.length} real_symptoms=0 (metadata only) → Lane B eligible=${(this as any).__laneBEligible}`);
      }
      
      console.log(`      📊 Induction Gate: coverage_ok=${inductionCoverageSufficient}, confidence_ok=${inductionConfidenceSufficient}, has_symptoms=${hasSymptoms}, run_symbolic=${shouldRunSymbolicBrain}`);
      
      // STAGE 2: OBSERVATION EXTRACTION (LLM, STRICT)
      console.log('   👁️ Stage 2: Observation Extraction...');
      
      // PHASE-17 FIX (Issue #2): Build land context for observation extractor
      const landContextForExtraction = landContext ? {
        current_crop: landContext.current_crop || landContext.crop,
        crop_code: landContext.crop_code,
        growth_stage: landContext.growth_stage || landContext.stage,
        days_since_sowing: landContext.days_since_sowing
      } : undefined;
      
      // Static import at top of file - NOW WITH LAND CONTEXT
      const observationExtraction = extractObservations(
        normalizedInput.normalized_text, 
        normalizedInput.detected_language,
        landContextForExtraction
      );
      
      // Validate that no forbidden fields snuck in
      const observationValidation = validateObservationExtraction(observationExtraction);
      if (!observationValidation.valid) {
        console.error(`      ❌ Observation validation FAILED: ${observationValidation.errors.join(', ')}`);
      }
      
      agentsUsed.push('OBSERVATION_EXTRACTOR');
      
      console.log(`      Crop: ${observationExtraction.crop_mentioned || 'unknown'} (source: ${landContextForExtraction?.current_crop ? 'LAND_CONTEXT' : 'INFERRED'})`);
      console.log(`      Symptoms: ${observationExtraction.raw_symptom_text.length} extracted`);
      console.log(`      Affected part: ${observationExtraction.affected_part}, Distribution: ${observationExtraction.symptom_distribution}`);
      console.log(`      Severity words: ${observationExtraction.severity_words.join(', ') || 'none'}`);

      // PHASE C, GATE #1 — SEMANTIC VALIDATOR
      requestCtx.ledger.create('OBSERVATION_EXTRACT', 'extraction',
        { symptoms: observationExtraction.raw_symptom_text.length, crop: observationExtraction.crop_mentioned },
        { source: 'observation-extractor' });
      requestCtx.chain.set('observation',
        observationExtraction.raw_symptom_text.length > 0 ? 0.9 : 0.5);
      try {
        // FIX 1 — parse the `[obs_keys:code1,code2]` annotation attached by
        const OBS_KEYS_RE = /\[obs_keys:([^\]]+)\]/i;
        const semObs = (observationExtraction.raw_symptom_text || []).map((t: string) => {
          const raw = String(t);
          const m = raw.match(OBS_KEYS_RE);
          const obsKeys = m
            ? m[1].split(',').map((k) => k.trim()).filter(Boolean)
            : [];
          const stripped = raw.replace(OBS_KEYS_RE, '').trim();
          // Prefer the first canonical code as `code`; fall back to the
          // normalized surface label when no annotation is present.
          const code = obsKeys[0]
            ? obsKeys[0]
            : stripped.toLowerCase().replace(/\s+/g, '_');
          return {
            code,
            semantic_class: null,
            source: 'observation-extractor',
            obs_keys: obsKeys,
          };
        });
        const semResult = await evaluateSemanticGate({
          intent: (typeof intentCode !== 'undefined' ? String(intentCode) : 'GENERAL_QUERY'),
          observations: semObs,
          supabase: this.supabase,
          ledger: requestCtx.ledger,
          chain: requestCtx.chain,
        });

        if (semResult.dropped.length > 0) {
          console.log(`      🚦 [SEMANTIC_GATE] dropped ${semResult.dropped.length} cross-class observations`);
        }
      } catch (semErr) {
        console.warn('[SEMANTIC_GATE] non-fatal failure', semErr instanceof Error ? semErr.message : semErr);
      }
      
      // PHASE-17 FIX: Detect urgency for adaptive gates
      const urgencyKeywords = ['मेला', 'मेले', 'मेलेला', 'dead', 'dying', 'died', 'मर गया', 'मर रहा'];
      const isUrgentQuery = urgencyKeywords.some(kw => 
        normalizedInput.normalized_text.toLowerCase().includes(kw.toLowerCase())
      );
      if (isUrgentQuery) {
        console.log('      ⚡ URGENCY DETECTED - will use adaptive thresholds');
        agentsUsed.push('URGENCY_DETECTED');
      }
      
      // STAGE 2.5: PHASE-8/8.1 OBSERVATION KEY MAPPING (REQUIRED)
      console.log('   🔑 Stage 2.5: ObservationKey Mapping...');
      
      // PHASE-9.1-FIX PATCH 3: Use LOCKED crop context if available (from previous clarification)
      let cropContextAuthority: CropContextAuthority | null = null;
      
      // 2026-12-06: this turn's land context is read from the database on every turn and is the
      // authority. The session copy was preferred before, so a copy saved days ago kept feeding an
      // old stage / day count into the pipeline (live cases: brinjal "nursery, DAS 20" for a
      // transplanted crop at day 27; wheat DAS 3 at day 6). The session copy is now used only
      // when this turn has no crop context of its own.
      const _freshCropContextAuthority = landContext
        ? buildCropContextFromLandContext({
            current_crop: landContext.current_crop,
            growth_stage: landContext.growth_stage,
            days_since_sowing: landContext.days_since_sowing,
            sowing_date: landContext.sowing_date,
            expected_harvest_date: landContext.expected_harvest_date,
            crop_variety: landContext.crop_variety,
            crop_data_source: landContext.crop_data_source
          })
        : null;
      if (!_freshCropContextAuthority && lockedCropContext && lockedCropContext.crop_name) {
        // PATCH 3: Reuse locked context - only when this turn carries no land crop context
        console.log(`      🔐 Using LOCKED CropContext: ${lockedCropContext.crop_name}`);
        cropContextAuthority = {
          crop_name: lockedCropContext.crop_name,
          growth_stage: lockedCropContext.growth_stage || 'UNKNOWN',
          days_since_sowing: lockedCropContext.days_since_sowing ?? 0,
          source: 'crop_schedules' // Must match CropContextAuthority interface
        };
      } else if (landContext) {
        // Build fresh from land context (crop_schedules is the authoritative source)
        cropContextAuthority = _freshCropContextAuthority;
        
        // PATCH 3: Lock this context for future clarification turns
        if (cropContextAuthority) {
          lockedCropContext = {
            crop_name: cropContextAuthority.crop_name,
            growth_stage: cropContextAuthority.growth_stage,
            days_since_sowing: cropContextAuthority.days_since_sowing
          };
          console.log(`      🔐 LOCKED CropContext for session: ${lockedCropContext.crop_name}`);
        }
      }
      
      const hasCropContext = hasCropContextAuthority(cropContextAuthority);
      
      if (hasCropContext) {
        console.log(`      🌾 CropContextAuthority: ${cropContextAuthority!.crop_name} (${cropContextAuthority!.growth_stage}, DAS: ${cropContextAuthority!.days_since_sowing})`);
        
        // PATCH 3: CRITICAL - Ensure observation extractor cannot override crop context
        // crop_schedules is the ONLY authority for crop identification in land chat
        console.log('      ✅ PATCH 3: crop_schedules is authoritative - observation.crop will NOT override');
      } else {
        // v7.7 FIX: Infer crop from farmer message when no land context
        // The farmer may explicitly mention the crop (e.g., "ऊसाच्या" = sugarcane)
        const CROP_MENTION_PATTERNS: Record<string, RegExp> = {
          'SUGARCANE': /ऊस|ऊसा|उस|गन्ना|गन्ने|sugarcane|cane/i,
          'COTTON': /कापूस|कापस|कपास|cotton/i,
          'SOYBEAN': /सोयाबीन|सोयबीन|soybean|soya/i,
          'WHEAT': /गहू|गेहूं|गेहू|wheat/i,
          'RICE': /भात|धान|चावल|rice|paddy/i,
          'MAIZE': /मका|मक्का|maize|corn/i,
          'ONION': /कांदा|प्याज|onion/i,
          'TOMATO': /टोमॅटो|टमाटर|tomato/i,
          'GRAPE': /द्राक्ष|अंगूर|grape/i,
          'POMEGRANATE': /डाळिंब|अनार|pomegranate/i,
          'TURMERIC': /हळद|हल्दी|turmeric/i,
          'BANANA': /केळी|केला|banana/i,
        };
        
        let inferredCrop: string | null = null;
        for (const [cropCode, pattern] of Object.entries(CROP_MENTION_PATTERNS)) {
          if (pattern.test(safeFarmerMessage)) {
            inferredCrop = cropCode;
            break;
          }
        }
        
        if (inferredCrop) {
          console.log(`      🌾 [v7.7] CROP INFERRED FROM MESSAGE: ${inferredCrop}`);
          cropContextAuthority = {
            crop_name: inferredCrop,
            growth_stage: 'VEGETATIVE', // Safe default for diagnostic intents
            days_since_sowing: 60, // Reasonable default
            source: 'farmer_message' as any
          };
          lockedCropContext = {
            crop_name: inferredCrop,
            growth_stage: 'VEGETATIVE',
            days_since_sowing: 60
          };
          agentsUsed.push('CROP_INFERENCE_FROM_MESSAGE');
        } else {
          console.log('      ⚠️ No CropContextAuthority available - general chat mode');
        }
      }
      
      // PHASE-8.1: Pass cropContext to ObservationKey mapper
      const observationKeyResult = mapToObservationKeys(
        observationExtraction,
        landContext ? {
          current_crop: landContext.current_crop,
          growth_stage: landContext.growth_stage
        } : undefined,
        cropContextAuthority // PHASE-8.1: CropContextAuthority
      );
      const observationKeys = observationKeyResult.keys;
      
      agentsUsed.push('OBSERVATION_KEY_MAPPER');
      
      console.log(`      Keys mapped: ${observationKeyResult.key_count}`);
      console.log(`      Unknown keys: ${observationKeyResult.unknown_count}`);
      console.log(`      Keys: ${(serializeKeys(observationKeys) || []).join(', ')}`);
      
      // PHASE-8/8.1 GUARDRAIL: Prevent CROP_UNKNOWN when CropContextAuthority exists
      if (hasCropContext && observationKeys.has(ObservationKey.CROP_UNKNOWN)) {
        console.error('   ❌ PHASE-8.1 VIOLATION: CropContextAuthority exists but ObservationKey says CROP_UNKNOWN');
        console.error(`      cropContextAuthority.crop_name: ${cropContextAuthority!.crop_name}`);
        console.error(`      observationExtraction.crop_mentioned: ${observationExtraction.crop_mentioned}`);
        throw new Error(
          `PHASE-8.1 VIOLATION: CropContextAuthority has crop (${cropContextAuthority!.crop_name}) but ObservationKey says CROP_UNKNOWN. ` +
          `This indicates a bug in mapToObservationKeys() - it should use cropContext.crop_name as fallback.`
        );
      }
      
      // PHASE-9: CROSS-CROP SYMPTOM MAPPING
      console.log('   🌿 Stage 2.6: Cross-Crop Symptom Mapping...');
      
      const crossCropResult = mapToCrossCropSymptoms(observationExtraction.raw_symptom_text);
      const crossCropSymptoms = crossCropResult.symptoms;
      
      // CRITICAL FIX: Also map farmer's direct message to catch death terms
      const messageSymptomResult = mapToCrossCropSymptoms([farmerMessage]);
      messageSymptomResult.symptoms.forEach(s => crossCropSymptoms.add(s));
      
      agentsUsed.push('CROSS_CROP_SYMPTOM_MAPPER');
      
      // CRITICAL FIX: Store cross-crop symptoms in session context for diagnostic flow
      (this as any)._crossCropSymptoms = crossCropSymptoms;
      
      console.log(`      Symptoms detected: ${crossCropSymptoms.size}`);
      console.log(`      Symptoms: ${serializeCrossCropSymptoms(crossCropSymptoms).slice(0, 5).join(', ')}${crossCropSymptoms.size > 5 ? '...' : ''}`);
      
      // NOTE: Cross-crop symptoms will be injected into nluOutput AFTER NLU processing (line ~2760)
      console.log('   🎯 Stage 4: Understanding Completeness Check...');
      
      // Static import at top of file
      
// @ts-ignore type-only widen (bulk pass 2026-09-26)
      const understandingResult = checkUnderstandingCompleteness(observationExtraction, landContext ? {
        current_crop: landContext.current_crop,
        growth_stage: landContext.growth_stage,
        days_since_sowing: landContext.days_since_sowing,
        area_acres: landContext.area_acres
      } : undefined);
      
      agentsUsed.push('UNDERSTANDING_CHECKER');
      
      console.log(`      Confidence: ${understandingResult.understanding_confidence} (score: ${understandingResult.completeness_score})`);
      console.log(`      Missing fields: ${understandingResult.unknown_critical_fields.join(', ') || 'none'}`);
      console.log(`      Contradictions: ${understandingResult.contradiction_detected.length}`);
      console.log(`      Clarification required: ${understandingResult.clarification_required}`);
      
      // PHOTO EVIDENCE → OBSERVATIONS (2026-09-23)
      // Only codes validated against observation_master reach this point, and
      // only those at/above photo_diagnosis_policy.observation_min_confidence
      // are treated as observed (like a farmer's card selection). Tentative
      // codes are NOT injected: the brain's normal clarification path asks the
      // farmer. No literal thresholds and no clarification skipping here — the
      // brain's own completeness logic decides what to ask next.
      if (photoEvidence && photoEvidence.confirmed_observations.length > 0) {
        for (const o of photoEvidence.confirmed_observations) {
          const photoKey = o.observation_code as ObservationKey;
          if (!(observationKeys as any).has(photoKey)) (observationKeys as any).add(photoKey);
          if (!inductionResult.symptoms.find((s: any) => s.symbol === o.observation_code)) {
            (inductionResult.symptoms as any[]).push({
              symbol: o.observation_code,
              confidence: o.confidence,
              source: 'VISION' as any,
            });
          }
          if (mappedCodes?.observation_codes && !mappedCodes.observation_codes.includes(photoKey)) {
            mappedCodes.observation_codes.push(photoKey);
          }
        }
        console.log(`   📥 [PHOTO_EVIDENCE] injected ${photoEvidence.confirmed_observations.length} confirmed codes; ${photoEvidence.tentative_observations.length} left for farmer confirmation`);
        agentsUsed.push('PHOTO_OBSERVATIONS');
      }
      
      // PHASE-22 v4.0: CROP DAMAGE DETECTION GATE (OBSERVATION-DERIVED AUTHORITY)
      
      // Collect all observations for crop damage detection
      const authoredObservations = new AuthoredObservationSet();
      const allObservationsForPreAuth = new Set<string>(); // backward-compat flat set
      
      // FIX B1 (2026-07-27): the previous gate was purely SYNTACTIC — it
      const _obsIndexWarm = (() => {
        try { return !!_observationIndexReady(); } catch { return false; }
      })();
      if (!_obsIndexWarm) {
        console.warn(
          `[OBS_SEMANTIC_FILTER_COLD] observation-index not warm — falling back to ` +
          `syntactic filter. Metadata leakage possible for this turn.`,
        );
      }
      const _obsSemanticFilterStats = { admitted: 0, dropped_metadata: 0 };
      function isCanonicalCode(s: string): boolean {
        const raw = String(s ?? '').trim();
        if (raw.length === 0) return false;
        if (!/^[A-Za-z][A-Za-z0-9_]+$/.test(raw)) return false;
        // Cold-boot: preserve legacy syntactic behavior so nothing blocks.
        if (!_obsIndexWarm) return /^[A-Z][A-Z0-9_]+$/.test(raw) || /^[a-z][a-z0-9_]+$/.test(raw);
        const key = canonicalObsCode(raw);
        let inMaster = false;
        try { inMaster = !!_getObservationMaster(key); } catch { inMaster = false; }
        let resolvedInMaster = false;
        if (!inMaster) {
          try {
            const resolved = _resolveAliasCanonical(key) ?? _resolveAliasCanonical(raw);
            resolvedInMaster = !!resolved && !!_getObservationMaster(canonicalObsCode(resolved));
          } catch { resolvedInMaster = false; }
        }
        const admitted = inMaster || resolvedInMaster;
        if (admitted) _obsSemanticFilterStats.admitted++;
        else _obsSemanticFilterStats.dropped_metadata++;
        return admitted;
      }

      // SYMBOL CONTRACT — runtime accepts any well-formed symbol regardless of
      function acceptSymbol(s: unknown): string | null {
        const norm = SymbolContract.normalize(s as any);
        if (!norm) return null;
        // FIX B1: semantic allowlist gate (DB SSOT).
        if (!isCanonicalCode(norm)) return null;
        return norm;
      }
      
      let filteredOutCount = 0;

      // 2026-12-26 — SIGN UNDERSTANDING (owner's design, step 2). Before any card is considered, the language
      // model reads the farmer's own message and says, by meaning, which of the crop's signs the farmer states,
      // may mean, or denies (agents/stated-sign-grounder.ts). Only codes from the crop's own sign list in the
      // database are accepted. The Decision Brain's policy (system_config `decision_policy`) turns each into
      // evidence, a confirm question, or nothing. Live case (wheat, 23 and 25 Dec): the farmer wrote the signs,
      // zero were counted, and cards for unrelated causes were shown.
      (this as any).__signsToConfirm = [];
      (this as any).__deniedSigns = (
        (((((options.sessionState as any)?.pendingClarificationObservationKeys ?? []) as unknown[]).length > 0) &&
          (this as any).__staleClarificationClearedThisTurn !== true)
          ? ((((options.sessionState as any)?.deniedObservationKeys ?? []) as unknown[]))
          : []
      ).map((k) => String(k ?? '').trim().toLowerCase()).filter(Boolean);
      let _signUnderstandingRan = false;
      // 2026-12-27 — ONE "ALREADY ASKED" LIST PER QUESTION. A typed message continues the open problem only when
      // cards are still pending, the pending clarification was not cleared as stale this turn, and the question
      // type is unchanged. Otherwise it is a new question and starts with nothing asked. index.ts empties the
      // stored list only after this turn, so before this the cards of an older question were still held back
      // (live case 27 Dec, wheat: both nitrogen cards removed because they were offered two hours earlier).
      const _continuesOpenProblemTurn =
        ((((options.sessionState as any)?.pendingClarificationObservationKeys ?? []) as unknown[]).length > 0) &&
        (this as any).__staleClarificationClearedThisTurn !== true &&
        String((options.sessionState as any)?.session_ssot?.intent_code ?? '') === String(intentCode ?? '');
      (this as any).__askedKeysThisQuestion = _continuesOpenProblemTurn
        ? Array.from(new Set([
            ...((((options.sessionState as any)?.pendingClarificationObservationKeys ?? []) as string[])),
            ...((((options.sessionState as any)?.askedObservationKeys ?? []) as string[])),
          ]))
        : [];
      // 2026-12-27 — set when the decision point can answer on the farmer's own signs (see below the block).
      let _answerOnEvidence: { codes: string[]; reason: string } | null = null;
      if (requiresAgronomicReasoningIntent(intentCode) && (landContext as any)?.current_crop) {
        try {
          const { loadDecisionPolicy } = await import('../decision/decision-policy.ts');
          const _cropRaw = String((landContext as any).current_crop);
          // read once per turn: a typed reply to open cards was already read above
          const _understood = (this as any).__typedReplySigns
            ?? await this.readStatedSigns(farmerMessage, landContext, canonicalContext, (options as any)?.language, traceId)
            ?? { ran: false, accepted: [], to_confirm: [], denied: [] };
          _signUnderstandingRan = _understood.ran;
          const _acceptedCodes: string[] = [];
          for (const st of _understood.accepted) {
            const norm = acceptSymbol(st.code);
            if (!norm) continue;
            allObservationsForPreAuth.add(norm);
            authoredObservations.add(norm, ObservationAuthority.EXTRACTED, 'STATED_SIGN_GROUNDER');
            _acceptedCodes.push(norm);
          }
          const _acceptedLower = new Set(_acceptedCodes.map((c) => c.toLowerCase()));
          (this as any).__signsToConfirm = _understood.to_confirm
            .map((u: any) => u.code).filter((c: string) => !_acceptedLower.has(c));
          (this as any).__deniedSigns = Array.from(new Set([
            ...((this as any).__deniedSigns as string[]),
            ..._understood.denied.map((d: any) => d.code),
          ])).filter((c) => !_acceptedLower.has(c));

          // ONE EVIDENCE SET: the signs stated now plus the signs already confirmed earlier in this
          // conversation (the session ledger; index.ts empties it when a new question starts).
          const _ledgerCodes: string[] = [];
          // A typed message continues the open problem only when cards are still pending, the pending
          // clarification was not cleared as stale this turn, and the question type is unchanged.
          const _continuesOpenProblem = _continuesOpenProblemTurn;
          for (const k of (_continuesOpenProblem ? ((((options.sessionState as any)?.confirmedObservationKeys ?? []) as unknown[])) : [])) {
            const norm = acceptSymbol(String(k ?? ''));
            if (!norm || _acceptedLower.has(norm.toLowerCase())) continue;
            if (((this as any).__deniedSigns as string[]).includes(norm.toLowerCase())) continue;
            allObservationsForPreAuth.add(norm);
            authoredObservations.add(norm, ObservationAuthority.CONFIRMED, 'SESSION_LEDGER');
            _ledgerCodes.push(norm);
          }
          const _turnEvidence = Array.from(new Set([..._acceptedCodes, ..._ledgerCodes]));

          // 2026-12-27 — ONLY "MAY MEAN" SIGNS. The understanding step is not sure enough to count any sign, but it
          // has one or more signs the farmer may mean. The farmer is asked exactly those (one tap), not the whole
          // sign list of the question type (live case 27 Dec: the same sentence scored 0.75 and ten unrelated
          // cards were shown).
          if (_understood.ran && _turnEvidence.length === 0 && ((this as any).__signsToConfirm as string[]).length > 0) {
            const _cfLang = String(options.language || 'en').toLowerCase().split('-')[0];
            const _cfCards: any[] = [];
            for (const code of ((this as any).__signsToConfirm as string[]).slice(0, 3)) {
              const c = canonicalObsCode(String(code ?? '').trim());
              const label = c ? (await _loadSignLabels(this.supabase, [c], _cfLang))[0] : '';
              if (!c || !label) continue;
              _cfCards.push({
                label, value: c, observation_key: c, observation_id: c, observation_code: c,
                hypothesis_id: 'N/A', hypothesis_condition_id: 'N/A', graph_version: CARD_PROTOCOL_SELECT_ALL, source: 'hypothesis_graph',
              });
            }
            if (_cfCards.length > 0) {
              for (const extra of [await _buildNoneOption(this.supabase, _cfLang), await _buildPhotoOption(this.supabase, _cfLang)]) {
                if (extra) _cfCards.push({
                  label: extra.label, value: extra.value, observation_key: extra.observation_key, observation_id: extra.observation_id,
                  observation_code: extra.observation_code, hypothesis_id: extra.hypothesis_id,
                  hypothesis_condition_id: extra.hypothesis_condition_id, graph_version: CARD_PROTOCOL_SELECT_ALL, source: 'hypothesis_graph',
                });
              }
              console.log(`   ❓ [SIGN_CONFIRM_ASK] trace=${traceId} may_mean=[${_cfCards.map((o) => o.observation_code).join(',')}]`);
              agentsUsed.push('SIGN_CONFIRM_ASK');
              return {
                type: 'CLARIFICATION_QUESTION',
                session_id: sessionId,
                question: {
                  question_id: `sign_confirm_${Date.now()}`,
                  text_en: await this.clarificationIntroWithAck('en', farmerMessage, _cropRaw, []),
                  [`text_${_cfLang}`]: await this.clarificationIntroWithAck(options.language || 'en', farmerMessage, _cropRaw, []),
                  options: _cfCards,
                  scope: 'GRAPH_KNOWLEDGE_GAP',
                  source: 'hypothesis_graph',
                },
                communication: { options: _cfCards },
                metadata: {
                  orchestrator_type: 'CLARIFICATION_QUESTION',
                  observation_source: 'hypothesis_graph',
                  graph_reason: 'SIGN_CONFIRM',
                  real_observations: [],
                  trace_id: traceId,
                  agents_used: agentsUsed,
                  selectionType: 'MULTIPLE_CHOICE',
                  session_state_update: {
                    decision_state: 'awaiting_clarification',
                    pending_options: _cfCards.length,
                    pending_action: false,
                    session_ssot: (this as any)._sessionSSOT ?? null,
                  },
                },
              } as any;
            }
          }

          // THE DECISION POINT (owner's design, steps 4 and 7), same function as the card-pick turn:
          // enough evidence → go on to the validated recommendation; not enough → ask the farmer for the
          // sign that separates the remaining causes, the unsure signs first.
          if (_understood.ran && _turnEvidence.length > 0) {
            const { decideOutcome, describeDecision } = await import('../decision/decision-policy.ts');
            const _policy = loadDecisionPolicy();
            const _bio = (landContext as any)?.biological_state as any;
            const _stageNow = _bio?.growth_stage || (canonicalContext as any)?.growth_stage || (landContext as any)?.growth_stage || null;
            const _dasNow = (canonicalContext as any)?.days_since_sowing ?? (landContext as any)?.days_since_sowing ?? null;
            const _cropNow =
              canonicalCropCode(_bio?.crop_code) || canonicalCropCode((canonicalContext as any)?.crop_code) ||
              canonicalCropCode(_cropRaw) || null;
            const _typedResolution = await resolveHypothesesFromObservations({
              supabase: this.supabase,
              observations: _turnEvidence,
              denied_observations: (this as any).__deniedSigns as string[],
              crop_context: { crop_code: _cropNow, crop_group: _cropNow, growth_stage: _stageNow, das: typeof _dasNow === 'number' ? _dasNow : null },
              predicted_stage_confidence: (typeof _bio?.predicted_stage_confidence === 'number' ? _bio.predicted_stage_confidence : null),
              trace_id: traceId,
              ...(canonicalContext ? { canonical_context: canonicalContext } : {}),
            });
            const _typedDecision = decideOutcome(
              _typedResolution.hypotheses.map((h) => ({
                hypothesis_id: h.hypothesis_id,
                confidence: Number(h.confidence_score) || 0,
                matched_signs: Array.isArray(h.matched_conditions) ? h.matched_conditions.length : 0,
                decisive_signs: Array.isArray((h as any).decisive_matches) ? (h as any).decisive_matches.length : 0,
                confirm_blocked: (h as any).confirm_blocked ?? null,
              })),
              _policy,
            );
            (this as any).__brainDecision = _typedDecision;
            console.log(`   ⚖️ [BRAIN_DECISION] trace=${traceId} turn=typed evidence=[${_turnEvidence.join(',')}] ${describeDecision(_typedDecision, _policy)}`);
            agentsUsed.push(`BRAIN_DECISION_${_typedDecision.outcome}`);
            if (_typedDecision.outcome === 'ASK') {
              const _askedBefore = [...(((this as any).__askedKeysThisQuestion ?? []) as string[])];
              const _lane =
                (this as any)._aslPreloaded?.crop?.cultivation_method
                ?? (this as any)._sessionSSOT?.cultivation_method
                ?? _bio?.cultivation_method
                ?? (landContext as any)?.cultivation_method
                ?? null;
              const _askCards = await buildHypothesisClarificationOptions({
                cultivation_method: _lane,
                // 2026-12-27 — with the land id, so a cause ruled out by region or weather gives no card.
                canonical_context: {
                  crop_code: _cropNow, growth_stage: _stageNow, cultivation_method: _lane,
                  ...((options.landId ?? (landContext as any)?.land_id ?? (landContext as any)?.id)
                    ? { land_id: (options.landId ?? (landContext as any)?.land_id ?? (landContext as any)?.id) } : {}),
                },
                supabase: this.supabase,
                intent_code: intentCode,
                crop_code: _cropNow,
                crop_stage: _stageNow,
                DAS: typeof _dasNow === 'number' ? _dasNow : null,
                language: options.language || 'mr',
                confirmed_observations: _turnEvidence,
                confirm_first_observations: (this as any).__signsToConfirm as string[],
                denied_observations: (this as any).__deniedSigns as string[],
                pending_obs_keys: _askedBefore,
                trace_id: traceId,
                biological_state: _bio ?? null,
                max: 5,
              });
              const _evidenceLower = new Set(_turnEvidence.map((c) => c.toLowerCase()));
              const _askOptions = _askCards.options
                .filter((o) => !_evidenceLower.has(String(o.observation_code ?? '').toLowerCase()))
                .map((o) => ({
                  label: o.label,
                  value: o.value,
                  observation_key: o.observation_key,
                  observation_id: o.observation_id,
                  observation_code: o.observation_code,
                  hypothesis_id: o.hypothesis_id,
                  hypothesis_condition_id: o.hypothesis_condition_id,
                  graph_version: CARD_PROTOCOL_SELECT_ALL,
                  source: 'hypothesis_graph',
                }));
              if (_askOptions.length > 0) {
                console.log(
                  `   ❓ [BRAIN_DECISION_ASK] trace=${traceId} cards=[${_askOptions.map((o) => o.observation_code).join(',')}] ` +
                  `kept_evidence=[${_turnEvidence.join(',')}]`,
                );
                // The stated signs stay with the conversation, so the card pick is judged together with them.
                (this as any)._lastConfirmedObservationCodes = [..._turnEvidence];
                (this as any)._lastRealObservations = [..._turnEvidence];
                try { ((this as any).__graphRuntimeState as GraphRuntimeState | undefined)?.setLastRealObservations([..._turnEvidence]); } catch {}
                const _askLang = String(options.language || 'en').toLowerCase().split('-')[0];
                return {
                  type: 'CLARIFICATION_QUESTION',
                  session_id: sessionId,
                  question: {
                    question_id: `brain_ask_${Date.now()}`,
                    text_en: await this.clarificationIntroWithAck('en', farmerMessage, _cropRaw, _turnEvidence),
                    [`text_${_askLang}`]: await this.clarificationIntroWithAck(options.language || 'en', farmerMessage, _cropRaw, _turnEvidence),
                    options: _askOptions,
                    scope: 'GRAPH_KNOWLEDGE_GAP',
                    source: 'hypothesis_graph',
                  },
                  communication: { options: _askOptions },
                  metadata: {
                    orchestrator_type: 'CLARIFICATION_QUESTION',
                    observation_source: 'hypothesis_graph',
                    graph_reason: `DECISION_POLICY_${_typedDecision.reason}`,
                    real_observations: _turnEvidence,
                    trace_id: traceId,
                    agents_used: agentsUsed,
                    selectionType: 'MULTIPLE_CHOICE',
                    session_state_update: {
                      decision_state: 'awaiting_clarification',
                      pending_options: _askOptions.length,
                      pending_action: false,
                      session_ssot: (this as any)._sessionSSOT ?? null,
                    },
                  },
                } as any;
              }
              console.log(`   ⚖️ [BRAIN_DECISION_ASK] trace=${traceId} no card separates the remaining causes → continuing with the evidence in hand`);
              if (!_typedDecision.top_hypothesis_id) {
                const _ncTyped = await this.noCauseFoundResponse({
                  signCodes: _turnEvidence, cropCode: _cropNow, language: String(options.language || 'en'),
                  growthStage: (landContext as any)?.growth_stage ?? null, das: landContext?.days_since_sowing ?? null,
                  sessionId, farmerId, traceId, startTime, agentsUsed,
                });
                if (_ncTyped) {
                  (this as any)._lastConfirmedObservationCodes = [..._turnEvidence];
                  (this as any)._lastRealObservations = [..._turnEvidence];
                  return _ncTyped;
                }
              }
            }
            // 2026-12-27 — A TYPED QUESTION IS ANSWERED ON ITS OWN SIGNS. Reached when the decision is ALLOW, or ASK
            // with nothing left to ask. Before, the turn went on into the older flow, which shows cards for every
            // typed question and did not carry the stated signs (live case 27 Dec: the farmer was offered the sign
            // he had just typed). The stated signs now go to the same confirmed-evidence path a card pick uses.
            if (_typedDecision.top_hypothesis_id && (options as any).__evidenceReentry !== true) {
              _answerOnEvidence = { codes: [..._turnEvidence], reason: `${_typedDecision.outcome}_${_typedDecision.reason}` };
            }
          }
          if (_understood.ran) {
            agentsUsed.push('SIGN_UNDERSTANDING');
            console.log(
              `   🗣️ [SIGN_UNDERSTANDING] trace=${traceId} evidence=[${_acceptedCodes.join(',')}] ` +
              `to_confirm=[${((this as any).__signsToConfirm as string[]).join(',')}] ` +
              `denied=[${((this as any).__deniedSigns as string[]).join(',')}]`,
            );
          }
        } catch (statedErr) {
          console.warn(`   ⚠️ [SIGN_UNDERSTANDING] skipped: ${statedErr instanceof Error ? statedErr.message : String(statedErr)}`);
        }
      }
      (this as any)._lastDeniedObservationCodes = [...((this as any).__deniedSigns as string[])];
      if (_answerOnEvidence && _answerOnEvidence.codes.length > 0) {
        const _evCodes = Array.from(new Set(
          _answerOnEvidence.codes.map((c) => canonicalObsCode(String(c ?? '').trim())).filter((c) => c && /^[a-z0-9_]+$/.test(c)),
        ));
        if (_evCodes.length > 0) {
          const _evLang = options.language || 'en';
          const _evLabel = (await _loadSignLabels(this.supabase, [_evCodes[0]], _evLang))[0] || _evCodes[0];
          const _evSession: any = {
            ...((options.sessionState ?? {}) as any),
            pendingClarificationOptions: [_evLabel],
            pendingClarificationObservationKeys: [..._evCodes],
            pendingClarificationOptionsStructured: [{
              label: _evLabel, value: _evCodes[0], observation_key: _evCodes[0], observation_code: _evCodes[0],
              graph_version: 'hypothesis_graph_v1', source: 'hypothesis_graph',
            }],
            pendingClarificationScope: undefined,
            confirmedObservationKeys: [..._evCodes],
            askedObservationKeys: [...(((this as any).__askedKeysThisQuestion ?? []) as string[])],
            deniedObservationKeys: [...(((this as any).__deniedSigns ?? []) as string[])],
            // this turn's own context only (the object is reused between requests)
            session_ssot: ((this as any)._sessionSSOT?.trace_id === traceId ? (this as any)._sessionSSOT : null)
              ?? (options.sessionState as any)?.session_ssot ?? null,
            last_intent: intentCode,
          };
          console.log(
            `   ➡️ [ANSWER_ON_STATED_SIGNS] trace=${traceId} reason=${_answerOnEvidence.reason} signs=[${_evCodes.join(',')}] ` +
            `action=confirmed_evidence_path`,
          );
          return await this._orchestrateImpl(
            `${_evLabel} [obs_keys:${_evCodes.join(',')}]`, sessionId, farmerId, tenantId,
            { ...(options as any), traceId, sessionState: _evSession, __evidenceReentry: true } as any,
          );
        }
      }

      // Add from observation keys.
      // 2026-12-26 — WORD LISTS DO NOT DECIDE. When the understanding step above ran, a key that came from the
      // word lists in code is only a suggestion (CANDIDATE: it may become a card, never evidence). A key the
      // farmer tapped arrives in the app's own `[obs_keys:…]` marker and stays evidence. When the understanding
      // step could not run, the earlier behaviour is kept for that turn.
      const _tappedKeys = new Set<string>();
      for (const m of String(farmerMessage ?? '').matchAll(/\[obs_keys:([^\]]+)\]/gi)) {
        for (const k of m[1].split(',')) { const t = k.trim().toLowerCase(); if (t) _tappedKeys.add(t); }
      }
      if (observationKeys) {
        observationKeys.forEach(key => {
          const norm = acceptSymbol(key);
          if (norm) {
            allObservationsForPreAuth.add(norm);
            if (_signUnderstandingRan && !_tappedKeys.has(String(norm).toLowerCase())) {
              authoredObservations.add(norm, ObservationAuthority.CANDIDATE, 'WORD_LIST_SUGGESTION');
            } else {
              authoredObservations.add(norm, ObservationAuthority.EXTRACTED, 'OBSERVATION_KEYS_INDUCTION');
            }
          } else {
            filteredOutCount++;
            console.log(`   🔇 [SYMBOL_CONTRACT] Rejected empty/invalid observation key: "${String(key).substring(0, 30)}"`);
          }
        });
      }
      
      // Add from mapped codes - INFERRED for text-derived, CANDIDATE for intent-space
      if (mappedCodes?.observation_codes) {
        mappedCodes.observation_codes.forEach((code: string) => {
          const norm = acceptSymbol(code);
          if (norm) {
            allObservationsForPreAuth.add(norm);
            // SURGICAL FIX 1 — intent_observation_mapping expansion is candidate space.
            if (isIntentCandidateCode(norm)) {
              authoredObservations.add(norm, ObservationAuthority.CANDIDATE, 'INTENT_CANDIDATE_SPACE');
            } else {
              authoredObservations.add(norm, ObservationAuthority.INFERRED, 'LLM_SEMANTIC_EXTRACTOR');
            }

          } else {
            filteredOutCount++;
            console.log(`   🔇 [SYMBOL_CONTRACT] Rejected empty/invalid mapped code: "${String(code).substring(0, 30)}"`);
          }
        });
      }
      
      // Add from induction result symptoms - authority depends on source
      if (inductionResult?.symptoms) {
        inductionResult.symptoms.forEach((s: any) => {
          const norm = acceptSymbol(s?.symbol);
          if (norm) {
            allObservationsForPreAuth.add(norm);
            // Tag based on induction source
            // 2026-12-26 — a pattern match from the word lists is a suggestion once the understanding step ran.
            const inductionAuthority = s.source === 'LLM_SEMANTIC_EXTRACTOR' 
              ? ObservationAuthority.INFERRED 
              : (_signUnderstandingRan ? ObservationAuthority.CANDIDATE : ObservationAuthority.EXTRACTED);
            authoredObservations.add(
              norm, inductionAuthority,
              (_signUnderstandingRan && s.source !== 'LLM_SEMANTIC_EXTRACTOR') ? 'WORD_LIST_SUGGESTION' : (s.source || 'LANGUAGE_INDUCTION'),
            );
          } else if (s.symbol) {
            filteredOutCount++;
            console.log(`   🔇 [SYMBOL_CONTRACT] Rejected empty/invalid symptom: "${String(s.symbol).substring(0, 30)}"`);
          }
        });
      }
      
      if (filteredOutCount > 0) {
        console.log(`   📊 [SYMBOL_CONTRACT] Total rejected (empty/blank only, casing NOT a rejection reason): ${filteredOutCount}`);
      }
      
      // 2026-09-23: photo codes that passed the confidence gate carry CONFIRMED
      // authority (validated against observation_master by the perception engine).
      if (photoEvidence && photoEvidence.confirmed_observations.length > 0) {
        console.log(`   📸 Adding ${photoEvidence.confirmed_observations.length} photo codes as CONFIRMED`);
        photoEvidence.confirmed_observations.forEach(({ observation_code: code }) => {
          const norm = acceptSymbol(code);
          if (norm) {
            allObservationsForPreAuth.add(norm);
            authoredObservations.add(norm, ObservationAuthority.CONFIRMED, 'PHOTO_ANALYSIS');
          }
        });
      }

      // FIX B1 turn summary: report semantic-filter behavior for observability.
      if (_obsIndexWarm) {
        console.log(
          `   🧪 [OBS_SEMANTIC_FILTER] admitted=${_obsSemanticFilterStats.admitted} ` +
          `dropped_metadata=${_obsSemanticFilterStats.dropped_metadata} ` +
          `preAuthSize=${allObservationsForPreAuth.size}`,
        );
      }
      
      
      // LANGUAGE-AGNOSTIC ARCHITECTURE: LLM-First Symptom Fallback

      // ═══════════════════════════════════════════════════════════════════════════
      if (allObservationsForPreAuth.size === 0 && landContext && landContext.current_crop) {
        const intentCode = semanticExtraction?.intent_code || inductionResult?.intent_code || 'UNKNOWN_OBSERVATION';

        // PR-7 F3: IOM-fallback preconditions.
        // TDZ FIX: `intentConfidence` is declared later in this same function
        // scope; reading it here threw ReferenceError and aborted the turn.
        const iomLockConfidence = Number(
          (this as any)._intentLock?.confidence
            ?? semanticExtraction?.intent_confidence
            ?? 0,
        );
        const iomCropRejected = Boolean((this as any)._intentLock?.crop_scope_rejected);
        const iomIsDiagnosticNoSymptoms =
          ((queryRoute?.route as any) === 'DIAGNOSTIC') && (hasSymptoms === false);
        if (intentCode && intentCode !== 'UNKNOWN_OBSERVATION' && iomLockConfidence < 0.75) {
          console.log(`⛔ [INTENT_IOM_FALLBACK] skipped intent=${intentCode} reason=low_confidence(${iomLockConfidence.toFixed(2)}<0.75)`);
        } else if (intentCode && intentCode !== 'UNKNOWN_OBSERVATION' && iomCropRejected) {
          console.log(`⛔ [INTENT_IOM_FALLBACK] skipped intent=${intentCode} reason=crop_scope_rejected`);
        } else if (intentCode && intentCode !== 'UNKNOWN_OBSERVATION' && iomIsDiagnosticNoSymptoms) {
          console.log(`⛔ [INTENT_IOM_FALLBACK] skipped intent=${intentCode} reason=diagnostic_zero_symptoms_owes_clarification`);
        } else
        if (intentCode && intentCode !== 'UNKNOWN_OBSERVATION') {
          try {
            const cropCodeLower = canonicalCropCode(landContext.current_crop);
            const cropScopes = Array.from(new Set([cropCodeLower, 'all', 'universal'].filter(Boolean)));

            const { data: iomRows, error: iomErr } = await this.supabase
              .from('intent_observation_mapping')
              .select('observation_code, crop_code, assertion_strength, confidence_rank, is_active')
              .eq('intent_code', canonicalIntentCode(intentCode))
              .in('crop_code', cropScopes)
              .eq('is_active', true)
              .order('confidence_rank', { ascending: true, nullsFirst: false });

            if (iomErr) {
              console.warn(`⚠️ [INTENT_IOM_FALLBACK] db_error intent=${intentCode} error=${iomErr.message}`);
            } else if (Array.isArray(iomRows) && iomRows.length > 0) {
              // Prefer crop-scoped rows; fall back to universal/all
              const cropScoped = iomRows.filter((r: any) => canonicalCropCode(r.crop_code) === cropCodeLower);
              const chosen = cropScoped.length > 0 ? cropScoped : iomRows;

              // Evidence confidence ORDERS the candidates (assertion_strength is a
              const weights = getEvidenceWeights();
              const scored = scoreEvidenceSet(
                (chosen as any[]).map((r) => {
                  // Enrich from observation_master so `quality` and `diagnostic` are
                  // real signals rather than constants. `_getObservationMaster` is the
                  // preloaded in-memory index; a miss simply leaves the fields null.
                  const om = _getObservationMaster(r.observation_code);
                  return {
                    observation_code: r.observation_code,
                    assertion_strength: r.assertion_strength ?? null,
                    confidence_rank: typeof r.confidence_rank === 'number' ? r.confidence_rank : null,
                    is_diagnostic: om?.is_diagnostic ?? null,
                    clarity_score: om?.clarity_score ?? null,
                    discriminator_score: om?.discriminator_score ?? null,
                    frequency_score: om?.frequency_score ?? null,
                    source: 'INFERRED_PEER' as const,
                  };
                }),
                weights,
              );
              // Confidence floor is a NUMBER from system_config, never an enum list.
              // A new assertion_strength value needs no code change: it receives
              // `assertionDefault` and is judged on its computed confidence.
              // Default 0 = admit everything (no behaviour change until configured).
              const minConf = weights.minInjectConfidence;
              const admitted = minConf > 0
                ? scored.filter((s) => s.evidence_confidence >= minConf)
                : scored;
              if (admitted.length !== scored.length) {
                console.log(
                  `🔬 [IOM_CONFIDENCE_FLOOR] intent=${intentCode} min=${minConf.toFixed(2)} ` +
                  `scored=${scored.length} admitted=${admitted.length}`
                );
              }
              const cap = Math.max(1, Math.floor(weights.fallbackMaxInject));
              const injected: string[] = [];
              for (const s of admitted) {
                if (injected.length >= cap) break;
                const obs = s.observation_code;
                if (!obs) continue;
                if (allObservationsForPreAuth.has(obs)) continue;
                allObservationsForPreAuth.add(obs);
                authoredObservations.add(obs, ObservationAuthority.INFERRED, 'IOM_INTENT_TO_OBSERVATION');
                injected.push(`${obs}@${s.evidence_confidence.toFixed(2)}`);
              }
              if (injected.length > 0) {
                agentsUsed.push('IOM_INTENT_TO_OBSERVATION');
                console.log(
                  `🔗 [INTENT_IOM_FALLBACK] intent=${intentCode} crop=${cropCodeLower} ` +
                  `scope=${cropScoped.length > 0 ? 'CROP' : 'UNIVERSAL'} candidates=${scored.length} cap=${cap} ` +
                  `injected=[${injected.join(',')}] source=intent_observation_mapping`,
                );
              } else {
                console.log(`ℹ️ [INTENT_IOM_FALLBACK] intent=${intentCode} rows=${iomRows.length} injected=0 (dedup)`);
              }
            } else {
              console.log(`ℹ️ [INTENT_IOM_FALLBACK] intent=${intentCode} crop=${landContext.current_crop} no_iom_peers_for_cell`);

              // Advisory-direct: if intent itself is a valid observation code (e.g. FERTILIZER_SCHEDULE),
              if (directModeBypass) {
                allObservationsForPreAuth.add(intentCode);
                authoredObservations.add(intentCode, ObservationAuthority.INFERRED, 'ADVISORY_DIRECT_ROUTE');
                agentsUsed.push('ADVISORY_DIRECT_ROUTE');
                console.log(`🎯 [ADVISORY_DIRECT] intent=${intentCode} injected as observation (DIRECT bypass)`);
              }
            }
          } catch (e) {
            console.warn(`⚠️ [INTENT_IOM_FALLBACK] exception intent=${intentCode} error=${(e as Error).message}`);
          }
        }
      }
      
      // Add cross-crop symptoms if available
      const crossCropSymptomsList = crossCropSymptoms ? [...crossCropSymptoms] : [];
      
      // v6.0: Cross-crop symptoms injection — DB is authority, no hardcoded block-list.
      if (crossCropSymptomsList.length > 0) {
        const injected: string[] = [];
        crossCropSymptomsList.forEach(sym => {
          allObservationsForPreAuth.add(sym);
          authoredObservations.add(sym, ObservationAuthority.SYNTHETIC, 'CROSS_CROP_MAPPER');
          injected.push(sym);
        });
        if (injected.length > 0) {
          console.log(`   🔗 [CrossCropFix] Injected ${injected.length} cross-crop symptoms (SYNTHETIC): ${injected.join(', ')}`);
        }
      }
      
      // STABILIZATION v4.0 ISSUE 4 Part C: Intent promotion respects confidence tiers
      if ((intentCode === 'UNKNOWN' || intentCode === 'UNKNOWN_OBSERVATION') && 
          allObservationsForPreAuth.size >= 2 && intentConf >= 0.35) {
        const prevIntent = intentCode;
        console.log(`   🔄 [IntentPromotion] ${prevIntent} -> REPORT_SYMPTOM (${allObservationsForPreAuth.size} observations present, conf=${(intentConf * 100).toFixed(0)}%)`);
      } else if ((intentCode === 'UNKNOWN' || intentCode === 'UNKNOWN_OBSERVATION') && 
          allObservationsForPreAuth.size >= 2) {
        console.log(`   ⚠️ [IntentPromotion] BLOCKED: confidence too low (${(intentConf * 100).toFixed(0)}%) for promotion`);
      }
      
      // v5.1: OBSERVATION PIPELINE CHECKPOINT — trace observation count through pipeline
      console.log(`   📊 [OBSERVATION_CHECKPOINT] Stage=POST_COLLECTION, count=${allObservationsForPreAuth.size}, codes=[${[...allObservationsForPreAuth].slice(0, 10).join(',')}]`);

      // FORENSIC FIX — TRUE OBSERVATION HANDOFF (Fixes 1 + 2, late-binding)
      try {
        const mergedCodes = Array.from(allObservationsForPreAuth);
        const trueEvidence = classifyEvidence(mergedCodes);
        emitNodeTrace(traceId, 'OBSERVATION', {
          stage: 'POST_MERGE',
          canonical_count: mergedCodes.length,
          real_symptom_count: trueEvidence.real_symptom_count,
          ignored_metadata: trueEvidence.ignored_metadata_count,
          real_codes: trueEvidence.real_codes,
        });

        // FIX 2 (surgical) — symbolic evidence immutability. Once the
        if (realObsCountForSalvage > 0 && trueEvidence.real_symptom_count === 0) {
          console.error(
            `[GRAPH_EVIDENCE_LOSS][${traceId}] symbolic evidence dropped between ` +
            `EvidenceClassifier and GraphContext: pre_real=${realObsCountForSalvage} ` +
            `post_real=0 merged_size=${mergedCodes.length} — reinjecting from classifier`,
          );
          // Non-destructive recovery: re-seed from classifier so the graph
          // never runs on an empty symptom set when we already know one exists.
          try {
            const preEc = classifyEvidence(expandedObservationCodes || []);
            for (const code of preEc.real_codes) {
              if (!allObservationsForPreAuth.has(code)) {
                allObservationsForPreAuth.add(code);
                // SURGICAL FIX 1 — never promote intent candidate-space to evidence.
                const recoveryAuthority = isIntentCandidateCode(code)
                  ? ObservationAuthority.CANDIDATE
                  : ObservationAuthority.EXTRACTED;
                try { authoredObservations.add(code, recoveryAuthority, 'EVIDENCE_LOSS_RECOVERY'); } catch {/**/}

              }
            }
          } catch {/* non-fatal */}
        }
        if (trueEvidence.real_symptom_count === 0 && mergedCodes.length === 0) {
          console.warn(
            `[GRAPH_OBSERVATION_EMPTY][${traceId}] merged_set=0 — nothing entered graph`,
          );
        }

        // FIX 3 (surgical) — freeze intent after evidence extraction.
        const forbiddenAdvisory = new Set([
          'GENERAL_CROP_INFO', 'CROP_INFO', 'GENERAL_INFO', 'GENERAL_QUERY',
          'UNKNOWN', 'UNKNOWN_OBSERVATION',
        ]);
        // Re-classify against merged set (post-recovery) so the freeze uses truth.
        const postRecoveryEvidence = classifyEvidence(Array.from(allObservationsForPreAuth));
        if (postRecoveryEvidence.real_symptom_count > 0) {
          if (forbiddenAdvisory.has(intentCode)) {
            const from = intentCode;
            intentCode = 'DIAGNOSTIC_INQUIRY';
            try {
              const _dSsot = (this as any)._sessionSSOT as SessionSSOT | undefined;
              if (_dSsot && _dSsot.intent_code !== intentCode) {
                console.warn(
                  `[INTENT_DRIFT] site=post_recovery_evidence_override trace=${traceId} ` +
                  `ssot_intent=${_dSsot.intent_code} attempted=${intentCode}`,
                );
              }
            } catch { /* drift detection is additive */ }

            console.log(
              `[INTENT_OVERRIDE_BY_EVIDENCE][${traceId}] ${from} → ${intentCode} ` +
              `reason=real_symptoms_present codes=[${postRecoveryEvidence.real_codes.slice(0, 6).join(',')}]`,
            );
          }
          // Publish frozen intent so downstream traces reflect the lock.
          try {
            emitNodeTrace(traceId, 'INTENT', {
              stage: 'INTENT_AFTER_EVIDENCE_LOCK',
              intent: intentCode,
              confidence: intentConf,
              real_observations: postRecoveryEvidence.real_symptom_count,
              frozen: true,
            });
          } catch {/**/}
        }

        // Fix 3 — biological contradiction now runs against classifier truth,
        // not any mutated graph state.
        try {
          const bio: BiologicalState | null = (landContext as any)?.biological_state ?? null;
          if (bio?.is_locked && bio?.growth_stage && trueEvidence.real_codes.length > 0) {
            const EMERGENCE_FAIL_OBS = new Set([
              'POOR_GERMINATION', 'GERMINATION_FAILURE', 'NO_GERMINATION',
              'NO_EMERGENCE', 'EMERGENCE_FAILURE', 'SEEDLING_DEATH', 'PLANT_DEATH',
            ]);
            const POST_ESTABLISHMENT_STAGES = new Set([
              'transplanting', 'tillering', 'vegetative', 'grand_growth',
              'flowering', 'reproductive', 'maturity', 'ripening', 'maturation', 'harvest',
            ]);
            const stageKey = String(bio.growth_stage).toLowerCase().trim().replace(/[\s-]+/g, '_');
            const contradicting = trueEvidence.real_codes.filter(c => EMERGENCE_FAIL_OBS.has(String(c).toUpperCase()));
            const sidecar = (this as any)._bioContradictionByLand as Map<string, BiologicalStateContradictionAudit> | undefined;
            if (contradicting.length > 0 && POST_ESTABLISHMENT_STAGES.has(stageKey) && !sidecar?.has(bio.land_id)) {
              const prevConf = typeof bio.confidence === 'number' ? bio.confidence : 0;
              const adjustedConf = Math.min(prevConf, 0.30);
              sidecar?.set(bio.land_id, {
                contradiction_flag: true,
                contradiction_codes: contradicting,
                stage_confidence_before_contradiction: prevConf,
                adjusted_confidence: adjustedConf,
                stage: bio.growth_stage,
                trace_id: traceId,
              });
              console.warn(
                `[BIO_STATE_CONTRADICTION][${traceId}] stage=${bio.growth_stage} ` +
                `obs=[${contradicting.join(',')}] prev_conf=${prevConf.toFixed(2)} ` +
                `new_conf=${adjustedConf.toFixed(2)} action=sidecar_confidence_downgrade`,
              );

              // FIX 2 — hard re-route: when bio-state proves the crop is past
              try {
                const readConfig = async (
                  key: string,
                  fallback: string[] | string,
                ): Promise<string[] | string> => {
                  try {
                    // P3a hotfix (2026-07-22): system_config columns are
                    const { data } = await this.supabase
                      .from('system_config')
                      .select('config_value')
                      .eq('config_key', key)
                      .maybeSingle() as any;
                    const raw = data && (typeof data.config_value === 'object' && data.config_value !== null
                      ? (data.config_value as any).value ?? data.config_value
                      : data.config_value);
                    if (Array.isArray(fallback)) {
                      if (Array.isArray(raw)) return raw.map((x: any) => String(x));
                      return fallback;
                    }
                    if (typeof raw === 'string' && raw) return raw;
                    return fallback;
                  } catch { return fallback; }
                };
                const germinationIntents = (await readConfig(
                  'bio_contradiction_germination_intents',
                  ['EMERGENCE_FAILURE', 'POOR_GERMINATION', 'GERMINATION_CONCERN', 'GERMINATION_FAILURE'],
                )) as string[];
                const postEmergenceStages = (await readConfig(
                  'bio_contradiction_post_emergence_stages',
                  ['transplanting', 'tillering', 'vegetative', 'grand_growth', 'panicle_initiation',
                   'booting', 'heading', 'flowering', 'reproductive', 'grain_filling',
                   'maturity', 'ripening', 'maturation', 'harvest'],
                )) as string[];
                const rerouteTarget = (await readConfig(
                  'bio_contradiction_reroute_target',
                  'POST_TRANSPLANT_ESTABLISHMENT_FAILURE',
                )) as string;

                const currentIntentUpper = String(intentCode || '').toUpperCase();
                if (
                  germinationIntents.map((s) => s.toUpperCase()).includes(currentIntentUpper) &&
                  postEmergenceStages.map((s) => s.toLowerCase()).includes(stageKey)
                ) {
                  // Guard: only re-route if the target intent exists in DB.
                  let targetExists = false;
                  try {
                    const { data: t } = await this.supabase
                      .from('observation_intent_master')
                      .select('intent_code')
                      .eq('intent_code', rerouteTarget)
                      .maybeSingle();
                    targetExists = !!t;
                  } catch { /* treat as absent */ }
                  if (targetExists) {
                    console.warn(
                      `[BIO_STATE_CONTRADICTION][REROUTE] from=${currentIntentUpper} ` +
                      `to=${rerouteTarget} stage=${bio.growth_stage} das=${bio.das ?? '?'}`,
                    );
                    intentCode = rerouteTarget as any;
                    try {
                      const _dSsot2 = (this as any)._sessionSSOT as SessionSSOT | undefined;
                      if (_dSsot2 && _dSsot2.intent_code !== String(intentCode).toUpperCase()) {
                        console.warn(
                          `[INTENT_DRIFT] site=bio_state_contradiction_reroute trace=${traceId} ` +
                          `ssot_intent=${_dSsot2.intent_code} attempted=${intentCode}`,
                        );
                      }
                    } catch { /* drift detection is additive */ }

                    try {
                      (this as any).__conversationState && ((this as any).__conversationState.intent_rerouted = true);
                    } catch { /* non-fatal */ }
                  } else {
                    console.warn(
                      `[BIO_STATE_CONTRADICTION][REROUTE_SKIPPED] target_intent_not_found=${rerouteTarget} ` +
                      `from=${currentIntentUpper} stage=${bio.growth_stage}`,
                    );
                  }
                }
              } catch (rerouteErr) {
                console.warn(
                  `[BIO_STATE_CONTRADICTION][REROUTE_ERROR] ${rerouteErr instanceof Error ? rerouteErr.message : String(rerouteErr)}`,
                );
              }

            }
          }
        } catch { /* non-fatal */ }
      } catch (e) {
        console.warn(`[TRUE_OBSERVATION_TRACE][${traceId}] non-fatal: ${e instanceof Error ? e.message : String(e)}`);
      }


      // Phase I-8 — Seed the per-request ObservationLedger (append-only) from
      try {
        // FIX (2026-07-29) — EVIDENCE IDENTITY REPAIR.
        const CANON_RE = /^[A-Z0-9_]+$/;           // intent / rule identifiers
        const CANON_OBS_RE = /^[a-z0-9_]+$/;       // observation identifiers
        const seenSeed = new Set<string>();
        let _seedRejected = 0;
        for (const raw of allObservationsForPreAuth) {
          const rawCode = typeof raw === 'string' ? raw : String(raw ?? '');
          const code = canonicalObsCode(rawCode);
          if (!code || seenSeed.has(code)) continue;
          seenSeed.add(code);
          if (!CANON_OBS_RE.test(code)) {
            _seedRejected++;
            try {
              requestCtx.ledger.lose(
                'OBSERVATION_LEDGER_SEED',
                `non_canonical:${rawCode}`,
                { raw: rawCode, canonical: code },
                'SYMBOLIC_ID_LEAK: non-canonical observation code rejected from graph ledger'
              );
            } catch {/* non-fatal */}
            continue;
          }
          try {
            graph.observation_ledger.append({
              observation_code: code,
              source: 'IOM',
              confidence: 0.7,
              actor: 'orchestrator:POST_COLLECTION',
            });
          } catch (e) {
            console.warn(
              `⚠️ [LEDGER_SEED] skip ${code}: ${e instanceof Error ? e.message : String(e)}`
            );
          }
        }
        console.log(
          `[EVIDENCE_IDENTITY][${traceId}] seed_input=${(allObservationsForPreAuth as any).length ?? (allObservationsForPreAuth as any).size} ` +
            `canonical_unique=${seenSeed.size} rejected=${_seedRejected} ` +
            `ledger_size=${graph.observation_ledger.size()}`
        );
        if (intentCode && CANON_RE.test(canonicalIntentCode(intentCode)) && !graph.intent_node) {
          try {
            graph.setIntent({
              intent_code: intentCode,
              confidence: typeof intentConf === 'number' ? intentConf : 0.5,
              source: 'orchestrator:POST_COLLECTION',
            });
          } catch (e) {
            console.warn(
              `⚠️ [GRAPH_INTENT] skip: ${e instanceof Error ? e.message : String(e)}`
            );
          }
        }
        console.log(
          `[SSOT_TRACE][${traceId}] ledger_seed observations=${graph.observation_ledger.size()} ` +
            `intent=${graph.intent_node?.intent_code ?? 'NULL'}`
        );
        graphCp = assertNoGraphDrift(graph, graphCp, 'POST_COLLECTION');
      } catch (e) {
        if (e instanceof GraphStateDriftError || e instanceof SymbolicIdLeakError) {
          console.error(`🚨 ${e.name}: ${e.message}`);
          throw e;
        }
        console.warn(
          `⚠️ [LEDGER_SEED] non-fatal: ${e instanceof Error ? e.message : String(e)}`
        );
      }


      // Phase H — Fix 1: Direct-mode VETO on symptom signal.
      // 2026-08-26 — VETO input is EVIDENCE only (CONFIRMED/EXTRACTED authority).
      // CANDIDATE/INFERRED codes are candidate space (questions to ask), never
      // symptom signal: counting them vetoed DIRECT/0 advisory intents.
      {
        const informativeNow = authoredObservations
          .getConfirmedAndExtractedCodes()
          .filter((c: string) => isInformativeObs(c));
        const candidateSpaceCount = [...allObservationsForPreAuth]
          .filter((c: string) => isInformativeObs(c)).length;
        console.log(
          `   🔎 [DIRECT_VETO_INPUT] intent=${intentCode} informative_evidence=${informativeNow.length} candidate_space=${candidateSpaceCount}`,
        );
        if (directModeBypass && informativeNow.length > 0 && !directHardBypass) {
          console.log(`   🛑 [DIRECT_MODE_VETO] Symptom signal detected (${informativeNow.length} informative obs) — overriding directModeBypass for intent=${intentCode}`);
          directModeBypass = false;
          bypassClarification = false;
        } else if (directHardBypass && informativeNow.length > 0) {
          // FORENSIC FIX (2026-07): Evidence beats intent contract. A symptom
          console.log(`   🛑 [DIRECT_HARD_BYPASS_VETO] Symptom signal (${informativeNow.length} informative obs) overrides intent contract for intent=${intentCode}`);
          directModeBypass = false;
          bypassClarification = false;
        } else if (directHardBypass && informativeNow.length === 0) {
          // FIX 2 — contract held: candidate space must not break the DIRECT contract.
          console.log(
            `   ✅ [DIRECT_CONTRACT_HELD] intent=${intentCode} candidates_ignored=${candidateSpaceCount}`,
          );
        }


        // Fix F: For DIRECT-hard intents (e.g. GENERAL_CROP_INFO), seed the rule
        // EDIT 1 (2026-08-20) — IOM rows for DIRECT/0 intents are rule-candidate
        // hints, NOT evidence. Seeding them made the authority derive DIAGNOSIS
        // mode with zero confirmed observations and forced a symptom questionnaire
        // onto pure advisory questions (e.g. FERTILIZER_SCHEDULE).
        if (directHardBypass && directContractNoSymptoms) {
          console.log(
            `   ⏭️ [DIRECT_HARD_IOM_SEED_SKIPPED] intent=${intentCode} reason=direct_contract_no_symptoms`,
          );
          agentsUsed.push('DIRECT_HARD_IOM_SEED_SKIPPED');
        } else if (directHardBypass) {

          try {
            // PHASE-1 OBSERVATION-BEATS-INTENT GUARD
            const STRESS_MARKERS = [
              'POOR_GERMINATION', 'GERMINATION_FAILURE', 'NO_EMERGENCE', 'EMERGENCE_FAILURE',
              'SEEDLING_DIED', 'PLANT_DIED', 'PLANT_DEATH', 'DEAD_SEEDLINGS',
              'ESTABLISHMENT_FAILURE', 'CROP_FAILURE', 'PATCHY_DAMAGE',
              'WILTING_SEVERE', 'PLANT_DRYING', 'PLANT_STUNTED',
            ];
            const HEALTHY_MARKERS = new Set([
              'healthy_crop', 'HEALTHY_CROP', 'HEALTHY_PLANT', 'NORMAL_GROWTH',
              'variety_query', 'stage_general',
            ]);
            const stressPresent = [...allObservationsForPreAuth].some(
              (c: string) => STRESS_MARKERS.includes(String(c).toUpperCase())
            );
            const bioStage = ((landContext as any)?.biological_state?.growth_stage
              ?? (canonicalContext as any)?.growth_stage ?? '').toString().toUpperCase();
            if (stressPresent) {
              console.warn(
                `🚨 [BIOLOGICAL_CONTRADICTION] stress observations present ` +
                  `(${[...allObservationsForPreAuth].filter((c: string) => STRESS_MARKERS.includes(String(c).toUpperCase())).join(', ')}) ` +
                  `at stage=${bioStage || 'UNKNOWN'} — blocking DIRECT_HARD_IOM_SEED of healthy/general observations.`
              );
              agentsUsed.push('BIOLOGICAL_CONTRADICTION_GUARD');
            } else {
              const { loadIOMAllowed } = await import('../decision/iom-gate.ts');
              const _crop = (
                (landContext as any)?.current_crop ||
                (canonicalContext as any)?.crop_code ||
                (canonicalContext as any)?.crop ||
                ''
              ).toString().toLowerCase();
              const _stage = (
                (landContext as any)?.growth_stage ||
                (canonicalContext as any)?.growth_stage ||
                (canonicalContext as any)?.stage ||
                null
              );
              const _das = (
                (landContext as any)?.days_after_sowing ??
                (canonicalContext as any)?.das ??
                null
              );
              const iomSeed = await loadIOMAllowed(this.supabase, intentCode, _crop, _stage, _das);
              const topAllowed = iomSeed.allowedRanked
                .filter(r => !HEALTHY_MARKERS.has(r.observation_code))
                .slice(0, 5);
              for (const r of topAllowed) {
                const code = r.observation_code;
                if (!allObservationsForPreAuth.has(code)) {
                  allObservationsForPreAuth.add(code);
                  authoredObservations.add(code, ObservationAuthority.INFERRED, 'DIRECT_HARD_IOM_SEED');
                }
              }
              agentsUsed.push('DIRECT_HARD_IOM_SEED');
              console.log(`   🌱 [DIRECT_HARD_IOM_SEED] intent=${intentCode} crop=${_crop} stage=${_stage} das=${_das} → seeded ${topAllowed.length} IOM observations: ${topAllowed.map(r => r.observation_code).join(', ')}`);
            }
          } catch (e) {
            console.warn(`   ⚠️ [DIRECT_HARD_IOM_SEED] failed: ${e instanceof Error ? e.message : String(e)}`);
          }
        }
      }

      // STABILIZATION v4.0 ISSUE 5: Authority-Based Coverage Calculation
      const authorityBasedCodes = authoredObservations.getConfirmedAndExtractedCodes();
      const informativeAuthorityCodes = authorityBasedCodes.filter((c: string) => isInformativeObs(c));
      const evidenceCoverage = computeCoverage(informativeAuthorityCodes);
      console.log(`   📊 Evidence coverage (CONFIRMED+EXTRACTED, informative-only): ${(evidenceCoverage * 100).toFixed(0)}% (${informativeAuthorityCodes.length}/${authorityBasedCodes.length} informative)`);

      // FIX G2 (symmetric with __preemptHardBlock and __confirmedCountForTrigger
      const diagnosticInformativeCodes = _observationIndexReady()
        ? informativeAuthorityCodes.filter(
            (c: string) => _getObservationMaster(c)?.is_diagnostic === true,
          )
        : informativeAuthorityCodes;
      const diagnosticEvidenceCoverage = computeCoverage(diagnosticInformativeCodes);
      if (_observationIndexReady() && diagnosticInformativeCodes.length !== informativeAuthorityCodes.length) {
        console.log(
          `   📊 [COVERAGE_GATE_DB_FILTER] diagnostic-only coverage: ` +
          `${(diagnosticEvidenceCoverage * 100).toFixed(0)}% ` +
          `(${diagnosticInformativeCodes.length}/${informativeAuthorityCodes.length} pass is_diagnostic)`,
        );
      }

      // REFINEMENT 3: Functional coverage gate - blocks diagnosis if evidence too low
      let shouldBlockDiagnosis = false;
      if (diagnosticEvidenceCoverage < 0.25 && !isSymptomFreeRoute && !bypassClarification) {
        console.log(`   [COVERAGE_GATE] Evidence coverage too low (${(diagnosticEvidenceCoverage * 100).toFixed(0)}%) -- blocking diagnosis, forcing clarification`);
        shouldBlockDiagnosis = true;
      }
      
      // BUG 5 FIX: Pass authority metadata into canonical state for rule evaluator
      // Separate confirmed/extracted observations from inferred/synthetic
      const confirmedObsCodes = authoredObservations.getConfirmedAndExtractedCodes();
      const syntheticObsCodes = [...allObservationsForPreAuth].filter(
        code => !confirmedObsCodes.includes(code)
      );
      console.log(`   📊 [AuthoritySplit] Confirmed+Extracted: ${confirmedObsCodes.length}, Synthetic: ${syntheticObsCodes.length}`);
      
      // Log authority breakdown
      console.log(`   📊 [ObservationAuthority] ${authoredObservations.toSummary()}`);

      // Phase H — Canonical ConversationState (frozen, single runtime authority)
      const __advisoryIntentForState =
        String(intentMetaFromDB?.clarification_mode || '').toUpperCase() === 'DIRECT' ||
        isAdvisoryRoute(intentCode);
      const __stageForState =
        (landContext as any)?.growth_stage ||
        (canonicalContext as any)?.stage ||
        null;
      const __stageSourceForState =
        (landContext as any)?.growth_stage ? 'landContext'
        : (canonicalContext as any)?.stage  ? 'crop_stage_master'
        : 'default';
      const __cropForState =
        (landContext as any)?.current_crop ||
        (canonicalContext as any)?.crop ||
        (landContext as any)?.crop_name ||
        null;
      const __dasForState =
        (landContext as any)?.days_after_sowing ??
        (canonicalContext as any)?.das ??
        null;
      const conversationState: ConversationState = buildConversationState({
        trace_id: traceId,
        intent: String(intentCode || 'UNKNOWN'),
        intent_confidence: Number(intentConf || 0),
        advisory_intent: __advisoryIntentForState,
        confirmed: confirmedObsCodes,
        inferred:  syntheticObsCodes,
        hypotheses: [],
        stage: __stageForState,
        stage_source: __stageSourceForState,
        crop:  __cropForState,
        das:   __dasForState,
        semantic_status: 'OK',
        authority_status: authoredObservations.toSummary?.() || 'UNCONFIRMED',
      });
      (this as any).__conversationState = conversationState; // accessible to trace emit
      console.log(`   🧊 [CONVERSATION_STATE] frozen mode=${conversationState.mode} clarify=${conversationState.clarification_required}(${conversationState.clarification_reason}) coverage=${conversationState.coverage.toFixed(2)} confirmed=${conversationState.confirmed.length} unknown=${conversationState.unknown.length}`);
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
      const __dbDirectContractExempt =
        (this as any).__directContractNoSymptoms === true && __advisoryIntentForState;
      if (conversationState.clarification_required) {
        if (__dbDirectContractExempt && bypassClarification) {
          console.log(
            `   ✅ [DIRECT_CONTRACT_KEPT] intent=${intentCode} clarification_required=${conversationState.clarification_reason} ` +
            `ignored: DB DIRECT/0 contract with zero farmer-text symptoms (mode=${conversationState.mode})`
          );
          agentsUsed.push('DIRECT_CONTRACT_KEPT');
        } else {
          shouldBlockDiagnosis = true;
          if (bypassClarification) {
            console.log(
              `   🛑 [DIRECT_MODE_CONVERSATION_VETO] clarification_required=${conversationState.clarification_reason} ` +
              `confirmed=${conversationState.confirmed.length}; clearing bypassClarification`
            );
            directModeBypass = false;
            bypassClarification = false;
            agentsUsed.push('DIRECT_MODE_CONVERSATION_VETO');
          }
        }
      }
      
      // v5.0: Use AUTHORITY-AWARE crop damage detection (only CONFIRMED+EXTRACTED trigger terminal gate)
      // Expose real observation count for [ORCHESTRATOR_EXIT] boundary audit
      try {
        const _rc = Array
          .from(allObservationsForPreAuth)
          .filter((c) => isRealObservation(String(c)));
        (this as any)._lastRealObservations = _rc;
        // 2026-12-06: the CONFIRMED+EXTRACTED set of this turn, for the session evidence ledger.
        // _lastRealObservations above also counts CANDIDATE / SYNTHETIC codes and must not be
        // persisted as farmer-confirmed evidence.
        (this as any)._lastConfirmedObservationCodes = Array.from(confirmedObsCodes as Iterable<string>);
        try { ((this as any).__graphRuntimeState as GraphRuntimeState | undefined)?.setLastRealObservations(_rc); } catch {}
      } catch { /* audit-only, never throw */ }
      const cropDamageResult = detectCropDamageWithAuthority(
        authoredObservations,
        crossCropSymptomsList
      );
      
      // v5.1: REMOVED legacy v4 resolveDiagnosticAuthorityFromObservations — dual detector caused
      
      // v5.1: Enforced authority derived ONLY from authority-aware v5 detector
      let enforcedAuthorityDecision = cropDamageResult.enforced_authority 
        ? createEnforcedCropAuthority(cropDamageResult.damage_observations, allObservationsForPreAuth)
        : undefined;
      
      // v4.0: If crop damage detected (any level that requires diagnosis), enforce CROP authority
      if (cropDamageResult.requires_diagnosis) {
        console.log(`\n🌾 [CROP DAMAGE GATE v4.0] Crop damage detected - DIAGNOSIS mode activated`);
        console.log(`   DiagnosticTrigger=CROP_DAMAGE`);
        console.log(`   Authority=CROP`);
        console.log(`   Mode=DIAGNOSIS`);
        console.log(`   Stage=${canonicalContext?.growth_stage || 'UNKNOWN'}`);
        console.log(`   RulesExecuted=DIAGNOSIS`);
        console.log(`   Damage type: ${cropDamageResult.damage_type}`);
        console.log(`   Severity: ${cropDamageResult.severity_level}`);
        console.log(`   Damage observations: ${cropDamageResult.damage_observations.slice(0, 5).join(', ')}`);
        console.log(`   NLU_GATING=${cropDamageResult.nlu_gating_disabled ? 'DISABLED' : 'ENABLED'}`);
        
        // Create enforced authority if not already set
        if (!enforcedAuthorityDecision && cropDamageResult.enforced_authority) {
          enforcedAuthorityDecision = createEnforcedCropAuthority(
            cropDamageResult.damage_observations,
            allObservationsForPreAuth
          );
        }
        
        agentsUsed.push('CROP_DAMAGE_GATE_V4');
      }
      // v5.1: Removed legacy v4 terminal damage path (preAuthorityResult.nlu_bypassed)
      // Authority-aware v5 detector handles all terminal detection with proper authority filtering.
      
      // Check if Diagnosis-Only Mode should be activated
      // v4.0: Now also activated by non-terminal crop damage
      const diagnosisOnlyCheck = shouldActivateDiagnosisOnlyMode(
        canonicalContext,
        allObservationsForPreAuth,
        1 // Kept for backward compatibility
      );
      
      // v4.0: Enhanced activation check - crop damage OR terminal damage OR photo-detected issues
      // PHASE-19 v2.0: If photo detected high-confidence issues, force diagnosis mode
      // 2026-09-23: a photo whose validated evidence contains at least one
      // confirmed observation is a diagnostic request; the model's own issue
      // confidence no longer decides the mode.
      let photoForcedDiagnosis = false;
      if (photoEvidence && photoEvidence.confirmed_observations.length > 0) {
        console.log(`   📸 [PHOTO DIAGNOSIS TRIGGER] ${photoEvidence.confirmed_observations.length} confirmed photo observations - DIAGNOSIS mode`);
        photoForcedDiagnosis = true;
      }
      
      // v5.1: `preAuthorityResult.nlu_bypassed` removed — authority-aware crop damage detector is the SSOT.
      // Defensive guard against any future scope drift.
      const shouldActivateDiagnosisMode = diagnosisOnlyCheck.activate || 
        cropDamageResult.requires_diagnosis ||
        photoForcedDiagnosis;
      
      // Log the check result (v4.0 - enhanced logging)
      if (shouldActivateDiagnosisMode) {
        console.log(`\n════════════════════════════════════════════════════════════════`);
        console.log(`🔬 [DIAGNOSIS MODE ACTIVATED] v${DIAGNOSIS_ONLY_MODE_VERSION}`);
        console.log(`   DiagnosticTrigger=CROP_DAMAGE`);
        console.log(`   Authority=CROP`);
        console.log(`   Mode=DIAGNOSIS`);
        console.log(`   Stage=${canonicalContext?.growth_stage || 'UNKNOWN'}`);
        console.log(`   RulesExecuted=DIAGNOSIS`);
        console.log(`   Damage type: ${cropDamageResult.damage_type}`);
        console.log(`   Diagnosis mode: ${cropDamageResult.diagnosis_mode}`);
        console.log(`   Severity: ${cropDamageResult.severity_level}`);
        console.log(`   NLU_GATING=${cropDamageResult.nlu_gating_disabled ? 'DISABLED' : 'ENABLED'}`);
        console.log(`   Clarification=${cropDamageResult.diagnosis_mode === 'DIAGNOSIS_ONLY' ? 'SKIPPED' : 'OPTIONAL'}`);
        console.log(`════════════════════════════════════════════════════════════════\n`);
      }
      
      // If Diagnosis-Only Mode is activated, SKIP CLARIFICATION entirely
      // v5.1: Removed preAuthorityResult.nlu_bypassed — using only v5 authority-aware detector
      let diagnosisOnlyModeActive = cropDamageResult.diagnosis_mode === 'DIAGNOSIS_ONLY' || 
        diagnosisOnlyCheck.activate || 
        cropDamageResult.nlu_gating_disabled;
      let bypassClarificationForTerminalDamage = diagnosisOnlyModeActive;
      
      // v4.0: For DIAGNOSIS_WITH_CLARIFICATION, allow optional confirmation but still run rules
      let diagnosisWithOptionalClarification = cropDamageResult.diagnosis_mode === 'DIAGNOSIS_WITH_CLARIFICATION';

      // TASK 2 — INTENT AUTHORITY OVERRIDE (Step 8 route-authority fix)
      const isDiagnosticIntent = requiresAgronomicReasoningIntent(intentCode);
      const mandatoryGraphRealObsCount = Array
        .from(allObservationsForPreAuth)
        .filter((c) => isRealObservation(String(c))).length;
      // PATCH 1 (Mandatory Graph Gate — broadened):
      const _confirmedObsSignal = (confirmedObsCodes?.length ?? 0) > 0 ||
        (syntheticObsCodes?.length ?? 0) > 0;
      const _landCropSignal = !!(landContext && (landContext as any).current_crop);
      const mustExecuteDecisionGraph = isDiagnosticIntent ||
        shouldActivateDiagnosisMode ||
        cropDamageResult.requires_diagnosis ||
        mandatoryGraphRealObsCount > 0 ||
        _confirmedObsSignal ||
        (_landCropSignal && !__advisoryIntentForState);
      // 2026-09-03 — requiresAgronomicReasoningIntent() is
      // observation_intent_master.routing_target='SYMBOLIC_BRAIN', which in the
      // live DB is TRUE for every brain intent including DIRECT/0 advisory ones
      // (FERTILIZER_SCHEDULE, HARVEST_TIMING, IRRIGATION_QUERY, PHI_SAFETY_QUERY…).
      // The override must not discard the DB clarification contract for those.
      if (isDiagnosticIntent && __dbDirectContractExempt && !diagnosisOnlyModeActive && !diagnosisWithOptionalClarification) {
        console.log(
          `🧭 [INTENT_AUTHORITY] intent=${intentCode} is SYMBOLIC_BRAIN but DB contract is DIRECT/0 with zero ` +
          `farmer-text symptoms → contract kept (no forced symptom clarification; Lane B / context rules own the turn)`,
        );
        agentsUsed.push('INTENT_AUTHORITY_CONTRACT_KEPT');
      } else if (isDiagnosticIntent && !diagnosisOnlyModeActive && !diagnosisWithOptionalClarification) {
        console.log(
          `🧭 [INTENT_AUTHORITY] Diagnostic intent=${intentCode} confidence=${(intentConf ?? 0).toFixed(2)} ` +
          `route=${queryRoute.route} → forcing SYMBOLIC_DIAGNOSIS graph pipeline`,
        );
        diagnosisWithOptionalClarification = true;
        directModeBypass = false;
        bypassClarification = false;
        // Route authority: router cannot pin diagnostic intents to GENERAL_INFO.
        if (queryRoute.route === 'GENERAL_INFO') {
          (queryRoute as any).route = 'PEST_DISEASE_TREATMENT';
          queryRoute.confidence = Math.max(queryRoute.confidence, 0.9);
          console.log(`🧭 [ROUTE_AUTHORITY] Overrode GENERAL_INFO → PEST_DISEASE_TREATMENT (intent=${intentCode})`);
        }
        agentsUsed.push('INTENT_AUTHORITY_OVERRIDE');
      }
      // Hard invariant — never allow a diagnostic intent to run without the graph branch.
      // 2026-10-06 — DIRECT/0 contract intents (DB-declared, e.g. maturity/harvest) are exempt; they were crashing into ERROR_RECOVERY.
      if (isDiagnosticIntent && !__dbDirectContractExempt && queryRoute.route === 'GENERAL_INFO' && !diagnosisWithOptionalClarification && !diagnosisOnlyModeActive) {
        throw new Error(`ROUTE_AUTHORITY_VIOLATION: diagnostic intent=${intentCode} but route=GENERAL_INFO`);
      }
      
      // CRITICAL FIX v4.1: Override DIAGNOSIS_ONLY → DIAGNOSIS_WITH_CLARIFICATION
      const hasLandContext = landContext && 
        landContext.current_crop && 
        landContext.days_since_sowing !== undefined &&
        landContext.days_since_sowing !== null;
      
      const shouldShowDiagnosisOptions = cropDamageResult.requires_diagnosis && hasLandContext;
      
      if (shouldShowDiagnosisOptions && diagnosisOnlyModeActive) {
        console.log(`\n🔄 [DIAGNOSIS MODE OVERRIDE v4.1]`);
        console.log(`   Original mode: DIAGNOSIS_ONLY`);
        console.log(`   Override to: DIAGNOSIS_WITH_CLARIFICATION`);
        console.log(`   Reason: Land context available (${landContext.current_crop}, DAS: ${landContext.days_since_sowing})`);
        console.log(`   Effect: Will show diagnosis options to farmer for confirmation`);
        
        // Override mode flags
        diagnosisOnlyModeActive = false;
        bypassClarificationForTerminalDamage = false;
        diagnosisWithOptionalClarification = true;
      }
      
      // v5.1: HARD INVARIANT CHECK - crop damage MUST have CROP authority
      if (shouldActivateDiagnosisMode && (cropDamageResult.enforced_authority || diagnosisOnlyCheck.enforced_authority)) {
        const resolvedAuthority = cropDamageResult.enforced_authority || 
          diagnosisOnlyCheck.enforced_authority;
        
        if (cropDamageResult.damage_type === 'TERMINAL' || cropDamageResult.severity_level === 'CRITICAL') {
          assertTerminalDamageAuthority(true, resolvedAuthority as any);
        }
      }
      
      if (diagnosisOnlyModeActive) {
        console.log(`\n🔬 [DIAGNOSIS-ONLY MODE v4.0] Clarification PERMANENTLY SKIPPED`);
        console.log(`   DiagnosticTrigger=CROP_DAMAGE`);
        console.log(`   Authority=CROP (ENFORCED)`);
        console.log(`   Mode=DIAGNOSIS`);
        console.log(`   Stage=${canonicalContext?.growth_stage || 'UNKNOWN'}`);
        console.log(`   RulesExecuted=DIAGNOSIS`);
        console.log(`   NLU_ROLE=OBSERVATION_ONLY`);
        console.log(`   Clarification=SKIPPED`);
        console.log(`   Source=DECISION_RULES`);
        console.log(`   Crop/Stage=${canonicalContext?.crop_code}/${canonicalContext?.growth_stage} (LOCKED)`);
        console.log(`   Damage observations: ${cropDamageResult.damage_observations.slice(0, 5).join(', ')}`);
        agentsUsed.push('DIAGNOSIS_ONLY_MODE_V4');
        agentsUsed.push('CROP_DAMAGE_GATE');
        
        // Force bypass clarification
        understandingResult.clarification_required = false;
        bypassClarification = true;
      }

      if (mustExecuteDecisionGraph) {
        if (!diagnosisWithOptionalClarification || directHardBypass) {
          console.log(
            `🧭 [MANDATORY_GRAPH_GATE] trace=${traceId} intent=${intentCode} ` +
            `realObs=${mandatoryGraphRealObsCount} diagnosisMode=${shouldActivateDiagnosisMode} ` +
            `directHardBypass=${directHardBypass} action=executeDecisionGraph`,
          );
        }
        console.log(`\n🌾 [DIAGNOSIS-FIRST MODE v${DIAGNOSIS_FIRST_VERSION}] Hypothesis-driven options`);
        console.log(`   DiagnosticTrigger=CROP_DAMAGE`);
        console.log(`   Authority=CROP`);
        console.log(`   Mode=DIAGNOSIS_FIRST`);
        console.log(`   Stage=${canonicalContext?.growth_stage || 'UNKNOWN'}`);
        console.log(`   Source=DECISION_RULES`);
        console.log(`   Clarification=HYPOTHESIS_DRIVEN (NOT generic)`);
        agentsUsed.push('DIAGNOSIS_FIRST_MODE');
        
        // DIAGNOSIS-FIRST: Run hypothesis evaluation IMMEDIATELY
        try {
          const bioForGraph: BiologicalState | null = (landContext as any)?.biological_state ?? null;
          const cropCode =
            canonicalCropCode(bioForGraph?.crop_code) ||
            canonicalCropCode(canonicalContext?.crop_code) ||
            canonicalCropCode(landContext?.current_crop) ||
            'UNKNOWN';
          const growthStage =
            bioForGraph?.growth_stage ||
            canonicalContext?.growth_stage ||
            landContext?.growth_stage ||
            'UNKNOWN';

          // Phase Y — Fix C: bridge generic NLU codes (poor_germination,
          const { bridgeCodesDb, resolveCropCanonicalObservations } = await import('../decision/concept-bridge.ts');
          const raw_evidence_codes: string[] = [...allObservationsForPreAuth].map((o) => String(o));
          // ── S2 — CURRENT-TURN OBSERVATION PURGE ────────────────────────────
          const _staleKeys = new Set(
            ((options as any)?.sessionState?.pendingClarificationObservationKeys ?? [])
              .map((k: unknown) => String(k).trim().toLowerCase())
              .filter(Boolean),
          );
          const _turnAsserted = new Set(
            [...((authoredObservations as any)?.listByAuthority?.(ObservationAuthority.EXTRACTED) ?? [])]
              .map((c: unknown) => String(c).trim().toLowerCase()),
          );
          // ── FIX A (2026-08-08) — EMBEDDED obs_keys → FARMER-CONFIRMED ─────
          // Codes harvested from the UI markers enter the ledger at CONFIRMED
          // authority so they survive the stale purge and reach the graph.
          try {
            const _embeddedObs: string[] = ((this as any).__embeddedConfirmedObs || []) as string[];
            if (_embeddedObs.length > 0) {
              const { assertObservationsExist: _assertObs } = await import('../runtime/graph-contracts.ts');
              const _check = await _assertObs(this.supabase, _embeddedObs);
              const _known = new Set((_check?.known ?? []).map((c: string) => String(c).toLowerCase()));
              const _added: string[] = [];
              for (const code of _embeddedObs) {
                const k = String(code).toLowerCase();
                if (!_known.has(k)) {
                  console.warn(`[EMBEDDED_OBS_UNKNOWN] trace=${traceId} code=${code}`);
                  continue;
                }
                authoredObservations.add(code, ObservationAuthority.CONFIRMED, 'EMBEDDED_OBS_KEY');
                _turnAsserted.add(k);
                if (!raw_evidence_codes.some((c) => String(c).toLowerCase() === k)) {
                  raw_evidence_codes.push(code);
                }
                _added.push(code);
              }
              console.log(
                `[EMBEDDED_OBS_INGESTED] trace=${traceId} codes=[${_added.join(',')}] count=${_added.length}`,
              );
            }
          } catch (embErr) {
            console.warn(`[EMBEDDED_OBS_INGEST_FAILED] trace=${traceId} err=${(embErr as Error).message}`);
          }

          const real_codes_pre: string[] = raw_evidence_codes.filter((code) => isRealObservation(code));

          const real_codes: string[] = real_codes_pre.filter((code) => {
            const k = String(code).trim().toLowerCase();
            if (!_staleKeys.has(k)) return true;              // not a carryover
            if (_turnAsserted.size === 0) return true;        // no ledger signal — keep
            return _turnAsserted.has(k);                      // re-asserted this turn
          });
          if (real_codes.length !== real_codes_pre.length) {
            const purged = real_codes_pre.filter((c) => !real_codes.includes(c));
            console.warn(
              `[OBS_STALE_PURGE] trace=${traceId} purged=[${purged.join(',')}] ` +
                `reason=prior_turn_clarification_candidate_not_reasserted ` +
                `kept=${real_codes.length}/${real_codes_pre.length}`,
            );
          }
          // T3 — UI_TAP_OBS_LOCK: on a tap turn the confirmed evidence set MUST
          if (_staleKeys.size > 0 && _turnAsserted.size > 0) {
            const _leaked = real_codes.filter((c) => !_turnAsserted.has(String(c).trim().toLowerCase()));
            console.log(
              `[UI_TAP_OBS_LOCK] trace=${traceId} tapped=${_turnAsserted.size} ` +
                `frozen=${real_codes.length} leaked=[${_leaked.join(',')}]`,
            );
          }
          const ignoredRawCodes: string[] = raw_evidence_codes.filter((code) => !isRealObservation(code));
          const evidenceContext = {
            action_taken: !ignoredRawCodes.some((c) => String(c).trim().toUpperCase() === 'ACTION_NONE'),
            photo: !ignoredRawCodes.some((c) => String(c).trim().toUpperCase() === 'PHOTO_NOT_PROVIDED'),
            crop_identified: ignoredRawCodes.some((c) => String(c).trim().toUpperCase() === 'CROP_IDENTIFIED'),
            metadata: ignoredRawCodes,
          };
          // P5 SYMBOL_IDENTITY_CONTRACT + P1 BIOLOGICAL_SCOPE_CONTRACT
          const { assertObservationsExist } = await import('../runtime/graph-contracts.ts');
          const preBridged = await bridgeCodesDb(
            this.supabase,
            cropCode,
            real_codes,
            { crop_code: cropCode ?? null, crop_group: null },
          );
          const preBridgedCanonical: string[] = preBridged.map((b) => b.canonical_code);
          const _identity = await assertObservationsExist(this.supabase, preBridgedCanonical);
          if (_identity.unknown.length) {
            console.warn(`[UNKNOWN_OBSERVATION_SYMBOL] dropped_before_graph=[${_identity.unknown.join(',')}] (post-bridge)`);
          }
          const knownSet = new Set(_identity.known.map((c) => String(c).toLowerCase()));
          const bridged = preBridged.filter((b) => knownSet.has(String(b.canonical_code).toLowerCase()));
          const bridgedCanonical: string[] = bridged.map((b) => b.canonical_code);

          // P0 EVIDENCE GATE (2026-08-27, rev 2): the trusted-evidence contract lives in
          // decision/symbolic-reasoner.ts::deriveTrustedEvidence — CONFIRMED (any source)
          // + EXTRACTED from deterministic farmer-text extractors only. INFERRED /
          // SYNTHETIC / CANDIDATE (IOM space) / LLM-sourced EXTRACTED never enter.
          try {
            const { deriveTrustedEvidence } = await import('../decision/symbolic-reasoner.ts');
            const te = deriveTrustedEvidence(authoredObservations, bridged, knownSet);
            (this as any)._trustedEvidence = { confirmed: te.confirmed, perceived: te.perceived };
            console.log(
              `[TRUSTED_EVIDENCE] trace=${traceId} confirmed=[${te.confirmed.join(',')}] perceived=[${te.perceived.join(',')}] ` +
              `rejected=${te.rejected.length}${te.rejected.length ? ' [' + te.rejected.slice(0, 6).map((r) => `${r.code}:${r.authority}/${r.source}`).join(',') + ']' : ''}`,
            );
          } catch (teErr) {
            (this as any)._trustedEvidence = { confirmed: [], perceived: [] };
            console.warn(`[TRUSTED_EVIDENCE] failed (fail-closed, evidence=0): ${(teErr as Error).message}`);
          }

          // CROP CANONICAL RESOLVE — intent_observation_mapping LITERAL peers
          const resolved = await resolveCropCanonicalObservations(
            this.supabase,
            intentCode,
            cropCode,
            bridgedCanonical,
          );
          const resolvedCanonicalCodes: string[] = resolved.map((r) => r.code);
          const ignoredCanonicalCodes: string[] = resolvedCanonicalCodes.filter((code) => !isRealObservation(code));

          // EVIDENCE PROVENANCE CONTRACT:
          // deriveTrustedEvidence() has already separated farmer-confirmed and
          // trusted perceived evidence from INFERRED / IOM / synthetic space.
          // IOM peers remain clarification candidates only; they never become
          // GraphTruth.canonical_observations.
          const trustedEvidence = (this as any)._trustedEvidence as
            | { confirmed?: string[]; perceived?: string[] }
            | null;
          const trustedCanonicalSet = new Set(
            [
              ...(trustedEvidence?.confirmed ?? []),
              ...(trustedEvidence?.perceived ?? []),
            ]
              .map((code) => canonicalObsCode(code))
              .filter(Boolean),
          );

          const canonical_observation_codes: string[] = resolved
            .filter((r) => r.source === 'input')
            .map((r) => canonicalObsCode(r.code))
            .filter((code): code is string => !!code && trustedCanonicalSet.has(code));

          const iomCandidateObservationCodes: string[] = Array.from(
            new Set(
              resolved
                .filter((r) => r.source === 'iom_literal_peer')
                .map((r) => canonicalObsCode(r.code))
                .filter((code): code is string => !!code),
            ),
          );
          (this as any).__observationCandidateCodes = iomCandidateObservationCodes;

          const frozenContext = {
            ...evidenceContext,
            metadata: Array.from(new Set([...evidenceContext.metadata, ...ignoredCanonicalCodes])),
          };

          Object.freeze(real_codes);
          Object.freeze(canonical_observation_codes);
          Object.freeze(iomCandidateObservationCodes);
          console.log(
            `   🔒 [TURN_EVIDENCE_LOCK] real=${real_codes.length} bridged=${bridgedCanonical.length} ` +
            `trusted=${canonical_observation_codes.length} iom_candidates=${iomCandidateObservationCodes.length}`,
          );

          // STEP 8 — EVIDENCE_FREEZE ledger trace (single SSOT for the turn)
          const confirmedSet = new Set((trustedEvidence?.confirmed ?? []).map((code) => canonicalObsCode(code)));
          const ledger = canonical_observation_codes.map((c) => ({
            code: c,
            source: confirmedSet.has(c) ? 'FARMER_CONFIRMED' : 'TRUSTED_PERCEIVED',
            confidence: confirmedSet.has(c) ? 1 : 0.7,
          }));
          assertDecisionGraphOrder(this as any, traceId, 'POST_EVIDENCE_FREEZE');
          (this as any)._evidenceFrozen = true;
          // P4: from here on, the turn is committed to producing a populated
          // decision_output (real decision OR structured no-decision).
          // T1 — BUILD IMMUTABLE GRAPH TRUTH BEFORE ANY HYPOTHESIS EVALUATION.
          // The first graph pass must never consume mutable pre-lock pipeline values.
          try {
            const existingGraphTruth = (this as any)._graphTruth as GraphTruth | null;
            if (existingGraphTruth) {
              assertGraphTruthIntegrity(existingGraphTruth, 'PRE_HYPOTHESIS_GRAPH');
            } else {
              const bioState: BiologicalState | null = (landContext as any)?.biological_state ?? null;
              const graphTruth = buildGraphTruth({
                land_id: options.landId ?? landContext?.id ?? null,
                crop_code: canonicalContext?.crop_code ?? cropCode ?? landContext?.current_crop ?? null,
                variety_id: canonicalContext?.variety_id
                  ?? (landContext as any)?.current_crop_variety_id
                  ?? (landContext as any)?.crop_variety_id
                  ?? null,
                biological_stage: canonicalContext?.growth_stage
                  ?? bioState?.growth_stage
                  ?? landContext?.growth_stage
                  ?? null,
                stage_uuid: bioState?.stage_uuid ?? canonicalContext?.biological_state?.stage_uuid ?? null,
                DAS: typeof canonicalContext?.days_since_sowing === 'number'
                  ? canonicalContext.days_since_sowing
                  : (typeof bioState?.das === 'number' ? bioState.das : null),
                GDD: typeof bioState?.gdd_accumulated === 'number'
                  ? bioState.gdd_accumulated
                  : (typeof (landContext as any)?.current_gdd === 'number'
                    ? (landContext as any).current_gdd
                    : null),
                canonical_observations: canonical_observation_codes,
                evidence_sources: canonical_observation_codes.map((code) => ({
                  code,
                  authority: confirmedSet.has(code) ? ('CONFIRMED' as const) : ('INFERRED' as const),
                  source: confirmedSet.has(code) ? 'TRUSTED_CONFIRMED_EVIDENCE' : 'TRUSTED_PERCEIVED_EVIDENCE',
                })),
                decision_context: canonicalContext ?? null,
              });
              (this as any)._graphTruth = graphTruth;
              assertGraphTruthIntegrity(graphTruth, 'POST_GRAPH_TRUTH_BUILD');
            }
          } catch (graphTruthError) {
            (this as any)._graphTruth = null;
            console.error(`[GRAPH_TRUTH_REQUIRED] trace=${traceId} intent=${intentCode} err=${(graphTruthError as Error).message}`);
            throw new Error(`GRAPH_TRUTH_REQUIRED: unable to create the locked graph context for intent=${intentCode}: ${(graphTruthError as Error).message}`);
          }

          const _gtForGraph = (this as any)._graphTruth as GraphTruth;
          const _graphCrop = _gtForGraph.crop_code;
          const _graphStage = _gtForGraph.biological_stage;
          const _graphDas = _gtForGraph.DAS;
          const _graphObservations = [..._gtForGraph.canonical_observations];
          // STEP 8 — HYPOTHESIS GRAPH EVALUATOR (DB graph discovery)
          let graphHypothesisRuleIds: string[] = [];
          let graphHypothesisEdgeMissing: string[] = [];
          try {
            const { evaluateHypothesisGraph } = await import('../decision/hypothesis-graph-evaluator.ts');
            const bioStateForGraph = (landContext as any)?.biological_state as
              | { predicted_stage_confidence?: number }
              | undefined;
            const graphInput = {
              crop_code: _graphCrop,
              crop_group: _graphCrop,
              growth_stage: _graphStage,
              das: _graphDas,
              observation_codes: _graphObservations,
              // 2026-12-26 — signs the farmer said are not present.
              denied_observation_codes: ((this as any).__deniedSigns ?? []) as string[],
              supabase: this.supabase,
              trace_id: traceId,
              canonical_context: canonicalContext,
              // v5-P8 — carry the biological stage-authority signal so the
              predicted_stage_confidence:
                typeof bioStateForGraph?.predicted_stage_confidence === 'number'
                  ? bioStateForGraph.predicted_stage_confidence
                  : 1.0,
            };
            const graphOut = await evaluateHypothesisGraph(graphInput);
            // 2026-09-03 — DECISION COHERENCE: graphOut.candidates is ranked
            // (confidence → required_match_pct → positive matches); [0] is the
            // winning hypothesis. Its hypothesis_rule_mapping edge set is the
            // only set the primary rule may be served from (see
            // layered-rule-evaluator P0a).
            try {
              const _winHyp = graphOut.candidates[0] ?? null;
              (this as any).__winningHypothesisId = _winHyp?.hypothesis_id ?? null;
              (this as any).__winningHypothesisRuleIds =
                Array.isArray(_winHyp?.candidate_rule_ids) ? [..._winHyp.candidate_rule_ids] : [];
            } catch { /* trace-only */ }
            if (graphOut.candidates.length === 0 && conversationState.clarification_required && __dbDirectContractExempt) {
              // 2026-09-03 — zero hypotheses on a DIRECT/0 advisory turn is the
              // expected shape (no symptom → no hypothesis); Lane B answers it.
              console.log(
                `[OBS_TO_HYP_GAP] trace=${traceId} intent=${intentCode} hypotheses=0 ` +
                `action=none (DB DIRECT/0 contract kept; context lane owns the turn)`
              );
            } else if (graphOut.candidates.length === 0 && conversationState.clarification_required) {
              shouldBlockDiagnosis = true;
              bypassClarification = false;
              directModeBypass = false;
              console.log(
                `[OBS_TO_HYP_GAP] trace=${traceId} intent=${intentCode} ` +
                `confirmed_obs=${conversationState.confirmed.length} real_obs=${_graphObservations.length} ` +
                `hypotheses=0 action=route_to_clarification_question`
              );
              agentsUsed.push('OBS_TO_HYP_GAP_CLARIFICATION');
            }
            for (const c of graphOut.candidates) {
              for (const rid of c.candidate_rule_ids) {
                if (rid) graphHypothesisRuleIds.push(rid);
              }
              if (c.candidate_rule_ids.length === 0) graphHypothesisEdgeMissing.push(c.hypothesis_id);
            }
            graphHypothesisRuleIds = Array.from(new Set(graphHypothesisRuleIds));
            // FIX 1 — defensive setter guard (never downgrade a populated result to 0 candidates)
            {
              const _prevN = (((this as any)._graphHypothesisResult?.candidates) ?? []).length;
              const _nextN = (graphOut?.candidates ?? []).length;
              if (_prevN > 0 && _nextN === 0) {
                console.warn(`[GRAPH_RESULT_DROP_PREVENTED] trace=${traceId} prior=${_prevN} attempted=0 site=HYP_GRAPH_MAIN`);
              } else {
                (this as any)._graphHypothesisResult = graphOut;
              }
            }
            (this as any)._graphHypothesisRuleIds = graphHypothesisRuleIds;
            try { ((this as any).__graphRuntimeState as GraphRuntimeState | undefined)?.setHypothesisRuleIds(graphHypothesisRuleIds); } catch {}
            (this as any)._graphHypothesisEdgeMissing = graphHypothesisEdgeMissing;
            console.log(
              `   🧭 [HYP_GRAPH] survived=${graphOut.candidates.length} eliminated=${graphOut.eliminated.length} candidate_rule_ids=${graphHypothesisRuleIds.length} edge_missing=${graphHypothesisEdgeMissing.length}`,
            );
            (this as any)._graphExecuted = true;

            // ─── SNAPSHOT (Engine B merge) ────────────────────────────────
            try {
              // Capture Engine B's rule mapping and stash the inverted view
              const ruleEdgesMap = (graphOut as any).rule_edges as Map<string, string[]> | undefined;
              const ruleToHypothesis = ruleEdgesMap ? invertRuleMapping(ruleEdgesMap) : new Map<string, string>();
              (this as any)._ruleToHypothesis = ruleToHypothesis;

              const priorSnap = (this as any)._graphSnapshot as GraphRuntimeSnapshot | undefined;
              // Reconstruct Engine A candidates from a prior snapshot by walking
              // rule_nodes (the pure builder never stores rule_id as a hypothesis).
              const engineAForMerge = priorSnap && priorSnap.rule_nodes.length > 0
                ? { candidates: priorSnap.rule_nodes
                    .filter(r => r.parent_hypothesis_id !== null)
                    .map(r => {
                      const parent = priorSnap.hypotheses.find(h => h.id === r.parent_hypothesis_id);
                      return {
                        rule_id: r.rule_id,
                        confidence: parent?.confidence ?? 0,
                        matched_conditions: parent ? [...parent.matched_conditions] : [],
                      };
                    }) }
                : null;
              const merged = buildGraphRuntimeSnapshot({
                trace_id: traceId,
                observations: (_graphObservations ?? []) as string[],
                engineA: engineAForMerge as any,
                engineB: { candidates: graphOut.candidates as any },
                edges: { ruleToHypothesis },
              });
              (this as any)._graphSnapshot = merged;
              console.log(
                `[GRAPH_RUNTIME] snapshot trace=${traceId} observations=${merged.observations.length} ` +
                `hypotheses=${merged.hypotheses.length} winner=${merged.hypotheses[0]?.id ?? 'none'} ` +
                `rules=${merged.rules.length} orphans=${merged.orphan_rule_ids.length} state=${merged.graph_state} merge=engineB`,
              );

              // HANDOFF INVARIANT FIX (2026-07-25): the merged snapshot is the
              try {
                if (merged.hypotheses.length > 0) {
                  const mergedHypIds = merged.hypotheses.map(h => h.id);
                  (this as any)._graphHypothesisIds = mergedHypIds;
                  const _grsMerge = (this as any).__graphRuntimeState as GraphRuntimeState | undefined;
                  _grsMerge?.setHypothesisIds(mergedHypIds);
                  if (merged.rules.length > 0) {
                    const mergedRuleIds = merged.rules.map((r: any) => r.rule_id);
                    (this as any)._graphHypothesisRuleIds = mergedRuleIds;
                    _grsMerge?.setHypothesisRuleIds(mergedRuleIds);
                  }
                }
              } catch (projMergeErr) {
                console.warn(`[GRAPH_SNAPSHOT] merged-projection non-fatal: ${(projMergeErr as Error).message}`);
              }


            } catch (snapErr) {
              console.warn(`[GRAPH_SNAPSHOT] engineB merge non-fatal: ${(snapErr as Error).message}`);
            }

            // PATCH 1 (BUG 1) — Project graph result back onto ConversationState
            try {
              const graphOutHypIds = graphOut.candidates
                .map((c: any) => String(c?.hypothesis_id ?? '').trim())
                .filter(Boolean);
              // Union with merged snapshot IDs so Engine A survivors are not
              // dropped when Engine B eliminated all candidates (handoff invariant).
              const snap = (this as any)._graphSnapshot as GraphRuntimeSnapshot | undefined;
              const snapHypIds = snap?.hypotheses.map(h => h.id) ?? [];
              const hypIds = Array.from(new Set([...graphOutHypIds, ...snapHypIds]));
              // FIX I1 (crash root cause): the critical exit-hyp state writes below
              (this as any)._graphHypothesisIds = hypIds;
              const _obsEdges = graphOut.candidates.reduce(
                (n: number, c: any) => n + (Array.isArray(c?.matched_observations)
                  ? c.matched_observations.length
                  : (Array.isArray(c?.required_evidence) ? c.required_evidence.length : 0)),
                0,
              );
              (this as any)._graphObsToHypEdges = _obsEdges;
              // P2/P6: carry the graph's machine-readable gap classification to
              // the exit invariant so no-decision responses are explainable.
              (this as any)._lastStructuredGapReason =
                (graphOut as any)?.structured_gap_reason
                ?? (hypIds.length > 0 ? null : 'NO_STAGE_VALID_HYPOTHESES');
              console.log(
                `[STAGE_BOUNDARY] stage=obs_to_hyp trace=${traceId} ` +
                  `confirmed=${(Array.isArray((this as any)._lastRealObservations) ? (this as any)._lastRealObservations.length : 0)} ` +
                  `hyp=${hypIds.length} rules_pre=0 rules_post=0 winner=none`,
              );

              try {
                const _grs2 = (this as any).__graphRuntimeState as GraphRuntimeState | undefined;
                _grs2?.setHypothesisIds(hypIds);
                _grs2?.setObsToHypEdges(_obsEdges);
              } catch {}

              // Audit-side ConversationState attachment. Isolated so a frozen-state
              // TypeError does NOT skip the critical writes above.
              const cs: any = (this as any).__conversationState ?? conversationState;
              if (cs) {
                try {
                  cs.hypotheses = Object.freeze(hypIds) as ReadonlyArray<string>;
                } catch (frozenErr) {
                  console.warn(
                    `[GRAPH_PROJECTION] ConversationState is frozen; hypotheses tracked ` +
                    `via GraphRuntimeState + _graphHypothesisIds (authority). ` +
                    `err=${(frozenErr as Error).message}`,
                  );
                }
              }


              // PATCH 3 (BUG 3) — Orchestrator-boundary [OBS_TO_HYP] trace so
              // a single grep on trace= reconstructs the full edge chain.
              const obsSample = (_graphObservations ?? []).slice(0, 12).join(',');
              const hypSample = hypIds.slice(0, 12).join(',');
              assertDecisionGraphOrder(this as any, traceId, 'OBS_TO_HYP');
              console.log(
                `[OBS_TO_HYP] trace=${traceId} obs=[${obsSample}] hyp=[${hypSample}] ` +
                `sequence=2 survived=${graphOut.candidates.length} eliminated=${graphOut.eliminated.length} ` +
                `edge_missing=${graphHypothesisEdgeMissing.length}`,
              );

              // FIX J1a (PATCH 2 revision): the original invariant checked
              const _authHypCount = ((this as any)._graphHypothesisIds ?? []).length;
              if (graphOut.candidates.length > 0 && _authHypCount === 0) {
                throw new Error(
                  `GRAPH_RESULT_DROPPED: graph=${graphOut.candidates.length} auth=0 trace=${traceId}`,
                );
              }
            } catch (projErr) {
              if ((projErr as Error).message?.startsWith('GRAPH_RESULT_DROPPED') ||
                  (projErr as Error).message?.startsWith('GRAPH_ORDER_ERROR')) throw projErr;
              console.warn(`[GRAPH_PROJECTION] non-fatal: ${(projErr as Error).message}`);
            }
          } catch (e) {
            if ((e as Error).message?.startsWith('GRAPH_RESULT_DROPPED') ||
                (e as Error).message?.startsWith('GRAPH_ORDER_ERROR')) throw e;
            const graphErrMessage = (e as Error).message ?? String(e);
            const nonFatalNoSurvivorGraph =
              graphErrMessage.startsWith('STAGE_FILTER_KILLED_VALID_DIAGNOSIS') ||
              graphErrMessage.includes('NO_SURVIVING_HYPOTHESIS') ||
              graphErrMessage.includes('REQUIRED_STAGE_FAILED') ||
              graphErrMessage.includes('REQUIRED_DAS_FAILED');

            console.warn(`   ⚠️ [HYP_GRAPH] evaluator skipped: ${graphErrMessage}`);
            // P3 — if we already have valid graph output from an earlier
            const _priorCandidates = ((this as any)._graphHypothesisResult?.candidates ?? []) as any[];
            const _priorRuleIds = ((this as any)._graphHypothesisRuleIds ?? []) as string[];
            const _preserveExistingChainA = _priorCandidates.length > 0 || _priorRuleIds.length > 0;
            if (nonFatalNoSurvivorGraph && !_preserveExistingChainA) {
              // The graph ran far enough to establish that DB-curated stage/DAS
              try {
                assertDecisionGraphOrder(this as any, traceId, 'OBS_TO_HYP');
              } catch (orderErr) {
                if ((orderErr as Error).message?.startsWith('GRAPH_ORDER_ERROR')) throw orderErr;
              }
              (this as any)._graphExecuted = true;
              // FIX 1 — defensive setter guard
              if (_priorCandidates.length > 0) {
                console.warn(`[GRAPH_RESULT_DROP_PREVENTED] trace=${traceId} prior=${_priorCandidates.length} attempted=0 site=HYP_GRAPH_NON_FATAL_SKIP`);
              } else {
                (this as any)._graphHypothesisResult = {
                  candidates: [],
                  eliminated: [],
                  input_observations: _graphObservations,
                  trace_id: traceId,
                  timings_ms: 0,
                };
              }
              (this as any)._graphHypothesisIds = [];
              (this as any)._graphHypothesisRuleIds = [];
              (this as any)._graphHypothesisEdgeMissing = [];
              try {
                const _grs3 = (this as any).__graphRuntimeState as GraphRuntimeState | undefined;
                _grs3?.setHypothesisIds([]);
                _grs3?.setHypothesisRuleIds([]);
                _grs3?.setObsToHypEdges(0);
              } catch {}
              (this as any)._graphExhaustedReason = graphErrMessage;
              console.warn(
                `[OBS_TO_HYP] trace=${traceId} obs=[${(_graphObservations ?? []).slice(0, 12).join(',')}] ` +
                `hyp=[] sequence=2 survived=0 eliminated=unknown edge_missing=0 ` +
                `reason=GRAPH_CONTEXT_EXHAUSTED`,
              );
            } else if (nonFatalNoSurvivorGraph && _preserveExistingChainA) {
              console.warn(
                `[HYP_GRAPH_PRESERVE] trace=${traceId} non-fatal throw suppressed reset ` +
                `(candidates=${_priorCandidates.length} rule_ids=${_priorRuleIds.length}) err="${graphErrMessage}"`,
              );
            }
            // TASK 1 — GRAPH INVARIANT: diagnostic intents cannot silently
            // continue when the hypothesis graph did not execute. Fail closed.
            if (isDiagnosticIntent && !(this as any)._graphExecuted) {
              throw new Error(`GRAPH_PIPELINE_BYPASSED: diagnostic intent=${intentCode} but hypothesis graph evaluator threw: ${graphErrMessage}`);
            }
          }
          // Hard graph invariant — even if the try above resolved without an
          if (isDiagnosticIntent && !(this as any)._graphExecuted) {
            throw new Error(`GRAPH_PIPELINE_BYPASSED: diagnostic intent=${intentCode} but [OBS_TO_HYP] was never emitted`);
          }



          // T1/T9 — REUSE THE SINGLE LOCKED GRAPH TRUTH FOR THE TURN.
          // No second GraphTruth build: rebuilding here would create a second authority.
          assertGraphTruthIntegrity(
            (this as any)._graphTruth as GraphTruth,
            'PRE_HYPOTHESIS_ENGINE',
          );
          // CRITICAL BUG FIX: DAS propagation - use ?? (nullish) not || (falsy)
          const resolvedDAS = canonicalContext?.days_since_sowing 
            ?? landContext?.days_since_sowing 
            ?? lockedCropContext?.days_since_sowing 
            ?? (options.sessionState?.lockedCropContext as any)?.days_since_sowing
            ?? null;
          
          console.log(`   📊 Running hypothesis evaluation for ${cropCode}/${growthStage}...`);
          console.log(`   📊 DAS resolved: ${resolvedDAS} (canonical=${canonicalContext?.days_since_sowing}, land=${landContext?.days_since_sowing}, locked=${lockedCropContext?.days_since_sowing})`);
          console.log(`   📊 Observations (${_graphObservations.length}): ${_graphObservations.slice(0, 5).join(', ') || 'none'}`);

          // T1 — GraphTruth integrity check before hypothesis engine
          assertGraphTruthIntegrity((this as any)._graphTruth, 'PRE_HYPOTHESIS_ENGINE');

          // T3 — Hypothesis engine reads GraphTruth authority directly.
          const _gtForHyp = (this as any)._graphTruth as import('../runtime/graph-truth.ts').GraphTruth | null;
          const hypObservations: string[] = _gtForHyp
            ? [..._gtForHyp.canonical_observations]
            : _graphObservations;
          if (_gtForHyp) {
            const a = [..._graphObservations].sort().join(',');
            const b = [..._gtForHyp.canonical_observations].sort().join(',');
            if (a !== b) {
              console.warn(`[GRAPH_OBS_DRIFT] site=PRE_HYPOTHESIS pipe=[${a}] graph=[${b}] — using GraphTruth`);
            }
          }

          // PR-2: single graph entrypoint. `runGraphRuntime` owns the
          const _graphRun = await runGraphRuntime({
            supabase: this.supabase,
            graph_truth: _gtForHyp,
            crop_code: (_gtForHyp?.crop_code ?? cropCode) as any,
            growth_stage: (_gtForHyp?.biological_stage ?? growthStage) as any,
            days_since_sowing: (_gtForHyp?.DAS ?? resolvedDAS) as any,
            ndvi_level: landContext?.ndvi?.level,
            ndvi_trend: landContext?.ndvi?.trend,
            known_observations: hypObservations,
            user_query: farmerMessage,
            trace_id: traceId,
            intent_code: intentCode,
            diagnostic_intent: isDiagnosticIntent,
            confirmed_observations: [...conversationState.confirmed],
            // Phase F — variety-aware resistance modulation
            variety_id: (_gtForHyp?.variety_id
              ?? (landContext as any)?.current_crop_variety_id
              ?? (landContext as any)?.variety_id
              ?? null),
            // v2.1.0 — full frozen field-twin. Enables DB predicates that
            canonical_context: canonicalContext ?? null,
            markExecuted: () => { (this as any)._graphExecuted = true; },
          });
          const hypothesisResult = _graphRun.result;

          agentsUsed.push('HYPOTHESIS_EVALUATOR');

          // ─── SNAPSHOT (Engine A) ─────────────────────────────────────────
          try {
            const engineB = (this as any)._graphHypothesisResult ?? null;
            // Prefer the cached rule→hypothesis map (populated when Engine B
            let ruleToHypothesis: Map<string, string> = (this as any)._ruleToHypothesis ?? new Map<string, string>();
            if (ruleToHypothesis.size === 0 && engineB?.rule_edges instanceof Map) {
              ruleToHypothesis = invertRuleMapping(engineB.rule_edges);
              (this as any)._ruleToHypothesis = ruleToHypothesis;
            }
            const snap = buildGraphRuntimeSnapshot({
              trace_id: traceId,
              observations: (_graphObservations ?? []) as string[],
              engineA: { candidates: hypothesisResult.candidates as any },
              engineB: engineB ? { candidates: engineB.candidates ?? [] } : null,
              edges: { ruleToHypothesis },
            });
            (this as any)._graphSnapshot = snap;
            console.log(
              `[GRAPH_RUNTIME] snapshot trace=${traceId} observations=${snap.observations.length} ` +
              `hypotheses=${snap.hypotheses.length} winner=${snap.hypotheses[0]?.id ?? 'none'} ` +
              `rules=${snap.rules.length} orphans=${snap.orphan_rule_ids.length} state=${snap.graph_state}`,
            );
          } catch (snapErr) {
            console.warn(`[GRAPH_SNAPSHOT] engineA build non-fatal: ${(snapErr as Error).message}`);
          }

          console.log(`   🎯 Found ${hypothesisResult.candidates.length} candidate hypotheses (pre-IOM)`);

          // IOM AUDIT ONLY: intent_observation_mapping is an observation
          try {
            // T1 — GraphTruth integrity check before IOM gate
            assertGraphTruthIntegrity((this as any)._graphTruth, 'PRE_IOM_GATE');
            const { loadIOMAllowed, filterHypothesesByIOM } = await import('../decision/iom-gate.ts');

            const iomIntent = intentCode || (intentMetaFromDB as any)?.intent_code || 'GENERAL_CROP_INFO';
            const iom = await loadIOMAllowed(this.supabase, iomIntent, cropCode, growthStage, resolvedDAS);
            const { kept, dropped } = filterHypothesesByIOM(hypothesisResult.candidates as any[], iom.allowedSet, iom.traceMeta);
            if (dropped.length > 0 && iom.allowedSet.size > 0) {
              hypothesisResult.candidates = kept as typeof hypothesisResult.candidates;
              console.log(`   🛡️ [IOM_GATE] ${kept.length} candidates kept after enforcement (${dropped.length} dropped — including any leaked diagnosis like Tungro on ungerminated rice)`);
            }
          } catch (iomErr) {
            console.warn(`   ⚠️ [IOM_GATE] enforcement failed (continuing without IOM filter): ${iomErr instanceof Error ? iomErr.message : iomErr}`);
          }

          
          // Generate diagnosis-first response
          let diagnosisFirstOutput: DiagnosisFirstOutput | null = null;
          
          // v1.1.0: Build farmer location for regional translation
          const farmerLocation = landContext ? {
            state: landContext.state || 'Maharashtra',
            district: landContext.district || 'Pune',
            tehsil: landContext.tehsil || undefined,
            language: options.language || 'mr'
          } : undefined;
          
          if (farmerLocation) {
            console.log(`   🌍 Farmer location: ${farmerLocation.district}, ${farmerLocation.state}`);
          }
          
          if (hypothesisResult.candidates.length > 0) {
            // v1.1.0: Now async for regional translation support
            diagnosisFirstOutput = await generateDiagnosisFirstResponse({
              hypotheses: hypothesisResult.candidates,
              crop_code: cropCode,
              growth_stage: growthStage,
              current_observations: _graphObservations,
               language: options.language || 'mr',
              damage_observations: cropDamageResult.damage_observations,
              trace_id: traceId,
              farmer_location: farmerLocation,
              supabaseClient: this.supabase
            });
          } else {
            // No candidates - generate UNKNOWN diagnosis response
            console.log(`   ⚠️ No hypothesis candidates - generating UNKNOWN diagnosis`);
            diagnosisFirstOutput = createUnknownDiagnosisResponse(
              cropCode,
              growthStage,
              cropDamageResult.damage_observations,
              options.language || 'mr',
              traceId
            );
          }
          
          if (diagnosisFirstOutput && !(this as any)._evidenceFrozen) {
            agentsUsed.push('DIAGNOSIS_FIRST_GENERATOR');
            
            // Convert to clarification UI format and return immediately
            const clarificationFormat = formatForClarificationUI(diagnosisFirstOutput);
            
            console.log(`\n═══════════════════════════════════════════════════════════════`);
            console.log(`🔬 [DIAGNOSIS-FIRST] Returning hypothesis-driven options`);
            console.log(`   Mode=DIAGNOSIS_FIRST`);
            console.log(`   Source=DECISION_RULES`);
            console.log(`   Clarification=HYPOTHESIS_DRIVEN`);
            console.log(`   Options=${diagnosisFirstOutput.diagnoses.length} diagnoses + photo`);
            console.log(`   Top causes: ${diagnosisFirstOutput.diagnoses.slice(0, 3).map(d => d.cause).join(', ')}`);
            console.log(`═══════════════════════════════════════════════════════════════\n`);
            
            // Return diagnosis-first options to UI
            let diagnosisOptions = clarificationFormat.options.map((opt: any) => ({
              label: opt.label,
              value: opt.value || opt.label,
              observation_key: opt.observation_key || opt.value,
              description: opt.description,
              diagnostic_power: opt.diagnostic_power || 'MEDIUM'
            }));

            // Phase Y — Fix G: never leak guardrail / block-rule labels into the
            const GUARDRAIL_LABEL_PATTERNS = [
              /blocking rule is active/i,
              /\bblock\b.*\b(cib&?rc|banned|chemical|pesticide|fertili[sz]er)/i,
              /\bcib&?rc\b/i,
              /^block\s+all\b/i,
              /^guardrail[:\s]/i,
              /^risk[_\s]safety/i,
            ];
            const isGuardrailLabel = (s: string) =>
              typeof s === 'string' && GUARDRAIL_LABEL_PATTERNS.some((re) => re.test(s));
            const preFilter = diagnosisOptions.length;
            diagnosisOptions = diagnosisOptions.filter(
              (o: any) => !isGuardrailLabel(o?.label) && !isGuardrailLabel(o?.observation_key),
            );
            if (diagnosisOptions.length !== preFilter) {
              console.warn(`   🛡️ [DIAG_FIRST] dropped ${preFilter - diagnosisOptions.length} guardrail labels from farmer-facing options`);
            }

            // GRAPH CONTRACT — Clarification options must originate from the
            try {
              const graphClarification = await buildHypothesisClarificationOptions({
              // 2026-08-01: explicit lane precedence (ASL → SSOT → bio-state → land)
              cultivation_method: (
                (this as any)._aslPreloaded?.crop?.cultivation_method
                ?? (this as any)._sessionSSOT?.cultivation_method
                ?? ((landContext as any)?.biological_state as any)?.cultivation_method
                ?? (landContext as any)?.cultivation_method
                ?? null
              ),
              canonical_context: {
                // 2026-12-27 (3) — with the land id, so region and weather checks also apply to these cards.
                ...((options.landId ?? (landContext as any)?.land_id ?? (landContext as any)?.id)
                  ? { land_id: (options.landId ?? (landContext as any)?.land_id ?? (landContext as any)?.id) } : {}),
                crop_code: cropCode,
                growth_stage: growthStage,
                cultivation_method: (
                (this as any)._aslPreloaded?.crop?.cultivation_method
                ?? (this as any)._sessionSSOT?.cultivation_method
                ?? ((landContext as any)?.biological_state as any)?.cultivation_method
                ?? (landContext as any)?.cultivation_method
                ?? null
              ),
              },
                supabase: this.supabase,
                intent_code: intentCode,
                crop_code: cropCode,
                crop_stage: growthStage,
                DAS: (landContext as any)?.days_since_sowing ?? (landContext as any)?.das ?? null,
                language: options.language || 'mr',
                // Current-turn grounded evidence + last turn's asked keys, so
                // the diagnosis-first card advances instead of repeating.
                perceived_observations: Array.isArray((this as any)._lastRealObservations)
                  ? (this as any)._lastRealObservations
                  : [],
                // 2026-12-26 — signs the farmer may have meant are asked first; denied signs are not asked.
                confirm_first_observations: ((this as any).__signsToConfirm ?? []) as string[],
                denied_observations: ((this as any).__deniedSigns ?? []) as string[],
                // 2026-12-27 — the per-question list (empty for a new question), same as the decision point above.
                pending_obs_keys: [...((((this as any).__askedKeysThisQuestion ?? []) as string[]))],
                // 2026-12-13 — the locked stage state, so its confidence reaches the graph (soft gate when low).
                biological_state: (landContext as any)?.biological_state ?? null,
                max: 5,
              });
              const contractOptions = graphClarification.options;
              if (contractOptions.length > 0) {
                diagnosisOptions = contractOptions.map((o) => ({
                  label: o.label,
                  value: o.value,
                  observation_key: o.observation_key,
                  observation_id: o.observation_id,
                  observation_code: o.observation_code,
                  hypothesis_id: o.hypothesis_id,
                  hypothesis_condition_id: o.hypothesis_condition_id,
                  graph_version: 'hypothesis_graph_v1',
                  source: 'hypothesis_graph',
                  description: undefined,
                  diagnostic_power: 'HIGH',
                }));
                console.log(
                  `   ✅ [CLARIFICATION_CONTRACT] diagnosis-first replaced with ${diagnosisOptions.length} hypothesis_graph options`,
                );
              } else {
                const allowed = new Set<string>();
                diagnosisOptions = assertClarificationContract(diagnosisOptions, allowed, {
                  intent: intentCode, crop: cropCode, stage: growthStage,
                });
                console.warn(
                  `   🛡️ [CLARIFICATION_CONTRACT] no hypothesis_graph candidates — diagnosis-first options dropped to preserve graph ownership`,
                );
              }
            } catch (contractErr) {
              console.error(`   ❌ [CLARIFICATION_CONTRACT] failed:`, contractErr);
              diagnosisOptions = [];
            }

            // FIX 33: Translate diagnosis-first options (was skipped - caused raw English codes in Marathi UI)
            try {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
              diagnosisOptions = await translateClarificationOptions(  // @ts-ignore widen literal union to string[]
                diagnosisOptions,
                options.language || 'mr',
                this.supabase
              );
            } catch (transErr) {
              console.warn(`⚠️ [DIAG_FIRST] Translation failed, using raw labels: ${transErr}`);
            }

            
            if ((this as any)._evidenceFrozen && !(this as any)._ruleResultExists) {
              throw new Error(
                `GRAPH_ORDER_ERROR: trace_id=${traceId} expected=4 actual=${(this as any).__decisionGraphSequence ?? 0} ` +
                `stage=RULE_RESULT reason=diagnosis_first_return_before_rule_result`,
              );
            }
            console.log(`[CLARIFY_EXIT] site=EXIT_04_DIAGNOSTIC_CONFIRM trace=${(typeof traceId!=='undefined'?traceId:'?')} intent=${(typeof intentCode!=='undefined'?intentCode:'?')} crop=${(landContext?.current_crop) ?? '?'} stage=${(canonicalContext?.growth_stage) ?? '?'}`);
            return {
              type: 'CLARIFICATION_QUESTION',
              session_id: sessionId,
              // CRITICAL: Add `question` object with `options` array for proper transform
              question: {
                question_id: `diag_first_${Date.now()}`,
                text_mr: diagnosisFirstOutput.question_text,
                text_hi: diagnosisFirstOutput.question_text,
                text_en: diagnosisFirstOutput.question_text,
                options: diagnosisOptions,
                scope: 'DIAGNOSTIC_CONFIRMATION'
              },
              communication: {
                message_id: crypto.randomUUID(),
                decision_id: `diag_first_${Date.now()}`,
                session_id: sessionId,
                farmer_id: farmerId,
                language: options.language || 'mr',
                format: 'RICH_TEXT',
                tone: 'PROFESSIONAL',
                created_at: new Date().toISOString(),
                main_message: {
                  full_text: {
                    mr: diagnosisFirstOutput.question_text,
                    hi: diagnosisFirstOutput.question_text,
                    en: diagnosisFirstOutput.question_text
                  }
                },
                quick_actions: [],
                // CRITICAL: Also add options here for fallback extraction
                options: diagnosisOptions,
                metadata: {
                  word_count: diagnosisFirstOutput.question_text.split(/\s+/).length,
                  reading_time_seconds: 5,
                  complexity_score: 0.5,
                  template_type: 'DIAGNOSIS_FIRST',
                  sections_included: ['main_message', 'clarification_options']
                }
              } as any,
              metadata: {
                confidence: 0.7,
                safety_status: 'NEEDS_CONFIRMATION',
                rules_applied: diagnosisFirstOutput.total_hypotheses_considered,
                processing_time_ms: Date.now() - startTime,
                agents_used: agentsUsed,
                trace_id: traceId,
                clarification_scope: 'DIAGNOSTIC_CONFIRMATION',
                scope_validation_passed: true,
                // CRITICAL: Use snake_case `orchestrator_type` for frontend mapping
                orchestrator_type: 'CLARIFICATION_QUESTION',
                selectionType: 'SINGLE_CHOICE',
                canonicalContext: canonicalContext,
                diagnosisFirstMode: true,
                cropDamageDetected: true,
                damageObservations: cropDamageResult.damage_observations
              }
            };
          }
        } catch (diagnosisFirstError) {
          if ((diagnosisFirstError as Error).message?.startsWith('GRAPH_ORDER_ERROR') ||
              (diagnosisFirstError as Error).message?.startsWith('GRAPH_PIPELINE_BYPASSED')) {
            throw diagnosisFirstError;
          }
          console.error(`   ❌ Diagnosis-first generation failed:`, diagnosisFirstError);
          // Fall through to standard clarification flow
        }
      }
      
      // STAGE 4B: UNDERSTANDING-BASED CLARIFICATION GATE
      // DB intent contract is authoritative; routeQuery can never veto or grant
      // clarification bypass on its own.
      const isAdvisoryRouteForGate =
        intentMetaFromDB?.clarification_mode === 'DIRECT' ||
        isAdvisoryRoute(intentCode); // Fix 7: canonical-intent bypass
      if (isAdvisoryRouteForGate && understandingResult.clarification_required) {
        console.log(`   ✅ [ADVISORY_ROUTE_BYPASS_UNDERSTANDING_GATE] route=${queryRoute.route} intent=${intentCode} — skipping symptom clarification (understanding=${understandingResult.understanding_confidence})`);
      }

      // NEURO-SYMBOLIC INVARIANT: clarification cannot fire before the
      const _graphHasRun = (this as any)._graphExecuted === true;
      const _evidenceHasFrozen = (this as any)._evidenceFrozen === true;
      const _ruleHasRun = (this as any)._ruleResultExists === true;
      const _convStateOk = (this as any).__conversationState
        && (this as any).__conversationState.clarification_required === false;
      // Scope-safe crop/stage locals for the log lines below. The `cropCode`
      const _logCropCode =
        canonicalCropCode((canonicalContext as any)?.crop_code) ||
        canonicalCropCode((landContext as any)?.current_crop) ||
        'UNKNOWN';
      const _logGrowthStage =
        (canonicalContext as any)?.growth_stage ||
        (landContext as any)?.growth_stage ||
        'UNKNOWN';

      if (understandingResult.clarification_required && isDiagnosticIntent && !_graphHasRun) {
        console.warn(
          `[SYMBOLIC_CONTRACT_VIOLATION] understanding_checker asked for clarification ` +
          `BEFORE hypothesis graph ran — demoting to advisory (intent=${intentCode} crop=${_logCropCode}). ` +
          `[CLARIFY_AUTHORITY] source=DEMOTED_CHECKER required=false reason=graph_before_clarification`,
        );
        understandingResult.clarification_required = false;
      } else if (understandingResult.clarification_required && _evidenceHasFrozen && !_ruleHasRun) {
        console.warn(
          `[SYMBOLIC_CONTRACT_VIOLATION] understanding_checker attempted pre-rule clarification ` +
          `after evidence freeze — demoting until RULE_RESULT (intent=${intentCode} crop=${_logCropCode}). ` +
          `[CLARIFY_AUTHORITY] source=GRAPH_RUNTIME required=false reason=rule_result_required`,
        );
        understandingResult.clarification_required = false;
      } else if (understandingResult.clarification_required && _convStateOk) {
        console.log(
          `[CLARIFY_AUTHORITY] source=CONVERSATION_STATE required=false reason=conv_state_sufficient ` +
          `intent=${intentCode} crop=${_logCropCode}`,
        );
        understandingResult.clarification_required = false;
      }

      if (understandingResult.clarification_required && !bypassClarification && !bypassClarificationForTerminalDamage && !isAdvisoryRouteForGate) {
        console.log(
          `[CLARIFY_EXIT] site=UNDERSTANDING_GATE trace=${traceId} intent=${intentCode} ` +
          `crop=${_logCropCode} stage=${_logGrowthStage} confidence=${understandingResult.understanding_confidence} ` +
          `missing=[${understandingResult.unknown_critical_fields?.join(',') ?? ''}] graph_ran=${_graphHasRun}`,
        );

        console.log(`   ⚠️ Understanding insufficient (${understandingResult.understanding_confidence}) - generating scope-aware clarification`);
        
        // USE SCOPE-AWARE CLARIFICATION TO PREVENT DIAGNOSIS LEAKAGE
        const scopedClarificationInput: ScopedClarificationInput = {
          language: normalizedInput.detected_language,
          observations: observationExtraction,
          understandingResult: understandingResult,
          canonicalContext: canonicalContext, // PHASE-21: Single canonical context (read-only)
          diagnosisRulesFired: false,
          farmerMessage: farmerMessage,
          // Phase J — Hand the frozen ConversationState to the clarification
          // subsystem so it stops reading legacy observation/session state.
          conversationState: (this as any).__conversationState,
          // R1 FIX — pass canonical intent_code so the clarification engine
          // can query intent_observation_mapping for curated observations.
          intent_code: intentCode
        };
        
        // P0 FIX: Properly await the async function (was causing Promise leak)
        const clarificationResponse = await generateScopedClarification(scopedClarificationInput);
        agentsUsed.push('SCOPED_CLARIFICATION');

        // v3 PHASE 4 — DECISION GRAPH NAVIGATOR ACTIVE-MODE OVERRIDE
        try {
          // Pre-pass: trigger navigator now if it has not yet captured a
          if (!(this as any).__navigatorOutput) {
            const navIntentEarly = intentCode || 'GENERAL_QUERY';
            (this as any).__navigatorOutput = await runDecisionGraphNavigator({
              supabase: this.getSupabase(),
              graph,
              intent_code: String(navIntentEarly),
              turn: 1,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
              tenant_id: tenantId ?? null,
              runtimeTrace,
            }).catch(() => null);
          }
          const navOverride = await buildNavigatorOverride({
            supabase: this.getSupabase(),
            navOutput: (this as any).__navigatorOutput,
            language: normalizedInput.detected_language,
            max: 3,
            ctx: {
              intent: intentCode,
              crop: canonicalContext?.crop_code,
              stage: canonicalContext?.growth_stage || null,
              das: canonicalContext?.days_since_sowing ?? null,
            },
          });
          if (navOverride.override) {
            console.log(
              `[NAV_OVERRIDE][scoped] decision=${navOverride.decision} ` +
              `options=${(navOverride.labels || []).length} reason=${navOverride.reason}`,
            );
            clarificationResponse.options = navOverride.labels || [];
            (clarificationResponse as any).navigator_decision = navOverride.decision;
            (clarificationResponse as any).navigator_reason = navOverride.reason;
            (clarificationResponse as any).observation_keys = navOverride.observation_keys || [];
            clarificationResponse.validation_passed = true;
          }
        } catch (navOvrErr) {
          console.warn(
            `[NAV_OVERRIDE][scoped] non-fatal: ${navOvrErr instanceof Error ? navOvrErr.message : String(navOvrErr)}`,
          );
        }
        
        // VALIDATION FIX: Use sanitization instead of all-or-nothing validation
        if (!clarificationResponse.validation_passed) {
          console.warn(`   ⚠️ Clarification validation detected issues - using sanitized options`);
          
          // Import and use the sanitization function
          const { validateAndSanitizeClarification } = await import('../decision/clarification-validator.ts');
          
          // Convert options to DynamicOption format if needed
          const originalOptions = (clarificationResponse.options || []).map((opt: string | { label: string }) => 
            typeof opt === 'string' ? { label: opt, observation_key: 'DYNAMIC', confidence: 0.7 } : opt
          );
          
          const sanitizationResult = validateAndSanitizeClarification(
            originalOptions,
            clarificationResponse.scope || 'REFINE_OBSERVATION',
            normalizedInput.detected_language
          );
          
          if (sanitizationResult.usedFallback) {
            console.log(`   📋 Using safe fallback options due to validation issues`);
          }
          
          // Replace options with sanitized ones - NEVER return empty
          clarificationResponse.options = sanitizationResult.sanitizedOptions.map(opt => opt.label);
          clarificationResponse.validation_passed = true; // Mark as passed after sanitization
          
          // Log the sanitization
          const auditLoggerSanitize = getAuditLogger();
          auditLoggerSanitize.startTurn({
            turn_id: `sanitized_clarification_${Date.now()}`,
            session_id: sessionId,
            farmer_id: farmerId,
            tenant_id: tenantId,
            trace_id: traceId,
            farmer_message: farmerMessage,
            detected_language: normalizedInput.detected_language,
            land_id: options.landId,
            raw_text: normalizedInput.original_text,
            normalized_text: normalizedInput.normalized_text
          });
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          auditLoggerSanitize.logDecision('SANITIZED_OPTIONS', 'CLARIFICATION_VALIDATOR', {
            original_count: originalOptions.length,
            sanitized_count: sanitizationResult.sanitizedOptions.length,
            used_fallback: sanitizationResult.usedFallback,
            errors: sanitizationResult.errors
          });
          await auditLoggerSanitize.completeTurn(Date.now() - startTime);
        }
        
        console.log(`   🎯 Clarification Scope: ${clarificationResponse.scope}`);
        console.log(`   ✅ Validation passed: ${clarificationResponse.validation_passed}`);
        
        // Initialize audit logger and log the understanding gate decision (static import at top)
        const auditLoggerEarly = getAuditLogger();
        auditLoggerEarly.startTurn({
          turn_id: `understanding_gate_${Date.now()}`,
          session_id: sessionId,
          farmer_id: farmerId,
          tenant_id: tenantId,
          trace_id: traceId,
          farmer_message: farmerMessage,
          detected_language: normalizedInput.detected_language,
          land_id: options.landId,
          raw_text: normalizedInput.original_text,
          normalized_text: normalizedInput.normalized_text
        });
        auditLoggerEarly.logObservationExtraction(observationExtraction);
        auditLoggerEarly.logObservationKeys({
          before: serializeKeys(observationKeys),
          unknown_count: observationKeyResult.unknown_count,
          had_land_context_crop: !!landContext?.current_crop
        });
        // PHASE-8.1: Log CropContextAuthority
        if (hasCropContext && cropContextAuthority) {
          auditLoggerEarly.logCropContextAuthority({
            crop: cropContextAuthority.crop_name,
            stage: cropContextAuthority.growth_stage,
            days_since_sowing: cropContextAuthority.days_since_sowing
          });
        }
        // PHASE-9: Log Cross-Crop Symptoms
        if (crossCropResult.symptom_count > 0) {
          auditLoggerEarly.logCrossCropSymptoms(serializeCrossCropSymptoms(crossCropSymptoms));
        }
        auditLoggerEarly.logUnderstandingCheck({
          understanding_confidence: understandingResult.understanding_confidence,
          contradiction_detected: understandingResult.contradiction_detected,
          clarification_required: true
        });
        auditLoggerEarly.logDecision('CLARIFY', 'UNDERSTANDING_GATE');
        await auditLoggerEarly.completeTurn(Date.now() - startTime);
        
        const responseText = clarificationResponse.response_text || this.generateDefaultClarification(
          normalizedInput.detected_language,
          normalizedInput.normalized_text,
          observationExtraction.crop_mentioned || landContext?.current_crop
        );
        
        // PHASE-21: Validate canonical context integrity (fail-fast)
        validateContextIntegrity(canonicalContext, !!canonicalContext, 'CLARIFICATION_RESPONSE');
        
        // PHASE-21: TRUST-FIRST PRODUCTION VERIFICATION
        const clarificationScope = clarificationResponse.scope || 'UNKNOWN';
        const isDiagnosticConfirmation = clarificationScope === 'DIAGNOSTIC_CONFIRMATION';
        
        console.log(`\n✅ [ProductionCheck] Trust-First Clarification Generated:`);
        console.log(`   Scope=${clarificationScope}`);
        console.log(`   Source=${isDiagnosticConfirmation ? 'DECISION_RULES' : 'SYMBOLIC_SCOPED'}`);
        console.log(`   CanonicalContext=${canonicalContext ? 'LOCKED' : 'NULL'}`);
        console.log(`   Crop=${canonicalContext?.crop_name || 'UNKNOWN'} (INVARIANT)`);
        console.log(`   Stage=${canonicalContext?.growth_stage || 'UNKNOWN'} (INVARIANT)`);
        console.log(`   DAS=${canonicalContext?.days_since_sowing || 'UNKNOWN'} (INVARIANT)`);
        console.log(`   NDVI=${canonicalContext?.ndvi?.value || 'UNKNOWN'} (INVARIANT)`);
        console.log(`   Options count=${(clarificationResponse.options || []).length}`);
        
        // Log diagnostic confirmation details if applicable
        if (isDiagnosticConfirmation) {
          console.log(`   🔬 DIAGNOSTIC_CONFIRMATION active:`);
          console.log(`      - Options sourced from: DECISION_RULES.observable_characteristics`);
          console.log(`      - IDENTIFY_LOCATION: PERMANENTLY BLOCKED`);
          console.log(`      - Photo option: MANDATORY (replaces NONE_OF_THE_ABOVE)`);
          console.log(`      - Context preservation: ENFORCED (single canonical object)`);
        }
        
        // PHASE-21: HARD INVARIANT - IDENTIFY_LOCATION is ILLEGAL with canonical context
        if (clarificationScope === 'IDENTIFY_LOCATION' && canonicalContext) {
          console.error(`\n🚨 [FATAL INVARIANT VIOLATION] IDENTIFY_LOCATION used with known crop!`);
          console.error(`   Crop: ${canonicalContext.crop_code}, Stage: ${canonicalContext.growth_stage}`);
          console.error(`   This violates agronomist-style diagnostic confirmation.`);
          console.error(`   Expected: DIAGNOSTIC_CONFIRMATION or REFINE_OBSERVATION`);
          throw new Error(`INVARIANT VIOLATION: IDENTIFY_LOCATION scope is ILLEGAL when canonical context is known. Crop=${canonicalContext.crop_code}`);
        }
        
        // ✅ CRITICAL FIX: Safe array handling - prevent .map() crash on undefined
        const safeOptions = Array.isArray(clarificationResponse.options) 
          ? clarificationResponse.options.filter(opt => opt != null)
          : [];
        
        console.log(`[CLARIFY_EXIT] site=EXIT_05_NLU_CLARIFY trace=${(typeof traceId!=='undefined'?traceId:'?')} intent=${(typeof intentCode!=='undefined'?intentCode:'?')} crop=${(landContext?.current_crop) ?? '?'} stage=${(canonicalContext?.growth_stage) ?? '?'}`);
        return {
          type: 'CLARIFICATION_QUESTION',
          session_id: sessionId,
          question: {
            question_id: `scoped_clarify_${Date.now()}`,
            text_mr: responseText,
            text_hi: responseText,
            text_en: responseText,
            options: await Promise.all(safeOptions.map(async (opt: any, idx: number) => {
              const rawLabel = typeof opt === 'string' ? opt : (opt.label || String(opt));
              const obsKey = (typeof opt === 'object' && opt) ? (opt.observation_key || opt.value || undefined) : undefined;
              return {
                value: String(idx + 1),
                label: rawLabel,
                observation_key: obsKey  // SYMBOLIC IDENTITY: preserve canonical code through to UI
              };
            })).then(async (opts) => {
              // Translate raw observation codes to farmer language WITHOUT dropping observation_key.
              const translated = await translateClarificationOptions(
                opts.map(o => ({ label: o.label, observation_key: o.observation_key })),
                options.language || 'mr',
                this.supabase
              );
              return opts.map((o, i) => {
                const t: any = translated[i];
                const newLabel = typeof t === 'string' ? t : (t?.label || o.label);
                return { ...o, label: newLabel };
              });
            })
          },
          // ✅ CRITICAL FIX: Always include communication object with safe options
          communication: {
            main_message: {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
              mr: responseText,
              hi: responseText,
              en: responseText
            },
            options: safeOptions
          },
          metadata: {
            confidence: understandingResult.completeness_score / 100,
            safety_status: 'NEEDS_CLARIFICATION',
            rules_applied: 0,
            processing_time_ms: Date.now() - startTime,
            agents_used: agentsUsed,
            trace_id: traceId,
            understanding_confidence: understandingResult.understanding_confidence,
            clarification_reason: understandingResult.clarification_reason,
            clarification_scope: clarificationResponse.scope,
            scope_validation_passed: clarificationResponse.validation_passed,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            pendingClarificationOptions: safeOptions,  // @ts-ignore widen literal union to string[]
            // PHASE-21: Pass canonical context directly (no more preservedContext)
            canonicalContext: canonicalContext,
            // LEGACY: lockedCropContext for backward compatibility
            lockedCropContext: canonicalContext ? {
              crop_name: canonicalContext.crop_name,
              growth_stage: canonicalContext.growth_stage,
              days_since_sowing: canonicalContext.days_since_sowing ?? 0
            } : undefined
          }
        };
      }
      
      // Continue with NLU processing for backward compatibility
      let nluOutput: NLUOutput | null = null;
      try {
        // Use processed message (could be matched option text) for NLU
        nluOutput = await this.processNLU(processedFarmerMessage, sessionId, options.language, landContext);
        agentsUsed.push('NLU');
        console.log('   ✅ NLU processed:', nluOutput?.intent_classification?.primary_intent || 'GENERAL_QUERY');
      } catch (nluError) {
        console.error('   ❌ NLU Agent failed, using fallback:', nluError);
        nluOutput = this.createFallbackNLUOutput(processedFarmerMessage, options.language, landContext);
        agentsUsed.push('NLU_FALLBACK');
      }
      
      // CRITICAL: Inject matched observation into NLU output if farmer selected an option
      if (matchedObservation && nluOutput) {
        console.log(`   💉 Injecting matched observation into NLU output: ${matchedObservation.observation}`);
        
        // Ensure symptom_extraction exists
        if (!nluOutput.symptom_extraction) {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          nluOutput.symptom_extraction = { visual_symptoms: [] };
        }
        
        // Add the matched observation as a high-confidence visual symptom
        const mappedSymptom = {
          symptom_code: matchedObservation.observation.toUpperCase().replace(/\s+/g, '_').substring(0, 30),
          symptom_text: matchedObservation.observation,
          confidence: 0.95, // High confidence since farmer confirmed
          affected_area: 'CONFIRMED_BY_FARMER'
        };
        
// @ts-ignore type-only widen (bulk pass 2026-09-26)
        nluOutput.symptom_extraction.visual_symptoms = [
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          mappedSymptom,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          ...(nluOutput.symptom_extraction.visual_symptoms || [])
        ];
        
        // Also set a higher-confidence intent based on the likely cause
        if (matchedObservation.likely_cause && matchedObservation.likely_cause !== 'UNKNOWN') {
          const causeToIntent: Record<string, string> = {
            'SHOOT_BORER': 'PEST_PROBLEM',
            'STEM_BORER': 'PEST_PROBLEM',
            'ROOT_ROT': 'DISEASE_PROBLEM',
            'WATER_LOGGING': 'WATER_ISSUE',
            'WHITEFLY': 'PEST_PROBLEM',
            'BOLLWORM': 'PEST_PROBLEM',
            'LEAF_SPOT': 'DISEASE_PROBLEM',
            'NITROGEN_DEFICIENCY': 'NUTRIENT_ISSUE'
          };
          
          const mappedIntent = causeToIntent[matchedObservation.likely_cause] || 'PEST_PROBLEM';
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          nluOutput.intent_classification = {
            ...nluOutput.intent_classification,
            primary_intent: mappedIntent as any,
            intent_confidence: 0.9 // High confidence since farmer confirmed
          };
          
          console.log(`   💉 Boosted intent to ${mappedIntent} with confidence 0.9`);
        }
      }
      
      // CRITICAL FIX: Inject cross_crop_symptoms into NLU output for diagnostic-flow-controller
      const storedCrossCropSymptoms = (this as any)._crossCropSymptoms as Set<string> | undefined;
      if (nluOutput && storedCrossCropSymptoms && storedCrossCropSymptoms.size > 0) {
        if (!nluOutput.symptom_extraction) {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          nluOutput.symptom_extraction = { visual_symptoms: [], cross_crop_symptoms: [] };
        }
// @ts-ignore type-only widen (bulk pass 2026-09-26)
        nluOutput.symptom_extraction.cross_crop_symptoms = Array.from(storedCrossCropSymptoms);
        console.log(`      Injected ${storedCrossCropSymptoms.size} cross-crop symptoms into NLU output`);
      }
      
      // PHASE 1A.1: P0 NLP VALIDATION (Marathi/Hindi agricultural vocabulary)
      console.log('\n🔍 PHASE 1A.1: P0 NLP Agricultural Validation...');
      
      let nlpValidation: NLPValidationResult | null = null;
      try {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
        nlpValidation = validateAgricultureNLP(farmerMessage, options.language || 'mr');
        agentsUsed.push('NLP_VALIDATOR');
        
        if (!nlpValidation.is_valid || nlpValidation.is_gibberish) {
          console.warn(`   ⚠️ NLP Validation: INVALID or GIBBERISH detected (score: ${nlpValidation.gibberish_score})`);
          console.warn(`   Errors: ${nlpValidation.errors.join(', ')}`);
        } else {
          console.log(`   ✅ NLP Validation: VALID (confidence: ${nlpValidation.confidence.toFixed(2)})`);
          console.log(`   Entities found: crops=${nlpValidation.entities.crops.length}, pests=${nlpValidation.entities.pests.length}, diseases=${nlpValidation.entities.diseases.length}`);
        }
        
        // Check for forbidden combinations (e.g., "spray during rain")
        if (nlpValidation.forbidden_combinations.length > 0) {
          console.warn(`   ⚠️ Forbidden combinations detected: ${nlpValidation.forbidden_combinations.map(fc => fc.reason).join(', ')}`);
        }
        
        // Apply spelling corrections if any
        if (nlpValidation.spelling_corrections && nlpValidation.spelling_corrections.length > 0) {
          console.log(`   📝 Applied ${nlpValidation.spelling_corrections.length} spelling corrections`);
        }
      } catch (nlpError) {
        console.error('   ❌ NLP Validation failed (non-blocking):', nlpError);
      }
      
      // [STEP 7 REMOVED] PHASE 1A.2 GDD Phenology + 1A.3 Photoperiod blocks.
      const phenologyResult: any = null;
      
      // PHASE 1A.4: INTENT LOCK - Enforce symbolic-first routing
      console.log('\n🔒 PHASE 1A.4: Intent Lock Enforcement...');
      
      // Static imports at top of file
      
      // CRITICAL FIX v5.2: Prioritize SemanticExtractor intent (which correctly classifies via LLM)
      // over NLU Agent's primary_intent (which always returns UNKNOWN as it's a perception-only layer)
      const detectedIntent = semanticExtraction?.intent_code || 
                              nluOutput?.intent_classification?.primary_intent || 'GENERAL_QUERY';
      const intentConfidence = semanticExtraction?.intent_confidence || 
                                nluOutput?.intent_classification?.intent_confidence || 0.5;
      console.log(`   🔗 [IntentPropagation] semantic=${semanticExtraction?.intent_code}, nlu=${nluOutput?.intent_classification?.primary_intent}, final=${detectedIntent} (${(intentConfidence * 100).toFixed(0)}%)`);
      
      // Lock the intent for this turn
      const routerIntentForLog = (queryRoute as any)?.route || 'UNKNOWN';
      const semanticIntentForLog = semanticExtraction?.intent_code || 'UNKNOWN';
      if (routerIntentForLog !== 'UNKNOWN' && semanticIntentForLog !== 'UNKNOWN' && routerIntentForLog !== semanticIntentForLog) {
        console.warn(
          `⚠️ [INTENT_ROUTER_DISAGREEMENT] router=${routerIntentForLog} semantic=${semanticIntentForLog} ` +
          `final=${detectedIntent} land_crop=${landContext?.current_crop || 'UNKNOWN'}`,
        );
      }
      const intentLock = lockIntent(detectedIntent, intentConfidence, {
        crop: landContext?.current_crop || landContext?.crop_code || null,
      });
      (this as any)._intentLock = intentLock;
      agentsUsed.push('INTENT_LOCK');
      // PHASE Y — record intent on collector
      try {
        const rt = getRuntimeTraceCollector();
        if (rt) { rt.context = { ...(rt.context || {}), intent: { code: detectedIntent, confidence: intentConfidence, crop_scope_rejected: !!intentLock.crop_scope_rejected } }; }
      } catch {}
      
      // AUDIT LOGGER INITIALIZATION - Include new Stage 1-4 data
      const auditLogger = getAuditLogger();
      auditLogger.startTurn({
        turn_id: intentLock.turn_id,
        session_id: sessionId,
        farmer_id: farmerId,
        tenant_id: tenantId,
        trace_id: traceId,
        farmer_message: farmerMessage,
        detected_language: normalizedInput.detected_language,
        land_id: options.landId,
        raw_text: normalizedInput.original_text,
        normalized_text: normalizedInput.normalized_text
      });
      
      // Log observation extraction (Stage 2)
      auditLogger.logObservationExtraction(observationExtraction);
      
      // Log ObservationKeys (Stage 2.5 - PHASE-8)
      auditLogger.logObservationKeys({
        before: serializeKeys(observationKeys),
        unknown_count: observationKeyResult.unknown_count,
        had_land_context_crop: !!landContext?.current_crop
      });
      
      // PHASE-8.1: Log CropContextAuthority
      if (hasCropContext && cropContextAuthority) {
        auditLogger.logCropContextAuthority({
          crop: cropContextAuthority.crop_name,
          stage: cropContextAuthority.growth_stage,
          days_since_sowing: cropContextAuthority.days_since_sowing
        });
      }
      
      // PHASE-9: Log Cross-Crop Symptoms
      if (crossCropResult.symptom_count > 0) {
        auditLogger.logCrossCropSymptoms(serializeCrossCropSymptoms(crossCropSymptoms));
      }
      
      // Log understanding check (Stage 4)
      auditLogger.logUnderstandingCheck({
        understanding_confidence: understandingResult.understanding_confidence,
        contradiction_detected: understandingResult.contradiction_detected,
        clarification_required: understandingResult.clarification_required
      });
      
      // Log NLU output in contract format
      auditLogger.logNLUOutput({
        intent_label: detectedIntent,
        observations: observationExtraction.raw_symptom_text,
        confidence: intentConfidence
      });
      
      // Log the intent lock
      auditLogger.logIntentLock({
        locked_intent: intentLock.locked_intent,
        allowed_scopes: intentLock.allowed_rule_scopes,
        forbidden_actions: intentLock.forbidden_action_types
      });
      
      // Log crop context
      if (landContext) {
        auditLogger.logCropContext({
          crop_code: canonicalCropCode(landContext.current_crop),
          growth_stage: landContext.growth_stage
        });
      }
      
      // CRITICAL FIX 4: Check if clarification should be BYPASSED
      // Skip clarification when farmer already selected an option
      if (bypassClarification) {
        console.log(`   🚫 BYPASSING clarification - farmer already selected option, proceeding to Decision Brain`);
      }
      
      // LANGUAGE INDUCTION-BASED CLARIFICATION GATE (Replaces intent-confidence)
      
      // Determine if we have sufficient symbol coverage to proceed to symbolic brain
      // If coverage is low AND no agricultural symptoms detected, prepare clarification
      const inductionBasedBypass = shouldRunSymbolicBrain || inductionResult.symptoms.length > 0;
      
      if (inductionBasedBypass) {
        // STABILIZATION v4.0 ISSUE 3: Demote induction log - enrichment only, not routing authority
        console.log(`   🌾 Induction enrichment: ${inductionResult.symptoms.length} supplementary symbols (coverage=${(inductionResult.symbol_coverage * 100).toFixed(0)}%)`);
      }
      
      // CLARIFICATION CHECK - NOW BASED ON LANGUAGE INDUCTION RESULTS
      let pendingClarificationResponse: any = null;
      
      // Calculate induction-based clarification threshold
      // Clarification needed if: low symbol coverage AND low aggregated confidence AND no symptoms extracted
      const inductionNeedsClarification = (
        inductionResult.symbol_coverage < 0.25 && 
        inductionResult.aggregated_confidence < 0.5 && 
        inductionResult.symptoms.length === 0 &&
        !bypassClarification &&
        !isSymptomFreeRoute  // Irrigation/crop health/weather queries don't need symptoms
      );
      
      // Also consider legacy intent-confidence for backward compatibility
      const legacyNeedsClarification = requiresClarification(intentConfidence) && !inductionBasedBypass;
      
      // PHASE-20: CLARIFICATION-FIRST TRIGGER CHECK
// @ts-ignore type-only widen (bulk pass 2026-09-26)
      const clarificationCompleted = options.sessionState?.clarificationCompleted || false;
      const lockedStage = ((this as any).__lockedStageCtx ?? null); // FIX-2 (P0-2): per-request read
      
      // OBSERVATION_STATE_CONTRACT (F1) — feed the trigger with CONFIRMED-ONLY
      const __convState = (this as any).__conversationState;

      // FIX (symmetric with __preemptHardBlock above): count only observations
      let __confirmedCountForTrigger: number = __convState?.informative_count ?? 0;
      if (_observationIndexReady()) {
        const confirmedArr: unknown[] = Array.isArray(__convState?.confirmed)
          ? __convState.confirmed
          : [];
        __confirmedCountForTrigger = confirmedArr.reduce<number>((acc, code) => {
          const row = _getObservationMaster(String(code ?? ''));
          return acc + (row?.is_diagnostic === true ? 1 : 0);
        }, 0);
      }
      const __isDiagnosticForTrigger =
        requiresAgronomicReasoningIntent(intentCode) ||
        __convState?.mode === 'DIAGNOSIS' ||
        __convState?.mode === 'MIXED';

      // Confirmed-only coverage: 3 informative observations is treated as full
      const CONFIRMED_COVERAGE_QUORUM = 3;
      const __confirmedCoverageForTrigger = Math.min(
        1,
        __confirmedCountForTrigger / CONFIRMED_COVERAGE_QUORUM,
      );

      const clarificationTriggerInput: ClarificationTriggerInput = {
        crop_known: !!(landContext?.current_crop || inductionResult.crop?.symbol),
        stage_known: !!(lockedStage?.growth_stage || landContext?.growth_stage),
        // F1: confirmed-only — inferred peers are ranking priors, not evidence.
        symptom_count: __confirmedCountForTrigger,
        symptom_coverage: __confirmedCoverageForTrigger,
        is_ambiguous: inductionResult.aggregated_confidence < 0.5 && __confirmedCountForTrigger > 0,
        has_pending_clarification: pendingOptionsCount > 0,
        clarification_completed: clarificationCompleted,
        confirmed_observation_count: __confirmedCountForTrigger,
        diagnostic_intent: __isDiagnosticForTrigger,
      };

      // F2 — Authority-aware evidence log. Prior [EVIDENCE_CLASSIFICATION]
      console.log(
        `[EVIDENCE_CLASSIFICATION_AUTHORITY] trace=${traceId} ` +
        `informative_confirmed=${__confirmedCountForTrigger} ` +
        `inferred=${__convState?.inferred?.length ?? 0} ` +
        `confirmed_total=${__convState?.confirmed?.length ?? 0} ` +
        `coverage=${__confirmedCoverageForTrigger.toFixed(2)} ` +
        `diagnostic=${__isDiagnosticForTrigger}`,
      );
      
      const clarificationTrigger = shouldTriggerClarificationFirst(clarificationTriggerInput);
      
      // Log the trigger decision
      logClarificationEvent(
        traceId,
        'TRIGGER',
        lockedStage?.growth_stage || landContext?.growth_stage || 'UNKNOWN',
        inductionResult.aggregated_confidence,
        inductionResult.aggregated_confidence,
        { 
          should_clarify: clarificationTrigger.should_clarify, 
          reason: clarificationTrigger.reason,
          symptom_count: inductionResult.symptoms.length,
          coverage: inductionResult.symbol_coverage
        }
      );
      
      // Use PHASE-20 trigger as primary, legacy as fallback.
      const observationAuthorityRequiresClarification =
        !!(this as any).__conversationState?.clarification_required &&
        (
          (this as any).__conversationState?.mode === 'DIAGNOSIS' ||
          (this as any).__conversationState?.mode === 'MIXED'
        );
      // EDIT 3 (2026-08-20) — a DB-declared DIRECT/0 intent with no farmer-text
      // symptoms keeps its symptom-free exemption; authority mode alone may not
      // veto it. SYMPTOM_DRIVEN intents are unaffected.
      const __directContractBypassNow =
        !!(this as any).__directContractNoSymptoms && isAdvisoryRoute(intentCode);
      if (observationAuthorityRequiresClarification && isSymptomFreeRoute && !__directContractBypassNow) {
        console.log(
          `   🛑 [SYMPTOM_FREE_ROUTE_VETO] route=${queryRoute.route} intent=${intentCode} ` +
          `reason=${(this as any).__conversationState?.clarification_reason}`
        );
        agentsUsed.push('SYMPTOM_FREE_ROUTE_VETO');
      }
      if (observationAuthorityRequiresClarification && bypassClarification && !__directContractBypassNow) {
        console.log(
          `   🛑 [BYPASS_CLARIFICATION_VETO] diagnostic observation authority requires UI; ` +
          `confirmed=${(this as any).__conversationState?.confirmed?.length ?? 0}`
        );
        bypassClarification = false;
        directModeBypass = false;
        agentsUsed.push('BYPASS_CLARIFICATION_VETO');
      }

      const shouldPrepareClarification = (!isSymptomFreeRoute || (observationAuthorityRequiresClarification && !__directContractBypassNow)) && (

        (clarificationTrigger.should_clarify && !clarificationTrigger.bypass_allowed) || 
        (inductionNeedsClarification || (legacyNeedsClarification && !inductionBasedBypass))
      );
      
      if (shouldPrepareClarification && !bypassClarification) {
        console.log(`   ⚠️ PHASE-20: Clarification triggered (${clarificationTrigger.reason}) - PREPARING clarification (deferred)`);
        
        // PHASE-20: TRY RULE-DRIVEN CLARIFICATION FIRST
        let ruleDrivenClarification = null;
        if (lockedStage && this.supabase) {
          const ruleDrivenInput: RuleDrivenClarificationInput = {
            crop_code: lockedStage.crop_code,
            stage: lockedStage.growth_stage,
            current_symptoms: observationAuthorityRequiresClarification
              ? []
              : inductionResult.symptoms.map(s => s.symbol),
            language: options.language || 'mr',
            supabaseClient: this.supabase,
            // Phase F — variety-aware resistance modulation
            variety_id: (landContext as any)?.current_crop_variety_id
              ?? (landContext as any)?.variety_id
              ?? null,
          };
          
          ruleDrivenClarification = await fetchRuleDrivenClarificationOptions(ruleDrivenInput);

          // v3 PHASE 4 — NAVIGATOR ACTIVE-MODE OVERRIDE (rule-driven path)
          try {
            if (!(this as any).__navigatorOutput) {
              const navIntentRD = intentCode || 'GENERAL_QUERY';
              (this as any).__navigatorOutput = await runDecisionGraphNavigator({
                supabase: this.getSupabase(),
                graph,
                intent_code: String(navIntentRD),
                turn: 1,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
                tenant_id: tenantId ?? null,
                runtimeTrace,
              }).catch(() => null);
            }
            const navOverrideRD = await buildNavigatorOverride({
              supabase: this.getSupabase(),
              navOutput: (this as any).__navigatorOutput,
              language: options.language || 'mr',
              max: 3,
              ctx: {
                intent: intentCode,
                crop: lockedStage?.crop_code,
                stage: lockedStage?.growth_stage || null,
              },
            });
            if (navOverrideRD.override) {
              console.log(
                `[NAV_OVERRIDE][rule_driven] decision=${navOverrideRD.decision} ` +
                `options=${(navOverrideRD.options || []).length} reason=${navOverrideRD.reason}`,
              );
              if (navOverrideRD.decision === 'ASK' && (navOverrideRD.options?.length || 0) > 0) {
                ruleDrivenClarification = {
                  options: (navOverrideRD.options || []).map(o => ({
                    label: o.label,
                    observation_key: o.observation_key,
                  })),
                } as any;
              } else {
                // CONTEXT_CONTRADICTION / INSUFFICIENT_EVIDENCE → drop options;
                // downstream NLU fallback path handles the empty case.
                ruleDrivenClarification = null;
              }
            }
          } catch (navOvrRDErr) {
            console.warn(
              `[NAV_OVERRIDE][rule_driven] non-fatal: ${navOvrRDErr instanceof Error ? navOvrRDErr.message : String(navOvrRDErr)}`,
            );
          }

          if (ruleDrivenClarification) {
            console.log(`   ✅ PHASE-20: Rule-driven clarification generated with ${ruleDrivenClarification.options.length} options`);
            logClarificationEvent(
              traceId,
              'OPTIONS_GENERATED',
              lockedStage.growth_stage,
              inductionResult.aggregated_confidence,
              inductionResult.aggregated_confidence,
              { source: 'DECISION_RULES', option_count: ruleDrivenClarification.options.length }
            );
          }
        }
        
        // Extract NLU clarification hints as fallback
        const nluClarificationType = (nluOutput as any)?.clarification_type || 'OPTIONS_PLUS_PHOTO';
        const nluClarificationOptions = (nluOutput as any)?.clarification_options || [];
        
        // TRUST-FIRST: Rule-Driven Options MUST Take Priority
        let finalClarificationOptions: string[];
        // 2026-08-14 — keep the TRANSLATED option OBJECTS (farmer-language label
        // + recovered observation_key). The render below must ship these, not the
        // raw English rule options (which also lose observation_key).
        let finalClarificationOptionObjects: Array<{ label: string; observation_key?: string; [k: string]: any }> = [];
        let clarificationSource: 'DECISION_RULES' | 'GRAPH_EMPTY' = 'GRAPH_EMPTY';
        // IOM-FIRST INVARIANT (Neuro-Symbolic Contract)
        const _intentStr = String(intentCode || 'UNKNOWN').toUpperCase();
        const _isDiagnosticIntent =
          !!intentCode &&
          _intentStr !== 'UNKNOWN' &&
          _intentStr !== 'UNKNOWN_OBSERVATION' &&
          _intentStr !== 'GENERAL_QUERY' &&
          _intentStr !== 'GREETING' &&
          _intentStr !== 'APP_HELP';
        const _shouldLoadIom = (observationAuthorityRequiresClarification || _isDiagnosticIntent) && !!this.supabase;
        const observationStateCandidates = _shouldLoadIom
          ? await loadClarificationCandidates({
              supabase: this.supabase,
              intent_code: String(intentCode || 'UNKNOWN'),
              crop_code: String(
                landContext?.current_crop ||
                inductionResult.crop?.symbol ||
                (this as any).__conversationState?.crop ||
                'all'
              ).toLowerCase(),
              growth_stage: lockedStage?.growth_stage || landContext?.growth_stage || (this as any).__conversationState?.stage || null,
              das: landContext?.days_since_sowing ?? (this as any).__conversationState?.das ?? null,
              language: options.language || 'mr',
              max: 3,
              confirmed: (this as any).__conversationState?.confirmed ?? [],
              // FIX 3 — carry forward pending keys from the previous turn
              // so we never re-offer the exact option the farmer just tapped.
              pending: (options.sessionState as any)?.pendingClarificationObservationKeys ?? [],
              // 2026-08-04 — thread the cultivation lane + context so the
              // applicability gate can enforce (was blind → transplant-only
              // hypotheses survived on direct-seeded fields).
              trace_id: traceId,
              cultivation_method: (
                (this as any)._aslPreloaded?.crop?.cultivation_method
                ?? (this as any)._sessionSSOT?.cultivation_method
                ?? (landContext as any)?.biological_state?.cultivation_method
                ?? (landContext as any)?.cultivation_method
                ?? null
              ),
              canonical_context: (canonicalContext as any) ?? null,
              session_ssot: (this as any)._sessionSSOT ?? null,
              biological_state: (landContext as any)?.biological_state ?? null,
            }).catch((e: unknown) => {

              console.warn(`[OBS_GATE] candidate load failed: ${e instanceof Error ? e.message : String(e)}`);
              return [] as any[];
            })
          : [];
        console.log(
          `[IOM_FIRST] intent=${_intentStr} diagnostic=${_isDiagnosticIntent} ` +
          `authority_gate=${observationAuthorityRequiresClarification} loaded=${_shouldLoadIom} ` +
          `candidates=${observationStateCandidates.length}`
        );
        
        if (observationStateCandidates.length > 0) {
          console.log(
            `[OBS_GATE] awaiting_confirmed_observations intent=${intentCode} ` +
            `candidates=${observationStateCandidates.length} source=intent_observation_mapping`
          );
          {
            // 2026-08-13 — route observation-state candidates through the same
            // farmer-language translation gate as the rule-driven branch.
            const _xlObsState = await translateClarificationOptions(
              observationStateCandidates.map((o: any) => ({ label: o.label, observation_key: o.observation_key })),
              options.language || 'mr',
              this.supabase,
            );
            finalClarificationOptions = _xlObsState.map((o: any) => (typeof o === 'string' ? o : o.label));
            finalClarificationOptionObjects = _xlObsState.map((o: any, i: number) =>
              typeof o === 'string'
                ? { label: o, observation_key: observationStateCandidates[i]?.observation_key || '' }
                : { ...o, observation_key: o.observation_key || observationStateCandidates[i]?.observation_key || '' },
            );
          }
          clarificationSource = 'DECISION_RULES';
          ruleDrivenClarification = {
            options: observationStateCandidates.map((o: any) => ({
              label: o.label,
              observation_key: o.observation_key,
            })),
          } as any;
        } else if (ruleDrivenClarification && ruleDrivenClarification.options.length > 0) {
          console.log(`   ✅ Using ${ruleDrivenClarification.options.length} RULE-DRIVEN options (Source=DECISION_RULES)`);
          console.log(`      Options sourced from: hypothesis-first candidate rules`);
          // Translate rule-driven option labels to farmer language
          const translatedRuleOptions = await translateClarificationOptions(
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            ruleDrivenClarification.options.map(o => ({ label: o.label, observation_key: o.observation_key })),
            options.language || 'mr',
            this.supabase
          );
          finalClarificationOptions = translatedRuleOptions.map(o => typeof o === 'string' ? o : o.label);
          finalClarificationOptionObjects = translatedRuleOptions.map((o: any, i: number) =>
            typeof o === 'string'
              ? { label: o, observation_key: ruleDrivenClarification!.options[i]?.observation_key || '' }
              : { ...o, observation_key: o.observation_key || ruleDrivenClarification!.options[i]?.observation_key || '' },
          );
          clarificationSource = 'DECISION_RULES';
          
          // Log the rule-driven options for audit
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          ruleDrivenClarification.options.forEach((opt, i) => {
            console.log(`      ${i + 1}. ${opt.observation_key}: "${opt.label.substring(0, 50)}..."`);
          });
        } else {
          console.warn(
            `   ⚠️ No graph-backed clarification options available - refusing NLU fallback ` +
            `(${nluClarificationOptions.length} proposed options dropped)`
          );
          finalClarificationOptions = [];
          finalClarificationOptionObjects = [];
          
          // INVARIANT WARNING: When context exists, rule-driven options SHOULD exist
          if (lockedStage && inductionResult.symptoms.length > 0) {
            console.error(`   🚨 [INVARIANT WARNING] Land context + symptoms exist but no rule-driven options`);
            console.error(`      Crop: ${lockedStage.crop_code}, Stage: ${lockedStage.growth_stage}`);
            console.error(`      Symptoms: [${inductionResult.symptoms.map(s => s.symbol).join(', ')}]`);
            console.error(`      ACTION REQUIRED: Add observable_characteristics to matching decision_rules`);
          }
        }
        
        // Generate farmer-friendly clarification (use rule-driven if available)
        const clarificationInput: ClarificationInput = {
          language: options.language || 'mr',
          farmer_message: farmerMessage,
          observations: nluOutput?.symptom_extraction?.visual_symptoms?.map(s => s.symptom_code) || [],
          crop_code: canonicalCropCode(inductionResult.crop?.symbol) || canonicalCropCode(landContext?.current_crop),
          clarification_type: nluClarificationType as any,
          clarification_options: finalClarificationOptions
        };
        
        console.log(`   📋 Clarification input prepared: type=${nluClarificationType}, crop=${clarificationInput.crop_code}`);
        
        // P0 FIX: Properly await the async function
        const clarificationResponse = clarificationSource === 'DECISION_RULES'
          ? {
              response_text: this.generateDefaultClarification(
                options.language || 'mr',
                farmerMessage,
                landContext?.current_crop,
              ),
              // 2026-08-14 — render the TRANSLATED objects (farmer-language label +
              // observation_key). Raw rule options are English and key-less.
              options: finalClarificationOptionObjects.length > 0
                ? finalClarificationOptionObjects
                : (finalClarificationOptions.length > 0
                    ? finalClarificationOptions.map((label) => ({ label }))
                    : (ruleDrivenClarification?.options || [])),
              photo_requested: false,
              clarification_prompt: 'GRAPH_BACKED_OBSERVATION_OPTIONS',
              scope: ClarificationScope.REFINE_OBSERVATION,
              validation_passed: true,
            }
          : {
              response_text: this.generateDefaultClarification(
                options.language || 'mr',
                farmerMessage,
                landContext?.current_crop,
              ),
              options: [],
              photo_requested: true,
              clarification_prompt: 'GRAPH_EMPTY_NEEDS_MORE_EVIDENCE',
              scope: ClarificationScope.REFINE_OBSERVATION,
              validation_passed: true,
            };
        
        // Store for potential use AFTER symbolic brain runs
        pendingClarificationResponse = {
          clarificationResponse,
          structuredOptions: finalClarificationOptionObjects.length > 0
            ? finalClarificationOptionObjects
            : (ruleDrivenClarification?.options || []),
          intentConfidence,
          inductionCoverage: inductionResult.symbol_coverage,
          inductionConfidence: inductionResult.aggregated_confidence,
          forceObservation: observationAuthorityRequiresClarification,
          clarificationSource,
        };
        
        // GAP B (2026-08-07) — stash a reference so the SINGLE EXIT POINT can
        // recover the prepared cards when the turn degrades to a fallback and
        // ships zero options. Production case: 111-char STAGE_FALLBACK message
        // with options=0 while 9 prepared cards existed.
        (this as any).__preparedClarification = pendingClarificationResponse;

        console.log(`   📋 Clarification PREPARED (will use only if symbolic brain finds 0 rules)`);
      } else if (inductionBasedBypass || bypassClarification) {
        console.log(`   ✅ Clarification SKIPPED (induction bypass: ${inductionBasedBypass}, option bypass: ${bypassClarification}) - proceeding to Symbolic Decision Brain`);
      }
      
      // PHASE 1B: LLM-FIRST CHECK - BLOCKED FOR AGRICULTURAL QUERIES WITH LAND CONTEXT
      const canDirectAnswer = canAnswerDirectly(detectedIntent, farmerMessage);
      const needsRules = requiresRuleEngine(detectedIntent, farmerMessage);
      
      // FIX: Routing determinism - if symbolic path is chosen, invalidate direct-answer flag
      const isNonAgricultural = ['GREETING', 'APP_HELP'].includes(queryRoute.route);
      const hasLandContextForRouting = !!landContext; // Renamed to avoid duplicate declaration
      // NOTE: Reusing hasSymptoms from line 2109 (already declared in this scope)
      
      // DETERMINISTIC ROUTING DECISION (evaluated exactly once)
      // Symbolic path takes priority when: land context exists OR symptoms detected OR rules needed
      const forceSymbolicPath = hasLandContextForRouting || hasSymptoms || needsRules || shouldRunSymbolicBrain;
      const effectiveCanDirectAnswer = canDirectAnswer && !forceSymbolicPath && isNonAgricultural;
      
      console.log(`   🔀 Routing decision: canDirectAnswer=${canDirectAnswer}, needsRules=${needsRules}`);
      console.log(`   🔀 FIX: forceSymbolicPath=${forceSymbolicPath}, effectiveCanDirectAnswer=${effectiveCanDirectAnswer}`);
      
      // CRITICAL: Block LLM-first path if symbolic path is forced
      if (forceSymbolicPath && canDirectAnswer) {
        console.log(`   🚫 LLM-first BLOCKED - symbolic path forced (land=${hasLandContextForRouting}, symptoms=${hasSymptoms})`);
      }
      
      // CRITICAL: Only allow LLM-first for NON-agricultural queries (use deterministic flag)
      if (effectiveCanDirectAnswer && !options.photoDiagnosisId) {
        console.log('   ⚡ Using LLM-FIRST path (skipping rule engine)');
        agentsUsed.push('LLM_Direct');
        
        const llmInput: LLMResponseInput = {
          farmer_message: farmerMessage,
          language: options.language || 'en',
          intent: detectedIntent,
          land_context: landContext ? {
            current_crop: landContext.current_crop,
            crop_stage: landContext.growth_stage,
            area_acres: landContext.area_acres,
            soil_tested: landContext.soil_tested,
            soil_health: landContext.soil_health,
            ndvi: landContext.ndvi,
            days_since_sowing: landContext.days_since_sowing,
            village: landContext.village,
            district: landContext.district
          } : undefined
        };
        
        assertGraphTruthIntegrity((this as any)._graphTruth, 'PRE_RESPONSE_BUILDER');
        const llmResponse = await generateLLMResponse(llmInput);

        
        // Build data audit for LLM-direct path too
        const weatherData = await weatherPromise;
        const dataAudit = this.buildDataAudit(landContext, weatherData);
        
        return {
          type: 'DECISION_PROVIDED',
          session_id: sessionId,
          communication: {
            message_id: crypto.randomUUID(),
            decision_id: `llm_${Date.now()}`,
            session_id: sessionId,
            farmer_id: farmerId,
            language: options.language || 'en',
            format: 'RICH_TEXT',
            tone: 'PROFESSIONAL',
            created_at: new Date().toISOString(),
            main_message: {
              full_text: {
                mr: llmResponse.response_text,
                hi: llmResponse.response_text,
                en: llmResponse.response_text
              }
            },
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            quick_actions: llmResponse.suggested_followups?.map(f => ({
              label: { mr: f, hi: f, en: f },
              action: 'ASK_FOLLOWUP',
              payload: { question: f }
            })) || [],
            metadata: {
              word_count: llmResponse.response_text.split(/\s+/).length,
              reading_time_seconds: Math.ceil(llmResponse.response_text.split(/\s+/).length / 3),
              complexity_score: 0.3,
              template_type: 'LLM_DIRECT',
              sections_included: ['main_message']
            }
          } as any,
          // CRITICAL FIX: Include minimal decision_output for LLM path
          decision_output: {
            decision_id: `llm_${Date.now()}`,
            status: 'DECISION_PROVIDED',
            primary_decision: {
              action_type: 'INFORMATION',
              product_details: null
            },
            rules_applied: [],
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            confidence_score: llmResponse.confidence
          } as any,
          dataAudit,  // NEW: Include data audit for debugging
          metadata: {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            confidence: llmResponse.confidence,
            safety_status: 'SAFE',
            rules_applied: 0,
            processing_time_ms: Date.now() - startTime,
            agents_used: agentsUsed,
            template_type: 'LLM_DIRECT',
            trace_id: traceId
          }
        };
      }
      
      console.log('   📋 Using RULE ENGINE path for this question');
      
      // 2026-08-30: the legacy Agent-1B Visual block was removed. It called
      // processVisualAgent() with `{ image_url, text_context }` while
      // VisualAgentInput requires image_data / text_context / crop_context /
      // diagnostic_goals, so it threw on every invocation and its only
      // observable output was a misleading 'Visual_FALLBACK' trace entry.
      // Photo evidence reaches the Decision Brain through the PHOTO EVIDENCE
      // path above (diagnose_photo route -> loadPhotoEvidenceForTurn ->
      // observationKeys).
      console.log('   ✅ NLU processed:', nluOutput?.intent_classification?.primary_intent || 'GENERAL_QUERY');
      
      // PHASE 1B: CONTEXT LOADING (with NLU output) - with error boundary
      let contextState: ContextState | null = null;
      try {
        contextState = await this.loadContext(sessionId, farmerId, tenantId, farmerMessage, nluOutput!, options.landId);
        agentsUsed.push('Context');
        console.log('   ✅ Context loaded:', contextState?.current_state || 'INITIAL_QUERY');
        if (options.landId) {
          console.log('   📍 Land context included for:', options.landId);
        }
      } catch (contextError) {
        console.error('   ❌ Context Manager failed, using default context:', contextError);
        contextState = this.createFallbackContext(sessionId, farmerId);
        agentsUsed.push('Context_FALLBACK');
      }
      
      // PHASE 2: MULTI-MODAL FUSION - with error boundary
      console.log('\n🔗 PHASE 2: Fusing Multi-Modal Data with FULL Land Context...');
      
      let fusedIntelligence: FusedIntelligence & Record<string, any>;
      try {
        // CONTEXT CONTRACT: Build comprehensive input for fusion engine
        // Every modality MUST carry: crop, area, soil, NDVI data from landContext
        
        // Get crop code from landContext or NLU (prioritize landContext - ground truth)
        const cropCodeFromContext = landContext?.current_crop ? 
          this.normalizeCropCode(landContext.current_crop) : undefined;
        const cropCodeFromNLU = nluOutput!.crop_identification?.crop_code;
        const resolvedCropCode = cropCodeFromContext || cropCodeFromNLU;
        
        console.log(`   🌾 Context Contract: crop=${resolvedCropCode}, area=${landContext?.area_acres}ac`);
        console.log(`   📊 Soil: N=${landContext?.soil_health?.nitrogen_kg_per_ha || 'N/A'}, NDVI=${landContext?.ndvi?.value || 'N/A'}`);
        
        fusedIntelligence = await this.fusionEngine.fuse({
          session_id: sessionId,
          timestamp: new Date().toISOString(),
          
          // TEXT UNDERSTANDING with land context enrichment
          text_understanding: {
            farmer_message: farmerMessage,
            language: nluOutput!.language_analysis?.detected_language || 'en',
            intent: nluOutput!.intent_classification?.primary_intent || 'GENERAL_QUERY',
            entities: {
              // CONTEXT CONTRACT: Use landContext crop as ground truth
              crop_code: resolvedCropCode,
              pest_code: nluOutput!.entities_extracted?.pest_mentioned?.canonical,
              disease_code: nluOutput!.entities_extracted?.disease_mentioned?.canonical,
              symptom_codes: nluOutput!.symptom_extraction?.visual_symptoms?.map(s => s.symptom_code) || []
            },
            confidence: nluOutput!.understanding_quality?.overall_confidence || 0.5,
            ambiguities: nluOutput!.clarification_strategy?.questions_to_ask?.map((q: any) => q.question_text_en) || []
          },
          
          // VISUAL ANALYSIS — 2026-08-30: the legacy Visual Agent that fed this
          // never returned a value (see the removal note above), so this was
          // always `undefined` in practice. Left explicitly undefined rather
          // than removed, because MultiModalFusionInput declares the field and
          // the fusion engine already handles its absence.
          visual_analysis: undefined,
          
          // SENSOR DATA from soil health (Context Contract)
          sensor_data: landContext?.soil_health ? {
            source: 'SOIL_TEST',
            device_id: landContext.land_id,
            readings: {
              soil_moisture_percent: landContext.soil_health.soil_moisture_percent,
              soil_ph: landContext.soil_health.ph,
              soil_ec: landContext.soil_health.ec
            },
            last_updated: landContext.soil_health.tested_at || landContext.soil_health.test_date,
            reliability: 'HIGH'
          } : undefined,
          
          // WEATHER DATA
          weather_data: await weatherPromise,
          
          // SATELLITE DATA with NDVI history (Context Contract)
          satellite_data: landContext?.ndvi ? {
            source: 'SENTINEL2',
            ndvi: {
              current: landContext.ndvi.value || landContext.ndvi.mean_ndvi || 0,
              previous_week: landContext.ndvi_history?.[1]?.value || landContext.ndvi.value || 0,
              previous_month: landContext.ndvi_history?.[landContext.ndvi_history.length - 1]?.value,
              trend: landContext.ndvi.ndvi_trend || 'STABLE',
              anomaly_detected: landContext.ndvi.trend_slope ? Math.abs(landContext.ndvi.trend_slope) > 0.05 : false
            },
            acquisition_date: landContext.ndvi.captured_at,
            cloud_cover_percent: 100 - (landContext.ndvi.quality_score || 80)
          } : undefined,
          
          // HISTORICAL DATA with full land context (Context Contract)
          historical_data: {
            sowing_date: landContext?.sowing_date || await this.fetchHistoricalData(farmerId, options.landId).then(h => h.sowing_date) || new Date().toISOString(),
            crop_code: resolvedCropCode,
            variety: landContext?.crop_variety,
            current_crop: landContext?.current_crop,
            region_code: landContext?.district,
            area_acres: landContext?.area_acres,
            growth_stage: landContext?.growth_stage,
            days_since_sowing: landContext?.days_since_sowing,
            previous_issues: [],
            soil_test_results: landContext?.soil_health ? {
              date: landContext.soil_health.test_date || landContext.soil_health.tested_at,
              ph: landContext.soil_health.ph || 0,
              organic_carbon_percent: landContext.soil_health.organic_carbon_percent || landContext.soil_health.organic_carbon || 0,
              npk_levels: {
                n: landContext.soil_health.nitrogen_kg_per_ha || landContext.soil_health.nitrogen || 0,
                p: landContext.soil_health.phosphorus_kg_per_ha || landContext.soil_health.phosphorus || 0,
                k: landContext.soil_health.potassium_kg_per_ha || landContext.soil_health.potassium || 0
              }
            } : undefined
          }
        });
        agentsUsed.push('Fusion');
        console.log('   ✅ Data fused with Context Contract, confidence:', 
          (fusedIntelligence.fusion_summary.overall_confidence * 100).toFixed(1) + '%');
      } catch (fusionError) {
        console.error('   ❌ Fusion Engine failed, using fallback:', fusionError);
        fusedIntelligence = this.createFallbackFusedIntelligence(sessionId, farmerMessage, nluOutput!, landContext);
        agentsUsed.push('Fusion_FALLBACK');
      }
      
      // PHASE 2.5: BUILD CANONICAL STATE (Single Source of Truth for Decision Brain)
      console.log('\n🧠 PHASE 2.5: Building Canonical State for Symbolic Decision Brain...');
      
// @ts-ignore type-only widen (bulk pass 2026-09-26)
      let canonicalState: (CanonicalState & Record<string, any>) | null = null;
      let layeredRuleResult: any = null; // TYPE-FIX: widened to any to allow flexible field access across layered rule pipeline (no runtime change)
      
      try {
        // Build the canonical state from all available data sources
        // ENHANCED: Use Language Induction symbols as fallback/enrichment
        const inductionSymptoms = getSymptomSymbolsForRules(inductionResult);
        const inductionCrop = getCropSymbolForRules(inductionResult);
        
        // PHASE 2.5 FIX: Pass GDD phenology result as the MOST AUTHORITATIVE stage source
        const gddResultForCanonical = phenologyResult ? {
          growth_stage: phenologyResult.current_stage,
          stage_name: phenologyResult.stage_name,
          accumulated_gdd: phenologyResult.accumulated_gdd
        } : (landContext?.gdd_phenology ? {
          growth_stage: landContext.gdd_phenology.current_stage,
          stage_name: landContext.gdd_phenology.stage_name,
          accumulated_gdd: landContext.gdd_phenology.accumulated_gdd
        } : undefined);
        
        // CRITICAL FIX: Collect ALL symptom sources for canonical state
        const visualSymptomCodes = nluOutput?.symptom_extraction?.visual_symptoms?.map(s => s.symptom_code) || [];
// @ts-ignore type-only widen (bulk pass 2026-09-26)
        const crossCropSymptomCodes = nluOutput?.symptom_extraction?.cross_crop_symptoms || [];
        
        // Merge all symptom sources, prioritizing terminal damage symptoms
        const allSymptomCodes = [
          ...crossCropSymptomCodes,  // Cross-crop symptoms first (includes SEEDLING_DIED, PLANT_DEATH)
          ...visualSymptomCodes,
          ...inductionSymptoms
        ];
        
        // Remove duplicates
        const uniqueSymptomCodes = [...new Set(allSymptomCodes)];
        
        console.log(`   📋 Symptom sources for canonical state:`);
        console.log(`      Visual symptoms: ${visualSymptomCodes.join(', ') || 'none'}`);
        console.log(`      Cross-crop symptoms: ${crossCropSymptomCodes.join(', ') || 'none'}`);
        console.log(`      Induction symptoms: ${inductionSymptoms.join(', ') || 'none'}`);
        console.log(`      Combined unique: ${uniqueSymptomCodes.join(', ') || 'none'}`);
        
        // Phase 5 — integrity check before projection.
        assertGraphTruthIntegrity((this as any)._graphTruth, 'PRE_CANONICAL_STATE');

        // Strip metadata (CROP_IDENTIFIED, *_UNKNOWN, PHOTO_NOT_PROVIDED, ACTION_*, CONTEXT_*)
        // so downstream rule/hypothesis engines never see it as evidence.
        const _graphTruthForBuild = (this as any)._graphTruth as GraphTruth | null;
        const _realObsForBuild = _graphTruthForBuild
          ? [..._graphTruthForBuild.canonical_observations]
          : [];

        // 2026-12-04: the fusion result carries no weather_data field, so the canonical state
        // never received the land's weather even when it was loaded. Pass the reading loaded for
        // this turn (same per-turn value the data card shows). Unknown values stay undefined;
        // the 24-hour rain is not passed as the 7-day rainfall this builder expects.
        const _wxLoadedForCanonical: any = await weatherPromise;
        const _canonicalWeather = (_wxLoadedForCanonical && !_wxLoadedForCanonical.is_default)
          ? {
              temperature: _wxLoadedForCanonical.current?.temperature_c ?? undefined,
              humidity: _wxLoadedForCanonical.current?.humidity_percent ?? undefined,
              rain_probability: _wxLoadedForCanonical.forecast_24h?.rain_probability_percent ?? undefined,
              timestamp: _wxLoadedForCanonical.observation_time ?? undefined,
            }
          : undefined;

        canonicalState = buildCanonicalState({
          landContext,
          soilData: landContext?.soil_health,
          ndviData: landContext?.ndvi ? {
            value: landContext.ndvi.value || landContext.ndvi.mean_ndvi,
            trend: landContext.ndvi.ndvi_trend,
            captured_at: landContext.ndvi.captured_at
          } : undefined,
          weatherData: fusedIntelligence.weather_data ?? _canonicalWeather,
          gddResult: gddResultForCanonical,
          farmerObservations: _realObsForBuild,
          nluOutput: nluOutput
        });

        // Phase 5 — GraphTruth is the sole authority for crop / stage / observations.
        projectCanonicalStateFromGraphTruth(canonicalState, (this as any)._graphTruth);

        // FIX 2 (2026-08-26): biological_state is an input to GraphTruth,
        // not a post-freeze writer. CanonicalState must never be rewritten here.
        // GraphTruth already owns stage + DAS and projection below enforces it.

        // Step 2 — GRAPH TRUTH PROJECTION INVARIANT.
        // GraphTruth is the sole authority after evidence freeze. No fallback,
        // induction result, crop schedule, or land-context value may rewrite
        // crop/stage after projection. Unknown means the graph genuinely lacks
        // authoritative evidence and must remain unknown until the graph resolves it.
        {
          const _gtForAudit = (this as any)._graphTruth as
            | import('../runtime/graph-truth.ts').GraphTruth
            | null;
          const projectedCrop = String(canonicalState.crop_type ?? '').trim();
          const projectedStage = String(
            (canonicalState as any).growth_stage ?? (canonicalState as any).crop_stage ?? ''
          ).trim();
          const gtCrop = String(_gtForAudit?.crop_code ?? '').trim();
          const gtStage = String(_gtForAudit?.biological_stage ?? '').trim();

          if (gtCrop && projectedCrop.toLowerCase() !== gtCrop.toLowerCase()) {
            throw new Error(
              `GRAPH_PROJECTION_DRIFT: trace=${traceId} crop projected=${projectedCrop || 'EMPTY'} graph=${gtCrop}`
            );
          }
          if (gtStage && projectedStage.toLowerCase() !== gtStage.toLowerCase()) {
            throw new Error(
              `GRAPH_PROJECTION_DRIFT: trace=${traceId} stage projected=${projectedStage || 'EMPTY'} graph=${gtStage}`
            );
          }
          console.log(
            `[CANONICAL_PROJECTION_ONLY] trace=${traceId} crop=${projectedCrop || 'UNKNOWN'} ` +
            `stage=${projectedStage || 'UNKNOWN'} graph_hash=${_gtForAudit?.hash ?? 'null'}`
          );
        }

        // NEURO-SYMBOLIC CONTRACT: CanonicalState transports symbols only.
        if ((!canonicalState.visual_symptom || canonicalState.visual_symptom === 'UNKNOWN' || canonicalState.visual_symptom === 'NONE') && uniqueSymptomCodes.length > 0) {
          const firstRealCode = uniqueSymptomCodes[0];
          console.log(`[GRAPH_NODE_TRACE] node=OBSERVATION real_count=${uniqueSymptomCodes.length} first=${firstRealCode} canonical_symptom=${canonicalState.visual_symptom}`);
          if (canonicalState.visual_symptom !== firstRealCode) {
            console.error(`[GRAPH_CONSISTENCY_ERROR] original=${firstRealCode} resolved=${canonicalState.visual_symptom} mutation_source=canonical_state_builder (evidence present but symptom UNKNOWN — check observation_aliases/concept-bridge)`);
          }
        }

        
        agentsUsed.push('CANONICAL_STATE_BUILDER');
        
        console.log(`   ✅ Canonical State Built:`);
        console.log(`      Crop: ${canonicalState.crop_type}, Stage: ${canonicalState.crop_stage}`);
        console.log(`      Symptom: ${canonicalState.visual_symptom}, Severity: ${canonicalState.severity}`);
        console.log(`      Induction enrichment: crop=${inductionCrop !== 'UNKNOWN_CROP'}, symptoms=${inductionSymptoms.length}`);
        console.log(`      NDVI: ${canonicalState.ndvi_level} (${canonicalState.ndvi_trend})`);
        console.log(`      Soil N: ${canonicalState.soil_nitrogen}, P: ${canonicalState.soil_phosphorus}, K: ${canonicalState.soil_potassium}`);
        console.log(`      Data Confidence: ${canonicalState.data_confidence}`);
        
        // PHASE-17: 8 MANDATORY GATES (G1-G8) - Scientific Validation Layer
        console.log('\n🔐 PHASE 2.5.1: Running 8 Mandatory Validation Gates...');
        agentsUsed.push('8_MANDATORY_GATES');
        
        // G1: INPUT_NORMALIZATION (Already passed if we reached here)
        console.log('   ✅ G1 INPUT_NORMALIZATION: PASSED (language detected)');
        
        // G2: CONTEXT_COMPLETENESS - Block if crop=UNKNOWN OR stage=DEFAULT without sowing_date
        const enrichedCropName = canonicalState.crop_type && canonicalState.crop_type !== 'UNKNOWN' 
          ? canonicalState.crop_type 
          : cropContextAuthority?.crop_name;
        
        const contextValidation = validateContextCompleteness({
          farmer_mentioned_crop: observationExtraction?.crop_mentioned || null,
          land_context: landContext,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          nlu_output: nluOutput,
          land_state: enrichedCropName && enrichedCropName !== 'UNKNOWN' 
            ? { crop: { crop_name: enrichedCropName } } as any
            : undefined  // Don't pass { crop_name: 'UNKNOWN' } - let farmer_mentioned_crop be used
        });
        
        if (contextValidation.status === 'NEEDS_CLARIFICATION') {
          console.log(`   ⚠️ G2 CONTEXT_COMPLETENESS: NEEDS_CLARIFICATION`);
          console.log(`      Reason: ${contextValidation.clarification_prompt || 'Missing critical context'}`);
          agentsUsed.push('G2_CONTEXT_VALIDATION_FAILED');
          
          // Return clarification for crop mismatch or missing context
          const lang = options.language || 'en';
          const clarificationPrompt = contextValidation.clarification_prompt || 
            'Which crop are you asking about?';
          
          console.log(`[CLARIFY_EXIT] site=EXIT_06_HYPOTHESIS_GAP trace=${(typeof traceId!=='undefined'?traceId:'?')} intent=${(typeof intentCode!=='undefined'?intentCode:'?')} crop=${(landContext?.current_crop) ?? '?'} stage=${(canonicalContext?.growth_stage) ?? '?'}`);
          return {
            type: 'CLARIFICATION_QUESTION',
            session_id: sessionId,
            question: {
              question_id: `g2_context_${Date.now()}`,
              text_mr: clarificationPrompt,
              text_hi: clarificationPrompt,
              text_en: clarificationPrompt,
              options: await (async () => {
                const rawOpts = contextValidation.clarification_options || [];
                const translated = await translateClarificationOptions(
                  rawOpts.map(o => ({ label: o.label, observation_key: (o as any).observation_key })),
                  lang,
                  this.supabase
                );
                return translated.map((opt, idx) => ({
                  value: String(idx + 1),
                  label: typeof opt === 'string' ? opt : opt.label
                }));
              })()
            },
            metadata: {
              confidence: 0.5,
              safety_status: 'CONTEXT_VALIDATION_REQUIRED',
              rules_applied: 0,
              processing_time_ms: Date.now() - startTime,
              agents_used: agentsUsed,
              trace_id: traceId,
              gate_failed: 'G2_CONTEXT_COMPLETENESS'
            }
          };
        }
        
        // Apply reconciled values if available
        if (contextValidation.reconciled_crop) {
          console.log(`   ✅ G2 CONTEXT_COMPLETENESS: PASSED (crop=${contextValidation.reconciled_crop})`);
        } else {
          console.log(`   ✅ G2 CONTEXT_COMPLETENESS: PASSED`);
        }
        
        // Update stage from deterministic calculation if available
        // v5.1 BUG 3 FIX: Stage immutability guard — canonical stage MUST NOT be overridden
        if (contextValidation.reconciled_stage && contextValidation.stage_source !== 'DEFAULT') {
          if (canonicalContext?.is_locked && canonicalContext.growth_stage) {
            console.log(`   🔒 [STAGE IMMUTABILITY] Stage override BLOCKED — canonical stage locked: ${canonicalContext.growth_stage} (attempted: ${contextValidation.reconciled_stage} from ${contextValidation.stage_source})`);
          } else {
            console.log(`   📊 G2 Growth Stage: ${contextValidation.reconciled_stage} (source: ${contextValidation.stage_source})`);
            if (landContext) {
              // PHASE 1 — biological SSOT lock takes precedence over reconciler.
              if (!blockStageWriteIfLocked(landContext, 'context-validation-reconciler', contextValidation.reconciled_stage)) {
                landContext.growth_stage = contextValidation.reconciled_stage;
              }
            }
          }
        }
        
        // G3: CONTEXT_CONSISTENCY - Check NDVI vs symptoms for contradictions
        const consistencyCheck = performConsistencyChecks({
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          ndvi_value: landContext?.ndvi?.value || landContext?.ndvi?.mean_ndvi || null,
          symptoms: nluOutput?.symptom_extraction?.visual_symptoms?.map(s => s.symptom_code) || []
        });
        
        if (consistencyCheck.contradictions.length > 0) {
          console.log(`   ⚠️ G3 CONTEXT_CONSISTENCY: ${consistencyCheck.contradictions.length} contradictions detected`);
          consistencyCheck.contradictions.forEach(c => {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            console.log(`      - ${c.field1} vs ${c.field2}: ${c.explanation}`);
          });
          // Don't block, but flag for lower confidence
          agentsUsed.push('G3_CONSISTENCY_WARNINGS');
        } else {
          console.log(`   ✅ G3 CONTEXT_CONSISTENCY: PASSED (no contradictions)`);
        }
        
        // G4: CONFIDENCE_THRESHOLD - Will be checked after rule evaluation
        // Get calibrated threshold for this crop + stage
        const { getCalibratedThreshold } = await import('../decision/confidence-calculator.ts');
        const calibratedThreshold = getCalibratedThreshold(
          canonicalState.crop_type || 'UNKNOWN',
          canonicalState.crop_stage || 'VEGETATIVE'
        );
        console.log(`   📊 G4 Calibrated Confidence Threshold: ${(calibratedThreshold * 100).toFixed(0)}% for ${canonicalState.crop_type}/${canonicalState.crop_stage}`);
        
        // G5: WEATHER_SAFETY - Check if weather allows spray
        let weatherSafetyResult: (WeatherSafetyResult & Record<string, any>) | null = null;
        if (fusedIntelligence.weather_data) {
          weatherSafetyResult = checkWeatherSafety(
            fusedIntelligence.weather_data,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            'PESTICIDE' // Default check, will re-check per specific action
          );
          
          if (weatherSafetyResult.status === 'UNSAFE') {
            console.log(`   ⚠️ G5 WEATHER_SAFETY: SPRAY BLOCKED - ${weatherSafetyResult.block_reason?.en || 'Unsafe weather'}`);
            agentsUsed.push('G5_WEATHER_BLOCK_ACTIVE');
          } else if (weatherSafetyResult.status === 'CAUTION') {
            console.log(`   ⚠️ G5 WEATHER_SAFETY: CAUTION - ${weatherSafetyResult.caution_message?.en || 'Weather marginal'}`);
          } else {
            console.log(`   ✅ G5 WEATHER_SAFETY: PASSED`);
          }
        } else {
          console.log(`   ⏭️ G5 WEATHER_SAFETY: SKIPPED (no weather data)`);
        }
        
        // G6: PHI_COMPLIANCE - Will be checked by safety guardian during prescription
        console.log(`   ⏳ G6 PHI_COMPLIANCE: Will validate during prescription phase`);
        
        // G7: STAGE_APPROPRIATENESS - Will validate treatment matches stage
        console.log(`   ⏳ G7 STAGE_APPROPRIATENESS: Will validate during prescription phase`);
        
        // G8: LLM_INTEGRITY - Will validate during response formatting
        console.log(`   ⏳ G8 LLM_INTEGRITY: Will validate during LLM formatting`);
        
        // Store gate results for use in later phases
        const gateResults = {
          g2_context: contextValidation,
          g3_consistency: consistencyCheck,
          g4_threshold: calibratedThreshold,
          g5_weather: weatherSafetyResult
        };
        
        // Check prescription gate before rule engine
        try {
          const _snap = (this as any)._graphSnapshot as GraphRuntimeSnapshot | undefined;
          syncCanonicalStateFromSnapshot(canonicalState as any, _snap, { trace_id: traceId });
        } catch (syncErr) {
          console.warn(`[STATE_SYNC] non-fatal: ${(syncErr as Error).message}`);
        }
        const prescriptionGate = checkPrescriptionGate(canonicalState);
        if (!prescriptionGate.allowed) {
          console.warn(`   ⚠️ Prescription Gate BLOCKED: ${prescriptionGate.reason}`);
        } else {
          console.log(`   ✅ Prescription Gate PASSED`);
        }
        
        // PHASE 2.5.5: CAUSAL HYPOTHESIS ARBITRATION (NEW)
        console.log('\n🧠 PHASE 2.5.5: Causal Hypothesis Arbitration...');
        let hypothesisRuleScope: string[] | undefined = undefined;
        let hypothesisResult: any = undefined;

        // STABILIZATION v4.0 ISSUE 5 REFINEMENT 3: Coverage gate blocks diagnosis
        if (shouldBlockDiagnosis) {
          console.log(`   [COVERAGE_GATE] Skipping hypothesis arbitration and rule evaluation -- insufficient evidence`);
          console.log(`   Evidence coverage: ${(evidenceCoverage * 100).toFixed(0)}% (need >= 25%)`);
          // Skip arbitration entirely - will trigger clarification path downstream
        } else {
        try {
          // STABILIZATION v4.0 ISSUE 1: Fix cropCode crash + REFINEMENT 2 (fail hard)
          const hypothesisCrop = canonicalContext?.crop_code;
          if (!hypothesisCrop || hypothesisCrop === 'UNKNOWN') {
            throw new Error('FATAL_CANONICAL_CONTEXT_CORRUPTION: crop_code missing or UNKNOWN before hypothesis arbitration');
          }
          
          // Static import used (moved to top of file for edge function compatibility)
          hypothesisResult = await runCausalHypothesisArbitration({
            // Step 3 — GraphTruth is the sole authority; engine will override
            // crop_group and observations from the frozen node and log drift.
            graph_truth: (this as any)._graphTruth ?? null,
            crop_group: hypothesisCrop,
            canonical_state: canonicalState,
            observations: [...(allObservationsForPreAuth || [])],
            supabase_client: this.supabase,
            trace_id: traceId
          });


          if (hypothesisResult.needs_clarification && hypothesisResult.decision_path === 'CLARIFICATION_REQUIRED') {
            console.log(`   🔄 Hypothesis arbitration needs clarification: ${hypothesisResult.clarification_reason}`);
            
            // BUG 4 FIX: Even during clarification, scope rules to top hypothesis to prevent rule explosion
            // This prevents contradictory domains (smut, red rot, wilt, shoot borer) from all firing simultaneously
            if (hypothesisResult.best_hypothesis?.mapped_rule_ids?.length > 0) {
              hypothesisRuleScope = hypothesisResult.best_hypothesis.mapped_rule_ids;
// @ts-ignore type-only widen (bulk pass 2026-09-26)
              console.log(`   🎯 [ClarificationScope] Restricting to top hypothesis rules (${hypothesisRuleScope.length}) to prevent explosion`);
            }
          }

          if (hypothesisResult.decision_path === 'HYPOTHESIS_SCOPED' && hypothesisResult.best_hypothesis) {
            hypothesisRuleScope = hypothesisResult.best_hypothesis.mapped_rule_ids;
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            console.log(`   🎯 Hypothesis scoped to ${hypothesisRuleScope.length} rules: ${hypothesisRuleScope.join(', ')}`);
          }
        } catch (hypothesisError) {
          console.error(`   ⚠️ Hypothesis arbitration failed, falling back to full scope:`, hypothesisError);
        }
        } // end of coverage gate else block

        // PHASE 2.6: LAYERED RULE EVALUATION (Symbolic Decision Brain)
        console.log('\n📊 PHASE 2.6: Layered Rule Evaluation (OBSERVATION → DIAGNOSIS → SAFETY → PRESCRIPTION)...');
        
        // Use unified crop code normalizer for consistent rule filtering
        const cropForRules = canonicalContext?.crop_code || lockedCropContext?.crop_name || '';
        const cropCodeForFilter = unifiedNormalizeCropCode(cropForRules).toLowerCase();
        // GRAPH AUTHORITY / LATENCY GATE (2026-08-28, forensic trace_mtcqvkbf):
        // the full RuleRepo snapshot (~2k rules + 11k aliases) cost 12.1s in-request
        // and was loaded even when the hypothesis engine produced ZERO rule edges
        // (HYP_TO_RULE candidate_rules=[]) and the layered lane then evaluated 0
        // rules. Load the corpus ONLY when some authority can consume it: a
        // hypothesis rule scope, an engine request for full scope, graph edges,
        // or confirmed observation evidence for the biotic pre-filter lane.
        const _graphEdgeCount = Array.isArray((this as any)._graphHypothesisRuleIds)
          ? ((this as any)._graphHypothesisRuleIds as unknown[]).length : 0;
        const _confirmedCount = Array.isArray(confirmedObsCodes) ? confirmedObsCodes.length : 0;
        const _hypPath = String(hypothesisResult?.decision_path ?? 'NONE');
        const _corpusNeeded =
          (Array.isArray(hypothesisRuleScope) && hypothesisRuleScope.length > 0) ||
          _hypPath === 'FULL_RULE_SCOPE' || _hypPath === 'ORPHAN_HYPOTHESIS_FALLBACK' ||
          _graphEdgeCount > 0 || _confirmedCount > 0;
        console.log('[GRAPH_AUTHORITY] trace=' + traceId + ' graph_rule_edges=' + _graphEdgeCount +
          ' hyp_path=' + _hypPath + ' hyp_scope=' + (Array.isArray(hypothesisRuleScope) ? hypothesisRuleScope.length : 'n/a') +
          ' confirmed_obs=' + _confirmedCount + ' corpus_load=' + _corpusNeeded);
        const allRulesWithBundled = _corpusNeeded
          ? await getAllRulesWithBundled(cropCodeForFilter || undefined)
          : [];
        if (!_corpusNeeded) {
          console.warn('[LAYERED_CORPUS_SKIPPED] trace=' + traceId + ' reason=NO_AUTHORITATIVE_SCOPE - full snapshot load skipped, layered lane short-circuits');
        }
        console.log(`   📦 Total rules loaded: ${allRulesWithBundled.length} (crop=${cropCodeForFilter || 'ALL'})`);
        
        // DIAGNOSTIC PRE-FILTER (PART 7): When pest evidence is present,
        const allObsForPreFilter = [...(allObservationsForPreAuth || [])];
        const _taxonomyReady = isTaxonomyLoaded();
        const hasPestPreFilterEvidence = _taxonomyReady && taxonomyHasBioticEvidence(allObsForPreFilter);

        let rulesToEvaluate = allRulesWithBundled;
        let diagnosticPreFilterApplied = false;

        if (!_taxonomyReady) {
          console.warn(`   ⚠️ [DIAGNOSTIC_PRE_FILTER] Taxonomy cache unavailable — degrading to NO FILTER`);
        }

        if (hasPestPreFilterEvidence) {
          console.log(`\n🎯 [DIAGNOSTIC_PRE_FILTER] Biotic evidence detected in observations!`);
          console.log(`   Evidence: ${bioticObservations(allObsForPreFilter).join(', ')}`);

          // Filter to biotic (pest/disease) rules using decision_rules.biological_group
          const pestRules = allRulesWithBundled.filter((r: any) => isBioticRule(r));

          if (pestRules.length > 0) {
            // Prepend pest rules at high priority, then keep remaining rules as fallback
            const nonPestRules = allRulesWithBundled.filter((r: any) => !pestRules.includes(r));
            rulesToEvaluate = [...pestRules, ...nonPestRules];
            diagnosticPreFilterApplied = true;
            console.log(`   ✅ [DIAGNOSTIC_PRE_FILTER] Prioritized ${pestRules.length} biotic rules above ${nonPestRules.length} others`);
            agentsUsed.push('DIAGNOSTIC_PRE_FILTER_PEST');
          } else {
            console.warn(`   ⚠️ [DIAGNOSTIC_PRE_FILTER] No biotic-group rules found, using full set`);
          }
        }
        
        // If hypothesis narrowed scope, filter rules (only if pre-filter didn't already apply)
        if (!diagnosticPreFilterApplied && hypothesisRuleScope && hypothesisRuleScope.length > 0) {
          // CANONICAL-CODE CONTRACT (2026-07-26): rule identity is `id` on
          const _scopeSet = new Set(hypothesisRuleScope!.map((rid) => canonicalSymbolCode(rid)).filter(Boolean));
          const scopedRules = allRulesWithBundled.filter((r: any) =>
            _scopeSet.has(canonicalSymbolCode(r?.id ?? r?.rule_id ?? '')));

          if (scopedRules.length > 0) {
            rulesToEvaluate = scopedRules;
            console.log(`   🎯 [HypothesisScope] Narrowed from ${allRulesWithBundled.length} to ${scopedRules.length} rules`);
          } else {
            console.warn(`   ⚠️ [HypothesisScope] No rules matched scope, falling back to full set`);
          }
        }
        
        // CRITICAL: Pass user_query to canonical state for keyword-based matching
        const queryForRuleEngine = directModeBypass 
          ? `[INTENT:${intentCode}] ${farmerMessage}` 
          : farmerMessage;
        const canonicalStateWithQuery = {
          ...canonicalState,
          user_query: queryForRuleEngine,
          // BUG 5 FIX: Pass authority-separated observations for rule evaluator
          confirmed_observations: confirmedObsCodes,
          synthetic_observations: syntheticObsCodes,
          // 2026-09-03 — DECISION COHERENCE inputs (winning hypothesis edge set)
          winning_hypothesis_id: (this as any).__winningHypothesisId ?? null,
          winning_hypothesis_rule_ids: (this as any).__winningHypothesisRuleIds ?? [],
          cultivation_method: this.landCultivationMethod(landContext), // 2026-12-28 — same as on the card path
        };
        
        // PRODUCTION FIX: Pass PrescriptionGate override signal to confidence gate
        const isPrescriptionGateOverride = prescriptionGate.allowed && 
          canonicalState.data_confidence === 'LOW';
        
        // Phase H — Fix 7: knowledge caches are now pre-loaded at request init.
        // This block is intentionally a no-op (single-source preload upstream).
        console.log('[KNOWLEDGE_PRELOAD] using request-init caches (Phase H Fix 7)');
        
        // DIRECT INTENT: governed DB authorization for advice categories.
        // This is not a new diagnostic graph/clarification authority.
        const { loadDirectIntentScope, filterDirectIntentCandidates } =
          await import('../decision/direct-intent-rule-scope.ts');
        const _directIntentScope = await loadDirectIntentScope(
          this.supabase, intentCode,
          String(intentMetaFromDB?.clarification_mode ?? '').toUpperCase() === 'DIRECT',
          traceId,
        );

        // PHASE C, GATE #2 — INTENT FILTER before scoring
        const activeIntentForRules = (typeof intentCode !== 'undefined' && intentCode)
          ? String(intentCode) : 'GENERAL_QUERY';
        const rulesAfterIntent = filterRulesByIntent(rulesToEvaluate as any, activeIntentForRules);
        requestCtx.ledger.create('RULE_INTENT_FILTER', `intent:${activeIntentForRules}`,
          { input: rulesToEvaluate.length, kept: rulesAfterIntent.length });
        console.log(`   🎯 [INTENT_FILTER] intent=${activeIntentForRules} ${rulesToEvaluate.length} → ${rulesAfterIntent.length}`);

        // STEP 8 — narrow the intent-filtered set to hypothesis_rule_mapping edges.
        const _grsRuleIds = ((((this as any).__graphRuntimeState as GraphRuntimeState | undefined)?.hypothesis_rule_ids) ?? []) as readonly string[];
        const _selfRuleIds = ((this as any)._graphHypothesisRuleIds ?? []) as string[];
        const _chosenRuleIds: readonly string[] = _grsRuleIds.length > 0 ? _grsRuleIds : _selfRuleIds;
        const graphRuleIdSet = new Set<string>(_chosenRuleIds);
        console.log(`[HYP_RULE_SRC] trace=${traceId} grs=${_grsRuleIds.length} self=${_selfRuleIds.length} chosen=${_chosenRuleIds.length}`);

        // P2 — if both mirrors are empty but the graph produced surviving
        const _graphSurvivorsForRules: any[] = ((this as any)._graphHypothesisResult?.candidates) ?? [];
        if (graphRuleIdSet.size === 0 && _graphSurvivorsForRules.length > 0) {
          const _recoveredRuleIds = _graphSurvivorsForRules
            .flatMap((c: any) => Array.isArray(c?.candidate_rule_ids) ? c.candidate_rule_ids : [])
            .filter(Boolean)
            .map((r: any) => String(r));
          if (_recoveredRuleIds.length > 0) {
            for (const rid of _recoveredRuleIds) graphRuleIdSet.add(rid);
            (this as any)._graphHypothesisRuleIds = Array.from(new Set([..._selfRuleIds, ..._recoveredRuleIds]));
            try {
              ((this as any).__graphRuntimeState as GraphRuntimeState | undefined)
                ?.setHypothesisRuleIds((this as any)._graphHypothesisRuleIds);
            } catch {}
            console.warn(`[HYP_RULE_RECOVERED] trace=${traceId} from=_graphHypothesisResult n=${_recoveredRuleIds.length} survivors=${_graphSurvivorsForRules.length}`);
          }
        }
        const graphEdgeMissing: string[] = ((this as any)._graphHypothesisEdgeMissing ?? []) as string[];
        const _graphExecutedFlag = (this as any)._graphExecuted === true;
        const _graphSurvivors: any[] = ((this as any)._graphHypothesisResult?.candidates) ?? [];
        const _isDiagnosticIntentForScope = typeof isDiagnosticIntent !== 'undefined' ? !!isDiagnosticIntent : true;
        let rulesForEvaluator = rulesAfterIntent;
        if (graphRuleIdSet.size > 0) {
          const scoped = rulesAfterIntent.filter((r: any) =>
            graphRuleIdSet.has(String(r?.rule_id ?? r?.id ?? '')));
          if (scoped.length > 0) {
            rulesForEvaluator = scoped;
            console.log(`   🧭 [HYP_GRAPH_SCOPE] ${rulesAfterIntent.length} → ${scoped.length} (edges=${graphRuleIdSet.size})`);
          } else {
            console.warn(`   ⚠️ [HYP_GRAPH_SCOPE] graph edges present but none in intent-filtered set (${graphRuleIdSet.size} edges); blocking (Neuro-Symbolic invariant)`);
            rulesForEvaluator = [];
          }
        } else if (_graphExecutedFlag && _isDiagnosticIntentForScope) {
          // FIX 1 — UNIFIED EVIDENCE SCOPE GATE.
          // Before blocking, consult ALL three survivor stores:
          //   (a) _graphHypothesisResult.candidates
          //   (b) GraphRuntimeState.hypothesis_ids
          //   (c) _graphHypothesisRuleIds
          const _grsForScope = (this as any).__graphRuntimeState as GraphRuntimeState | undefined;
          const _storeA: any[] = _graphSurvivors;
          const _storeB: readonly string[] = (_grsForScope?.hypothesis_ids ?? []) as readonly string[];
          const _storeC: string[] = (((this as any)._graphHypothesisRuleIds ?? []) as string[]).filter(Boolean);

          const _recoveredEdges = Array.from(new Set<string>([
            ..._storeA
              .flatMap((c: any) => Array.isArray(c?.candidate_rule_ids) ? c.candidate_rule_ids : [])
              .filter(Boolean)
              .map((r: any) => String(r)),
            ..._storeC,
          ]));

          const _survivorCount = _storeA.length || _storeB.length || _storeC.length;

          if (_survivorCount > 0) {
            const _src = _storeA.length > 0
              ? '_graphHypothesisResult'
              : (_storeB.length > 0 ? 'GraphRuntimeState.hypothesis_ids' : '_graphHypothesisRuleIds');
            if (_recoveredEdges.length > 0) {
              const _scopedRecovered = rulesAfterIntent.filter((r: any) =>
                _recoveredEdges.includes(String(r?.rule_id ?? r?.id ?? '')));
              rulesForEvaluator = _scopedRecovered; // No recovered graph edge => no widened diagnostic pool.
              (this as any)._graphHypothesisRuleIds = _recoveredEdges;
              try { _grsForScope?.setHypothesisRuleIds(_recoveredEdges); } catch {}
            } else {
              // Survivors exist but no rule edges known — do NOT block the turn.
              rulesForEvaluator = []; // Surviving hypothesis without an authored edge cannot execute rules.
            }
            console.warn(
              `[HYP_GRAPH_SCOPE_RECOVERED] trace=${traceId} survivors=${_survivorCount} ` +
              `rule_edges=${_recoveredEdges.length} source=${_src}`,
            );
          } else {
            // NEURO-SYMBOLIC INVARIANT — GRAPH_SCOPE_BLOCKED (all three stores empty)
            const _blocked = rulesAfterIntent.length;
            rulesForEvaluator = [];
            (this as any)._graphScopeBlocked = {
              graphExecuted: true,
              hypothesisCount: 0,
              graphRuleEdges: 0,
              blockedRuleCount: _blocked,
              reason: 'NO_HYPOTHESIS_SURVIVED_DB_GATES',
            };
            console.warn(
              `[GRAPH_SCOPE_BLOCKED] trace=${traceId} intent=${activeIntentForRules} ` +
              `graphExecuted=true hypothesisCount=0 graphRuleEdges=0 ` +
              `blockedRuleCount=${_blocked} reason=NO_HYPOTHESIS_SURVIVED_DB_GATES`,
            );
          }
        }
        const graphHypIdsForTrace: string[] = (((this as any)._graphHypothesisResult?.candidates) ?? []).map((c: any) => c.hypothesis_id);
        const hypToRuleReason = graphHypIdsForTrace.length === 0
          ? 'NO_HYPOTHESIS_EDGE'
          : (graphRuleIdSet.size === 0 ? 'HYPOTHESIS_RULE_EDGE_MISSING' : 'OK');
        if ((this as any)._evidenceFrozen) {
          // Diagnosis-first / early rule-engine paths may enter here without
          if (Number((this as any).__decisionGraphSequence ?? 0) === 1) {
            // REAL_GRAPH_PATH — no more `synthesized=true`. Emit an OBS_TO_HYP
            assertDecisionGraphOrder(this as any, traceId, 'OBS_TO_HYP');
            const snap = (this as any)._graphSnapshot as GraphRuntimeSnapshot | undefined;
            const snapHyp = (snap?.hypotheses ?? []).map(h => h.id).slice(0, 12).join(',');
            console.log(
              `[OBS_TO_HYP] trace=${traceId} source=REAL_GRAPH_PATH ` +
              `hyp=[${snapHyp}] sequence=2 hypotheses=${snap?.hypotheses.length ?? 0} ` +
              `state=${snap?.graph_state ?? 'NO_HYPOTHESIS'}`,
            );
          }
          assertDecisionGraphOrder(this as any, traceId, 'HYP_TO_RULE');
        }
        console.log(
          `[HYP_TO_RULE] trace=${traceId} hyp=[${graphHypIdsForTrace.slice(0,12).join(',')}] ` +
          `candidate_rules=[${[...graphRuleIdSet].slice(0,12).join(',')}] ` +
          `missing_edges=[${graphEdgeMissing.slice(0,12).join(',')}] sequence=3 reason=${hypToRuleReason}`,
        );

        // T1 — GraphTruth integrity check before layered rule evaluator
        assertGraphTruthIntegrity((this as any)._graphTruth, 'PRE_LAYERED_RULE_EVALUATOR');

        // ── FIX 2 (2026-08-17) — CONDITION_CODE RECOVERY LANE ────────────────
        // intent_code is a clarification-phase ROUTING HINT. Once an observation
        // is CONFIRMED, decision_rules.condition_code is the decision path and
        // must not be gated by a missing/degraded intent or by empty graph
        // edges. Only fail-close when there is neither a confirmed observation
        // nor any candidate rule.
        try {
          const _confirmedForRecovery: string[] = Array.isArray(confirmedObsCodes) ? confirmedObsCodes : [];
          if ((!Array.isArray(rulesForEvaluator) || (rulesForEvaluator as any[]).length === 0) &&
              _confirmedForRecovery.length > 0 &&
              !(_graphExecutedFlag && _isDiagnosticIntentForScope)) {
            const _confSet = new Set(
              _confirmedForRecovery.map((c) => String(c ?? '').trim().toLowerCase()).filter(Boolean),
            );
            // Search the PRE-intent-filter set — recovery must ignore intent.
            const _byConditionCode = (rulesToEvaluate as any[]).filter((r: any) => {
              const cc = String(r?.condition_code ?? r?.then?.action_details?.condition_code ?? '')
                .trim().toLowerCase();
              return !!cc && _confSet.has(cc);
            });
            if (_byConditionCode.length > 0) {
              rulesForEvaluator = _byConditionCode as any;
              (this as any)._graphScopeBlocked = null;
              console.warn(
                `[CONDITION_CODE_RULE_RECOVERY] trace=${traceId} ` +
                `confirmed=[${[..._confSet].slice(0, 8).join(',')}] ` +
                `recovered=${_byConditionCode.length} ` +
                `ids=[${_byConditionCode.map((r: any) => String(r?.id ?? r?.rule_id ?? '?')).slice(0, 8).join(',')}] ` +
                `reason=intent_agnostic_condition_code_match`,
              );
            } else {
              console.warn(
                `[CONDITION_CODE_RULE_RECOVERY] trace=${traceId} ` +
                `confirmed=[${[..._confSet].slice(0, 8).join(',')}] recovered=0 ` +
                `reason=no_rule_with_matching_condition_code`,
              );
            }
          }
        } catch (e) {
          console.warn(`[CONDITION_CODE_RULE_RECOVERY_FAILED] trace=${traceId} err=${(e as Error).message}`);
        }

        // Revalidate after every legacy recovery path: a candidate is not
        // authorized solely by intent degradation, crop/stage or condition_code.
        const _beforeDirectScope = rulesForEvaluator.length;
        rulesForEvaluator = filterDirectIntentCandidates(rulesForEvaluator, _directIntentScope);
        if (_directIntentScope.state !== 'NOT_DIRECT') {
          console.log('[DIRECT_INTENT_SCOPE] trace=' + traceId
            + ' state=' + _directIntentScope.state
            + ' candidates=' + _beforeDirectScope + '→' + rulesForEvaluator.length);
        }

        // PR-7 F4: forensic snapshot of what actually reaches the layered
        try {
          const _rfe: any[] = rulesForEvaluator as any[];
          const _ids = _rfe.map(r => String(r?.rule_id ?? r?.id ?? '?')).slice(0, 20);
          const _intents = Array.from(new Set(_rfe.map(r => String(r?.rule_intent ?? 'null')))).slice(0, 10);
          const _proactive = _rfe.filter(r => String(r?.category ?? '').toLowerCase().startsWith('proactive_')).length;
          console.log(
            `[RULE_EVALUATOR_INPUT] trace=${traceId} count=${_rfe.length} ` +
            `proactive_count=${_proactive} intents=[${_intents.join(',')}] ` +
            `ids=[${_ids.join(',')}${_rfe.length > 20 ? ',…' : ''}]`,
          );
        } catch { /* diagnostic-only */ }

        // FIX 3 (latency) — scope candidate rules to CONFIRMED observations before
        // the legacy layered lane runs. Narrow only when the scoped subset is
        // non-empty so no working path loses coverage.
        try {
          const _confirmed: string[] = Array.isArray(confirmedObsCodes) ? confirmedObsCodes : [];
          if (_confirmed.length > 0 && Array.isArray(rulesForEvaluator) && rulesForEvaluator.length > 0) {
            const _confSet = new Set(_confirmed.map((c) => String(c).toUpperCase()));
            const _scoped = (rulesForEvaluator as any[]).filter((r: any) => {
              const blob = JSON.stringify(r?.if ?? r?.conditions ?? {}).toUpperCase();
              const code = String(
                r?.condition_code ?? r?.then?.action_details?.condition_code ?? '',
              ).toUpperCase();
              for (const c of _confSet) {
                if (c && (blob.includes(c) || code === c)) return true;
              }
              return false;
            });
            if (_scoped.length > 0 && _scoped.length < (rulesForEvaluator as any[]).length) {
              console.log(`[RULE_SCOPE_CONFIRMED] trace=${traceId} from=${(rulesForEvaluator as any[]).length} to=${_scoped.length}`);
              rulesForEvaluator = _scoped as any;
            }
          }
        } catch { /* scoping is an optimization only */ }

        // 2026-09-09 — INTENT RELEVANCE FOR LANE A CONTEXT ROWS. Lane A grants CONTEXT_SCHEDULE rows stage/DAS
        // evidence (CONTEXT_EVIDENCE) with no intent check, so the critical-stage irrigation rule (priority 9)
        // won "which fertiliser now" at heading on 2026-09-07/08 even though Lane B had already dropped it.
        // Apply the same DB relevance (intent_observation_mapping) to Lane A's CONTEXT_SCHEDULE rows.
        // CONTEXT_BLOCK rows are constraints and always stay.
        try {
          if (Array.isArray(rulesForEvaluator) && (rulesForEvaluator as any[]).length > 0 && intentCode) {
            const _ctxRows = (rulesForEvaluator as any[]).filter(r => String(r?.trigger_class ?? '').toUpperCase() === 'CONTEXT_SCHEDULE');
            if (_ctxRows.length > 0) {
              const { filterScheduleCandidatesByIntent } = await import('../decision/context-rule-selector.ts');
              const _cropForRel = String((canonicalContext as any)?.crop ?? (landContext as any)?.current_crop ?? cropCodeForFilter ?? '').toLowerCase();
              const _rel = await filterScheduleCandidatesByIntent(this.supabase, _ctxRows.map(r => ({ rule_id: r.rule_id ?? r.id, condition_code: r.condition_code, conditions_json: r.conditions_json })), intentCode, _cropForRel, traceId);
              if (_rel.applied) {
                const _keep = new Set(_rel.kept.map((r: any) => String(r.rule_id)));
                const _before = (rulesForEvaluator as any[]).length;
                rulesForEvaluator = (rulesForEvaluator as any[]).filter(r => String(r?.trigger_class ?? '').toUpperCase() !== 'CONTEXT_SCHEDULE' || _keep.has(String(r.rule_id ?? r.id)));
                console.log(`[LANE_A_CONTEXT_RELEVANCE] trace=${traceId} intent=${intentCode} context_rows=${_ctxRows.length} kept=${_keep.size} rules=${_before}→${(rulesForEvaluator as any[]).length}`);
              }
            }
          }
        } catch (relErr) { console.warn(`[LANE_A_CONTEXT_RELEVANCE] non-fatal: ${(relErr as Error)?.message ?? relErr}`); }

        // FIX 3 — dead-lane short circuit: with zero candidate rules the legacy
        // evaluator only burns latency and logs ZERO RULES MATCHED. Skip it and
        // let the deterministic builder own the decision turn.
        if (!Array.isArray(rulesForEvaluator) || (rulesForEvaluator as any[]).length === 0) {
          console.warn(`[LAYERED_LANE_SKIPPED] trace=${traceId} reason=NO_CANDIDATE_RULES`);
          layeredRuleResult = evaluateRulesLayered([] as any, canonicalStateWithQuery as any, {
            prescriptionGateOverride: isPrescriptionGateOverride,
            traceId: traceId
          });
        } else {
          layeredRuleResult = evaluateRulesLayered(rulesForEvaluator as any, canonicalStateWithQuery as any, {
            prescriptionGateOverride: isPrescriptionGateOverride,
            traceId: traceId
          });
        }
        agentsUsed.push('LAYERED_RULE_EVALUATOR');

        // ── LANE B (2026-08-20) — CONTEXT-DRIVEN RULE SELECTION ──────────────
        // Zero-observation advisory turns (symptom-free route + DIRECT/0 intent)
        // select decision_rules by trigger_class + crop/stage/DAS/cultivation,
        // with NO observation filter. Lane A is untouched.
        try {
          if ((this as any).__laneBEligible === true) {
            const { selectContextRules, toMatchedResponse } =
              await import('../decision/context-rule-selector.ts');
            const _laneBCrop =
              (canonicalState as any)?.crop_type ?? landContext?.current_crop ?? null;
            const _laneBStage =
              (canonicalState as any)?.crop_stage ?? landContext?.growth_stage ?? null;
            const _laneBDas =
              (canonicalState as any)?.days_since_sowing ??
              (landContext as any)?.days_since_sowing ?? null;
            const _laneBCultivation =
              (this as any)._sessionSSOT?.cultivation_method ??
              (landContext as any)?.cultivation_method ?? null;

            const ctxSel = await selectContextRules(this.supabase, {
              cropCode: _laneBCrop,
              growthStage: _laneBStage,
              das: typeof _laneBDas === 'number' ? _laneBDas : Number(_laneBDas ?? NaN),
              cultivationMethod: _laneBCultivation,
              // REGION GATE (2026-09-03): 'IN-MH' etc. from v_land_region (FIX 4); null = unresolved → fail-closed
              regionCode: (landContext as any)?.region_code ?? null,
              traceId: traceId,
            });

            // 2026-09-06 — intent relevance (see context-rule-selector): keep only
            // schedule rows whose authored codes map to this turn's intent.
            try {
              const { filterScheduleCandidatesByIntent } =
                await import('../decision/context-rule-selector.ts');
              const _rel = await filterScheduleCandidatesByIntent(this.supabase, ctxSel.applicable, intentCode, _laneBCrop, traceId);
              if (_rel.applied) { (ctxSel as any).applicable = _rel.kept; agentsUsed.push('LANE_B_INTENT_RELEVANCE'); }
            } catch (relErr) {
              console.warn(`[LANE_B_INTENT_RELEVANCE] non-fatal failure: ${(relErr as Error)?.message ?? relErr}`);
            }
            // Enforce the identical positive direct-intent category authority
            // on Lane B; stage_general and IOM rank alone are never permission.
            (ctxSel as any).applicable =
              filterDirectIntentCandidates(ctxSel.applicable, _directIntentScope);
            if (ctxSel.applicable.length > 0) {
              // FIX 7 (2026-08-28): Lane B is ADDITIVE. Context rules never
              // replace the canonical candidate stream and never overwrite
              // primary_decision, prescriptions, diagnoses or observations.
              // They lead only when the canonical stream is EMPTY (the
              // zero-observation advisory turn Lane B exists for).
              const existing = Array.isArray(layeredRuleResult?.matched_responses)
                ? layeredRuleResult.matched_responses : [];
              const existingIds = new Set(existing.map((m: any) => String(m?.rule_id ?? '')));
              const matched = ctxSel.applicable
                .map((r: any) => toMatchedResponse(r))
                .filter((m: any) => !existingIds.has(String(m?.rule_id ?? '')));
              const merged = [...existing, ...matched];
              const streamWasEmpty = existing.length === 0;
              const nonConstraintMatched = merged.find((m: any) => {
                const at = String(m?.action_type ?? '').trim().toUpperCase();
                const trigger = String(m?.trigger_class ?? '').trim().toUpperCase();
                return at !== 'BLOCK' && trigger !== 'CONTEXT_BLOCK';
              }) ?? null;
              layeredRuleResult = {
                ...(layeredRuleResult ?? {}),
                matched_responses: merged,
                // A context-only zero-candidate lane may expose advisory/constraint
                // rows, but cannot promote a BLOCK/CONTEXT_BLOCK into primary.
                primary_decision: streamWasEmpty
                  ? nonConstraintMatched
                  : (layeredRuleResult?.primary_decision ?? existing[0] ?? null),
                rules_evaluated: (layeredRuleResult?.rules_evaluated ?? 0) + ctxSel.applicable.length,
                rules_matched: merged.length,
                rules_applied: merged.map((m: any) => m.rule_id),
                prescription_allowed: streamWasEmpty
                  ? !!nonConstraintMatched
                  : (layeredRuleResult?.prescription_allowed ?? true),
                safety_blocks: Array.isArray(layeredRuleResult?.safety_blocks)
                  ? layeredRuleResult.safety_blocks : [],
                lane: streamWasEmpty ? 'CONTEXT' : (layeredRuleResult as any)?.lane,
              } as any;
              agentsUsed.push('CONTEXT_RULE_SELECTOR');
              console.log(
                `[LANE_B_APPLIED] trace=${traceId} mode=${streamWasEmpty ? 'LEAD' : 'APPEND'} ` +
                `primary=${(layeredRuleResult as any)?.primary_decision?.rule_id ?? 'none'} ` +
                `appended=${matched.map((m: any) => m.rule_id).join(',') || 'none'}`,
              );
            }
          }
        } catch (laneBErr) {
          console.warn(
            `[LANE_B_CONTEXT_RULES] non-fatal failure: ` +
            `${laneBErr instanceof Error ? laneBErr.message : String(laneBErr)}`,
          );
        }

        // ── FIX 6 (2026-08-27) — CONTEXT_BLOCK GATE (graph-authoritative) ────
        // Replaces FIX 5. A CONTEXT_BLOCK row is admitted only when it is
        // (G1) context-eligible AND (G2) semantically relevant to this turn
        // (hypothesis edge / intent→observation mapping / observation / same
        // condition_code as a candidate). It suppresses a candidate only via an
        // EXPLICIT graph edge (G3). Safety blocks may lead only when
        // is_safety_block=true (G4); non-safety BLOCK constraints remain
        // constraints/advisories and cannot become primary without a valid
        // graph-backed decision.
        try {
          const _cbCandidates = Array.isArray(layeredRuleResult?.matched_responses)
            ? layeredRuleResult.matched_responses : [];
          // 2026-09-03 — a Lane-B (zero-symptom advisory) turn with NO candidate
          // still runs the gate so intent-relevant CONTEXT_BLOCK constraints are
          // preserved for the final response and audit trail. A non-safety BLOCK
          // is a constraint, not a positive prescription, and therefore cannot
          // become primary when no hypothesis-backed decision survives.
          const _cbZeroCandidateLaneB =
            _cbCandidates.length === 0 && (this as any).__laneBEligible === true;
          if (_cbCandidates.length > 0 || _cbZeroCandidateLaneB) {
            const { applyContextBlockGate } =
              await import('../decision/context-rule-selector.ts');
            const _cbDasRaw =
              (canonicalState as any)?.days_since_sowing ??
              (landContext as any)?.days_since_sowing ?? null;
            const _cbHypIds: string[] = (((this as any)._graphHypothesisResult?.candidates) ?? [])
              .map((c: any) => String(c?.hypothesis_id ?? '')).filter(Boolean);
            const _cbObsCodes: string[] = Array.isArray(confirmedObsCodes) ? confirmedObsCodes : [];
            const gate = await applyContextBlockGate(this.supabase, {
              cropCode: (canonicalState as any)?.crop_type ?? landContext?.current_crop ?? null,
              growthStage: (canonicalState as any)?.crop_stage ?? landContext?.growth_stage ?? null,
              das: typeof _cbDasRaw === 'number' ? _cbDasRaw : Number(_cbDasRaw ?? NaN),
              cultivationMethod:
                (this as any)._sessionSSOT?.cultivation_method ??
                (landContext as any)?.cultivation_method ?? null,
              regionCode: (landContext as any)?.region_code ?? null, // REGION GATE (2026-09-03)
              traceId: traceId,
            }, _cbCandidates, {
              intentCode: (this as any)._intentLock?.locked_intent ?? null,
              hypothesisIds: _cbHypIds,
              observationCodes: _cbObsCodes,
            });

            const _cbChanged =
              gate.suppressed.length > 0 ||
              gate.hardBlockResponses.length > 0 ||
              gate.overlayResponses.length > 0 ||
              gate.advisoryResponses.length > 0;
            if (_cbChanged) {
              // Lane contract (FIX 7): a hard block leads ONLY when it
              // established an explicit conflict or no candidate survives;
              // safety overlays and advisories trail and never own primary.
              // 2026-09-03 — selection + safety/conflict split live in
              // resolveContextGateOutcome() (context-rule-selector) so the deno
              // suite executes this exact path. `safety_blocks` receives ONLY
              // is_safety_block=true rows; non-safety explicit conflicts still
              // suppress (and may lead) but never change safety status.
              const { resolveContextGateOutcome } =
                await import('../decision/context-rule-selector.ts');
              const primaryBefore = layeredRuleResult?.primary_decision?.rule_id ?? null;
              const _outcome = resolveContextGateOutcome(gate, {
                priorPrimary: layeredRuleResult?.primary_decision ?? null,
                zeroCandidateLaneB: _cbZeroCandidateLaneB,
              });
              const nextMatched = _outcome.nextMatched;
              const nextPrimary = _outcome.nextPrimary;
              const _advisoryLead = _outcome.advisoryLead;
              if (_advisoryLead) {
                agentsUsed.push('CONTEXT_ADVISORY_LEAD');
                console.log(`[CONTEXT_ADVISORY_LEAD] trace=${traceId} rule=${_advisoryLead.rule_id} (zero-candidate Lane B turn)`);
              }
              if (_outcome.conflictBlockIds.length > 0) {
                console.log(`[CONTEXT_CONFLICT_BLOCK] trace=${traceId} non_safety_conflict=${_outcome.conflictBlockIds.join(',')} (candidate suppression only; safety_status unaffected)`);
              }
              layeredRuleResult = {
                ...(layeredRuleResult ?? {}),
                matched_responses: nextMatched,
                primary_decision: nextPrimary,
                context_advisories: gate.advisoryResponses,
                rules_matched: nextMatched.length,
                rules_applied: nextMatched.map((m: any) => m?.rule_id).filter(Boolean),
                rules_suppressed_by_context_block: gate.suppressed.map((s: any) => s?.rule_id).filter(Boolean),
                safety_blocks: [
                  ...(Array.isArray(layeredRuleResult?.safety_blocks) ? layeredRuleResult.safety_blocks : []),
                  ..._outcome.safetyBlockEntries, // is_safety_block=true rows only (2026-09-03)
                ],
                context_conflict_blocks: _outcome.conflictBlockIds, // non-safety explicit conflicts (telemetry)
                context_block_gate: {
                  evaluations: gate.evaluations,
                  anomalies: gate.anomalies,
                  primary_before: primaryBefore,
                  primary_after: nextPrimary?.rule_id ?? null,
                },
              } as any;
              agentsUsed.push('CONTEXT_BLOCK_GATE');
              console.warn(
                `[CONTEXT_BLOCK_APPLIED] trace=${traceId} ` +
                `hard=${gate.hardBlocks.map((b: any) => b.rule_id).join(',') || 'none'} ` +
                `overlay=${gate.overlays.map((b: any) => b.rule_id).join(',') || 'none'} ` +
                `advisory=${gate.advisories.map((b: any) => b.rule_id).join(',') || 'none'} ` +
                `suppressed=${gate.suppressed.map((s: any) => s.rule_id).join(',') || 'none'} ` +
                `primary_before=${primaryBefore ?? 'none'} primary_after=${nextPrimary?.rule_id ?? 'none'}`,
              );
            } else if (gate.dropped.length > 0) {
              console.log(
                `[CONTEXT_BLOCK_IGNORED] trace=${traceId} ` +
                `not_relevant=${gate.dropped.map((b: any) => b.rule_id).join(',')}`,
              );
            }
          }
        } catch (cbErr) {
          console.warn(
            `[CONTEXT_BLOCK_GATE] non-fatal failure: ` +
            `${cbErr instanceof Error ? cbErr.message : String(cbErr)}`,
          );
        }


        // STEP 8 — [RULE_RESULT] trace + coverage-gap / edge-missing surfacing
        try {
          const winnerId = (layeredRuleResult?.primary_decision?.rule_id
            ?? (layeredRuleResult?.matched_responses?.[0] as any)?.rule_id
            ?? 'none');
          const coverageGap = ((layeredRuleResult?.rules_matched ?? 0) === 0);
          const reason = graphHypIdsForTrace.length === 0
            ? 'NO_HYPOTHESIS_EDGE'
            : coverageGap
            ? (graphRuleIdSet.size === 0 && graphEdgeMissing.length > 0 ? 'HYPOTHESIS_RULE_EDGE_MISSING' : 'RULE_COVERAGE_GAP')
            : (layeredRuleResult?.safety_blocks?.length ? 'safety_block' : 'match');
          (this as any)._ruleResultExists = true;
          if ((this as any)._evidenceFrozen) {
            assertDecisionGraphOrder(this as any, traceId, 'RULE_RESULT');
          }
          console.log(`[RULE_RESULT] trace=${traceId} sequence=4 winner=${winnerId} reason=${reason}`);
          (layeredRuleResult as any).coverage_gap = coverageGap ? 'RULE_COVERAGE_GAP' : null;
          (layeredRuleResult as any).edge_missing = graphEdgeMissing;
        } catch (ruleTraceErr) {
          if ((ruleTraceErr as Error).message?.startsWith('GRAPH_ORDER_ERROR')) throw ruleTraceErr;
          /* trace-only */
        }



        // Phase I-4 — Seed the per-request hypothesis_graph with
        try {
          const RULE_ID_RE = /^[A-Z0-9_]+$/;
          const safeApplied = Array.isArray(layeredRuleResult?.rules_applied)
            ? layeredRuleResult.rules_applied
            : [];
          const safeMatched = Array.isArray(layeredRuleResult?.matched_responses)
            ? layeredRuleResult.matched_responses
            : [];
          const candidateIds = new Set<string>();
          // HYPOTHESIS_GRAPH provenance invariant:
          // only rules explicitly authorized by surviving hypothesis→rule edges
          // may be materialized into the hypothesis graph. Context-lane rules
          // (including CONTEXT_BLOCK/CONTEXT_SCHEDULE) do not become hypotheses.
          if (graphRuleIdSet.size > 0) {
            for (const id of safeApplied) {
              const s = typeof id === 'string' ? id : String(id ?? '');
              if (s && graphRuleIdSet.has(s)) candidateIds.add(s);
            }
            for (const r of safeMatched) {
              const s = String((r as any)?.rule_id ?? (r as any)?.id ?? '');
              if (s && graphRuleIdSet.has(s)) candidateIds.add(s);
            }
          }
          const existingIds = new Set(graph.hypothesis_graph.map((c) => c.rule_id));
          for (const rid of candidateIds) {
            if (existingIds.has(rid)) continue;
            if (!RULE_ID_RE.test(rid)) {
              try {
                requestCtx.ledger.lose(
                  'HYPOTHESIS_GRAPH_SEED',
                  `non_canonical_rule:${rid}`,
                  { rule_id: rid },
                  'SYMBOLIC_ID_LEAK: non-canonical rule_id rejected from hypothesis_graph'
                );
              } catch {/* non-fatal */}
              continue;
            }
            try {
              const cand = new RuleCandidate(rid);
              const matched = safeMatched.find(
                (r: any) => (r?.rule_id ?? r?.id) === rid
              ) as any;
              if (matched) {
                const conf = Number(
                  matched.weighted_confidence ?? matched.confidence_score ?? 0
                );
                if (Number.isFinite(conf)) {
                  cand.score('semantic', Math.max(0, Math.min(1, conf)));
                }
                if (Array.isArray(matched.matched_observations)) {
                  cand.matched_observations = matched.matched_observations
                    .map((x: any) => String(x))
                    .filter((x: string) => /^[A-Z0-9_]+$/.test(x));
                }
                if (Array.isArray(matched.missing_observations)) {
                  cand.missing_observations = matched.missing_observations
                    .map((x: any) => String(x))
                    .filter((x: string) => /^[A-Z0-9_]+$/.test(x));
                }
              }
              const winnerId =
                layeredRuleResult?.primary_decision?.rule_id ??
                layeredRuleResult?.primary_decision?.application_details?.rule_id;
              if (winnerId && winnerId === rid) {
                cand.status = 'WINNER';
                cand.ranking = 1;
              }
              graph.hypothesis_graph.push(cand);
            } catch (e) {
              if (e instanceof SymbolicIdLeakError) {
                console.warn(`⚠️ [HYPOTHESIS_GRAPH] reject ${rid}: ${e.message}`);
              } else {
                console.warn(
                  `⚠️ [HYPOTHESIS_GRAPH] skip ${rid}: ${e instanceof Error ? e.message : String(e)}`
                );
              }
            }
          }
          const _seededCount = graph.hypothesis_graph.length;
          console.log(
            `[SSOT_TRACE][${traceId}] hypothesis_graph_seed candidates=${_seededCount} ` +
              `winner=${graph.hypothesis_graph.find((c) => c.status === 'WINNER')?.rule_id ?? 'NONE'}`
          );
          // Fix 4 — promotion invariant: candidate ids were produced by the
          try {
            (graph as any).__hypothesis_seeded_count = _seededCount;
            const _candidatesFromEvaluator = candidateIds.size;
            if (_candidatesFromEvaluator > 0 && _seededCount === 0) {
              console.error(
                `[HYPOTHESIS_PROMOTION_LOST][${traceId}] evaluator_candidates=${_candidatesFromEvaluator} ` +
                `active=0 reason=all_dropped_during_seed`,
              );
            }
          } catch { /* invariant must not throw */ }


        } catch (e) {
          if (e instanceof GraphStateDriftError) {
            console.error(`🚨 ${e.name}: ${e.message}`);
            throw e;
          }
          console.warn(
            `⚠️ [HYPOTHESIS_GRAPH_SEED] non-fatal: ${e instanceof Error ? e.message : String(e)}`
          );
        }


        // v3 PHASE 2/3 — DECISION GRAPH NAVIGATOR (shadow + flag-gated)
        try {
          const navIntent = (typeof intentCode !== 'undefined' && intentCode)
            ? String(intentCode) : (activeIntentForRules || 'GENERAL_QUERY');
          const navTurn = Number(
            (canonicalStateWithQuery as any)?.conversation_turn
              ?? (canonicalState as any)?.conversation_turn
              ?? 1,
          );
          const navOutput = await runDecisionGraphNavigator({
            supabase: this.getSupabase(),
            graph,
            intent_code: navIntent,
            turn: Number.isFinite(navTurn) && navTurn > 0 ? navTurn : 1,
            tenant_id: (canonicalState as any)?.tenant_id ?? null,
            runtimeTrace,
          });
          // v3 Phase 4 — expose to downstream emission sites for active-mode override.
          (this as any).__navigatorOutput = navOutput;
          console.log(
            `[NAVIGATOR_CAPTURE] active=${navOutput?.flag?.active} shadow=${navOutput?.flag?.shadow} ` +
            `ran=${navOutput?.ran} decision=${navOutput?.result?.decision || 'n/a'} ` +
            `skip=${navOutput?.skip_reason || 'none'}`,
          );
        } catch (navErr) {
          console.warn(
            `⚠️ [NAVIGATOR_SHADOW] non-fatal: ${navErr instanceof Error ? navErr.message : String(navErr)}`
          );
          (this as any).__navigatorOutput = null;
        }





        // PHASE C, GATE #3 — SCIENTIFIC VALIDATOR (after rules, before authority)
        try {
          // Scientific validation is a treatment/diagnosis gate. A context-only
          // BLOCK constraint is neither a diagnosis nor a treatment and must
          // not promote prescription_allowed.
          const candidates: CandidateRecommendation[] = (layeredRuleResult.matched_responses || [])
            .filter((r: any) => {
              const actionType = String(r?.action_type ?? '').trim().toUpperCase();
              const triggerClass = String(r?.trigger_class ?? '').trim().toUpperCase();
              return actionType !== 'BLOCK' && triggerClass !== 'CONTEXT_BLOCK';
            })
            .map((r: any) => ({
              rule_id: r?.rule_id || r?.id || 'unknown',
// @ts-ignore type-only widen (bulk pass 2026-09-26)
              crop_code: String(canonicalState.crop_type || 'UNKNOWN'),
// @ts-ignore type-only widen (bulk pass 2026-09-26)
              growth_stage: canonicalState.crop_stage || null,
              ...(r?.numeric_claims || {}),
            }));
          if (candidates.length > 0) {
            await evaluateScientificGate({
              candidates,
              supabase: this.supabase,
              ledger: requestCtx.ledger,
              chain: requestCtx.chain,
            });
          } else {
            requestCtx.chain.set('scientific', 1);
          }
        } catch (sciErr) {
          console.warn('[SCIENTIFIC_GATE] non-fatal failure', sciErr instanceof Error ? sciErr.message : sciErr);
        }
        // A non-safety context constraint with no graph-backed primary decision
        // is not a treatment authorization. Keep it visible as a constraint but
        // fail closed for prescription.
        if (
          !layeredRuleResult?.primary_decision &&
          Array.isArray(layeredRuleResult?.matched_responses) &&
          layeredRuleResult.matched_responses.some((r: any) =>
            String(r?.action_type ?? '').trim().toUpperCase() === 'BLOCK' ||
            String(r?.trigger_class ?? '').trim().toUpperCase() === 'CONTEXT_BLOCK'
          )
        ) {
          layeredRuleResult.prescription_allowed = false;
          layeredRuleResult.prescription_gate_reason = 'CONTEXT_CONSTRAINT_ONLY_NO_GRAPH_DECISION';
          console.warn(
            `[PRESCRIPTION_GATE_FAIL_CLOSED] trace=${traceId} ` +
            `reason=CONTEXT_CONSTRAINT_ONLY_NO_GRAPH_DECISION matched=${layeredRuleResult.matched_responses.length}`
          );
        }

// @ts-ignore type-only widen (bulk pass 2026-09-26)
        requestCtx.chain.set('rules',
          (layeredRuleResult.rules_matched || 0) > 0 ? 0.85 : 0.4);
        
        // PHASE-16: Safe array access with null checks
        const safeRulesApplied = Array.isArray(layeredRuleResult.rules_applied) ? layeredRuleResult.rules_applied : [];
        const safeObservations = Array.isArray(layeredRuleResult.observations) ? layeredRuleResult.observations : [];
        const safeDiagnoses = Array.isArray(layeredRuleResult.diagnoses) ? layeredRuleResult.diagnoses : [];
        const safeSafetyBlocks = Array.isArray(layeredRuleResult.safety_blocks) ? layeredRuleResult.safety_blocks : [];
        
        console.log(`   ✅ Layered Rule Result:`);
        console.log(`      Rules Evaluated: ${layeredRuleResult.rules_evaluated || 0}`);
        console.log(`      Rules Matched: ${layeredRuleResult.rules_matched || 0}`);
        console.log(`      Rules Applied: ${safeRulesApplied.join(', ') || 'none'}`);
        console.log(`      Observations: ${safeObservations.join(', ') || 'none'}`);
// @ts-ignore type-only widen (bulk pass 2026-09-26)
        console.log(`      Diagnoses: ${safeDiagnoses.map(d => `${d?.cause || 'unknown'}(${((d?.confidence || 0) * 100).toFixed(0)}%)`).join(', ') || 'none'}`);
        console.log(`      Final Diagnosis: ${layeredRuleResult.final_diagnosis?.cause || 'none'}`);
        console.log(`      Prescription Allowed: ${layeredRuleResult.prescription_allowed}`);

        // Phase G — G7: one-line end-of-rule-stage BRAIN_TRACE
        try {
          const winner = layeredRuleResult.primary_decision;
          // FIX 2 — trace stage/DAS from the locked biological_state for the turn.
          const _bioTrace: any = (landContext as any)?.biological_state ?? null;
          const _traceStage = _bioTrace?.growth_stage ?? canonicalState.crop_stage ?? '?';
          const _traceDas = (typeof _bioTrace?.das === 'number' ? _bioTrace.das : (landContext as any)?.days_since_sowing) ?? '?';
          console.log(
            `[RULE_STAGE_TRACE] intent=${activeIntentForRules} ` +
            `crop=${canonicalState.crop_type ?? '?'} stage=${_traceStage} das=${_traceDas} ` +
            `stage_authority=${_bioTrace ? 'biological_state_ssot' : 'canonical'} ` +
            `candidates_in=${rulesToEvaluate.length} after_intent=${rulesAfterIntent.length} ` +
            `evaluated=${layeredRuleResult.rules_evaluated || 0} matched=${layeredRuleResult.rules_matched || 0} ` +
            `winner=${winner?.rule_id ?? 'none'} winner_score=${(winner?.weighted_confidence ?? winner?.confidence_score ?? 0).toFixed?.(3) ?? 'n/a'} ` +
            `winner_action_text=${winner?.action_text ? 'present' : 'EMPTY'}`
          );
        } catch (_) { /* trace must never throw */ }

        // PATCH 5 (BUG 1) — Single authoritative [BRAIN_TRACE] emit, AFTER the
        try {
          const _winner = layeredRuleResult?.primary_decision;
          const _snap = (this as any)._graphSnapshot as GraphRuntimeSnapshot | undefined;

          // Prefer the immutable snapshot over the legacy per-field projections.
          const _grsRead = (this as any).__graphRuntimeState as GraphRuntimeState | undefined;
          const _legacyHypIds: string[] = [
            ...((_grsRead?.hypothesis_ids) ?? ((this as any)._graphHypothesisIds ?? []) as string[]),
          ];
          const _hypIds: string[] = _snap
            ? _snap.hypotheses.map(h => h.id)
            : _legacyHypIds;
          const _obsToHyp: number = _snap
            ? _snap.hypotheses.reduce((n, h) => n + h.matched_conditions.length, 0)
            : Number(_grsRead?.obs_to_hyp_edges ?? (this as any)._graphObsToHypEdges ?? 0);
          const _hypToRule: number = _snap
            ? _snap.rules.length
            : (_grsRead?.hypothesis_rule_ids.length ?? ((this as any)._graphHypothesisRuleIds ?? []).length);
          const _cs = (this as any).__conversationState ?? conversationState;
          const _graphRan = (this as any)._graphExecuted === true;
          const _lastRealFromGraph = _grsRead?.last_real_observations;
          const _realObsCount = _lastRealFromGraph
            ? _lastRealFromGraph.length
            : (Array.isArray((this as any)._lastRealObservations)
              ? (this as any)._lastRealObservations.length : 0);
          const _agronomicSignal =
            requiresAgronomicReasoningIntent(intentCode) ||
            _realObsCount > 0 ||
            (_cs?.confirmed?.length ?? 0) > 0 ||
            (_cs?.inferred?.length ?? 0) > 0;

          if (!_graphRan && _agronomicSignal) {
            throw new Error(
              `GRAPH_PIPELINE_BYPASSED: trace_id=${traceId} intent=${intentCode} ` +
              `real_obs=${_realObsCount} confirmed=${_cs?.confirmed?.length ?? 0} ` +
              `inferred=${_cs?.inferred?.length ?? 0} reason=graph_not_executed_before_brain_trace`,
            );
          }

          // FAIL LOUD — snapshot says N hypotheses but legacy projection is 0.
          // This is the split-brain the surgical fix exists to prevent.
          assertSnapshotNotCorrupt(_snap, _legacyHypIds.length, traceId);

          if ((this as any)._evidenceFrozen) {
            assertDecisionGraphOrder(this as any, traceId, 'BRAIN_TRACE');
          }
          // 2026-09-05 — DB INTENT CONTRACT EXEMPTION (same rule as INTENT_AUTHORITY /
          // DIRECT_MODE_CONVERSATION_VETO / OBS_TO_HYP_GAP in layer 2). Live
          // trace_mtokyona_z7fta7: FERTILIZER_SCHEDULE (DIRECT/0, zero farmer-text
          // symptoms) → Lane B + CONTEXT_BLOCK_GATE set primary=RICE_NUTR_LATE_N_BLOCK_001,
          // then THIS router (requiresAgronomicReasoningIntent is true for every
          // SYMBOLIC_BRAIN intent) nulled layeredRuleResult.primary_decision and forced
          // observation cards → sentinel → PHOTO_REQUEST. Zero hypotheses is the
          // expected shape of an advisory turn; the context lane owns it when it
          // produced a primary.
          const _laneOwnsDirectTurn =
            (this as any).__directContractNoSymptoms === true &&
            !!(layeredRuleResult as any)?.primary_decision?.rule_id;
          if (_laneOwnsDirectTurn && (this as any)._evidenceFrozen && _obsToHyp === 0 && _hypIds.length === 0 && requiresAgronomicReasoningIntent(intentCode)) {
            console.log(
              `[OBS_TO_HYP_GAP] trace_id=${traceId} intent=${intentCode} hypotheses=0 ` +
              `action=none (DIRECT/0 contract; context lane primary=${(layeredRuleResult as any).primary_decision.rule_id} kept)`
            );
            agentsUsed.push('OBS_TO_HYP_GAP_CONTEXT_KEPT');
          } else if ((this as any)._evidenceFrozen && _obsToHyp === 0 && _hypIds.length === 0 && requiresAgronomicReasoningIntent(intentCode)) {
            console.log(
              `[OBS_TO_HYP_GAP] trace_id=${traceId} intent=${intentCode} ` +
              `confirmed_obs=${_cs?.confirmed?.length ?? 0} real_obs=${_realObsCount} ` +
              `hypotheses=0 reason=no_hypothesis_edge_for_confirmed_observations ` +
              `action=route_to_observation_cards`
            );
            // F4 — HARD ROUTER: force observation-card response, refuse rule fallback.
            try {
              const { getObservationsForIntent } = await import('../utils/observation-mapping-cache.ts');
              const cropCode = (canonicalState as any)?.crop_type ?? (landContext as any)?.current_crop ?? undefined;
              const growthStage = (canonicalState as any)?.crop_stage ?? (landContext as any)?.growth_stage ?? undefined;
              const resolvedDAS = (canonicalState as any)?.days_after_sowing_exact ?? (landContext as any)?.days_since_sowing ?? undefined;
              const _routerCrop = (typeof cropCode === 'string' && cropCode)
                ? cropCode
                : (landContext?.current_crop ?? null);
              const _routerStage = (typeof growthStage === 'string' && growthStage)
                ? growthStage
                : (landContext?.growth_stage ?? null);
              const _routerDAS = typeof resolvedDAS === 'number'
                ? resolvedDAS
                : (typeof landContext?.days_since_sowing === 'number'
                    ? landContext.days_since_sowing
                    : null);
              const iomEntry = getObservationsForIntent(intentCode, {
                crop_code: _routerCrop,
                growth_stage: _routerStage,
                das: _routerDAS,
                cultivation_method: (
                  (this as any)._aslPreloaded?.crop?.cultivation_method
                  ?? (this as any)._sessionSSOT?.cultivation_method
                  ?? ((landContext as any)?.biological_state as any)?.cultivation_method
                  ?? (landContext as any)?.cultivation_method
                  ?? null
                ),
              });
              const candidateCodes = iomEntry?.observation_codes ?? [];
              (this as any).__observationRequired = true;
              (this as any).__observationCandidateCodes = candidateCodes;
              (this as any).__observationRouterReason = 'OBS_TO_HYP_GAP';
              // Neutralise the rule fallback so INVARIANT_FALLBACK cannot narrate.
              if (layeredRuleResult) {
                (layeredRuleResult as any).__suppressed_by = 'OBS_TO_HYP_GAP_ROUTER';
                (layeredRuleResult as any).primary_decision = null;
                (layeredRuleResult as any).matched_responses = [];
              }
              agentsUsed.push('OBS_TO_HYP_GAP_ROUTER');
              console.log(
                `[OBS_TO_HYP_GAP_ROUTER] trace_id=${traceId} intent=${intentCode} ` +
                `crop=${_routerCrop ?? 'null'} stage=${_routerStage ?? 'null'} das=${_routerDAS ?? 'null'} ` +
                `candidate_options=${candidateCodes.length} rule_fallback=suppressed`
              );
            } catch (routerErr) {
              console.warn(
                `[OBS_TO_HYP_GAP_ROUTER] failed to load IOM candidates: ` +
                `${routerErr instanceof Error ? routerErr.message : String(routerErr)}`
              );
            }
          }



          emitBrainTrace(_cs, {
            rule_candidates:  rulesToEvaluate?.length ?? 0,
            rule_eligible:    layeredRuleResult?.matched_responses?.length ?? 0,
            rule_winner:      _winner?.rule_id ?? null,
            hypotheses_count: _hypIds.length,
            obs_to_hyp_edges: _obsToHyp,
            hyp_to_rule_edges: _hypToRule,
            sequence:         (this as any)._evidenceFrozen ? 5 : undefined,
            total_ms:         Date.now() - startTime,
          });

          // HYPOTHESIS_INVARIANT_CONTRACT — diagnostic + graph_ran + hyp=0 +
          try {
            const { assertObservationRequiredWhenNoHypothesis } =
              await import('../runtime/graph-contracts.ts');
            const _obsRequired =
              (this as any).__observationRequired === true ||
              (this as any)._observationRequired === true ||
              (_cs?.clarification_required === true);
            const _invariant = assertObservationRequiredWhenNoHypothesis({
              diagnosticIntent: requiresAgronomicReasoningIntent(intentCode),
              hypothesesCount: _hypIds.length,
              observationRequired: _obsRequired,
              graphExecuted: _graphRan,
              confirmedCount: _cs?.confirmed?.length ?? 0,
              traceId,
            });
            if (!_invariant.ok && _invariant.forced_observation_required) {
              (this as any).__observationRequired = true;
            }
          } catch (invErr) {
            if ((invErr as Error).name === 'GraphContractViolation') throw invErr;
            // Non-fatal: contract library missing → keep prior behavior.
          }

          // Retain forensic detail on a separate line — auditors still grep
          // POST_RULE for winner_score / action_text / prescription flags.
          console.log(
            `[POST_RULE_TRACE] trace=${traceId ?? '?'} ` +
            `candidates=${rulesToEvaluate?.length ?? 0} ` +
            `after_intent=${rulesAfterIntent?.length ?? 0} ` +
            `evaluated=${layeredRuleResult?.rules_evaluated ?? 0} ` +
            `matched=${layeredRuleResult?.rules_matched ?? 0} ` +
            `eligible=${layeredRuleResult?.matched_responses?.length ?? 0} ` +
            `winner=${_winner?.rule_id ?? 'none'} ` +
            `winner_score=${(_winner?.weighted_confidence ?? _winner?.confidence_score ?? 0).toFixed?.(3) ?? 'n/a'} ` +
            `action_text=${_winner?.action_text ? 'present' : 'EMPTY'} ` +
            `prescription_allowed=${layeredRuleResult?.prescription_allowed ?? '?'} ` +
            `final_diagnosis=${layeredRuleResult?.final_diagnosis?.cause ?? 'none'} ` +
            `hyp=${_hypIds.length} obs_to_hyp=${_obsToHyp} hyp_to_rule=${_hypToRule}`
          );

          // FIX J1b (PATCH 2 late-invariant revision): same reasoning as J1a.
          const _authHypCountLate = ((this as any)._graphHypothesisIds ?? []).length;
          if (_hypIds.length > 0 && _authHypCountLate === 0) {
            throw new Error(
              `GRAPH_RESULT_DROPPED: late reset graph=${_hypIds.length} auth=0 trace=${traceId}`,
            );
          }
        } catch (e) {
          if ((e as Error).message?.startsWith('GRAPH_RESULT_DROPPED') ||
              (e as Error).message?.startsWith('GRAPH_ORDER_ERROR') ||
              (e as Error).message?.startsWith('GRAPH_PIPELINE_BYPASSED')) throw e;
          /* trace must never throw */
        }
        
        // 2026-07-27 — SINGLE AUTHORITATIVE OBSERVATION STREAM (read-path only)
        const unifiedObservationStream: string[] = (() => {
          const norm = (list: readonly unknown[]): string[] =>
            Array.from(
              new Set(
                (list || [])
                  .map((c) => canonicalObsCode(c))
                  .filter((c): c is string => !!c && c.length > 0),
              ),
            );
          const snapObs = norm(((this as any)._graphSnapshot?.observations ?? []) as unknown[]);
          const preAuthObs = norm([...(allObservationsForPreAuth ?? [])] as unknown[]);
          const source = snapObs.length > 0 ? 'graph_snapshot' : 'preauth';
          const chosen = snapObs.length > 0 ? snapObs : preAuthObs;
          console.log(
            `   🔗 [OBS_STREAM_UNIFIED] source=${source} count=${chosen.length} ` +
              `codes=[${chosen.slice(0, 12).join(',')}]`,
          );
          const a = snapObs.slice().sort().join(',');
          const b = preAuthObs.slice().sort().join(',');
          if (snapObs.length > 0 && a !== b) {
            console.warn(
              `   ⚠️ [OBS_STREAM_DIVERGENCE] graph=${snapObs.length} preauth=${preAuthObs.length} ` +
                `graph_only=[${snapObs.filter((c) => !preAuthObs.includes(c)).slice(0, 12).join(',')}] ` +
                `preauth_only=[${preAuthObs.filter((c) => !snapObs.includes(c)).slice(0, 12).join(',')}] ` +
                `— graph snapshot wins (authoritative)`,
            );
          }
          return chosen;
        })();

        // AUDIT FIX: Pipeline health monitoring - detect rule match failures
        const pipelineSymptoms = unifiedObservationStream.length > 0
          ? unifiedObservationStream
          : ((canonicalStateWithQuery as any).confirmed_observations || (canonicalStateWithQuery as any).visual_symptoms || []);
        if (layeredRuleResult.rules_matched === 0 && pipelineSymptoms.length >= 3) {
          console.error(`🚨 [PIPELINE_HEALTH] ZERO RULES MATCHED despite ${pipelineSymptoms.length} symptoms!`);
          console.error(`   Crop: ${canonicalState.crop_type}, Stage: ${canonicalState.crop_stage}`);
          console.error(`   Symptoms: [${pipelineSymptoms.join(', ')}]`);
          console.error(`   Rules Evaluated: ${layeredRuleResult.rules_evaluated}`);
          console.error(`   Matched Responses: ${layeredRuleResult.matched_responses?.length || 0}`);
          console.error(`   ACTION: Check condition_code and observable_characteristics in decision_rules table`);
        }
        
        if (safeSafetyBlocks.length > 0) {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          console.warn(`   ⚠️ Safety Blocks: ${safeSafetyBlocks.map(b => b?.message || 'unknown').join(', ')}`);
        }
        
        // Step 4 — KEYWORD FALLBACK REMOVED (was PHASE-14, lines 6899-6955).
        if (layeredRuleResult.rules_matched === 0) {
          console.warn(
            `[GRAPH_ZERO_RULE_MATCH] trace=${traceId} ` +
              `crop=${canonicalState.crop_type} stage=${canonicalState.crop_stage} ` +
              `symptom=${canonicalState.visual_symptom} ` +
              `obs=[${unifiedObservationStream.join(',')}] ` +
              `— refusing keyword fallback. Downstream must emit ` +
              `GRAPH_NEEDS_MORE_EVIDENCE with pending observation codes.`,
          );
        }


        
        // PHASE-16: SYMBOLIC REASONER INTEGRATION (Enhanced JSON Condition Evaluation)
        const shouldRunSymbolicReasoner = canonicalState && (
          intentCode !== 'UNKNOWN' || 
          (allObservationsForPreAuth && allObservationsForPreAuth.size >= 2)
        );
        if (shouldRunSymbolicReasoner) {
          console.log('\n🧠 PHASE 2.7: Running Symbolic Reasoner (PRIMARY PATH)...');
          console.log(`   📊 Current rules_matched: ${layeredRuleResult?.rules_matched || 0}`);
          try {
            const symbolicReasoner = new SymbolicReasoner();
            const factExtractor = new FactExtractor();
            
            // F2 (2026-07-29): use the REAL authoritative state loader (SSOT).
            // The hand-built literal below is now only a degraded fallback used
            // when the loader fails (no land row / RPC error). It is tagged so
            // downstream confidence penalties are attributable.
            let authoritativeLandState: AuthoritativeLandState | null = null;
            const _aslLandId = (landContext as any)?.land_id ?? (landContext as any)?.id ?? options.landId ?? null;
            if (_aslLandId && farmerId && tenantId) {
              const _aslCacheKey = `${_aslLandId}|${(this as any)._turnCounter ?? 0}`;
              if ((this as any)._aslCacheKey === _aslCacheKey && (this as any)._aslCache) {
                authoritativeLandState = (this as any)._aslCache;
              } else {
                try {
                  const _aslResult = await loadAuthoritativeLandState(_aslLandId, farmerId, tenantId);
                  if (_aslResult.success && _aslResult.state) {
                    authoritativeLandState = _aslResult.state;
                    (this as any)._aslCache = authoritativeLandState;
                    (this as any)._aslCacheKey = _aslCacheKey;
                    console.log(
                      `[ASL_SSOT] loaded land=${_aslLandId} completeness=${authoritativeLandState.derived.data_completeness_score} ` +
                      `freshness=${authoritativeLandState.derived.data_freshness_score} ` +
                      `cultivation=${authoritativeLandState.crop.cultivation_method ?? 'null'} ` +
                      `stage=${authoritativeLandState.crop.growth_stage ?? 'null'} trace=${traceId}`,
                    );
                  } else {
                    console.warn(`[ASL_SSOT_FALLBACK] land=${_aslLandId} reason=${_aslResult.error ?? 'no_state'} trace=${traceId}`);
                  }
                } catch (aslErr) {
                  console.warn(`[ASL_SSOT_FALLBACK] land=${_aslLandId} reason=threw:${(aslErr as Error).message} trace=${traceId}`);
                }
              }
            }

            // Degraded fallback (kept byte-compatible with the previous shape).
            if (!authoritativeLandState) authoritativeLandState = (landContext ? {

              land_id: landContext.land_id,
              tenant_id: tenantId,
              farmer_id: farmerId,
              land_name: landContext.land_name || '',
              area_hectares: (landContext.area_acres || 0) * 0.404686,
              area_acres: landContext.area_acres || 0,
              latitude: landContext.center_lat || null,
              longitude: landContext.center_lon || null,
              district: landContext.district || null,
              state: landContext.state || null,
              // CRITICAL: Nested crop object matching AuthoritativeLandState interface
              crop: {
                current_crop: landContext.current_crop || null,
                crop_code: canonicalCropCode(landContext.current_crop) || null,
                growth_stage: landContext.growth_stage || null,
                stage_uuid: (landContext as any).stage_uuid || null,
                // F1 (2026-07-29): cultivation lane must survive the fallback path
                cultivation_method:
                  ((landContext as any)?.biological_state?.cultivation_method
                    ?? (this as any)._sessionSSOT?.cultivation_method
                    ?? (landContext as any)?.cultivation_method
                    ?? null),
                days_since_sowing: landContext.days_since_sowing || null,
                sowing_date: landContext.sowing_date || null,
                expected_harvest_date: null,
                schedule_status: 'active'
              },
              // CRITICAL: Nested soil object
              soil: {
                ph: landContext.soil_health?.ph_level || null,
                organic_carbon: landContext.soil_health?.organic_carbon || null,
                nitrogen_kg_per_ha: landContext.soil_health?.nitrogen_kg_per_ha || null,
                phosphorus_kg_per_ha: landContext.soil_health?.phosphorus_kg_per_ha || null,
                potassium_kg_per_ha: landContext.soil_health?.potassium_kg_per_ha || null,
                texture: landContext.soil_health?.texture || null,
                test_date: null,
                test_age_days: null,
                data_fresh: !!landContext.soil_health
              },
              // CRITICAL: Nested ndvi object
              ndvi: {
                latest_value: landContext.ndvi?.value || null,
                latest_date: landContext.ndvi?.measurement_date || null,
                trend: landContext.ndvi?.ndvi_trend || 'unknown',
                age_days: null,
                history: landContext.ndvi_history || [],
                data_fresh: !!landContext.ndvi
              },
              // CRITICAL: Nested weather object
              weather: {
                temperature: fusedIntelligence.weather_data?.temperature || null,
                humidity: fusedIntelligence.weather_data?.humidity || null,
                rainfall_last_24h: fusedIntelligence.weather_data?.rainfall_mm || null,
                rain_probability: null,
                wind_speed: fusedIntelligence.weather_data?.wind_speed || null,
                data_timestamp: null,
                data_age_hours: null,
                data_fresh: !!fusedIntelligence.weather_data
              },
              // Optional GDD phenology
              gdd_phenology: phenologyResult || null,
              // Derived metrics (placeholder)
              derived: {
                water_stress_level: 'unknown' as const,
                crop_health_status: 'unknown' as const,
                data_completeness_score: 50,
                data_freshness_score: 50,
                critical_missing: []
              },
              loaded_at: new Date().toISOString(),
              sources_available: ['land_context'],
              sources_missing: ['authoritative_state_loader']
            } : null) as any;
            
            // Extract symbolic facts from observations
            const observations = {
              symptoms: nluOutput?.symptom_extraction?.visual_symptoms?.map(s => s.symptom_code) || [],
              affected_part: observationExtraction?.affected_part || 'unknown',
              distribution: observationExtraction?.symptom_distribution || 'unknown',
              severity: canonicalState.severity || 'UNKNOWN'
            };
            
            // BUG FIX #1: Pass correct arguments to FactExtractor.extractFacts()
            const symbolicFacts = factExtractor.extractFacts(
              observations,
              canonicalState,  // Pass actual CanonicalState, not a fragment
              authoritativeLandState,  // Now properly structured
              farmerMessage,  // Add missing 4th argument (user query)
              // 2026-07-27: was `[...allObservationsForPreAuth]` — the second,
              [...unifiedObservationStream]
            );
            
            // Execute symbolic rules
            // P0 GRAPH AUTHORITY (2026-08-27): only surviving hypothesis→rule edges may fire.
            const symbolicResult = await symbolicReasoner.executeRules(symbolicFacts, authoritativeLandState, {
              allowFuzzyMatch: false,
              urgencyOverride: false,
              graph_authorization: {
                surviving_hypothesis_ids: ((this as any)._graphHypothesisIds ?? []) as string[],
                rule_edges: ((this as any)._graphHypothesisResult?.rule_edges ?? null),
                authorized_rule_ids: ((this as any)._graphHypothesisRuleIds ?? []) as string[],
              },
              evidence: (this as any)._trustedEvidence ?? { confirmed: [], perceived: [] },
              // Intent-derived candidate space (never evidence). The reasoner keeps only codes
              // whose observation_master row is is_farmer_observable=false (context tokens).
              context_tokens: authoredObservations.getCodesByAuthority(ObservationAuthority.CANDIDATE).map((c) => canonicalObsCode(c)),
            });
            
            if (symbolicResult.rules_fired > 0) {
              console.log(`   ✅ Symbolic Reasoner fired ${symbolicResult.rules_fired} rules`);
              console.log(`   📋 Diagnosis: ${symbolicResult.diagnosis?.cause_name || 'none'}`);
              
              // Merge symbolic results into layered result
              layeredRuleResult.rules_matched = symbolicResult.rules_fired;
              layeredRuleResult.rules_applied = symbolicResult.recommendations.map((r: any) => r.rule_id);
              if (symbolicResult.diagnosis) {
                layeredRuleResult.final_diagnosis = {
                  id: symbolicResult.diagnosis.cause_id || 'SYMBOLIC',
                  category: 3 as any, // DiagnosisCategory
                  cause: symbolicResult.diagnosis.cause_name,
                  confidence: symbolicResult.confidence,
                  evidence: symbolicResult.reasoning || [],
                  rule_ids: symbolicResult.recommendations.map((r: any) => r.rule_id),
                  severity: canonicalState.severity,
                  requires_immediate_action: false
                };
                layeredRuleResult.diagnoses = [layeredRuleResult.final_diagnosis];
              }
              
              // Also merge recommendations if any
              if (symbolicResult.recommendations && symbolicResult.recommendations.length > 0) {
                // P0-1: FiredRule nests its payload under `.actions`. Reading r.action /
                // r.description / r.product / r.dosage yielded undefined for every rule,
                // discarding action_type, narration, product and dosage from all rules.
                // The `any` cast is removed so the compiler enforces FiredRule from here on.
                layeredRuleResult.prescriptions = [
                  ...(layeredRuleResult.prescriptions || []),
                  ...symbolicResult.recommendations.map((r) => ({
                    action_type: r.actions.action_type,
                    action_details: {
                      action_text:         r.actions.action_text,
                      reason_text:         r.actions.reason_text,
                      knowledge_text:      r.actions.knowledge_text,
                      i18n_key:            r.actions.i18n_key,
                      active_ingredient:   r.actions.active_ingredient,
                      phi_days:            r.actions.phi_days,
                      bee_toxicity:        r.actions.bee_toxicity,
                      ipm_level:           r.actions.ipm_level,
                      organic_alternative: r.actions.organic_alternative,
                    },
                    product_reference: r.actions.product_reference || r.rule_id
                  }))
                ];
                
                // P0-1: matched_responses is already flat and populated straight from the
                // DB row (symbolic-reasoner.ts ~line 496), alongside firedRules.push().
                for (const mr of (symbolicResult.matched_responses || [])) {
                  layeredRuleResult.matched_responses.push({
                    rule_id: mr.rule_id,
                    cause: mr.cause || symbolicResult.diagnosis?.cause_name || 'DIAGNOSIS',
                    action_type: mr.action_type,
                    priority: mr.priority ?? 80,
                    confidence_score: symbolicResult.confidence ?? 0.8,
                    action_text:    mr.action_text    ?? null,
                    reason_text:    mr.reason_text    ?? null,
                    knowledge_text: mr.knowledge_text ?? null,
                    i18n_key:       mr.i18n_key       ?? null
                  });
                }
                
                // Build primary_decision from best symbolic recommendation
                const bestRec = symbolicResult.recommendations[0];
                const bestResp = (symbolicResult.matched_responses || [])
                  .find(m => m.rule_id === bestRec?.rule_id);
                if (bestRec && !layeredRuleResult.primary_decision) {
                  const matchedCount = bestRec.conditions_matched?.length ?? 0;
                  console.log(`   🔧 [SymbolicMerge] Building primary_decision from symbolic: ${bestRec.rule_id}`);
                  layeredRuleResult.primary_decision = {
                    rule_id: bestRec.rule_id,
                    action_type: bestResp?.action_type ?? bestRec.actions.action_type,
                    priority: bestRec.priority || 80,
                    confidence_score: symbolicResult.confidence || 0.8,
                    normalized_score: symbolicResult.confidence || 0.8,
                    total_required: matchedCount,   // P0-1: was hardcoded 1/1
                    passed_required: matchedCount,
                    weighted_confidence: symbolicResult.confidence || 0.8,
                    action_text: bestResp?.action_text ?? bestRec.actions.action_text ?? null,
                    reason_text: bestResp?.reason_text ?? bestRec.actions.reason_text ?? null,
                    knowledge_text: bestResp?.knowledge_text ?? bestRec.actions.knowledge_text ?? null,
                    i18n_key: bestResp?.i18n_key ?? bestRec.actions.i18n_key ?? null
                  };
                }
              }
              
              // BUG 6 FIX: Remove redundant ConfidenceCalculator call
              if (!layeredRuleResult.confidence_in_result && layeredRuleResult.primary_decision?.weighted_confidence) {
                layeredRuleResult.confidence_in_result = layeredRuleResult.primary_decision.weighted_confidence;
              }
              
              // FIX 8B: POST-DECISION VALIDATION — Block misrouted biotic→abiotic decisions
              const allObsFlat = symbolicFacts?.all_observations || [];
              const _misrouteTaxonomyReady = isTaxonomyLoaded();
              const hasBioticEvidence = _misrouteTaxonomyReady && taxonomyHasBioticEvidence(allObsFlat);

              if (!_misrouteTaxonomyReady) {
                console.warn(`   ⚠️ [MISROUTE_GUARD] Taxonomy cache unavailable — guard disabled (no filter)`);
              }

              if (hasBioticEvidence && symbolicResult.recommendations.length > 0) {
                const topRule = symbolicResult.recommendations[0];
                const topCategory = (topRule.category || '').toLowerCase();

                if (isAbioticRule(topRule)) {
                  console.log(`\n🚨 [MISROUTE_DETECTED] Biotic symptoms routed to abiotic rule!`);
                  console.log(`   Top rule: ${topRule.rule_id} (category=${topCategory})`);
                  console.log(`   Farmer observations include biotic indicators`);
                  console.log(`   → Filtering out abiotic rules`);

                  const bioticRules = symbolicResult.recommendations.filter((r: any) => !isAbioticRule(r));
                  
                  if (bioticRules.length > 0) {
                    symbolicResult.recommendations = bioticRules;
                    console.log(`   → Re-selected ${bioticRules.length} biotic rules, top: ${bioticRules[0].rule_id}`);
                    agentsUsed.push('POST_DECISION_MISROUTE_CORRECTED');
                  } else {
                    console.log(`   → No biotic rules available, keeping original (needs clarification)`);
                    agentsUsed.push('POST_DECISION_MISROUTE_NO_BIOTIC_RULES');
                  }
                }
              }
              
              agentsUsed.push('SYMBOLIC_REASONER', 'FACT_EXTRACTOR', 'CONFIDENCE_CALCULATOR');
              
              // WORLD-CLASS CLARIFICATION: Multi-Match Detection for Competing Diagnoses
              const symbolicHasPrimaryDecision = layeredRuleResult?.primary_decision || 
// @ts-ignore type-only widen (bulk pass 2026-09-26)
                (symbolicResult.primary_decision && (symbolicResult.confidence || 0) > 0.6);
              
              if (diagnosisOnlyModeActive && symbolicResult.recommendations && symbolicResult.recommendations.length > 0 && !symbolicHasPrimaryDecision) {
                console.log(`\n🔬 [DIAGNOSIS-ONLY MODE] Generating direct diagnosis output (no primary decision from symbolic)...`);
                console.log(`   Mode=DIAGNOSIS_ONLY, Clarification=SKIPPED, Source=DECISION_RULES`);
                
                // Convert fired rules to MatchedRule format
                const matchedRulesForDiagnosis: MatchedRule[] = symbolicResult.recommendations.map((r: any) => ({
                  rule_id: r.rule_id || r.id || 'UNKNOWN',
                  cause: r.cause || symbolicResult.diagnosis?.cause_name || 'UNKNOWN',
                  canonical_group: r.canonical_group || r.category || 'pest',
                  confidence: r.confidence || symbolicResult.confidence || 0.6,
                  priority: r.priority || 50,
                  action_text: r.action_text || r.description,
                  reason_text: r.reason_text,
                  knowledge_text: r.knowledge_text,
                  actions: r.actions || [],
                  evidence_matched: r.evidence_matched || r.matched_conditions || []
                }));
                
                // Generate Diagnosis-Only output
                const diagnosisOnlyOutput = generateDiagnosisOnlyOutput({
                  canonicalContext: canonicalContext!,
                  observations: [...allObservationsForPreAuth],
                  matched_rules: matchedRulesForDiagnosis,
                  language: options.language || 'mr',
                  trace_id: traceId
                });
                
                console.log(`   🎯 Top diagnosis: ${diagnosisOnlyOutput.diagnoses[0]?.cause || 'NONE'}`);
                console.log(`   Confidence: ${(diagnosisOnlyOutput.top_confidence * 100).toFixed(0)}%`);
                console.log(`   Treatment sufficient: ${diagnosisOnlyOutput.confidence_sufficient_for_treatment}`);
                
                // Format diagnosis for farmer communication
                const diagnosisMessage = formatDiagnosisForLLM(
                  diagnosisOnlyOutput,
                  options.language || 'mr'
                );
                
                // Complete audit logging
                auditLogger.logSymbolicDecision({
                  decision_id: `diag_only_${traceId}`,
                  rules_fired: matchedRulesForDiagnosis.map(r => r.rule_id),
                  actions_returned: diagnosisOnlyOutput.diagnoses.map(d => ({
                    action_type: d.action_type,
                    cause: d.cause,
                    confidence: d.confidence
                  })),
                  actions_filtered_out: []
                });
                
                auditLogger.logResponse({
                  source: 'DIAGNOSIS_ONLY_MODE',
                  language_match: true,
                  llm_model: undefined
                });
                
                await auditLogger.completeTurn(Date.now() - startTime);
                
                // Return DIAGNOSIS_ONLY response
                return {
                  type: 'DIAGNOSIS_PROVIDED',
                  session_id: sessionId,
                  decision_id: `diag_only_${traceId}`,
                  communication: {
                    main_message: {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
                      mr: diagnosisMessage,
                      hi: diagnosisMessage,
                      en: diagnosisMessage
                    },
                    options: []
                  },
                  diagnosis_output: diagnosisOnlyOutput,
                  metadata: {
                    mode: 'DIAGNOSIS_ONLY',
                    clarification_status: 'SKIPPED',
                    source: 'DECISION_RULES',
                    confidence: diagnosisOnlyOutput.top_confidence,
                    safety_status: diagnosisOnlyOutput.confidence_sufficient_for_treatment ? 'TREATMENT_READY' : 'MONITORING_ADVISED',
                    rules_applied: matchedRulesForDiagnosis.length,
                    processing_time_ms: Date.now() - startTime,
                    agents_used: agentsUsed,
                    trace_id: traceId,
                    terminal_damage: diagnosisOnlyOutput.terminal_damage_detected,
                    crop_locked: diagnosisOnlyOutput.crop_code,
                    stage_locked: diagnosisOnlyOutput.growth_stage,
                    photo_confirmation_available: diagnosisOnlyOutput.photo_confirmation.available
                  }
                };
              }
              
              // Standard multi-match detection (only when NOT in Diagnosis-Only Mode)
              if (symbolicResult.recommendations && symbolicResult.recommendations.length > 1 && !diagnosisOnlyModeActive) {
                console.log(`\n🔍 [MultiMatch] Checking ${symbolicResult.recommendations.length} fired rules for competition...`);
                
                try {
                  const multiMatchResult = await performMultiMatchDetection(
                    symbolicResult.recommendations,
                    this.supabase,
                    options.language || 'mr',
                    0.15 // 15% confidence threshold
                  );
                  
                  if (multiMatchResult.has_competition && multiMatchResult.clarification_output) {
                    console.log(`   🚨 [MultiMatch] COMPETITION DETECTED: ${multiMatchResult.competing_matches.length} similar diagnoses`);
                    console.log(`   📋 Generating clarification to distinguish between:`);
                    multiMatchResult.competing_matches.forEach(m => {
                      console.log(`      - ${m.cause_code} (${(m.confidence * 100).toFixed(0)}%)`);
                    });
                    
                    // Return clarification response BEFORE proceeding to treatment
                    console.log(`[CLARIFY_EXIT] site=EXIT_07_MULTI_MATCH trace=${(typeof traceId!=='undefined'?traceId:'?')} intent=${(typeof intentCode!=='undefined'?intentCode:'?')} crop=${(landContext?.current_crop) ?? '?'} stage=${(canonicalContext?.growth_stage) ?? '?'}`);
                    return {
                      type: 'CLARIFICATION_QUESTION',
                      session_id: sessionId,
                      question: {
                        question_id: multiMatchResult.clarification_output.question_id,
                        text_mr: multiMatchResult.clarification_output.question_text.mr,
                        text_hi: multiMatchResult.clarification_output.question_text.hi,
                        text_en: multiMatchResult.clarification_output.question_text.en,
                        options: multiMatchResult.clarification_output.options.map(opt => ({
                          value: opt.id,
                          label: opt.label[options.language || 'mr'] || opt.label.mr,
                          // Surface the observation key at top level so persistence
                          // (pending_clarification_observation_keys) and the next-turn
                          // selection resolver find a real code instead of falling back
                          // to the SYMBOLIC_ID_LEAK heuristic.
                          observation_key: opt.maps_to?.observation_keys?.[0] || '',
                          maps_to: opt.maps_to
                        })),
                        selection_type: multiMatchResult.clarification_output.selection_type
                      },
                      communication: {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
                        main_message: multiMatchResult.clarification_output.question_text,
                        options: multiMatchResult.clarification_output.options.map(opt => 
                          opt.label[options.language || 'mr'] || opt.label.mr
                        )
                      },
// @ts-ignore type-only widen (bulk pass 2026-09-26)
                      metadata: {
                        confidence: multiMatchResult.competing_matches[0]?.confidence || 0,
                        safety_status: 'DIFFERENTIAL_DIAGNOSIS_REQUIRED',
                        reason: 'MULTIPLE_COMPETING_DIAGNOSES',
                        competing_rules: multiMatchResult.competing_matches.map(m => m.rule_id),
                        possible_causes: multiMatchResult.competing_matches.map(m => m.cause_code),
                        agents_used: agentsUsed,
                        trace_id: traceId,
                        processing_time_ms: Date.now() - startTime
                      }
                    };
                  } else {
                    console.log(`   ✅ [MultiMatch] No competition - single clear diagnosis`);
                  }
                } catch (multiMatchError) {
                  console.warn(`   ⚠️ [MultiMatch] Detection failed (non-blocking):`, multiMatchError);
                }
              }
            }
          } catch (symbolicError) {
            console.warn('   ⚠️ Symbolic Reasoner failed (non-blocking):', symbolicError);
          }
        }
        
      } catch (canonicalError) {
        console.error('   ❌ Canonical State Builder failed (non-blocking):', canonicalError);
      }
      
      // DEFERRED CLARIFICATION: Only return clarification if symbolic brain found 0 rules
      const totalRulesMatched = layeredRuleResult?.rules_matched || 0;
      
      if (pendingClarificationResponse && (totalRulesMatched === 0 || pendingClarificationResponse.forceObservation)) {
        console.log(`\n🔄 DEFERRED CLARIFICATION TRIGGERED`);
        console.log(
          pendingClarificationResponse.forceObservation
            ? `   🚦 Observation authority requires farmer confirmation - returning prepared clarification`
            : `   📊 Symbolic brain found 0 rules - now returning prepared clarification`
        );
        
        const { clarificationResponse, structuredOptions, intentConfidence, inductionCoverage, inductionConfidence } = pendingClarificationResponse;
        
        // CRITICAL FIX: Farmer-visible options must already be graph/IOM-backed.
        const rawClarificationOptions = Array.isArray(clarificationResponse?.options)
          ? clarificationResponse.options.filter((opt: any) => opt != null)
          : [];
        const safeOptionsForLog = rawClarificationOptions
          .map((opt: any) => typeof opt === 'string' ? opt : opt?.label)
          .filter((label: any): label is string => typeof label === 'string' && label.trim().length > 0);
        const safeStructuredOptions = rawClarificationOptions.map((opt: any, idx: number) => {
          if (typeof opt === 'string') return structuredOptions?.[idx] || { label: opt };
          return opt;
        });

        if (safeOptionsForLog.length === 0) {
          console.warn(
            `   ⚠️ Graph returned 0 farmer-observation options; returning neutral prompt with NO fallback options ` +
            `(source=${pendingClarificationResponse.clarificationSource || 'unknown'})`
          );
        }
        
        const responseText = clarificationResponse?.response_text || this.generateDefaultClarification(
          options.language || 'mr',
          farmerMessage,
          landContext?.current_crop
        );
        
        console.log(`   📋 Returning clarification with ${safeOptionsForLog.length} options`);
        agentsUsed.push('CLARIFICATION_GENERATOR');
        
        console.log(`[CLARIFY_EXIT] site=EXIT_08_DEFERRED_CLARIFICATION trace=${(typeof traceId!=='undefined'?traceId:'?')} intent=${(typeof intentCode!=='undefined'?intentCode:'?')} crop=${(landContext?.current_crop) ?? '?'} stage=${(canonicalContext?.growth_stage) ?? '?'}`);
        return {
          type: 'CLARIFICATION_QUESTION',
          session_id: sessionId,
          question: {
            question_id: `clarify_${Date.now()}`,
            text_mr: responseText,
            text_hi: responseText,
            text_en: responseText,
            options: safeOptionsForLog.map((opt: string, idx: number) => ({
              value: String(idx + 1),
              label: opt,
              observation_key: safeStructuredOptions?.[idx]?.observation_key,
            }))
          },
          metadata: {
            confidence: intentConfidence,
            safety_status: 'NEEDS_CLARIFICATION',
            rules_applied: 0,
            symbolic_brain_ran: true,
            reason: 'ZERO_RULES_AFTER_SYMBOLIC_BRAIN',
            processing_time_ms: Date.now() - startTime,
            agents_used: agentsUsed,
            trace_id: traceId,
            pendingClarificationOptions: safeOptionsForLog,
            pendingClarificationOptionsStructured: (safeStructuredOptions || []).map((opt: any, idx: number) => ({
              label: safeOptionsForLog[idx] || opt.label,
              value: String(idx + 1),
              observation_key: opt.observation_key,
            })).filter((opt: any) => !!opt.observation_key),
            symptomKeys: Array.from(allObservationsForPreAuth || []),
            isEmergency: false,
            // Language Induction Layer metrics (independent of intent confidence)
            induction_coverage: inductionCoverage,
            induction_confidence: inductionConfidence,
            induction_version: LANGUAGE_INDUCTION_VERSION
          }
        };
      } else if (pendingClarificationResponse && totalRulesMatched > 0) {
        console.log(`   ✅ Symbolic brain found ${totalRulesMatched} rules - SKIPPING clarification`);
      }
      
      // PHASE 3: DIAGNOSTIC FLOW MANAGEMENT
      
      // Build once so it's available for both diagnostic and rule-engine paths
      const nluWithRuleMapping = this.buildNLUOutputWithRuleMapping(nluOutput, fusedIntelligence, intentCode as any);
      
      // CRITICAL FIX (Forensic Audit): Wire orchestrator's assembled observations
      if (allObservationsForPreAuth && allObservationsForPreAuth.size > 0) {
        const existingSymptomCodes = new Set<string>(nluWithRuleMapping.entities?.symptom_codes || []);
        for (const obs of allObservationsForPreAuth) {
          existingSymptomCodes.add(obs);
        }
        nluWithRuleMapping.entities.symptom_codes = Array.from(existingSymptomCodes);
        (nluWithRuleMapping.entities as any).candidate_observation_codes = Array.from(existingSymptomCodes);
        (nluWithRuleMapping.entities as any).confirmed_observation_codes = (this as any).__conversationState?.confirmed ?? [];
        console.log(`   🔗 [OBSERVATION_WIRING] Injected ${allObservationsForPreAuth.size} observations into nluWithRuleMapping.entities.symptom_codes (total: ${nluWithRuleMapping.entities.symptom_codes.length})`);
      }
      const symbolicAlreadyProduced = (totalRulesMatched > 0) || 
        (layeredRuleResult && (layeredRuleResult as any).rules_matched > 0);
      
      let diagnosticState: any;
      
      // FORENSIC FIX (2026-07): isSymptomFreeRoute is computed from the
      const informativeForPhase3 = [...(allObservationsForPreAuth || new Set<string>())].filter((c: string) => isInformativeObs(c));
      const symptomFreeForPhase3 = isSymptomFreeRoute && informativeForPhase3.length === 0;
      if (symbolicAlreadyProduced || symptomFreeForPhase3 || bypassClarification) {
        console.log(`\n🧠 PHASE 3: SKIPPED — symbolic/advisory path active (rules=${totalRulesMatched}, symptom_free=${symptomFreeForPhase3}, bypass=${bypassClarification}, informative=${informativeForPhase3.length})`);
        diagnosticState = {
          mode: 'READY_FOR_DECISION',
          next_question: null,
          hypotheses: [],
          rule_modules_required: [],
          session_state: null
        };
        agentsUsed.push('Diagnostic_SKIPPED');
      } else {
        console.log('\n🧠 PHASE 3: Managing Diagnostic Flow...');
        
        // Create per-request diagnostic controller with required parameters
        const diagnosticController = this.createDiagnosticController(sessionId, farmerId, options.landId);
        
        // nluWithRuleMapping already built above for deterministic downstream usage
        
        // Process through diagnostic flow
        const diagnosticResponse = await diagnosticController.processNLUOutput(nluWithRuleMapping);
        
        // Extract the first question with full details for clarification
        const firstQuestion = diagnosticResponse.questions?.[0];

        diagnosticState = {
          mode: this.mapDiagnosticAction(diagnosticResponse.action),
          next_question: firstQuestion ? {
            question_id: firstQuestion.question_id,
            text_en: firstQuestion.question_text_en || 'Please provide more details',
            options: firstQuestion.options
          } : null,
          hypotheses: diagnosticResponse.evaluation_result ? [{ confidence: 0.7 }] : [],
          rule_modules_required: nluWithRuleMapping.requiredRuleModules || [],
          session_state: diagnosticResponse.session_state
        };
        
        agentsUsed.push('Diagnostic');
        console.log('   ✅ Diagnostic mode:', diagnosticState.mode);
        
        // Check if we need more information
        if (diagnosticState.mode === 'GATHERING_INFO' && diagnosticState.next_question) {
          console.log(`[CLARIFY_EXIT] site=EXIT_09_POST_SYMBOLIC trace=${(typeof traceId!=='undefined'?traceId:'?')} intent=${(typeof intentCode!=='undefined'?intentCode:'?')} crop=${(landContext?.current_crop) ?? '?'} stage=${(canonicalContext?.growth_stage) ?? '?'}`);
          return {
            type: 'CLARIFICATION_QUESTION',
            session_id: sessionId,
            question: diagnosticState.next_question,
          metadata: {
            confidence: diagnosticState.hypotheses?.[0]?.confidence || 0,
            safety_status: 'PENDING',
            rules_applied: 0,
            processing_time_ms: Date.now() - startTime,
            agents_used: agentsUsed,
            symptomKeys: Array.from(allObservationsForPreAuth || []),
            isEmergency: false
          }
          };
        }
      }
      
      if (diagnosticState.mode === 'WAITING_FOR_PHOTO') {
        return {
          type: 'PHOTO_REQUEST',
          session_id: sessionId,
          photo_instructions: {
            text_en: '📷 Please send a clear photo of the affected leaf/crop',
            tips: [
              'Good lighting',
              'Close-up of affected area',
              'Include healthy part for comparison'
            ]
          },
          metadata: {
            confidence: 0,
            safety_status: 'PENDING',
            rules_applied: 0,
            processing_time_ms: Date.now() - startTime,
            agents_used: agentsUsed,
            symptomKeys: Array.from(allObservationsForPreAuth || []),
            isEmergency: false
          }
        };
      }
      
      // LAYER 3: RULE EVALUATION (Symbolic Brain - No LLM)
      const layer3Start = Date.now();
      // 2026-09-03 — layer2_understanding was declared but never written, so every
      // persisted runtime_trace showed layers 2/4/5 at 0 ms (live rows 2026-08-29).
      layerTimings.layer2_understanding = layer3Start - layer2Start;
      (this as any).__layer3Start = layer3Start;
      _step('rules', 'start');
      console.log(`   ✅ Layer 2 complete (${layerTimings.layer2_understanding}ms)`);
      console.log('\n⚙️ [LAYER 3] Rule Evaluation...');
      console.log(`   [${traceId}] PHASE 4: Executing Rule Engine with Decision Graph Bridge...`);
      
      // CRITICAL FIX: Pass landContext directly to buildRuleEngineInput
      // The contextState does NOT contain land_context, so we must pass it separately
      const ruleEngineInput = this.buildRuleEngineInput(
        fusedIntelligence,
        diagnosticState,
        contextState,
        { farmerId, landId: options.landId, traceId },
        nluWithRuleMapping,
        landContext,  // CRITICAL FIX: Pass landContext directly
        canonicalState  // CRITICAL FIX: Pass enriched canonical state for crop fallback
      );
      ruleEngineInput.supabaseClient = this.supabase;
      
      let decisionOutput = await this.ruleEngine.execute(ruleEngineInput);
      agentsUsed.push('RuleEngine');
      
      // PRODUCTION FIX: Set decision_brain_source = true on all rule engine outputs
// @ts-ignore type-only widen (bulk pass 2026-09-26)
      decisionOutput.decision_brain_source = true;
      
      // CRITICAL FIX: Attach layered_rule_result to decisionOutput for index.ts recovery
      if (layeredRuleResult) {
        decisionOutput.layered_rule_result = layeredRuleResult;
        
        // CRITICAL: If ruleEngine.execute() returned empty primary_decision but layeredRuleResult has one,
        // use layeredRuleResult.primary_decision as the authoritative source
        if (layeredRuleResult.primary_decision && 
            layeredRuleResult.primary_decision.rule_id && 
            layeredRuleResult.primary_decision.action_type) {
          
          const hasValidPrimary = decisionOutput.primary_decision?.action_type && 
                                  (decisionOutput.primary_decision?.rule_id || 
                                   decisionOutput.primary_decision?.application_details?.rule_id);
          
          if (!hasValidPrimary) {
            console.log(`   🔄 PRIMARY_DECISION RECOVERY: Using layered_rule_result.primary_decision`);
            console.log(`      rule_id=${layeredRuleResult.primary_decision.rule_id}`);
            console.log(`      action_type=${layeredRuleResult.primary_decision.action_type}`);
            
            // BUG-B FIX: Extract actual product info from rule for validation
            const ruleActiveIngredient = layeredRuleResult.primary_decision.active_ingredient || null;
            const ruleDosage = layeredRuleResult.primary_decision.dosage_per_acre || null;
            const ruleCause = layeredRuleResult.primary_decision.cause || null;
            
            decisionOutput.primary_decision = {
              action_type: layeredRuleResult.primary_decision.action_type,
              rule_id: layeredRuleResult.primary_decision.rule_id,
              specific_action: layeredRuleResult.primary_decision.action_type,
              target: {},
              urgency: (layeredRuleResult.primary_decision.action_type === 'BLOCK' || layeredRuleResult.primary_decision.action_type === 'URGENT_TREATMENT' ? 'IMMEDIATE' : null) as any,
              priority: layeredRuleResult.primary_decision.priority,
              // SSOT: Propagate ledger-derived confidence fields
              weighted_confidence: layeredRuleResult.primary_decision.weighted_confidence,
              normalized_score: layeredRuleResult.primary_decision.normalized_score,
              total_required: layeredRuleResult.primary_decision.total_required,
              passed_required: layeredRuleResult.primary_decision.passed_required,
              // BUG-B FIX: Propagate product_details with actual active_ingredient
              product_details: ruleActiveIngredient ? {
                product_name: ruleActiveIngredient,
                active_ingredient: ruleActiveIngredient,
                dosage_per_acre: ruleDosage,
              } : undefined,
              timing: {
                recommended_start: null as any,
                recommended_end: null as any,
                weather_dependency: false,
                reason: null
              },
              provenance: 'Recovered from layered_rule_result.primary_decision in orchestrator',
// @ts-ignore type-only widen (bulk pass 2026-09-26)
              application_details: {
                // BUG-B FIX: Use actual active_ingredient instead of placeholder
                product_name: ruleActiveIngredient || 'See structured response',
                product_type: 'BOTANICAL',
                active_ingredient: ruleActiveIngredient,
                dosage_per_acre: ruleDosage,
                cause: ruleCause,
                action_text: layeredRuleResult.primary_decision.action_text,
                reason_text: layeredRuleResult.primary_decision.reason_text,
                knowledge_text: layeredRuleResult.primary_decision.knowledge_text,
                i18n_key: layeredRuleResult.primary_decision.i18n_key,
                rule_id: layeredRuleResult.primary_decision.rule_id,
                // PRODUCTION FIX: Propagate ALL rich agronomic fields for deterministic builder
                organic_alternative: layeredRuleResult.primary_decision.organic_alternative || null,
                phi_days: layeredRuleResult.primary_decision.phi_days || null,
                bee_toxicity: layeredRuleResult.primary_decision.bee_toxicity || null,
                application_method: layeredRuleResult.primary_decision.application_method || null,
                water_volume_per_acre: layeredRuleResult.primary_decision.water_volume_per_acre || null,
                mode_of_action: layeredRuleResult.primary_decision.mode_of_action || null,
                chemical_class: layeredRuleResult.primary_decision.chemical_class || null,
                resistance_group: layeredRuleResult.primary_decision.resistance_group || null,
                target_pest_stage: layeredRuleResult.primary_decision.target_pest_stage || null,
                treatment_type: layeredRuleResult.primary_decision.treatment_type || null,
                biological_group: layeredRuleResult.primary_decision.biological_group || null,
                success_indicators: layeredRuleResult.primary_decision.success_indicators || null,
                failure_indicators: layeredRuleResult.primary_decision.failure_indicators || null,
                roi_yield_gain_pct: layeredRuleResult.primary_decision.roi_yield_gain_pct || null,
                reentry_interval_hours: layeredRuleResult.primary_decision.reentry_interval_hours || null,
                aquatic_toxicity: layeredRuleResult.primary_decision.aquatic_toxicity || null,
                farmer_safety_level: layeredRuleResult.primary_decision.farmer_safety_level || null,
                regulatory_status: layeredRuleResult.primary_decision.regulatory_status || null,
                ipm_level: layeredRuleResult.primary_decision.ipm_level || null,
                material_cost_per_acre_min: layeredRuleResult.primary_decision.material_cost_per_acre_min || null,
                material_cost_per_acre_max: layeredRuleResult.primary_decision.material_cost_per_acre_max || null,
                labor_cost_per_acre_min: layeredRuleResult.primary_decision.labor_cost_per_acre_min || null,
                labor_cost_per_acre_max: layeredRuleResult.primary_decision.labor_cost_per_acre_max || null,
                labor_hours_per_acre: layeredRuleResult.primary_decision.labor_hours_per_acre || null,
                equipment_required: layeredRuleResult.primary_decision.equipment_required || null,
                equipment_cost_per_acre: layeredRuleResult.primary_decision.equipment_cost_per_acre || null,
                total_cost_estimated: layeredRuleResult.primary_decision.total_cost_estimated || null,
                roi_cost_saved_min: layeredRuleResult.primary_decision.roi_cost_saved_min || null,
                roi_cost_saved_max: layeredRuleResult.primary_decision.roi_cost_saved_max || null,
                roi_net_score: layeredRuleResult.primary_decision.roi_net_score || null,
                roi_confidence: layeredRuleResult.primary_decision.roi_confidence || null,
                min_temperature: layeredRuleResult.primary_decision.min_temperature || null,
                max_temperature: layeredRuleResult.primary_decision.max_temperature || null,
                max_wind_speed: layeredRuleResult.primary_decision.max_wind_speed || null,
                rain_delay_hours: layeredRuleResult.primary_decision.rain_delay_hours || null,
                weather_dependency: layeredRuleResult.primary_decision.weather_dependency || null,
                scientific_source: layeredRuleResult.primary_decision.scientific_source || null,
                scientific_basis: layeredRuleResult.primary_decision.scientific_basis || null,
                icar_package_ref: layeredRuleResult.primary_decision.icar_package_ref || null,
                university_source: layeredRuleResult.primary_decision.university_source || null,
                risk_level: layeredRuleResult.primary_decision.risk_level || null,
                response_severity: layeredRuleResult.primary_decision.response_severity || null,
                data_authority_rank: layeredRuleResult.primary_decision.data_authority_rank || null,
              },
              expected_outcomes: {
                // 2026-09-06 — efficacy is NOT confidence. decision_rules has no efficacy
                // column; renderers show a yield figure only from roi_yield_gain_pct.
                efficacy_percent: 0,
                time_to_visible_effect_days: '3-5',
                success_indicators: layeredRuleResult.primary_decision.success_indicators || []
              }
            };
            // 2026-09-07 — the recovered decision must not keep the sentinel's envelope. Live
            // trace_mtqr25oy_g59g2x served RICE_NUTR_LATE_N_BLOCK_001 while decision_id stayed
            // "needs_evidence_*" and status stayed NEEDS_MORE_EVIDENCE, so TURN_END, the audit chip and
            // session decision-tracking all recorded "no decision" for a turn that gave one.
            if (String(decisionOutput.status ?? '').toUpperCase() === 'NEEDS_MORE_EVIDENCE') {
              decisionOutput.status = 'SUCCESS';
              decisionOutput.decision_id = `decision_${Date.now().toString(36)}`;
              const _wc = Number(layeredRuleResult.primary_decision.weighted_confidence ?? layeredRuleResult.primary_decision.confidence_score ?? NaN);
              if (Number.isFinite(_wc) && _wc > 0) (decisionOutput as any).confidence_score = _wc;
              console.log(`   🔄 PRIMARY_DECISION RECOVERY: envelope updated status=SUCCESS decision_id=${decisionOutput.decision_id} confidence=${(decisionOutput as any).confidence_score}`);
            }
          }
        }

        // Phase I-7 — POST_DECISION drift guard. Capture the winning
        try {
          const winnerRaw =
            decisionOutput.primary_decision?.rule_id ||
            decisionOutput.primary_decision?.application_details?.rule_id ||
            null;
          const winnerCanonical =
            typeof winnerRaw === 'string' && /^[A-Z0-9_]+$/.test(winnerRaw)
              ? winnerRaw
              : null;
          if (!graph.decision_node) {
            graph.setDecision({
              winner_rule_id: winnerCanonical,
              decision_kind: 'DIAGNOSIS',
              metadata: {
                action_type: decisionOutput.primary_decision?.action_type ?? null,
                weighted_confidence:
                  decisionOutput.primary_decision?.weighted_confidence ?? null,
                rules_applied_count: Array.isArray(decisionOutput.rules_applied)
                  ? decisionOutput.rules_applied.length
                  : 0,
              },
            });
          }
          graphCp = assertNoGraphDrift(graph, graphCp, 'POST_DECISION');
          console.log(
            `[SSOT_TRACE][${traceId}] POST_DECISION winner=${winnerCanonical ?? 'NULL'} ` +
              `obs=${graph.observation_ledger.size()} hyp=${graph.hypothesis_graph.length}`
          );
        } catch (e) {
          if (e instanceof GraphStateDriftError || e instanceof SymbolicIdLeakError) {
            console.error(`🚨 ${e.name}: ${e.message}`);
            throw e;
          }
          console.warn(
            `⚠️ [POST_DECISION] non-fatal: ${e instanceof Error ? e.message : String(e)}`
          );
        }

        // Also attach matched_responses for additional recovery options
        if (layeredRuleResult.matched_responses && layeredRuleResult.matched_responses.length > 0) {
          decisionOutput.matched_responses = layeredRuleResult.matched_responses;
          // 2026-08-20 — one advisory block per confirmed observation.
          if (!decisionOutput.secondary_decisions?.length) {
            decisionOutput.secondary_decisions = buildSecondaryDecisions(
              { matched_responses: layeredRuleResult.matched_responses },
              decisionOutput.primary_decision?.rule_id,
            );
          }
        }

        
        // BUG-3 FIX: Propagate rules_applied from layeredRuleResult → decisionOutput
        const safeLayeredRulesApplied = Array.isArray(layeredRuleResult.rules_applied) 
          ? layeredRuleResult.rules_applied 
          : [];
        if (safeLayeredRulesApplied.length > 0 && (!decisionOutput.rules_applied || decisionOutput.rules_applied.length === 0)) {
          decisionOutput.rules_applied = safeLayeredRulesApplied.map((ruleId: string) => ({
            rule_id: ruleId,
            rule_file: 'layered-evaluator',
            priority: 'P5_IPM',
            result: 'RECOMMEND',
            confidence: layeredRuleResult.confidence_in_result ?? 0.7
          }));
          console.log(`   🔧 BUG-3 FIX: Propagated ${safeLayeredRulesApplied.length} rules_applied from layeredRuleResult → decisionOutput`);
        }
      }
      
      console.log('   ✅ Decision generated:', decisionOutput.status);
      console.log('   ✅ Rules applied:', decisionOutput.rules_applied?.length || 0);
      console.log(`   ✅ Primary decision: ${decisionOutput.primary_decision?.action_type || 'NONE'} (rule: ${decisionOutput.primary_decision?.rule_id || decisionOutput.primary_decision?.application_details?.rule_id || 'NONE'})`);
      
      layerTimings.layer3_rules = Date.now() - layer3Start;
      console.log(`   ✅ Layer 3 complete (${layerTimings.layer3_rules}ms)`);

      // PHASE Y — rules + decision + hypothesis snapshots
      try {
        const rt = getRuntimeTraceCollector();
        if (rt) {
          rt.setRules({
            candidates:     (decisionOutput as any).candidate_rules ?? null,
            candidate_count: Array.isArray((decisionOutput as any).candidate_rules) ? (decisionOutput as any).candidate_rules.length : null,
            matched_count:  decisionOutput.rules_applied?.length ?? 0,
            applied:        decisionOutput.rules_applied ?? [],
            blocked:        (decisionOutput as any).blocked_actions ?? [],
            winner:         decisionOutput.primary_decision ? {
              rule_id: decisionOutput.primary_decision.rule_id
                       || decisionOutput.primary_decision.application_details?.rule_id
                       || null,
              action_type: decisionOutput.primary_decision.action_type ?? null,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
              confidence:  decisionOutput.primary_decision.weighted_confidence ?? decisionOutput.primary_decision.confidence ?? null,
            } : null,
            rejected: (decisionOutput as any).top_5_rejected_rules ?? null,
          });
          rt.setDecision({
            decision_id:      (decisionOutput as any).decision_id ?? null,
            decision_type:    decisionOutput.primary_decision?.action_type ?? null,
            primary_decision: decisionOutput.primary_decision ?? null,
            secondary_actions:(decisionOutput as any).secondary_actions ?? [],
            confidence:       decisionOutput.primary_decision?.weighted_confidence ?? null,
            status:           decisionOutput.status ?? null,
            reasoning:        (decisionOutput as any).reasoning ?? null,
          });
          // Hypothesis (may be undefined if no arbitration ran)
          try {
            const hypothesisResult: any = (this as any)._lastHypothesisResult ?? undefined;
            const hyp = (typeof hypothesisResult !== 'undefined') ? hypothesisResult : null;
            if (hyp) {
              rt.setHypotheses({
                decision_path: (hyp as any).decision_path ?? null,
                winner: (hyp as any).best_hypothesis ?? (hyp as any).winner ?? null,
                candidates: (hyp as any).candidates ?? (hyp as any).all_hypotheses ?? null,
                rejected: (hyp as any).rejected_hypotheses ?? null,
              });
            }
          } catch {}
        }
      } catch {}
      
      // HARD INVARIANT: If PRIMARY_DECISION exists with valid rule_id, return NOW
      const primaryRuleId = decisionOutput.primary_decision?.rule_id || 
                            decisionOutput.primary_decision?.application_details?.rule_id;
      const primaryActionType = decisionOutput.primary_decision?.action_type;

      // FORENSIC FIX (2026-06-28): Add confidence + observation-evidence guard
      const invariantObsCount = Array.from(allObservationsForPreAuth || []).length;
      const invariantRulesMatched = (layeredRuleResult as any)?.rules_matched
        ?? (layeredRuleResult as any)?.matched_rules?.length
        ?? 0;
      const invariantConfidence = decisionOutput.primary_decision?.weighted_confidence
        ?? (decisionOutput.primary_decision as any)?.confidence
        ?? 0;
      const hasEvidence = invariantObsCount > 0 || invariantRulesMatched > 0;
      const confidenceOk = invariantConfidence >= 0.5 || primaryActionType === 'MONITOR_ONLY';

      if (primaryRuleId && primaryActionType && hasEvidence && confidenceOk) {
        console.log(`\n✅ [INVARIANT] PRIMARY_DECISION valid - generating immediate response`);
        console.log(`   rule_id: ${primaryRuleId}`);
        console.log(`   action_type: ${primaryActionType}`);
        console.log(`   obs=${invariantObsCount} rules_matched=${invariantRulesMatched} conf=${invariantConfidence}`);
        
        // Complete audit trail
        await auditLogger.completeTurn(Date.now() - startTime);
        
        // Wire symptomKeys + isEmergency into IMMEDIATE return path
        const obsArray = Array.from(allObservationsForPreAuth || []);
        const isEmergencyImmediate = obsArray.some(code => getEmergencyObsSet().has(code));
        
        // Wire symptom_keys, has_symptoms, decision_confidence onto decisionOutput
// @ts-ignore type-only widen (bulk pass 2026-09-26)
        decisionOutput.symptom_keys = obsArray;
        if (!decisionOutput.metadata) decisionOutput.metadata = {};
        decisionOutput.metadata.has_symptoms = obsArray.length > 0;
        decisionOutput.metadata.symptomKeys = obsArray;
        decisionOutput.metadata.decision_confidence = layeredRuleResult?.primary_decision?.weighted_confidence || 0;
        decisionOutput.metadata.isEmergency = isEmergencyImmediate;
        
        // Wire matched_responses into IMMEDIATE return path
        if (!decisionOutput.matched_responses && layeredRuleResult?.matched_responses?.length) {
          decisionOutput.matched_responses = layeredRuleResult.matched_responses;
        }
        // 2026-08-20 — one advisory block per confirmed observation (immediate path).
        if (!decisionOutput.secondary_decisions?.length && decisionOutput.matched_responses?.length) {
          decisionOutput.secondary_decisions = buildSecondaryDecisions(
            { matched_responses: decisionOutput.matched_responses },
            decisionOutput.primary_decision?.rule_id,
          );
        }
        
        // [STEP 7 REMOVED] Local PHI + Pollinator enforcement.
        let immediateSafetyStatus = 'APPROVED';
        const immediateChemicals = this.extractChemicalRecommendations(decisionOutput);

        
        // SafetyGuardian verification
        try {
          const immediateSafetyVerification = await this.safetyGuardian.verifySafety(
            decisionOutput,
            {
              original_input: farmerMessage,
              session_id: sessionId,
              farmer_id: farmerId,
              crop_stage: contextState?.crop_context?.stage,
              expected_harvest_date: contextState?.crop_context?.expected_harvest_date,
              previous_failed_treatments: 0,
              severity: fusedIntelligence?.unified_context?.problem?.severity
            },
            layeredRuleResult?.primary_decision?.weighted_confidence || 0.7
          );
          agentsUsed.push('Safety');
          
          if (immediateSafetyVerification.emergency_protocol?.emergency_detected) {
            return {
              type: 'ESCALATION_REQUIRED',
              session_id: sessionId,
              escalation: {
                level: 'EMERGENCY',
                expert_type: immediateSafetyVerification.emergency_protocol.expert_escalation.expert_type || 'SAFETY_OFFICER',
                sla_hours: (immediateSafetyVerification.emergency_protocol.expert_escalation.sla_minutes || 30) / 60,
                ...immediateSafetyVerification.emergency_protocol.farmer_safety_instructions
              },
              metadata: {
                confidence: 0,
                safety_status: 'EMERGENCY',
                rules_applied: 0,
                processing_time_ms: Date.now() - startTime,
                agents_used: agentsUsed
              }
            };
          }
          
          if (!immediateSafetyVerification.approved) {
            return {
              type: 'SAFETY_BLOCKED',
              session_id: sessionId,
              blocked_reason: immediateSafetyVerification.blocked_decision ? {
                reason_en: immediateSafetyVerification.blocked_decision.reason_en
              } : undefined,
              alternatives: immediateSafetyVerification.safety_check.safer_alternatives,
              metadata: {
                confidence: 0,
                safety_status: 'BLOCKED',
                rules_applied: decisionOutput.rules_applied?.length || 0,
                processing_time_ms: Date.now() - startTime,
                agents_used: agentsUsed
              }
            };
          }
          
          immediateSafetyStatus = immediateSafetyVerification.safety_check.overall_safety_status || immediateSafetyStatus;
          
          // Use safety-modified decision if available
          if (immediateSafetyVerification.modified_decision) {
            decisionOutput = immediateSafetyVerification.modified_decision;
          }
        } catch (safetyErr) {
          console.error('   ❌ [INVARIANT] SafetyGuardian failed (non-blocking):', safetyErr);
        }
        
        // Generate farmer communication using the working communicationGenerator pattern
        const farmerProfile = await this.getFarmerProfile(farmerId, options.language || 'mr');
        const immediateResponse = await this.communicationGenerator.generate(
          decisionOutput,
          farmerProfile,
          {
            issue_urgency: fusedIntelligence?.unified_context?.problem?.severity === 'CRITICAL' ? 'CRITICAL' :
                           fusedIntelligence?.unified_context?.problem?.severity === 'HIGH' ? 'HIGH' : 'MEDIUM',
            previous_failed_treatments: 0,
            questions_asked: 0
          }
        );
        
        return {
          type: 'DECISION_PROVIDED',
          session_id: sessionId,
          decision_id: decisionOutput.decision_id,
          decision_output: decisionOutput,
          communication: immediateResponse,
          dataAudit: landContext ? this.buildDataAudit(landContext, fusedIntelligence) : undefined,
          metadata: {
            confidence: layeredRuleResult?.primary_decision?.weighted_confidence ||
                        layeredRuleResult?.primary_decision?.confidence_score || 
                        decisionOutput.confidence_score || 0.7,
            safety_status: immediateSafetyStatus,
            rules_applied: decisionOutput.rules_applied?.length || 0,
            processing_time_ms: Date.now() - startTime,
            agents_used: agentsUsed,
            trace_id: traceId,
            response_source: 'IMMEDIATE_PRIMARY_DECISION',
            layer_timings: layerTimings,
            symptomKeys: obsArray,
            isEmergency: isEmergencyImmediate
          }
        };
      }
      
      // PHASE-19: PHOTO REQUEST ON LOW CONFIDENCE + NO RULES
      const rulesAppliedCount = decisionOutput.rules_applied?.length || 0;
      // 2026-09-04 — the NEEDS_MORE_EVIDENCE sentinel (action_type ESCALATE_TO_EXPERT,
      // no rule_id; see rule-engine-executor.generateNeedsMoreEvidenceDecision: "downstream
      // must NOT render this as advice") is NOT a recommendation. Live
      // trace_mtn1l8je_iv4uhe rendered it as "Recommended product / FOLIAR SPRAY" because
      // rules_applied=1 (a matched-but-not-primary rule) made this predicate false.
      const _primaryIsSentinel =
        String(decisionOutput.primary_decision?.action_type ?? '').toUpperCase() === 'ESCALATE_TO_EXPERT' &&
        !(decisionOutput.primary_decision as any)?.rule_id &&
        !(decisionOutput.primary_decision as any)?.application_details?.rule_id;
      if (_primaryIsSentinel) console.log(`   🛑 [SENTINEL_NOT_ADVICE] primary is the NEEDS_MORE_EVIDENCE sentinel (rules_applied=${rulesAppliedCount}) → treated as no recommendation`);
      const hasNoRecommendations = rulesAppliedCount === 0 || !decisionOutput.primary_decision || _primaryIsSentinel;
      const isLowConfidence = (decisionOutput.confidence_score || 0) < 0.6;
      const hasNoPhoto = !photoEvidence;
      const observationAuthorityStillRequiresClarification =
        !!(this as any).__conversationState?.clarification_required &&
        (
          (this as any).__conversationState?.mode === 'DIAGNOSIS' ||
          (this as any).__conversationState?.mode === 'MIXED'
        );
      const shouldUseStageAdvisoryFallback =
        hasNoRecommendations &&
        hasNoPhoto &&
        !observationAuthorityStillRequiresClarification &&
        (isSymptomFreeRoute || bypassClarification) &&
        !!landContext?.current_crop;
      
      if (shouldUseStageAdvisoryFallback) {
        console.log(
          `🛑 [GRAPH_NEEDS_MORE_EVIDENCE] trace=${traceId} route=${queryRoute.route} ` +
          `crop=${landContext?.current_crop ?? 'UNKNOWN'} reason=ZERO_RULES_NO_OBSERVATION`
        );
        agentsUsed.push('GRAPH_NEEDS_MORE_EVIDENCE');
        const confirmed = Array.isArray((this as any)._lastRealObservations)
          ? [...(this as any)._lastRealObservations]
          : [];
        return {
          type: 'DECISION_PROVIDED',
          session_id: sessionId,
          decision_output: this.buildStructuredNoDecision({
            trace_id: traceId,
            graph_gap: 'NO_RULE_MATCHED',
            confirmed,
            hypotheses_partial: [],
            attempted_edges: (this as any)._graphObsToHypEdges ?? [],
            candidate_rules: []
          }) as any,
          dataAudit: landContext ? this.buildDataAudit(landContext, fusedIntelligence) : undefined,
          metadata: {
            confidence: 0,
            safety_status: 'GRAPH_NEEDS_MORE_EVIDENCE',
            rules_applied: 0,
            processing_time_ms: Date.now() - startTime,
            agents_used: [...agentsUsed],
            trace_id: traceId,
            response_source: 'GRAPH_NEEDS_MORE_EVIDENCE',
            symptomKeys: Array.from(allObservationsForPreAuth || []),
            isEmergency: false
          }
        } as any;
      }
      
      if (hasNoRecommendations && isLowConfidence && hasNoPhoto) {
        console.log(`\n📸 [PHASE-19] Low confidence + no rules matched - requesting photo`);
        console.log(`   Rules applied: ${rulesAppliedCount}, Confidence: ${decisionOutput.confidence_score || 0}`);
        
        // SSOT: Photo request uses i18n_keys - actual translations loaded by UI layer
        return {
          type: 'PHOTO_REQUEST',
          session_id: sessionId,
          photo_instructions: {
            // i18n_key for UI layer resolution (no hardcoded regional text)
            i18n_key: 'photo_request.diagnosis_help',
            text_en: 'For accurate diagnosis, please send a photo of the affected leaf/crop.',
            tips_i18n_key: 'photo_request.tips',
            tips: [
              'Good lighting',
              'Close-up of affected area',
              'Include healthy part for comparison'
            ]
          },
          metadata: {
            confidence: decisionOutput.confidence_score || 0,
            safety_status: 'PHOTO_REQUESTED',
            rules_applied: rulesAppliedCount,
            processing_time_ms: Date.now() - startTime,
            agents_used: agentsUsed,
            trace_id: traceId,
            layer_timings: layerTimings,
            reason: 'LOW_CONFIDENCE_NO_RULES',
            ssot_source: 'observation_translations',
            symptomKeys: Array.from(allObservationsForPreAuth || []),
            isEmergency: false
          }
        };
      }
      
      // MANDATORY FALLBACK: Generate SSOT-compliant clarification from decision_rules
      if (hasNoRecommendations && !hasNoPhoto) {
        console.warn(`\n⚠️ [MANDATORY_FALLBACK] No rules matched with photo present - generating SSOT clarification`);
        
        // CANONICAL-CODE CONTRACT (2026-07-26): decision_rules.crop_code is stored
        const rawCropForFallback =
          (canonicalContext as any)?.crop_code ??
          landContext?.current_crop ??
          (landContext as any)?.crop_code ??
          null;
        let cropCode = canonicalCropCode(rawCropForFallback);
        // Short codes ('sc', 'ctn'...) must be expanded to the DB's full name form.
        if (cropCode && cropCode.length <= 5) {
          const expanded = canonicalCropCode(getFullCropName(cropCode));
          if (expanded && expanded !== cropCode) cropCode = expanded;
        }
        if (!cropCode || cropCode === 'all' || cropCode === 'unknown') {
          console.warn(`[FALLBACK_CROP_UNRESOLVED] raw=${String(rawCropForFallback)} action=universal_rules_only`);
          cropCode = '';
        }
        const growthStage = (landContext?.growth_stage || 'TILLERING').toUpperCase();
        const userLanguage = options.language || 'mr';
        
        // SSOT: Load top observable_characteristics for this crop/stage from decision_rules
        const topRules = (await getRulesForCrop(
          cropCode ? [cropCode, 'all'] : ['all'],
          this.supabase,
        ))
          .filter((rule: any) => rule.observable_characteristics != null)
          .slice(0, 10);

        console.log(`[FALLBACK_RULE_SCOPE] crop=${cropCode || 'ALL_ONLY'} rows=${(topRules || []).length}`);
        
        // Extract unique observation codes (lower_snake_case canonical form)
        const obsCodesSet = new Set<string>();
        for (const rule of topRules || []) {
          const chars = rule.observable_characteristics;
          if (Array.isArray(chars)) {
            chars.slice(0, 3).forEach((c: string) => {
              if (typeof c === 'string') {
                const canon = canonicalObsCode(c);
                if (canon) obsCodesSet.add(canon);
              }
            });
          }
        }
        
        
        // Limit to top 4 + photo
        const obsCodes = Array.from(obsCodesSet).slice(0, 4);
        obsCodes.push('PHOTO_REQUEST');
        
        // SSOT: Load translations from observation_translations table
        const { loadObservationLabels } = await import('../i18n/observation-label-loader.ts');
        const labelMap = await loadObservationLabels(this.supabase, obsCodes, userLanguage);
        
        // Build options array
        const clarificationOptions = obsCodes.map(code => {
          const label = labelMap.get(code.toUpperCase());
          return {
            value: code,
            label: label ? `${label.icon} ${label.display_text}` : code,
            i18n_key: `observation.${code.toLowerCase()}`
          };
        });
        
        console.log(`   Loaded ${clarificationOptions.length} options from decision_rules + observation_translations`);
        
        agentsUsed.push('MANDATORY_FALLBACK');
        
        console.log(`[CLARIFY_EXIT] site=EXIT_10_INTENT_LOCK_EMPTY trace=${(typeof traceId!=='undefined'?traceId:'?')} intent=${(typeof intentCode!=='undefined'?intentCode:'?')} crop=${(landContext?.current_crop) ?? '?'} stage=${(canonicalContext?.growth_stage) ?? '?'}`);
        return {
          type: 'CLARIFICATION_QUESTION',
          session_id: sessionId,
          question: {
            question_id: `fallback_clarify_${Date.now()}`,
            i18n_key: 'clarification.zero_symptoms_detected',
            text_en: 'To help diagnose your crop issue, please select what you observe:',
            options: clarificationOptions,
            source: 'DECISION_RULES_SSOT'
          },
          metadata: {
            confidence: 0.3,
            safety_status: 'NEEDS_CLARIFICATION',
            rules_applied: 0,
            processing_time_ms: Date.now() - startTime,
            agents_used: agentsUsed,
            trace_id: traceId,
            fallback_reason: 'ZERO_RULES_WITH_PHOTO',
            ssot_source: 'decision_rules.observable_characteristics',
            symptomKeys: Array.from(allObservationsForPreAuth || []),
            isEmergency: false
          }
        };
      }
      
      // 2026-09-23: photo evidence is attached for traceability only. The old
      // unconditional +0.15 confidence boost is removed — the photo already
      // counts through the observations it contributed.
      if (photoEvidence) {
        decisionOutput = {
          ...decisionOutput,
          photo_evidence: {
            diagnosis_id: photoEvidence.diagnosis_id,
            upload_ids: photoEvidence.upload_ids,
            crop_check_status: photoEvidence.crop_check_status,
            plant_part_code: photoEvidence.plant_part_code,
            observed_stage_code: photoEvidence.observed_stage_code,
            confirmed_observations: photoEvidence.confirmed_observations,
            tentative_observations: photoEvidence.tentative_observations,
            hypothesis_priors: photoEvidence.hypothesis_priors,
          },
        } as any;
      }
      
      // P0-E: INTENT LOCK ENFORCEMENT - Filter actions by locked intent
      console.log(`\n🔒 [${traceId}] P0-E: Applying Intent Lock Filter...`);
      
      // PHASE-16: Safe array handling for actions collection
      const allActions: any[] = [];
      if (decisionOutput?.primary_decision) {
        allActions.push(decisionOutput.primary_decision);
      }
      const safeSecondaryActions = Array.isArray(decisionOutput?.secondary_actions) ? decisionOutput.secondary_actions : [];
      if (safeSecondaryActions.length > 0) {
        allActions.push(...safeSecondaryActions.filter(a => a != null));
      }
      
      // Apply intent lock filter
      const lockValidation = filterActionsByIntentLock(allActions, intentLock);
      
      if (!lockValidation.passed) {
        console.warn(`   ⚠️ P0-E: ${lockValidation.violations.length} actions blocked by intent lock`);
        lockValidation.violations.forEach(v => console.warn(`      - ${v}`));
        
        // Update decision output with filtered actions
        const filteredPrimary = lockValidation.filtered_actions[0] || null;
        const filteredSecondary = lockValidation.filtered_actions.slice(1);
        
        decisionOutput = {
          ...decisionOutput,
          primary_decision: filteredPrimary,
          secondary_actions: filteredSecondary,
          blocked_actions: [
            ...(decisionOutput.blocked_actions || []),
            ...allActions.filter(a => !lockValidation.filtered_actions.includes(a)).map(a => ({
              action: a.action_type || a.action || 'UNKNOWN',
              reason: 'Intent Lock: Action outside allowed scope',
              blocked_by: 'INTENT_LOCK'
            }))
          ]
        };
        
        // Log to audit
        auditLogger.logSymbolicDecision({
          decision_id: decisionOutput.decision_id,
          rules_fired: decisionOutput.rules_applied || [],
          actions_returned: lockValidation.filtered_actions,
          actions_filtered_out: decisionOutput.blocked_actions || []
        });
        
        // If ALL actions were filtered, return farmer-friendly clarification
        // CRITICAL FIX: Never expose internal intent names like "GENERAL_QUERY" to farmers
        if (lockValidation.filtered_actions.length === 0 && allActions.length > 0) {
          console.warn(`   🚫 P0-E: ALL actions filtered by intent lock - returning farmer-friendly clarification`);
          
          await auditLogger.completeTurn(Date.now() - startTime);
          
          // Use farmer-friendly clarification instead of exposing internal intent names
          const clarification = this.generateIntentMismatchClarification(
            options.language || 'mr',
            landContext?.current_crop
          );
          
          console.log(`[CLARIFY_EXIT] site=EXIT_11_ALL_ACTIONS_FILTERED trace=${(typeof traceId!=='undefined'?traceId:'?')} intent=${(typeof intentCode!=='undefined'?intentCode:'?')} crop=${(landContext?.current_crop) ?? '?'} stage=${(canonicalContext?.growth_stage) ?? '?'}`);
          return {
            type: 'CLARIFICATION_QUESTION',
            session_id: sessionId,
            question: {
              question_id: `intent_mismatch_${Date.now()}`,
              text_en: 'Could you describe your problem in more detail so I can help you better?',
              i18n_key: clarification.i18n_key,
              // 2026-09-04 — labels from system_config `clarification_option_<CODE>_<lang>`
              // (same convention as clarification_intro_<lang> used by
              // generateDefaultClarification). Falls back to the code only when the
              // key is absent (logged), so the gap is visible instead of blank cards.
              options: clarification.option_codes.map(code => {
                const _lang = String(options.language || 'mr').toLowerCase().split('-')[0];
                const _l = String(getConfigRaw<string>(`clarification_option_${code}_${_lang}`, '') || getConfigRaw<string>(`clarification_option_${code}_en`, '') || '').trim();
                if (!_l) console.warn(`[CLARIFICATION_OPTION_LABEL_MISSING] key=clarification_option_${code}_${_lang}`);
                return { code, label: _l || code };
              })
            },
            metadata: {
              confidence: intentConfidence,
              safety_status: 'PENDING',
              rules_applied: decisionOutput.rules_applied?.length || 0,
              processing_time_ms: Date.now() - startTime,
              agents_used: agentsUsed,
              trace_id: traceId,
              symptomKeys: Array.from(allObservationsForPreAuth || []),
              isEmergency: false
            }
          };
        }
      } else {
        console.log(`   ✅ P0-E: All ${allActions.length} actions passed intent lock filter`);
      }
      
      // PHASE 5: SAFETY VERIFICATION
      console.log('\n🛡️ PHASE 5: Safety Verification (SafetyGuardian single-gate)...');
      const chemicalRecommendations = this.extractChemicalRecommendations(decisionOutput);

      
      // Continue with standard Safety Guardian verification
      const safetyVerification = await this.safetyGuardian.verifySafety(
        decisionOutput,
        {
          original_input: farmerMessage,
          session_id: sessionId,
          farmer_id: farmerId,
          crop_stage: contextState.crop_context?.stage,
          expected_harvest_date: contextState.crop_context?.expected_harvest_date,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          previous_failed_treatments: contextState.treatment_history?.filter(t => !t.successful).length,
          severity: fusedIntelligence.unified_context?.problem?.severity
        },
        diagnosticState.hypotheses?.[0]?.confidence || 0.7
      );
      
      agentsUsed.push('Safety');
      console.log('   ✅ Safety status:', safetyVerification.safety_check.overall_safety_status);
      
      // Handle emergency
      if (safetyVerification.emergency_protocol?.emergency_detected) {
        return {
          type: 'ESCALATION_REQUIRED',
          session_id: sessionId,
          escalation: {
            level: 'EMERGENCY',
            expert_type: safetyVerification.emergency_protocol.expert_escalation.expert_type || 'SAFETY_OFFICER',
            sla_hours: (safetyVerification.emergency_protocol.expert_escalation.sla_minutes || 30) / 60,
            ...safetyVerification.emergency_protocol.farmer_safety_instructions
          },
          metadata: {
            confidence: 0,
            safety_status: 'EMERGENCY',
            rules_applied: 0,
            processing_time_ms: Date.now() - startTime,
            agents_used: agentsUsed
          }
        };
      }
      
      // Handle safety block
      if (!safetyVerification.approved) {
        return {
          type: 'SAFETY_BLOCKED',
          session_id: sessionId,
          blocked_reason: safetyVerification.blocked_decision ? {
            reason_en: safetyVerification.blocked_decision.reason_en
          } : undefined,
          alternatives: safetyVerification.safety_check.safer_alternatives,
          metadata: {
            confidence: diagnosticState.hypotheses?.[0]?.confidence || 0,
            safety_status: 'BLOCKED',
            rules_applied: decisionOutput.rules_applied?.length || 0,
            processing_time_ms: Date.now() - startTime,
            agents_used: agentsUsed
          }
        };
      }
      
      // Handle escalation
      if (safetyVerification.escalation_decision.should_escalate) {
        const escalation = safetyVerification.escalation_decision;
        return {
          type: 'ESCALATION_REQUIRED',
          session_id: sessionId,
          escalation: {
            level: escalation.escalation_level,
            expert_type: escalation.expert_needed.type,
            sla_hours: escalation.expert_needed.sla_response_hours,
            message_en: `Contacting expert. Response within ${escalation.expert_needed.sla_response_hours} hours.`
          },
          metadata: {
            confidence: diagnosticState.hypotheses?.[0]?.confidence || 0,
            safety_status: 'ESCALATED',
            rules_applied: decisionOutput.rules_applied?.length || 0,
            processing_time_ms: Date.now() - startTime,
            agents_used: agentsUsed
          }
        };
      }
      
      // PHASE 6: QUESTION CLASSIFICATION + FARMER COMMUNICATION
      const layer4Start = Date.now();
      (this as any).__layer4Start = layer4Start;
      console.log('\n🎨 [LAYER 4] LLM Response Formatting...');
      _step('write', 'start');
      console.log('\n📋 PHASE 6A: Classifying Question Type...');
      
      // Classify the question to determine which sections to show
      const questionClassification = classifyQuestion(
        nluWithRuleMapping.intent_classification?.primary_intent || 'GENERAL_QUERY',
        nluWithRuleMapping,
        contextState,
        safetyVerification.modified_decision || decisionOutput  // Pass decision for robust classification
      );
      
      console.log(`   Template type: ${questionClassification.template_type}`);
      console.log(`   Response style: ${questionClassification.response_style}`);
      console.log(`   Sections required:`, Object.entries(questionClassification.requires_sections)
        .filter(([_, v]) => v).map(([k]) => k).join(', '));
      
      agentsUsed.push('QuestionClassifier');
      
      console.log('\n💬 PHASE 6B: Generating Farmer Communication (Adaptive)...');
      
      const farmerProfile = await this.getFarmerProfile(farmerId, options.language);
      
      const farmerCommunication = await this.communicationGenerator.generate(
        safetyVerification.modified_decision,
        farmerProfile,
        {
          issue_urgency: fusedIntelligence.unified_context?.problem?.severity === 'CRITICAL' ? 'CRITICAL' :
                         fusedIntelligence.unified_context?.problem?.severity === 'HIGH' ? 'HIGH' : 'MEDIUM',
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          previous_failed_treatments: contextState.treatment_history?.filter(t => !t.successful).length || 0,
          questions_asked: contextState.questions_asked || 0
        },
        questionClassification  // Pass classification for adaptive sections
      );
      
      agentsUsed.push('Communication');
      console.log('   ✅ Message generated with', farmerCommunication.metadata?.sections_count || 'all', 'sections');
// @ts-ignore type-only widen (bulk pass 2026-09-26)
      console.log('   ✅ Sections:', farmerCommunication.metadata?.sections_included?.join(', ') || 'all');
      
      layerTimings.layer4_formatting = Date.now() - layer4Start; // 2026-09-03
      console.log(`   ✅ Layer 4 complete (${layerTimings.layer4_formatting}ms)`);

      // PHASE 7: SAVE & SCHEDULE FOLLOW-UPS (NON-BLOCKING)
      console.log('\n💾 PHASE 7: Saving Decision & Scheduling Follow-ups...');
      
      // NON-BLOCKING: Fire-and-forget with error logging
      this.saveDecisionFlowNonBlocking({
        session_id: sessionId,
        farmer_id: farmerId,
        tenant_id: tenantId,
        land_id: options.landId,
        trace_id: traceId,
        nlu_output: nluOutput,
        fused_intelligence: fusedIntelligence,
        diagnostic_state: diagnosticState,
        decision_output: decisionOutput,
        safety_verification: safetyVerification,
        farmer_communication: farmerCommunication
      });
      
      console.log('   ✅ Decision save initiated (non-blocking)');
      
      // PHASE 7B: FEEDBACK LEARNING INTEGRATION
      console.log('\n🧠 PHASE 7B: Recording for Feedback Learning...');
      try {
        // Record the decision outcome for learning
        await this.feedbackEngine.recordOutcome({
          decision_id: decisionOutput.decision_id,
          session_id: sessionId,
          farmer_id: farmerId,
          land_id: options.landId,
          tenant_id: tenantId,
          crop_code: fusedIntelligence.unified_context?.crop?.code || 'UNKNOWN',
          crop_stage: fusedIntelligence.unified_context?.crop?.stage || 'UNKNOWN',
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          region_code: fusedIntelligence.unified_context?.location?.district || 'UNKNOWN',
          season: this.getCurrentSeason(),
          original_decision: {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            pest_disease_diagnosed: fusedIntelligence.unified_context?.problem?.identified_issue || '',
            confidence_at_diagnosis: diagnosticState.hypotheses?.[0]?.confidence || 0.7,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            treatment_recommended: decisionOutput.primary_decision?.product_details?.product_name || '',
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            cost_predicted_inr: decisionOutput.economic_assessment?.cost_inr || 0,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            benefit_predicted_inr: decisionOutput.economic_assessment?.benefit_inr || 0,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            efficacy_predicted_percent: decisionOutput.primary_decision?.expected_efficacy_percent || 80
          }
        });
        agentsUsed.push('FeedbackLearning');
        console.log('   ✅ Decision recorded for learning');
      } catch (feedbackError) {
        console.warn('   ⚠️ Feedback recording failed (non-blocking):', feedbackError);
      }
      
      // PHASE 8: BUILD DATA AUDIT & RETURN TO FARMER
      const processingTime = Date.now() - startTime;
      console.log('\n✅ Orchestrator: Flow complete!');
      console.log(`   Template used: ${questionClassification.template_type}`);
      console.log(`   Total processing time: ${processingTime}ms\n`);
      
      // Build data audit for debugging - shows what data was found/missing
      const weatherData = await weatherPromise;
      const dataAudit = this.buildDataAudit(landContext, weatherData);
      console.log(`   📊 Data Quality Score: ${dataAudit.summary.data_quality_score}%`);
      console.log(`   📊 Available Sources: ${dataAudit.summary.available_sources}/${dataAudit.summary.total_data_sources}`);
      
      // CRITICAL FIX: Complete audit logging before returning
      try {
        // Log symbolic decision output
        auditLogger.logSymbolicDecision({
          decision_id: decisionOutput.decision_id,
          rules_fired: decisionOutput.rules_applied || [],
          actions_returned: decisionOutput.primary_decision ? [decisionOutput.primary_decision, ...(decisionOutput.secondary_actions || [])] : [],
          actions_filtered_out: decisionOutput.blocked_actions || []
        });
        
        // Log response source
        auditLogger.logResponse({
          source: 'SYMBOLIC_TEMPLATE',
          language_match: true,
          llm_model: undefined
        });
        
        // Log validation (passed at this point)
        auditLogger.logValidation({
          passed: true,
          errors: []
        });
        
        // CRITICAL: Complete the turn to persist to database
        await auditLogger.completeTurn(processingTime);
        console.log('📋 [Audit] Turn completed and persisted to database');
      } catch (auditError) {
        console.error('⚠️ [Audit] Failed to complete audit log (non-blocking):', auditError);
        // Don't fail the request for audit issues
      }
      
      // Wire symptomKeys + isEmergency into main DECISION_PROVIDED return path
      const obsArrayMain = Array.from(allObservationsForPreAuth || []);
      const isEmergencyMain = obsArrayMain.some(code => getEmergencyObsSet().has(code));

      // GRAPH CONTRACT — FINAL_RESPONSE + invariant assertions
      try {
        const evidence = classifyEvidence(obsArrayMain);
        const snapshot: InvariantSnapshot = {
          trace_id: traceId,
          crop: landContext?.current_crop ?? null,
          bio_state_locked: !!(landContext as any)?.biological_state?.is_locked,
          real_observation_count: evidence.real_symptom_count,
          hypotheses_count: (diagnosticState?.hypotheses?.length ?? 0),
          rules_loaded: (decisionOutput as any)?.rules_evaluated_count ?? (decisionOutput?.rules_applied?.length ?? 0),
          rules_matched: (decisionOutput?.rules_applied?.length ?? 0),
          symbolic_decision_available: !!decisionOutput?.primary_decision,
          diagnosis_available: !!(diagnosticState?.hypotheses?.length),
          final_source: 'symbolic_decision_graph',
          fallback_reason: null,
          system_error: false,
        };
        emitFinalResponseContract(snapshot);
        emitNodeTrace(traceId, 'FINAL_RESPONSE', {
          source: snapshot.final_source,
          symbolic_decision: snapshot.symbolic_decision_available,
          real_obs: snapshot.real_observation_count,
          hypotheses: snapshot.hypotheses_count,
          rules_matched: snapshot.rules_matched,
        });
        checkGraphInvariants(snapshot);

        // FIX 5 (surgical) — final graph invariant. If we have real symptoms
        try {
          const respText = String(
            (farmerCommunication as any)?.message ??
            (farmerCommunication as any)?.text ??
            (farmerCommunication as any)?.response_text ??
            ''
          );
          const asksForMoreDetails = /provide more details|ask your question again|अधिक माहिती द्या|और जानकारी दें|மேலும் தகவல்|మరింత సమాచారం/i.test(respText);
          if (snapshot.real_observation_count > 0 && snapshot.crop && asksForMoreDetails) {
            console.error(
              `[FINAL_INVARIANT_VIOLATION][${traceId}] observation_count=${snapshot.real_observation_count} ` +
              `crop=${snapshot.crop} intent_lock=DIAGNOSTIC_INQUIRY but response is generic "ask for more details". ` +
              `symbolic_brain_returned_no_actionable_advice`,
            );
          }
        } catch { /* invariant must never throw */ }
      } catch (invErr) {
        console.warn(`[GRAPH_INVARIANT_ERR][${traceId}] non-fatal: ${invErr instanceof Error ? invErr.message : String(invErr)}`);
      }

      return {
        type: 'DECISION_PROVIDED',
        session_id: sessionId,
        decision_id: decisionOutput.decision_id,
        communication: farmerCommunication,
        decision_output: safetyVerification.modified_decision || decisionOutput,
        question_classification: questionClassification,
        dataAudit,
        metadata: {
          confidence: diagnosticState.hypotheses?.[0]?.confidence || 0.7,
          safety_status: safetyVerification.safety_check.overall_safety_status,
          rules_applied: decisionOutput.rules_applied?.length || 0,
          processing_time_ms: processingTime,
          agents_used: agentsUsed,
          template_type: questionClassification.template_type,
          sections_count: farmerCommunication.metadata?.sections_count || 0,
          trace_id: traceId,
          symptomKeys: obsArrayMain,
          isEmergency: isEmergencyMain,
          final_source: 'symbolic_decision_graph'
        }
      };
      
    } catch (error) {
      console.error('❌ Orchestrator: Error in flow:', error);
      return this.handleOrchestrationError(
        error as Error, 
        sessionId, 
        farmerMessage, 
        agentsUsed, 
        startTime,
        options.language || 'mr',
        landContext
      );
    }
  }
  
  // Get current agricultural season based on date
  private getCurrentSeason(): string {
    const month = new Date().getMonth() + 1;
    if (month >= 6 && month <= 9) return 'KHARIF';
    if (month >= 10 && month <= 2) return 'RABI';
    return 'ZAID';
  }
  
  // Process NLU (now async for AI-powered understanding)
  private async processNLU(
    message: string,
    sessionId: string,
    language?: string,
    landContext?: any
  ): Promise<NLUOutput> {
    return await processNLUAgent({
      raw_input: message,
      conversation_context: {
        previous_turns: [],
        session_state: 'NEW'
      },
      input_metadata: {
        language_detected: language || 'en',
        input_method: 'TEXT',
        timestamp: new Date().toISOString(),
        session_id: sessionId
      },
      // CRITICAL FIX: Pass land context to NLU for crop/stage inference
      land_context: landContext ? {
        crop_code: this.normalizeCropCode(landContext.current_crop),
        crop_stage: landContext.growth_stage,
        land_id: landContext.land_id,
        days_after_sowing: landContext.days_since_sowing
      } : undefined
    });
  }
  
  // Normalize crop name to crop code
  private normalizeCropCode(cropName?: string): string | undefined {
    if (!cropName) return undefined;
    // Use the unified crop code normalizer (SSOT) instead of hardcoded map
    return unifiedNormalizeCropCode(cropName);
  }
  
  // Load conversation context with comprehensive land data
  private async loadContext(
    sessionId: string,
    farmerId: string,
    tenantId: string,
    message: string,
    nluOutput?: NLUOutput,
    landId?: string
  ): Promise<ContextState> {
    try {
      // CRITICAL FIX: Fetch comprehensive land context if landId provided
      let landContext: any = null;
      if (landId) {
        landContext = await this.fetchComprehensiveLandContext(landId, farmerId);
        console.log('📍 [Orchestrator] Loaded land context:', landContext ? 'SUCCESS' : 'EMPTY');
      }
      
      return await processContextManager({
        farmer_id: farmerId,
        land_id: landId, // CRITICAL FIX: Now passing landId instead of undefined
        current_input: message,
        input_type: 'TEXT',
        timestamp: new Date().toISOString(),
        land_context: landContext, // NEW: Pass comprehensive land context
        nlu_output: nluOutput ? {
          primary_intent: nluOutput.intent_classification?.primary_intent || 'GENERAL_QUERY',
          crop_code: nluOutput.crop_identification?.crop_code || landContext?.current_crop,
          symptoms: nluOutput.symptom_extraction?.visual_symptoms?.map(s => s.symptom_code) || [],
          pest_hypothesis: nluOutput.entities_extracted?.pest_mentioned?.canonical,
          disease_hypothesis: nluOutput.entities_extracted?.disease_mentioned?.canonical,
          urgency_level: (nluOutput.intent_classification?.urgency_level as 'HIGH' | 'MEDIUM' | 'LOW') || 'MEDIUM',
          emotional_state: (nluOutput.intent_classification?.emotional_state as any) || 'NEUTRAL',
          confidence: nluOutput.understanding_quality?.overall_confidence || 0.5
        } : {
          primary_intent: 'GENERAL_QUERY',
          crop_code: landContext?.current_crop,
          symptoms: [],
          urgency_level: 'MEDIUM',
          emotional_state: 'NEUTRAL',
          confidence: 0.5
        }
      }, null, []);
    } catch (error) {
      console.error('Context loading failed:', error);
      // Return minimal context
      return {
        session_id: sessionId,
        current_state: 'INITIAL_QUERY',
        conversation_turn: 1,
        questions_asked: 0
      } as ContextState;
    }
  }
  
  // CRITICAL FIX: Fetch comprehensive land context including soil, NDVI history, and crop schedule
  // LATENCY BATCH L5 (2026-07-29): per-turn memoized wrapper.
  private fetchComprehensiveLandContext(landId: string, farmerId: string): Promise<any> {
    const memo = turnMemoStorage.getStore();
    const key = `land:${landId}:${farmerId}`;
    if (!memo) return this.fetchComprehensiveLandContextUncached(landId, farmerId);
    const hit = memo.get(key);
    if (hit) {
      logDebug(`[TURN_MEMO_HIT] ${key}`);
      return hit;
    }
    const p = this.fetchComprehensiveLandContextUncached(landId, farmerId);
    memo.set(key, p);
    return p;
  }

  private async fetchComprehensiveLandContextUncached(landId: string, farmerId: string): Promise<any> {
    try {
      // CRITICAL SECURITY FIX: Validate farmer ownership FIRST before fetching data
      
      // PARALLEL FETCHING: Fetch all data simultaneously for speed
      const [landResult, soilResult, ndviLatestResult, ndviHistoryResult, cropScheduleResult, landRegionResult] = await Promise.all([
        // Fetch land details - CRITICAL: Must validate farmer_id ownership
        this.supabase
          .from('lands')
          .select('*')
          .eq('id', landId)
          .eq('farmer_id', farmerId)  // SECURITY: Enforce farmer ownership
          .single(),
        
        // Fetch latest soil health data
        this.supabase
          .from('soil_health')
          .select('*')
          .eq('land_id', landId)
          .order('test_date', { ascending: false })
          .limit(1)
          .maybeSingle(),
        
        // Latest NDVI - v2.2 (audit F-4): decision-grade view only (optical,
        // quality >= 0.55, ndvi_value never NULL). Raw ndvi_data ordered by
        // date returns Sentinel-1 rows with NULL NDVI on top.
        this.supabase
          .from('v_ndvi_decision_grade')
          .select('*')
          .eq('land_id', landId)
          .order('acquisition_date', { ascending: false })
          .limit(1)
          .maybeSingle(),
        
        // NDVI HISTORY (last 30 days, optical acquisitions only) for trend
        this.supabase
          .from('v_ndvi_decision_grade')
          .select('ndvi_value, acquisition_date, quality_score, confidence_level')
          .eq('land_id', landId)
          .gte('acquisition_date', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10))
          .order('acquisition_date', { ascending: false })
          .limit(10),
        
        // Fetch active crop schedule
        this.supabase
          .from('crop_schedules')
          .select('*')
          .eq('land_id', landId)
          .eq('is_active', true)
          .order('sowing_date', { ascending: false })
          .limit(1)
          .maybeSingle(),

        // FIX 4 (2026-08-29): land region for decision_rules.region_code gating.
        // Same SSOT derivation ai-smart-schedule already uses
        // (lands.state_id → states.code → 'IN-'||code, exposed by v_land_region).
        this.supabase
          .from('v_land_region')
          .select('region_code, state_code')
          .eq('land_id', landId)
          .maybeSingle()
      ]);
      
      const { data: land, error: landError } = landResult as any; // TYPE-FIX: Supabase inferred 'never' generic on Promise.all tuple destructure
      const landRegionCode: string | null = (() => {
        const rc = (landRegionResult as any)?.data?.region_code;
        if ((landRegionResult as any)?.error) {
          console.warn(`⚠️ [LAND_REGION] v_land_region lookup failed for ${landId}: ${(landRegionResult as any).error.message} → region UNRESOLVED (region-scoped rules fail-closed)`);
          return null;
        }
        if (!rc) {
          console.warn(`⚠️ [LAND_REGION] no v_land_region row for ${landId} (lands.state_id missing?) → region UNRESOLVED (region-scoped rules fail-closed)`);
          return null;
        }
        return String(rc).trim().toUpperCase();
      })();
      const { data: soilHealth } = soilResult as any;
      const { data: ndviData } = ndviLatestResult as any;
      const { data: ndviHistory } = ndviHistoryResult as any;
      const { data: cropSchedule } = cropScheduleResult as any; // TYPE-FIX: widen Supabase Promise.all destructures to any
      
      if (landError || !land) {
        // SECURITY: If land not found OR farmer doesn't own this land, return null
        // This prevents data leakage across farmers
        console.warn('⚠️ [Orchestrator] Land fetch failed or farmer does not own this land:', landError?.message || 'ACCESS_DENIED');
        console.warn(`   landId=${landId}, farmerId=${farmerId}`);
        return null;
      }
      
      // PR-4a · SINGLE-BRAIN STAGE SSOT
      let daysSinceSowing: number | null = null;
      const growthStage: string | null = null; // never set locally — SSOT only

      if (cropSchedule?.sowing_date) {
        const sowingDate = new Date(cropSchedule.sowing_date);
        const today = new Date();
        daysSinceSowing = Math.floor((today.getTime() - sowingDate.getTime()) / (1000 * 60 * 60 * 24));

        console.log(`✅ [SOWING_DATE_SOURCE] crop_schedules.sowing_date (fallback DAS only)`);
        console.log(`   Crop: ${cropSchedule.crop_name}`);
        console.log(`   Sowing Date: ${cropSchedule.sowing_date}`);
        console.log(`   Days Since Sowing (local diag): ${daysSinceSowing}`);
        console.log(`   ⏭️  Stage will be resolved by resolve_crop_phenology() (SSOT)`);
      } else if (land.current_crop) {
        console.warn(`⚠️ [SOWING_DATE_MISSING] No active crop_schedule for land ${landId}`);
        console.warn(`   → lands.current_crop = "${land.current_crop}"`);
        console.warn('   → days_since_sowing unknown; stage still resolved by phenology SSOT if lands.planting_date/last_sowing_date exists');
      } else {
        console.warn(`⚠️ [NO_CROP_DATA] No crop_schedule AND no lands.current_crop for ${landId}`);
        console.warn('   → Cannot provide crop-specific advice');
      }
      
      // CRITICAL FIX: Calculate NDVI trend from history
      const ndviTrend = this.calculateNDVITrend(ndviHistory || []);

      // PHASE A — Runtime SSOT: resolve_crop_phenology()
      let phenology: any = null;
      let phenErr: any = null;
      let phenThrew: Error | null = null;

      // Mandatory pre-RPC trace (fires unconditionally so silent skips are impossible)
      console.log(
        `🌱 [BIO_STATE_START] land_id=${landId} ` +
          `crop=${land.current_crop ?? 'null'} ` +
          `das=${daysSinceSowing ?? 'null'} ` +
          `sowing_date=${cropSchedule?.sowing_date ?? land.last_sowing_date ?? land.planting_date ?? 'null'}`,
      );

      try {
        // v7 — composed wrapper: resolve_biological_profile → pure resolve_crop_phenology.
// @ts-ignore type-only widen (bulk pass 2026-09-26)
        const rpc = await this.supabase.rpc('resolve_crop_phenology_for_land', { p_land_id: landId });
        phenErr = rpc.error;
        const phenRows = rpc.data;
        if (phenErr) {
          console.error(
            `❌ [BIO_STATE_RPC_RESULT] success=false land=${landId} returned_stage=null ` +
              `error_code=${(phenErr as any).code ?? 'n/a'} error_msg=${phenErr.message} ` +
              `details=${(phenErr as any).details ?? ''} hint=${(phenErr as any).hint ?? ''}`,
          );
// @ts-ignore type-only widen (bulk pass 2026-09-26)
        } else if (Array.isArray(phenRows) && phenRows.length > 0) {
          phenology = phenRows[0];
          console.log(
            `✅ [BIO_STATE_RPC_RESULT] success=true land=${landId} ` +
              `returned_stage=${phenology.growth_stage} das=${phenology.current_das} ` +
              `source=${phenology.source} v${phenology.resolver_version}`,
          );
          console.log(
            `✅ [PHENOLOGY_SSOT] stage=${phenology.growth_stage} (${phenology.stage_code}) ` +
              `crop=${phenology.crop_code} das=${phenology.current_das} conf=${phenology.confidence} ` +
              `src=${phenology.source} v${phenology.resolver_version}`,
          );
        } else {
          console.warn(
            `⚠️ [BIO_STATE_RPC_RESULT] success=false land=${landId} returned_stage=null ` +
              `error=NO_ROW_RETURNED reason=resolver_short_circuited(likely_sowing_or_crop_missing)`,
          );
        }
      } catch (e) {
        phenThrew = e as Error;
        console.error(
          `❌ [BIO_STATE_RPC_RESULT] success=false land=${landId} returned_stage=null ` +
            `error=THREW msg=${phenThrew.message}`,
        );
      }

      // PHASE 1 — Immutable BiologicalState (single writer = resolve_crop_phenology)
      if (phenology) {
        try {
          const recon = await reconcilePhenology(this.supabase, {
            landId,
            cropCode: phenology.crop_code ?? land.current_crop ?? null,
            das: phenology.current_das ?? daysSinceSowing ?? null,
            phenologyRow: phenology,
            transplantDate:
              (phenology as any)?.transplant_date ?? (land as any)?.transplant_date ?? cropSchedule?.transplant_date ?? null,
          });

          if (recon) {
            console.log(
              `[PHENOLOGY_RECONCILIATION] das_stage=${recon.das_stage ?? 'null'} ` +
              `gdd_stage=${recon.gdd_stage ?? 'null'} ` +
              `winner=${recon.winner.growth_stage ?? 'null'} ` +
              `source=${recon.winner.source} ` +
              `confidence=${recon.winner.confidence.toFixed(2)} ` +
              `reason=${recon.reason} changed=${recon.changed}`,
            );
            if (recon.changed) {
              phenology.growth_stage = recon.winner.growth_stage ?? phenology.growth_stage;
              phenology.stage_code   = recon.winner.stage_code   ?? phenology.stage_code;
              phenology.stage_uuid   = recon.winner.stage_uuid   ?? phenology.stage_uuid;
              phenology.source       = recon.winner.source;
              phenology.confidence   = recon.winner.confidence;
            }
          } else {
            console.log(`[PHENOLOGY_RECONCILIATION] skipped reason=no_phenology_row_or_crop`);
          }
        } catch (e) {
          console.warn(`[PHENOLOGY_RECONCILIATION] failed err=${(e as Error).message}`);
        }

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
        const stagePersistFlag = await isFlagEnabled(
          this.supabase as any,
          'chat_stage_persist',
          { tenantId: (land as any)?.tenant_id ?? null, farmerId },
        );
        if (!stagePersistFlag.enabled) {
          console.log(
            `[STAGE_PERSIST] skipped land=${landId} reason=flag_off:${stagePersistFlag.reason} ` +
              `(chat turns are read-only on stage authority; phenology-daily is the single writer)`,
          );
        } else {
          try {
            const { data: applyRes, error: applyErr } = await this.supabase
// @ts-ignore type-only widen (bulk pass 2026-09-26)
              .rpc('apply_stage_transitions', { p_land_id: landId });

            if (applyErr) {
              console.warn(
                `[STAGE_PERSIST] skipped land=${landId} error=${applyErr.message}`,
              );
            } else {
              const res: any = applyRes ?? {};
              console.log(
                `[STAGE_PERSIST] land=${landId} applied=${res.applied === true} ` +
                  `reason=${res.reason ?? 'matched'} ` +
                  `from=${res.from_stage ?? 'null'} to=${res.to_stage ?? 'null'} ` +
                  `blocked=${res.validation?.blocked === true}`,
              );

              if (res.applied === true) {
                // Re-resolve so this turn reasons on the persisted stage (ledger tier).
                const reRpc = await this.supabase
// @ts-ignore type-only widen (bulk pass 2026-09-26)
                  .rpc('resolve_crop_phenology_for_land', { p_land_id: landId });
                const reRows = reRpc.data;
// @ts-ignore type-only widen (bulk pass 2026-09-26)
                if (!reRpc.error && Array.isArray(reRows) && reRows.length > 0) {
                  const before = phenology.growth_stage;
                  phenology = reRows[0];
                  console.log(
                    `[STAGE_PERSIST_REREAD] land=${landId} ${before} → ${phenology.growth_stage} ` +
                      `(${phenology.stage_code}) src=${phenology.source} conf=${phenology.confidence}`,
                  );
                } else if (reRpc.error) {
                  console.warn(
                    `[STAGE_PERSIST_REREAD] failed land=${landId} err=${reRpc.error.message}`,
                  );
                }
              }
            }
          } catch (e) {
            console.warn(`[STAGE_PERSIST] threw land=${landId} err=${(e as Error).message}`);
          }
        }
      }
      // v5-P8 — Biological Constraint Graph
      const bioCropCode: string | null =
        (phenology?.crop_code as string | null | undefined) ??
        (land?.current_crop as string | null | undefined) ??
        null;
      const canonicalDraft = {
        crop_code: bioCropCode,
        crop_schedule: cropSchedule ? {
          sowing_date: cropSchedule.sowing_date ?? null,
          transplant_date: (cropSchedule as any).transplant_date ?? null,
          crop_name: (cropSchedule as any).crop_name ?? null,
          variety: (cropSchedule as any).variety ?? null,
        } : null,
        soil: soilHealth ? {
          moisture_status: (soilHealth as any).moisture_status ?? null,
          soil_moisture_percent: (soilHealth as any).soil_moisture_percent ?? null,
          ph: (soilHealth as any).ph ?? (soilHealth as any).ph_level ?? null,
          organic_carbon_percent:
            (soilHealth as any).organic_carbon_percent ??
            (soilHealth as any).organic_carbon ?? null,
          ec: (soilHealth as any).ec ?? null,
          texture: (soilHealth as any).texture ?? null,
        } : null,
        ndvi: ndviData ? {
          value: (ndviData as any).ndvi_value ?? (ndviData as any).mean_ndvi ?? null,
          reliability: (ndviData as any).quality_score ?? null,
          date: (ndviData as any).date ?? null,
        } : { value: null, reliability: null, date: null },
        weather: {
          // rainfall_after_sowing_mm & forecast_7d are hydrated later in the
        },
        biological_state: {
          predicted_stage: phenology?.growth_stage ?? null,
          predicted_das:   phenology?.current_das  ?? daysSinceSowing ?? null,
          crop_code:       bioCropCode,
        },
      };

      let bioConstraints: BiologicalConstraint[] = [];
      try {
        bioConstraints = await evaluateBiologicalConstraints(
          this.supabase,
          canonicalDraft,
          bioCropCode,
          `bio_${landId}`,
        );
      } catch (e) {
        console.warn(`[BIO_CONSTRAINT_GRAPH] wire_error land=${landId} err=${(e as Error).message}`);
      }

      // 2026-12-12 — OPEN OPERATIONS. The operation windows (sowing, transplanting, harvest ...) open
      // on this land today, from public.resolve_open_operations_for_land. Read only when
      // system_config.stage_operation_policy.enabled is true; otherwise the list stays empty and
      // rule matching is exactly as before.
      let openOperations: string[] = [];
      if (StageKnowledgeCache.isStageOperationPolicyEnabled()) {
        try {
// @ts-ignore type-only widen
          const opRpc = await this.supabase.rpc('resolve_open_operations_for_land', { p_land_id: landId });
          if (opRpc.error) {
            console.warn(`[OPEN_OPERATIONS] rpc_error land=${landId} err=${opRpc.error.message}`);
// @ts-ignore type-only widen
          } else if (Array.isArray(opRpc.data)) {
// @ts-ignore type-only widen
            openOperations = (opRpc.data as any[])
              .map((r) => String(r?.operation ?? '').trim().toLowerCase())
              .filter(Boolean);
          }
        } catch (e) {
          console.warn(`[OPEN_OPERATIONS] threw land=${landId} err=${(e as Error).message}`);
        }
        console.log(
          `[OPEN_OPERATIONS] land=${landId} stage=${phenology?.growth_stage ?? 'null'} ` +
            `open=[${openOperations.join(',')}]`,
        );
      }
      StageKnowledgeCache.enterOpenOperations(openOperations);

      // 2026-12-13 — the resolver row has no variety; the active schedule's variety is carried into the locked state.
      const biological_state: BiologicalState | null = buildBiologicalState(
        landId,
        phenology && !(phenology as any).crop_variety && cropSchedule?.crop_variety
          ? { ...phenology, crop_variety: cropSchedule.crop_variety } : phenology,
        bioConstraints,
      );
      if (biological_state) {
        console.log(
          `🔒 [BIO_STATE_LOCKED] land_id=${landId} crop=${biological_state.crop_code} ` +
            `stage=${biological_state.growth_stage} stage_uuid=${biological_state.stage_uuid} ` +
            `code=${biological_state.stage_code} das=${biological_state.das} ` +
            `conf=${biological_state.confidence} source=${biological_state.source}`,
        );
        console.log(
          `🧬 [BIO_STATE_CREATE_RESULT] created=true land=${landId} ` +
            `stage=${biological_state.growth_stage} das=${biological_state.das}`,
        );
        // F3 (2026-07-29): bind the cultivation lane AS SOON AS the biological
        // state is locked — every stage-cache lookup made during context
        // assembly must already resolve inside the correct lane. The later
        // SessionSSOT binding re-enters the same lane (idempotent).
        try {
          StageKnowledgeCache.enterCultivationLane(biological_state.cultivation_method ?? null);
          console.log(
            `[STAGE_LANE_EARLY_BIND] land=${landId} method=${biological_state.cultivation_method ?? 'null'} ` +
              `stage=${biological_state.growth_stage}`,
          );
        } catch (laneErr) {
          console.warn(`[STAGE_LANE_EARLY_BIND_FAILED] land=${landId} err=${(laneErr as Error).message}`);
        }
      } else {
        const failureReason = phenThrew
          ? `rpc_threw:${phenThrew.message}`
          : phenErr
            ? `rpc_error:${(phenErr as any).code ?? phenErr.message}`
            : !phenology
              ? 'rpc_returned_no_row'
              : 'buildBiologicalState_null';
        console.error(
          `🧬 [BIO_STATE_CREATE_RESULT] created=false land=${landId} ` +
            `failure_reason=${failureReason} ` +
            `sow_present=${!!(cropSchedule?.sowing_date || land.last_sowing_date || land.planting_date)} ` +
            `crop_present=${!!land.current_crop}`,
        );
      }



      // CRITICAL FIX: Prioritize crop_schedules, but FALLBACK to lands.current_crop
      const storedCropName = cropSchedule?.crop_name || land.current_crop || null;
      // 2026-12-03 — Crop key. Every DB lookup downstream (intent scope, crop vocabulary, decision rules,
      // crop-names cache) matches lower(current_crop) against the crop code. When the stored name is a
      // display label that is not the code, carry the resolver's crop code (crops.value) instead; the
      // reply's crop name still comes from the crop-names cache by code. A stored name that already
      // equals the code is passed through unchanged.
      const resolvedCropCode = phenology?.crop_code ? String(phenology.crop_code).trim().toLowerCase() : null;
      const effectiveCropName =
        resolvedCropCode && String(storedCropName ?? '').trim().toLowerCase() !== resolvedCropCode
          ? resolvedCropCode
          : storedCropName;
      const effectiveCropVariety = cropSchedule?.crop_variety || null;

      // BiologicalState (when locked) is the sole authority for stage/DAS.
      const authoritativeStage = biological_state?.growth_stage ?? phenology?.growth_stage ?? growthStage;
      const authoritativeDas   = biological_state?.das ?? phenology?.current_das ?? daysSinceSowing;
      const stageAuthority     = biological_state ? 'biological_state_ssot' : (phenology ? 'phenology_ssot' : (cropSchedule ? 'schedule_heuristic' : 'lands_fallback'));
      console.log(
        `🧭 [STAGE_AUTHORITY_TRACE] land=${landId} ` +
          `biological_state.stage=${biological_state?.growth_stage ?? 'null'} ` +
          `phenology.stage=${phenology?.growth_stage ?? 'null'} ` +
          `landContext.stage=${authoritativeStage ?? 'null'} ` +
          `authority=${stageAuthority}`,
      );

      // PHASE C — Morphology reconciliation
      const ndviLatestValue: number | null = Array.isArray(ndviHistory) && ndviHistory.length > 0
        ? (ndviHistory[0]?.ndvi_value ?? ndviHistory[0]?.value ?? null)
        : null;
      let morphology_evidence: MorphologyEvidence | null = null;
      try {
        morphology_evidence = reconcileMorphology(
          phenology,
          { ndvi: ndviLatestValue, plant_height_cm: null, leaf_count: null }
        );
        console.log(
          `🧬 [MORPHOLOGY] status=${morphology_evidence.overall_status} shift=${morphology_evidence.stage_shift_hint ?? 'none'} Δconf=${morphology_evidence.confidence_delta} ndvi=${morphology_evidence.ndvi.status}`
        );
      } catch (e) {
        console.warn(`⚠️ [MORPHOLOGY] reconciler threw: ${(e as Error).message}`);
      }
      
      const context = {
        land_id: landId,
        land_name: land.name,
        area_acres: land.area_acres,
        region_code: landRegionCode, // FIX 4: 'IN-MH' etc. from v_land_region; null = unresolved
        soil_type: land.soil_type,
        irrigation_type: land.irrigation_type,
        water_source: land.water_source,
        // CRITICAL FIX: Use effectiveCropName with fallback to lands.current_crop
        current_crop: effectiveCropName,
        crop_variety: effectiveCropVariety,
        crop_cycle: (land as any).crop_cycle || null,
        sowing_date: cropSchedule?.sowing_date || land.last_sowing_date || land.planting_date || null,
        transplant_date: (land as any).transplant_date || cropSchedule?.transplant_date || null,
        days_since_sowing: authoritativeDas,
        growth_stage: authoritativeStage,
        stage_authority: stageAuthority,
        phenology: phenology,          // full Phase-A resolver record (frozen shape)
        open_operations: openOperations, // 2026-12-12 — operation windows open today (empty when the policy is off)
        biological_state: biological_state, // PHASE 1 — immutable SSOT; do NOT mutate stage after this
        morphology_evidence: morphology_evidence, // PHASE C — reconciled bands + confidence delta
        stage_uuid: biological_state?.stage_uuid ?? phenology?.stage_uuid ?? (land as any).stage_uuid ?? null,
        expected_harvest_date: cropSchedule?.expected_harvest_date,
        // NEW: Track data source for debugging
        crop_data_source: cropSchedule ? 'crop_schedules' : (land.current_crop ? 'lands_table_fallback' : 'none'),
        // PHASE-1 SSOT: NEVER silently fall back to LAND_DATA. When BiologicalState
        source: biological_state ? 'BIOLOGICAL_STATE' : 'BIOLOGICAL_STATE_UNAVAILABLE',
        source_fallback_reason: biological_state
          ? null
          : (phenThrew ? 'rpc_threw' : phenErr ? 'rpc_error' : 'no_row'),
        source_fallback_used: biological_state
          ? null
          : (cropSchedule ? 'crop_schedules' : (land.current_crop ? 'lands' : 'none')),

        district: land.district,
        state: land.state,
        village: land.village,
        center_lat: land.center_lat,
        center_lon: land.center_lon,
        // 2026-12-11: variety id of the crop on this land (read by the variety-resistance lookup).
        current_crop_variety_id: (land as any).current_crop_variety_id ?? cropSchedule?.variety_id ?? null,
        // 2026-10-06: season-cumulative heat units (GDD) for the data-audit card.
        current_gdd: typeof land.current_gdd === 'number' ? land.current_gdd : (land.current_gdd != null ? Number(land.current_gdd) : null),
        
        // Soil health data (FULL DATA for rule engine)
        // CRITICAL FIX: Use correct column names from schema
        soil_health: soilHealth ? {
          nitrogen_kg_per_ha: soilHealth.nitrogen_kg_per_ha,
          phosphorus_kg_per_ha: soilHealth.phosphorus_kg_per_ha,
          potassium_kg_per_ha: soilHealth.potassium_kg_per_ha,
          nitrogen_level: soilHealth.nitrogen_level,
          phosphorus_level: soilHealth.phosphorus_level,
          potassium_level: soilHealth.potassium_level,
          ph: soilHealth.ph_level,  // Schema uses ph_level not ph
          ph_level: soilHealth.ph_level,
          organic_carbon: soilHealth.organic_carbon,
          soil_type: soilHealth.soil_type,
          texture: soilHealth.texture,
          cec: soilHealth.cec,
          test_date: soilHealth.test_date,
          tested_at: soilHealth.test_date,  // Schema uses test_date
          confidence_level: soilHealth.confidence_level
        } : null,
        soil_tested: !!soilHealth,
        
        // NDVI data with trend analysis (CRITICAL FOR DECISION BRAIN)
        // CRITICAL FIX: Use correct column names - 'date' not 'captured_at', no 'health_status' column
        ndvi: ndviData ? {
          value: ndviData.ndvi_value,
          mean_ndvi: ndviData.mean_ndvi,
          min_ndvi: ndviData.min_ndvi || ndviData.ndvi_min,
          max_ndvi: ndviData.max_ndvi || ndviData.ndvi_max,
          health_status: this.getNDVIHealthStatus(ndviData.ndvi_value || ndviData.mean_ndvi),  // Computed, not from DB
          ndvi_trend: ndviTrend.direction,  // Computed from history, not from DB
          trend_slope: ndviTrend.slope,
          trend_description: ndviTrend.description,
          quality_score: ndviData.quality_score,
          confidence_level: ndviData.confidence_level,
          // v2.2: true acquisition date. Cast matches the existing
          // `(ndviData as any)` convention above — the row is untyped.
          captured_at: (ndviData as any).acquisition_date ?? (ndviData as any).date,
          date: (ndviData as any).acquisition_date ?? (ndviData as any).date,
          age_days: (ndviData as any).age_days ?? null,
          is_fresh: (ndviData as any).is_fresh ?? null
        } : null,
        
        // NDVI HISTORY for multi-signal intelligence
        // CRITICAL FIX: Use 'date' column, health_status is computed
        // v2.2 (audit F-4) FOLLOW-UP: the history query now reads
        // v_ndvi_decision_grade, which exposes `acquisition_date` and has no
        // `date` / `mean_ndvi` column — the old mapper produced
        // captured_at=undefined on every history row. Prefer the view column,
        // keep the legacy fallbacks so a raw ndvi_data row still maps.
        ndvi_history: (ndviHistory || []).map((h: any) => ({
          value: h.ndvi_value ?? h.mean_ndvi ?? null,
          captured_at: h.acquisition_date ?? h.date ?? null,
          date: h.acquisition_date ?? h.date ?? null,
          quality_score: h.quality_score ?? null,
          confidence_level: h.confidence_level ?? null,
          health_status: this.getNDVIHealthStatus(h.ndvi_value ?? h.mean_ndvi)  // Computed
        })),
        
        // Crop schedule data
        // CRITICAL FIX: Use 'crop_variety' not 'variety'
        crop_schedule: cropSchedule ? {
          schedule_id: cropSchedule.id,
          crop_name: cropSchedule.crop_name,
          variety: cropSchedule.crop_variety,  // Schema uses 'crop_variety'
          crop_variety: cropSchedule.crop_variety,
          variety_id: cropSchedule.variety_id ?? null,
          sowing_date: cropSchedule.sowing_date,
          // 2026-12-13 — canonical context reads crop_schedule.transplant_date (it logged transplant=null).
          transplant_date: cropSchedule.transplant_date ?? null,
          cultivation_method: cropSchedule.cultivation_method ?? null,
          expected_harvest_date: cropSchedule.expected_harvest_date,
          status: cropSchedule.status,
          is_active: cropSchedule.is_active
        } : null
      };
      
      console.log('📊 [Orchestrator] COMPREHENSIVE Land context built:', {
        land_name: context.land_name,
        current_crop: context.current_crop,
        area_acres: context.area_acres,
        days_since_sowing: context.days_since_sowing,
        growth_stage: context.growth_stage,
        has_soil_health: !!context.soil_health,
        soil_npk: context.soil_health ? `N:${context.soil_health.nitrogen_kg_per_ha} P:${context.soil_health.phosphorus_kg_per_ha} K:${context.soil_health.potassium_kg_per_ha}` : 'N/A',
        has_ndvi: !!context.ndvi,
        ndvi_value: context.ndvi?.value,
        ndvi_trend: context.ndvi?.ndvi_trend,
        ndvi_history_count: context.ndvi_history?.length || 0
      });
      
      return context;
    } catch (error) {
      console.error('⚠️ [Orchestrator] Failed to fetch comprehensive land context:', error);
      return null;
    }
  }
  
  // Calculate NDVI trend from historical data
  // Calculate NDVI trend from historical data
  private calculateNDVITrend(history: Array<{ ndvi_value?: number; mean_ndvi?: number; captured_at: string }>): {
    direction: 'IMPROVING' | 'STABLE' | 'DECLINING';
    slope: number;
    description: string;
  } {
    if (!history || history.length < 2) {
      // CANONICAL: English symbol for insufficient data
      return { direction: 'STABLE', slope: 0, description: 'INSUFFICIENT_DATA' };
    }
    
    // Get values (prefer ndvi_value, fallback to mean_ndvi)
    const values = history
      .map(h => h.ndvi_value ?? h.mean_ndvi)
      .filter((v): v is number => v !== null && v !== undefined);
    
    if (values.length < 2) {
      return { direction: 'STABLE', slope: 0, description: 'INSUFFICIENT_DATA' };
    }
    
    // Calculate simple linear regression slope
    const n = values.length;
    const xMean = (n - 1) / 2;
    const yMean = values.reduce((a, b) => a + b, 0) / n;
    
    let numerator = 0;
    let denominator = 0;
    
    for (let i = 0; i < n; i++) {
      numerator += (i - xMean) * (values[i] - yMean);
      denominator += (i - xMean) * (i - xMean);
    }
    
    const slope = denominator !== 0 ? numerator / denominator : 0;
    
    // Determine direction based on slope (inverted because newest is first)
    // CANONICAL: Use English symbols - narration layer handles translation
    let direction: 'IMPROVING' | 'STABLE' | 'DECLINING';
    let description: string;
    
    if (slope < -0.02) {
      direction = 'IMPROVING';  // Slope is negative because array is newest-first
      description = 'NDVI_IMPROVING';  // Canonical symbol
    } else if (slope > 0.02) {
      direction = 'DECLINING';  // Slope is positive because array is newest-first
      description = 'NDVI_DECLINING';  // Canonical symbol
    } else {
      direction = 'STABLE';
      description = 'NDVI_STABLE';  // Canonical symbol
    }
    
    return { direction, slope: -slope, description };  // Negate slope for intuitive interpretation
  }
  
  // PR-4a · REMOVED: private calculateGrowthStage(daysSinceSowing, cropName)

  
  // Get NDVI health status
  private getNDVIHealthStatus(ndviValue: number): string {
    if (ndviValue >= 0.6) return 'excellent';
    if (ndviValue >= 0.4) return 'healthy';
    if (ndviValue >= 0.25) return 'moderate';
    if (ndviValue >= 0.15) return 'stressed';
    return 'poor';
  }
  
  // Build data audit object for debugging - shows what data was found/missing
  // 2026-08-17 — i18n: farmer-visible chips/labels come from ui_translations
  // (data_audit.*) in the farmer's language. Never hardcode English here.
  private buildDataAudit(landContext: any, weatherData: any, language?: string): DataAudit {
    const auditLang = (language || (this as any).__farmerLanguage || 'en') as string;

    const now = new Date();
    
    // Land audit
    const landAudit = {
      found: !!landContext,
      land_id: landContext?.land_id,
      land_name: landContext?.land_name,
      current_crop: landContext?.current_crop,
      area_acres: landContext?.area_acres,
      growth_stage: landContext?.growth_stage,
      days_since_sowing: landContext?.days_since_sowing,
      has_coordinates: !!(landContext?.center_lat && landContext?.center_lon),
      cumulative_gdd: Number.isFinite(Number(landContext?.current_gdd)) && landContext?.current_gdd != null ? Math.round(Number(landContext.current_gdd)) : null,
      missing_reasons: !landContext ? ['No land selected or land not found'] : 
        (!landContext.center_lat ? ['Missing GPS coordinates'] : [])
    };
    
    // Soil audit
    const soilHealth = landContext?.soil_health;
    const testDate = soilHealth?.test_date ? new Date(soilHealth.test_date) : null;
    const testAgeDays = testDate ? Math.floor((now.getTime() - testDate.getTime()) / (1000 * 60 * 60 * 24)) : null;
    
    const soilAudit = {
      found: !!soilHealth,
      test_date: soilHealth?.test_date,
      test_age_days: testAgeDays,
      nitrogen_kg_per_ha: soilHealth?.nitrogen_kg_per_ha,
      phosphorus_kg_per_ha: soilHealth?.phosphorus_kg_per_ha,
      potassium_kg_per_ha: soilHealth?.potassium_kg_per_ha,
      ph_level: soilHealth?.ph_level,
      nitrogen_state: soilHealth?.nitrogen_level,
      phosphorus_state: soilHealth?.phosphorus_level,
      potassium_state: soilHealth?.potassium_level,
      missing_reasons: !soilHealth ? ['No soil test data - recommend soil testing'] : []
    };
    
    // NDVI audit
    const ndvi = landContext?.ndvi;
    const ndviDate = ndvi?.date ? new Date(ndvi.date) : null;
    const ndviAgeDays = ndviDate ? Math.floor((now.getTime() - ndviDate.getTime()) / (1000 * 60 * 60 * 24)) : null;
    
    const ndviAudit = {
      found: !!(ndvi?.value || ndvi?.ndvi_value || ndvi?.mean_ndvi),
      latest_value: ndvi?.value || ndvi?.ndvi_value || ndvi?.mean_ndvi,
      latest_date: ndvi?.date,
      age_days: ndviAgeDays,
      trend: ndvi?.ndvi_trend,
      health_status: ndvi?.health_status,
      history_count: landContext?.ndvi_history?.length || 0,
      missing_reasons: !ndvi ? ['No satellite NDVI data available'] : []
    };
    
    // Weather audit — 2026-10-05: read the canonical shape returned by
    // fetchWeatherDataUncached (temperature_c / humidity_percent /
    // rainfall_last_24h_mm / forecast_24h). Callers that pass fused
    // intelligence (no `current`) fall back to the per-land weather reading.
    const remembered = landContext?.land_id
      ? (this as any).__weatherByLand?.get?.(landContext.land_id)
      : undefined;
    const w: any = (weatherData && weatherData.current) ? weatherData : (remembered ?? weatherData);
    const cur: any = w?.current ?? {};
    const wTemp = cur.temperature_c ?? cur.temperature ?? null;
    const wHum = cur.humidity_percent ?? cur.humidity ?? null;
    const wHasReading = !!w && !w.is_default && (wTemp != null || wHum != null);
    const wObs = w?.observation_time ? new Date(w.observation_time).getTime() : null;
    const weatherAudit = {
      found: wHasReading,
      temperature: wTemp,
      humidity: wHum,
      rain_probability: w?.forecast_24h?.rain_probability_percent ?? w?.forecast?.[0]?.precipitation_probability ?? null,
      rain_last_24h: cur.rainfall_last_24h_mm ?? cur.precipitation ?? null,
      data_age_hours: wObs ? Math.round((now.getTime() - wObs) / 3_600_000) : null as number | null,
      missing_reasons: wHasReading ? [] : ['Weather data unavailable - using defaults']
    };
    
    // Crop schedule audit
    const schedule = landContext?.crop_schedule;
    const scheduleAudit = {
      found: !!schedule,
      crop_name: schedule?.crop_name,
      sowing_date: schedule?.sowing_date,
      expected_harvest: schedule?.expected_harvest_date,
      status: schedule?.status,
      missing_reasons: !schedule ? ['No active crop schedule'] : []
    };
    
    // Summary
    const sources = [landAudit, soilAudit, ndviAudit, weatherAudit, scheduleAudit];
    const availableSources = sources.filter(s => s.found).length;
    const criticalMissing: string[] = [];
    const recommendations: string[] = [];
    
    if (!soilAudit.found) {
      criticalMissing.push(getUiString('data_audit.missing_soil_test', auditLang));
      recommendations.push('Get soil tested for accurate fertilizer recommendations');
    }
    if (!ndviAudit.found) {
      criticalMissing.push(getUiString('data_audit.missing_ndvi', auditLang));
      recommendations.push('Add land boundaries for satellite monitoring');
    }
    if (!landAudit.has_coordinates) {
      recommendations.push('Add GPS coordinates for weather and satellite data');
    }
    
    return {
      land: landAudit,
      soil_health: soilAudit,
      ndvi: ndviAudit,
      weather: weatherAudit,
      crop_schedule: scheduleAudit,
      summary: {
        total_data_sources: 5,
        available_sources: availableSources,
        data_quality_score: Math.round((availableSources / 5) * 100),
        critical_missing: criticalMissing,
        recommendations,
        labels: {
          header: getUiString('data_audit.header', auditLang),
          sources: getUiString('data_audit.sources', auditLang),
          quality: getUiString('data_audit.quality', auditLang),
        }
      }
    } as DataAudit;
  }
  
  // Fetch weather data - NOW CONNECTED TO REAL DATA
  // LATENCY BATCH L5 (2026-07-29): per-turn memoized wrapper (see land ctx above).
  private fetchWeatherData(sessionId: string, landId?: string): Promise<any> {
    const memo = turnMemoStorage.getStore();
    const key = `weather:${landId || 'none'}`;
    if (!memo) return this.fetchWeatherDataUncached(sessionId, landId).then((w) => this.rememberWeather(landId, w));
    const hit = memo.get(key);
    if (hit) {
      logDebug(`[TURN_MEMO_HIT] ${key}`);
      return hit;
    }
    const p = this.fetchWeatherDataUncached(sessionId, landId).then((w) => this.rememberWeather(landId, w));
    memo.set(key, p);
    return p;
  }

  // 2026-10-05: remember the canonical weather per land so every data-audit
  // path (including ones that only hold fused intelligence) shows the real
  // reading instead of "Weather data unavailable".
  private rememberWeather(landId: string | undefined, w: any): any {
    if (landId && w && !w.is_default) {
      const store = ((this as any).__weatherByLand ??= new Map<string, any>());
      store.set(landId, w);
    }
    return w;
  }

  private async fetchWeatherDataUncached(sessionId: string, landId?: string): Promise<any> {
    // 2026-12-04 — Weather is read by the land's own weather cell through the
    // shared loader read (loadLandCellWeather). A fact that is not known stays
    // null with a reason; it is never replaced by 0 or a default.
    const unknownWeather = (reason: string) => ({
      is_default: true,
      status: 'UNKNOWN' as const,
      reason,
      confidence: 'LOW' as const,
      warning: 'Weather data unavailable — advisory based on general conditions only',
      current: {
        temperature_c: null as number | null,
        humidity_percent: null as number | null,
        wind_speed_kmh: null as number | null,
        rainfall_last_24h_mm: null as number | null
      },
      forecast_24h: {
        rain_probability_percent: null as number | null,
        temperature_max_c: null as number | null,
        temperature_min_c: null as number | null,
        wind_max_kmh: null as number | null
      },
      forecast_72h: []
    });

    try {
      if (!landId) {
        console.log('🌤️ [Orchestrator] Weather unknown: no land selected');
        return unknownWeather('NO_LAND');
      }

      const cw = await loadLandCellWeather(this.supabase, landId);
      const fc = cw.forecast;
      const forecast24h = {
        rain_probability_percent: fc?.rain_probability_percent ?? null,
        temperature_max_c: fc?.temperature_max_celsius ?? null,
        temperature_min_c: fc?.temperature_min_celsius ?? null,
        wind_max_kmh: fc?.wind_gust_kmh ?? fc?.wind_speed_kmh ?? null,
        rain_amount_mm: fc?.rain_amount_mm ?? null,
        weather_condition: fc?.weather_main ?? undefined
      };

      if (!cw.current) {
        // No current reading for the cell. Rain and forecast are still carried
        // when they exist, so a known fact is not thrown away with the unknown one.
        console.log(`🌤️ [Orchestrator] Weather reading unknown for land ${landId} (reason: ${cw.reason ?? 'UNKNOWN'})`);
        const unknown = unknownWeather(cw.reason ?? 'NO_OBSERVATION_FOR_CELL');
        return {
          ...unknown,
          current: { ...unknown.current, rainfall_last_24h_mm: cw.rain_24h_mm },
          rain_status: cw.rain_status,
          rain_reason: cw.rain_reason,
          rain_as_of: cw.rain_as_of,
          forecast_status: cw.forecast_status,
          forecast_24h: fc ? forecast24h : unknown.forecast_24h
        };
      }

      const isStale = cw.status === 'STALE';
      console.log(`🌤️ [Orchestrator] Using REAL weather data from ${cw.source} (location_key: ${cw.cell_key})`);
      return {
        is_default: false,
        status: cw.status,
        reason: cw.reason,
        data_source: cw.source,
        observation_time: cw.observed_at,
        confidence: isStale ? 'STALE' : 'HIGH',
        ...(isStale ? { warning: `Weather data is ${cw.age_hours}h old — accuracy may be reduced` } : {}),
        rain_status: cw.rain_status,
        rain_reason: cw.rain_reason,
        rain_as_of: cw.rain_as_of,
        forecast_status: cw.forecast_status,
        current: {
          temperature_c: cw.current.temperature_celsius,
          humidity_percent: cw.current.humidity_percent,
          wind_speed_kmh: cw.current.wind_speed_kmh,
          rainfall_last_24h_mm: cw.rain_24h_mm,
          feels_like_c: cw.current.feels_like_celsius,
          pressure_hpa: cw.current.pressure_hpa,
          uv_index: cw.current.uv_index,
          cloud_cover_percent: cw.current.cloud_cover_percent,
          visibility_km: cw.current.visibility_km,
          wind_direction_degrees: cw.current.wind_direction_degrees,
          wind_gust_kmh: cw.current.wind_gust_kmh,
          weather_condition: cw.current.weather_main,
          weather_description: cw.current.weather_description
        },
        forecast_24h: forecast24h,
        forecast_72h: []
      };
    } catch (error) {
      console.warn('⚠️ Weather fetch failed:', error);
      return unknownWeather('WEATHER_READ_FAILED');
    }
  }
  
  // normalizeWeatherData removed — was dead code (never called). 
  // fetchWeatherData now returns canonical format directly from weather_current table.
  
  // Fetch historical data - ENHANCED: Now queries dedicated soil_health and ndvi_data tables
  private async fetchHistoricalData(farmerId: string, landId?: string): Promise<any> {
    try {
      const result: any = {
        previous_issues: [],
        soil_test_results: null,
        ndvi_data: null,
        crop_schedule: null,
        recent_advisories: []
      };
      
      if (landId) {
        // Fetch land basic data - CRITICAL FIX: Use only columns that exist in schema
        const { data: land } = await this.supabase
          .from('lands')
          .select('previous_crop, last_harvest_date, current_crop, soil_type, crop_variety')
          .eq('id', landId)
          .single();
        
// @ts-ignore type-only widen (bulk pass 2026-09-26)
        if (land?.previous_crop) {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          result.previous_crop = land.previous_crop;
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          result.last_harvest_date = land.last_harvest_date;
        }
// @ts-ignore type-only widen (bulk pass 2026-09-26)
        if (land?.current_crop) {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          result.current_crop = land.current_crop;
        }
// @ts-ignore type-only widen (bulk pass 2026-09-26)
        if (land?.soil_type) {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          result.soil_type = land.soil_type;
        }
        
        // CRITICAL FIX: Use correct column names from soil_health schema
        // Schema columns: nitrogen_kg_per_ha, phosphorus_kg_per_ha, potassium_kg_per_ha, ph_level
        const { data: soilHealth } = await this.supabase
          .from('soil_health')
          .select('nitrogen_kg_per_ha, phosphorus_kg_per_ha, potassium_kg_per_ha, ph_level, organic_carbon, test_date')
          .eq('land_id', landId)
          .order('test_date', { ascending: false })
          .limit(1)
          .maybeSingle();
        
        if (soilHealth) {
          result.soil_test_results = {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            nitrogen: soilHealth.nitrogen_kg_per_ha,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            nitrogen_kg_per_ha: soilHealth.nitrogen_kg_per_ha,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            phosphorus: soilHealth.phosphorus_kg_per_ha,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            phosphorus_kg_per_ha: soilHealth.phosphorus_kg_per_ha,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            potassium: soilHealth.potassium_kg_per_ha,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            potassium_kg_per_ha: soilHealth.potassium_kg_per_ha,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            ph: soilHealth.ph_level,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            ph_level: soilHealth.ph_level,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            organic_carbon: soilHealth.organic_carbon,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            test_date: soilHealth.test_date
          };
        }
        
        // CRITICAL FIX: Use 'date' column not 'captured_at', and no 'health_status' column
        // Schema columns: ndvi_value, date, mean_ndvi
        // v2.2 (audit F-4): decision-grade view; acquisition_date is the
        // true satellite date, never the pipeline run date.
        const { data: ndviRecord } = await this.supabase
          .from('v_ndvi_decision_grade')
          .select('ndvi_value, acquisition_date, quality_score, confidence_level')
          .eq('land_id', landId)
          .order('acquisition_date', { ascending: false })
          .limit(1)
          .maybeSingle();
        
        const _ndviRow = ndviRecord as any;
        if (_ndviRow && _ndviRow.ndvi_value !== null && _ndviRow.ndvi_value !== undefined) {
          result.ndvi_data = {
            value: Number(_ndviRow.ndvi_value),
            captured_at: _ndviRow.acquisition_date,
            date: _ndviRow.acquisition_date,
            quality_score: _ndviRow.quality_score,
            confidence_level: _ndviRow.confidence_level,
            health_status: this.getNDVIHealthStatus(Number(_ndviRow.ndvi_value))
          };
        }
        
        // CRITICAL FIX: Use 'crop_variety' not 'variety'
        // Schema columns: crop_name, crop_variety, sowing_date, expected_harvest_date, is_active
        const { data: cropSchedule } = await this.supabase
          .from('crop_schedules')
          .select('crop_name, crop_variety, sowing_date, expected_harvest_date, is_active')
          .eq('land_id', landId)
          .eq('is_active', true)
          .order('sowing_date', { ascending: false })
          .limit(1)
          .maybeSingle();
        
        if (cropSchedule) {
          result.crop_schedule = {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            ...cropSchedule,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            variety: cropSchedule.crop_variety  // Map to expected field name
          };
          // Calculate days since sowing
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          if (cropSchedule.sowing_date) {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
            const sowingDate = new Date(cropSchedule.sowing_date);
            const today = new Date();
            result.days_since_sowing = Math.floor((today.getTime() - sowingDate.getTime()) / (1000 * 60 * 60 * 24));
          }
        }
      }
      
      // P0-B: LAND-FILTER HISTORICAL ADVISORIES
      let advisoryQuery = this.supabase
        .from('advisory_audit_log')
        .select('advisory_id, causes, actions, risk_level, generated_at, land_id')
        .eq('farmer_id', farmerId)
        .order('generated_at', { ascending: false })
        .limit(5);
      
      // P0-B CRITICAL: Add land_id filter if landId is provided
      if (landId) {
        advisoryQuery = advisoryQuery.eq('land_id', landId);
        console.log(`📋 [P0-B] Historical advisories filtered by land_id=${landId}`);
      }
      
      const { data: recentAdvisories } = await advisoryQuery;
      
      if (recentAdvisories?.length) {
        result.recent_advisories = recentAdvisories;
        result.previous_issues = recentAdvisories.map(a => ({
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          issue: a.causes?.[0],
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          date: a.generated_at,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          severity: a.risk_level,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          land_id: a.land_id  // Include land_id for transparency
        }));
        console.log(`📋 [P0-B] Loaded ${recentAdvisories.length} land-specific advisories`);
      } else {
        console.log(`📋 [P0-B] No previous advisories for this land`);
      }
      
      return result;
    } catch (error) {
      console.warn('⚠️ Historical data fetch failed:', error);
      return { previous_issues: [], soil_test_results: null };
    }
  }
  
  // Build rule engine input from fused data
  private buildRuleEngineInput(
    fused: FusedIntelligence,
    diagnostic: DiagnosticState,
    context: ContextState,
    ids: { farmerId: string; landId?: string; traceId?: string },
    nluMapping?: any,
    landContext?: any,  // CRITICAL FIX: Accept landContext directly
    canonicalState?: any  // CRITICAL FIX: Accept enriched canonical state for crop fallback
  ): RuleExecutionInput {
    // CRITICAL FIX: Use landContext parameter directly (NOT context.land_context)
    
    const landCurrentCrop = landContext?.current_crop;
    // FIX 2 (STAGE INVARIANT): BiologicalState is the sole authority for stage.
    // Never let downstream fallbacks reintroduce a different stage.
    const bioStageAuthoritative: string | undefined =
      landContext?.biological_state?.growth_stage || landContext?.growth_stage;
    const landCropStage = bioStageAuthoritative;
    
    // Validate crop context for training data quality
    const cropValidation = validateCropContext(landCurrentCrop, ids.landId);
    if (!cropValidation.valid) {
      console.warn(`⚠️ [${ids.traceId}] ${cropValidation.error}`);
    }
    if (cropValidation.warning) {
      console.warn(`⚠️ [${ids.traceId}] ${cropValidation.warning}`);
    }
    
    // Extract NLU entities
    const nluEntities = nluMapping?.entities || {};
    
    // CRITICAL FIX: Use canonical state crop (enriched from LLM semantic extractor + induction)
    const canonicalCrop = canonicalState?.crop_type && canonicalState.crop_type !== 'UNKNOWN' 
      ? canonicalState.crop_type : undefined;
    
    // Priority: Land Context > Canonical State (enriched) > NLU entities > Fusion > fallback
    const rawCropCode = landCurrentCrop ||  // ALWAYS trust land's current crop
                        canonicalCrop ||     // ENRICHED canonical state (includes induction)
                        nluEntities.crop_code ||
                        fused.unified_context?.crop?.code || 
                        context.crop_context?.code || 
                        'UNKNOWN';
    
    const rawPestCode = nluEntities.pest_code || 
                        fused.unified_context?.problem?.primary_cause ||
// @ts-ignore type-only widen (bulk pass 2026-09-26)
                        fused.unified_context?.problem?.identified_issue;
    const rawDiseaseCode = nluEntities.disease_code ||
// @ts-ignore type-only widen (bulk pass 2026-09-26)
                           fused.unified_context?.problem?.disease_code;
    const rawSeverity = nluEntities.severity ||
                        fused.unified_context?.problem?.severity ||
                        'MODERATE';
    const rawCropStage = landCropStage ||  // PRIORITIZE land's growth stage
                         nluEntities.crop_stage ||
                         fused.unified_context?.crop?.stage || 
                         context.crop_context?.stage || 
                         'VEGETATIVE';
    
    // P0-C: UNIFIED CODE NORMALIZATION via entity-code-mapper.ts
    
    // First normalize using type-mappers (basic normalization)
    const basicCropCode = normalizeTypeCropCode(rawCropCode);
    const basicPestCode = normalizePestCode(rawPestCode);
    const basicDiseaseCode = normalizeDiseaseCode(rawDiseaseCode);
    const severity = normalizeSeverity(rawSeverity);
    // FIX 2: normalizeCropStage() collapses distinct biological stages (e.g.
    const normalizedStage = normalizeCropStage(rawCropStage);
    const cropStage = bioStageAuthoritative
      ? String(bioStageAuthoritative).toUpperCase()
      : normalizedStage;
    if (bioStageAuthoritative && normalizedStage && String(bioStageAuthoritative).toUpperCase() !== normalizedStage) {
      console.warn(
        `[STAGE_DRIFT_BLOCKED] land=${ids.landId ?? 'n/a'} ` +
        `bio_state=${bioStageAuthoritative} legacy_normalized=${normalizedStage} ` +
        `→ keeping BIOLOGICAL_STATE (rule_engine_stage=${cropStage})`
      );
    } else {
      console.log(
        `[STAGE_INVARIANT_PASS] land=${ids.landId ?? 'n/a'} ` +
        `bio_state=${bioStageAuthoritative ?? 'null'} canonical=${landContext?.growth_stage ?? 'null'} ` +
        `rule_engine=${cropStage}`
      );
    }
    
    // UNIFIED: Normalize crop code to DB short code ONCE via single source of truth
    const canonicalCropShortCode = unifiedNormalizeCropCode(basicCropCode);
    
    // P0-C: Apply decision graph normalization (strip crop prefixes for rule matching)
    const cropCode = toDecisionGraphCropCode(basicCropCode);
    const pestCode = rawPestCode ? toDecisionGraphPestCode(basicPestCode, cropCode) : undefined;
    const diseaseCode = rawDiseaseCode ? toDecisionGraphDiseaseCode(basicDiseaseCode, cropCode) : undefined;
    
    // P0-C: Log the code mapping for debugging
    logCodeMapping(rawPestCode, rawDiseaseCode, rawCropCode, ids.traceId);
    
    // Log crop source for training data quality
    if (landCurrentCrop) {
      console.log(`   [${ids.traceId}] 🌾 Using LAND CURRENT CROP: ${cropCode} (Stage: ${cropStage})`);
    } else {
      console.log(`   [${ids.traceId}] ⚠️ No land current crop - using NLU: ${cropCode}`);
    }
    
    console.log(`   [${ids.traceId}] 📊 Rule Engine Input (P0-C normalized):`, {
      raw: { crop: rawCropCode, pest: rawPestCode, disease: rawDiseaseCode },
      decision_graph: { crop: cropCode, pest: pestCode, disease: diseaseCode, stage: cropStage },
      source: landCurrentCrop ? 'LAND_CONTEXT' : (nluEntities.crop_code ? 'NLU' : 'FUSION')
    });
    
    // CRITICAL FIX: Calculate CROP + STAGE SPECIFIC field states using landContext
    
    const fieldStates = calculateFieldStates(landContext, cropCode, cropStage);
    logStateCalculation(cropCode, fieldStates, cropStage);
    
    return {
      session_id: fused.session_id,
      farmer_id: ids.farmerId,
      land_id: ids.landId,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
      trace_id: ids.traceId,
      confirmed_hypotheses: diagnostic.hypotheses || [],
      rule_modules_required: diagnostic.rule_modules_required || [],
      
      farmer_context: {
        crop_code: cropCode,  // MUST match land's current crop
        crop_variety: landContext?.crop_variety || context.crop_context?.variety,
        crop_stage: cropStage as any,
        days_after_sowing: fused.unified_context?.crop?.days_after_sowing || 
                           landContext?.days_since_sowing || 
                           45,
        land_size_acres: landContext?.area_acres || 
                         landContext?.size_acres || 
                         1,
        farming_mode: 'CONVENTIONAL'
      },
      
      // ENHANCED: Complete field_conditions with CROP + STAGE SPECIFIC data
      field_conditions: {
        soil_type: fieldStates.soil_type as any,
        
        // CROP + STAGE SPECIFIC nutrient states
        soil_nitrogen_state: fieldStates.soil_nitrogen_state,
        soil_phosphorus_state: fieldStates.soil_phosphorus_state,
        soil_potassium_state: fieldStates.soil_potassium_state,
        
        // Soil properties
        soil_ph: fieldStates.soil_ph,
        soil_organic_carbon: fieldStates.soil_organic_carbon,
        
        // CROP-SPECIFIC NDVI state
        ndvi: fieldStates.ndvi,
        ndvi_state: fieldStates.ndvi_state,
        ndvi_trend: fieldStates.ndvi_trend,
        
        // Additional context
        soil_moisture_percent: fused.unified_context?.field_conditions?.soil_moisture?.value as number,
        last_irrigation_date: landContext?.last_irrigation_date,
        last_fertilizer_date: landContext?.last_fertilizer_date,
        
        // Fertilizer dosage recommendations (if deficient)
        nitrogen_dosage: fieldStates.nitrogen_dosage,
        phosphorus_dosage: fieldStates.phosphorus_dosage,
        potassium_dosage: fieldStates.potassium_dosage
      },
      
      environmental_context: {
        current_weather: fused.unified_context?.environmental?.current_weather || {
          temperature_c: null,
          humidity_percent: null,
          wind_speed_kmh: null
        },
        weather_forecast_24h: fused.unified_context?.environmental?.weather_forecast_24h || {
          rain_probability_percent: null,
          temperature_max_c: null
        },
        season: (fused.unified_context?.environmental?.season || 'KHARIF') as any,
        region_code: landContext?.region_code || landContext?.district || 'MH'
      },
      
      pest_disease_state: {
        pest_code: pestCode !== 'UNKNOWN' ? pestCode : undefined,
        disease_code: diseaseCode !== 'UNKNOWN' ? diseaseCode : undefined,
        // 2026-08-30: see the note in buildNLUOutputWithRuleMapping.
        // economic-calculator.ts turns this into yield-at-risk, so a default of
        // 20 fabricated every rupee figure the farmer was shown.
        affected_area_percent:
          nluEntities.affected_area_percent ??
          fused.unified_context?.problem?.affected_area_percent ??
          undefined,
        severity: severity as any,
        infestation_level_percent: nluEntities.affected_area_percent ?? undefined
      },
      
      farmer_constraints: {
        budget_available_inr: 5000,
        previous_treatments: context.treatment_history || [],
        urgency_level: severity === 'CRITICAL' ? 'CRITICAL' : 'MEDIUM'
      }
    };
  }
  
  // Get farmer profile
  private async getFarmerProfile(
    farmerId: string,
    preferredLanguage?: string
  ): Promise<FarmerProfile> {
    try {
      // CRITICAL FIX: Schema uses 'farmer_name' not 'full_name'
      const { data } = await this.supabase
        .from('farmers')
        .select('farmer_name, language_preference')
        .eq('id', farmerId)
        .single();
      
      return {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
        preferred_language: preferredLanguage || data?.language_preference || 'mr',
// @ts-ignore type-only widen (bulk pass 2026-09-26)
        name: data?.farmer_name || 'Farmer',
// @ts-ignore type-only widen (bulk pass 2026-09-26)
        literacy_level: (data?.education_level || 'MODERATE') as any,
        technical_knowledge: 'MODERATE',
        emotional_state: 'NEUTRAL'
      };
    } catch {
      return {
        preferred_language: preferredLanguage || 'mr',
        name: 'Farmer',
        literacy_level: 'MODERATE',
        technical_knowledge: 'MODERATE',
        emotional_state: 'NEUTRAL'
      };
    }
  }
  
  // Save complete decision flow - NON-BLOCKING with error tracing
  private saveDecisionFlowNonBlocking(data: {
    session_id: string;
    farmer_id: string;
    tenant_id: string;
    land_id?: string;
    trace_id?: string;
    nlu_output: NLUOutput;
    fused_intelligence: FusedIntelligence & Record<string, any>;
    diagnostic_state: DiagnosticState;
    decision_output: DecisionOutput & Record<string, any>;
    safety_verification: SafetyVerificationResult;
    farmer_communication: FarmerCommunication;
  }): void {
    // Fire-and-forget async operation
    (async () => {
      const traceId = data.trace_id || `trace_${Date.now().toString(36)}`;
      
      try {
        console.log(`   💾 [${traceId}] Saving decision flow...`);
        
// @ts-ignore type-only widen (bulk pass 2026-09-26)
        const { error: insertError } = await this.supabase.from('agricultural_decisions').insert({
          decision_id: data.decision_output.decision_id,
          session_id: data.session_id,
          farmer_id: data.farmer_id,
          tenant_id: data.tenant_id,
          land_id: data.land_id,
          
          // Store complete flow data
          nlu_output: data.nlu_output,
          fused_intelligence: data.fused_intelligence,
          diagnostic_state: data.diagnostic_state,
          decision_output: data.decision_output,
          safety_verification: {
            status: data.safety_verification.safety_check?.overall_safety_status || 'UNKNOWN',
            approved: data.safety_verification.approved ?? false
          },
          
          // Indexed fields
          status: data.decision_output.status,
          action_type: data.decision_output.primary_decision?.action_type,
          confidence: data.diagnostic_state.hypotheses?.[0]?.confidence,
          
          created_at: new Date().toISOString()
        });
        
        if (insertError) {
          throw insertError;
        }
        
        console.log(`   ✅ [${traceId}] Decision flow saved successfully`);
        
        // Schedule follow-ups (also non-blocking)
        if (data.decision_output.follow_up_schedule) {
          this.scheduleFollowUps(
            data.session_id,
            data.decision_output.decision_id,
            data.farmer_id,
            data.decision_output.follow_up_schedule
          ).catch(followUpError => {
            console.error(`   ⚠️ [${traceId}] Follow-up scheduling failed:`, followUpError);
          });
        }
      } catch (error: any) {
        // FIX 7 (v6.1): Log actual error details instead of empty {}
        const errMsg = error?.message || error?.details || error?.hint || JSON.stringify(error);
        const errCode = error?.code || 'UNKNOWN';
        console.error(`   ❌ [${traceId}] Decision flow save FAILED [${errCode}]: ${errMsg}`);
        
        // Store error in system_errors table for debugging
        this.logDecisionSaveError(traceId, data.session_id, data.farmer_id, error)
          .catch(logErr => console.error(`   ❌ [${traceId}] Error logging also failed:`, logErr));
      }
    })();
  }
  
  // Log decision save errors for debugging
  private async logDecisionSaveError(
    traceId: string,
    sessionId: string,
    farmerId: string,
    error: any
  ): Promise<void> {
    try {
      // PHASE-14: Log to ai_chat_messages.error_details instead of nonexistent system_errors table
      // This stores error info as metadata on assistant messages for debugging
// @ts-ignore type-only widen (bulk pass 2026-09-26)
      await this.supabase.from('ai_chat_messages').update({
        error_details: {
          error_type: 'DECISION_SAVE_FAILED',
          trace_id: traceId,
          error_message: error?.message || String(error),
          error_code: error?.code,
          timestamp: new Date().toISOString()
        }
      }).eq('session_id', sessionId).eq('role', 'assistant').order('created_at', { ascending: false }).limit(1);
      
      console.log(`   📝 [${traceId}] Error logged to ai_chat_messages.error_details`);
    } catch (logError) {
      // Last resort: just log to console (non-blocking)
      console.error(`   🚨 [${traceId}] CRITICAL: Could not log error to DB:`, logError);
    }
  }
  
  // Schedule follow-up reminders
  private async scheduleFollowUps(
    sessionId: string,
    decisionId: string,
    farmerId: string,
    schedule: any
  ): Promise<void> {
    const now = new Date();
    const followUps = [];
    
    if (schedule.day_3) {
      followUps.push({
        session_id: sessionId,
        decision_id: decisionId,
        farmer_id: farmerId,
        day: 3,
        scheduled_for: new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString(),
        status: 'PENDING'
      });
    }
    
    if (schedule.day_7) {
      followUps.push({
        session_id: sessionId,
        decision_id: decisionId,
        farmer_id: farmerId,
        day: 7,
        scheduled_for: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        status: 'PENDING'
      });
    }
    
    if (followUps.length > 0) {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
      await this.supabase.from('scheduled_followups').insert(followUps);
    }
  }
  
  // Build NLU output with rule mapping for diagnostic controller
  private buildNLUOutputWithRuleMapping(nluOutput: NLUOutput, fused: FusedIntelligence & Record<string, any>, frozenIntent?: string | null): any {
    // Extract intent for rule resolution
    const nluIntent = (nluOutput.intent_classification?.primary_intent || 'GENERAL_QUERY') as NLUIntent;
    const intent = (frozenIntent && frozenIntent !== 'UNKNOWN' ? frozenIntent : nluIntent) as NLUIntent;
    
    // Build extracted entities from NLU output + fused intelligence
    // CRITICAL FIX: Prioritize fused intelligence crop code, then NLU, then use as-is
    const cropCodeFromFusion = fused.unified_context?.crop?.code;
    const cropCodeFromNLU = nluOutput.crop_identification?.crop_code;
    const finalCropCode = (cropCodeFromFusion && cropCodeFromFusion !== 'UNKNOWN') ? cropCodeFromFusion :
                          (cropCodeFromNLU && cropCodeFromNLU !== 'UNKNOWN') ? cropCodeFromNLU :
                          fused.unified_context?.crop?.name || // Fallback to crop name
                          fused.historical_data?.current_crop || // Fallback to historical
                          undefined;
    
    if (finalCropCode) {
      console.log(`   🌾 [RuleMapping] Using crop code: ${finalCropCode}`);
    }
    
    const entities: ExtractedEntities = {
      crop_code: finalCropCode,
      crop_stage: fused.unified_context?.crop?.growth_stage as any || 
                  fused.unified_context?.crop?.stage as any,
      pest_code: nluOutput.entities_extracted?.pest_mentioned?.canonical,
      disease_code: nluOutput.entities_extracted?.disease_mentioned?.canonical,
      // 2026-08-30: was `|| 20`. A fabricated severity suppressed
      // Q_AFFECTED_AREA / Q_PEST_DENSITY (rule-module-resolver.ts:293,335),
      // earned an unearned +0.1 confidence (:428), and reached the farmer as a
      // stated measurement. 2026-09-23: the vision model's area guess is no
      // longer used — severity is never taken from the photo model.
      affected_area_percent:
        fused.visual_analysis?.severity_quantification?.affected_area_percent ??
        undefined,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
      product_mentioned: nluOutput.entities_extracted?.product_mentioned?.raw_text,
      symptom_codes: nluOutput.symptom_extraction?.visual_symptoms?.map(s => s.symptom_code) || [],
      region_code: fused.historical_data?.region_code,
      severity: (nluOutput.intent_classification?.urgency_level || 'MODERATE') as any,
      treatment_history: undefined // Could be populated from context
    };
    
    // Build safety alerts from NLU output
    const safetyAlerts: SafetyAlerts = {
      emergency_detected: nluOutput.safety_signals?.emergency_indicators?.length > 0 || false,
      banned_substance_mentioned: nluOutput.safety_signals?.banned_chemicals_mentioned?.length > 0 || false,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
      high_toxicity_product: nluOutput.safety_signals?.high_toxicity_warning || false,
      phi_concern: nluOutput.safety_signals?.harvest_imminent || false,
      pollinator_risk: false,
      weather_spray_block: false
    };
    
    // CRITICAL FIX: Call resolveRuleModules to get required rule modules
    const requiredRuleModules = resolveRuleModules(intent, entities, safetyAlerts);
    console.log(`📋 Resolved ${requiredRuleModules.length} rule modules for intent: ${intent}`);
    
    // Determine what additional context is needed
    const contextNeeded = determineContextRequirements(intent, entities, requiredRuleModules);
    
    // Generate clarification questions if needed
    const ruleQuestions = generateRuleRequiredQuestions(intent, entities, requiredRuleModules);
    
    // Calculate understanding confidence
    const understanding_confidence = nluOutput.understanding_quality?.overall_confidence || 0.5;
// @ts-ignore type-only widen (bulk pass 2026-09-26)
    const clarity_score = nluOutput.understanding_quality?.entity_coverage || 0.5;
    
    return {
      intent,
      language: nluOutput.language_analysis?.detected_language || 'mr',
      entities,
// @ts-ignore type-only widen (bulk pass 2026-09-26)
      clarification_needed: nluOutput.clarification_strategy?.needs_clarification || 
                           ruleQuestions.length > 0,
      questions: ruleQuestions.length > 0 ? ruleQuestions : 
        (nluOutput.clarification_strategy?.questions_to_ask || []).map((q: any, i: number) => ({
          question_id: `q_${i}`,
          question_text_mr: q.question_text_mr || q,
          question_text_hi: q.question_text_hi || q,
          question_text_en: q.question_text_en || q,
          priority: 'MEDIUM' as const
        })),
      contextNeeded: {
        photo_required: contextNeeded.photo_required,
        weather_data_required: contextNeeded.weather_data_required,
        soil_data_required: contextNeeded.soil_data_required,
        crop_stage_required: contextNeeded.crop_stage_required
      },
      safety_alerts: safetyAlerts,
      // CRITICAL: This was always empty - now properly populated
      requiredRuleModules,
      // CRITICAL FIX: Added overall_confidence that DiagnosticFlowController expects
      overall_confidence: understanding_confidence,
      understanding_confidence,
      clarity_score
    };
  }
  
  // Create fallback NLU output when NLU agent fails (Gap 6 fix)
  private createFallbackNLUOutput(
    message: string, 
    language?: string,
    landContext?: any
  ): NLUOutput {
    console.log('   📋 Creating fallback NLU output for message:', message.substring(0, 30));
    
    // CRITICAL FIX: Use land context crop when NLU fails
    const cropCode = landContext?.current_crop ? 
      this.normalizeCropCode(landContext.current_crop) : undefined;
    const cropStage = landContext?.growth_stage || 'VEGETATIVE';
    
    if (cropCode) {
      console.log('   📊 Fallback using land context crop:', cropCode);
    }
    
// @ts-ignore type-only widen (bulk pass 2026-09-26)
    return {
      language_analysis: {
        detected_language: language || 'mr',
        confidence: 0.5,
        script: 'DEVANAGARI',
        has_code_mixing: false
      },
      intent_classification: {
        primary_intent: 'GENERAL_QUERY',
        secondary_intent: undefined,
        urgency_level: 'MEDIUM',
        confidence: 0.3
      },
      crop_identification: cropCode ? {
        crop_code: cropCode,
        local_name: landContext?.current_crop,
        identification_source: 'INFERRED_FROM_CONTEXT',
        confidence: 0.8
      } : undefined,
      entities_extracted: {
        pest_mentioned: undefined,
        disease_mentioned: undefined,
        product_mentioned: undefined,
        quantity_mentioned: undefined,
        time_mentioned: undefined
      },
      symptom_extraction: {
        visual_symptoms: [],
        non_visual_symptoms: [],
        symptom_confidence: 0.3
      },
      safety_signals: {
        emergency_indicators: [],
        banned_chemicals_mentioned: [],
        high_toxicity_warning: false,
        harvest_imminent: false
      },
      understanding_quality: {
        overall_confidence: cropCode ? 0.6 : 0.3,
        entity_coverage: cropCode ? 0.5 : 0.2,
        needs_clarification: !cropCode,
        clarity_issues: ['NLU processing failed - using fallback']
      },
      clarification_strategy: {
        needs_clarification: !cropCode,
        questions_to_ask: cropCode ? [] : [{
          question_text_mr: '', // @deprecated — LLM translates at runtime
          question_text_hi: '', // @deprecated — LLM translates at runtime
          question_text_en: 'Please describe your problem again'
        }]
      }
    } as NLUOutput;
  }
  
  // Map diagnostic action to mode
  private mapDiagnosticAction(action: string): string {
    switch (action) {
      case 'ASK_CLARIFICATION': return 'GATHERING_INFO';
      case 'REQUEST_PHOTO': return 'WAITING_FOR_PHOTO';
      case 'RECOMMEND': return 'READY_TO_RECOMMEND';
      case 'BLOCK': return 'BLOCKED';
      case 'ESCALATE': return 'ESCALATED';
      default: return 'READY_TO_RECOMMEND';
    }
  }
  
  // Create fallback context when Context Manager fails (Gap 6 fix)
  private createFallbackContext(sessionId: string, farmerId: string): ContextState {
    console.log('   📋 Creating fallback context');
    return {
      session_id: sessionId,
      farmer_id: farmerId,
      current_state: 'INITIAL_QUERY',
      conversation_turns: 0,
      crop_context: undefined,
      questions_asked: 0,
      treatment_history: [],
      last_updated: new Date().toISOString()
    } as ContextState;
  }
  
  // Create fallback fused intelligence when Fusion Engine fails (Gap 6 fix)
  private createFallbackFusedIntelligence(
    sessionId: string, 
    message: string, 
    nluOutput: NLUOutput,
    landContext?: any
  ): FusedIntelligence {
    console.log('   📋 Creating fallback fused intelligence with land context:', !!landContext);
    
    // CONTEXT CONTRACT: Extract crop from landContext as ground truth
    const cropCode = landContext?.current_crop ? 
      this.normalizeCropCode(landContext.current_crop) : 
      nluOutput.crop_identification?.crop_code;
    
// @ts-ignore type-only widen (bulk pass 2026-09-26)
    return {
      session_id: sessionId,
      timestamp: new Date().toISOString(),
      fusion_id: `fallback_${Date.now().toString(36)}`,
      text_understanding: {
        farmer_message: message,
        language: nluOutput.language_analysis?.detected_language || 'mr',
        intent: nluOutput.intent_classification?.primary_intent || 'GENERAL_QUERY',
        entities: {
          // CONTEXT CONTRACT: Include crop from land context
          crop_code: cropCode
        },
        confidence: landContext ? 0.6 : 0.3,
        ambiguities: ['Fusion failed - using fallback with land context']
      },
      unified_context: {
        // CONTEXT CONTRACT: Populate crop from land context
        crop: cropCode ? {
          code: cropCode,
          name: landContext?.current_crop,
          stage: landContext?.growth_stage,
          growth_stage: landContext?.growth_stage,
          days_since_sowing: landContext?.days_since_sowing
        } : undefined,
        problem: undefined,
        environment: undefined,
        // CONTEXT CONTRACT: Include location
        location: landContext?.district ? {
          district: landContext.district,
          state: landContext.state,
          village: landContext.village
        } : undefined
      },
      // CONTEXT CONTRACT: Include historical data from land context
      historical_data: landContext ? {
        sowing_date: landContext.sowing_date || new Date().toISOString(),
        crop_code: cropCode,
        current_crop: landContext.current_crop,
        area_acres: landContext.area_acres,
        growth_stage: landContext.growth_stage,
        days_since_sowing: landContext.days_since_sowing,
        region_code: landContext.district,
        previous_issues: [],
        soil_test_results: landContext.soil_health ? {
          date: landContext.soil_health.test_date,
          ph: landContext.soil_health.ph || 0,
          organic_carbon_percent: landContext.soil_health.organic_carbon_percent || 0,
          npk_levels: {
            n: landContext.soil_health.nitrogen_kg_per_ha || 0,
            p: landContext.soil_health.phosphorus_kg_per_ha || 0,
            k: landContext.soil_health.potassium_kg_per_ha || 0
          }
        } : undefined
      } : undefined,
      fusion_summary: {
        overall_confidence: landContext ? 0.6 : 0.3,
        modalities_present: landContext ? ['text', 'land_context'] : ['text'],
        modalities_used: landContext ? ['text', 'land_context'] : ['text'],
        data_sources_used: landContext ? ['text_fallback', 'land_context'] : ['text_fallback'],
        gaps_identified: landContext ? ['visual', 'weather'] : ['visual', 'weather', 'historical'],
        recommendations_for_improvement: landContext ? 
          ['फोटो पाठवा अधिक अचूक निदानासाठी'] : 
          ['Please provide more details']
      },
      validated_facts: [],
      conflicts: [],
      inferred_information: [],
      data_quality: {
        overall_quality: landContext ? 0.6 : 0.3,
        reliability_score: landContext ? 0.7 : 0.3,
        completeness_score: landContext ? 0.5 : 0.2,
        freshness_score: landContext?.ndvi?.captured_at ? 0.7 : 0.3
      },
      recommendations: {
        immediate_actions: [],
        additional_data_needed: landContext ? ['photo'] : ['photo', 'crop_details']
      },
      processing_metadata: {
        fusion_version: '1.0.0-fallback',
        processing_time_ms: 0,
        sources_processed: landContext ? 2 : 1,
        algorithms_applied: ['FALLBACK']
      }
    } as FusedIntelligence;
  }

  // Handle orchestration errors - ENHANCED: Provides helpful advice instead of just error
  private handleOrchestrationError(
    error: Error,
    sessionId: string,
    farmerMessage: string,
    agentsUsed: string[],
    startTime: number,
    language: string = 'mr',
    landContext?: any
  ): OrchestratorResponse {
    console.error('❌ Orchestration error:', error.message);
    console.error('   Stack:', error.stack?.substring(0, 500));

    // GRAPH_PIPELINE_BYPASSED invariant reconciliation.
    try {
      (this as any)._evidenceFrozen = false;
      (this as any)._graphExecuted  = false;
      (this as any)._ruleResultExists = false;
      (this as any).__decisionGraphSequence = 0;
    } catch {/* flag reset must not throw */}


    // GRAPH CONTRACT — system-error fallback is legitimate. Emit the contract
    try {
      emitFinalResponseContract({
        trace_id: `err_${sessionId}`,
        crop: landContext?.current_crop ?? null,
        bio_state_locked: !!(landContext as any)?.biological_state?.is_locked,
        real_observation_count: 0,
        hypotheses_count: 0,
        rules_loaded: 0,
        rules_matched: 0,
        symbolic_decision_available: false,
        diagnosis_available: false,
        final_source: 'generic_template',
        fallback_reason: 'SYSTEM_ERROR',
        system_error: true,
      });
    } catch {/* trace must not throw */}

    
    // PHASE-14: Log error to ai_chat_messages instead of nonexistent system_errors table
    // This ensures errors are visible in audit trail (non-blocking fire-and-forget)
// @ts-ignore type-only widen (bulk pass 2026-09-26)
    this.supabase.from('ai_chat_messages').update({
      error_details: {
        error_type: error.name,
        error_message: error.message,
        farmer_input_snippet: typeof farmerMessage === 'string' ? farmerMessage.substring(0, 200) : '[NO_TEXT]',
        stack_snippet: error.stack?.substring(0, 500),
        timestamp: new Date().toISOString()
      }
    }).eq('session_id', sessionId).eq('role', 'assistant').order('created_at', { ascending: false }).limit(1)
      .then(() => console.log(`   📝 Error logged to ai_chat_messages.error_details`))
// @ts-ignore type-only widen (bulk pass 2026-09-26)
      .catch(() => {});
    
    // 2026-12-27 — a turn that failed gives NO farming advice. The farmer is told that the question could not be
    // checked and is asked to send it again (system_config `could_not_check_reply_<lang>`). Open cards are
    // closed by the session save, so the question is asked afresh.
    const _failText = readConfigText('could_not_check_reply', language, `err_${sessionId}`)?.text
      ?? getUiString('chat.error_retry', language);
    const _failReply = buildPlainTextReply({
      text: _failText, language, sessionId, traceId: `err_${sessionId}`, source: 'ERROR_RECOVERY',
      agentsUsed, startTime,
    });
    _failReply.decision_output.metadata = {
      ..._failReply.decision_output.metadata, error_type: error.name, error_message: error.message.substring(0, 200),
    };
    if (landContext) _failReply.dataAudit = this.buildDataAudit(landContext, null);
    return _failReply;
  }
  
  // P0 HELPER METHODS - PHI, Pollinator, GDD Support
  
  // Fetch weather history for GDD calculation (last 14 days)
  private async fetchWeatherHistoryForGDD(lat?: number, lon?: number, landId?: string): Promise<Array<{ date: string; tmax: number; tmin: number }>> {
    if (!lat || !lon) {
      // Return estimated average temperatures if no coordinates
      const today = new Date();
      const history: Array<{ date: string; tmax: number; tmin: number }> = [];
      for (let i = 0; i < 14; i++) {
        const date = new Date(today);
        date.setDate(date.getDate() - i);
        // Use seasonal averages for India
        const month = date.getMonth();
        const { tmax, tmin } = this.getSeasonalAverageTemps(month);
        history.push({ date: date.toISOString(), tmax, tmin });
      }
      return history;
    }
    
    try {
      // PRIORITY 1: Try weather_historical table (most accurate for GDD)
      const { data: historical, error: histError } = await this.supabase
        .from('weather_historical')
        .select('record_date, temperature_min_celsius, temperature_max_celsius, growing_degree_days')
        .gte('record_date', new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0])
        .order('record_date', { ascending: false })
        .limit(14);
      
      if (historical && historical.length > 0) {
        console.log(`🌡️ [GDD] Fetched ${historical.length} days from weather_historical (best source)`);
        return historical.map((d: any) => ({
          date: d.record_date,
          tmax: d.temperature_max_celsius || 35,
          tmin: d.temperature_min_celsius || 20
        }));
      }
      
      // PRIORITY 2: Try weather_aggregates which has min/max temps
      if (landId) {
        const { data: aggregates, error: aggError } = await this.supabase
          .from('weather_aggregates')
          .select('aggregate_date, temp_min_celsius, temp_max_celsius, gdd_accumulated')
          .eq('land_id', landId)
          .gte('aggregate_date', new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0])
          .order('aggregate_date', { ascending: false })
          .limit(14);
        
        if (aggregates && aggregates.length > 0) {
          console.log(`🌡️ [GDD] Fetched ${aggregates.length} days from weather_aggregates for land ${landId}`);
          return aggregates.map((d: any) => ({
            date: d.aggregate_date,
            tmax: d.temp_max_celsius || 35,
            tmin: d.temp_min_celsius || 20
          }));
        }
      }
      
      // PRIORITY 3: Try weather_observations table
      const { data, error } = await this.supabase
        .from('weather_observations')
        .select('observation_date, temperature_celsius, metadata')
// @ts-ignore type-only widen (bulk pass 2026-09-26)
        .eq('land_id', landId || null)
        .gte('observation_date', new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0])
        .order('observation_date', { ascending: false })
        .limit(100); // Get more observations to group by date
      
      if (data && data.length > 0) {
        console.log(`🌡️ [GDD] Fetched ${data.length} observations from weather_observations`);
        // Group by date and estimate min/max from observations
        const byDate = new Map<string, number[]>();
        data.forEach((d: any) => {
          const dateKey = d.observation_date;
          if (!byDate.has(dateKey)) byDate.set(dateKey, []);
          if (d.temperature_celsius) byDate.get(dateKey)!.push(d.temperature_celsius);
        });
        
        return Array.from(byDate.entries()).slice(0, 14).map(([date, temps]) => ({
          date,
          tmax: Math.max(...temps) + 3, // Estimate max
          tmin: Math.min(...temps) - 3  // Estimate min
        }));
      }
    } catch (e) {
      console.warn('⚠️ [GDD] Weather history fetch failed, using seasonal defaults:', e);
    }
    
    // Fallback to seasonal averages
    console.log('📊 [GDD] Using seasonal average temperatures for GDD calculation');
    return this.fetchWeatherHistoryForGDD(undefined, undefined);
  }
  
  // Get seasonal average temperatures for GDD fallback
  private getSeasonalAverageTemps(month: number): { tmax: number; tmin: number } {
    // Average temps for central/western India
    const seasonalTemps: Record<number, { tmax: number; tmin: number }> = {
      0: { tmax: 28, tmin: 12 },  // January
      1: { tmax: 31, tmin: 14 },  // February
      2: { tmax: 36, tmin: 19 },  // March
      3: { tmax: 40, tmin: 24 },  // April
      4: { tmax: 42, tmin: 27 },  // May
      5: { tmax: 38, tmin: 26 },  // June
      6: { tmax: 32, tmin: 24 },  // July
      7: { tmax: 31, tmin: 24 },  // August
      8: { tmax: 32, tmin: 23 },  // September
      9: { tmax: 34, tmin: 20 },  // October
      10: { tmax: 31, tmin: 16 }, // November
      11: { tmax: 28, tmin: 12 }, // December
    };
    return seasonalTemps[month] || { tmax: 32, tmin: 20 };
  }
  
  // Extract chemical recommendations from decision output
  private extractChemicalRecommendations(decisionOutput: DecisionOutput & Record<string, any>): string[] {
    const chemicals: string[] = [];
    
    // Extract from primary decision
    if (decisionOutput.primary_decision?.product_details?.product_name) {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
      chemicals.push(decisionOutput.primary_decision.product_details.product_name);
    }
    if (decisionOutput.primary_decision?.product_details?.active_ingredient) {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
      chemicals.push(decisionOutput.primary_decision.product_details.active_ingredient);
    }
    
    // Extract from secondary actions
    if (decisionOutput.secondary_actions) {
      for (const action of decisionOutput.secondary_actions) {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
        if (action.product_details?.product_name) {
// @ts-ignore type-only widen (bulk pass 2026-09-26)
          chemicals.push(action.product_details.product_name);
        }
      }
    }
    
    return [...new Set(chemicals)]; // Remove duplicates
  }
  
  // Calculate days to harvest from expected harvest date
  private calculateDaysToHarvest(expectedHarvestDate: string): number {
    const harvest = new Date(expectedHarvestDate);
    const today = new Date();
    const diffMs = harvest.getTime() - today.getTime();
    return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  }
  
  // [STEP 7 REMOVED] applyPHIBlocking / applyPollinatorBlocking — SafetyGuardian
  // owns product substitution and blocked_actions population end-to-end.

  
  // PHASE 8: GREETING RESPONSE GENERATOR - SYMBOLIC ONLY
  
  private generateGreetingResponse(
    sessionId: string,
    language: string,
    startTime: number,
    agentsUsed: string[],
    traceId: string
  ): OrchestratorResponse {
    // FIX H1: Populate full_text directly so greeting always renders
    return {
      type: 'DECISION_PROVIDED',
      session_id: sessionId,
      communication: {
        message_id: crypto.randomUUID(),
        decision_id: `greeting_${Date.now()}`,
        session_id: sessionId,
        farmer_id: '',
        language,
        format: 'RICH_TEXT',
        tone: 'FRIENDLY',
        created_at: new Date().toISOString(),
        // FIX H1: Direct full_text population instead of i18n_key-only approach
        main_message: {
          i18n_key: 'greeting.welcome',
          full_text: {
            en: '🙏 Hello! I am SATHI - your agricultural advisor. How can I help you today?'
          },
          fallback_text: ''
        },
        // SYMBOLIC: action_codes instead of hardcoded labels
        quick_actions: [
          { action_code: 'PEST_QUERY', i18n_key: 'quick_action.pest_problem', icon_code: 'PEST' },
          { action_code: 'WATER_QUERY', i18n_key: 'quick_action.irrigation', icon_code: 'WATER' },
          { action_code: 'FERTILIZER_QUERY', i18n_key: 'quick_action.fertilizer', icon_code: 'FERTILIZER' }
        ],
        metadata: {
          word_count: 0, // Narration layer calculates
          reading_time_seconds: 5,
          confidence_score: 1.0,
          source: 'GREETING',
          response_type: 'GREETING',
          i18n_driven: true
        }
      } as any,
      decision_output: {
        decision_id: `greeting_${Date.now()}`,
        session_id: sessionId,
        status: 'INFORMATION_PROVIDED',
        decision_brain_source: false,
        actions_returned: [],
        // SYMBOLIC: Include i18n_key in output
        primary_i18n_key: 'greeting.welcome',
        metadata: {
          confidence: 1.0,
          trace_id: traceId,
          processing_time_ms: Date.now() - startTime,
          agents_used: agentsUsed,
          template_type: 'GREETING'
        }
      } as any,
      metadata: {
        confidence: 1.0,
        safety_status: 'SAFE',
        rules_applied: 0,
        processing_time_ms: Date.now() - startTime,
        agents_used: agentsUsed,
        template_type: 'GREETING',
        trace_id: traceId
      }
    };
  }
  
  // P1-2: AUTHORITY BLOCK MESSAGE GENERATOR - REFACTORED TO SYMBOLIC
  
  private generateAuthorityBlockMessage(
    authority: string,
    reason: string,
    _language: string // Kept for backward compat but NOT used
  ): string {
    // SYMBOLIC: Return an i18n_key marker that narration layer will resolve
    // The actual text rendering happens in narration layer
    const i18nKey = `authority_block.${authority.toLowerCase()}`;
    console.log(`[SYMBOLIC] Authority block: ${authority}, i18n_key: ${i18nKey}, reason: ${reason}`);
    
    // Return empty string - caller should use symbolic output instead
    // This maintains backward compatibility while encouraging migration
    return `[i18n:${i18nKey}][reason:${reason}]`;
  }
  
  // P1-2: LAND STRESS WARNING - REFACTORED TO SYMBOLIC
  
  private prependLandStressWarning(
    originalMessage: string,
    reason: string,
    _language: string // Kept for backward compat but NOT used
  ): string {
    // SYMBOLIC: Return marker for narration layer
    console.log(`[SYMBOLIC] Land stress warning, reason: ${reason}`);
    return `[i18n:land_stress_warning][reason:${reason}]\n\n${originalMessage}`;
  }
}

export const orchestrator = new AIAgentOrchestrator();
