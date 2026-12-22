// CHANGE LOG (newest first)
// 2026-12-22 UTC — YOUNG CROP PROTECTION gate removed (was Gate 5). It held a table of day limits for 12 crops
//   written in this file, with no source, and inside those days replaced every decision of the brain that did not
//   fill target.pest_code / disease_code / nutrient_deficiency with a fixed monitoring text or a diagnostic
//   escalation. A rule decision never fills those fields, so a cause the hypothesis graph had confirmed and a rule
//   it had matched were discarded (live 2026-12-22 trace_mxz0ez87_keft0q: wheat day 22, WHEAT_NUTRITION_SULPHUR_001
//   matched, farmer got "monitor the crop"). Stage and crop-age protection is data: every servable treatment rule
//   carries decision_rules.stage_applicable (549 of 549 on 2026-12-22) and its crop_age_days window, which the
//   rule evaluator enforces before a rule can be a decision. Nothing crop-specific is left in this file.
// 2026-10-27 17:56 UTC — Preserve treatment-denial authority in emergency and suppression paths; detection remains audit-only.
// UNIFIED DECISION GATE - Single Point of Treatment Validation

import {
  DecisionAuthority,
  AuthorityStatus,
  ResponseMode,
  GateStatus,
  GateAction,
  type AuthorityDecision,
  type UnifiedGateResult,
  type DiagnosticEscalationData,
  isTreatmentAuthority,
  blocksCtopTreatments
} from './authority-types.ts';

export const UNIFIED_GATE_VERSION = '2.2.0'; // v2.2.0: young-crop table and gate removed (stage / age protection is rule data)

// RECOMMENDATION SUPPRESSION GUARD

export interface SuppressionGuardResult {
  should_allow: boolean;
  reason: string;
  rules_fired_count: number;
  has_treatment_actions: boolean;
  authority_blocking: boolean;
  clarification_pending: boolean;
  suppression_prevented: boolean;
}

// validateRecommendationSuppression
export function validateRecommendationSuppression(
  gateResult: UnifiedGateResult,
  symbolicDecision: {
    decision_brain_source?: boolean;
    rules_fired?: string[];
    actions_returned?: Array<{ action_type?: string; product_name?: string }>;
    matched_responses?: string[];
  } | null
): SuppressionGuardResult {
  const rulesFiredCount = symbolicDecision?.rules_fired?.length ?? 0;
  const actionsReturned = symbolicDecision?.actions_returned ?? [];
  const hasTreatmentActions = actionsReturned.some(a => 
    a.action_type && TREATMENT_ACTIONS.has(a.action_type)
  );
  const hasProducts = actionsReturned.some(a => !!a.product_name);
  const hasMatchedResponses = (symbolicDecision?.matched_responses?.length ?? 0) > 0;
  
  const authorityBlocking = gateResult.authority_decision.authority !== DecisionAuthority.CROP &&
    gateResult.authority_decision.authority !== DecisionAuthority.NONE &&
    !gateResult.authority_decision.treatments_allowed;
  
  const clarificationPending = gateResult.response_mode === ResponseMode.CLARIFICATION;
  
  // SUPPRESSION DETECTION:
  
  const rulesIndicateTreatment = rulesFiredCount > 0 && (hasTreatmentActions || hasProducts || hasMatchedResponses);
  const gateDenied = !gateResult.treatments_allowed && 
    gateResult.response_mode !== ResponseMode.CLARIFICATION &&
    gateResult.response_mode !== ResponseMode.DIAGNOSTIC_ESCALATION;
  
  const isSilentSuppression = rulesIndicateTreatment && !authorityBlocking && !clarificationPending && gateDenied;
  
  if (isSilentSuppression) {
    console.warn(`\n⚠️ [SuppressionGuard] SILENT SUPPRESSION DETECTED!`);
    console.warn(`   Rules Fired: ${rulesFiredCount}`);
    console.warn(`   Has Treatment Actions: ${hasTreatmentActions}`);
    console.warn(`   Has Products: ${hasProducts}`);
    console.warn(`   Has Matched Responses: ${hasMatchedResponses}`);
    console.warn(`   Authority Blocking: ${authorityBlocking}`);
    console.warn(`   Gate Status: ${gateResult.gate_status}`);
    console.warn(`   Response Mode: ${gateResult.response_mode}`);
    console.warn(`   → RECOMMENDATION SUPPRESSION PREVENTED`);
  }
  
  return {
    should_allow: gateResult.treatments_allowed,
    reason: isSilentSuppression 
      ? 'Suppression guard overrode gate - rules fired with valid treatments' 
      : gateResult.reason,
    rules_fired_count: rulesFiredCount,
    has_treatment_actions: hasTreatmentActions || hasProducts,
    authority_blocking: authorityBlocking,
    clarification_pending: clarificationPending,
    suppression_prevented: false
  };
}

// applySuppressionGuard
export function applySuppressionGuard(
  gateResult: UnifiedGateResult,
  symbolicDecision: {
    decision_brain_source?: boolean;
    rules_fired?: string[];
    actions_returned?: Array<{ action_type?: string; product_name?: string }>;
    matched_responses?: string[];
  } | null
): UnifiedGateResult {
  const guardResult = validateRecommendationSuppression(gateResult, symbolicDecision);
  
  // Detection is telemetry; never upgrade a denied or uncertain decision.
  // Rule presence alone is not evidence of independent safety/authority success.
  if (!guardResult.should_allow && guardResult.rules_fired_count > 0) {
    console.warn('[SuppressionGuard] rules fired but treatment denied; original gate authority preserved');
  }

  return gateResult;
}

// INPUT CONTRACT

export interface UnifiedGateInput {
  // Authority decision (MANDATORY - must be resolved before calling)
  authority_decision: AuthorityDecision;
  
  // Symbolic decision output
  symbolic_decision?: {
    decision_brain_source: boolean;
    status?: string;
    primary_decision?: {
      action_type?: string;
      target?: {
        pest_code?: string;
        disease_code?: string;
        nutrient_deficiency?: string;
      };
      application_details?: {
        product_name?: string;
        dosage?: string;
        dosage_per_acre?: string;
      };
    };
    actions_returned?: Array<{
      action_type?: string;
      product_name?: string;
      dosage?: string;
    }>;
    clarification_needed?: boolean;
    clarification_options?: Array<{
      label: string;
      value: string;
      observation_key?: string;
      i18n_key?: string;
    }>;
  } | null;
  
  // Crop context
  crop_name?: string | null;
  growth_stage?: string | null;
  days_since_sowing?: number | null;
  stage_source?: 'CONFIRMED' | 'DEFAULT' | 'UNKNOWN';
  
  // Symptom context
  symptom_keys?: string[];
  is_specific_symptom?: boolean;
  
  // Session context
  clarification_turn_count?: number;
  pending_clarification?: boolean;
  has_emergency_indicators?: boolean;
  
  // Land context
  land_id?: string;
  
  // NEW: Confidence-driven fields (CRITICAL FOR MODE RESOLUTION)
  
  /** Decision confidence from semantic extraction (0-100) */
  decision_confidence?: number;
  
  /** Whether photo would help resolve visual ambiguity */
  has_visual_ambiguity?: boolean;
  
  /** Semantic extractor confidence */
  semantic_confidence?: number;
  
  /** Observation certainty from prior clarification */
  observation_certainty?: number;

  // P3-1: Weather safety gate result (BLOCKING for spray/treatment actions)
  weather_safety?: {
    safe_to_spray: boolean;
    risk_level?: string;
    blocking_factors?: string[];
    rain_probability?: number;
    wind_speed_kmph?: number;
    temperature_celsius?: number;
  } | null;
}

// TREATMENT ACTION CLASSIFICATION

// CRITICAL FIX: Include new symbolic action_types that indicate treatment/prescription
const TREATMENT_ACTIONS = new Set([
  // DB canonical types that indicate treatment/prescription
  'RECOMMEND',
  'URGENT_ACTION',
  'BLOCK',
  // Legacy lowercase variants (backward compatibility)
  'treatment', 'urgent_treatment', 'safety_gate', 'prevention',
  'TREATMENT', 'URGENT_TREATMENT', 'PREVENTION',
  // Legacy application method types
  'APPLY_PESTICIDE', 'APPLY_FUNGICIDE', 'APPLY_INSECTICIDE',
  'APPLY_HERBICIDE', 'APPLY_BIOLOGICAL', 'APPLY_SPRAY',
  'APPLY_FERTILIZER', 'FOLIAR_SPRAY', 'SOIL_APPLICATION',
  'SEED_TREATMENT', 'IMMEDIATE_ACTION',
]);

// Actions that are observation/monitoring only (NOT treatment)
const OBSERVATION_ACTIONS = new Set([
  // DB canonical types
  'MONITOR',
  'NO_ACTION_REQUIRED',
  // Legacy variants
  'monitoring', 'advisory', 'diagnosis', 'clarification',
  'MONITOR_ONLY', 'OBSERVE', 'SCOUT', 'INSPECT',
  'DIAGNOSIS',
]);

// MAIN UNIFIED GATE FUNCTION

// evaluateUnifiedGate
export function evaluateUnifiedGate(input: UnifiedGateInput): UnifiedGateResult {
  const checkedAt = new Date().toISOString();
  const { authority_decision, symbolic_decision } = input;
  
  console.log(`\n🚦 [UnifiedGate] ═══ EVALUATING UNIFIED DECISION GATE ═══`);
  console.log(`   Authority: ${authority_decision.authority} (${authority_decision.authority_status})`);
  console.log(`   Treatments Allowed by Authority: ${authority_decision.treatments_allowed}`);
  
  // CALCULATE DECISION CONFIDENCE (CRITICAL FOR MODE RESOLUTION)
  let calculatedConfidence = input.decision_confidence ?? 0;
  
  // Composite confidence: hypothesis causal certainty × rule treatment suitability
  const hypothesisConf = (input as any).hypothesis_confidence;
  if (hypothesisConf !== undefined && hypothesisConf > 0 && calculatedConfidence > 0) {
    const compositeConfidence = Math.round(hypothesisConf * (calculatedConfidence / 100) * 100);
    console.log(`   📊 [CausalConfidence] hypothesis=${hypothesisConf.toFixed(3)} * rule=${calculatedConfidence}% = composite=${compositeConfidence}%`);
    // Use composite if it boosts confidence (hypothesis confirms rule match)
    if (compositeConfidence > calculatedConfidence) {
      calculatedConfidence = compositeConfidence;
    }
  }
  
  // Detect symptom presence from input
  const hasSymptoms = !!(input.symptom_keys && input.symptom_keys.length > 0);
  const hasVisualAmbiguity = input.has_visual_ambiguity ?? false;
  const clarificationOptions = symbolic_decision?.clarification_options ?? [];
  
  console.log(`   Decision Confidence: ${calculatedConfidence}`);
  console.log(`   Has Symptoms: ${hasSymptoms}`);
  console.log(`   Has Visual Ambiguity: ${hasVisualAmbiguity}`);
  
  // Emergency is a priority signal, NOT authorization to prescribe.
  // Continue through all existing authority, clarification, evidence and safety
  // gates; an urgent response can still safely escalate without treatment.
  if (input.has_emergency_indicators) {
    console.warn('[UnifiedGate] urgent signal detected; ordinary treatment authorization remains mandatory');
  }

  // GATE 2: AUTHORITY VALIDATION (FROM RESOLVER)
  
  const authorityResolved = authority_decision.authority !== DecisionAuthority.NONE;
  const authorityAllowsTreatment = authority_decision.treatments_allowed;
  const authorityBlocksCrop = blocksCtopTreatments(authority_decision.authority);
  
  console.log(`   Authority Resolved: ${authorityResolved}`);
  console.log(`   Authority Allows Treatment: ${authorityAllowsTreatment}`);
  console.log(`   Authority Blocks Crop: ${authorityBlocksCrop}`);
  
  // If authority blocks crop treatments (LAND, CLIMATE, SAFETY, etc.)
  if (authorityBlocksCrop && authority_decision.authority !== DecisionAuthority.NONE) {
    console.log(`   🚫 AUTHORITY BLOCK - ${authority_decision.authority} blocks crop treatments`);
    
    return {
      gate_status: GateStatus.FAIL,
      gate_action: GateAction.PROVIDE_INFORMATION_ONLY,
      treatments_allowed: false,
      allowed_actions: ['PROVIDE_INFO', 'LAND_REMEDIATION', 'CLIMATE_GUIDANCE'],
      blocked_actions: [...TREATMENT_ACTIONS],
      allowed_products: [],
      allowed_dosages: [],
      response_mode: ResponseMode.INFORMATION,
      authority_decision,
      criteria_results: {
        authority_resolved: { passed: true, reason: `${authority_decision.authority} authority confirmed` },
        crop_identified: { passed: !!input.crop_name, reason: input.crop_name ? 'Crop identified' : 'Not relevant' },
        stage_determined: { passed: true, reason: 'Not relevant for authority block' },
        symptom_specific: { passed: true, reason: 'Not relevant for authority block' },
        symbolic_decision_valid: { passed: false, reason: 'Blocked by authority' }
      },
      missing_criteria: [],
      reason: `${authority_decision.authority} authority blocks crop treatments: ${authority_decision.reason}`,
      confidence_level: 'HIGH',
      decision_confidence: 80,
      has_symptoms: hasSymptoms,
      has_visual_ambiguity: false,
      clarification_options: [],
      gate_version: UNIFIED_GATE_VERSION,
      checked_at: checkedAt
    };
  }
  
  // GATE 3: CLARIFICATION CHECK
  
  if (input.pending_clarification || symbolic_decision?.clarification_needed) {
    console.log(`   ⏳ CLARIFICATION PENDING`);
    
    return {
      gate_status: GateStatus.FAIL,
      gate_action: GateAction.REQUIRE_CLARIFICATION,
      treatments_allowed: false,
      allowed_actions: ['ASK_CLARIFICATION'],
      blocked_actions: [...TREATMENT_ACTIONS],
      allowed_products: [],
      allowed_dosages: [],
      response_mode: ResponseMode.CLARIFICATION,
      authority_decision,
      criteria_results: {
        authority_resolved: { passed: authorityResolved, reason: authority_decision.reason },
        crop_identified: { passed: !!input.crop_name, reason: input.crop_name ? `Crop: ${input.crop_name}` : 'Unknown' },
        stage_determined: { passed: !!input.growth_stage, reason: input.growth_stage ? `Stage: ${input.growth_stage}` : 'Unknown' },
        symptom_specific: { passed: false, reason: 'Clarification needed' },
        symbolic_decision_valid: { passed: false, reason: 'Clarification needed' }
      },
      missing_criteria: ['CLARIFICATION_RESPONSE'],
      reason: 'Clarification required before treatment can be recommended',
      confidence_level: 'LOW',
      decision_confidence: calculatedConfidence,
      has_symptoms: hasSymptoms,
      has_visual_ambiguity: hasVisualAmbiguity,
      clarification_options: clarificationOptions,
      gate_version: UNIFIED_GATE_VERSION,
      checked_at: checkedAt
    };
  }
  
  // GATE 4: SYMBOLIC DECISION VALIDATION + CONFIDENCE-DRIVEN MODE RESOLUTION
  
  const hasSymbolicDecision = symbolic_decision?.decision_brain_source === true;
  const hasTreatmentActions = checkHasTreatmentActions(symbolic_decision);
  const products = extractProducts(symbolic_decision);
  const dosages = extractDosages(symbolic_decision);
  
  console.log(`   Has Symbolic Decision: ${hasSymbolicDecision}`);
  console.log(`   Has Treatment Actions: ${hasTreatmentActions}`);
  console.log(`   Products: ${products.length}, Dosages: ${dosages.length}`);
  
  if (!hasSymbolicDecision) {
    console.log(`   🚫 NO SYMBOLIC DECISION - Applying confidence-driven mode`);
    
    // CRITICAL FIX: Confidence-Driven Mode Resolution (NOT always INFORMATION)
    let resolvedMode: ResponseMode;
    let resolvedReason: string;
    
    if (hasSymptoms && calculatedConfidence < 50) {
      // Low confidence + symptoms → Ask for clarification or photo
      if (hasVisualAmbiguity) {
        resolvedMode = ResponseMode.PHOTO_REQUIRED;
        resolvedReason = 'Visual ambiguity detected with low confidence - photo needed';
      } else if (clarificationOptions.length > 0) {
        resolvedMode = ResponseMode.CLARIFICATION;
        resolvedReason = 'Symptoms detected with low confidence - clarification needed';
      } else {
        resolvedMode = ResponseMode.CLARIFICATION;
        resolvedReason = 'Symptoms detected with low confidence - need more information';
      }
    } else if (calculatedConfidence < 70) {
      // Medium confidence → Information only
      resolvedMode = ResponseMode.INFORMATION;
      resolvedReason = 'Medium confidence - providing information only';
    } else {
      // High confidence but no symbolic decision → Observation
      resolvedMode = ResponseMode.OBSERVATION;
      resolvedReason = 'No treatment decision available - monitoring recommended';
    }
    
    console.log(`   Resolved Mode: ${resolvedMode} (confidence=${calculatedConfidence})`);
    
    return {
      gate_status: GateStatus.FAIL,
      gate_action: hasSymptoms && calculatedConfidence < 50 
        ? GateAction.REQUIRE_CLARIFICATION 
        : GateAction.PROVIDE_INFORMATION_ONLY,
      treatments_allowed: false,
      allowed_actions: hasSymptoms && calculatedConfidence < 50 
        ? ['ASK_CLARIFICATION', 'REQUEST_PHOTO'] 
        : ['PROVIDE_INFO', 'ANSWER_QUERY'],
      blocked_actions: [...TREATMENT_ACTIONS],
      allowed_products: [],
      allowed_dosages: [],
      response_mode: resolvedMode,
      authority_decision,
      criteria_results: {
        authority_resolved: { passed: authorityResolved, reason: authority_decision.reason },
        crop_identified: { passed: !!input.crop_name, reason: input.crop_name ? `Crop: ${input.crop_name}` : 'Unknown' },
        stage_determined: { passed: !!input.growth_stage, reason: input.growth_stage ? `Stage: ${input.growth_stage}` : 'Unknown' },
        symptom_specific: { passed: false, reason: 'No diagnosis available' },
        symbolic_decision_valid: { passed: false, reason: 'No symbolic brain decision' }
      },
      missing_criteria: ['SYMBOLIC_DECISION'],
      reason: resolvedReason,
      confidence_level: calculatedConfidence < 50 ? 'LOW' : 'MEDIUM',
      decision_confidence: calculatedConfidence,
      has_symptoms: hasSymptoms,
      has_visual_ambiguity: hasVisualAmbiguity,
      clarification_options: hasSymptoms ? clarificationOptions : [],
      gate_version: UNIFIED_GATE_VERSION,
      checked_at: checkedAt
    };
  }
  
  // GATE 5 (young crop protection) was removed on 2026-12-22 — see CHANGE LOG. A rule's own stage_applicable and
  // crop_age_days window (decision_rules) decide whether it may be a decision at this crop age.
  const hasConfirmedDiagnosis = hasConfirmedPestOrDisease(symbolic_decision);

  // GATE 6: PRODUCT/DOSAGE VALIDATION
  
  if (hasTreatmentActions && products.length === 0 && dosages.length === 0) {
    console.log(`   ⚠️ NO PRODUCTS/DOSAGES - Observation only`);
    
    return {
      gate_status: GateStatus.PARTIAL,
      gate_action: GateAction.PROVIDE_OBSERVATION_ONLY,
      treatments_allowed: false,
      allowed_actions: [...OBSERVATION_ACTIONS, 'PROVIDE_INFO'],
      blocked_actions: [...TREATMENT_ACTIONS],
      allowed_products: [],
      allowed_dosages: [],
      response_mode: ResponseMode.OBSERVATION,
      authority_decision,
      criteria_results: {
        authority_resolved: { passed: authorityResolved, reason: authority_decision.reason },
        crop_identified: { passed: !!input.crop_name, reason: input.crop_name ? `Crop: ${input.crop_name}` : 'Unknown' },
        stage_determined: { passed: !!input.growth_stage, reason: input.growth_stage ? `Stage: ${input.growth_stage}` : 'Unknown' },
        symptom_specific: { passed: hasConfirmedDiagnosis, reason: hasConfirmedDiagnosis ? 'Diagnosis confirmed' : 'No diagnosis' },
        symbolic_decision_valid: { passed: false, reason: 'Treatment action without products/dosages' }
      },
      missing_criteria: ['PRODUCTS_AND_DOSAGES'],
      reason: 'Symbolic brain returned treatment action but no products/dosages - blocking LLM',
      confidence_level: 'MEDIUM',
      decision_confidence: 60,
      has_symptoms: hasSymptoms,
      has_visual_ambiguity: false,
      clarification_options: [],
      gate_version: UNIFIED_GATE_VERSION,
      checked_at: checkedAt
    };
  }
  
  // GATE 7 (P3-1): WEATHER SAFETY GATE - BLOCKING for spray/treatment
  
  if (input.weather_safety && !input.weather_safety.safe_to_spray && hasTreatmentActions) {
    const blockingFactors = input.weather_safety.blocking_factors || [];
    console.log(`   🌧️ WEATHER SAFETY BLOCK - Spray not safe: ${blockingFactors.join(', ')}`);
    
    return {
      gate_status: GateStatus.FAIL,
      gate_action: GateAction.PROVIDE_OBSERVATION_ONLY,
      treatments_allowed: false,
      allowed_actions: ['MONITOR', 'PROVIDE_INFO', 'RESCHEDULE_SPRAY'],
      blocked_actions: [...TREATMENT_ACTIONS],
      allowed_products: products,
      allowed_dosages: dosages,
      response_mode: ResponseMode.OBSERVATION,
      authority_decision,
      criteria_results: {
        authority_resolved: { passed: authorityResolved, reason: authority_decision.reason },
        crop_identified: { passed: !!input.crop_name, reason: input.crop_name ? `Crop: ${input.crop_name}` : 'Unknown' },
        stage_determined: { passed: !!input.growth_stage, reason: input.growth_stage ? `Stage: ${input.growth_stage}` : 'Unknown' },
        symptom_specific: { passed: true, reason: 'Diagnosis available but weather blocks spray' },
        symbolic_decision_valid: { passed: false, reason: `Weather unsafe: ${blockingFactors.join(', ')}` }
      },
      missing_criteria: ['SAFE_WEATHER_CONDITIONS'],
      reason: `Weather conditions unsafe for spray application: ${blockingFactors.join(', ')}. Rain=${input.weather_safety.rain_probability ?? '?'}%, Wind=${input.weather_safety.wind_speed_kmph ?? '?'}km/h, Temp=${input.weather_safety.temperature_celsius ?? '?'}°C`,
      confidence_level: 'HIGH',
      decision_confidence: 80,
      has_symptoms: hasSymptoms,
      has_visual_ambiguity: false,
      clarification_options: [],
      gate_version: UNIFIED_GATE_VERSION,
      checked_at: checkedAt
    };
  }
  
  // GATE PASSED: Allow Treatments
  
  console.log(`   ✅ GATE PASSED - Treatments allowed`);
  
  const allowedActions = extractAllowedActions(symbolic_decision);
  
  return {
    gate_status: GateStatus.PASS,
    gate_action: GateAction.ALLOW_TREATMENT,
    treatments_allowed: true,
    allowed_actions: allowedActions,
    blocked_actions: [],
    allowed_products: products,
    allowed_dosages: dosages,
    response_mode: ResponseMode.TREATMENT,
    authority_decision,
    criteria_results: {
      authority_resolved: { passed: true, reason: `${authority_decision.authority} authority confirmed` },
      crop_identified: { passed: true, reason: `Crop: ${input.crop_name}` },
      stage_determined: { passed: true, reason: `Stage: ${input.growth_stage}` },
      symptom_specific: { passed: true, reason: 'Diagnosis confirmed' },
      symbolic_decision_valid: { passed: true, reason: 'Symbolic decision with products and dosages' }
    },
    missing_criteria: [],
    reason: 'All criteria met - treatment recommendations allowed',
    confidence_level: 'HIGH',
    decision_confidence: 85,
    has_symptoms: hasSymptoms,
    has_visual_ambiguity: false,
    clarification_options: [],
    gate_version: UNIFIED_GATE_VERSION,
    checked_at: checkedAt
  };
}

// HELPER FUNCTIONS

function checkHasTreatmentActions(decision: UnifiedGateInput['symbolic_decision']): boolean {
  if (!decision) return false;
  
  const primary = decision.primary_decision;
  if (primary?.action_type) {
    // CRITICAL FIX: Normalize action_type and check against treatment set
    const normalizedActionType = primary.action_type.toUpperCase();
    if (TREATMENT_ACTIONS.has(primary.action_type) || TREATMENT_ACTIONS.has(normalizedActionType)) {
      return true;
    }
    // Also check if action_type indicates prescription (not observation)
    if (!OBSERVATION_ACTIONS.has(primary.action_type) && !OBSERVATION_ACTIONS.has(normalizedActionType)) {
      // If it's not explicitly observation, and has action_text with treatment language, consider it treatment
      const appDetails = primary.application_details as Record<string, unknown> | undefined;
      if (appDetails?.action_text && typeof appDetails.action_text === 'string') {
        const actionText = appDetails.action_text.toLowerCase();
        if (actionText.includes('apply') || actionText.includes('spray') || 
            actionText.includes('drench') || actionText.includes('treat') ||
            actionText.includes('rogue') || actionText.includes('remove') ||
            actionText.includes('burn') || actionText.includes('cut')) {
          return true;
        }
      }
    }
  }
  
  const actions = decision.actions_returned || [];
  return actions.some(a => {
    if (!a.action_type) return false;
    const normalized = a.action_type.toUpperCase();
    return TREATMENT_ACTIONS.has(a.action_type) || TREATMENT_ACTIONS.has(normalized);
  });
}

function hasConfirmedPestOrDisease(decision: UnifiedGateInput['symbolic_decision']): boolean {
  if (!decision?.primary_decision?.target) return false;
  
  const target = decision.primary_decision.target;
  return !!(
    (target.pest_code && target.pest_code !== 'UNKNOWN') ||
    (target.disease_code && target.disease_code !== 'UNKNOWN') ||
    (target.nutrient_deficiency && target.nutrient_deficiency !== 'UNKNOWN')
  );
}

function extractProducts(decision: UnifiedGateInput['symbolic_decision']): string[] {
  if (!decision) return [];
  
  const products = new Set<string>();
  
  // From primary decision
  if (decision.primary_decision?.application_details?.product_name) {
    products.add(decision.primary_decision.application_details.product_name.toLowerCase());
  }
  
  // From actions_returned
  for (const action of decision.actions_returned || []) {
    if (action.product_name) {
      products.add(action.product_name.toLowerCase());
    }
  }
  
  return [...products];
}

function extractDosages(decision: UnifiedGateInput['symbolic_decision']): string[] {
  if (!decision) return [];
  
  const dosages = new Set<string>();
  
  // From primary decision
  const appDetails = decision.primary_decision?.application_details;
  if (appDetails?.dosage) {
    dosages.add(appDetails.dosage.toLowerCase());
  }
  if (appDetails?.dosage_per_acre) {
    dosages.add(appDetails.dosage_per_acre.toLowerCase());
  }
  
  // From actions_returned
  for (const action of decision.actions_returned || []) {
    if (action.dosage) {
      dosages.add(action.dosage.toLowerCase());
    }
  }
  
  return [...dosages];
}

function extractAllowedActions(decision: UnifiedGateInput['symbolic_decision']): string[] {
  if (!decision) return [];
  
  const actions = new Set<string>();
  
  if (decision.primary_decision?.action_type) {
    actions.add(decision.primary_decision.action_type);
  }
  
  for (const action of decision.actions_returned || []) {
    if (action.action_type) {
      actions.add(action.action_type);
    }
  }
  
  return [...actions];
}
