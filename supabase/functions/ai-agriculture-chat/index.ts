// CHANGE LOG (newest first)
// 2026-12-28 UTC (2) — No text sends the farmer to an officer or a centre; an empty schedule position is answered by decision/expert-answer.ts.
// 2026-12-28 UTC — Question lane texts are put into the farmer's language block by block; a translation that adds a number is
//   refused; stored-text replies skip the invented-advice word check; a one-card question keeps its state.
// 2026-12-27 UTC — STEP 0 SAFETY FIXES (docs/decision-brain/audit-v2/PLAN.md). When the card holds advice back, the reply text, structured_advisory, the
//   returned actions and the saved message hold it back too. A card that could not be built no longer lets a product through.
// 2026-12-26 19:38 UTC — Archive: docs/changelog/ai-agriculture-chat/index.md
const BUILD_TAG = "ai-agri-chat::canonical-context-exit::2026-08-04T18:40Z";
console.log(`[ai-agriculture-chat] BOOT ${BUILD_TAG}`);
// [GRAPH_GATE_BUILD] — grep marker so an uploaded log can prove whether the
console.log('[GRAPH_GATE_BUILD] rev=mandatory-graph-gate-v1 hasMandatoryGate=true hasSequenceGuard=true hasOrchestratorExit=true');


// XHR polyfill removed to reduce bundle size - Deno fetch is used everywhere
import { NARRATION_VOICE_RULES, isScriptClean, stripSelfIntroduction } from './utils/narration-voice.ts';
import { toAsciiDigits } from './agents/explainer.ts';
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { checkRateLimit } from '../_shared/rateLimiter.ts';
import { guardTenantAccess } from '../_shared/tenantAccessGuard.ts';
import { callAITask, type AITaskCall } from '../_shared/aiConfig.ts';
import { getLanguageName, getScriptRegex, isDevanagariLanguage } from './utils/language-utils.ts';
import { loadFarmerProfileLite, getFarmerAddressing, type FarmerAddressing } from '../_shared/farmerAddressing.ts';
// Organic-preference flow (FIX 1/2): i18n chrome strings + preference vocabulary
import {
  getUiString,
  loadUiTranslations,
  normalizeFarmingPreference,
  normalizeFarmingMode,
  preferenceToFarmingMode,
  farmingModeToPreference,
  modeLabelKey,
  PREFERENCE_OPTION_VALUES,
  MODE_OPTION_VALUES,
  resolveTappedFarmingMode,
  resolveTappedPreference,
  type FarmingPreference,
  type FarmingMode,
} from './i18n/ui-strings.ts';
// Land-scoped farming-mode SSOT (active crop_schedules row; land_crops mirror)
import {
  readFarmingMode,
  writeFarmingMode,
  backfillScheduleMode,
} from './runtime/farming-mode-store.ts';

import { initializeTranslationCache } from './i18n/translation-loader.ts';

// Import orchestrator
import { AIAgentOrchestrator, requiresAgronomicReasoningIntent } from './agents/orchestrator.ts';
import type { OrchestratorResponse } from './agents/orchestrator.ts';
import { blockStageWriteIfLocked, isBiologicalStateLocked } from './agents/biological-state.ts';
// PHOTO EVIDENCE (2026-09-23): central capture tool routes + decision link-back.
import { handlePhotoAction } from './photo/photo-routes.ts';
import { recordDecisionForDiagnosis } from './photo/perception-engine.ts';
import { getRuntimeTraceCollector, resetRuntimeTraceCollector } from './runtime/runtime-trace-collector.ts';
import { ensureObservationSelectorContract, attemptDbClarificationRescue } from './runtime/observation-selector-contract.ts';
import { getSessionSSOT } from './runtime/session-ssot.ts';
import { selectSchedulePosition, type SchedulePosition } from './decision/context-rule-selector.ts';
import { loadFieldWaterCheck } from './decision/field-water-check.ts';


// CANONICAL ADVISORY: Build structured advisory JSON for frontend rendering
import { buildCanonicalAdvisory, buildMultiRuleAdvisory } from './agents/canonical-advisory-schema.ts';
import { extractRichRuleData, buildDeterministicResponse, hasAdequateRuleContent, collectSecondaryRuleBlocks, renderSecondaryRuleBlocksPlain, buildOrganicTailBlock } from './agents/deterministic-response-builder.ts';
import type { WeatherContext, CropContext } from './agents/deterministic-response-builder.ts';
// FIX A (2026-08-16): brain-only text filter (diagnosis/differential/knowledge).
import { farmerSafeActionText, oneLine } from './utils/farmer-text-filter.ts';

// PHASE 5: Import LLM Response Formatter for natural language generation
import { formatRecommendationsWithLLM, sanitizeFarmerResponse } from './agents/llm-response-formatter.ts';
import type { LLMFormatterInput, LLMFormatterOutput } from './agents/llm-response-formatter.ts';

// Legacy helpers removed - dead code cleanup

// NOTE: General chat is handled by a separate edge function (`ai-general-chat`).
// This function is now strictly the symbolic-decision-brain endpoint.

// CRITICAL FIX: Import translation functions for farmer-friendly product names
import { 
  getProductName, 
  getActionTranslation, 
  getMethodTranslation,
  getUrgencyTranslation
} from './agents/communication-translation-dictionary.ts';

// PRODUCT MAPPING: Ingredient → Market Product brand names
import {
  lookupMarketProductsMemoized,
  formatMarketProducts,
  type MarketProductMemo,
} from './agents/market-product-lookup.ts';

// SYMBOLIC BRAIN: Import validation from decision representation
import { validateLLMOutputIntegrity } from './agents/decision-representation.ts';

// PHASE 11: Import Unified Decision Gate (P1-4 fix - single gate)
import { 
  evaluateUnifiedGate,
  applySuppressionGuard,
  type UnifiedGateInput
} from './decision/unified-decision-gate.ts';
import {
  ResponseMode,
  GateStatus,
  GateAction
} from './decision/authority-types.ts';
import {
  generateObservationOnlyResponse
} from './decision/prescription-gate-enforcer.ts';
import {
  generateDiagnosticEscalationResponse,
  type DiagnosticEscalationInput
} from './decision/diagnostic-escalation-generator.ts';

// PHASE 11.1: Context Authority Reconciliation
import { 
  resolveFinalRenderContext,
  type CropContextAuthority
} from './decision/context-authority.ts';


// PHASE F: Cold-start self-check — asserts gates and SSOT are wired
import { runPipelineSelfCheck } from './decision/pipeline-self-check.ts';


const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-tenant-id, x-farmer-id, x-session-token, x-client-domain, if-none-match, origin, cache-control, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
  'Access-Control-Max-Age': '86400',
};

// REQUEST DEDUPLICATION GUARD

interface InFlightRequest {
  promise: Promise<Response>;
  expiresAt: number;
}

const inFlightRequests = new Map<string, InFlightRequest>();
const DEDUP_WINDOW_MS = 5000; // 5-second dedup window

function getDedupeKey(farmerId: string, message: string): string {
  // Hash based on farmer + first 100 chars of message (covers double-tap)
  const msgSnippet = (message || '').substring(0, 100).trim().toLowerCase();
  return `${farmerId}:${msgSnippet}`;
}

function cleanExpiredInflight(): void {
  const now = Date.now();
  for (const [key, entry] of inFlightRequests) {
    if (now > entry.expiresAt) inFlightRequests.delete(key);
  }
}

// PRODUCTION FIX: Rich Application Details Builder
function buildRichApplicationDetails(source: any, productName: string | null, productType: string | null): Record<string, any> {
  return {
    // Identity
    product_name: productName,
    product_type: productType,
    rule_id: source.rule_id,
    
    // Narrative
    action_text: source.action_text || null,
    reason_text: source.reason_text || null,
    knowledge_text: source.knowledge_text || null,
    i18n_key: source.i18n_key || null,
    decision_trace_template: source.decision_trace_template || null,
    cause: source.cause || null,
    
    // Product & Dosage
    active_ingredient: source.active_ingredient || null,
    dosage_per_acre: source.dosage_per_acre || null,
    water_volume_per_acre: source.water_volume_per_acre || null,
    application_method: source.application_method || null,
    target_pest_stage: source.target_pest_stage || null,
    chemical_class: source.chemical_class || null,
    mode_of_action: source.mode_of_action || null,
    resistance_group: source.resistance_group || null,
    treatment_type: source.treatment_type || null,
    
    // Safety
    phi_days: source.phi_days || null,
    reentry_interval_hours: source.reentry_interval_hours || null,
    bee_toxicity: source.bee_toxicity || null,
    aquatic_toxicity: source.aquatic_toxicity || null,
    farmer_safety_level: source.farmer_safety_level || null,
    regulatory_status: source.regulatory_status || null,
    
    // IPM / Organic
    organic_alternative: source.organic_alternative || null,
    biological_group: source.biological_group || null,
    ipm_level: source.ipm_level || null,
    
    // Cost
    material_cost_per_acre_min: source.material_cost_per_acre_min || null,
    material_cost_per_acre_max: source.material_cost_per_acre_max || null,
    labor_cost_per_acre_min: source.labor_cost_per_acre_min || null,
    labor_cost_per_acre_max: source.labor_cost_per_acre_max || null,
    labor_hours_per_acre: source.labor_hours_per_acre || null,
    equipment_required: source.equipment_required || null,
    equipment_cost_per_acre: source.equipment_cost_per_acre || null,
    total_cost_estimated: source.total_cost_estimated || null,
    
    // ROI
    roi_yield_gain_pct: source.roi_yield_gain_pct || null,
    roi_cost_saved_min: source.roi_cost_saved_min || null,
    roi_cost_saved_max: source.roi_cost_saved_max || null,
    roi_net_score: source.roi_net_score || null,
    roi_confidence: source.roi_confidence || null,
    
    // Monitoring
    success_indicators: source.success_indicators || null,
    failure_indicators: source.failure_indicators || null,
    
    // Environmental
    min_temperature: source.min_temperature || null,
    max_temperature: source.max_temperature || null,
    max_wind_speed: source.max_wind_speed || null,
    rain_delay_hours: source.rain_delay_hours || null,
    weather_dependency: source.weather_dependency || null,
    
    // Scientific Reference
    scientific_source: source.scientific_source || null,
    scientific_basis: source.scientific_basis || null,
    icar_package_ref: source.icar_package_ref || null,
    university_source: source.university_source || null,
    
    // Metadata
    risk_level: source.risk_level || null,
    response_severity: source.response_severity || null,
    data_authority_rank: source.data_authority_rank || null,
  };
}

// FIX-1 P0-1 (restored 2026-08-14): per-request orchestrator instance.
// The orchestrator stashes per-turn state on `this` (__conversationState,
// __graphRuntimeState, __embeddedConfirmed*, __lockedStageCtx,
// __canonicalContextForExit, __observationCandidateCodes, ...) across many
// await boundaries. A module-level singleton lets concurrent farmer requests
// interleave and overwrite each other's state (cross-farmer/tenant
// contamination). NEVER reintroduce a shared instance.
function getOrchestrator(): AIAgentOrchestrator {
  return new AIAgentOrchestrator();
}


// Generate unique trace_id for request tracing
function generateTraceId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `trace_${timestamp}_${random}`;
}

function isSchemaColumnError(error: any): boolean {
  const message = String(error?.message || error?.details || '').toLowerCase();
  return error?.code === 'PGRST204'
    || error?.code === '42703'
    || message.includes('column') && (message.includes('schema cache') || message.includes('does not exist') || message.includes('not found'));
}

function normalizeTraceConfidence(raw: any): number | null {
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  const scaled = n > 1 && n <= 100 ? n / 100 : n;
  return Math.max(0, Math.min(1, scaled));
}

async function persistRuntimeTraceSafetyNet(params: {
  supabase: any;
  traceLabel: string;
  tenantId: string;
  farmerId: string;
  landId?: string | null;
  sessionId?: string | null;
  farmerMessage: string;
  detectedLanguage: string;
  startTime: number;
  responseType?: string | null;
  responseSource?: string | null;
  brainExecutionMode?: string | null;
  knowledgeProvider?: string | null;
  authorityStatus?: string | null;
  finalResolutionType?: string | null;
  inferredIntent?: string | null;
  agentsUsed?: string[];
  cropCode?: string | null;
  growthStage?: string | null;
}): Promise<string | null> {
  try {
    const _rtc = getRuntimeTraceCollector();
    if (!_rtc) return null;
    if (!params.supabase) {
      console.warn(`⚠️ [SafetyNet] No Supabase client available; trace=${_rtc.header.trace_id}`);
      return null;
    }

    const _persistedId = _rtc.persistedDecisionId || await _rtc.persistDecisionLog(params.supabase, {
      tenant_id: params.tenantId,
      farmer_id: params.farmerId,
      land_id: params.landId ?? null,
      farmer_message: params.farmerMessage,
      processing_time_ms: Date.now() - params.startTime,
    });

    if (!_persistedId) {
      console.warn(`⚠️ [SafetyNet] persistDecisionLog returned null (tenant=${params.tenantId ?? 'NULL'}) trace=${_rtc.header.trace_id}`);
      return null;
    }

    const _auditPatch = {
      symbolic_decision_id: _persistedId,
      execution_id: _rtc.header.execution_id,
      pipeline_version: _rtc.header.pipeline_version,
      graph_version: _rtc.header.graph_version,
      runtime_version: _rtc.header.runtime_version,
    };

    let { data: _auditRows, error: _auditUpdateError } = await params.supabase
      .from('ai_chat_audit_logs')
      .update(_auditPatch)
      .eq('trace_id', _rtc.header.trace_id)
      .select('id');

    if (_auditUpdateError && isSchemaColumnError(_auditUpdateError)) {
      const _retryStamp = await params.supabase
        .from('ai_chat_audit_logs')
        .update({ symbolic_decision_id: _persistedId })
        .eq('trace_id', _rtc.header.trace_id)
        .select('id');
      _auditRows = _retryStamp.data;
      _auditUpdateError = _retryStamp.error;
    }

    if (_auditUpdateError) {
      console.warn(`⚠️ [SafetyNet] ai_chat_audit_logs stamp failed (${_auditUpdateError.code}): ${_auditUpdateError.message}`);
    }

    if (_auditUpdateError || !_auditRows || _auditRows.length === 0) {
      const _safeLang = ['mr', 'hi', 'en'].includes(params.detectedLanguage) ? params.detectedLanguage : 'en';
      // 2026-12-04: ai_chat_audit_logs.response_source accepts only four values (DB check constraint).
      // Sources such as KNOWLEDGE_PLANE were written raw here and the whole audit row was rejected.
      // Same mapping as normalizeAuditResponseSource in agents/audit-logger.ts.
      const _rawSource = String(params.responseSource || '').toUpperCase();
      const _safeSource: 'SYMBOLIC_TEMPLATE' | 'LLM_FORMATTED' | 'CLARIFICATION' | 'ERROR' =
        !_rawSource
          ? (params.responseType === 'CLARIFICATION_QUESTION' || params.responseType === 'clarification' ? 'CLARIFICATION' : 'SYMBOLIC_TEMPLATE')
          : _rawSource === 'LLM_FORMATTED' ? 'LLM_FORMATTED'
          : _rawSource.includes('CLARIF') ? 'CLARIFICATION'
          : (_rawSource.includes('ERROR') || _rawSource.includes('FAILED')) ? 'ERROR'
          : 'SYMBOLIC_TEMPLATE';
      const _auditInsertData: Record<string, any> = {
        turn_id: `runtime_trace_${_rtc.header.execution_id}`,
        session_id: params.sessionId || `runtime_trace_${_rtc.header.execution_id}`,
        farmer_id: params.farmerId,
        tenant_id: params.tenantId,
        trace_id: _rtc.header.trace_id,
        farmer_message: params.farmerMessage,
        detected_language: _safeLang,
        intent_label: _rtc.context?.intent?.code ?? params.responseType ?? null,
        // FIX 3 (2026-08-29): was hardcoded [] — read the collector snapshot.
        observations: Array.isArray((_rtc as any).observations?.confirmed)
          ? (_rtc as any).observations.confirmed
          : [],
        nlu_confidence: normalizeTraceConfidence(_rtc.context?.intent?.confidence),
        locked_intent: _rtc.context?.intent?.code ?? null,
        allowed_scopes: [],
        forbidden_actions: [],
        // symbolic_decision_id set via ..._auditPatch below (duplicate removed to avoid TS2783)
        // FIX 3 (2026-08-29): was hardcoded [] — read the collector snapshot.
        rules_fired: Array.isArray((_rtc as any).rules?.applied)
          ? (_rtc as any).rules.applied.map((r: any) => (typeof r === 'string' ? r : (r?.rule_id ?? String(r)))).filter(Boolean)
          : [],
        actions_returned: [],
        actions_filtered_out: [],
        validation_passed: true,
        validation_errors: [],
        response_source: _safeSource,
        response_language_match: true,
        processing_time_ms: Date.now() - params.startTime,
        agents_used: params.agentsUsed ?? [],
        land_id: params.landId ?? null,
        // 2026-12-22: crop and stage come from the turn's frozen canonical context first (the same values
        // persistDecisionLog writes to ai_decision_log.input_data); the caller's land label is the fallback.
        crop_code: (String(_rtc.context?.canonical?.crop_code ?? _rtc.context?.crop ?? '').trim().toLowerCase() || null) ?? params.cropCode ?? null,
        growth_stage: (String(_rtc.context?.canonical?.growth_stage ?? _rtc.context?.stage ?? '').trim().toLowerCase() || null) ?? params.growthStage ?? null,
        // Only response_source is a physical audit column today; the richer
        // Knowledge Plane fields live in ai_chat_messages.metadata until a
        // schema migration is explicitly approved.
        ..._auditPatch,
      };
      let { error: _auditInsertError } = await params.supabase.from('ai_chat_audit_logs').insert(_auditInsertData);
      if (_auditInsertError && isSchemaColumnError(_auditInsertError)) {
        delete _auditInsertData.execution_id;
        delete _auditInsertData.pipeline_version;
        delete _auditInsertData.graph_version;
        delete _auditInsertData.runtime_version;
        const _retry = await params.supabase.from('ai_chat_audit_logs').insert(_auditInsertData);
        _auditInsertError = _retry.error;
      }
      if (_auditInsertError) {
        console.warn(`⚠️ [SafetyNet] ai_chat_audit_logs insert failed (${_auditInsertError.code}): ${_auditInsertError.message}`);
      }
    }

    console.log(`✅ [SafetyNet] ${params.traceLabel} persisted decision_id=${_persistedId} trace=${_rtc.header.trace_id}`);
    return _persistedId;
  } catch (_e: any) {
    console.warn(`⚠️ [SafetyNet] RuntimeTrace safety-net crashed: ${_e?.message || _e}`);
    return null;
  }
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  // PHASE F: Cold-start self-check (memoized — runs once per cold start).
  try {
    const sb = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );
    await runPipelineSelfCheck({ supabase: sb });
  } catch (e) {
    console.error('[PIPELINE_SELF_CHECK] threw', e instanceof Error ? e.message : e);
  }


  const startTime = Date.now();
  const traceId = generateTraceId();
  let dedupeKey: string | null = null;
  let currentSessionIdForError: string | null = null;
  
  console.log(`\n🔍 [${traceId}] ═══════════════════════════════════════════════════`);
  console.log(`🔍 [${traceId}] REQUEST START`);
  // R6 — turn boundary marker (paired with [TURN_END]) for log-replay audits.
  console.log(`[TURN_START] trace=${traceId} at=${new Date().toISOString()}`);


  try {
    // Parse request body
    const rawBody = await req.text();
    
    if (!rawBody || !rawBody.trim()) {
      return new Response(
        JSON.stringify({
          error: 'Missing request body',
          details: 'Expected JSON body but received an empty payload',
          timestamp: new Date().toISOString(),
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      );
    }

    let requestBody: any;
    try {
      requestBody = JSON.parse(rawBody);
    } catch (e) {
      return new Response(
        JSON.stringify({
          error: 'Invalid JSON body',
          details: e instanceof Error ? e.message : 'Invalid JSON',
          timestamp: new Date().toISOString(),
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      );
    }

    const {
      messages = [],
      landId,
      sessionId,
      // 2026-09-23: photos arrive only as a completed diagnosis from the
      // diagnose_photo route; raw image URLs are no longer analysed here.
      photoDiagnosisId = null,
      language = 'en',
      metadata = {},
      action
    } = requestBody;

    // Handle training data collection action (legacy support)
    if (action === 'collect_training_data') {
      return await handleTrainingDataCollection(requestBody);
    }

    // PHASE 5 SECURITY GUARD: JWT + tenant + farmer-spoof check (one call)
    const guard = await guardTenantAccess(req);
    if (guard instanceof Response) return guard;

    // metadata.* overrides are still honored, but only after the guard has
    const finalTenantId = metadata.tenantId || guard.tenantId;
    const finalFarmerId = metadata.farmerId || guard.farmerId;

    if (
      !guard.isServiceRole &&
      (finalTenantId !== guard.tenantId || finalFarmerId !== guard.farmerId)
    ) {
      console.error('🚨 [Security] metadata.* override mismatch with guarded identity');
      return new Response(
        JSON.stringify({
          error: 'Forbidden',
          details: 'metadata.tenantId / metadata.farmerId must match authenticated identity',
          code: 'METADATA_IDENTITY_MISMATCH',
        }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const supabase = guard.supabase;
    console.log('✅ [Security] Phase-5 guard passed for farmer:', finalFarmerId);

    // RATE LIMITING
    const rateLimitKey = `${finalTenantId}:${finalFarmerId}`;
    const rateLimit = await checkRateLimit(rateLimitKey, 'ai-agriculture-chat', { maxRequests: 20, windowMs: 60000 });
    
    if (!rateLimit.allowed) {
      return new Response(
        JSON.stringify({ 
          error: 'Rate limit exceeded. Please try again later.',
          resetTime: new Date(rateLimit.resetTime).toISOString()
        }),
        { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // PHOTO EVIDENCE ROUTES (2026-09-23): register a photo / run perception.
    // Identity comes from the guard above; the service-role client does the writes.
    if (action === 'photo_capture_policy' || action === 'photo_begin_upload' || action === 'diagnose_photo') {
      return await handlePhotoAction(
        action,
        requestBody,
        { supabase, farmerId: finalFarmerId, tenantId: finalTenantId, isServiceRole: !!guard.isServiceRole },
        corsHeaders,
      );
    }

    // REQUEST DEDUPLICATION: Prevent double-tap duplicate processing
    cleanExpiredInflight();
    const lastMessage = messages.length > 0 ? (messages[messages.length - 1]?.content || '') : '';
    dedupeKey = getDedupeKey(finalFarmerId, photoDiagnosisId ? `${lastMessage}::photo:${photoDiagnosisId}` : lastMessage);
    
    if (inFlightRequests.has(dedupeKey)) {
      console.log(`🔁 [${traceId}] DEDUP: Duplicate request blocked for farmer=${finalFarmerId}`);
      return new Response(
        JSON.stringify({ 
          error: 'Duplicate request in progress',
          details: 'Your previous identical request is still being processed. Please wait.',
          trace_id: traceId
        }),
        { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    
    // Mark this request as in-flight
    inFlightRequests.set(dedupeKey, { promise: Promise.resolve(new Response()), expiresAt: Date.now() + DEDUP_WINDOW_MS });

    // SUBSCRIPTION QUOTA — atomic 20-per-day check (IST-aware via DB function)
    try {
      const { data: quotaResult, error: quotaErr } = await supabase.rpc('check_farmer_quota', {
        _farmer: finalFarmerId,
        _feature: 'ai_chat',
        _delta: 1,
        _tokens: 0,
        _commit: true,
      });
      if (quotaErr) {
        console.warn(`⚠️ [Quota] RPC error (allow-on-error):`, quotaErr.message);
      } else if (quotaResult && (quotaResult as any).allowed === false) {
        const reason = (quotaResult as any).reason || 'quota_exceeded';
        const status = reason === 'feature_disabled' ? 403 : 402;
        inFlightRequests.delete(dedupeKey);
        return new Response(
          JSON.stringify({
            error: 'subscription_quota',
            code: reason,
            quota: (quotaResult as any).quota,
            used: (quotaResult as any).used,
            remaining: (quotaResult as any).remaining,
            resets_at: (quotaResult as any).period,
          }),
          { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
    } catch (e) {
      console.warn('⚠️ [Quota] guard threw, allowing request:', (e as Error).message);
    }

    // CRITICAL: Enforce sessionId ↔ landId binding to prevent cross-land contamination
    let currentSessionId = sessionId;
    const requestedLandId = landId || null;
    
    if (currentSessionId) {
      // P0-A CRITICAL: VALIDATE sessionId belongs to this landId
      const { data: sessionCheck } = await supabase
        .from('ai_chat_sessions')
        .select('id, land_id, farmer_id, tenant_id')
        .eq('id', currentSessionId)
        .single();
      
      // Security: Also validate farmer/tenant ownership
      const isValidOwner = sessionCheck?.farmer_id === finalFarmerId && sessionCheck?.tenant_id === finalTenantId;
      const isLandMatch = sessionCheck?.land_id === requestedLandId;
      
      if (!sessionCheck || !isValidOwner || !isLandMatch) {
        console.warn(`⚠️ [Session] P0-A: Session-Land MISMATCH detected!`);
        console.warn(`   Provided sessionId: ${currentSessionId}`);
        console.warn(`   Session land_id: ${sessionCheck?.land_id}, Request land_id: ${requestedLandId}`);
        console.warn(`   Valid owner: ${isValidOwner}, Land match: ${isLandMatch}`);
        console.warn(`   → REJECTING sessionId, will find/create correct session for this land`);
        
        // REJECT the provided sessionId - set to null to trigger correct session lookup
        currentSessionId = null;
      } else {
        console.log(`✅ [Session] P0-A: SessionId validated - land_id=${requestedLandId}, farmer_id=${finalFarmerId}`);
      }
    }
    
    if (!currentSessionId) {
      // Find or create session FOR THIS SPECIFIC LAND
      let existingSessionQuery = supabase
        .from('ai_chat_sessions')
        .select('id')
        .eq('farmer_id', finalFarmerId)
        .eq('tenant_id', finalTenantId)
        .eq('is_active', true)
        .order('updated_at', { ascending: false })
        .limit(1);
      
      if (requestedLandId) {
        existingSessionQuery = existingSessionQuery.eq('land_id', requestedLandId);
      } else {
        existingSessionQuery = existingSessionQuery.is('land_id', null);
      }
      
      const { data: existingSession } = await existingSessionQuery.maybeSingle();
      
      if (existingSession) {
        // Reuse existing session FOR THIS LAND
        currentSessionId = existingSession.id;
        console.log(`📝 [Session] Reusing existing session for land ${requestedLandId}:`, currentSessionId);
      } else {
        // Create new session only if none exists for this land
        const { data: newSession, error: sessionError } = await supabase
          .from('ai_chat_sessions')
          .insert({
            tenant_id: finalTenantId,
            farmer_id: finalFarmerId,
            land_id: requestedLandId,
            session_type: requestedLandId ? 'land_specific' : 'general',
            is_active: true,
            metadata: { language, source: 'orchestrator_v1' }
          })
          .select('id')
          .single();

        if (sessionError || !newSession) {
          console.error('Failed to create session:', sessionError);
          return new Response(
            JSON.stringify({ error: 'Failed to create chat session' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        
        currentSessionId = newSession.id;
        console.log(`📝 [Session] New session created for land ${requestedLandId}:`, currentSessionId);
      }
    }

    // FETCH SESSION STATE + CONVERSATION HISTORY - CRITICAL for context continuity
    let sessionState: {
      decision_state?: string;
      last_pest?: string;
      last_crop?: string;
      last_disease?: string;
      pending_user_action?: boolean;
      turn_count?: number;
      recommendations_count?: number;
      // CRITICAL FIX 1: Add pending clarification options for option selection
      pending_clarification_options?: string[];
      // SYMBOLIC IDENTITY: per-index observation_code captured at clarification render time
      pending_clarification_observation_keys?: string[];
      // STRUCTURED SSOT: full option records preserving canonical observation_key
      pending_clarification_options_structured?: Array<{
        label: string;
        value: string;
        observation_key: string;
        observation_id?: string;
        observation_code?: string;
        hypothesis_id?: string;
        hypothesis_condition_id?: string;
        graph_version?: string;
        source?: string;
        diagnostic_power?: string;
      }>;
      // FIX 1 (2026-08-17): persisted SessionSSOT so the TAP turn inherits
      // intent_code / crop / stage / das instead of fail-closing.
      session_ssot?: Record<string, unknown> | null;
      // P0-3 FIX: Add lockedCropContext for multi-turn context continuity
      lockedCropContext?: {
        crop_name?: string;
        growth_stage?: string;
        days_since_sowing?: number;
      };
      // PART 10: SESSION CONTINUITY — problems_discussed tracking
      problems_discussed?: Array<{
        problem_code: string;      // e.g., 'STEM_DAMAGE', 'GROWTH_ANOMALY', 'PEST_BORER'
        turn_number: number;
        timestamp: string;
        diagnosis?: string;        // e.g., 'SHOOT_BORER', 'NITROGEN_DEFICIENCY'
        intent_code?: string;
      }>;
      last_query_hash?: string;    // For repeat-concern detection
      last_query_timestamp?: string;
    } | null = null;
    
    // CRITICAL FIX: Fetch previous messages from DB for conversation continuity
    let conversationHistory: Array<{ role: string; content: string }> = [];
    
    if (currentSessionId) {
      // Fetch session metadata - land_id already validated in P0-A above
      const { data: existingSession } = await supabase
        .from('ai_chat_sessions')
        .select('metadata, land_id')
        .eq('id', currentSessionId)
        .single();
      
      // P0-A ENFORCEMENT: Session is ALREADY validated to match this land
      if (existingSession?.metadata?.decision_tracking) {
        sessionState = existingSession.metadata.decision_tracking;

        // 2026-12-26 — EVIDENCE LEDGER AGE. Signs the farmer confirmed are remembered for one problem on one
        // land in one chat. When the farmer comes back to that chat after more than
        // system_config.evidence_ledger_reconfirm_days days (3 when the row is absent), the crop may have
        // changed, so the remembered signs and the "already asked" list are dropped and the brain asks again.
        try {
          const _led: any = sessionState as any;
          const _ledgerAt = Date.parse(String(_led?.timestamp ?? ''));
          const _ledgerSize =
            (Array.isArray(_led?.confirmed_observation_keys) ? _led.confirmed_observation_keys.length : 0) +
            (Array.isArray(_led?.asked_observation_keys) ? _led.asked_observation_keys.length : 0);
          if (_ledgerSize > 0 && Number.isFinite(_ledgerAt)) {
            const { preloadSystemConfig, getConfigNumber } = await import('./utils/db-ssot/system-config-cache.ts');
            await preloadSystemConfig(supabase);
            const _reconfirmDays = getConfigNumber('evidence_ledger_reconfirm_days', 3);
            const _ageDays = (Date.now() - _ledgerAt) / 86_400_000;
            if (_reconfirmDays > 0 && _ageDays > _reconfirmDays) {
              console.log(
                `[EVIDENCE_LEDGER_AGED] session=${currentSessionId} age_days=${_ageDays.toFixed(1)} ` +
                `limit_days=${_reconfirmDays} dropped=${_ledgerSize}`,
              );
              _led.confirmed_observation_keys = [];
              _led.asked_observation_keys = [];
              _led.denied_observation_keys = [];
              _led.clarification_round_counter = 0;
            }
          }
        } catch (_ledErr) {
          console.warn(`[EVIDENCE_LEDGER_AGED] check skipped: ${(_ledErr as Error).message}`);
        }
        
        // CRITICAL FIX: Session Isolation - Clear pending options for GENERAL queries
        const isGeneralSession = !requestedLandId;
        const sessionHasLand = existingSession.land_id !== null;
        
        if (isGeneralSession && (sessionState?.pending_clarification_options?.length ?? 0) > 0) {
          console.log(`🔒 [Session] ISOLATION: Clearing ${sessionState?.pending_clarification_options?.length} pending options for General session`);
          if (sessionState) sessionState.pending_clarification_options = [];
          if (sessionState) sessionState.pending_clarification_observation_keys = [];
          if (sessionState) sessionState.pending_clarification_options_structured = [];
        }
        
        // Also clear land-specific context for general sessions
        if (isGeneralSession) {
          if (sessionState?.last_pest || sessionState?.last_disease || sessionState?.last_crop) {
            console.log(`🔒 [Session] ISOLATION: Clearing land context (pest/disease/crop) for General session`);
            sessionState.last_pest = undefined;
            sessionState.last_disease = undefined;
            sessionState.last_crop = undefined;
          }
        }
        
        // CRITICAL FIX: Auto-reset stuck session state
        const pendingCount = sessionState?.pending_clarification_options?.length || 0;
        if (sessionState?.decision_state === 'awaiting_clarification' && pendingCount === 0) {
          console.log(`🔓 [Session] AUTO-RESET: decision_state was 'awaiting_clarification' with 0 pending options → resetting to 'idle'`);
          sessionState.decision_state = 'idle';
        }
        
        console.log(`📋 [Session] State loaded (P0-A validated, land=${requestedLandId}, isGeneral=${isGeneralSession}):`, {
          decision_state: sessionState?.decision_state,
          last_pest: sessionState?.last_pest,
          last_crop: sessionState?.last_crop,
          pending_action: sessionState?.pending_user_action,
          pending_options: pendingCount,
          turn: sessionState?.turn_count
        });
        console.log(`🧭 [CANONICAL_CONTEXT_TRACE] ═══ NEXT-TURN LOADED STATE ═══`);
        console.log(`   session_id:                 ${currentSessionId}`);
        console.log(`   loaded_locked_context:      ${JSON.stringify(sessionState?.lockedCropContext)}`);
        console.log(`   loaded_pending_options:     ${sessionState?.pending_clarification_options?.length || 0}`);
        console.log(`   loaded_pending_obs_keys:    ${JSON.stringify(sessionState?.pending_clarification_observation_keys)}`);
        console.log(`   loaded_decision_state:      ${sessionState?.decision_state}`);
        console.log(`   ═══════════════════════════════════════════`);
      }
      
      // P0-A: Fetch messages ONLY from this validated session (land-isolated by design)
      const { data: previousMessages, error: historyError } = await supabase
        .from('ai_chat_messages')
        .select('role, content')
        .eq('session_id', currentSessionId)
        .order('created_at', { ascending: false })
        .limit(6);
      
      if (!historyError && previousMessages && previousMessages.length > 0) {
        // Reverse to get chronological order and format
        conversationHistory = previousMessages
          .reverse()
          .map(m => ({ role: m.role, content: m.content }));
        
        console.log(`📜 [Session] Loaded ${conversationHistory.length} messages (P0-A land-isolated)`);
      }
    }

    // EXTRACT USER MESSAGE - WITH SAFETY GUARD
    const lastUserMessage = messages[messages.length - 1];
    const rawMessageContent = typeof lastUserMessage === 'string' 
      ? lastUserMessage 
      : lastUserMessage?.content;
    
    // SAFETY: Normalize to empty string, not undefined
    const userMessageContent = typeof rawMessageContent === 'string' ? rawMessageContent : '';

    // Only reject if truly empty AND no photo diagnosis provided
    if (!userMessageContent.trim() && !photoDiagnosisId) {
      return new Response(
        JSON.stringify({ error: 'Empty message provided or no image' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // NOTE: General-chat requests are routed to the separate `ai-general-chat`
    // edge function by the client. This function is symbolic-brain only.



    // LANGUAGE DETECTION & CONSISTENCY CHECK
    const canonicalLanguage = detectLanguage(userMessageContent, language);
    const detectedLanguage = canonicalLanguage;

    // ui_translations is the SSOT for all farmer-facing chrome copy below.
    try { await loadUiTranslations(supabase); } catch (_e) { /* seed fallback */ }

    // ─────────────────────────────────────────────────────────────────────
    // FARMING-MODE CHIP / SHEET TAP (land-scoped, 2026-08-15).
    // The badge sheet sends the mode i18n key; we persist on land_crops
    // (tenant + land scoped) and confirm once. One code path for the sheet
    // and for the voice/text PREFERENCE_UPDATE confirmation chip.
    // ─────────────────────────────────────────────────────────────────────
    {
      // FIX 1: chips arrive as LABEL text (any language), not as the i18n key.
      // Prefer an explicit value when the client sends one, else resolve by label.
      const explicitValue = typeof (requestBody as any)?.selected_value === 'string'
        ? (requestBody as any).selected_value
        : (typeof (lastUserMessage as any)?.selected_value === 'string'
          ? (lastUserMessage as any).selected_value
          : '');
      const tappedMode = resolveTappedFarmingMode(explicitValue || userMessageContent, detectedLanguage);
      // FIX C: when the client omits land_id, resolve the farmer's active land
      // instead of silently dropping the write.
      let modeLandId: string | null = landId ?? null;
      if (tappedMode && !modeLandId) {
        try {
          const { data: _al } = await supabase
            .from('lands')
            .select('id, updated_at')
            .eq('farmer_id', finalFarmerId)
            .eq('tenant_id', finalTenantId)
            .order('updated_at', { ascending: false })
            .limit(1);
          modeLandId = _al?.[0]?.id ?? null;
          if (modeLandId) console.log(`🌿 [FARMING_MODE] resolved active land=${modeLandId}`);
        } catch (e) {
          console.warn('[FARMING_MODE] land resolve failed:', (e as Error).message);
        }
      }
      if (tappedMode && !modeLandId) {
        console.log('[FARMING_MODE_SKIPPED reason=no_land]');
      }
      if (tappedMode && modeLandId) {
        // SSOT = active crop_schedules row for this land+tenant; land_crops mirrored.
        const _w = await writeFarmingMode(supabase, modeLandId, finalTenantId, tappedMode as any);
        console.log(
          `🌿 [FARMING_MODE_SET] land=${modeLandId} mode=${tappedMode} ` +
          `via=${explicitValue ? 'value' : 'label'} schedule=${_w.scheduleWritten} mirror=${_w.mirrorWritten}`,
        );

        return new Response(
          JSON.stringify({
            response: getUiString('preference.saved_land_confirm', detectedLanguage),
            sessionId: currentSessionId,
            metadata: {
              trace_id: traceId,
              orchestrator_type: 'PREFERENCE_SAVED',
              farming_mode: tappedMode,
              farming_mode_label: getUiString(modeLabelKey(tappedMode), detectedLanguage),
            },
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // ─────────────────────────────────────────────────────────────────────
    // ORGANIC-PREFERENCE CHIP TAP (FIX 1.3) — non-agronomic, answered here.
    // The chip sends the i18n key as the message value; we persist the choice
    // on the farmer row (tenant-safe by farmer UUID) and confirm once.
    // ─────────────────────────────────────────────────────────────────────
    {
      const tapped = resolveTappedPreference(userMessageContent, detectedLanguage);
      if (tapped) {
        try {
          await supabase
            .from('farmers')
            .update({ farming_preference: tapped })
            .eq('id', finalFarmerId)
            .eq('tenant_id', finalTenantId);
          console.log(`🌿 [PREFERENCE_SAVED] farmer=${finalFarmerId} farming_preference=${tapped}`);
        } catch (prefErr) {
          console.warn('[PREFERENCE] persist failed:', (prefErr as Error).message);
        }
        try { await initializeTranslationCache(supabase); } catch (_e) { /* seed fallback still works */ }
        return new Response(
          JSON.stringify({
            response: getUiString('preference.saved_confirm', detectedLanguage),
            sessionId: currentSessionId,
            metadata: {
              trace_id: traceId,
              orchestrator_type: 'PREFERENCE_SAVED',
              farming_preference: tapped,
            },
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }



    // PHASE Y HARD GUARANTEE: initialize trace collector before any symbolic
    try {
      const earlyRuntimeTrace = resetRuntimeTraceCollector({
        trace_id: traceId,
        execution_mode: photoDiagnosisId ? 'live-vision' : 'live',
        started_at_ms: startTime,
      });
      earlyRuntimeTrace.setContext({
        tenant_id: finalTenantId,
        farmer_id: finalFarmerId,
        land_id: landId ?? null,
        language: detectedLanguage,
        intent: { code: 'PENDING_ORCHESTRATOR', confidence: null },
      });
    } catch (_traceInitErr) {
      console.warn(`[${traceId}] RuntimeTrace early init failed`, _traceInitErr);
    }
    
    // BUG-4 FIX: DEPRECATED - normalizeToEnglish only had ~23 hardcoded mappings,
    const preprocessedContent = userMessageContent;
    
    console.log(`🌐 [${traceId}] Language Pipeline:`, {
      raw_input_language: detectedLanguage,
      has_devanagari: /[\u0900-\u097F]/.test(userMessageContent),
      preprocessed_to_english: preprocessedContent.substring(0, 50),
      output_language_target: detectedLanguage
    });
    
    // SESSION CONTEXT INJECTION - Add previous recommendation context
    let contextPrefix = '';
    if (sessionState?.pending_user_action && sessionState?.decision_state === 'recommendations_given') {
      // Build context about previous recommendations
      const contextParts: string[] = [];
      if (sessionState.last_pest) contextParts.push(`pest: ${sessionState.last_pest}`);
      if (sessionState.last_disease) contextParts.push(`disease: ${sessionState.last_disease}`);
      if (sessionState.last_crop) contextParts.push(`crop: ${sessionState.last_crop}`);
      
      contextPrefix = `[PREVIOUS_RECOMMENDATIONS: ${contextParts.join(', ')} | COUNT: ${sessionState.recommendations_count || 0}] `;
      console.log(`🔗 [Session] Injecting context for follow-up:`, contextPrefix);
    }

    // Safe preview helper for logging
    const safePreview = (text: string, len = 50) => 
      typeof text === 'string' && text.length > 0 
        ? (text.length > len ? text.substring(0, len) + '...' : text) 
        : '[NO_TEXT]';
    
    console.log(`🚀 [${traceId}] Processing message:`, {
      sessionId: currentSessionId,
      farmerId: finalFarmerId,
      language: detectedLanguage,
      hasImage: !!photoDiagnosisId,
      hasText: userMessageContent.trim().length > 0,
      messagePreview: safePreview(userMessageContent)
    });

    // PROACTIVE-ALERT NARRATION SHORT-CIRCUIT (v1)
    const proactiveAlert = metadata?.proactiveAlert;
    const isFirstTurnFromAlert =
      !!proactiveAlert &&
      conversationHistory.length === 0 && // truly first turn in this session
      !!(proactiveAlert.action_text_en || proactiveAlert.action_text_hi || proactiveAlert.action_text_mr);

    if (isFirstTurnFromAlert) {
      console.log(`🔔 [${traceId}] PROACTIVE_ALERT_NARRATION: Bypassing orchestrator for first-turn alert response`, {
        alert_id: proactiveAlert.id,
        category: proactiveAlert.alert_category,
        priority: proactiveAlert.priority,
        condition_code: proactiveAlert.trigger_data?.condition_code,
      });

      try {
        const lang = (detectedLanguage || language || 'en').toString().slice(0, 2);
        const langName: Record<string, string> = {
          en: 'English', hi: 'Hindi (Devanagari)', mr: 'Marathi (Devanagari)',
          pa: 'Punjabi (Gurmukhi)', ta: 'Tamil', te: 'Telugu', kn: 'Kannada',
          gu: 'Gujarati', bn: 'Bengali', or: 'Odia', ml: 'Malayalam',
        };
        const pickLocalized = (field: string) =>
          (proactiveAlert[`${field}_${lang}`] ||
            proactiveAlert[`${field}_en`] ||
            proactiveAlert[`${field}_mr`] ||
            proactiveAlert[`${field}_hi`] ||
            '').toString();

        const td = proactiveAlert.trigger_data || {};
        const sol = td.solution || {};
        const pickSol = (field: string) =>
          (sol[`${field}_${lang}`] || sol[`${field}_en`] || sol[`${field}_mr`] || sol[`${field}_hi`] || '').toString();

        // Authoritative facts block (Decision-Brain SSOT)
        const facts = {
          land_name: proactiveAlert.land_name || null,
          alert_category: proactiveAlert.alert_category,
          priority: proactiveAlert.priority,
          condition_code: td.condition_code || null,
          ndvi: typeof td.ndvi === 'number' ? td.ndvi : null,
          title: pickLocalized('title'),
          message: pickLocalized('message'),
          // The Decision-Brain's explicit instruction set — must be narrated verbatim in spirit
          authoritative_action_text: pickLocalized('action_text'),
          decision_reasoning: proactiveAlert.decision_reasoning || null,
          problem: pickSol('problem'),
          cause: pickSol('cause'),
          steps: sol[`steps_${lang}`] || sol.steps_en || sol.steps_mr || [],
          followup: pickSol('followup'),
          safety: pickSol('safety'),
          expected_benefit: pickSol('expected_benefit'),
        };

        let narratedResponse = facts.authoritative_action_text || facts.message || facts.title;

        // 2026-09-27 — AI model SSOT: model and provider come from registry task brain.alert_narrate
        // (was a hardcoded Lovable gateway call to google/gemini-3-flash-preview, gated on LOVABLE_API_KEY;
        // the router now skips any step whose provider key is missing, with the same raw-text fallback).
        if (facts.authoritative_action_text) {
          const sys = [
            'You are a NARRATOR for an agronomic advisory system. You DO NOT invent agronomy.',
            'A symbolic Decision-Brain has already produced the authoritative answer below.',
            'Your job is ONLY to translate, simplify, and structure it for a rural Indian farmer.',
            '',
            'STRICT RULES:',
            `1. Output the FULL response in ${langName[lang] || 'English'}. No English fallback unless lang=en.`,
            '2. Preserve EVERY action item, every checklist item, every number, every product, and every timing from the authoritative_action_text. Do NOT drop or invent any.',
            '3. Use simple rural farmer vocabulary. Short sentences.',
            '4. Structure with clear sections: 🌾 स्थिती (Situation) → ⚠️ कारण (Cause) → ✅ काय करावे (What to do) → 📅 पुढील पाऊल (Next step).',
            '5. If condition_code is NDVI_NON_RECOVERY, you MUST explicitly state that water stress is ruled out (rain happened but crop did not recover) and emphasize pest/disease/nutrient inspection.',
            '6. Never recommend irrigation when the authoritative_action_text says diagnostic investigation.',
            '7. Mention the land name, NDVI value, and priority if available.',
            '8. End with a clear 48-hour or follow-up action if the alert provides one.',
            '9. Use plain text with emojis — NO markdown headers (#, ##), NO code blocks.',
          ].join('\n');

          const usr = `Authoritative Decision-Brain facts (do not contradict, do not omit):\n${JSON.stringify(facts, null, 2)}\n\nFarmer's question: ${userMessageContent}\n\nNarrate the authoritative answer now.`;

          try {
            const aiResp = await callAITask({
              db: supabase,
              task: 'brain.alert_narrate',
              functionName: 'ai-agriculture-chat',
              farmerId: finalFarmerId,
              messages: [
                { role: 'system', content: sys },
                { role: 'user', content: usr },
              ],
              metadata: { caller: 'proactive_alert_narration', trace_id: traceId, alert_id: proactiveAlert.id ?? null },
            });
            if (aiResp.ok) {
              const txt = aiResp.content.toString().trim();
              if (txt && txt.length > 30) narratedResponse = txt;
            } else {
              console.warn(`[${traceId}] PROACTIVE_NARRATION: brain.alert_narrate ${aiResp.errorClass} — using raw action_text`);
            }
          } catch (e) {
            console.error(`[${traceId}] PROACTIVE_NARRATION LLM error`, e);
          }
        }

        // Persist user + assistant messages so the conversation continues normally afterward.
        try {
          await supabase.from('ai_chat_messages').insert([
            {
              tenant_id: finalTenantId,
              farmer_id: finalFarmerId,
              session_id: currentSessionId,
              role: 'user',
              content: userMessageContent,
              language: lang,
              status: 'sent',
              decision_brain_source: true,
              metadata: { proactive_alert_id: proactiveAlert.id, source: 'proactive_alert_entry' },
            },
            {
              tenant_id: finalTenantId,
              farmer_id: finalFarmerId,
              session_id: currentSessionId,
              role: 'assistant',
              content: narratedResponse,
              language: lang,
              status: 'sent',
              decision_brain_source: true,
              ai_model: 'proactive-narration',
              actions_returned: 1,
              metadata: {
                proactive_alert_id: proactiveAlert.id,
                alert_category: proactiveAlert.alert_category,
                condition_code: td.condition_code,
                priority: proactiveAlert.priority,
                source: 'PROACTIVE_ALERT_NARRATION',
              },
            },
          ]);
        } catch (persistErr) {
          console.error(`[${traceId}] PROACTIVE_NARRATION persist error`, persistErr);
        }

        try {
          const proactiveTrace = getRuntimeTraceCollector();
          proactiveTrace?.setDecision({
            decision_type: 'alert_generation',
            action_type: 'PROACTIVE_ALERT_NARRATION',
            confidence: 1,
            reasoning: proactiveAlert.decision_reasoning || proactiveAlert.message_en || 'Proactive alert narration from Decision-Brain payload',
            output: { alert_id: proactiveAlert.id, category: proactiveAlert.alert_category, condition_code: td.condition_code },
          });
          await persistRuntimeTraceSafetyNet({
            supabase,
            traceLabel: 'PROACTIVE_ALERT_NARRATION',
            tenantId: finalTenantId,
            farmerId: finalFarmerId,
            landId: landId ?? null,
            sessionId: currentSessionId,
            farmerMessage: userMessageContent,
            detectedLanguage: lang,
            startTime,
            responseType: 'PROACTIVE_ALERT_NARRATION',
            agentsUsed: ['proactive_alert_narrator'],
            cropCode: metadata?.landContext?.crop_name ?? null,
            growthStage: metadata?.landContext?.current_crop_stage ?? null,
          });
        } catch (tracePersistErr) {
          console.warn(`[${traceId}] PROACTIVE_NARRATION trace persist error`, tracePersistErr);
        }

        return new Response(
          JSON.stringify({
            response: narratedResponse,
            sessionId: currentSessionId,
            responseTime: Date.now() - startTime,
            metadata: {
              type: 'DECISION_PROVIDED',
              orchestrator_type: 'PROACTIVE_ALERT_NARRATION',
              decision_brain_source: true,
              source: 'PROACTIVE_ALERT_NARRATION',
              alert_id: proactiveAlert.id,
              alert_category: proactiveAlert.alert_category,
              condition_code: td.condition_code,
              priority: proactiveAlert.priority,
              trace_id: traceId,
              language: lang,
            },
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 },
        );
      } catch (alertErr) {
        console.error(`[${traceId}] PROACTIVE_NARRATION fatal — falling through to orchestrator`, alertErr);
        // Fall through: the regular orchestrator path runs as a safety net.
      }
    }

    // (General-chat path removed — handled by dedicated `ai-general-chat` function.)



    // CALL ORCHESTRATOR - THE NEW 9-AGENT FLOW WITH TRACE_ID AND SESSION STATE
    const orch = getOrchestrator();
    currentSessionIdForError = currentSessionId;
    const farmerProfilePromise = loadFarmerProfileLite(supabase, finalFarmerId, detectedLanguage);
    // Persisted farming preference (organic flow). Resolved when the profile is awaited.
    let farmingPreference: FarmingPreference = 'unset';
    // Land-scoped farming mode. SSOT = active crop_schedules.farming_type,
    // land_crops.farming_type is the legacy mirror (self-heals on read).
    let farmingMode: FarmingMode = 'unset';
    let farmingModeSource = 'none';
    if (landId) {
      const _read = await readFarmingMode(supabase, landId, finalTenantId);
      farmingMode = _read.mode;
      farmingModeSource = _read.source;
      if (_read.source === 'land_crops' && _read.scheduleStale && _read.scheduleId && farmingMode !== 'unset') {
        await backfillScheduleMode(supabase, _read.scheduleId, finalTenantId, farmingMode as any);
      }
    }
    console.log(`🌿 [FARMING_MODE] resolved land-mode=${farmingMode} via=${farmingModeSource} (land=${landId ?? 'none'})`);

    const marketProductMemo: MarketProductMemo = new Map();

    
    
    const orchestratorResponse: OrchestratorResponse = await orch.orchestrate(
      userMessageContent,
      currentSessionId,
      finalFarmerId,
      finalTenantId,
      {
        photoDiagnosisId: photoDiagnosisId || undefined,
        language: detectedLanguage,
        landId: landId,
        traceId: traceId,
        // 2026-12-23 — id of the app's live channel for working steps (utils/working-steps.ts)
        progressChannel: (requestBody as any)?.progressChannel,
        // CRITICAL FIX: Pass conversation history for context continuity
        conversationHistory: conversationHistory,
        // Pass session state for follow-up awareness
        sessionState: sessionState ? {
          hasPreviousRecommendations: sessionState.pending_user_action || false,
          previousPest: sessionState.last_pest,
          previousDisease: sessionState.last_disease,
          previousCrop: sessionState.last_crop,
          turnCount: sessionState.turn_count || 0,
          decisionState: sessionState.decision_state,
          // CRITICAL FIX 2: Pass pending clarification options for option matching
          pendingClarificationOptions: sessionState.pending_clarification_options || [],
          pendingClarificationObservationKeys: sessionState.pending_clarification_observation_keys || [],
          pendingClarificationOptionsStructured: sessionState.pending_clarification_options_structured || [],
          // CUMULATIVE EVIDENCE LEDGERS (2026-07-27) — survive across turns so
          // prior farmer selections are never re-offered / re-asked.
          confirmedObservationKeys: (sessionState as any).confirmed_observation_keys || [],
          askedObservationKeys: (sessionState as any).asked_observation_keys || [],
          // 2026-12-26 — signs the farmer said are not present, kept with the same problem.
          deniedObservationKeys: (sessionState as any).denied_observation_keys || [],
          clarificationRoundCounter: (sessionState as any).clarification_round_counter || 0,
          // P1-BUG FIX: Pass lockedCropContext for OPTION_SELECTED context preservation
          lockedCropContext: sessionState.lockedCropContext,
          // FIX 1 (2026-08-17): the key the orchestrator TAP path already reads.
          session_ssot: (sessionState as any).session_ssot ?? null,
          // PART 10: Pass problems_discussed for session continuity
          problems_discussed: sessionState.problems_discussed || [],
          last_query_hash: sessionState.last_query_hash,
          last_query_timestamp: sessionState.last_query_timestamp
        } : undefined
      }
    );

    console.log('✅ [Orchestrator] Response type:', orchestratorResponse.type);

    // 2026-12-27 — notes of other rules whose own pesticide checks do not pass leave before any reply text is written.
    if (orchestratorResponse.decision_output) {
      const { holdUncheckedNotes } = await import('./decision/spray-gate.ts');
      await holdUncheckedNotes(supabase, orchestratorResponse.decision_output, traceId);
    }

    // PHOTO EVIDENCE (2026-09-23): link the brain's answer to its diagnosis (non-blocking).
    if (photoDiagnosisId) {
      recordDecisionForDiagnosis(supabase, {
        diagnosisId: photoDiagnosisId,
        farmerId: finalFarmerId,
        traceId,
        summary: {
          response_type: orchestratorResponse.type,
          intent: (orchestratorResponse as any)?.metadata?.intent_code ?? (orchestratorResponse as any)?.intent ?? null,
          confidence: (orchestratorResponse as any)?.metadata?.confidence ?? null,
          rules_applied: (orchestratorResponse as any)?.metadata?.rules_applied ?? null,
          session_id: currentSessionId,
        },
      }).catch((e) => console.error('[PHOTO_EVIDENCE] decision link failed', e));
    }

    // OBSERVATION_REQUIRED CONTRACT ENFORCER
    let _observationContract: { promoted: boolean; hydrated: boolean; option_count: number; observation_required: boolean; reason: string | null } =
      { promoted: false, hydrated: false, option_count: 0, observation_required: false, reason: null };
    try {
      const _orchAnyForCtx: any = orch as any;
      const _graphScopeBlockedMeta = _orchAnyForCtx?._graphScopeBlocked ?? null;
      const _realObservationCountForContract = Array.isArray(_orchAnyForCtx?._lastRealObservations)
        ? _orchAnyForCtx._lastRealObservations.length
        : (Array.isArray((orchestratorResponse as any)?.metadata?.real_observations)
            ? (orchestratorResponse as any).metadata.real_observations.length
            : 0);
      _observationContract = await ensureObservationSelectorContract(orchestratorResponse, {
        supabase,
        // 2026-08-04 — lane + context threading so the applicability gate can enforce.
        // Mirrors the resolution chain used at orchestrator.ts:3486.
        cultivation_method:
          (orchestratorResponse as any)?.metadata?.canonicalContext?.cultivation_method ??
          (orchestratorResponse as any)?.metadata?.biological_state?.cultivation_method ??
          (orchestratorResponse as any)?.dataAudit?.land?.cultivation_method ??
          null,
        canonical_context:
          (orchestratorResponse as any)?.metadata?.canonicalContext ?? null,
        // 2026-08-12 — F4 router IOM candidate codes: rendered by the rescue
        // when the hypothesis-graph path yields 0 options (fail-closed).
        observationCandidateCodes:
          (orch as any)?.__observationCandidateCodes ?? [],
        biological_state:
          (orchestratorResponse as any)?.metadata?.biological_state ??
          (orchestratorResponse as any)?.dataAudit?.land?.biological_state ??
          null,
        cropCode:
          (orchestratorResponse as any)?.dataAudit?.land?.current_crop ??
          (orchestratorResponse as any)?.metadata?.canonicalContext?.crop_code ??
          null,
        growthStage:
          (orchestratorResponse as any)?.dataAudit?.land?.growth_stage ??
          (orchestratorResponse as any)?.metadata?.canonicalContext?.growth_stage ??
          null,
        language: detectedLanguage,
        traceId,
        intentCode:
          (orchestratorResponse as any)?.metadata?.intent_code ??
          (orchestratorResponse as any)?.intent ??
          _orchAnyForCtx?._lastIntentCode ??
          null,
        daysSinceSowing:
          (orchestratorResponse as any)?.dataAudit?.land?.days_since_sowing ??
          (orchestratorResponse as any)?.metadata?.canonicalContext?.days_since_sowing ??
          null,
        realObservationCount: _realObservationCountForContract,
        graphReason: _graphScopeBlockedMeta
          ? `INSUFFICIENT_EVIDENCE:${_graphScopeBlockedMeta.reason ?? 'NO_HYPOTHESIS_SURVIVED_DB_GATES'}`
          : null,
      });
      if (_observationContract.promoted || _observationContract.hydrated) {
        console.log(
          `[OBSERVATION_CONTRACT] trace=${traceId} promoted=${_observationContract.promoted} hydrated=${_observationContract.hydrated} options=${_observationContract.option_count} reason=${_observationContract.reason}`,
        );
      }
    } catch (contractErr) {
      // OBSERVATION_CONTRACT_VIOLATION is fatal and greppable — do not swallow.
      if ((contractErr as Error).message?.startsWith('OBSERVATION_CONTRACT_VIOLATION')) {
        console.error(`[OBSERVATION_CONTRACT] ${(contractErr as Error).message}`);
        throw contractErr;
      }
      console.warn(`[OBSERVATION_CONTRACT] non-fatal: ${(contractErr as Error).message}`);
    }

    // CLARIFICATION LOOP GUARD (2026-07-27)
    let _clarificationRoundCounter = Number((sessionState as any)?.clarification_round_counter ?? 0);
    let _priorAskedObservationKeys: string[] = Array.isArray((sessionState as any)?.asked_observation_keys)
      ? ((sessionState as any).asked_observation_keys as string[]).map((k) => String(k).trim().toLowerCase()).filter(Boolean)
      : [];
    // 2026-12-04: confirmed-observation ledger loaded the same way, so the fresh-question
    // reset below can bound it to the current question (see CONFIRMED_LEDGER_RESET).
    // 2026-12-26 — signs the farmer said are not present; same life as the confirmed ledger.
    let _priorDeniedObservationKeys: string[] = Array.isArray((sessionState as any)?.denied_observation_keys)
      ? ((sessionState as any).denied_observation_keys as unknown[]).map((k) => String(k ?? '').trim().toLowerCase()).filter(Boolean)
      : [];
    let _priorConfirmedObservationKeys: string[] = Array.isArray((sessionState as any)?.confirmed_observation_keys)
      ? ((sessionState as any).confirmed_observation_keys as string[]).map((k) => String(k).trim().toLowerCase()).filter(Boolean)
      : [];

    // FIX E2 (2026-07-28): Fresh-query state reset.
    {
      const _loadedPendingOptions =
        ((sessionState as any)?.pending_clarification_options?.length ?? 0) ||
        ((sessionState as any)?.pending_clarification_observation_keys?.length ?? 0);
      const _tapKeys =
        (metadata as any)?.selected_observation_keys ??
        (metadata as any)?.selectedObservationKeys ??
        (requestBody as any)?.selected_observation_keys ??
        null;
      const _intentCodeForReset = String(
        (orchestratorResponse as any)?.metadata?.intent_code ??
        (orchestratorResponse as any)?.intent ??
        (orch as any)?._lastIntentCode ??

        '',
      ).toUpperCase();
      // 2026-12-06 — a typed question sent while old options were still pending is also fresh: the
      // orchestrator's NewQueryDetector already cleared that stale clarification for this turn
      // (live case: wheat, 4 options pending since 3 days, new fertiliser question, ledger kept at 30).
      const _staleClarificationCleared = (orch as any)?.__staleClarificationClearedThisTurn === true;
      const _isFreshDiagnosticQuery =
        (_loadedPendingOptions === 0 || _staleClarificationCleared) &&
        !Array.isArray(_tapKeys) &&
        (metadata as any)?.optionSelected !== true &&
        _intentCodeForReset !== 'CLARIFICATION_REPLY' &&
        _intentCodeForReset !== 'OPTION_SELECTED';
      if (_isFreshDiagnosticQuery && (_clarificationRoundCounter > 0 || _priorAskedObservationKeys.length > 0)) {
        console.log(
          `[CLARIFICATION_STATE_RESET] trace=${traceId} reason=fresh_diagnostic_query ` +
          `prior_round=${_clarificationRoundCounter} prior_asked=${_priorAskedObservationKeys.length} ` +
          `intent=${_intentCodeForReset || 'UNKNOWN'} action=reset_to_round_0`,
        );
        _clarificationRoundCounter = 0;
        _priorAskedObservationKeys = [];
        // Do NOT clear pending_clarification_observation_keys itself — that
      }
      // 2026-12-04 — CONFIRMED_LEDGER_RESET. The confirmed-observation ledger only ever grew:
      // every observation the farmer confirmed in any earlier question of this session was
      // carried into each later option tap as if confirmed now (live case: 2 observations
      // tapped, 80 old ones counted, and the prescription gate's low-confidence block was
      // overridden as "strong confirmed evidence"). A fresh question starts a new evidence
      // set, by the same test FIX E2 already uses for the asked-keys ledger. The ledger is
      // read only by option-tap continuation turns, which are never "fresh".
      if (_isFreshDiagnosticQuery && _priorConfirmedObservationKeys.length > 0) {
        console.log(
          `[CONFIRMED_LEDGER_RESET] trace=${traceId} reason=fresh_diagnostic_query ` +
          `prior_confirmed=${_priorConfirmedObservationKeys.length} intent=${_intentCodeForReset || 'UNKNOWN'}`,
        );
        _priorConfirmedObservationKeys = [];
      }
      if (_isFreshDiagnosticQuery) _priorDeniedObservationKeys = [];
    }
    try {

      const _isClarif = (orchestratorResponse.type as string) === 'CLARIFICATION_QUESTION' ||
        (orchestratorResponse.type as string) === 'CLARIFICATION_NEEDED';
      if ((orchestratorResponse.metadata as any)?.clarification_reminder === true || (orchestratorResponse.metadata as any)?.count_question === true) {
        // 2026-12-27 — the same cards shown again: no new round, and never turned into an escalation
      } else if (_isClarif) {
        const { getConfigNumber } = await import('./utils/db-ssot/system-config-cache.ts');
        const _maxRounds = Number(getConfigNumber('max_clarification_rounds', 3)) || 3;
        const _outKeys = ((orchestratorResponse as any)?.question?.options ?? [])
          .map((o: any) => String(o?.observation_key ?? '').trim().toLowerCase())
          .filter((k: string) => k && k !== 'photo_upload' && k !== 'none_of_these');
        const _askedSet = new Set(_priorAskedObservationKeys);
        const _isSubsetOfAsked = _outKeys.length > 0 && _outKeys.every((k: string) => _askedSet.has(k));
        const _budgetExhausted = _clarificationRoundCounter >= _maxRounds;

        // FIX B3 (2026-07-28): Round-0 override for repeat_subset false-positive.
        const _netNew = (Array.isArray(_outKeys) ? _outKeys : [])
          .map((k: any) => String(k ?? '').trim().toLowerCase())
          .filter((k: string) => !!k && !_askedSet.has(k));
        const _isRound0 = _clarificationRoundCounter <= 0;
        const _hasNetNew = _netNew.length > 0;
        const _round0Bypass = _isRound0 && !_budgetExhausted && _isSubsetOfAsked && _outKeys.length > 0;
        const _netNewBypass = !_isRound0 && !_budgetExhausted && _hasNetNew;
        if (_round0Bypass) {
          console.log(
            `[CLARIFICATION_LOOP_OVERRIDE] trace=${traceId} round=${_clarificationRoundCounter} ` +
            `outgoing_count=${_outKeys.length} asked_persisted=${_priorAskedObservationKeys.length} ` +
            `reason=round0_bypass_persisted_asked action=emit_options_anyway`,
          );
          _clarificationRoundCounter += 1;
        } else if (_netNewBypass) {
          console.log(
            `[CLARIFICATION_LOOP_OVERRIDE] trace=${traceId} round=${_clarificationRoundCounter} ` +
            `outgoing_count=${_outKeys.length} net_new_count=${_netNew.length} ` +
            `net_new_keys=[${_netNew.join(',')}] asked_persisted=${_priorAskedObservationKeys.length} ` +
            `reason=net_new_options_available_round${_clarificationRoundCounter} action=emit_options_anyway`,
          );
          _clarificationRoundCounter += 1;
        } else if (_isSubsetOfAsked || _budgetExhausted) {

          console.error(
            `[CLARIFICATION_ROUND_EXHAUSTED] trace=${traceId} round=${_clarificationRoundCounter}/${_maxRounds} ` +
            `repeat_subset=${_isSubsetOfAsked} outgoing=[${_outKeys.slice(0, 6).join(',')}] ` +
            `asked=${_priorAskedObservationKeys.length} action=escalate_instead_of_reask`,
          );
          // 2026-08-15: never emit a 0-option escalation. Reuse the options that
          // were already built + translated for this turn (farmer-language label
          // + real observation_key). Photo fallback only if genuinely empty.
          const _preparedForEscalation =
            (((orchestratorResponse as any)?.question?.options ?? []) as any[])
              .filter((o: any) => o && (o.observation_key || o.value));
          const _escalationOptions = _preparedForEscalation.length > 0
            ? _preparedForEscalation
            : [{ value: 'photo_upload', observation_key: 'photo_upload', label: '📷' }];
          const _preservedSelectionType = (orchestratorResponse as any)?.metadata?.selectionType;

          // FIX 3 (2026-08-26): never emit an escalation card with <2 real
          // options — fall through to the advisory / rule path instead.
          if (_preparedForEscalation.length < 2) {
            console.warn(
              `[ESCALATION_SUPPRESSED_LOW_OPTIONS] trace=${traceId} options=${_preparedForEscalation.length} ` +
              `action=fall_through_to_advisory`,
            );
          } else {
          (orchestratorResponse as any).type = 'DIAGNOSTIC_ESCALATION';
          (orchestratorResponse as any).question = undefined;
          (orchestratorResponse as any).metadata = {
            ...((orchestratorResponse as any).metadata ?? {}),
            orchestrator_type: 'DIAGNOSTIC_ESCALATION',
            clarification_options: _escalationOptions,
            selectionType: _preservedSelectionType,
            escalation_reason: _isSubsetOfAsked ? 'REPEATED_CLARIFICATION_BLOCKED' : 'CLARIFICATION_BUDGET_EXHAUSTED',
          };
          }

        } else {
          _clarificationRoundCounter += 1;
        }
      } else {
        _clarificationRoundCounter = 0;
      }
    } catch (loopGuardErr) {
      console.warn(`[CLARIFICATION_LOOP_GUARD] non-fatal: ${(loopGuardErr as Error).message}`);
    }


    // [ORCHESTRATOR_EXIT] audit + GRAPH_PIPELINE_BYPASSED invariant.
    try {
      const _orchAny: any = orch as any;
      const _graphExecuted: boolean = _orchAny?._graphExecuted === true;
      const _hypCount: number = Array.isArray(_orchAny?._graphHypothesisIds)
        ? _orchAny._graphHypothesisIds.length
        : 0;
      const _ruleCount: number = Array.isArray(_orchAny?._graphHypothesisRuleIds)
        ? _orchAny._graphHypothesisRuleIds.length
        : 0;
      const _evidenceFrozen: boolean = _orchAny?._evidenceFrozen === true;
      const _ruleResultExists: boolean = _orchAny?._ruleResultExists === true;
      const _intentUpper = String(
        (orchestratorResponse as any)?.metadata?.intent_code
          ?? (orchestratorResponse as any)?.intent
          ?? _orchAny?._lastIntentCode
          ?? '',
      ).toUpperCase();
      const _isDiagnosticIntent = requiresAgronomicReasoningIntent(_intentUpper);
      const _realObsCount: number = Array.isArray(_orchAny?._lastRealObservations)
        ? _orchAny._lastRealObservations.length
        : (Array.isArray((orchestratorResponse as any)?.metadata?.real_observations)
            ? (orchestratorResponse as any).metadata.real_observations.length
            : 0);
      const _path = String(orchestratorResponse.type ?? 'UNKNOWN');
      const _seq: number = Number(_orchAny?.__decisionGraphSequence ?? 0);
      console.log(
        `[ORCHESTRATOR_EXIT] trace=${traceId} path=${_path} intent=${_intentUpper || 'n/a'} ` +
        `graphExecuted=${_graphExecuted} hypotheses=${_hypCount} rules=${_ruleCount} ` +
        `ruleResult=${_ruleResultExists} evidenceFrozen=${_evidenceFrozen} realObs=${_realObsCount} ` +
        `graphSequence=${_seq}/5`,
      );

      // FIX 2 (GRAPH_HANDOFF_CHECK) — snapshot vs canonical-state vs exit must
      try {
        const _snap = _orchAny?._graphSnapshot;
        const _snapHyp: number = Array.isArray(_snap?.hypotheses) ? _snap.hypotheses.length : -1;
        const _snapRules: number = Array.isArray(_snap?.rules) ? _snap.rules.length : -1;
        const _csHyp: number = Number(_orchAny?.__conversationState?.hypotheses?.length ?? -1);
        const _mismatch =
          (_snapHyp >= 0 && _snapHyp !== _hypCount) ||
          (_snapRules >= 0 && _snapRules !== _ruleCount);
        console.log(
          `[GRAPH_HANDOFF_CHECK] trace=${traceId} snapshot_hyp=${_snapHyp} snapshot_rules=${_snapRules} ` +
          `exit_hyp=${_hypCount} exit_rules=${_ruleCount} cs_hyp=${_csHyp} ok=${!_mismatch}`,
        );
        if (_mismatch) {
          console.error(
            `[GRAPH_CONTRACT_VIOLATION] handoff drift trace=${traceId} ` +
            `snapshot=(${_snapHyp}/${_snapRules}) exit=(${_hypCount}/${_ruleCount})`,
          );
        }
      } catch (hcErr) {
        console.warn(`[GRAPH_HANDOFF_CHECK] non-fatal: ${(hcErr as Error).message}`);
      }
      // NOTE: These invariants previously `throw`-ed, converting silent
      if (_isDiagnosticIntent && _evidenceFrozen && !_graphExecuted) {
        console.error(
          `[GRAPH_PIPELINE_BYPASSED_WARN] exit_path=${_path} intent=${_intentUpper} ` +
          `realObs=${_realObsCount} evidenceFrozen=true graphExecuted=false trace_id=${traceId}`,
        );
      } else if (_isDiagnosticIntent && _evidenceFrozen && _graphExecuted && !_ruleResultExists) {
        console.error(
          `[GRAPH_PIPELINE_BYPASSED_WARN] exit_path=${_path} intent=${_intentUpper} ` +
          `realObs=${_realObsCount} evidenceFrozen=true graphExecuted=true ruleResult=false trace_id=${traceId}`,
        );
      } else if (_isDiagnosticIntent && _evidenceFrozen && _realObsCount > 0 && _seq < 4) {
        console.error(
          `[GRAPH_PIPELINE_BYPASSED_WARN] sequence_incomplete stage=${_seq}/5 ` +
          `exit_path=${_path} intent=${_intentUpper} realObs=${_realObsCount} trace_id=${traceId}`,
        );
      }

    } catch (auditErr) {
      if ((auditErr as Error).message?.startsWith('GRAPH_PIPELINE_BYPASSED')) throw auditErr;
      console.warn(`[ORCHESTRATOR_EXIT] audit non-fatal: ${(auditErr as Error).message}`);
    }

    // PHASE Y SAFETY NET: ensure a RuntimeTrace row lands in ai_decision_log
    await persistRuntimeTraceSafetyNet({
      supabase: (typeof (orch as any)?.getSupabase === 'function' ? (orch as any).getSupabase() : null) ?? supabase,
      traceLabel: 'ORCHESTRATOR_RESPONSE',
      tenantId: finalTenantId,
      farmerId: finalFarmerId,
      landId: landId ?? null,
      sessionId: currentSessionId,
      farmerMessage: userMessageContent,
      detectedLanguage,
      startTime,
      responseType: orchestratorResponse.type,
      responseSource: (orchestratorResponse.metadata as any)?.response_source ?? null,
      brainExecutionMode: (orchestratorResponse.metadata as any)?.brain_execution_mode ?? null,
      knowledgeProvider: (orchestratorResponse.metadata as any)?.knowledge_provider ?? null,
      authorityStatus: (orchestratorResponse.metadata as any)?.authority_status ?? null,
      finalResolutionType: (orchestratorResponse.metadata as any)?.final_resolution_type ?? null,
      inferredIntent: (orchestratorResponse.metadata as any)?.inferred_intent ?? null,
      agentsUsed: (orchestratorResponse.metadata as any)?.agents_used ?? [],
      cropCode: orchestratorResponse.dataAudit?.land?.current_crop ?? null,
      growthStage: (orchestratorResponse.dataAudit?.land as any)?.current_crop_stage ?? null,
    });



    // PHASE 3: STORE MESSAGES FOR TRAINING & ANALYSIS
    const responseTime = Date.now() - startTime;
    
    // PHASE 3A: COMPREHENSIVE FILTERING AUDIT WITH TRANSPARENT LOGGING
    
    // STEP 1: Log RAW recommendations from decision graph BEFORE any filtering
    console.log(`\n🔬 [${traceId}] ═══ FILTERING AUDIT START ═══`);
    console.log(`🔬 [${traceId}] ─── BEFORE FILTERING: RAW DECISION GRAPH OUTPUT ───`);
    
    let rawDecisionOutput = orchestratorResponse.decision_output;
    if (rawDecisionOutput) {
      console.log(`   Status: ${rawDecisionOutput.status}`);
      console.log(`   Primary Decision: ${rawDecisionOutput.primary_decision?.action_type || 'NONE'}`);
      console.log(`   Secondary Actions: ${rawDecisionOutput.secondary_actions?.length || 0}`);
      console.log(`   Blocked Actions: ${rawDecisionOutput.blocked_actions?.length || 0}`);
      
      // Log all raw recommendations before processing
      if (rawDecisionOutput.primary_decision) {
        console.log(`   📌 RAW Primary: ${JSON.stringify({
          action_type: rawDecisionOutput.primary_decision.action_type,
          rule_id: rawDecisionOutput.primary_decision.rule_id,
          product: rawDecisionOutput.primary_decision.application_details?.product_name,
          target: rawDecisionOutput.primary_decision.target,
          priority: (rawDecisionOutput.primary_decision as any).priority
        })}`);
      }
      if (rawDecisionOutput.secondary_actions?.length > 0) {
        rawDecisionOutput.secondary_actions.forEach((sec: any, i: number) => {
          console.log(`   📎 RAW Secondary ${i + 1}: ${sec.action} | Priority: ${sec.priority}`);
        });
      }
      
      // PRODUCTION HARDENING: PRIMARY DECISION INVARIANT
      if (rawDecisionOutput.status === 'SUCCESS' || (rawDecisionOutput.status as string) === 'PARTIAL') {
        const primaryDecision = rawDecisionOutput.primary_decision;
        const hasValidActionType = !!primaryDecision?.action_type;
        const hasRuleId = !!primaryDecision?.rule_id || !!primaryDecision?.application_details?.rule_id;
        
        if (!hasValidActionType || !hasRuleId) {
          console.error(`🚨 [${traceId}] PRIMARY_ACTION_CONTRACT_VIOLATION!`);
          console.error(`   primary_decision exists: ${!!primaryDecision}`);
          console.error(`   action_type: ${primaryDecision?.action_type || 'MISSING'}`);
          console.error(`   rule_id: ${primaryDecision?.rule_id || primaryDecision?.application_details?.rule_id || 'MISSING'}`);
          console.error(`   source: index.ts`);
          
          // PRIORITY 1: Check for layered_rule_result.primary_decision (NEW CONTRACT)
          const layeredPrimaryDecision = rawDecisionOutput.layered_rule_result?.primary_decision;
          
          // BUG-1/BUG-6 FIX: Safety gate rules must NEVER be selected as
          const SAFETY_GATE_RULE_PATTERN = /^GLOBAL_SAFETY/i;
          const isSafetyGateRule = (ruleId?: string) => 
            !!(ruleId && SAFETY_GATE_RULE_PATTERN.test(ruleId));
          
          const isLayeredSafetyGate = isSafetyGateRule(layeredPrimaryDecision?.rule_id);
          const isContextConstraint = (row: any) => {
            const actionType = String(row?.action_type ?? '').trim().toUpperCase();
            const triggerClass = String(row?.trigger_class ?? '').trim().toUpperCase();
            return actionType === 'BLOCK' || triggerClass === 'CONTEXT_BLOCK';
          };
          
          if (layeredPrimaryDecision && layeredPrimaryDecision.rule_id && (layeredPrimaryDecision as any).action_type && !isLayeredSafetyGate && !isContextConstraint(layeredPrimaryDecision)) {
            console.log(`   🔄 RECOVERY: Using layered_rule_result.primary_decision`);
            
            // BUG-1 FIX: Never set placeholder product_name — leave null for formatter
            const recoveredProductName = (layeredPrimaryDecision as any).product_name || null;
            const recoveredProductType = (layeredPrimaryDecision as any).product_type || null;
            
            (rawDecisionOutput as any).primary_decision = {
              action_type: (layeredPrimaryDecision as any).action_type,
              rule_id: layeredPrimaryDecision.rule_id,
              specific_action: (layeredPrimaryDecision as any).action_type,
              target: {},
              urgency: ((layeredPrimaryDecision as any).action_type === 'BLOCK' || (layeredPrimaryDecision as any).action_type === 'URGENT_TREATMENT' ? 'IMMEDIATE' : null),
              priority: layeredPrimaryDecision.priority,
              // SSOT: Propagate ledger-derived confidence
              weighted_confidence: (layeredPrimaryDecision as any).weighted_confidence,
              normalized_score: (layeredPrimaryDecision as any).normalized_score,
              timing: {
                recommended_start: null,
                recommended_end: null,
                weather_dependency: false,
                reason: null as any
              },
              provenance: 'Recovered from layered_rule_result.primary_decision',
              application_details: buildRichApplicationDetails(layeredPrimaryDecision, recoveredProductName, recoveredProductType) as any,
              expected_outcomes: {
                efficacy_percent: (layeredPrimaryDecision as any).weighted_confidence 
                  ? Math.round((layeredPrimaryDecision as any).weighted_confidence * 100) : 75,
                time_to_visible_effect_days: '3-5',
                success_indicators: (layeredPrimaryDecision as any).success_indicators || []
              }
            };
            
            console.log(`   ✅ Primary decision RECOVERED: rule_id=${layeredPrimaryDecision.rule_id}, action_type=${(layeredPrimaryDecision as any).action_type}`);
          } else if (isLayeredSafetyGate) {
            console.warn(`   ⚠️ SAFETY_GATE_FILTER: Skipping GLOBAL_SAFETY rule ${layeredPrimaryDecision?.rule_id} as primary — moving to warnings`);
            // Move safety gate rule to warnings instead
            if (!rawDecisionOutput.warnings) rawDecisionOutput.warnings = [];
            (rawDecisionOutput.warnings as any[]).push({
              type: 'SAFETY_GATE',
              rule_id: layeredPrimaryDecision?.rule_id,
              message: layeredPrimaryDecision?.action_text || 'Safety precaution applies',
              source: 'safety_gate_filter'
            });
          }
          // PRIORITY 2: Check for primary_matched_response (LEGACY)
          else {
            const primaryMatchedResponse = rawDecisionOutput.primary_matched_response;
            const isPrimaryMatchSafetyGate = isSafetyGateRule(primaryMatchedResponse?.rule_id);
            
            if (primaryMatchedResponse && primaryMatchedResponse.rule_id && (primaryMatchedResponse as any).action_type && !isPrimaryMatchSafetyGate && !isContextConstraint(primaryMatchedResponse)) {
              console.log(`   🔄 RECOVERY: Using primary_matched_response (legacy)`);
              
              (rawDecisionOutput as any).primary_decision = {
                action_type: (primaryMatchedResponse as any).action_type,
                rule_id: primaryMatchedResponse.rule_id,
                specific_action: (primaryMatchedResponse as any).action_type,
                target: {},
                urgency: ((primaryMatchedResponse as any).action_type === 'BLOCK' || (primaryMatchedResponse as any).action_type === 'URGENT_TREATMENT' ? 'IMMEDIATE' : null),
                priority: primaryMatchedResponse.priority,
                weighted_confidence: (primaryMatchedResponse as any).weighted_confidence,
                timing: {
                  recommended_start: null,
                  recommended_end: null,
                  weather_dependency: false,
                  reason: 'Recovered from primary_matched_response'
                },
                application_details: buildRichApplicationDetails(primaryMatchedResponse, (primaryMatchedResponse as any).product_name || null, (primaryMatchedResponse as any).product_type || null) as any,
                expected_outcomes: {
                  efficacy_percent: (primaryMatchedResponse as any).weighted_confidence 
                    ? Math.round((primaryMatchedResponse as any).weighted_confidence * 100) : 75,
                  time_to_visible_effect_days: '3-5',
                  success_indicators: (primaryMatchedResponse as any).success_indicators || []
                }
              };
              
              console.log(`   ✅ Primary decision RECOVERED: rule_id=${primaryMatchedResponse.rule_id}, action_type=${(primaryMatchedResponse as any).action_type}`);
            } else if (isPrimaryMatchSafetyGate) {
              console.warn(`   ⚠️ SAFETY_GATE_FILTER: Skipping safety rule ${primaryMatchedResponse?.rule_id} from primary_matched_response`);
            }
            // PRIORITY 3: Check matched_responses array
            else {
              // PRODUCTION FIX: Empty array is truthy — use strict length check
              const rawMatched = rawDecisionOutput.matched_responses;
              const layeredMatched = rawDecisionOutput.layered_rule_result?.matched_responses;
              const matchedResponses = (Array.isArray(rawMatched) && rawMatched.length > 0)
                ? rawMatched
                : (Array.isArray(layeredMatched) && layeredMatched.length > 0)
                  ? layeredMatched
                  : [];
              
              // PRODUCTION FIX: Align eligibility with layered-rule-evaluator.ts
              const eligibleResponses = matchedResponses.filter((r: any) => 
                r.rule_id &&
                r.action_type &&
                (r.action_text || r.i18n_key || r.reason_text || r.knowledge_text) &&
                !isSafetyGateRule(r.rule_id) &&
                !isContextConstraint(r)
              );
              
              if (eligibleResponses.length > 0) {
                console.log(`   🔄 RECOVERY: Using eligible matched_response (${eligibleResponses.length} available)`);
                
                const firstMatch = eligibleResponses[0];
                (rawDecisionOutput as any).primary_decision = {
                  action_type: (firstMatch as any).action_type,
                  rule_id: firstMatch.rule_id,
                  specific_action: firstMatch.cause || 'Recommendation',
                  target: {},
                  urgency: ((firstMatch as any).action_type === 'BLOCK' || (firstMatch as any).action_type === 'URGENT_TREATMENT' ? 'IMMEDIATE' : null),
                  priority: firstMatch.priority,
                  weighted_confidence: (firstMatch as any).weighted_confidence,
                  timing: {
                    recommended_start: null,
                    recommended_end: null,
                    weather_dependency: false,
                    reason: 'Recovered from matched responses'
                  },
                  application_details: buildRichApplicationDetails(firstMatch, (firstMatch as any).product_name || null, (firstMatch as any).product_type || null) as any,
                  expected_outcomes: {
                    efficacy_percent: (firstMatch as any).weighted_confidence 
                      ? Math.round((firstMatch as any).weighted_confidence * 100) : 75,
                    time_to_visible_effect_days: '3-5',
                    success_indicators: (firstMatch as any).success_indicators || []
                  }
                };
                
                console.log(`   ✅ Primary decision RECOVERED: rule_id=${firstMatch.rule_id}, action_type=${(firstMatch as any).action_type}`);
              } else {
                // PRIORITY 4: No eligible responses - generate system fallback
                // PRODUCTION OBSERVABILITY: Log full diagnostic context before fallback
                const rawMatchedCount = Array.isArray(rawDecisionOutput.matched_responses) ? rawDecisionOutput.matched_responses.length : 0;
                const layeredMatchedCount = Array.isArray(rawDecisionOutput.layered_rule_result?.matched_responses) ? rawDecisionOutput.layered_rule_result.matched_responses.length : 0;
                const layeredPrimary = rawDecisionOutput.layered_rule_result?.primary_decision;
                console.error(`🚨 [${traceId}] INVARIANT_FALLBACK DIAGNOSTIC:`);
                console.error(`   status: ${rawDecisionOutput.status}`);
                console.error(`   raw matched_responses: ${rawMatchedCount}`);
                console.error(`   layered matched_responses: ${layeredMatchedCount}`);
                console.error(`   layered primary_decision: ${layeredPrimary ? `rule_id=${layeredPrimary.rule_id}, action_type=${layeredPrimary.action_type}` : 'NULL'}`);
                console.error(`   eligible after filter: ${matchedResponses.length} total → 0 eligible`);
                if (matchedResponses.length > 0) {
                  console.error(`   First 5 rule_ids: [${matchedResponses.slice(0, 5).map((r: any) => r.rule_id).join(', ')}]`);
                  console.error(`   First rule content: action_text=${!!matchedResponses[0]?.action_text}, i18n_key=${!!matchedResponses[0]?.i18n_key}, reason_text=${!!matchedResponses[0]?.reason_text}, knowledge_text=${!!matchedResponses[0]?.knowledge_text}`);
                }
                console.error(`   NO_AUTHORIZED_DECISION — no graph-authorized decision is available.`);
                // Never manufacture a MONITOR / CULTURAL action merely because
                // the primary-decision shape is missing. That would turn a system
                // integrity failure into an agronomic recommendation.
                (rawDecisionOutput as any).status = 'NO_AUTHORIZED_DECISION';
                (rawDecisionOutput as any).primary_decision = undefined;
                (rawDecisionOutput as any).secondary_actions = [];
                (rawDecisionOutput as any).actions_returned = [];
                (rawDecisionOutput as any).prescription_allowed = false;
                (rawDecisionOutput as any).prescription_gate_reason = 'NO_AUTHORIZED_DECISION';
                (rawDecisionOutput as any).graph_gap =
                  (rawDecisionOutput as any).graph_gap ?? 'NO_AUTHORIZED_DECISION';
                (orchestratorResponse as any).type = 'CLARIFICATION_NEEDED';
                (orchestratorResponse as any).question = undefined;
                (orchestratorResponse as any).metadata = {
                  ...((orchestratorResponse as any).metadata ?? {}),
                  orchestrator_type: 'CLARIFICATION_NEEDED',
                  no_authorized_decision: true,
                  graph_gap: (rawDecisionOutput as any).graph_gap,
                  prescription_allowed: false,
                };
                console.log(`   📋 NO_AUTHORIZED_DECISION emitted; no synthetic agronomic action generated`);
              }
            }
          }
        } else {
          console.log(`   ✅ Primary decision invariant PASSED: action_type=${primaryDecision.action_type}, rule_id=${primaryDecision.rule_id || primaryDecision.application_details?.rule_id}`);
        }
      }
    } else {
      console.log(`   ⚠️ No decision_output present in orchestrator response`);
    }
    
    // STEP 2: Extract and audit with filter logging
    const { actions_returned, actions_filtered_out, audit_log, filter_trace } = extractAndAuditActionsWithFilterTrace(orchestratorResponse, traceId, detectedLanguage);
    
    // STEP 3: Log DURING filtering - each filter rule applied
    console.log(`\n🔬 [${traceId}] ─── DURING FILTERING: FILTER RULES APPLIED ───`);
    if (filter_trace && filter_trace.length > 0) {
      filter_trace.forEach((trace, idx) => {
        const icon = trace.passed ? '✅' : '❌';
        console.log(`   ${icon} Rule ${idx + 1}: ${trace.filter_name}`);
        console.log(`      Action: ${trace.action}`);
        console.log(`      Result: ${trace.passed ? 'PASSED' : 'BLOCKED'}`);
        if (!trace.passed) {
          console.log(`      Reason: ${trace.reason}`);
          console.log(`      Category: ${trace.category}`);
        }
      });
    } else {
      console.log(`   ℹ️ No explicit filter rules applied (direct pass-through)`);
    }
    
    // STEP 4: Log AFTER filtering - what PASSED and what was BLOCKED
    console.log(`\n🔬 [${traceId}] ─── AFTER FILTERING: FINAL RESULTS ───`);
    console.log(`   ✅ PASSED Actions: ${actions_returned?.length || 0}`);
    console.log(`   ❌ BLOCKED Actions: ${actions_filtered_out?.length || 0}`);
    
    if (actions_returned && actions_returned.length > 0) {
      console.log(`   ─── PASSED RECOMMENDATIONS ───`);
      actions_returned.forEach((action, idx) => {
        console.log(`   ${idx + 1}. [PASSED] ${action.action_type || action.action}`);
        console.log(`      Product: ${action.product_name || 'N/A'}`);
        console.log(`      Priority: ${action.priority || 'N/A'}`);
        console.log(`      Rule ID: ${action.rule_id || 'N/A'}`);
      });
    }
    
    if (actions_filtered_out && actions_filtered_out.length > 0) {
      console.log(`   ─── BLOCKED ACTIONS (with explicit reasons) ───`);
      actions_filtered_out.forEach((filtered, idx) => {
        console.log(`   ${idx + 1}. [BLOCKED] ${filtered.action}`);
        console.log(`      Category: ${filtered.filter_category}`);
        console.log(`      Reason: ${filtered.reason}`);
        console.log(`      Blocked By Rule: ${filtered.blocked_by_rule || 'SYSTEM'}`);
        if (filtered.alternatives?.length > 0) {
          console.log(`      Alternatives: ${filtered.alternatives.join(', ')}`);
        }
      });
    }
    
    // Log filter category summary
    if (Object.keys(audit_log.filter_categories).length > 0) {
      console.log(`   ─── FILTER CATEGORY SUMMARY ───`);
      Object.entries(audit_log.filter_categories).forEach(([category, count]) => {
        console.log(`      ${category}: ${count} action(s) blocked`);
      });
    }
    
    if (audit_log.validation_errors.length > 0) {
      console.warn(`⚠️ [${traceId}] Validation Errors:`, audit_log.validation_errors);
    }
    console.log(`🔬 [${traceId}] ═══ FILTERING AUDIT END ═══\n`);
    
    // STEP 5: Check if ALL actions were filtered - generate special response
    const allActionsFiltered = orchestratorResponse.type === 'DECISION_PROVIDED' &&
      (!actions_returned || actions_returned.length === 0) &&
      (actions_filtered_out && actions_filtered_out.length > 0);
    
    // PHASE 5: LLM RESPONSE FORMATTING & DELIVERY
    console.log(`\n📝 [${traceId}] ═══ PHASE 5: LLM RESPONSE FORMATTING ═══`);
    
    let responseContent: string;
    let llmFormatterOutput: LLMFormatterOutput | null = null;
    let aiModelUsed: string | undefined;
    
    // Calculate remaining time for timeout protection (25s total budget, minus time spent so far)
    const timeSpentSoFar = Date.now() - startTime;
    const remainingTime = Math.max(25000 - timeSpentSoFar, 10000); // hard floor: 10s for formatting
    console.log(`   Time budget: ${remainingTime}ms remaining for response formatting`);
    
    // CRITICAL FIX: Check if Static Data Gate already handled this query
    const isStaticGateResponse =
      (orchestratorResponse.decision_output as any)?.metadata?.template_type === 'STATIC_DIRECT' ||
      (orchestratorResponse.communication as any)?.metadata?.source === 'STATIC_DATA_GATE';

    const isKnowledgePlaneResponse =
      (orchestratorResponse.decision_output as any)?.metadata?.brain_execution_mode === 'KNOWLEDGE' ||
      (orchestratorResponse.communication as any)?.metadata?.source === 'KNOWLEDGE_PLANE' ||
      (orchestratorResponse.decision_output as any)?.metadata?.response_source === 'KNOWLEDGE_PLANE';
    
    if (isStaticGateResponse) {
      // Static Gate already generated the response - use it directly
      console.log(`   📊 [StaticGate] Using pre-generated response (NO LLM needed)`);
      responseContent = (orchestratorResponse.communication as any)?.main_message?.full_text?.[detectedLanguage] ||
                        (orchestratorResponse.communication as any)?.main_message?.full_text?.en ||
                        'Information not available';
    } else if (isKnowledgePlaneResponse) {
      // Knowledge Plane is deterministic DB knowledge. Do not send it through
      // decision-action formatting, advisor cards, or decision-only heuristics.
      console.log(`   📚 [KnowledgePlane] Using deterministic response provider=${
        (orchestratorResponse.decision_output as any)?.metadata?.knowledge_provider || 'unknown'
      }`);
      responseContent =
        (orchestratorResponse.communication as any)?.main_message?.full_text?.[detectedLanguage] ||
        (orchestratorResponse.communication as any)?.main_message?.full_text?.en ||
        String((orchestratorResponse.decision_output as any)?.knowledge_result?.response || '').trim() ||
        'Verified information is not available for this question.';
    } else if (allActionsFiltered) {
      // Special response when all actions were filtered
      console.log(`   ⚠️ ALL actions filtered - generating explanation response`);
      responseContent = generateAllActionsFilteredResponse(actions_filtered_out, detectedLanguage);
    } else if (
      orchestratorResponse.type === 'DECISION_PROVIDED' &&
      orchestratorResponse.decision_output &&
      // T1 — DECISION_PROVIDED HARD INVARIANT (SAFETY CRITICAL)
      !(() => {
        const _do: any = orchestratorResponse.decision_output;
        const backed =
          (Array.isArray(actions_returned) && actions_returned.length > 0) ||
          !!_do?.metadata?.winner_rule_id ||
          !!_do?.winner_rule?.rule_id ||
          (Array.isArray((orchestratorResponse.metadata as any)?.rules_applied) &&
            ((orchestratorResponse.metadata as any)!.rules_applied as any[]).length > 0);
        if (!backed) {
          console.error(
            `[DECISION_WITHOUT_DB_BACKING][${traceId}] type=DECISION_PROVIDED actions=0 ` +
              `winner_rule=NONE rules_applied=0 action=llm_formatter_suppressed`,
          );
        }
        return !backed;
      })()
    ) {
      // PHASE-14: Check for Stage Fallback Response first
      const decisionOutput = orchestratorResponse.decision_output as any;
      if (decisionOutput.status === 'STAGE_FALLBACK' && decisionOutput.stage_fallback_message) {
        console.log(`   🌱 [STAGE_FALLBACK] Using stage-aware fallback response`);
        responseContent = decisionOutput.stage_fallback_message;
        // Skip LLM formatting - stage fallback is already formatted
      } else {
      // PHASE 5: Use LLM to format rule engine recommendations
      console.log(`   🤖 Using LLM formatter for natural language generation`);
      
      try {
        // FIX: Build land context for LLM with fallback chain
        const lockedCropCtx = (orchestratorResponse.decision_output as any)?.metadata?.lockedCropContext ||
                              (orchestratorResponse.metadata as any)?.lockedCropContext;
        
        const landContext = orchestratorResponse.dataAudit?.land?.found ? {
          // Priority 1: From dataAudit (normal land-linked path)
          current_crop: orchestratorResponse.dataAudit.land.current_crop,
          growth_stage: orchestratorResponse.dataAudit.land.growth_stage,
          area_acres: orchestratorResponse.dataAudit.land.area_acres,
          days_since_sowing: orchestratorResponse.dataAudit.land.days_since_sowing,
          soil_health: orchestratorResponse.dataAudit?.soil_health?.found ? {
            nitrogen_kg_per_ha: orchestratorResponse.dataAudit.soil_health.nitrogen_kg_per_ha,
            phosphorus_kg_per_ha: orchestratorResponse.dataAudit.soil_health.phosphorus_kg_per_ha,
            potassium_kg_per_ha: orchestratorResponse.dataAudit.soil_health.potassium_kg_per_ha,
            ph_level: orchestratorResponse.dataAudit.soil_health.ph_level
          } : undefined,
          ndvi: orchestratorResponse.dataAudit?.ndvi?.found ? {
            value: orchestratorResponse.dataAudit.ndvi.latest_value,
            trend: orchestratorResponse.dataAudit.ndvi.trend
          } : undefined
        } : lockedCropCtx ? {
          // Priority 2: From lockedCropContext (OPTION_SELECTED path)
          current_crop: lockedCropCtx.crop_name,
          growth_stage: lockedCropCtx.growth_stage,
          days_since_sowing: lockedCropCtx.days_since_sowing,
          area_acres: lockedCropCtx.area_acres
        } : sessionState?.last_crop ? {
          // Priority 3: From sessionState (multi-turn continuity)
          current_crop: sessionState.last_crop,
          growth_stage: (sessionState as any)?.last_growth_stage || 'VEGETATIVE',
          days_since_sowing: 0,
        } : undefined;
        
        const landContextSource = orchestratorResponse.dataAudit?.land?.found ? 'dataAudit'
          : lockedCropCtx ? 'lockedCropContext'
          : sessionState?.last_crop ? 'sessionState' : 'NONE';
        // Phase H — SSOT_TRACE: surface every source that competed for crop/stage
        console.log(
          `[SSOT_TRACE][${traceId}] landContext_source=${landContextSource} ` +
            `dataAudit_crop=${orchestratorResponse.dataAudit?.land?.current_crop ?? 'NULL'} ` +
            `locked_crop=${lockedCropCtx?.crop_name ?? 'NULL'} ` +
            `session_last_crop=${sessionState?.last_crop ?? 'NULL'}`
        );
        if (landContext) {
          console.log(`      Crop: ${landContext.current_crop}, Stage: ${landContext.growth_stage}, Days: ${landContext.days_since_sowing}`);
        }
        
        // PHASE 11.1: CONTEXT AUTHORITY RECONCILIATION
        const renderContext = resolveFinalRenderContext(
          landContext,
          lockedCropCtx as CropContextAuthority | null | undefined,
          orchestratorResponse.dataAudit
        );
        
        // If authority override was applied, update landContext for downstream usage
        if (renderContext.authority_override_applied && landContext) {
          console.log(`   🔄 [Reconciliation] Updating landContext with authority values`);
          landContext.current_crop = renderContext.crop_name;
          // PHASE 1 — biological SSOT lock takes precedence over render authority for stage/DAS.
          if (!blockStageWriteIfLocked(landContext, 'render-authority-reconciliation', renderContext.growth_stage)) {
            landContext.growth_stage = renderContext.growth_stage;
            landContext.days_since_sowing = renderContext.days_since_sowing;
          }
        }
        
        // Use renderContext values for response generation (authority-reconciled)
        const finalCropName = renderContext.crop_name;
        const finalGrowthStage = renderContext.growth_stage;
        const finalDaysSinceSowing = renderContext.days_since_sowing;
        
        // PHASE 11 + P1-4: UNIFIED DECISION GATE - Single point of treatment validation
        
        // CRITICAL FIX: Extract symptom_keys from SSOT (decision_output) first
        const decisionOutput = orchestratorResponse.decision_output as Record<string, any> || {};
        const symptomKeysFromDecision = decisionOutput.symptom_keys || 
                                        decisionOutput.observation_keys ||
                                        decisionOutput.canonical_observations ||
                                        [];
        const symptomKeysFromMetadata = (orchestratorResponse.metadata as any)?.symptomKeys || [];
        const mergedSymptomKeys = [...new Set([...symptomKeysFromDecision, ...symptomKeysFromMetadata])];
        
        // CONFIDENCE BRIDGE: Extract symbolic confidence as SSOT for decision_confidence
        const rawSymbolicConfidence = (orchestratorResponse.decision_output as any)?.layered_rule_result
          ?.primary_decision?.weighted_confidence
          ?? (orchestratorResponse.decision_output as any)?.layered_rule_result
            ?.primary_decision?.confidence_score
          ?? 0;
        // BUG FIX: Guard against NaN from division-by-zero in rule evaluator
        const symbolicConfidence = isNaN(rawSymbolicConfidence) ? 0.5 : rawSymbolicConfidence;
        
        const unifiedGateInput: UnifiedGateInput = {
          authority_decision: (orchestratorResponse.decision_output as any)?.authority_decision || {
            authority: 'NONE',
            authority_status: 'UNCONFIRMED',
            treatments_allowed: false,
            reason: 'No authority resolved'
          },
          symbolic_decision: orchestratorResponse.decision_output as any,
          crop_name: finalCropName,
          growth_stage: finalGrowthStage,
          days_since_sowing: finalDaysSinceSowing,
          stage_source: (orchestratorResponse.metadata as any)?.stageSource || 'UNKNOWN',
          symptom_keys: mergedSymptomKeys,
          is_specific_symptom: !!(orchestratorResponse.decision_output as any)?.primary_decision?.target,
          clarification_turn_count: (orchestratorResponse.metadata as any)?.clarificationTurnCount || 0,
          pending_clarification: (orchestratorResponse.decision_output as any)?.clarification_needed || false,
          has_emergency_indicators: (orchestratorResponse.metadata as any)?.isEmergency || false,
          land_id: landId,
          decision_confidence: Math.round(symbolicConfidence * 100),  // Convert 0-1 to 0-100
          hypothesis_confidence: (orchestratorResponse.decision_output as any)?.hypothesis_result?.hypothesis_score ?? undefined
        } as any;
        
        // INVARIANT: If symbolic layer selected a primary decision, confidence must not be zero
        const primaryDecisionExists = !!((orchestratorResponse.decision_output as any)?.primary_decision?.rule_id ||
          (orchestratorResponse.decision_output as any)?.layered_rule_result?.primary_decision?.rule_id);
        
        if (primaryDecisionExists && symbolicConfidence === 0) {
          console.error(`🚨 [INVARIANT] Confidence pipeline inconsistency: primary_decision exists but symbolic_confidence=0`);
          console.error(`   Forcing minimum confidence of 0.5 to prevent decision suppression`);
          unifiedGateInput.decision_confidence = 50;  // Safe floor
        }
        
        console.log(`   📊 [ConfidenceBridge] symbolic_confidence=${symbolicConfidence.toFixed(3)} -> decision_confidence=${unifiedGateInput.decision_confidence}`);
        console.log(`   🔍 [UnifiedGate] Input: crop=${finalCropName}, stage=${finalGrowthStage}, DAS=${finalDaysSinceSowing}, symptoms=${mergedSymptomKeys.length}`);
        
        // FIX 1: Read gate result from orchestrator if already evaluated there (avoid duplicate gate)
        const orchestratorGateResult = (orchestratorResponse.metadata as any)?.gate_result;
        let unifiedGateResult: any;
        
        if (orchestratorGateResult && orchestratorGateResult.gate_status) {
          // Gate already evaluated in orchestrator — use that result
          console.log(`   🔄 [UnifiedGate] Using pre-evaluated gate from orchestrator`);
          unifiedGateResult = orchestratorGateResult;
        } else {
          // Backward compat: evaluate gate here if orchestrator didn't provide it
          const rawGateResult = evaluateUnifiedGate(unifiedGateInput);
          
          // Apply suppression guard to prevent silent recommendation drops
          const decisionOutputSsot = orchestratorResponse.decision_output as Record<string, any> || {};
          const symbolicDecisionForGuard = {
            decision_brain_source: (orchestratorResponse as any).decision_brain_source || decisionOutputSsot.decision_brain_source,
            // SSOT: Use decision_output fields first, fallback to metadata
            rules_fired: decisionOutputSsot.rules_applied || 
                         decisionOutputSsot.layered_rule_result?.rules_applied || 
                         (orchestratorResponse.metadata as any)?.rulesFired || [],
            actions_returned: decisionOutputSsot.actions_returned || 
                              (orchestratorResponse.metadata as any)?.actionsReturned || [],
            matched_responses: decisionOutputSsot.matched_responses || 
                               (orchestratorResponse.metadata as any)?.matchedResponses || []
          };
          
          console.log(`   🔍 [SuppressionGuard] SSOT check: rules=${symbolicDecisionForGuard.rules_fired?.length || 0}, actions=${symbolicDecisionForGuard.actions_returned?.length || 0}, responses=${symbolicDecisionForGuard.matched_responses?.length || 0}`);
          
          unifiedGateResult = applySuppressionGuard(rawGateResult, symbolicDecisionForGuard);
        }
        
        console.log(`   🚦 [UnifiedGate] ${unifiedGateResult.gate_status === 'PASS' ? '✅ PASS' : unifiedGateResult.gate_status === 'EMERGENCY_BYPASS' ? '🚨 EMERGENCY' : '🚫 ' + unifiedGateResult.gate_status}`);
        console.log(`      Response Mode: ${unifiedGateResult.response_mode}`);
        console.log(`      Action: ${unifiedGateResult.gate_action}`);
        console.log(`      Reason: ${unifiedGateResult.reason}`);
        if (unifiedGateResult.reason?.includes('Suppression guard')) {
          console.log(`      ✅ SUPPRESSION GUARD ACTIVATED - recommendations preserved`);
        }
        
        // If unified gate blocks treatments, use appropriate fallback response
        if (!unifiedGateResult.treatments_allowed) {
          console.log(`   ⚠️ Unified gate blocked treatments - using ${unifiedGateResult.response_mode} response`);
          
          if (unifiedGateResult.response_mode === ResponseMode.DIAGNOSTIC_ESCALATION) {
            // Q3 — SSOT propagation invariant. Before committing to an
            const _q3Ssot = getSessionSSOT(orchestratorResponse, orch);
            const _intentCodeResolved =
              _q3Ssot?.intent_code ??
              (orchestratorResponse as any)?.metadata?.intent_code ??
              (orchestratorResponse as any)?.intent ??
              (orch as any)?._lastIntentCode ??
              null;
            const _q3Crop = _q3Ssot?.crop_code ?? finalCropName;
            const _q3Stage = _q3Ssot?.growth_stage ?? finalGrowthStage;
            const _q3Das = typeof _q3Ssot?.days_since_sowing === 'number'
              ? _q3Ssot.days_since_sowing
              : finalDaysSinceSowing;
            const _ssotLockValid = !!(
              _q3Crop && _q3Stage &&
              typeof _q3Das === 'number' && _intentCodeResolved
            );
            if (_ssotLockValid && (orchestratorResponse.type as string) !== 'CLARIFICATION_QUESTION') {
              try {
                const _rescue = await attemptDbClarificationRescue(orchestratorResponse, {
                  supabase,
                  // 2026-08-04 — lane + context threading so the applicability gate can enforce.
                  // Mirrors the resolution chain used at orchestrator.ts:3486.
                  cultivation_method:
                    (orchestratorResponse as any)?.metadata?.canonicalContext?.cultivation_method ??
                    (orchestratorResponse as any)?.metadata?.biological_state?.cultivation_method ??
                    (orchestratorResponse as any)?.dataAudit?.land?.cultivation_method ??
                    null,
                  canonical_context:
                    (orchestratorResponse as any)?.metadata?.canonicalContext ?? null,
                  biological_state:
                    (orchestratorResponse as any)?.metadata?.biological_state ??
                    (orchestratorResponse as any)?.dataAudit?.land?.biological_state ??
                    null,
                  cropCode: _q3Crop,
                  growthStage: _q3Stage,
                  language: _q3Ssot?.language ?? detectedLanguage,
                  traceId,
                  intentCode: _intentCodeResolved,
                  daysSinceSowing: _q3Das,
                  realObservationCount: Array.isArray((orch as any)?._lastRealObservations)
                    ? (orch as any)._lastRealObservations.length
                    : 0,
                  graphReason: (orch as any)?._graphScopeBlocked?.reason ?? null,
                  session_ssot: _q3Ssot,
                } as any);

                if (_rescue.rescued) {
                  console.log(
                    `   ✅ [Q3] DB clarification rescue before escalation site=${_rescue.site} options=${_rescue.option_count}`,
                  );
                }
              } catch (e) {
                console.warn(`   ⚠️ [Q3] rescue attempt failed: ${(e as Error).message}`);
              }
            } else if (!_ssotLockValid) {
              console.error(
                `[INVARIANT_VIOLATION] site=OBSERVATION_CONTRACT_DEGRADE reason=SSOT_LOCK_LOST field=${!_q3Crop ? 'crop_code' : !_q3Stage ? 'growth_stage' : typeof _q3Das !== 'number' ? 'days_since_sowing' : 'intent_code'} trace=${traceId}`,
              );
            }

            // NEW: Expert-quality diagnostic escalation response
            console.log(`   🔬 DIAGNOSTIC_ESCALATION - generating expert response with hypotheses`);

            
            const escalationInput: DiagnosticEscalationInput = {
              language: detectedLanguage,
              crop_name: finalCropName || 'Unknown',
              growth_stage: finalGrowthStage || 'Unknown',
              days_since_sowing: finalDaysSinceSowing,
              symptom_keys: (orchestratorResponse.metadata as any)?.symptomKeys || [],
              matched_rules: (orchestratorResponse.metadata as any)?.matchedRules || [],
              current_confidence: unifiedGateResult.diagnostic_escalation?.current_confidence || 0.4,
              treatment_threshold: unifiedGateResult.diagnostic_escalation?.threshold_for_treatment || 0.7
            };
            
            responseContent = generateDiagnosticEscalationResponse(
              unifiedGateResult.diagnostic_escalation!,
              escalationInput
            );
            
            // Mark orchestrator response as DIAGNOSTIC_ESCALATION for frontend,
            // FIX 3 (2026-08-26): only when the card actually carries >=2 options.
            const _escOptionCount =
              (((orchestratorResponse as any)?.question?.options ?? []) as any[])
                .filter((o: any) => o && (o.observation_key || o.value)).length;
            if ((orchestratorResponse.type as string) !== 'CLARIFICATION_QUESTION' && _escOptionCount >= 2) {
              orchestratorResponse.type = 'DIAGNOSTIC_ESCALATION' as any;
              orchestratorResponse.metadata = {
                ...orchestratorResponse.metadata,
                diagnostic_escalation: unifiedGateResult.diagnostic_escalation,
                // @ts-ignore -- metadata is a loosely-typed record at runtime
                orchestrator_type: 'DIAGNOSTIC_ESCALATION'
              } as any;
            } else if ((orchestratorResponse.type as string) !== 'CLARIFICATION_QUESTION') {
              console.warn(
                `[ESCALATION_SUPPRESSED_LOW_OPTIONS] site=unified_gate options=${_escOptionCount} action=fall_through_to_advisory`,
              );
            } else {
              console.log('   ⏭️ Skipping DIAGNOSTIC_ESCALATION mark — observation-contract already promoted CLARIFICATION_QUESTION');
            }

          } else {
            // 2026-12-22 — the young-crop monitoring text is gone with the young-crop gate (decision/unified-decision-gate.ts).
            // Every remaining non-treatment mode uses the observation response.
            responseContent = generateObservationOnlyResponse(
              detectedLanguage,
              finalCropName,
              unifiedGateResult.reason
            );
          }
          
          // Skip LLM formatting - use gate-generated response
          console.log(`   📋 Using unified gate fallback response (no LLM)`);
          if (renderContext.authority_override_applied) {
            console.log(`   ✅ Authority override ensured correct crop context in fallback response`);
          }

          // Second observation-selector contract pass — the unified gate may
          try {
            const _orchAnyForCtx2: any = orch as any;
            const _graphScopeBlockedMeta2 = _orchAnyForCtx2?._graphScopeBlocked ?? null;
            const _realObservationCountForContract2 = Array.isArray(_orchAnyForCtx2?._lastRealObservations)
              ? _orchAnyForCtx2._lastRealObservations.length
              : (Array.isArray((orchestratorResponse as any)?.metadata?.real_observations)
                  ? (orchestratorResponse as any).metadata.real_observations.length
                  : 0);
            const _postGate = await ensureObservationSelectorContract(orchestratorResponse, {
              supabase,
              // 2026-08-04 — lane + context threading so the applicability gate can enforce.
              // Mirrors the resolution chain used at orchestrator.ts:3486.
              cultivation_method:
                (orchestratorResponse as any)?.metadata?.canonicalContext?.cultivation_method ??
                (orchestratorResponse as any)?.metadata?.biological_state?.cultivation_method ??
                (orchestratorResponse as any)?.dataAudit?.land?.cultivation_method ??
                null,
              canonical_context:
                (orchestratorResponse as any)?.metadata?.canonicalContext ?? null,
                // 2026-08-12 — F4 router IOM candidate codes (see site 1).
                observationCandidateCodes:
                  (orch as any)?.__observationCandidateCodes ?? [],
              biological_state:
                (orchestratorResponse as any)?.metadata?.biological_state ??
                (orchestratorResponse as any)?.dataAudit?.land?.biological_state ??
                null,
              cropCode:
                finalCropName ??
                (orchestratorResponse as any)?.dataAudit?.land?.current_crop ??
                (orchestratorResponse as any)?.metadata?.canonicalContext?.crop_code ??
                null,
              growthStage:
                finalGrowthStage ??
                (orchestratorResponse as any)?.dataAudit?.land?.growth_stage ??
                (orchestratorResponse as any)?.metadata?.canonicalContext?.growth_stage ??
                null,
              language: detectedLanguage,
              traceId,
              intentCode:
                (orchestratorResponse as any)?.metadata?.intent_code ??
                (orchestratorResponse as any)?.intent ??
                _orchAnyForCtx2?._lastIntentCode ??
                null,
              daysSinceSowing:
                finalDaysSinceSowing ??
                (orchestratorResponse as any)?.dataAudit?.land?.days_since_sowing ??
                null,
              realObservationCount: _realObservationCountForContract2,
              graphReason: _graphScopeBlockedMeta2
                ? `INSUFFICIENT_EVIDENCE:${_graphScopeBlockedMeta2.reason ?? 'NO_HYPOTHESIS_SURVIVED_DB_GATES'}`
                : 'INSUFFICIENT_EVIDENCE',
            });
            if (_postGate.promoted || _postGate.hydrated) {
              console.log(
                `[OBSERVATION_CONTRACT_POSTGATE] trace=${traceId} promoted=${_postGate.promoted} hydrated=${_postGate.hydrated} options=${_postGate.option_count} reason=${_postGate.reason}`,
              );
              // If we promoted to CLARIFICATION_QUESTION, prefer the question
              // text over the gate-generated escalation content.
              if ((orchestratorResponse as any).type === 'CLARIFICATION_QUESTION') {
                const q = (orchestratorResponse as any).question;
                if (q && typeof q === 'object' && (q.text_en || q.text)) {
                  responseContent = String(q[`text_${detectedLanguage}`] || q.text_en || q.text || responseContent);
                }
              }
            }
          } catch (postGateErr) {
            if ((postGateErr as Error).message?.startsWith('OBSERVATION_CONTRACT_VIOLATION')) {
              console.error(`[OBSERVATION_CONTRACT_POSTGATE] ${(postGateErr as Error).message}`);
            } else {
              console.warn(`[OBSERVATION_CONTRACT_POSTGATE] non-fatal: ${(postGateErr as Error).message}`);
            }
          }
        } else {
          // PRESCRIPTION GATE PASSED - Continue with LLM formatting
          
          // SANITY CHECK: Prevent impossible stage calculations before LLM formatting
          // Uses reconciled values from renderContext
          const daysAfterSowing = finalDaysSinceSowing;
          const currentGrowthStage = finalGrowthStage?.toUpperCase();
          
          if (daysAfterSowing !== undefined && currentGrowthStage) {
            const impossibleHarvest = 
              (currentGrowthStage === 'HARVEST' || currentGrowthStage === 'MATURITY') && 
              daysAfterSowing < 100; // No crop harvests before 100 DAS
            
            if (impossibleHarvest) {
              console.error(`🚨 SANITY CHECK FAILED: ${currentGrowthStage} stage for ${daysAfterSowing} DAS crop`);
              console.error(`   Overriding to GERMINATION stage in landContext`);
              
              // Override to safe stage in landContext for LLM
              // PHASE 1 — biological SSOT lock wins; only the resolver may set stage.
              if (landContext) {
                if (!blockStageWriteIfLocked(landContext, 'sanity-check-impossible-harvest', 'GERMINATION')) {
                  landContext.growth_stage = 'GERMINATION';
                }
              }

              // Also fix in dataAudit if present (only when SSOT is not locked)
              if (orchestratorResponse.dataAudit?.land && !isBiologicalStateLocked(landContext)) {
                orchestratorResponse.dataAudit.land.growth_stage = 'GERMINATION';
              }
            }
          }
        
          // Ensure decision_output includes rich SSOT fields (action_text/reason_text/knowledge_text)
          // so narration can always be generated from decision_rules, not templates.
          const decisionOutputForFormatting = orchestratorResponse.decision_output;
          hydrateDecisionOutputRichText(decisionOutputForFormatting);

          // ── Load farmer profile + respectful addressing (presentation-only)
          let farmerAddressing: FarmerAddressing | undefined;
          try {
            const profile = await farmerProfilePromise;
            farmerAddressing = getFarmerAddressing({
              language: profile.language || detectedLanguage,
              state: profile.state,
              gender: profile.gender,
              farmer_name: profile.farmer_name,
            });
            // Resolution chain: land_crops.farming_type wins; farmers.farming_preference is the fallback.
            const profilePreference = normalizeFarmingPreference((profile as any).farming_preference);
            if (farmingMode !== 'unset') {
              farmingPreference = farmingModeToPreference(farmingMode);
            } else {
              farmingPreference = profilePreference;
              farmingMode = preferenceToFarmingMode(profilePreference);
            }
            console.log(`👤 [Addressing] ${farmerAddressing.primary} (${farmerAddressing.gender}/${profile.state || 'no-state'}) for lang=${detectedLanguage}, farming_preference=${farmingPreference}`);
          } catch (e) {
            console.warn('[Addressing] load failed:', (e as Error).message);
          }

          const formatterInput: LLMFormatterInput = {
            farmer_message: userMessageContent,
            language: detectedLanguage,
            decision_output: decisionOutputForFormatting,
            land_context: landContext,
            data_audit: orchestratorResponse.dataAudit,
            trace_id: traceId,
            supabase_client: supabase,
            farmer_id: finalFarmerId, // 2026-09-27 — usage-ledger attribution for brain.format
            market_product_memo: marketProductMemo,
            farming_preference: farmingPreference,
            farmer_addressing: farmerAddressing,
          };
          
          // Call LLM formatter with timeout protection
          const formatterPromise = formatRecommendationsWithLLM(formatterInput);
          const timeoutPromise = new Promise<LLMFormatterOutput>((_, reject) => {
            setTimeout(() => reject(new Error('LLM formatter timeout')), remainingTime - 2000);
          });
          
          llmFormatterOutput = await Promise.race([formatterPromise, timeoutPromise]);
          responseContent = llmFormatterOutput.formatted_response;
          aiModelUsed = llmFormatterOutput.ai_model_used;
          
          console.log(`   ✅ LLM formatting complete: ${llmFormatterOutput.source} (${llmFormatterOutput.processing_time_ms}ms)`);
          console.log(`   📊 Sections: ${llmFormatterOutput.sections_included.join(', ')}`);
          
          // SOURCE VALIDATION GATE - Final check before response delivery
          if (llmFormatterOutput.validation_passed === false) {
            console.error(`🚫 [SOURCE VALIDATION] LLM output validation failed!`);
            console.error(`   Violations: ${llmFormatterOutput.validation_violations?.join(', ')}`);
            
            // Use template fallback instead of potentially incorrect LLM output
            console.log(`   📋 Falling back to template-based response for safety`);
            
            if ((orchestratorResponse.decision_output as any)?.primary_decision) {
              responseContent = sanitizeFarmerResponse(await buildFormattedRecommendationsList(
                orchestratorResponse.decision_output, 
                detectedLanguage,
                supabase,
                marketProductMemo,
                farmingPreference as any
              ));
            } else {
              responseContent = await getResponseContent(orchestratorResponse, detectedLanguage);
            }
          }
        } // End of prescription gate allowed block
        
      } catch (formatterError) {
        const _isTimeout = (formatterError as Error)?.message === 'LLM formatter timeout';
        if (_isTimeout) {
          console.error(`[LLM_FORMATTER_TIMEOUT ms=${remainingTime - 2000}]`);
        }
        console.error(`   ❌ LLM formatter failed:`, formatterError);
        // Fallback to template-based response
        console.log(`   📋 Falling back to template-based response`);
        
        // CRITICAL FIX: When LLM times out, build response directly from decision_output
        // instead of relying on potentially incomplete FarmerCommunication
        if ((orchestratorResponse.decision_output as any)?.primary_decision) {
          console.log(`   📋 Using buildFormattedRecommendationsList for complete response`);
          responseContent = sanitizeFarmerResponse(await buildFormattedRecommendationsList(
            orchestratorResponse.decision_output, 
            detectedLanguage,
            supabase,
            marketProductMemo,
            farmingPreference as any
          ));
        } else {
          responseContent = await getResponseContent(orchestratorResponse, detectedLanguage);
        }

        // The deterministic builder emits English. Never ship English to a
        // non-English farmer on the timeout path — force-translate with the
        // same dosage-gated path used on the happy path.
        if (detectedLanguage !== 'en' && responseContent) {
          try {
            const _fbPre = responseContent;
            const NON_LATIN = new Set(['hi','mr','bn','ta','te','kn','ml','gu','pa','or','as','ne','ur']);
            const asciiRatio = (s: string) => {
              const letters = (s.match(/\p{L}/gu) || []).length;
              if (!letters) return 0;
              return (s.match(/[A-Za-z]/g) || []).length / letters;
            };
            let _fbTranslated = await forceTranslateResponse(_fbPre, detectedLanguage, { db: supabase, farmerId: finalFarmerId, traceId });
            // FIX B: a "translation" that is still mostly ASCII means the LLM
            // echoed English — retry once on the core action/reason sections.
            if (NON_LATIN.has(detectedLanguage) && asciiRatio(_fbTranslated) > 0.30) {
              console.warn(`[FALLBACK_TRANSLATED] ascii_ratio=${asciiRatio(_fbTranslated).toFixed(2)} — retrying once`);
              const _core = _fbPre.split('\n').filter((l) => /Action|Reason|🧾|🔍|📋/.test(l)).join('\n') || _fbPre;
              const _retry = await forceTranslateResponse(_core, detectedLanguage, { db: supabase, farmerId: finalFarmerId, traceId });
              if (asciiRatio(_retry) <= asciiRatio(_fbTranslated)) _fbTranslated = _retry;
            }
            const _fidelityOk = verifyTranslationFidelity(_fbPre, _fbTranslated, actions_returned);
            if (_fidelityOk) {
              responseContent = _fbTranslated;
            } else if (NON_LATIN.has(detectedLanguage)) {
              // Never ship the raw English blob: keep the least-English variant.
              responseContent = asciiRatio(_fbTranslated) < asciiRatio(_fbPre) ? _fbTranslated : _fbPre;
            } else {
              responseContent = _fbPre;
            }
            console.log(`[FALLBACK_TRANSLATED lang=${detectedLanguage} fidelity=${_fidelityOk}]`);
          } catch (fbErr) {
            console.warn(`[FALLBACK_TRANSLATED] failed: ${(fbErr as Error).message}`);
          }
        }
      }
      } // End of STAGE_FALLBACK else block
    } else {
      // R4b · Layer 14 — DB-first fallback for empty CLARIFICATION_QUESTION.
      try {
        const response: any = orchestratorResponse as any;
        const _l14Ssot = getSessionSSOT(response, orch);
        const _isClarification = response?.type === 'CLARIFICATION_QUESTION';
        const _hasComm = !!response?.communication?.main_message
          && Object.keys(response.communication.main_message).length > 0;
        const _hasOptions = (Array.isArray(response?.options) && response.options.length > 0)
          || (Array.isArray(response?.question?.options) && response.question.options.length > 0);

        if (_isClarification && !_hasComm && !_hasOptions && _l14Ssot) {
          const _lang = _l14Ssot.language || 'en';

          // 1. Load fallback questions using the same DB-driven mapper as R3.
          const _rescueResult = await attemptDbClarificationRescue(response, {
            supabase,
            // 2026-08-04 — lane + context threading so the applicability gate can enforce.
            // Mirrors the resolution chain used at orchestrator.ts:3486.
            cultivation_method:
              (response as any)?.metadata?.canonicalContext?.cultivation_method ??
              (response as any)?.metadata?.biological_state?.cultivation_method ??
              (response as any)?.dataAudit?.land?.cultivation_method ??
              null,
            canonical_context:
              (response as any)?.metadata?.canonicalContext ?? null,
            biological_state:
              (response as any)?.metadata?.biological_state ??
              (response as any)?.dataAudit?.land?.biological_state ??
              null,
            cropCode: _l14Ssot.crop_code,
            growthStage: _l14Ssot.growth_stage,
            language: _lang,
            traceId: _l14Ssot.trace_id,
            intentCode: _l14Ssot.intent_code,
            daysSinceSowing: _l14Ssot.days_since_sowing,
            realObservationCount: Array.isArray((orch as any)?._lastRealObservations)
              ? (orch as any)._lastRealObservations.length
              : 0,
            graphReason: (response?.decision_output as any)?.graph_gap ?? null,
            session_ssot: _l14Ssot,
          } as any);

          // 2. Load intro sentence template from system_config (DB, pre-translated).
          let _introText: string | null = null;
          try {
            const { data: _introRow } = await supabase
              .from('system_config')
              .select('config_key, config_value')
              .in('config_key', [`clarification_intro_${_lang}`, 'clarification_intro_en']);
            const _byKey = new Map<string, any>();
            for (const r of _introRow ?? []) _byKey.set(String(r.config_key), r.config_value);
            const _pick = _byKey.get(`clarification_intro_${_lang}`) ?? _byKey.get('clarification_intro_en') ?? null;
            _introText = typeof _pick === 'object' && _pick !== null ? (_pick.value ?? null) : (_pick ?? null);
          } catch (introErr) {
            console.warn(`[POSTPROC_DB_FALLBACK] intro load failed: ${(introErr as Error).message}`);
          }

          // 3. Populate response.communication with DB intro text (never a raw i18n key).
          if (_introText) {
            response.communication = response.communication && typeof response.communication === 'object'
              ? response.communication
              : {};
            response.communication.main_message = {
              text: String(_introText),
              language: _lang,
              source: 'system_config',
            };
            console.log(
              `[POSTPROC_DB_FALLBACK] site=intro_from_system_config intent=${_l14Ssot.intent_code} ` +
              `language=${_lang} rescue_options=${_rescueResult?.option_count ?? 0} trace=${_l14Ssot.trace_id}`,
            );
          } else {
            console.error(
              `[POSTPROC_DB_FALLBACK] MISSING SYSTEM_CONFIG intro clarification_intro_${_lang} / clarification_intro_en — ` +
              `frontend may render raw key. Seed system_config with R5.`,
            );
          }
        }
      } catch (l14Err) {
        console.warn(`[POSTPROC_DB_FALLBACK] non-fatal: ${(l14Err as Error).message}`);
      }

      // Non-decision responses (clarification, photo request, etc.)
      responseContent = await getResponseContent(orchestratorResponse, detectedLanguage);

    }
    
    // Verify language consistency
    const responseHasTargetLanguage = verifyLanguageConsistency(responseContent, detectedLanguage);
    console.log(`   🌐 Language Check: input=${detectedLanguage}, response_matches=${responseHasTargetLanguage}`);
    
    if (!responseHasTargetLanguage && detectedLanguage !== 'en') {
      console.log(`   🔄 Response not in target language, applying translation`);
      const _preTranslate = responseContent;
      const _translated = await forceTranslateResponse(responseContent, detectedLanguage, { db: supabase, farmerId: finalFarmerId, traceId });
      // Deterministic safety gate: never ship a rewrite that altered/dropped a
      // dosage number or symbolic product name.
      responseContent = isKnowledgePlaneResponse
        ? (verifyKnowledgeTranslationFidelity(_preTranslate, _translated) ? _translated : _preTranslate)
        : (verifyTranslationFidelity(_preTranslate, _translated, actions_returned) ? _translated : _preTranslate);
    }

    
    // PHASE 6 (POST-LLM): NARRATION BREACH VALIDATION
    const symbolicProducts = actions_returned?.filter((a: any) => a.product_name && a.product_name !== 'N/A') || [];
    if (!isKnowledgePlaneResponse && symbolicProducts.length === 0 && responseContent) {
      const dosagePattern = /\d+\s*(ml|g|kg|l|gm|gram|liter|litre|मिली|ग्रॅम|किलो|लिटर)\b/gi;
      const dosageMatches = responseContent.match(dosagePattern);
      if (dosageMatches && dosageMatches.length > 0) {
        console.error(`🚨 [NARRATION_BREACH] LLM injected ${dosageMatches.length} dosage(s) without symbolic product authorization!`);
        console.error(`   Unauthorized dosages: ${dosageMatches.join(', ')}`);
        console.error(`   Symbolic products count: 0`);
        console.error(`   Action: Stripping unauthorized dosage content`);
        // Strip dosage patterns from response
        responseContent = responseContent.replace(dosagePattern, '[dosage removed]');
      }
    }
    
    // ─────────────────────────────────────────────────────────────────────
    // P0-B.3 + P0-C — ZERO-CODE HONESTY GUARD (no generic English template).
    // When the symbolic brain produced NOTHING (no DB actions, no decision
    // output, no clarification options and no symbolic codes) we must not ship
    // a confident-looking generic answer. Emit an honest, DB-sourced message
    // ALREADY IN THE FARMER'S LANGUAGE (system_config not_understood_<lang>)
    // so forceTranslate never has to run. No agronomy is asserted here.
    // 2026-12-06 — English rule texts (decision_rules.action_text) rendered by the schedule-position
    // reply below. They are database text, so the dosage provenance gate further down counts them as
    // DB-backed; without this any Latin-digit dose in that reply was "unbacked" and the reply was
    // replaced by the validation-failure fallback.
    let _schedulePositionDbText = '';
    // 2026-12-07 — FIELD WATER CHECK. A water question (intent scoped to `irrigation`) reads the
    // land's own water records (decision/field-water-check.ts) on every path. It is placed after
    // the field facts in the "understood, no rule" reply below; on any other path it is added after
    // the reply text and as the first advisor-card note (further down, after the card is built).
    let _waterCheck: { header: string; blocks: string[]; placed: boolean } | null = null;
    try {
      const _ws: any = getSessionSSOT(orchestratorResponse, orch);
      // 2026-12-13 — not on the turn where the farmer answers a card: the check was shown with the question,
      // and the answer can contradict it (live 12 Dec, wheat: "yellowing after waterlogging" was followed by
      // "the soil is drying, give water in 1–2 days"). Same signal the session transition reads below.
      const _cardAnswerTurn =
        ((orchestratorResponse as any)?.session_state_update
          ?? (orchestratorResponse.metadata as any)?.session_state_update
          ?? (orchestratorResponse.decision_output as any)?.metadata?.session_state_update)?.clarification_answered === true;
      if (_cardAnswerTurn) console.log(`[FIELD_WATER_CHECK_SKIP][${traceId}] reason=card_answer_turn intent=${_ws?.intent_code ?? 'none'}`);
      if (_ws?.land_id && _ws?.intent_code && !_cardAnswerTurn) {
        const _wl = (detectedLanguage || 'en').toLowerCase();
        const _wc = await loadFieldWaterCheck(supabase, {
          landId: _ws.land_id,
          intentCode: _ws.intent_code,
          language: _wl,
          cropLabel: _ws.crop_code ?? null,
          traceId,
        });
        if (_wc) {
          const _wai = { db: supabase, farmerId: finalFarmerId, traceId };
          const [_wHeader, ..._wBlocks] = await Promise.all([
            translateBlockChecked(_wc.header, _wl, _wai, 'FIELD_WATER_CHECK'),
            ..._wc.blocks.map((b) => (b.localized ? Promise.resolve(b.text) : translateBlockChecked(b.text, _wl, _wai, 'FIELD_WATER_CHECK'))),
          ]);
          _waterCheck = { header: _wHeader, blocks: _wBlocks, placed: false };
        }
      }
    } catch (_wcErr) {
      console.warn(`[FIELD_WATER_CHECK_SKIP][${traceId}] err=${(_wcErr as Error).message}`);
    }
    // 2026-12-28 — question lane: every block is put into the farmer's language on its own and kept only when its numbers survive.
    {
      const _qb = (orchestratorResponse.metadata as any)?.text_blocks;
      if (Array.isArray(_qb) && _qb.length > 0) {
        const _ql = (detectedLanguage || 'en').toLowerCase();
        const _qt = await Promise.all(_qb.map((b: string) => translateBlockChecked(b, _ql, { db: supabase, farmerId: finalFarmerId, traceId }, 'QUESTION_LANE')));
        responseContent = _qt.join('\n\n');
        _schedulePositionDbText = _qb.join('\n\n');
        try { (orchestratorResponse as any)._skipForceTranslate = true; } catch { /* noop */ }
      }
    }
    try {
      const _zc: any = orchestratorResponse as any;
      const _noActions = !Array.isArray(actions_returned) || actions_returned.length === 0;
      const _noDecision = !_zc?.decision_output
        || Object.keys(_zc.decision_output || {}).length === 0;
      const _noOptions = !(Array.isArray(_zc?.options) && _zc.options.length > 0)
        && !(Array.isArray(_zc?.question?.options) && _zc.question.options.length > 0);
      const _noCodes = !(Array.isArray(_zc?.observation_codes) && _zc.observation_codes.length > 0);

      if (_noActions && _noDecision && _noOptions && _noCodes) {
        const _lang = (detectedLanguage || 'en').toLowerCase();
        let _msg: string | null = null;
        // 2026-12-06 — UNDERSTOOD, BUT NO RULE FOR TODAY'S STAGE. A direct question the brain
        // classified (its intent has a direct_intent_rule_scope row) is NOT "not understood".
        // Reply with the field facts and the schedule position read from decision_rules
        // (nearest in-scope row before today, nearest after). Nothing is offered as today's action.
        let _positionReply: string | null = null;
        try {
          const _zs: any = getSessionSSOT(orchestratorResponse, orch);
          if (_zs?.crop_code && _zs?.intent_code && _zs?.land_id) {
            const { data: _regRow } = await supabase
              .from('v_land_region').select('region_code').eq('land_id', _zs.land_id).maybeSingle();
            const _pos = await selectSchedulePosition(supabase, {
              cropCode: _zs.crop_code,
              growthStage: _zs.growth_stage,
              das: _zs.days_since_sowing,
              cultivationMethod: _zs.cultivation_method ?? null,
              regionCode: (_regRow as any)?.region_code ?? null,
              intentCode: _zs.intent_code,
              traceId,
            });
            // 2026-12-07 — a classified question whose type has no direct-lane scope (for example a
            // symptom question on a crop with no rows yet) is also "understood, nothing in the records":
            // it gets the same honest reply with the field facts, never the "not understood" text.
            const _intentKnown = String(_zs.intent_code).trim().toUpperCase() !== 'UNKNOWN';
            if (_pos.in_scope || _intentKnown) {
              // 2026-12-28 — nothing before and nothing after: say honestly that there is no checked information
              const { readConfigText: _rct } = await import('./decision/config-reply-text.ts');
              const _honest = _pos.previous.length === 0 && _pos.next.length === 0 && !_waterCheck ? _rct('question_no_data_reply', _lang, traceId) : null;
              const _own = _honest ? await (await import('./decision/expert-answer.ts')).expertBlocks({ supabase, mode: 'question', question: userMessageContent,
                cropCode: String(_zs.crop_code), growthStage: _zs.growth_stage ?? null, das: _zs.days_since_sowing ?? null, regionCode: (_regRow as any)?.region_code ?? null, intent: String(_zs.intent_code), traceId }, _lang) : [];
              const _blocks = _own.length > 0 ? _own : _honest ? [_honest.text] : buildSchedulePositionReply(_zs, _pos);
              // English-only text — forceTranslateResponse() handles localization. Each block is
              // translated on its own (in parallel) and kept only when every number survives as a
              // whole token; a failed block is retried once, then left in English.
              const _trOne = (_b: string): Promise<string> =>
                translateBlockChecked(_b, _lang, { db: supabase, farmerId: finalFarmerId, traceId }, 'UNDERSTOOD_NO_RULE');
              const _outBlocks = await Promise.all(_blocks.map(_trOne));
              const _en = _blocks.join('\n\n');
              _schedulePositionDbText = _en;
              // 2026-12-07 — a water question gets the field water check right after the field facts.
              const _waterOut = _waterCheck ? [_waterCheck.header, ..._waterCheck.blocks] : [];
              if (_waterCheck) _waterCheck.placed = true;
              const _out = [_outBlocks[0], ..._waterOut, ..._outBlocks.slice(1)].filter(Boolean).join('\n\n');
              _positionReply = _out;
              console.warn(
                `[UNDERSTOOD_NO_RULE][${traceId}] intent=${_zs.intent_code} crop=${_zs.crop_code} stage=${_zs.growth_stage} ` +
                  `das=${_zs.days_since_sowing} categories=${_pos.categories.join(',')} rows_in_scope=${_pos.rows_in_scope} ` +
                  `previous=${_pos.previous.map((i) => i.rule_id).join(',') || 'none'} ` +
                  `next=${_pos.next.map((i) => i.rule_id).join(',') || 'none'} lang=${_lang} translated=${_outBlocks.join('\n\n') !== _en} ` +
                  `water_blocks=${_waterOut.length}`,
              );
            }
          }
        } catch (_posErr) {
          console.warn(`[UNDERSTOOD_NO_RULE_SKIP][${traceId}] err=${(_posErr as Error).message}`);
        }
        if (_positionReply) {
          responseContent = _positionReply;
          try { (orchestratorResponse as any)._skipForceTranslate = true; } catch { /* noop */ }
          // The text is an advisory note. The orchestrator's own type for an empty turn can be
          // PHOTO_REQUEST (seen live), which would present this reply as a request for a photo.
          (orchestratorResponse as any).type = 'ADVISORY_RESPONSE';
        } else {
        try {
          const { data: _rows } = await supabase
            .from('system_config')
            .select('config_key, config_value')
            .in('config_key', [`not_understood_${_lang}`, 'not_understood_en']);
          const _byKey = new Map<string, any>();
          for (const r of _rows ?? []) _byKey.set(String(r.config_key), r.config_value);
          const _pick = _byKey.get(`not_understood_${_lang}`) ?? _byKey.get('not_understood_en') ?? null;
          _msg = typeof _pick === 'object' && _pick !== null ? (_pick.value ?? null) : (_pick ?? null);
        } catch (_e) { /* non-fatal — guard still downgrades the response type */ }

        console.warn(
          `[ZERO_CODE_GUARD][${traceId}] no_actions=1 no_decision=1 no_options=1 no_codes=1 ` +
            `lang=${_lang} db_message=${_msg ? 'hit' : 'miss'} action=downgrade_to_clarification`,
        );
        if (_msg) {
          responseContent = String(_msg);
          // Already in the farmer's language → skip the 2.3 s forceTranslate hop.
          try { (orchestratorResponse as any)._skipForceTranslate = true; } catch { /* noop */ }
        }
        (orchestratorResponse as any).type = 'CLARIFICATION_NEEDED';
        }
      }
    } catch (_zcErr) {
      console.warn(`[ZERO_CODE_GUARD_SKIP][${traceId}] err=${(_zcErr as Error).message}`);
    }

    // VALIDATION GATE: Prevent silent failures before saving response
    const decision_brain_source = true;
    
    // Determine if this is a decision response that requires validation
    const isClarificationOrPhotoResponse = [
      'CLARIFICATION_QUESTION', 
      'PHOTO_REQUEST', 
      'CLARIFICATION_NEEDED',
      'NEEDS_CLARIFICATION'
    ].includes(orchestratorResponse.type);
    
    const isDecisionResponse = orchestratorResponse.type === 'DECISION_PROVIDED';
    
    let validationResult = { passed: true, errors: [] as string[] };
    
    // 2026-12-28 — a reply made of stored texts only (decision/config-reply-text.ts) is not an AI text: the word checks for
    // invented advice rejected correct stored advice that only mentions harvest.
    const isStoredTextReply = !!(orchestratorResponse.metadata as any)?.fixed_text_source;
    if (isDecisionResponse && !isClarificationOrPhotoResponse && !isKnowledgePlaneResponse && !isStoredTextReply) {
      // Only validate actual decision/treatment responses. Knowledge Plane
      // responses are fact answers with zero action rows by design.
      validationResult = validateResponseBeforeSave({
        decision_brain_source,
        actions_returned,
        responseContent,
        orchestratorResponse,
        traceId,
        language: detectedLanguage
      });
    } else if (isClarificationOrPhotoResponse) {
      // CRITICAL FIX: Skip validation for clarification/photo responses
      // These responses don't have actions and shouldn't be validated as treatment outputs
      console.log(`🔐 [${traceId}] VALIDATION SKIPPED: Response type is ${orchestratorResponse.type}`);
      console.log(`   Clarification responses don't require treatment validation`);
    }
    
    console.log(`🔐 [${traceId}] ═══ RESPONSE VALIDATION GATE ═══`);
    console.log(`   Decision Brain Source: ${decision_brain_source}`);
    console.log(`   Response Type: ${orchestratorResponse.type}`);
    console.log(`   Is Clarification/Photo: ${isClarificationOrPhotoResponse}`);
    console.log(`   Actions Returned Count: ${actions_returned?.length || 0}`);
    console.log(`   Response Content Length: ${responseContent?.length || 0}`);
    console.log(`   LLM Model Used: ${aiModelUsed || 'template'}`);
    console.log(`   Validation Passed: ${validationResult.passed}`);

    // T2 — CHEMICAL / DOSAGE PROVENANCE GATE (SAFETY CRITICAL)
    try {
      const _dbCorpus = JSON.stringify(actions_returned ?? [])
        .concat(JSON.stringify(orchestratorResponse.decision_output ?? {}))
        .concat(JSON.stringify(_schedulePositionDbText))
        .toLowerCase()
        .replace(/\s+/g, '');
      const _doseRe = /(\d+(?:[.,]\d+)?)\s*(ml|l|litre|liter|g|kg|gm|gram)\b/gi;
      const _rendered = String(responseContent ?? '');
      const _unbacked: string[] = [];
      // 2026-09-07 — the formatter prompt instructs "TOTAL dosage = dosage_per_acre × land area", then this gate
      // rejected the product (2 kg × 0.72 acre = 1.44 kg) as not DB-backed → fallback (trace_mtqr4nqt_a2r8e3).
      // A rendered quantity is accepted when it equals a DB quantity × the land area (rounded to 0/1/2 dp).
      const _areaAcres = Number((orchestratorResponse.decision_output as any)?.land_context?.area_acres
        ?? (orchestratorResponse as any)?.land_context?.area_acres ?? NaN);
      const _dbQty: Array<{ n: number; u: string }> = [];
      for (const m of _dbCorpus.matchAll(/(\d+(?:\.\d+)?)(ml|l|litre|liter|g|kg|gm|gram)\b/g)) _dbQty.push({ n: parseFloat(m[1]), u: m[2] });
      const _unitNorm = (u: string) => (u === 'litre' || u === 'liter') ? 'l' : (u === 'gm' || u === 'gram') ? 'g' : u;
      const _scaledOk = (num: number, unit: string): boolean => {
        if (!Number.isFinite(_areaAcres) || _areaAcres <= 0) return false;
        const un = _unitNorm(unit);
        return _dbQty.some(q => _unitNorm(q.u) === un && [0, 1, 2].some(dp => Math.abs(Number((q.n * _areaAcres).toFixed(dp)) - num) < 1e-9));
      };
      for (const m of _rendered.matchAll(_doseRe)) {
        const num = m[1].replace(',', '.');
        const unit = m[2].toLowerCase();
        const compact = `${num}${unit}`;
        const alt = `${parseFloat(num)}${unit}`;
        if (!_dbCorpus.includes(compact) && !_dbCorpus.includes(alt) && !_scaledOk(parseFloat(num), unit)) _unbacked.push(m[0].trim());
      }
      if (_unbacked.length > 0) {
        console.error(
          `[DOSAGE_PROVENANCE_VIOLATION][${traceId}] unbacked=[${_unbacked.join(' | ')}] ` +
            `db_actions=${actions_returned?.length ?? 0} model=${aiModelUsed ?? 'template'} ` +
            `action=fallback_to_db_template`,
        );
        validationResult = {
          passed: false,
          errors: [...validationResult.errors, `DOSAGE_NOT_DB_BACKED:${_unbacked.join(',')}`],
        };
      } else {
        console.log(`[DOSAGE_PROVENANCE_OK][${traceId}] all_rendered_doses_db_backed=true`);
      }
    } catch (provErr) {
      console.warn(`[DOSAGE_PROVENANCE_SKIP][${traceId}] err=${(provErr as Error).message}`);
    }


    if (!validationResult.passed) {
      console.error(`❌ [${traceId}] VALIDATION FAILED:`, validationResult.errors);
      console.error(`   Full Context Dump:`, JSON.stringify({
        orchestrator_type: orchestratorResponse.type,
        decision_output_keys: Object.keys(orchestratorResponse.decision_output || {}),
        actions_returned: actions_returned,
        actions_filtered_out: actions_filtered_out,
        response_content_preview: responseContent?.substring(0, 200),
        llm_formatter_used: !!llmFormatterOutput,
        metadata: orchestratorResponse.metadata
      }, null, 2));
      
      // 2026-09-07 — live trace_mtqr4nqt_a2r8e3: after a DOSAGE_NOT_DB_BACKED rejection the farmer received
      // "1. POTASSIUM SULPHATE" and nothing else, because generateValidationFailureFallback reads
      // `dosage` (the field is `dosage_per_acre`) and never prints action/reason/method. When a primary
      // decision exists, render the same WHAT → HOW → WHY → SAFETY → CHECK card the template path uses.
      if ((orchestratorResponse.decision_output as any)?.primary_decision) {
        console.log(`   📋 [VALIDATION_FALLBACK] rendering full deterministic card from decision_output`);
        responseContent = sanitizeFarmerResponse(await buildFormattedRecommendationsList(
          orchestratorResponse.decision_output,
          detectedLanguage,
          supabase,
          marketProductMemo,
          farmingPreference as any
        ) as any);
      } else {
        responseContent = generateValidationFailureFallback(
          detectedLanguage,
          validationResult.errors,
          orchestratorResponse,
          actions_returned
        );
      }
    }
    
    // 2026-09-16 — declared OUTSIDE the storage try/catch: the response wiring below reads it, and a
    // block-scoped declaration made that read a ReferenceError (swallowed), so the UI never got the card.
    let advisorCard: any = null;
    let _adviceHeld = false; // 2026-12-27 — true when product and dose were held back on this turn
    // Store user message with preprocessed_content (English normalized)
    try {
      await supabase.from('ai_chat_messages').insert({
        session_id: currentSessionId,
        tenant_id: finalTenantId,
        farmer_id: finalFarmerId,
        role: 'user',
        content: userMessageContent, // Original in user's language
        preprocessed_content: preprocessedContent, // Normalized to English for NLU
        language: detectedLanguage,
        message_type: photoDiagnosisId ? 'image_analysis' : 'text',
        image_urls: null,
        is_training_candidate: true,
        inferred_intent: (orchestratorResponse.metadata as any)?.inferred_intent ??
          ((orchestratorResponse.metadata as any)?.agents_used?.includes('NLU') ? 'PROCESSED' : null),
        conversation_turn_number: messages.length,
        metadata: {
          source: 'orchestrator_v1',
          has_image: !!photoDiagnosisId,
          photo_diagnosis_id: photoDiagnosisId,
          land_id: landId,
          language_detected: detectedLanguage,
          preprocessed: true
        }
      });
      

      // 2026-09-09 — ADVISOR CARD: the structured farmer contract the UI renders
      // (greeting → what happened → why → how to fix → extras → market products).
      // The LLM is the EXPLAINER of these DB facts only; unbacked numbers fall back to the template.
      // 2026-09-17 — assigns the function-scope advisorCard declared above the storage try; a second
      // `let` here shadowed it, so the stored message had the card but the live response sent null.
      try {
        const _d = orchestratorResponse.decision_output;
        if (_d?.primary_decision) {
          const { buildAdvisorCard } = await import('./agents/advisor-card.ts');
          const { lookupMarketProductDetails } = await import('./agents/market-product-lookup.ts');
          const _ai = _d.primary_decision?.application_details?.active_ingredient || null;
          const _prods = _ai ? await lookupMarketProductDetails(supabase, _ai, detectedLanguage, 6, finalTenantId) : [];
          // the explainer's model chain comes from the AI model registry (task brain.explain); the
          // service-role client reads the route and writes the usage ledger for this farmer.
          const { explainerLLM: _explainerLLM } = await import('./agents/llm-response-formatter.ts');
          const _explainTrace = (orchestratorResponse.metadata as any)?.trace_id ?? null;
          // 2026-12-26 — EVIDENCE LEVEL from the brain's decision point for this turn. ASK that still reached an
          // answer (nothing more could be asked) = likely only; no decision point on this turn = unchanged card.
          const _bd: any = (orch as any)?.__brainDecision ?? null;
          const _evidence = _bd && (_bd.outcome === 'ASK' || _bd.outcome === 'ALLOW')
            ? {
                level: (_bd.outcome === 'ASK' ? 'LIKELY' : 'CONFIRMED') as 'LIKELY' | 'CONFIRMED',
                top_hypothesis_id: _bd.top_hypothesis_id ?? null,
                given_signs: Array.isArray((orch as any)?._lastConfirmedObservationCodes)
                  ? ((orch as any)._lastConfirmedObservationCodes as unknown[]).map((c) => String(c ?? '')) : [],
                // 2026-12-27 — signs the farmer said are absent are not listed again as signs to check
                denied_signs: Array.isArray((orch as any)?._lastDeniedObservationCodes)
                  ? ((orch as any)._lastDeniedObservationCodes as unknown[]).map((c) => String(c ?? '')) : [],
              }
            : null;
          advisorCard = await buildAdvisorCard({
            evidence: _evidence,
            decision: _d, lang: detectedLanguage, supabase,
            llm: (system: string, user: string) => _explainerLLM(system, user, { db: supabase, farmerId: finalFarmerId, traceId: _explainTrace }),
            landContext: (orchestratorResponse as any)?.land_context
              ?? (orchestratorResponse as any)?.decision_output?.land_context
              ?? (orchestratorResponse as any)?.metadata?.land_context ?? null,
            greetingFallback: getUiString('chat.greeting', detectedLanguage),
            products: _prods, traceId: (orchestratorResponse.metadata as any)?.trace_id,
          });
          if (advisorCard) console.log(`[ADVISOR_CARD] built kind=${advisorCard.kind} explained_by=${advisorCard.source.explained_by} products=${advisorCard.products.length} replaced=${(advisorCard.source.replaced_terms || []).length}`);
        }
      } catch (acErr) {
        console.warn(`[ADVISOR_CARD] non-fatal: ${(acErr as Error)?.message ?? acErr}`);
        // 2026-12-27 — the card is where unclear causes and unchecked thresholds are held back. When it could not be
        // built, a product or an unsure answer must not go out through the older text.
        const _pd: any = orchestratorResponse.decision_output?.primary_decision;
        if ((orch as any)?.__brainDecision?.outcome === 'ASK' || _pd?.application_details?.active_ingredient) {
          const { readConfigText } = await import('./decision/config-reply-text.ts');
          _adviceHeld = true;
          responseContent = readConfigText('could_not_check_reply', detectedLanguage, traceId)?.text
            ?? getUiString('chat.error_retry', detectedLanguage);
        }
      }
      // 2026-12-27 — held advice is held everywhere the app can read it: the reply, the saved message and its data.
      if (advisorCard?.source?.product_withheld === true) _adviceHeld = true;

      // 2026-09-11 — SINGLE FARMER-FACING RENDERER: when the card was explained by the LLM from DB facts it is the
      // stored farmer text; the legacy renderers with hand-written bilingual strings leave the decision path.
      // 2026-12-26 — on likely-only evidence the card is the farmer text in every case, so a legacy text that
      // still names a held-back product is never shown.
      if (advisorCard && (advisorCard.source?.explained_by === 'LLM' || advisorCard.source?.explained_by === 'LLM_REPAIRED'
        || advisorCard.source?.evidence_level === 'LIKELY' || advisorCard.source?.product_withheld === true)) {
        const _cardText = [advisorCard.greeting, advisorCard.what_happened, advisorCard.why, advisorCard.how_to_fix,
          ...(advisorCard.how_lines ?? []), ...(advisorCard.extras ?? []).map((e: any) => e?.text).filter(Boolean)]
          .filter((x: unknown) => typeof x === 'string' && String(x).trim()).join('\n\n');
        if (_cardText.trim()) { console.log(`   🗣️ [CARD_IS_CONTENT] ${advisorCard.source.explained_by}`); responseContent = _cardText; }
      }

      // 2026-12-07 — FIELD WATER CHECK on every path except the "understood, no rule" reply (which
      // placed it already): after the reply text, and as the first advisor-card note, because the
      // app shows the card instead of the text when a card exists.
      if (_waterCheck && !_waterCheck.placed) {
        try {
          const _wText = _waterCheck.blocks.join('\n\n');
          responseContent = [String(responseContent ?? '').trim(), _waterCheck.header, _wText].filter(Boolean).join('\n\n');
          if (advisorCard && typeof advisorCard === 'object') {
            advisorCard.extras = [
              { title: _waterCheck.header, text: _wText },
              ...(Array.isArray(advisorCard.extras) ? advisorCard.extras : []),
            ];
          }
          _waterCheck.placed = true;
          console.log(`[FIELD_WATER_CHECK_PLACED][${traceId}] after_reply=true card=${!!advisorCard}`);
        } catch (_wpErr) {
          console.warn(`[FIELD_WATER_CHECK_SKIP][${traceId}] place err=${(_wpErr as Error).message}`);
        }
      }

      // Store assistant response with language-appropriate content
      // FIXED: Now includes tokens_used tracking for cost monitoring
      const tokensUsed = llmFormatterOutput?.tokens_used || null;
      
      await supabase.from('ai_chat_messages').insert({
        session_id: currentSessionId,
        tenant_id: finalTenantId,
        farmer_id: finalFarmerId,
        role: 'assistant',
        content: responseContent, // In user's language (translated if needed)
        language: detectedLanguage,
        message_type: 'orchestrator',
        response_time_ms: responseTime,
        decision_brain_source: true,
        ai_model: aiModelUsed || 'template', // PHASE 5: Track LLM model used
        tokens_used: tokensUsed,  // NEW: Track token usage for cost monitoring
        is_training_candidate: true,
        conversation_turn_number: messages.length + 1,
        // Store actions with explicit filter reasons
        actions_returned: _adviceHeld ? [] : actions_returned,
        actions_filtered_out: actions_filtered_out,
        metadata: {
          advisor_card: advisorCard,   // 2026-09-09 — structured farmer card the UI renders
          data_audit: orchestratorResponse.dataAudit ?? undefined, // 2026-10-06 — land card survives reload
          orchestrator_type: orchestratorResponse.type,
          confidence: (orchestratorResponse.metadata as any)?.confidence,
          safety_status: (orchestratorResponse.metadata as any)?.safety_status,
          rules_applied: (orchestratorResponse.metadata as any)?.rules_applied,
          agents_used: (orchestratorResponse.metadata as any)?.agents_used,
          decision_id: orchestratorResponse.decision_id,
          trace_id: traceId,
          actions_returned_count: actions_returned?.length || 0,
          actions_filtered_count: actions_filtered_out?.length || 0,
          all_actions_filtered: allActionsFiltered,
          filter_categories: audit_log.filter_categories,
          // Knowledge Plane observability
          response_source: (orchestratorResponse.metadata as any)?.response_source ?? null,
          inferred_intent: (orchestratorResponse.metadata as any)?.inferred_intent ?? null,
          brain_execution_mode: (orchestratorResponse.metadata as any)?.brain_execution_mode ?? null,
          knowledge_provider: (orchestratorResponse.metadata as any)?.knowledge_provider ?? null,
          authority_status: (orchestratorResponse.metadata as any)?.authority_status ?? null,
          final_resolution_type: (orchestratorResponse.metadata as any)?.final_resolution_type ?? null,
          knowledge_provenance: (orchestratorResponse.decision_output as any)?.knowledge_result?.provenance ?? [],
          knowledge_facts: (orchestratorResponse.decision_output as any)?.knowledge_result?.facts ?? {},
          // PHASE 5: LLM formatter tracking
          llm_formatter_used: !!llmFormatterOutput,
          llm_formatter_source: llmFormatterOutput?.source,
          llm_formatter_time_ms: llmFormatterOutput?.processing_time_ms,
          tokens_used: tokensUsed,
          // VALIDATION GATE
          response_validation_passed: validationResult.passed,
          validation_errors: validationResult.passed ? undefined : validationResult.errors,
          language_pipeline: {
            input_language: detectedLanguage,
            output_language: detectedLanguage,
            translation_applied: !responseHasTargetLanguage
          },
          // P0 FIX: Persist clarification options for reload after app restart
          clarification_options: ((orchestratorResponse.type as string) === 'CLARIFICATION_QUESTION' || (orchestratorResponse.type as string) === 'CLARIFICATION_NEEDED')
            ? {
                question: responseContent,
                options: orchestratorResponse.question?.options || [],
                selectionType: (orchestratorResponse.metadata as any)?.selectionType || 'SINGLE_CHOICE'
              }
            : undefined,
          // P0 FIX: Persist structured decision data for rich card reload
          decision_brain_data: !_adviceHeld && orchestratorResponse.type === 'DECISION_PROVIDED' && orchestratorResponse.decision_output
            ? {
                primary_decision: orchestratorResponse.decision_output.primary_decision,
                secondary_decisions: orchestratorResponse.decision_output.secondary_decisions,
                blocked_actions: orchestratorResponse.decision_output.blocked_actions,
                land_context: orchestratorResponse.dataAudit?.land,
                confidence: (orchestratorResponse.metadata as any)?.confidence,
                risk_level: (orchestratorResponse.decision_output as any).risk_level
              }
            : undefined,
          // P0 FIX: Persist diagnostic escalation data
          diagnostic_escalation_data: (orchestratorResponse.metadata as any)?.diagnostic_escalation_data || undefined
        }
      });
      
      console.log('💾 [Storage] Messages saved with language consistency');
    } catch (storageError) {
      console.warn('⚠️ [Storage] Failed to save messages:', storageError);
      // Continue - don't fail the request for storage issues
    }

    // TRANSFORM ORCHESTRATOR RESPONSE TO LEGACY FORMAT
    const responsePayload = transformOrchestratorResponseWithContent(
      orchestratorResponse,
      responseContent, // ← CRITICAL: Use the LLM-formatted content we already generated
      detectedLanguage,
      currentSessionId,
      startTime,
      _adviceHeld ? [] : actions_returned,
      traceId,
      aiModelUsed,
      _adviceHeld
    );
    // 2026-09-09 — the UI reads metadata.advisor_card (same object that is stored on the message)
    try { (responsePayload as any).metadata = { ...((responsePayload as any).metadata ?? {}), advisor_card: advisorCard }; } catch { /* non-fatal */ }

    // SESSION-LEVEL DECISION TRACKING
    const recommendationsProvided = orchestratorResponse.type === 'DECISION_PROVIDED' && 
      (actions_returned && actions_returned.length > 0);
    
    // Extract target info from primary action for session tracking
    // CRITICAL FIX: Search multiple possible locations for pest/crop data
    const primaryAction = actions_returned?.find(a => a.type === 'primary');
    const decisionOutput = orchestratorResponse.decision_output;
    
    // CRITICAL FIX: Extract pest from multiple sources (not just action.target which may not exist)
    // Safely handle rules_applied which may be an object, array, or undefined
    const rulesAppliedArray: any[] = Array.isArray((orchestratorResponse.metadata as any)?.rules_applied) 
      ? (orchestratorResponse.metadata as any).rules_applied 
      : [];
    
    const lastPest = 
      primaryAction?.target?.pest_code ||
      primaryAction?.pest_code ||
      (decisionOutput?.primary_decision?.target as any)?.pest ||
      (decisionOutput as any)?.input_context?.pest?.code ||
      rulesAppliedArray.find((r: string) => r.includes('PEST'))?.split('_')[1] ||
      null;
    
    // CRITICAL FIX: Extract disease from multiple sources
    const lastDisease = 
      primaryAction?.target?.disease_code ||
      primaryAction?.disease_code ||
      (decisionOutput?.primary_decision?.target as any)?.disease ||
      (decisionOutput as any)?.input_context?.disease?.code ||
      null;
    
    // CRITICAL FIX: Extract crop from multiple sources
    const lastCrop = 
      (decisionOutput as any)?.input_context?.crop?.name ||
      (decisionOutput as any)?.input_context?.crop?.code ||
      (decisionOutput?.primary_decision as any)?.crop_name ||
      primaryAction?.crop_code ||
      orchestratorResponse.dataAudit?.land?.current_crop ||
      null;

    // FIX 3 (2026-08-26) — SAFETY NET: a clarification / escalation response with
    // fewer than 2 real options is a dead-end card. Demote it to an advisory
    // response so the rule/advisory content is what the farmer receives.
    {
      const _finalType = String((orchestratorResponse as any)?.type ?? '');
      const _finalOptions = (((orchestratorResponse as any)?.question?.options ?? []) as any[])
        .filter((o: any) => o && (o.observation_key || o.value));
      const _metaOptions = (((orchestratorResponse as any)?.metadata?.clarification_options ?? []) as any[]);
      const _isCard = _finalType === 'CLARIFICATION_QUESTION' ||
        _finalType === 'CLARIFICATION_NEEDED' ||
        _finalType === 'DIAGNOSTIC_ESCALATION';
      // 2026-12-28 — one card is a real question ("send a photo"): the farmer gets it, so its state must be saved too.
      if (_isCard && _finalOptions.length < 1 && _metaOptions.length < 1) {
        console.warn(
          `[ZERO_OPTION_CARD_SUPPRESSED] type=${_finalType} options=${_finalOptions.length} ` +
          `meta_options=${_metaOptions.length} action=demote_to_advisory`,
        );
        (orchestratorResponse as any).type = 'ADVISORY_RESPONSE';
        (orchestratorResponse as any).question = undefined;
        (orchestratorResponse as any).metadata = {
          ...((orchestratorResponse as any).metadata ?? {}),
          orchestrator_type: 'ADVISORY_RESPONSE',
          clarification_options: [],
          suppressed_card_type: _finalType,
          suppression_reason: 'INSUFFICIENT_OPTIONS',
        };
      }
    }

    // Build decision tracking state

    // CRITICAL FIX 1: Store pending clarification options for next turn's option selection
    // FIX C (2026-08-08) — PERSISTENCE ACCEPTANCE: any turn that actually ships
    // options must persist them as pending, regardless of the type string.
    const isClarificationResponse = (orchestratorResponse.type as string) === 'CLARIFICATION_QUESTION' || 
                                    (orchestratorResponse.type as string) === 'CLARIFICATION_NEEDED' ||
                                    ((orchestratorResponse.question?.options?.length ?? 0) > 0);
    const rawOptions: any[] = orchestratorResponse.question?.options || [];
    const clarificationOptions = rawOptions.map((o: any) => o?.label).filter(Boolean) ||
                                  (orchestratorResponse.metadata as any)?.pendingClarificationOptions || [];
    // SYMBOLIC IDENTITY: persist observation_key per option index so the next
    const clarificationObservationKeys: string[] =
      rawOptions
        .map((o: any) => (o?.observation_key || ''))
        .filter((k: string) => k.toLowerCase() !== 'photo_upload' && k.toLowerCase() !== 'none_of_these');

    // Contract invariant: a clarification turn without any option is a dead-end
    // card for the farmer — surface it loudly instead of silently shipping it.
    if (isClarificationResponse && rawOptions.length === 0) {
      console.error(
        `[CLARIFICATION_OPTIONS_LOST] type=${orchestratorResponse.type} ` +
        `question=${!!orchestratorResponse.question} ` +
        `metadata_options=${((orchestratorResponse.metadata as any)?.options || []).length} ` +
        `reason=clarification_emitted_with_zero_options`,
      );
    }

    // STRUCTURED SSOT — full per-option record. This is what the next turn's
    const clarificationOptionsStructured = rawOptions
      .map((o: any) => ({
        label: String(o?.label ?? ''),
        value: String(o?.value ?? o?.label ?? ''),
        observation_key: String(o?.observation_key ?? ''),
        observation_id: o?.observation_id,
        observation_code: o?.observation_code,
        hypothesis_id: o?.hypothesis_id,
        hypothesis_condition_id: o?.hypothesis_condition_id,
        graph_version: o?.graph_version,
        source: o?.source,
        diagnostic_power: o?.diagnostic_power,
      }))
      .filter((o) => o.label || o.observation_key);
    
    // CRITICAL FIX: SESSION STATE TRANSITION FROM ORCHESTRATOR
    const sessionStateUpdateFromOrchestrator = (orchestratorResponse as any).session_state_update ||
      (orchestratorResponse.metadata as any)?.session_state_update ||
      (orchestratorResponse.decision_output as any)?.metadata?.session_state_update;
    
    const clarificationAnswered = sessionStateUpdateFromOrchestrator?.clarification_answered === true ||
      (orchestratorResponse.decision_output as any)?.metadata?.clarification_resolved === true;
    
    // P0-3 FIX: Extract lockedCropContext for session persistence.
    // 2026-12-04: this turn's land data audit comes first. The response metadata only echoes
    // the context the session sent in, so preferring it re-saved an old stage on every turn
    // (live case: session kept "nursery / day 20" while the land was "transplanting / day 27").
    const candidateLockedCropContextFromResponse =
      (orchestratorResponse.dataAudit?.land?.found ? {
        crop_name: orchestratorResponse.dataAudit.land.current_crop,
        growth_stage: orchestratorResponse.dataAudit.land.growth_stage,
        days_since_sowing: orchestratorResponse.dataAudit.land.days_since_sowing
      } : null) ||
      (orchestratorResponse.decision_output as any)?.metadata?.lockedCropContext ||
      (orchestratorResponse.metadata as any)?.lockedCropContext ||
      null;

    const priorLockedCropContext = sessionState?.lockedCropContext || null;

    // Prefer response-provided context only when it actually carries a crop_name;
    const lockedCropContextForSession: any =
      (candidateLockedCropContextFromResponse && candidateLockedCropContextFromResponse.crop_name)
        ? {
            crop_name: candidateLockedCropContextFromResponse.crop_name ?? priorLockedCropContext?.crop_name,
            growth_stage: candidateLockedCropContextFromResponse.growth_stage ?? priorLockedCropContext?.growth_stage,
            days_since_sowing: candidateLockedCropContextFromResponse.days_since_sowing ?? priorLockedCropContext?.days_since_sowing,
          }
        : (priorLockedCropContext ? { ...priorLockedCropContext } : null);

    // SURGICAL FIX 2 (2026-08-19) — days_since_sowing is NEVER preserved from the
    // session. Recompute it from crop_schedules.sowing_date on every turn and
    // overwrite whatever the session carried.
    if (lockedCropContextForSession && landId) {
      try {
        const { data: _schedRows } = await supabase
          .from('crop_schedules')
          .select('sowing_date')
          .eq('land_id', landId)
          .eq('is_active', true) // 2026-12-04: only the active schedule; an inactive one gave a wrong day count
          .not('sowing_date', 'is', null)
          .order('sowing_date', { ascending: false })
          .limit(1);
        const _sow = _schedRows?.[0]?.sowing_date ?? null;
        if (_sow) {
          const _ms = new Date(_sow as string).getTime();
          if (Number.isFinite(_ms)) {
            const _das = Math.max(0, Math.floor((Date.now() - _ms) / 86400000));
            const _prev = lockedCropContextForSession.days_since_sowing;
            lockedCropContextForSession.days_since_sowing = _das;
            console.log(
              `🌾 [DAS_RECOMPUTE] land=${landId} sowing_date=${_sow} das=${_das} ` +
              `(was=${_prev ?? 'null'}) source=crop_schedules`,
            );
          }
        }
      } catch (e) {
        console.warn(`[DAS_RECOMPUTE] failed: ${(e as Error).message}`);
      }
    }


    console.log(`\n🧭 [CANONICAL_CONTEXT_TRACE] ═══ PRE-PERSIST CONTEXT ═══`);
    console.log(`   response_type:           ${orchestratorResponse.type}`);
    console.log(`   prior_session_context:   ${JSON.stringify(priorLockedCropContext)}`);
    console.log(`   response_candidate_ctx:  ${JSON.stringify(candidateLockedCropContextFromResponse)}`);
    console.log(`   resolved_persist_ctx:    ${JSON.stringify(lockedCropContextForSession)}`);
    console.log(`   preserved_from_session:  ${!candidateLockedCropContextFromResponse?.crop_name && !!priorLockedCropContext}`);
    console.log(`   ═══════════════════════════════════════════`);
    
    // DECISION STATE DETERMINATION - Session state is AUTHORITATIVE
    let computedDecisionState: string;
    
    if (sessionStateUpdateFromOrchestrator?.decision_state) {
      // AUTHORITATIVE: Orchestrator explicitly set decision state
      computedDecisionState = sessionStateUpdateFromOrchestrator.decision_state;
      console.log(`🔄 [Session] Decision state from ORCHESTRATOR: ${computedDecisionState}`);
    } else if (clarificationAnswered) {
      // Clarification was answered but no explicit state update
      computedDecisionState = recommendationsProvided ? 'recommendations_given' : 'decision_in_progress';
      console.log(`🔄 [Session] Clarification answered, state: ${computedDecisionState}`);
    } else if (recommendationsProvided) {
      computedDecisionState = 'recommendations_given';
    } else if (isClarificationResponse) {
      computedDecisionState = 'awaiting_clarification';
    } else {
      computedDecisionState = 'no_action_needed';
    }
    
    // INVARIANT CHECK: Clarification answered but still awaiting_clarification = BUG
    let repeatClarificationBlocked = false;
    if (clarificationAnswered && computedDecisionState === 'awaiting_clarification') {
      const priorAskedKeys = new Set<string>(
        ((sessionState?.pending_clarification_observation_keys || []) as string[])
          .map((k) => String(k).trim().toLowerCase()),
      );
      const outgoingKeys = clarificationObservationKeys.map((k) => String(k).trim().toLowerCase());
      const isRepeat =
        outgoingKeys.length > 0 && outgoingKeys.every((k) => priorAskedKeys.has(k));
      if (!isClarificationResponse || outgoingKeys.length === 0 || isRepeat) {
        console.error(
          `🚨 [INVARIANT VIOLATION] option_selected=true with decision_state=awaiting_clarification ` +
          `(repeat_options=${isRepeat} outgoing=${outgoingKeys.length}) → forcing 'decision_in_progress'`,
        );
        computedDecisionState = 'decision_in_progress';
        repeatClarificationBlocked = isRepeat || outgoingKeys.length === 0;
      }
    }


    // FIX (repeated-option loop invariant): if the OUTGOING response is a
    if (
      isClarificationResponse &&
      clarificationOptions.length > 0 &&
      !repeatClarificationBlocked &&
      computedDecisionState !== 'awaiting_clarification'
    ) {
      console.error(`🚨 [INVARIANT VIOLATION] Outgoing CLARIFICATION_QUESTION with ${clarificationOptions.length} options but decision_state=${computedDecisionState}. Forcing to 'awaiting_clarification'.`);
      computedDecisionState = 'awaiting_clarification';
    }
    
    // MANDATORY LOGGING: Decision state tracking
    console.log(`\n📊 [Session] ═══ DECISION STATE TRACKING ═══`);
    console.log(`   session_decision_state: ${computedDecisionState}`);
    console.log(`   clarification_active: ${isClarificationResponse && !clarificationAnswered}`);
    console.log(`   option_selected: ${clarificationAnswered}`);
    console.log(`   unified_gate_mode: ${computedDecisionState === 'awaiting_clarification' ? 'BLOCKED (awaiting)' : 'ALLOW'}`);
    console.log(`   ═══════════════════════════════════════════`);
    
    // PART 10: SESSION CONTINUITY — Update problems_discussed list
    const currentProblems = sessionState?.problems_discussed || [];
    const currentTurn = (sessionState?.turn_count || 0) + 1;
    const now = new Date().toISOString();
    
    // Extract current problem code from orchestrator response
    const currentIntentCode = (orchestratorResponse.metadata as any)?.intent_code || 
                              (orchestratorResponse.decision_output as any)?.metadata?.intent_code || '';
    const currentDiagnosis = lastPest || lastDisease || 
                              (orchestratorResponse.decision_output as any)?.primary_decision?.target?.pest_code ||
                              (orchestratorResponse.decision_output as any)?.primary_decision?.target?.disease_code || '';
    
    // Build simple query hash for repeat detection (normalize: lowercase, remove spaces/punctuation)
    const queryHash = userMessageContent.toLowerCase()
      .replace(/[^\u0900-\u097F\u0A00-\u0A7Fa-z0-9]/g, '')
      .substring(0, 100);
    
    // REPEAT CONCERN DETECTION: Same semantic query within 30 minutes
    const lastQueryHash = sessionState?.last_query_hash || '';
    const lastQueryTs = sessionState?.last_query_timestamp;
    let isRepeatConcern = false;
    
    if (lastQueryHash && queryHash) {
      // Check similarity: exact match or >70% overlap
      const overlap = queryHash.length > 0 && lastQueryHash.length > 0 
        ? [...queryHash].filter((c, i) => lastQueryHash[i] === c).length / Math.max(queryHash.length, lastQueryHash.length)
        : 0;
      const withinTimeWindow = lastQueryTs 
        ? (Date.now() - new Date(lastQueryTs).getTime()) < 30 * 60 * 1000 
        : false;
      isRepeatConcern = overlap > 0.7 && withinTimeWindow;
      
      if (isRepeatConcern) {
        console.log(`\n🔄 [SESSION_CONTINUITY] REPEAT CONCERN detected!`);
        console.log(`   Query similarity: ${(overlap * 100).toFixed(0)}%`);
        console.log(`   Time since last: ${lastQueryTs ? Math.round((Date.now() - new Date(lastQueryTs).getTime()) / 60000) : 'N/A'} min`);
        console.log(`   → Escalating to more specific response`);
      }
    }
    
    // CAUSAL CHAINING: Check if current issue might be consequence of previous diagnosis
    // e.g., poor growth after stem holes → likely consequence of Shoot Borer
    const previousBorerDiagnosis = currentProblems.find(p => 
      p.diagnosis && (p.diagnosis.includes('BORER') || p.diagnosis.includes('SHOOT') || p.diagnosis.includes('STEM'))
    );
    const isGrowthIssue = currentIntentCode === 'GROWTH_ANOMALY' || 
                           currentIntentCode === 'INPUT_RECOMMENDATION' ||
                           queryHash.includes('वाढ') || queryHash.includes('फुट');
    
    if (previousBorerDiagnosis && isGrowthIssue) {
      console.log(`\n🔗 [SESSION_CONTINUITY] CAUSAL CHAIN detected!`);
      console.log(`   Previous: ${previousBorerDiagnosis.diagnosis} (turn ${previousBorerDiagnosis.turn_number})`);
      console.log(`   Current: ${currentIntentCode} — may be consequence of borer damage`);
    }
    
    // Add current problem to the list (keep last 10)
    const updatedProblems = [
      ...currentProblems,
      ...(currentIntentCode || currentDiagnosis ? [{
        problem_code: currentIntentCode || 'GENERAL',
        turn_number: currentTurn,
        timestamp: now,
        diagnosis: currentDiagnosis || undefined,
        intent_code: currentIntentCode || undefined
      }] : [])
    ].slice(-10); // Keep last 10 problems

    // ── CUMULATIVE SYMBOLIC EVIDENCE LEDGERS (2026-07-27) ──────────────────
    // 2026-12-06 — _lastRealObservations also holds CANDIDATE and SYNTHETIC codes (it is an audit
    // count). Saving it here recorded codes the farmer never confirmed as "confirmed" (live case: a
    // fertiliser question with no symptom words saved confirmed=11). When the orchestrator exposes
    // its CONFIRMED+EXTRACTED set for this turn, that set is the one persisted.
    const _turnConfirmedSource: any[] | null = Array.isArray((orch as any)?._lastConfirmedObservationCodes)
      ? (orch as any)._lastConfirmedObservationCodes
      : (Array.isArray((orch as any)?._lastRealObservations) ? (orch as any)._lastRealObservations : null);
    const _turnConfirmedKeys: string[] = _turnConfirmedSource
      ? _turnConfirmedSource.map((o) => String(o ?? '').trim().toLowerCase()).filter((k) => k && k !== 'none_of_these' && k !== 'photo_upload')
      : [];
    const cumulativeConfirmedObservationKeys = Array.from(new Set([
      ..._priorConfirmedObservationKeys,
      ..._turnConfirmedKeys,
    ])).filter(Boolean);
    const _turnDeniedKeys: string[] = Array.isArray((orch as any)?._lastDeniedObservationCodes)
      ? ((orch as any)._lastDeniedObservationCodes as unknown[]).map((o) => String(o ?? '').trim().toLowerCase()).filter(Boolean)
      : [];
    const _confirmedForDenied = new Set(cumulativeConfirmedObservationKeys);
    const cumulativeDeniedObservationKeys = Array.from(new Set([
      ..._priorDeniedObservationKeys,
      ..._turnDeniedKeys,
    ])).filter((k) => k && !_confirmedForDenied.has(k));
    const cumulativeAskedObservationKeys = Array.from(new Set([
      ..._priorAskedObservationKeys,
      ...clarificationObservationKeys.map((k) => String(k).trim().toLowerCase()),
    ])).filter((k) => k && k !== 'photo_upload' && k !== 'none_of_these');

    console.log(
      `[EVIDENCE_LEDGER] trace=${traceId} confirmed=${cumulativeConfirmedObservationKeys.length} ` +
      `asked=${cumulativeAskedObservationKeys.length} round=${_clarificationRoundCounter}`,
    );

    // ── FIX 1 (2026-08-17) — SSOT PERSISTENCE ────────────────────────────────
    // Chain: orchestrator._sessionSSOT / session_state_update.session_ssot
    //        → decision_tracking.session_ssot
    //        → next turn options.sessionState.session_ssot (TAP path).
    const _ssotForSession =
      (sessionStateUpdateFromOrchestrator as any)?.session_ssot ||
      (orchestratorResponse as any)?.metadata?.session_ssot ||
      (orchestratorResponse as any)?.decision_output?.metadata?.session_ssot ||
      (orch as any)?._sessionSSOT ||
      (sessionState as any)?.session_ssot ||
      null;
    if (_ssotForSession && (_ssotForSession as any).crop_code) {
      console.log(
        `[SSOT_PERSISTED_TO_SESSION] trace=${traceId} crop=${(_ssotForSession as any).crop_code} ` +
        `stage=${(_ssotForSession as any).growth_stage} das=${(_ssotForSession as any).days_since_sowing} ` +
        `intent=${(_ssotForSession as any).intent_code} state=${computedDecisionState}`,
      );
    } else {
      console.warn(`[SSOT_NOT_PERSISTED] trace=${traceId} reason=no_ssot_available_this_turn`);
    }

    const decisionTracking = {
      session_ssot: _ssotForSession,
      confirmed_observation_keys: cumulativeConfirmedObservationKeys,
      asked_observation_keys: cumulativeAskedObservationKeys,
      denied_observation_keys: cumulativeDeniedObservationKeys,
      clarification_round_counter: _clarificationRoundCounter,
      decision_state: computedDecisionState,
      last_pest: lastPest,
      last_disease: lastDisease,
      last_crop: lastCrop,
      pending_user_action: recommendationsProvided, // User should act on recommendations
      turn_count: currentTurn,
      recommendations_count: actions_returned?.length || 0,
      last_action_types: actions_returned?.map((a: any) => a.action_type || a.action).slice(0, 3) || [],
      timestamp: now,
      // CRITICAL FIX: Clear pending options when clarification is answered
      pending_clarification_options: (isClarificationResponse && clarificationOptions.length > 0) ? clarificationOptions : [],
      pending_clarification_observation_keys: (isClarificationResponse && clarificationObservationKeys.length > 0) ? clarificationObservationKeys : [],
      pending_clarification_options_structured: (isClarificationResponse && clarificationOptionsStructured.length > 0) ? clarificationOptionsStructured : [],
      // P0-3 FIX: Persist lockedCropContext for multi-turn context continuity
      lockedCropContext: lockedCropContextForSession,
      // Track clarification resolution
      clarification_answered: clarificationAnswered,
      clarification_resolved_at: sessionStateUpdateFromOrchestrator?.clarification_resolved_at,
      // PART 10: Session continuity data
      problems_discussed: updatedProblems,
      last_query_hash: queryHash,
      last_query_timestamp: now,
      is_repeat_concern: isRepeatConcern,
      causal_chain_detected: !!(previousBorerDiagnosis && isGrowthIssue)
    };
    
    try {
      // CRITICAL: Include tenant_id and farmer_id in update filter for security isolation
      await supabase
        .from('ai_chat_sessions')
        .update({ 
          updated_at: new Date().toISOString(),
          metadata: {
            language,
            source: 'orchestrator_v1',
            last_response_type: orchestratorResponse.type,
            agents_used: (orchestratorResponse.metadata as any)?.agents_used,
            confidence: (orchestratorResponse.metadata as any)?.confidence,
            rules_applied: (orchestratorResponse.metadata as any)?.rules_applied,
            decision_id: orchestratorResponse.decision_id,
            recommendations_provided: recommendationsProvided,
            recommendations_count: actions_returned?.length || 0,
            // CRITICAL: Decision tracking for session memory
            decision_tracking: decisionTracking,
            // Persist conversation state for continuity
            conversation_state: {
              turn_count: decisionTracking.turn_count,
              has_photo: !!photoDiagnosisId,
              last_intent: orchestratorResponse.type,
              safety_status: (orchestratorResponse.metadata as any)?.safety_status,
              has_recommendations: recommendationsProvided
            }
          }
        })
        .eq('id', currentSessionId)
        .eq('tenant_id', finalTenantId)  // CRITICAL: Tenant isolation
        .eq('farmer_id', finalFarmerId); // CRITICAL: Farmer isolation
      
      console.log(`💾 [Session] Decision tracking persisted:`, {
        state: decisionTracking.decision_state,
        pest: decisionTracking.last_pest,
        crop: decisionTracking.last_crop,
        pending: decisionTracking.pending_user_action,
        turn: decisionTracking.turn_count
      });
      console.log(`🧭 [CANONICAL_CONTEXT_TRACE] ═══ POST-PERSIST STATE ═══`);
      console.log(`   session_id:                ${currentSessionId}`);
      console.log(`   persisted_locked_context:  ${JSON.stringify(decisionTracking.lockedCropContext)}`);
      console.log(`   persisted_pending_options: ${decisionTracking.pending_clarification_options?.length || 0}`);
      console.log(`   persisted_pending_obs_keys:${JSON.stringify(decisionTracking.pending_clarification_observation_keys)}`);
      console.log(`   persisted_pending_structured:${decisionTracking.pending_clarification_options_structured?.length || 0} records`);
      console.log(`   persisted_decision_state:  ${decisionTracking.decision_state}`);
      console.log(`   ═══════════════════════════════════════════`);
    } catch (sessionUpdateError) {
      console.warn('⚠️ [Session] Failed to update session:', sessionUpdateError);
    }

    // R6 — turn boundary marker: final farmer-visible outcome of this turn.
    {
      const _rp: any = responsePayload as any;
      const _endSsot = getSessionSSOT(orchestratorResponse, orch);
      console.log(
        `[TURN_END] trace=${traceId} type=${(orchestratorResponse as any)?.type ?? 'n/a'} ` +
        `decision_status=${(orchestratorResponse as any)?.decision_output?.status ?? 'none'} ` +
        `graph_gap=${(orchestratorResponse as any)?.decision_output?.graph_gap ?? 'none'} ` +
        `options=${Array.isArray(_rp?.metadata?.clarification_options) ? _rp.metadata.clarification_options.length : 0} ` +
        `crop=${_endSsot?.crop_code ?? 'n/a'} stage=${_endSsot?.growth_stage ?? 'n/a'} ` +
        `das=${_endSsot?.days_since_sowing ?? 'n/a'} intent=${_endSsot?.intent_code ?? 'n/a'} ` +
        `content_len=${typeof responseContent === 'string' ? responseContent.length : 0} ` +
        `ms=${Date.now() - startTime}`,
      );
    }

    // ─── FARMING-MODE METADATA (badge renders with zero extra calls) ───
    (responsePayload as any).metadata = {
      ...((responsePayload as any).metadata || {}),
      farming_mode: farmingMode,
      farming_mode_label: farmingMode === 'unset'
        ? undefined
        : getUiString(modeLabelKey(farmingMode), detectedLanguage),
    };

    // ─── ONE-TIME ORGANIC-PREFERENCE ASK (FIX 1) ───
    // Rare fallback only: the chip appears when NEITHER land_crops.farming_type
    // NOR farmers.farming_preference is set. Never during clarification.
    if (farmingMode === 'unset' && farmingPreference === 'unset' && recommendationsProvided && !isClarificationResponse) {
      (responsePayload as any).metadata = {
        ...((responsePayload as any).metadata || {}),
        preference_prompt: {
          question: getUiString('preference.organic_ask', detectedLanguage),
          selectionType: 'single',
          options: (Object.keys(PREFERENCE_OPTION_VALUES) as Array<keyof typeof PREFERENCE_OPTION_VALUES>).map((k) => ({
            value: k,
            label: getUiString(k as any, detectedLanguage),
          })),
        },
      };
    }


    return new Response(
      JSON.stringify(responsePayload),

      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error(`❌ [${traceId}] ai-agriculture-chat Error:`, error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';

    // GRAPH_PIPELINE_BYPASSED is an internal audit/safety invariant, not a
    if (
      errorMessage.includes('GRAPH_PIPELINE_BYPASSED') ||
      errorMessage.includes('GRAPH_ORDER_ERROR') ||
      errorMessage.includes('GRAPH_RESULT_DROPPED')
    ) {
      console.error(`[GRAPH_INVARIANT_RECOVERED] trace_id=${traceId} ${errorMessage}`);
      return new Response(
        JSON.stringify({
          response: '🙏 I understood the crop problem, but the diagnosis engine needs one more clear observation before giving treatment advice. Please describe what you see in the field or send a crop photo.',
          sessionId: currentSessionIdForError,
          responseTime: Date.now() - startTime,
          metadata: {
            type: 'SYSTEM_ERROR',
            orchestrator_type: 'SYSTEM_ERROR_RECOVERED',
            trace_id: traceId,
            recovered: true,
            fallback_reason: errorMessage.includes('GRAPH_ORDER_ERROR')
              ? 'GRAPH_ORDER_ERROR'
              : errorMessage.includes('GRAPH_RESULT_DROPPED')
                ? 'GRAPH_RESULT_DROPPED'
                : 'GRAPH_PIPELINE_BYPASSED',
          },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }
    
    // PHASE A: Include trace_id in error response for debugging
    return new Response(
      JSON.stringify({
        error: 'Internal server error',
        details: errorMessage,
        timestamp: new Date().toISOString(),
        trace_id: traceId,
        fallback_advice: 'Please try again or contact an agricultural expert.'
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } finally {
    // Clean up dedup entry on completion (success or failure)
    if (typeof dedupeKey === 'string') {
      inFlightRequests.delete(dedupeKey);
    }
  }
});

// HELPER FUNCTIONS

// Normalize message content to English for NLU processing
// @deprecated REMOVED — normalizeToEnglish had only 23 hardcoded mappings,
function normalizeToEnglish(content: string): string {
  return content;
}

// Verify if response content matches target language.
function verifyLanguageConsistency(content: string, targetLanguage: string): boolean {
  if (targetLanguage === 'en') {
    const asciiRatio = (content.match(/[\x00-\x7F]/g) || []).length / content.length;
    return asciiRatio > 0.8;
  }
  
  // Strip emojis, numbers, whitespace, punctuation for ratio calculation
  const cleanText = content.replace(/[0-9₹%@\-/×.,()⛔⚠️🌾🐝🧤🔄📊📈💰✅❌🌤️🌧️💨🌡️🚨⏳🚫📌📋📍⏰🔧🛒🧪💡💊🌿👀🔍📖🎯📸📅🙏═─\n\r\s*#]+/g, '');
  
  const scriptRegex = getScriptRegex(targetLanguage);
  if (scriptRegex && cleanText.length > 20) {
    // Count script chars vs total significant chars
    const scriptChars = (cleanText.match(new RegExp(scriptRegex.source, 'g')) || []).length;
    const asciiAlpha = (cleanText.match(/[a-zA-Z]/g) || []).length;
    const total = scriptChars + asciiAlpha;
    if (total < 10) return true; // Too short to judge
    
    const scriptRatio = scriptChars / total;
    // If less than 30% is target script, it's predominantly English → needs translation
    return scriptRatio >= 0.3;
  }
  
  // Fallback: just check if ANY target script present
  if (scriptRegex) return scriptRegex.test(content);
  
  return true;
}

/**
 * SAFETY GATE (restored 2026-08-14): deterministic post-check on LLM language
 * rewrites. Every dosage-like token (number + unit) and every symbolic product
 * name present before the rewrite MUST survive it verbatim. If anything is
 * dropped or mutated, the caller falls back to the untranslated, fully-gated
 * advisory rather than shipping an altered dose to the farmer.
 */
function verifyTranslationFidelity(
  original: string,
  translated: string,
  actionsReturned: any[] | null | undefined,
): boolean {
  if (typeof original !== 'string' || typeof translated !== 'string' || translated.trim().length === 0) {
    return false;
  }

  const DOSAGE_RE = /\d+(?:[.,]\d+)?\s*(?:ml|g|gm|gram|kg|l|liter|litre|%|मिली|मिली\.|ग्रॅम|ग्राम|किलो|लिटर)\b/gi;
  const originalDoses = toAsciiDigits(original).match(DOSAGE_RE) ?? [];

  const norm = (s: string) => toAsciiDigits(s).toLowerCase().replace(/\s+/g, '');
  const translatedNorm = norm(translated);

  // 2026-12-06 — the number is compared as a WHOLE token. The substring test used before accepted
  // "200 g" rewritten as "2000 g" (live case: Azotobacter 200 g per acre shown as 2000 g).
  const translatedNumbers = new Set(numberTokensOf(translated));
  for (const dose of originalDoses) {
    {
      // Unit words may legitimately localize; the NUMBER must never change.
      const num = numberTokensOf(dose)[0];
      if (!num || !translatedNumbers.has(num)) {
        console.error(`🚨 [TRANSLATION_FIDELITY] dosage token lost/mutated: "${dose}" — falling back to untranslated advisory`);
        return false;
      }
    }
  }

  const products = (actionsReturned ?? [])
    .map((a: any) => a?.product_name)
    .filter((p: any) => typeof p === 'string' && p.trim().length > 0 && p !== 'N/A');

  // Product names legitimately transliterate (Urea → युरिया). Never reject the
  // translation for this — warn and keep it. Dosage NUMBERS above stay hard-gated.
  for (const product of products) {
    if (!translatedNorm.includes(norm(product)) && norm(original).includes(norm(product))) {
      console.warn(`[TRANSLATION_FIDELITY] product transliterated/absent: "${product}" — keeping translation`);
    }
  }

  return true;
}


// 2026-12-06 — reply for a direct question that was understood but has no rule for today's stage.
// English-only — forceTranslateResponse() handles localization at runtime. Every agronomic sentence
// is a decision_rules.action_text; this function adds field facts, labels and the timing reason
// (how far the rule's own stage is from today, from crop_stage_master / the rule's age window).
// Returned as separate blocks so each one is translated and number-checked on its own.
function buildSchedulePositionReply(
  ssot: { crop_code?: string | null; growth_stage?: string | null; days_since_sowing?: number | null },
  pos: SchedulePosition,
): string[] {
  const label = (v: unknown) => String(v ?? '').replace(/_/g, ' ').trim();
  const das = typeof ssot.days_since_sowing === 'number' ? ssot.days_since_sowing : null;
  const nowStage = label(ssot.growth_stage);
  const blocks: string[] = [];
  const facts = [label(ssot.crop_code), nowStage ? `stage ${nowStage}` : '',
    das !== null ? `day ${das}` : ''].filter(Boolean).join(', ');
  // 2026-12-07 — "schedule advice" / "schedule task": a water question now also carries the field
  // water check (its own verdict), so this line speaks only for the schedule rules.
  blocks.push(`Your field: ${facts}.\nThere is no verified schedule advice in our records for this stage of the crop today, so no schedule task is due today.`);
  for (const i of pos.previous) {
    const ago = das !== null ? das - i.position_das : null;
    const why = [
      `Earlier in the schedule, at the ${label(i.stage)} stage.`,
      ago !== null && ago > 0 ? `Its recommended time started about ${ago} days ago.` : '',
      nowStage ? `Your crop is now at the ${nowStage} stage.` : '',
    ].filter(Boolean).join(' ');
    blocks.push(`${why}\n${i.action_text}`);
  }
  for (const i of pos.next) {
    const ahead = das !== null ? i.position_das - das : null;
    const why = [
      `Next in the schedule, at the ${label(i.stage)} stage, from about day ${i.position_das}.`,
      ahead !== null && ahead > 0 ? `Your crop reaches it in about ${ahead} days, so it is not due yet.` : '',
    ].filter(Boolean).join(' ');
    blocks.push(`${why}\n${i.action_text}`);
  }
  if (pos.next.length === 0) blocks.push('Verified advice for a later stage is not in our records yet.');
  if (pos.previous.length > 0 || pos.next.length > 0) {
    blocks.push('These schedule lines are shown for reference only. They are not advice to apply today.');
  }
  return blocks;
}

// Every number in a text as a normalised whole token: native digits → ASCII, thousands commas
// removed, "4.0" and "4" equal. Used so a translated number is matched exactly, never as a substring.
function numberTokensOf(text: string): string[] {
  const raw = toAsciiDigits(String(text ?? '')).match(/\d+(?:,\d{3})*(?:\.\d+)?/g) ?? [];
  return raw.map((t) => {
    const n = Number(t.replace(/,/g, ''));
    return Number.isFinite(n) ? String(n) : t.replace(/,/g, '');
  });
}

// 2026-12-07 — one English block → the farmer's language, kept only when every number survives as a
// whole token; retried once, then left in English. Shared by the schedule-position reply and the
// field water check (same rule as before, moved out of the branch so both use one copy).
async function translateBlockChecked(
  block: string,
  lang: string,
  ai: { db: AITaskCall['db']; farmerId?: string | null; traceId?: string | null },
  tag: string,
): Promise<string> {
  if (!block || lang === 'en') return block;
  for (let _try = 0; _try < 2; _try++) {
    const _t = await forceTranslateResponse(block, lang, ai);
    if (_t !== block && verifyKnowledgeTranslationFidelity(block, _t)) return _t;
  }
  console.warn(`[${tag}][${ai.traceId ?? 'n/a'}] block kept in English (translation failed the number check twice)`);
  return block;
}

function verifyKnowledgeTranslationFidelity(original: string, translated: string): boolean {
  if (typeof original !== 'string' || typeof translated !== 'string' || !translated.trim()) return false;
  // 2026-12-06 — whole-token comparison (see numberTokensOf); a substring test let 200 pass as 2000.
  const numberTokens = numberTokensOf(original);
  const translatedNumbers = new Set(numberTokensOf(translated));
  for (const token of numberTokens) {
    if (!translatedNumbers.has(token)) {
      console.error(`[KNOWLEDGE_TRANSLATION_FIDELITY] numeric token lost: ${token}`);
      return false;
    }
  }
  // 2026-12-28 — a number that is not in the source text is refused too: "2000 g" came back as "2000 g (200 g per acre)".
  const known = new Set(numberTokens);
  const added = [...translatedNumbers].filter((n) => !known.has(n));
  if (added.length > 0) {
    console.error(`[KNOWLEDGE_TRANSLATION_FIDELITY] numeric token added: ${added.join(',')}`);
    return false;
  }
  return true;
}

// Force translate response to target language.
// Force-translate response to target language using LLM.
async function forceTranslateResponse(
  content: string,
  targetLang: string,
  ai: { db: AITaskCall['db']; farmerId?: string | null; traceId?: string | null },
): Promise<string> {
  if (targetLang === 'en') return content;

  // Check if content is already in target language (Devanagari check for mr/hi)
  const isDevanagariLang = ['mr', 'hi'].includes(targetLang);
  if (isDevanagariLang) {
    const textForCheck = content.replace(/[0-9₹%@\-/×.,()⛔⚠️🌾🐝🧤🔄📊📈💰✅❌🌤️🌧️💨🌡️🚨⏳🚫📌📋📍⏰🔧🛒🧪💡💊🌿👀🔍📖🎯📸📅🙏═─\n\r\s]+/g, '');
    const devanagariChars = (textForCheck.match(/[\u0900-\u097F]/g) || []).length;
    const totalSignificantChars = textForCheck.length;
    const devanagariRatio = totalSignificantChars > 0 ? devanagariChars / totalSignificantChars : 0;
    
    // Already sufficiently translated
    if (devanagariRatio >= 0.7 || totalSignificantChars <= 30) {
      return content;
    }
  }

  // LLM translation for ANY target language
  const LANG_NAMES: Record<string, string> = { 
    mr: 'Marathi', hi: 'Hindi', ta: 'Tamil', te: 'Telugu', 
    kn: 'Kannada', bn: 'Bengali', gu: 'Gujarati', pa: 'Punjabi' 
  };
  const langName = LANG_NAMES[targetLang] || targetLang;
  
  console.log(`🌐 [forceTranslate] Translating to ${langName} via LLM`);
  
  const translationPrompt = `Rewrite this advisory in clear, simple ${langName} for a farmer.
Explain naturally; do not translate word-by-word.
Keep all numbers, product names, dosages, emojis, and formatting exactly as-is.
Do NOT add any new information. Do NOT change dosages or product names.
Product names: local name followed by English in parentheses, e.g. युरिया (Urea). Never change any number or unit.

${NARRATION_VOICE_RULES}

Text to rewrite in ${langName}:
${content}`;

  const systemPrompt =
    `You rewrite agricultural advisories in clear, simple, respectful ${langName}. ` +
    `Never introduce yourself or claim a role. Use only ${langName} script. ` +
    `Keep numbers, product names, dosages unchanged. Output ONLY the rewritten text.`;

  // 2026-09-17 — TRANSLATION WIRING FIX: providers are tried in sequence, never one exclusive branch.
  // 2026-09-27 — AI model SSOT: that sequence (Lovable gateway → Gemini → OpenAI) and its models now
  // come from registry task brain.translate; a missing key skips a step, a failure moves to the next.
  // Same 8 s per model; 4000-token cap (was 2000 on the Gemini/OpenAI tiers and none on Lovable).
  const r = await callAITask({
    db: ai.db,
    task: 'brain.translate',
    functionName: 'ai-agriculture-chat',
    farmerId: ai.farmerId ?? null,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: translationPrompt },
    ],
    maxOutputTokens: 4000,
    temperature: 0.3, // sent only to models whose catalog contract allows a temperature (unchanged rule)
    attemptTimeoutMs: 8000,
    timeoutMs: 24000,
    // 2026-10-02 — the old attempt() treated a reply of 30 characters or fewer as a failure and moved to
    // the next provider; the router now does the same (minContentChars) instead of ending the chain.
    minContentChars: 31,
    metadata: { caller: 'forceTranslateResponse', trace_id: ai.traceId ?? null, target_lang: targetLang },
  });
  if (r.ok) {
    const text = r.content.trim();
    const cleaned = stripSelfIntroduction(text);
    if (cleaned.length > 30 && !isScriptClean(cleaned, targetLang)) {
      console.warn(`⚠️ [forceTranslate] ${r.modelKey} output failed script-purity check — keeping source text`);
      return content;
    }
    if (cleaned.length > 30) {
      console.log(`✅ [forceTranslate] ${r.modelKey} translation successful (${text.length} chars)${r.fallbackUsed ? ' (fallback)' : ''}`);
      return cleaned;
    }
    console.warn(`⚠️ [forceTranslate] ${r.modelKey} returned empty/short output`);
  } else {
    console.warn(`⚠️ [forceTranslate] brain.translate ${r.errorClass}: ${r.detail}`);
  }

  console.error(`🚨 [forceTranslate] no provider produced a ${langName} rewrite — returning untranslated content`);
  return content;
}

// Ensure primary_decision contains the SSOT rich texts from decision_rules.
function hydrateDecisionOutputRichText(decisionOutput: any): void {
  if (!decisionOutput?.primary_decision) return;

  const primary = decisionOutput.primary_decision;
  primary.application_details = primary.application_details || {};

  const app = primary.application_details as Record<string, any>;

  // 1) Prefer direct fields on primary_decision (some executors place them here)
  app.action_text ??= (primary as any).action_text;
  app.reason_text ??= (primary as any).reason_text;
  app.knowledge_text ??= (primary as any).knowledge_text;
  app.i18n_key ??= (primary as any).i18n_key;
  app.rule_id ??= primary.rule_id;

  // 2) If still missing, hydrate from matched_responses by rule_id
  const ruleId = primary.rule_id || app.rule_id;
  if (ruleId && Array.isArray(decisionOutput.matched_responses)) {
    const resp = decisionOutput.matched_responses.find((r: any) => r?.rule_id === ruleId);
    if (resp) {
      app.action_text ??= resp.action_text;
      app.reason_text ??= resp.reason_text;
      app.knowledge_text ??= resp.knowledge_text;
      app.i18n_key ??= resp.i18n_key;
    }
  }
}

// RESPONSE VALIDATION GATE - Prevents silent failures

interface ValidationResult {
  passed: boolean;
  errors: string[];
}

// Validate response before saving to database
function validateResponseBeforeSave(params: {
  decision_brain_source: boolean;
  actions_returned: any[] | null;
  responseContent: string;
  orchestratorResponse: OrchestratorResponse;
  traceId: string;
  language: string;  // Language-agnostic: accepts any language code
}): ValidationResult {
  const { decision_brain_source, actions_returned, responseContent, orchestratorResponse, traceId, language } = params;
  const errors: string[] = [];
  // CRITICAL FIX: Use explicitly passed language, not metadata (which doesn't contain language)
  const detectedLanguage = language;
  
  console.log(`🔍 [${traceId}] Running validation checks...`);
  
  // Check 1: If decision_brain_source is TRUE
  if (decision_brain_source) {
    console.log(`   ✓ Check 1: decision_brain_source = TRUE`);
    
    // Check 2: For DECISION_PROVIDED type, verify actions_returned is not empty
    if (orchestratorResponse.type === 'DECISION_PROVIDED') {
      if (!actions_returned || actions_returned.length === 0) {
        // Only flag as error if there's a decision_output with recommendations
        const decisionOutput = orchestratorResponse.decision_output;
        const hasPrimaryDecision = !!decisionOutput?.primary_decision;
        const hasSecondaryDecisions = (decisionOutput?.secondary_recommendations?.length || 0) > 0;
        
        if (hasPrimaryDecision || hasSecondaryDecisions) {
          errors.push(`VALIDATION_FAIL: decision_output has recommendations but actions_returned is empty`);
          console.log(`   ✗ Check 2: actions_returned is empty but decision_output has data`);
        } else {
          console.log(`   ✓ Check 2: actions_returned empty, but decision_output also empty (expected)`);
        }
      } else {
        console.log(`   ✓ Check 2: actions_returned has ${actions_returned.length} items`);
      }
    }
    
    // Check 3: Verify content field contains recommendation text (not empty)
    if (!responseContent || responseContent.trim().length === 0) {
      errors.push(`VALIDATION_FAIL: response content is empty`);
      console.log(`   ✗ Check 3: responseContent is empty`);
    } else if (responseContent.trim().length < 50) {
      // Increased threshold from 20 to 50 for more robust content check
      errors.push(`VALIDATION_FAIL: response content too short for decision brain output (${responseContent.length} chars)`);
      console.log(`   ✗ Check 3: responseContent too short: "${responseContent.substring(0, 50)}"`);
    } else {
      console.log(`   ✓ Check 3: responseContent has ${responseContent.length} chars`);
    }
    
    // Check 4: For decisions with actions, verify content mentions actionable language
    if (actions_returned && actions_returned.length > 0 && orchestratorResponse.type === 'DECISION_PROVIDED') {
      const contentLower = responseContent.toLowerCase();
      
      // Language-specific recommendation keywords
      const recommendationKeywords: Record<string, string[]> = {
        'mr': ['फवारणी', 'करा', 'द्या', 'वापरा', 'शिफारस', 'उपाय', 'नियंत्रण', 'काढा', 'टाका'],
        'hi': ['छिड़काव', 'करें', 'दें', 'उपयोग', 'सिफारिश', 'उपाय', 'नियंत्रण', 'हटाएं', 'लगाएं'],
        'en': ['spray', 'apply', 'use', 'recommend', 'control', 'remove', 'treat', 'dosage', 'application']
      };
      
      const keywords = recommendationKeywords[detectedLanguage as string] || recommendationKeywords['en'];
      const hasRecommendationIndicators = keywords.some(kw => contentLower.includes(kw.toLowerCase()));
      
      if (!hasRecommendationIndicators) {
        // CRITICAL FIX: Downgrade to WARNING instead of FAIL - this is a heuristic check
        // If we have actions and content > 100 chars, don't block the response
        if (responseContent.length > 100) {
          console.log(`   ⚠️ Check 4: Response may lack recommendation language for ${detectedLanguage} (warning only - content is substantive)`);
        } else {
          errors.push(`VALIDATION_WARN: actions_returned present but response may lack actionable recommendation language`);
          console.log(`   ⚠️ Check 4: Response may lack recommendation language for ${detectedLanguage} (short content)`);
        }
      } else {
        console.log(`   ✓ Check 4: Response contains recommendation language`);
      }
    }
    
    // NEW CHECK 5: Detect agricultural errors (harvest for young crops)
    const contentLower = responseContent.toLowerCase();
    const cropStage = orchestratorResponse.dataAudit?.land?.growth_stage?.toUpperCase() || '';
    const daysSinceSowing = orchestratorResponse.dataAudit?.land?.days_since_sowing;
    const crop = orchestratorResponse.dataAudit?.land?.current_crop?.toUpperCase() || '';
    const hasCropScheduleData = orchestratorResponse.dataAudit?.crop_schedule?.found === true;
    
    // CRITICAL FIX: Also check decision_output.input_context for crop data when dataAudit is incomplete
    const inputContext = (orchestratorResponse.decision_output as any)?.input_context || {};
    const fallbackDays = inputContext.days_after_sowing || inputContext.farmer_context?.days_after_sowing;
    const fallbackStage = inputContext.crop_stage || inputContext.farmer_context?.crop_stage;
    
    const effectiveDays = daysSinceSowing ?? fallbackDays ?? null;
    const effectiveStage = cropStage || fallbackStage?.toUpperCase() || '';
    
    // PRODUCTION FIX: Only truly young stages should be blocked for harvest
    const trulyYoungStages = ['GERMINATION', 'SEEDLING', 'EMERGENCE'];
    
    // Use crop-specific minimum harvest age instead of blanket 120 days
    const MIN_HARVEST_AGE: Record<string, number> = {
      'SUGARCANE': 270, 'COTTON': 150, 'RICE': 120, 'WHEAT': 120,
      'MAIZE': 90, 'SOYBEAN': 95, 'GROUNDNUT': 110, 'ONION': 120
    };
    const cropMinAge = MIN_HARVEST_AGE[crop] || 120;
    
    const hasValidCropData = (effectiveDays !== null && effectiveDays > 0) || effectiveStage;
    const isYoungCrop = hasValidCropData && (
      trulyYoungStages.includes(effectiveStage) || 
      (effectiveDays !== null && effectiveDays > 0 && effectiveDays < cropMinAge * 0.3) // Only block if < 30% of harvest age
    );
    
    // Check for harvest keywords in young crop responses
    const harvestKeywords = ['harvest', 'कापणी', 'काटाई', 'कटाई', 'वेचणी', 'काढणी', 'तोडणी'];
    const mentionsHarvest = harvestKeywords.some(kw => contentLower.includes(kw.toLowerCase()));
    
    if (isYoungCrop && mentionsHarvest) {
      errors.push(`VALIDATION_FAIL: Response recommends harvest for young crop (stage: ${effectiveStage}, days: ${effectiveDays})`);
      console.log(`   ✗ Check 5: AGRICULTURAL ERROR - Harvest recommended for ${effectiveStage} stage crop (${effectiveDays} days old)`);
    } else if (!hasValidCropData && mentionsHarvest) {
      // If we don't have crop data but response mentions harvest, don't block - just log warning
      console.log(`   ⚠️ Check 5: Response mentions harvest but no crop schedule data to validate (skipping check)`);
    } else {
      console.log(`   ✓ Check 5: No harvest-for-young-crop error (stage: ${effectiveStage || 'unknown'}, days: ${effectiveDays ?? 'unknown'})`);
    }
    
    // NEW CHECK 6: Validate product details are present for chemical/spray actions
    if (actions_returned && actions_returned.length > 0) {
      const primaryAction = actions_returned.find((a: any) => a.type === 'primary');
      if (primaryAction) {
        const actionType = primaryAction.action_type?.toUpperCase() || '';
        const isChemicalAction = ['SPRAY', 'INSECTICIDE', 'FUNGICIDE', 'PESTICIDE', 'CHEMICAL'].some(t => actionType.includes(t));
        
        if (isChemicalAction) {
          const hasProductName = !!primaryAction.application_details?.product_name || !!primaryAction.product_name;
          const hasDosage = !!primaryAction.application_details?.dosage || !!primaryAction.dosage;
          
          if (!hasProductName) {
            errors.push(`VALIDATION_WARN: Chemical action missing product_name`);
            console.log(`   ⚠️ Check 6: Chemical action lacks product_name`);
          }
          if (!hasDosage) {
            errors.push(`VALIDATION_WARN: Chemical action missing dosage`);
            console.log(`   ⚠️ Check 6: Chemical action lacks dosage`);
          }
          if (hasProductName && hasDosage) {
            console.log(`   ✓ Check 6: Chemical action has complete product details`);
          }
        }
      }
    }
    
    // NEW CHECK 7: SOURCE VALIDATION - Ensure all content comes from symbolic brain
    if (decision_brain_source && actions_returned && actions_returned.length > 0) {
      console.log(`   🔍 Check 7: Source validation - ensuring content matches symbolic brain output`);
      
      // Extract allowed products from actions_returned
      const allowedProducts = new Set<string>();
      for (const action of actions_returned) {
        const productName = action.product_name || action.application_details?.product_name;
        if (productName && typeof productName === 'string' && productName.length > 2) {
          allowedProducts.add(productName.toLowerCase());
          // Also add translated versions
          const translations = action.names || action.application_details?.names;
          if (translations) {
            if (translations.mr) allowedProducts.add(translations.mr.toLowerCase());
            if (translations.hi) allowedProducts.add(translations.hi.toLowerCase());
            if (translations.en) allowedProducts.add(translations.en.toLowerCase());
          }
        }
      }
      
      // Check for unauthorized percentage claims (effectiveness, success rate, etc.)
      const percentageClaimPatterns = [
        /(\d+)\s*%\s*(effective|success|cure|control|kill)/i,
        /(effective|success|cure).*?(\d+)\s*%/i
      ];
      
      for (const pattern of percentageClaimPatterns) {
        if (pattern.test(responseContent)) {
          // Check if this percentage is in the symbolic output
          const symbolicOutputStr = JSON.stringify(actions_returned);
          if (!pattern.test(symbolicOutputStr)) {
            errors.push(`VALIDATION_WARN: Response contains percentage effectiveness claim not in symbolic output`);
            console.log(`   ⚠️ Check 7: Unauthorized percentage claim detected`);
          }
        }
      }
      
      console.log(`   ✓ Check 7: Source validation complete (${allowedProducts.size} products allowed)`);
    }
  }
  
  return {
    passed: errors.filter(e => e.includes('VALIDATION_FAIL')).length === 0,
    errors
  };
}

// Generate fallback response when validation fails
function generateValidationFailureFallback(
  lang: string,
  validationErrors: string[],
  orchestratorResponse: OrchestratorResponse,
  actionsReturned?: any[] | null
): string {
  // CRITICAL FIX: If we have actions, build a minimal response from them
  // This prevents "technical issue" messages when we actually have recommendations
  if (actionsReturned && actionsReturned.length > 0) {
    console.log(`   🔄 Validation fallback: Building response from ${actionsReturned.length} available actions`);
    
    const parts: string[] = [];
    
    // Greeting
    parts.push(`🌾 ${getUiString('chat.greeting', lang)}`);
    
    // Header
    parts.push('📌 **What to do now:**');
    
    // Extract actions - with STRICT validation to prevent placeholder content
    const invalidNames = ['none', 'n/a', 'null', 'undefined', 'unknown', '', 'recommended treatment', 'additional measure'];
    
    const isValidProductName = (name: string | null | undefined): boolean => {
      if (!name) return false;
      const cleanName = name.toLowerCase().trim();
      return cleanName.length > 2 && !invalidNames.includes(cleanName);
    };
    
    const primaryAction = actionsReturned.find(a => a.type === 'primary');
    let hasValidPrimaryAction = false;
    
    if (primaryAction) {
      const rawProductName = primaryAction.product_name || 
                             primaryAction.application_details?.product_name || 
                             primaryAction.title;
      
      // CRITICAL: Validate product name is meaningful
      if (isValidProductName(rawProductName)) {
        hasValidPrimaryAction = true;
        
        // CRITICAL FIX: Translate chemical name to farmer-friendly language
        const translatedProductName = getProductName(rawProductName, lang);
        
        const rawDosage = primaryAction.dosage || primaryAction.application_details?.dosage;
        const isValidDosage = rawDosage && 
                              rawDosage !== 'N/A' && 
                              rawDosage !== 'See product label' &&
                              rawDosage.length > 0;
        
        let actionText = `1. **${translatedProductName}**`;
        // Only add dosage if not already included in translation
        if (isValidDosage && !translatedProductName.includes('/')) actionText += ` - ${rawDosage}`;
        parts.push(actionText);
      }
    }
    
    // If no valid primary action, check secondary actions
    if (!hasValidPrimaryAction) {
      console.log(`   ⚠️ Primary action invalid, checking secondary actions...`);
      
      // Check if any secondary action has valid data
      const validSecondaryActions = actionsReturned.filter(a => {
        if (a.type === 'primary') return false;
        const name = a.action || a.title || a.product_name;
        return isValidProductName(name);
      });
      
      if (validSecondaryActions.length === 0) {
        // NO valid actions at all - use technical issue fallback
        console.log(`   ⚠️ No valid actions found in actionsReturned, using technical fallback`);
        const fallbackText = `🌾 Hello Farmer Friend!\n\nI encountered a technical issue. Please try again or describe your problem in more detail.`;
        return fallbackText;
      }
      
      // Use valid secondary actions - TRANSLATE to farmer-friendly language
      validSecondaryActions.slice(0, 3).forEach((action, idx) => {
        const rawActionName = action.action || action.title || action.product_name;
        const translatedName = getProductName(rawActionName, lang);
        parts.push(`${idx + 1}. **${translatedName}**`);
      });
    } else {
      // Add secondary actions (only if primary was valid) - TRANSLATE names
      const secondaryActions = actionsReturned.filter(a => a.type === 'secondary');
      let actionIdx = 2;
      for (const action of secondaryActions.slice(0, 2)) {
        const rawActionName = action.action || action.title;
        if (isValidProductName(rawActionName)) {
          const translatedName = getProductName(rawActionName, lang);
          parts.push(`${actionIdx}. **${translatedName}**`);
          actionIdx++;
        }
      }
    }
    
    // Closing
    parts.push(`\n✅ ${getUiString('chat.closing', lang)} 🙏`);
    
    return parts.join('\n\n');
  }
  
  // Original fallback when no actions available
  // English-only fallback — forceTranslateResponse() handles localization at runtime
  return `🌾 **Hello Farmer Friend!**

I encountered a technical issue while preparing recommendations. Please provide the following information:

1. What is your crop?
2. What is the current problem?
3. What is the crop stage?

With this information, I can provide you proper guidance.`;
}

// Generate response when ALL actions were filtered
function generateAllActionsFilteredResponse(
  filteredActions: any[], 
  lang: string
): string {
  const parts: string[] = [];
  
  // Greeting
  parts.push(`${getUiString('chat.greeting', lang)} 🌾`);
  
  // Explanation
  parts.push('⚠️ Unable to provide recommendations at this time. Here\'s why:');
  
  // List filtered reasons by category
  const categoryReasons: Record<string, string[]> = {};
  filteredActions.forEach(action => {
    const category = action.filter_category || 'UNKNOWN';
    if (!categoryReasons[category]) categoryReasons[category] = [];
    categoryReasons[category].push(action.reason || action.action);
  });
  
  // English-only category labels — forceTranslateResponse() handles localization
  const categoryLabels: Record<string, string> = {
    REGULATORY: '📋 Regulatory Restrictions',
    SAFETY: '🛡️ Safety Reasons',
    SEASONAL: '📅 Seasonal Restrictions',
    WEATHER: '🌧️ Weather Conditions',
    ECONOMIC: '💰 Economic Factors',
    COMPATIBILITY: '⚗️ Compatibility Issues',
    UNKNOWN: 'ℹ️ Other Reasons'
  };
  
  Object.entries(categoryReasons).forEach(([category, reasons]) => {
    const label = categoryLabels[category] || category;
    parts.push(`\n${label}:`);
    reasons.slice(0, 2).forEach(reason => {
      parts.push(`  • ${reason}`);
    });
  });
  
  // Suggestion
  parts.push('\n💡 **What to do next:**\n1. Wait for weather conditions to improve\n2. Ask again when crop stage changes\n3. Send a clear photo of the crop');
  
  return parts.join('\n');
}

// EXTRACT & AUDIT ACTIONS WITH FILTER TRACE
interface ActionAuditLog {
  total_recommendations: number;
  total_filtered: number;
  validation_errors: string[];
  filter_categories: Record<string, number>;
}

interface FilterTraceEntry {
  filter_name: string;
  action: string;
  passed: boolean;
  reason?: string;
  category?: string;
}

type FilterCategory = 'REGULATORY' | 'SAFETY' | 'SEASONAL' | 'WEATHER' | 'ECONOMIC' | 'COMPATIBILITY' | 'EMERGENCY' | 'UNKNOWN';

function categorizeFilterReason(reason: string, blockedByRule?: string): FilterCategory {
  const reasonLower = (reason || '').toLowerCase();
  const ruleLower = (blockedByRule || '').toLowerCase();
  
  // Emergency: immediate danger, acute toxicity
  if (reasonLower.includes('emergency') || reasonLower.includes('acute') || 
      reasonLower.includes('immediate') || reasonLower.includes('danger')) {
    return 'EMERGENCY';
  }
  
  // Regulatory: pesticide bans, government restrictions
  if (reasonLower.includes('banned') || reasonLower.includes('regulated') || 
      reasonLower.includes('prohibited') || ruleLower.includes('REG_')) {
    return 'REGULATORY';
  }
  
  // Safety: PHI, worker safety, toxicity
  if (reasonLower.includes('phi') || reasonLower.includes('safety') || 
      reasonLower.includes('toxic') || reasonLower.includes('harmful') ||
      ruleLower.includes('SAFETY_') || reasonLower.includes('pre-harvest')) {
    return 'SAFETY';
  }
  
  // Seasonal: wrong season, wrong growth stage
  if (reasonLower.includes('season') || reasonLower.includes('stage') || 
      reasonLower.includes('timing') || ruleLower.includes('SEASON_')) {
    return 'SEASONAL';
  }
  
  // Weather: rain, wind, temperature
  if (reasonLower.includes('rain') || reasonLower.includes('weather') || 
      reasonLower.includes('wind') || reasonLower.includes('temperature')) {
    return 'WEATHER';
  }
  
  // Economic: cost, availability
  if (reasonLower.includes('cost') || reasonLower.includes('expensive') || 
      reasonLower.includes('unavailable')) {
    return 'ECONOMIC';
  }
  
  // Compatibility: tank mix issues
  if (reasonLower.includes('compatible') || reasonLower.includes('mix') || 
      reasonLower.includes('incompatible')) {
    return 'COMPATIBILITY';
  }
  
  return 'UNKNOWN';
}

function extractAndAuditActionsWithFilterTrace(orchestratorResponse: OrchestratorResponse, traceId: string, detectedLanguage: string = 'en'): {
  actions_returned: any[] | null;
  actions_filtered_out: any[] | null;
  audit_log: ActionAuditLog;
  filter_trace: FilterTraceEntry[];
} {
  const audit_log: ActionAuditLog = {
    total_recommendations: 0,
    total_filtered: 0,
    validation_errors: [],
    filter_categories: {}
  };
  
  const filter_trace: FilterTraceEntry[] = [];
  
  // Return early for non-decision types
  if (orchestratorResponse.type !== 'DECISION_PROVIDED') {
    console.log(`📋 [${traceId}] Non-decision response type: ${orchestratorResponse.type}`);
    return { actions_returned: null, actions_filtered_out: null, audit_log, filter_trace };
  }

  const decisionOutput = orchestratorResponse.decision_output;
  
  if (!decisionOutput) {
    audit_log.validation_errors.push('decision_output is null/undefined');
    return { actions_returned: null, actions_filtered_out: null, audit_log, filter_trace };
  }

  const actionsReturned: any[] = [];
  
  // Extract and validate primary decision
  if (decisionOutput.primary_decision) {
    const primary = decisionOutput.primary_decision;
    
    // Validation: Check required fields (NOTE: priority is optional for symbolic decisions)
    const validationErrors: string[] = [];
    if (!primary.action_type) validationErrors.push('primary.action_type missing');
    // CRITICAL FIX: priority is optional - don't fail validation for missing priority
    // The decision brain may not always set priority, but the decision is still valid
    
    // Build enriched action object with title/description
    const enrichedAction = {
      type: 'primary',
      action_type: primary.action_type,
      // Generate title from action type — use detected language, not hardcoded 'mr'
      title: generateActionTitle(primary, detectedLanguage),
      // Generate description from action details
      description: generateActionDescription(primary, detectedLanguage),
      product_name: primary.application_details?.product_name,
      dosage: primary.application_details?.concentration,
      timing: primary.timing,
      urgency: primary.urgency,
      priority: (primary as any).priority || 'HIGH',
      ipm_level: primary.ipm_level,
      rule_id: primary.rule_id,
      efficacy_percent: primary.expected_outcomes?.efficacy_percent,
      target: {
        pest_code: primary.target?.pest_code,
        disease_code: primary.target?.disease_code,
        nutrient_deficiency: primary.target?.nutrient_deficiency
      },
      // Actions array for compatibility
      actions: [primary.action_type]
    };
    
    // Log filter trace for primary action (it passed all filters)
    filter_trace.push({
      filter_name: 'DECISION_GRAPH_OUTPUT',
      action: primary.action_type,
      passed: true
    });
    
    actionsReturned.push(enrichedAction);
    validationErrors.forEach(e => audit_log.validation_errors.push(e));
  }

  // Extract and validate secondary actions
  if (decisionOutput.secondary_actions && decisionOutput.secondary_actions.length > 0) {
    for (const secondary of decisionOutput.secondary_actions) {
      // Validation
      if (!secondary.action) {
        audit_log.validation_errors.push('secondary.action missing');
      }
      
      // Log filter trace for secondary action
      filter_trace.push({
        filter_name: 'SECONDARY_ACTION_INCLUDED',
        action: secondary.action || 'UNKNOWN',
        passed: true
      });
      
      actionsReturned.push({
        type: 'secondary',
        action: secondary.action,
        title: secondary.action, // Use action as title for secondary
        description: secondary.reason || '',
        reason: secondary.reason,
        timing: secondary.timing,
        priority: secondary.priority || 'MEDIUM',
        ipm_level: (secondary as any).ipm_level,
        rule_id: (secondary as any).rule_id,
        actions: [secondary.action]
      });
    }
  }

  // Extract blocked/filtered actions with comprehensive categorization and tracing
  const actionsFilteredOut: any[] = [];
  
  if (decisionOutput.blocked_actions && decisionOutput.blocked_actions.length > 0) {
    for (const blocked of decisionOutput.blocked_actions) {
      const filterCategory = categorizeFilterReason(blocked.reason, blocked.blocked_by_rule);
      
      // Track category counts
      audit_log.filter_categories[filterCategory] = 
        (audit_log.filter_categories[filterCategory] || 0) + 1;
      
      // Log filter trace for blocked action with explicit reason
      filter_trace.push({
        filter_name: blocked.blocked_by_rule || 'SAFETY_GUARDIAN',
        action: blocked.action || 'UNKNOWN',
        passed: false,
        reason: blocked.reason,
        category: filterCategory
      });
      
      actionsFilteredOut.push({
        action: blocked.action,
        blocked_by_rule: blocked.blocked_by_rule,
        reason: blocked.reason,
        filter_category: filterCategory, // WHY it was filtered
        priority: blocked.priority,
        alternatives: blocked.alternatives || [],
        // Additional explicit reason fields for transparency
        explicit_reason: buildExplicitFilterReason(blocked, filterCategory)
      });
    }
  }

  audit_log.total_recommendations = actionsReturned.length;
  audit_log.total_filtered = actionsFilteredOut.length;

  return {
    actions_returned: actionsReturned.length > 0 ? actionsReturned : null,
    actions_filtered_out: actionsFilteredOut.length > 0 ? actionsFilteredOut : null,
    audit_log,
    filter_trace
  };
}

// Build explicit human-readable filter reason
function buildExplicitFilterReason(blocked: any, category: FilterCategory): string {
  const reasons: Record<FilterCategory, string> = {
    EMERGENCY: `EMERGENCY BLOCK: ${blocked.reason || 'Immediate safety concern'}`,
    REGULATORY: `REGULATORY COMPLIANCE: ${blocked.reason || 'Product banned or restricted by government regulations'}`,
    SAFETY: `SAFETY RESTRICTION: ${blocked.reason || 'Pre-harvest interval (PHI) or toxicity concern'}`,
    SEASONAL: `SEASONAL MISMATCH: ${blocked.reason || 'Not appropriate for current crop growth stage'}`,
    WEATHER: `WEATHER CONDITIONS: ${blocked.reason || 'Current weather unsuitable for application'}`,
    ECONOMIC: `ECONOMIC FACTOR: ${blocked.reason || 'Cost or availability concern'}`,
    COMPATIBILITY: `COMPATIBILITY ISSUE: ${blocked.reason || 'Cannot be mixed with other products'}`,
    UNKNOWN: `FILTERED: ${blocked.reason || 'Action blocked by system rules'}`
  };
  
  return reasons[category];
}

// Generate human-readable title for an action
function generateActionTitle(primary: any, lang: string): string {
  const actionType = primary.action_type || 'UNKNOWN';
  const productName = primary.application_details?.product_name;
  
  // English-only titles — forceTranslateResponse() handles localization at runtime
  const titles: Record<string, string> = {
    SPRAY: productName ? `Apply ${productName}` : 'Insecticide Spray',
    FERTILIZER: 'Apply Fertilizer',
    NO_ACTION: 'No Action Required',
    MONITOR_ONLY: 'Monitor Only',
    CULTURAL: 'Cultural Practice',
    BIOLOGICAL: 'Biological Control',
    MECHANICAL: 'Mechanical Control',
    IRRIGATION: 'Irrigation Management',
    HERBICIDE: 'Weed Control',
    FUNGICIDE: 'Fungicide Application',
    INSECTICIDE: 'Insecticide Application',
  };
  
  return titles[actionType] || actionType;
}

// Generate human-readable description for an action
function generateActionDescription(primary: any, lang: string): string {
  const parts: string[] = [];
  
  if (primary.target?.pest_code) {
    parts.push(`Target: ${primary.target.pest_code}`);
  }
  if (primary.target?.disease_code) {
    parts.push(`Target: ${primary.target.disease_code}`);
  }
  if (primary.application_details?.concentration) {
    parts.push(`Dosage: ${primary.application_details.concentration}`);
  }
  if (primary.expected_outcomes?.efficacy_percent) {
    parts.push(`Efficacy: ${primary.expected_outcomes.efficacy_percent}%`);
  }
  
  return parts.join(' | ') || 'Recommendation based on current conditions';
}

// POST-PROCESSING: Convert Decision Brain output to natural language
/**
 * 2026-08-20 — CONTEXT-AWARE FALLBACKS. A land-scoped room already knows the
 * crop / stage / DAS. No farmer-visible fallback may ask for them again.
 */
export interface FallbackLandCtx {
  crop_name?: string | null;
  growth_stage?: string | null;
  days_since_sowing?: number | null;
}

function deriveLandCtx(response: any): FallbackLandCtx | null {
  const land = response?.dataAudit?.land;
  const canon = response?.metadata?.canonicalContext;
  const crop = land?.current_crop ?? canon?.crop_code ?? canon?.crop_name ?? null;
  if (!crop) return null;
  return {
    crop_name: String(crop),
    growth_stage: land?.growth_stage ?? canon?.growth_stage ?? null,
    days_since_sowing: land?.days_since_sowing ?? canon?.days_since_sowing ?? null,
  };
}

const FALLBACK_STAGE_LABELS: Record<string, Record<string, string>> = {
  mr: { germination: 'उगवण', seedling: 'रोपे', tillering: 'फुटवे', vegetative: 'वाढ', panicle_initiation: 'लोंबी सुरुवात', booting: 'पोटरी', flowering: 'फुलोरा', maturity: 'पक्वता' },
  hi: { germination: 'अंकुरण', seedling: 'अंकुर', tillering: 'कल्ले', vegetative: 'बढ़वार', panicle_initiation: 'बाली प्रारंभ', booting: 'गोभ', flowering: 'फूल', maturity: 'परिपक्वता' },
};

function stageLabel(stage: string | null | undefined, lang: string): string {
  const key = String(stage ?? '').trim().toLowerCase();
  if (!key) return '';
  return FALLBACK_STAGE_LABELS[lang]?.[key] || key.replace(/_/g, ' ');
}

/** Localized fallback that NEVER asks for information already in context. */
function buildContextAwareFallback(landCtx: FallbackLandCtx | null | undefined, lang: string): string | null {
  if (!landCtx?.crop_name) return null;
  const crop = landCtx.crop_name;
  const das = landCtx.days_since_sowing;
  const stage = stageLabel(landCtx.growth_stage, lang);
  const dasPart = (typeof das === 'number' && isFinite(das)) ? das : null;
  if (lang === 'mr') {
    const ctx = [dasPart !== null ? `दिवस ${dasPart}` : '', stage].filter(Boolean).join(', ');
    return `तुमच्या ${crop} पिकासाठी${ctx ? ` (${ctx})` : ''} नेमकं काय हवं आहे ते थोडक्यात सांगा — खत, पाणी, फवारणी की दुसरं काही?`;
  }
  if (lang === 'hi') {
    const ctx = [dasPart !== null ? `दिन ${dasPart}` : '', stage].filter(Boolean).join(', ');
    return `आपकी ${crop} फसल के लिए${ctx ? ` (${ctx})` : ''} आपको क्या चाहिए, संक्षेप में बताइए — खाद, पानी, छिड़काव या कुछ और?`;
  }
  const ctx = [dasPart !== null ? `day ${dasPart}` : '', stage].filter(Boolean).join(', ');
  return `For your ${crop} crop${ctx ? ` (${ctx})` : ''}, tell me briefly what you need — fertiliser, water, spraying or something else?`;
}

async function getResponseContent(response: OrchestratorResponse, language: string): Promise<string> {
  const lang = language;
  const __landCtx = deriveLandCtx(response as any);
  console.log(`📝 [PostProcessor] Converting response type: ${response.type} to language: ${lang}`);
  console.log(`📝 [PostProcessor] Response assembly:`, {
    has_communication: !!response.communication,
    has_decision_output: !!response.decision_output,
    comm_keys: (response.communication as any)?.main_message ? Object.keys((response.communication as any).main_message) : [],
    decision_status: (response.decision_output as any)?.status,
    has_primary: !!response.decision_output?.primary_decision,
    // P6: graph observability at the response boundary
    graphExecuted: (response as any)?.graph_snapshot?.graph_executed
      ?? (response as any)?.metadata?.graph_executed
      ?? false,
    graph_gap: (response.decision_output as any)?.graph_gap ?? null,
    trace_id: (response as any)?.graph_snapshot?.trace_id
      ?? (response.decision_output as any)?.trace_id
      ?? null,
  });

  
  switch (response.type) {
    case 'DECISION_PROVIDED':
      // PRIMARY PATH: Decision Brain generated recommendations
      const comm = response.communication;
      const decisionOutput = response.decision_output;
      
      // Step 1: Try FarmerCommunication structure FIRST (preferred - already translated)
      // This includes both sections format AND full_text format (LLM-first path)
      const communicationText = flattenCommunicationToText(comm, language);
      if (communicationText && communicationText.length > 50) {
        console.log(`   ✅ Using FarmerCommunication text (${communicationText.length} chars)`);
        return communicationText;
      }
      
      // Step 2: Check decision_output if communication is incomplete
      if (decisionOutput?.primary_decision || 
          (decisionOutput?.secondary_actions && decisionOutput.secondary_actions.length > 0)) {
        console.log(`   ✅ Building from decision_output (primary or secondary actions found)`);
        return await buildFormattedRecommendationsList(decisionOutput, lang);
      }
      
      // Step 3: Fallback - only when truly no recommendations
      console.log(`   ⚠️ No valid communication or decision_output - generating fallback`);
      return generateNoRecommendationsFallback(response, lang);
      
    case 'CLARIFICATION_QUESTION':
    case 'CLARIFICATION_NEEDED' as any:
      // Priority 1: question object with language-specific text (prefer lang, fallback to en)
      const questionText = (response.question as any)?.[`text_${lang}`] || response.question?.text_en || '';
      if (questionText) return questionText;
      
      // Priority 2: communication.main_message.full_text (ZERO_CODE_GATE path)
      const commFullText = (response.communication as any)?.main_message?.full_text;
      if (commFullText) {
        const commText = commFullText[lang] || commFullText['en'] || '';
        if (commText) return commText;
      }
      
      // Priority 3: communication.farmer_message (legacy path)
      if ((response.communication as any)?.farmer_message) return (response.communication as any).farmer_message;
      
      // Priority 4: response.response (direct response field)
      if ((response as any).response) return (response as any).response;
      
      // Fallback: generate clarification prompt
      return generateClarificationPrompt(response, lang);
      
    case 'PHOTO_REQUEST':
      return (response.photo_instructions as any)?.[`text_${lang}`] || response.photo_instructions?.text_en || '';
    case 'SAFETY_BLOCKED':
      return (response.blocked_reason as any)?.[`reason_${lang}`] || response.blocked_reason?.reason_en || '';
    case 'ESCALATION_REQUIRED':
      return (response.escalation as any)?.[`message_${lang}`] || response.escalation?.message_en || '';
    case 'LLM_RESPONSE' as any:
      return (response as any).llm_response || 
             response.escalation?.message_en || '';
    
    // CRITICAL FIX: Handle SYSTEM_ERROR properly - provide helpful advice
    case 'SYSTEM_ERROR':
      console.log(`   ⚠️ SYSTEM_ERROR response - generating helpful fallback`);
      const fallbackAdvice = response.error?.fallback_advice || '';
      return generateHelpfulErrorResponse(lang, fallbackAdvice, __landCtx);

    // SC-2 FIX (2026-07-25): DIAGNOSTIC_ESCALATION — emitted by
    case 'DIAGNOSTIC_ESCALATION' as any: {
      const commFull = (response.communication as any)?.main_message?.full_text as any;
      const commText = commFull?.[lang] || commFull?.en || '';
      if (commText) return commText;
      if ((response.communication as any)?.farmer_message) return (response.communication as any).farmer_message;
      const escText = (response.escalation as any)?.[`message_${lang}`] || response.escalation?.message_en || '';
      if (escText) return escText;
      console.warn(`   ⚠️ DIAGNOSTIC_ESCALATION with no communication payload — using generic escalation prompt`);
      return generateNoRecommendationsFallback(response, lang);
    }

    default:
      // NEVER silent - even for unknown types, provide helpful response
      console.log(`   ⚠️ Unknown response type: ${response.type} - generating helpful fallback`);
      return generateHelpfulErrorResponse(lang, '', __landCtx);
  }
}

// FALLBACK: When decision brain runs but produces no recommendations
function generateNoRecommendationsFallback(response: OrchestratorResponse, lang: string): string {
  const parts: string[] = [];
  
  // Greeting
  parts.push(`${getUiString('chat.greeting', lang)} 🌾`);
  
  // Extract context clues from response
  const nluIntent = (response.metadata as any)?.nlu_output?.primary_intent;
  const detectedPest = (response.metadata as any)?.nlu_output?.pest_mentions?.[0];
  const detectedDisease = (response.metadata as any)?.nlu_output?.disease_mentions?.[0];
  const detectedCrop = (response.metadata as any)?.nlu_output?.crop_mentions?.[0];
  
  // NOTE: Reaching this fallback means the OBSERVATION_REQUIRED contract
  if (detectedPest || detectedDisease) {
    const target = detectedPest || detectedDisease;
    parts.push(`Noted: ${target}. Please share what you currently observe in the field so I can advise precisely.`);
  } else {
    parts.push('Please share what you currently observe in the field so I can advise precisely.');
  }

  
  return parts.join('\n\n');
}

// Build formatted numbered list from decision output
async function buildFormattedRecommendationsList(
  decision: any,
  lang: string,
  supabaseClient?: any,
  marketProductMemo: MarketProductMemo = new Map(),
  farmingPreference: 'unset' | 'conventional' | 'organic' | 'integrated' = 'unset',
): Promise<string> {
  const parts: string[] = [];
  
  // Greeting
  parts.push(`${getUiString('chat.greeting', lang)} 🌾`);
  
  const primary = decision.primary_decision;
  
  // Status handling
  if (decision.status === 'BLOCKED') {
    const blockedReason = decision.blocked_actions?.[0]?.reason || 'Safety check required';
    parts.push(`⚠️ **Stop:** ${blockedReason}`);
    return parts.join('\n\n');
  }
  
  if (decision.status === 'WEATHER_DELAYED') {
    parts.push('⏱️ **Postpone spray** - Spray when weather clears. Continue crop monitoring for now.');
    return parts.join('\n\n');
  }
  
  // Action type - NO ACTION / MONITOR
  if (primary?.action_type === 'NO_ACTION' || primary?.action_type === 'MONITOR_ONLY') {
    parts.push('👀 **No action required at this time.** Continue monitoring.');

    // If decision_rules provided rich text, include it so response stays SSOT-based
    const app = primary?.application_details || {};
    // FIX A: diagnosis/differential text + knowledge_text are brain-only.
    const actionText = farmerSafeActionText(app.action_text, { ...app, rule_id: primary?.rule_id });
    const reasonText = farmerSafeActionText(app.reason_text, { ...app, rule_id: primary?.rule_id });

    if (actionText) parts.push(`\n🧾 **Action:** ${actionText}`);
    if (reasonText) parts.push(`\n🔍 **Reason:** ${oneLine(reasonText, 240)}`);

    return parts.join('\n\n');
  }
  
  // Primary recommendation as numbered list
  if (primary) {
    parts.push('📌 **Recommendations:**');
    
    let recNumber = 1;
    const recParts: string[] = [];
    
    // Primary action - CRITICAL FIX: Validate through extractRichRuleData to prevent contaminated data
    const appDetails = primary.application_details || {};
    const richData = extractRichRuleData(primary, appDetails);
    const productName = richData.active_ingredient ? getProductName(richData.active_ingredient, lang) : 'Recommended product';
    const dosage = richData.dosage_per_acre || '';
    const timing = primary.timing?.best_time_of_day || 'MORNING';
    const method = appDetails.method || appDetails.application_method || '';

    // PRODUCT MAPPING: Look up market brand names for the active ingredient
    let marketProductLine = '';
    if (richData.active_ingredient && supabaseClient) {
      try {
        const cropCode = decision.metadata?.crop_code || decision.primary_decision?.target?.crop || '';
        const marketResult = await lookupMarketProductsMemoized(
          marketProductMemo,
          supabaseClient,
          richData.active_ingredient,
          cropCode,
        );
        marketProductLine = formatMarketProducts(marketResult.products, lang);
      } catch (err) {
        console.warn(`[ProductMapping] Lookup failed, continuing without market products:`, err);
      }
    }

    // NEW: Also include SSOT rich texts from decision_rules (action_text/reason_text/knowledge_text)
    const app = primary.application_details || {};
    // FIX A: diagnosis-category action_text and knowledge_text stay brain-only.
    const actionText = farmerSafeActionText(app.action_text, { ...app, rule_id: primary?.rule_id });
    const reasonText = farmerSafeActionText(app.reason_text, { ...app, rule_id: primary?.rule_id });

    // English-only labels — forceTranslateResponse() handles localization
    const richLabels = { action: 'Action', reason: 'Reason' };

    // 2026-09-06 — WHAT / WHY / HOW wiring from decision_rules columns.
    // Live trace_mtppg69l_ke7z6s rendered RICE_NUTR_LATE_N_BLOCK_001 (a prohibition)
    // as "1. Recommended product / Morning 6-10 AM / 90% effective": the header,
    // the timing and the percentage were all template defaults, and the "% effective"
    // was the rule's confidence_score. A prohibition has no product, no spray time
    // and no efficacy; a recommendation is WHAT (action_text) → HOW (product, dose,
    // method, water, timing) → WHY (reason_text) → SAFETY (PHI, re-entry, safety
    // level) → CHECK (success_indicators). Every line comes from a DB column; when
    // the column is empty the line is omitted, never defaulted.
    const _actionTypeUp = String(primary.action_type || '').toUpperCase();
    const _isBlockAction = /^(BLOCK|NO_ACTION_REQUIRED|URGENT_BLOCK|WEATHER_BLOCK|AVOID)$/.test(_actionTypeUp) || String(app.rule_intent || '').toLowerCase() === 'block';
    const _hasProduct = !!(richData.active_ingredient || dosage);
    const _isImperative = /^(URGENT_ACTION|COMMAND)$/.test(_actionTypeUp) || String(app.rule_intent || '').toLowerCase() === 'command';
    const timingLabels: Record<string, string> = { MORNING: 'Morning 6-10 AM', EVENING: 'Evening 4-6 PM', ANY: 'Any time' };
    const _timingFromDb = !!primary.timing?.best_time_of_day;   // only render timing the decision actually carries
    const _phiDays = app.phi_days ?? richData.phi_days ?? null;
    const _reentry = app.reentry_interval_hours ?? null;
    const _safetyLevel = String(app.farmer_safety_level || '').toLowerCase();
    const _water = app.water_volume_per_acre || app.water_volume || '';
    const _checks: string[] = Array.isArray(app.success_indicators) ? app.success_indicators.filter((x: unknown) => typeof x === 'string' && x.trim()) : [];

    let primaryText = '';
    if (_isBlockAction) {
      // WHAT NOT → WHY. No product, no timing, no efficacy, no market names.
      primaryText = `⛔ **${recNumber}. Do not do this now**`;
      if (actionText) primaryText += `\n   🧾 **${richLabels.action}:** ${actionText}`;
      if (reasonText) primaryText += `\n   🔍 **${richLabels.reason}:** ${oneLine(reasonText, 240)}`;
    } else {
      // WHAT — for an imperative rule the action leads the card, the product follows.
      if (_isImperative && actionText) {
        primaryText = `**${recNumber}. ${oneLine(actionText, 160)}**`;
      } else {
        primaryText = `**${recNumber}. ${_hasProduct ? productName : (actionText ? oneLine(actionText, 120) : productName)}**`;
      }
      // HOW — product, dose, method, water, timing (DB-backed lines only)
      if (_hasProduct) {
        if (_isImperative) primaryText += `\n   🧪 ${productName}${dosage ? ` @ ${dosage}` : ''}`;
        else if (dosage) primaryText += ` @ ${dosage}`;
      }
      if (method) primaryText += `\n   📍 ${getMethodTranslation(method, lang)}`;
      if (_water) primaryText += `\n   💧 ${_water}`;
      if (_timingFromDb) primaryText += `\n   ⏰ ${timingLabels[timing] || timing}`;
      if (marketProductLine) primaryText += `\n   ${marketProductLine}`;
      if (actionText && !_isImperative) primaryText += `\n   🧾 **${richLabels.action}:** ${actionText}`;
      else if (actionText && _isImperative && actionText.length > 160) primaryText += `\n   🧾 **${richLabels.action}:** ${actionText}`;
      // WHY
      if (reasonText) primaryText += `\n   🔍 **${richLabels.reason}:** ${oneLine(reasonText, 240)}`;
      // SAFETY — from decision_rules only
      const _safety: string[] = [];
      if (typeof _phiDays === 'number' && _phiDays > 0) _safety.push(`PHI ${_phiDays} days before harvest`);
      if (typeof _reentry === 'number' && _reentry > 0) _safety.push(`re-entry after ${_reentry} h`);
      if (_safetyLevel && _safetyLevel !== 'safe') _safety.push(`safety: ${_safetyLevel}`);
      if (_safety.length) primaryText += `\n   ⚠️ ${_safety.join(' · ')}`;
      // CHECK
      if (_checks.length) primaryText += `\n   ✅ Check: ${_checks.slice(0, 3).join('; ')}`;
      // Efficacy ONLY when the rule carries a measured yield gain (roi_yield_gain_pct);
      // expected_outcomes.efficacy_percent was derived from confidence_score and is not rendered.
      const _yieldGain = app.roi_yield_gain_pct ?? richData.roi_yield_gain_pct ?? null;
      if (typeof _yieldGain === 'number' && _yieldGain > 0) primaryText += ` | 📈 yield gain up to ${_yieldGain}%`;
    }
    // FIX A: knowledge_text intentionally omitted from farmer output.

    recParts.push(primaryText);
    recNumber++;
    
    // Secondary actions - CRITICAL FIX: Translate action names
    if (decision.secondary_actions && decision.secondary_actions.length > 0) {
      decision.secondary_actions.slice(0, 2).forEach((alt: any) => {
        if (alt.action && alt.action !== 'N/A' && alt.action !== 'None') {
          // Translate action type to farmer language
          const translatedAction = getActionTranslation(alt.action, lang);
          // Also translate reason if it contains technical terms
          const reason = alt.reason || '';
          recParts.push(`**${recNumber}. ${translatedAction}** ${reason ? `- ${reason}` : ''}`);
          recNumber++;
        }
      });
    }
    
    parts.push(recParts.join('\n'));

    // FIX 4 — multi-observation completeness: every other fired rule gets a
    // short DB-text-only block (ordered by priority), so N + K both render.
    try {
      const _secBlocks = collectSecondaryRuleBlocks(decision, primary?.rule_id, 2);
      const _secText = renderSecondaryRuleBlocksPlain(_secBlocks);
      if (_secText) {
        console.log(`[SECONDARY_RULE_BLOCKS] count=${_secBlocks.length} ids=${_secBlocks.map(b => b.rule_id).join(',')}`);
        parts.push(_secText.trim());
      }
    } catch (secErr) {
      console.warn(`[SECONDARY_RULE_BLOCKS] failed: ${(secErr as Error).message}`);
    }

    // FIX 4 — farming-mode matrix on the fallback/timeout path so the collapsed
    // organic teaser is not lost when the LLM formatter never ran.
    try {
      const _organicSource = (primary?.application_details?.organic_alternative
        ?? richData?.organic_alternative ?? '') as string;
      const _tail = buildOrganicTailBlock(_organicSource, farmingPreference, lang);
      if (_tail) parts.push(_tail.trim());
    } catch (orgErr) {
      console.warn(`[ORGANIC_TAIL] failed: ${(orgErr as Error).message}`);
    }
  }
  
  // Closing
  parts.push(`\n✅ ${getUiString('chat.closing', lang)} 🙏`);
  
  return parts.join('\n\n');
}

// Generate clarification prompt when question text is missing
function generateClarificationPrompt(response: OrchestratorResponse, lang: string): string {
  // English-only — forceTranslateResponse() handles localization at runtime
  return 'Please provide more details about your question. Tell us the crop name, problem, and symptoms.';
}

// Generic acknowledgment for unknown response types
function generateGenericAcknowledgment(lang: string): string {
  return generateHelpfulErrorResponse(lang, '');
}

// PRODUCTION FIX: Generate helpful error response with actionable guidance
function generateHelpfulErrorResponse(
  lang: string,
  fallbackAdvice: string,
  landCtx?: FallbackLandCtx | null,
): string {
  // 2026-08-20 — when the land-scoped canonical context already knows the crop,
  // never ask the farmer what the crop is. Localized, context-aware prompt.
  const ctxText = buildContextAwareFallback(landCtx, lang);
  if (ctxText) {
    return `${fallbackAdvice ? fallbackAdvice + '\n\n' : ''}${ctxText}`;
  }
  // English-only — forceTranslateResponse() handles localization at runtime
  return `🙏 Hello Farmer Friend!

${fallbackAdvice ? fallbackAdvice + '\n\n' : ''}To answer your question, please provide:

📋 **Tell me:**
• What is your crop?
• How old is the crop (days)?
• What problem are you seeing?

📸 If possible, send a photo of the affected area - I can give more accurate advice!

💡 **Quick tips:**
• Monitor your crop regularly
• Maintain proper water management
• Report any new pest/disease signs`;
}

// Fallback: Build natural language response directly from DecisionOutput
async function buildResponseFromDecisionOutput(
  decision: any,
  language: string,
  supabaseClient?: any,
  marketProductMemo: MarketProductMemo = new Map(),
): Promise<string> {
  if (!decision) {
    return getGenericMonitoringMessage(language);
  }
  
  const parts: string[] = [];
  
  // English-only — forceTranslateResponse() handles localization at runtime
  parts.push(`${getUiString('chat.greeting', language)} 🌾`);
  
  const primary = decision.primary_decision;
  
  // Status handling
  if (decision.status === 'BLOCKED') {
    const blockedReason = decision.blocked_actions?.[0]?.reason || 'Safety check required';
    parts.push(`⚠️ **Stop:** ${blockedReason}`);
    return parts.join('\n\n');
  }
  
  if (decision.status === 'WEATHER_DELAYED') {
    parts.push('⏱️ **Postpone spray** - Spray when weather clears. Continue crop monitoring for now.');
    return parts.join('\n\n');
  }
  
  // Action type
  if (primary?.action_type === 'NO_ACTION' || primary?.action_type === 'MONITOR_ONLY') {
    parts.push('👀 **No action required at this time.** Continue monitoring.');

    const app = primary?.application_details || {};
    // FIX A: knowledge_text never rendered; diagnosis/differential text filtered.
    const _a = farmerSafeActionText(app.action_text, { ...app, rule_id: primary?.rule_id });
    const _r = farmerSafeActionText(app.reason_text, { ...app, rule_id: primary?.rule_id });
    if (_a) parts.push(`\n🧾 **Action:** ${_a}`);
    if (_r) parts.push(`\n🔍 **Reason:** ${oneLine(_r, 240)}`);

    return parts.join('\n\n');
  }
  
  // Primary recommendation
  if (primary) {
    const appDetails = primary.application_details || {};
    const richData = extractRichRuleData(primary, appDetails);
    const rawProductName = richData.active_ingredient || appDetails.product_name || '';
    const productName = rawProductName ? getProductName(rawProductName, language) : 'Recommended treatment';
    const dosage = richData.dosage_per_acre || appDetails.concentration || '';
    const timing = primary.timing?.best_time_of_day || 'MORNING';
    const method = richData.application_method || appDetails.method || '';
    
    parts.push('📌 **What to do now:**');
    
    const productLine = dosage ? `${productName} @ ${dosage}` : productName;
    parts.push(productLine);

    // PRODUCT MAPPING: Append market brand names
    if (richData.active_ingredient && supabaseClient) {
      try {
        const cropCode = decision.metadata?.crop_code || primary?.target?.crop || '';
        const marketResult = await lookupMarketProductsMemoized(
          marketProductMemo,
          supabaseClient,
          richData.active_ingredient,
          cropCode,
        );
        const marketLine = formatMarketProducts(marketResult.products, language);
        if (marketLine) parts.push(marketLine);
      } catch (err) {
        console.warn(`[ProductMapping] Lookup failed in fallback builder:`, err);
      }
    }
    
    if (method) {
      const methodText = getMethodTranslation(method, language);
      parts.push(`📍 ${methodText}`);
    }
    
    const timingLabels: Record<string, string> = {
      MORNING: 'Spray in the morning 6-10 AM',
      EVENING: 'Spray in the evening 4-6 PM',
      ANY: 'Any time of day'
    };
    parts.push(`⏰ ${timingLabels[timing] || timingLabels.MORNING}`);
    
    // Rich SSOT texts
    const actionText = appDetails.action_text as string | undefined;
    const reasonText = appDetails.reason_text as string | undefined;
    if (actionText) parts.push(`\n🧾 **Action:** ${actionText}`);
    if (reasonText) parts.push(`\n🔍 **Reason:** ${reasonText}`);
    
    const efficacy = primary.expected_outcomes?.efficacy_percent;
    if (efficacy) {
      parts.push(`📊 Expected efficacy: ${efficacy}%`);
    }
  }
  
  // Secondary actions
  if (decision.secondary_actions && decision.secondary_actions.length > 0) {
    parts.push('\n🔄 **Alternative measures:**');
    decision.secondary_actions.slice(0, 2).forEach((alt: any) => {
      if (alt.action) {
        const translatedAction = getActionTranslation(alt.action, language);
        parts.push(`• ${translatedAction}`);
      }
    });
  }
  
  parts.push(`\n✅ ${getUiString('chat.closing', language)} 🙏`);
  
  return parts.join('\n');
}

// Get generic monitoring message when no decision output is available
function getGenericMonitoringMessage(_language: string): string {
  // English-only — forceTranslateResponse() handles localization at runtime
  return 'Hello! 🌾 Continue monitoring your crop. Let us know if you notice any issues.';
}

// CRITICAL FIX: Flatten FarmerCommunication structure to readable text
function flattenCommunicationToText(comm: any, language: string, requires?: any): string {
  if (!comm) return '';
  
  const lang = language;
  const parts: string[] = [];
  
  // Helper to get text from TrilingualText object
  const getText = (obj: any): string => {
    if (!obj) return '';
    if (typeof obj === 'string') return obj;
    return obj[lang] || obj.en || obj.hi || obj.mr || '';
  };
  
  // CRITICAL FIX: Check for full_text format FIRST (used by LLM-first path)
  if (comm.main_message?.full_text) {
    const fullText = getText(comm.main_message.full_text);
    if (fullText && fullText.length > 20) {
      console.log(`   ✅ Using full_text format (${fullText.length} chars)`);
      return fullText;
    }
  }
  
  // 1. Greeting (ALWAYS SHOW)
  if (comm.main_message?.greeting) {
    parts.push(comm.main_message.greeting);
  }
  
  // 2. Empathy line (ALWAYS SHOW if present)
  if (comm.main_message?.empathy_line) {
    parts.push(comm.main_message.empathy_line);
  }
  
  // 3. Immediate Action (ALWAYS SHOW)
  const immediate = comm.main_message?.sections?.immediate_action;
  if (immediate) {
    const emoji = immediate.emoji || '📌';
    const heading = getText(immediate.heading);
    const summary = getText(immediate.action_summary);
    const urgency = getText(immediate.urgency_indicator?.text);
    
    if (heading || summary) {
      parts.push(`\n${emoji} ${heading || 'What to do now:'}`);
      if (summary) parts.push(summary);
      if (urgency) parts.push(`⏰ ${urgency}`);
    }
  }
  
  // 4. Application Instructions (ONLY IF PRESENT - adaptive)
  const howTo = comm.main_message?.sections?.how_to;
  if (howTo) {
    const heading = getText(howTo.heading);
    if (heading) parts.push(`\n🔧 ${heading}`);
    
    // Materials
    if (howTo.materials_needed?.items?.length > 0) {
      parts.push('🛒 Materials:');
      howTo.materials_needed.items.forEach((item: any) => {
        const name = getText(item.name);
        if (name && name !== 'Unknown product') parts.push(`• ${name} - ${item.quantity || ''}`);
      });
    }
    
    // Mixing steps
    if (howTo.mixing_instructions?.steps) {
      const steps = howTo.mixing_instructions.steps[lang] || howTo.mixing_instructions.steps.en || [];
      if (steps.length > 0) {
        parts.push('🧪 Mixing:');
        steps.slice(0, 4).forEach((step: string, i: number) => parts.push(`${i + 1}. ${step}`));
      }
    }
  }
  
  // 5. Rationale (ONLY IF PRESENT)
  const rationale = comm.main_message?.sections?.rationale;
  if (rationale) {
    const heading = getText(rationale.heading);
    const explanation = getText(rationale.problem_explanation);
    if (heading && explanation) {
      parts.push(`\n💡 ${heading}`);
      parts.push(explanation);
    }
  }
  
  // 6. Warnings (ONLY IF PRESENT)
  const warnings = comm.main_message?.sections?.warnings;
  if (warnings?.blocked_actions?.length > 0) {
    parts.push('\n⚠️ Do NOT:');
    warnings.blocked_actions.slice(0, 3).forEach((w: any) => {
      const action = getText(w.action);
      if (action) parts.push(`${w.icon || '❌'} ${action}`);
    });
  }
  
  // 7. Economics (ONLY IF PRESENT)
  const econ = comm.main_message?.sections?.economics;
  if (econ?.net_benefit) {
    const roi = getText(econ.net_benefit.roi_message);
    if (roi) parts.push(`\n💰 ${roi}`);
  }
  
  // 8. Follow-up (ONLY IF PRESENT)
  const followUp = comm.main_message?.sections?.follow_up;
  if (followUp?.schedule?.length > 0) {
    parts.push('\n📅 Follow-up:');
    followUp.schedule.slice(0, 2).forEach((item: any) => {
      const check = getText(item.check);
      if (check) parts.push(`Day ${item.day}: ${check}`);
    });
  }
  
  // 9. Closing (ALWAYS SHOW)
  if (comm.main_message?.closing) {
    parts.push(`\n${comm.main_message.closing}`);
  }
  
  // If we got meaningful content, return it
  if (parts.length > 2) {
    return parts.join('\n').trim();
  }
  
  // Fallbacks
  // Language-specific fallbacks via property lookup
  const langMessageKey = `main_message_${lang}`;
  if ((comm as any)[langMessageKey]) return (comm as any)[langMessageKey];
  if (comm.main_message_en || comm.main_message) return comm.main_message_en || comm.main_message || '';
  if (comm.notification?.body) return comm.notification.body;
  
  return '';
}

function detectLanguage(text: string, fallback: string): string {
  // ✅ FIX: Detect number-only inputs (option selections like "1", "2", "३") 
  // For these, always use the fallback (session language) to maintain conversation continuity
  const isNumberOnlyInput = /^[१२३४1-4\s]+$/.test(text.trim());
  if (isNumberOnlyInput) {
    console.log(`🌐 [detectLanguage] Number-only input detected: "${text}" → using session language: ${fallback}`);
    return fallback;
  }
  
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const hasTamil = /[\u0B80-\u0BFF]/.test(text);
  const hasTelugu = /[\u0C00-\u0C7F]/.test(text);
  const hasBengali = /[\u0980-\u09FF]/.test(text);
  const hasGujarati = /[\u0A80-\u0AFF]/.test(text);
  const hasKannada = /[\u0C80-\u0CFF]/.test(text);
  const hasMalayalam = /[\u0D00-\u0D7F]/.test(text);
  const hasPunjabi = /[\u0A00-\u0A7F]/.test(text);

  if (hasDevanagari) return fallback === 'mr' ? 'mr' : 'hi';
  if (hasTamil) return 'ta';
  if (hasTelugu) return 'te';
  if (hasBengali) return 'bn';
  if (hasGujarati) return 'gu';
  if (hasKannada) return 'kn';
  if (hasMalayalam) return 'ml';
  if (hasPunjabi) return 'pa';
  
  return fallback;
}

// CRITICAL FIX: New transform function that uses PRE-GENERATED content
function transformOrchestratorResponseWithContent(
  response: OrchestratorResponse,
  preGeneratedContent: string,
  language: string,
  sessionId: string,
  startTime: number,
  actionsReturned: any[] | null,
  traceId: string,
  aiModelUsed?: string,
  adviceHeld = false,
): any {
  const responseTime = Date.now() - startTime;
  const comm = response.communication;

  // For DECISION_PROVIDED, use the pre-generated LLM-formatted content
  if (response.type === 'DECISION_PROVIDED') {
    // CANONICAL ADVISORY: Build structured JSON from decision_output
    let structuredAdvisory: any = null;
    try {
      const decisionOutput = response.decision_output as any;
      const primaryDecision = decisionOutput?.primary_decision;

      // PHASE D: Authority gate BEFORE deterministic builder.
      const authDecision = decisionOutput?.authority_decision || primaryDecision?.authority_decision;
      const treatmentsAllowed = authDecision ? authDecision.treatments_allowed !== false : true;
      if (authDecision && !treatmentsAllowed) {
        console.log(`🛑 [AUTHORITY_GATE] treatments_allowed=false (authority=${authDecision.authority}) — skipping structured advisory build`);
      }

      if (primaryDecision?.rule_id && treatmentsAllowed && !adviceHeld) {
        const appDetails = primaryDecision.application_details || {};
        const richData = extractRichRuleData(primaryDecision, appDetails);
        
        // ═══ RULE ATOMICITY: Log advisory build trace for contamination detection ═══
        console.log(`🔍 [ADVISORY_BUILD_TRACE] rule_id=${richData.rule_id} | active_ingredient=${richData.active_ingredient || 'NONE'} | dosage_per_acre=${richData.dosage_per_acre || 'NONE'} | appDetails_rule=${appDetails.rule_id || 'NONE'}`);
        
        if (hasAdequateRuleContent(richData)) {

          const landAreaAcres = response.dataAudit?.land?.area_acres || undefined;
          const cropCtx: CropContext | undefined = response.dataAudit?.land?.days_since_sowing ? {
            days_since_sowing: response.dataAudit.land.days_since_sowing,
          } : undefined;
          const weatherMeta = decisionOutput?.metadata?.weather_context;
          const weather: WeatherContext | undefined = weatherMeta ? {
            temperature_celsius: weatherMeta.temperature,
            humidity_pct: weatherMeta.humidity,
            wind_speed_kmh: weatherMeta.wind_speed,
            rain_forecast_hours: weatherMeta.rain_forecast_hours,
            is_raining: weatherMeta.is_raining,
          } : undefined;
          
          const structuredResponse = buildDeterministicResponse(richData, landAreaAcres, cropCtx, weather);
          const secondaryDecisions = decisionOutput.secondary_decisions || decisionOutput.secondary_actions || [];
          let advisory = buildCanonicalAdvisory(structuredResponse, richData, secondaryDecisions);
          
          if (secondaryDecisions.length > 0) {
            advisory = buildMultiRuleAdvisory(advisory, secondaryDecisions);
          }
          
          structuredAdvisory = advisory;
          console.log(`📋 [CanonicalAdvisory] Built structured advisory for rule ${primaryDecision.rule_id}, decision=${advisory.diagnosis.response_decision}`);
        }
      }
    } catch (advisoryError) {
      console.warn('⚠️ [CanonicalAdvisory] Failed to build structured advisory:', advisoryError);
      // Non-fatal — response still works with text content
    }
    
    return {
      response: preGeneratedContent, // ← CRITICAL: Use exact same content as DB save
      sessionId: sessionId,
      language: language,
      responseTime: responseTime,
      dataAudit: response.dataAudit,
      actionsReturned: actionsReturned,
      structured_advisory: structuredAdvisory, // ← NEW: Canonical advisory JSON
      metadata: {
        type: 'decision',
        orchestrator_type: 'DECISION_PROVIDED', // Normalized enum
        confidence: (response.metadata as any)?.confidence,
        safety_status: (response.metadata as any)?.safety_status,
        rules_applied: (response.metadata as any)?.rules_applied,
        agents_used: (response.metadata as any)?.agents_used,
        decision_id: response.decision_id,
        trace_id: traceId,
        ai_model: aiModelUsed || 'template',
        actions_count: actionsReturned?.length || 0
      },
      quickReplies: generateQuickRepliesFromCommunication(comm, language, preGeneratedContent, (actionsReturned ?? undefined), (response.dataAudit ?? undefined) as any),
      source: 'orchestrator_v1'
    };
  }

  // For other types, delegate to the original function
  // 2026-08-20 — the persisted, translated content is authoritative for every
  // turn: whatever the client sees must equal what ai_chat_messages stored.
  const legacyPayload = transformOrchestratorResponse(response, language, sessionId, startTime);
  if (typeof preGeneratedContent === 'string' && preGeneratedContent.trim()) {
    legacyPayload.response = preGeneratedContent;
  }
  return legacyPayload;
}

function transformOrchestratorResponse(
  response: OrchestratorResponse,
  language: string,
  sessionId: string,
  startTime: number
): any {
  const responseTime = Date.now() - startTime;

  switch (response.type) {
    case 'DECISION_PROVIDED':
      // Main success case - return AI advice
      const comm = response.communication;
      const mainMessage = getLocalizedMessage(comm, language);
      
      return {
        response: mainMessage,
        sessionId: sessionId,
        language: language,
        responseTime: responseTime,
        // NEW: Include data audit for frontend debugging cards
        dataAudit: response.dataAudit,
        metadata: {
          type: 'decision',
          orchestrator_type: 'DECISION_PROVIDED',
          confidence: (response.metadata as any)?.confidence,
          safety_status: (response.metadata as any)?.safety_status,
          rules_applied: (response.metadata as any)?.rules_applied,
          agents_used: (response.metadata as any)?.agents_used,
          decision_id: response.decision_id,
          trace_id: (response.metadata as any)?.trace_id
        },
        quickReplies: generateQuickRepliesFromCommunication(comm, language),
        source: 'orchestrator_v1'
      };

    case 'CLARIFICATION_QUESTION':
      // System needs more info - CRITICAL FIX: Handle both object and string formats
      const question = response.question;
      let questionText = '';
      
      // Handle the case where question might be a string (question_id) instead of object
      if (typeof question === 'string') {
        questionText = 'Please provide more details. Tell me more about your question.';
      } else {
        // Normal case: question is an object with text fields — prefer lang-specific, fallback to en
        questionText = (question as any)?.[`text_${language}`] || question?.text_en || 'Please provide more details.';
      }
      
      // Ensure we always have some response text
      if (!questionText) {
        questionText = 'Please provide more details.';
      }
      
      // ✅ CRITICAL FIX: Safe extraction of options from multiple possible locations
      // Priority: question.options > communication.options > empty array
      const rawOptions = (typeof question === 'object' && Array.isArray(question?.options)) 
        ? question.options 
        : ((response.communication as any)?.options && Array.isArray((response.communication as any).options))
          ? (response.communication as any).options
          : [];
      
      // ✅ CRITICAL FIX: Safe array mapping with null checks
      const safeQuickReplies = rawOptions
        .filter((o: any) => o != null)
        .map((o: any) => {
          if (typeof o === 'string') return o;
          if (typeof o === 'object' && o.label) return o.label;
          return String(o);
        });
      
      return {
        response: questionText,
        sessionId: sessionId,
        language: language,
        responseTime: responseTime,
        metadata: {
          type: 'clarification',
          orchestrator_type: 'CLARIFICATION_QUESTION',
          question_id: typeof question === 'string' ? question : question?.question_id,
          // CRITICAL FIX: Preserve observation_key for rule engine re-evaluation
          options: rawOptions.map((o: any) => ({
            label: typeof o === 'string' ? o : (o?.label || String(o)),
            value: typeof o === 'string' ? o : (o?.value || o?.label || String(o)),
            observation_key: typeof o === 'object' ? (o?.observation_key || o?.value) : undefined,
            observation_id: typeof o === 'object' ? o?.observation_id : undefined,
            observation_code: typeof o === 'object' ? o?.observation_code : undefined,
            hypothesis_id: typeof o === 'object' ? o?.hypothesis_id : undefined,
            hypothesis_condition_id: typeof o === 'object' ? o?.hypothesis_condition_id : undefined,
            graph_version: typeof o === 'object' ? o?.graph_version : undefined,
            source: typeof o === 'object' ? o?.source : undefined,
            description: typeof o === 'object' ? o?.description : undefined,
            diagnostic_power: typeof o === 'object' ? o?.diagnostic_power : undefined
          })),
          selectionType: (response.metadata as any)?.selectionType || 'SINGLE_CHOICE',
          trace_id: (response.metadata as any)?.trace_id,
          validation_failed: (response.metadata as any)?.validation_failed,
          // Also include scope for UI context
          clarification_scope: (response.metadata as any)?.clarification_scope || 'GENERAL'
        },
        quickReplies: safeQuickReplies.length > 0 
          ? safeQuickReplies 
          : getDefaultQuickReplies(language),
        dataAudit: response.dataAudit,
        source: 'orchestrator_v1'
      };

    case 'PHOTO_REQUEST':
      // Need photo for diagnosis
      const photoInstr = response.photo_instructions;
      const photoText = (photoInstr as any)?.[`text_${language}`] || photoInstr?.text_en || 'Please send a photo.';
      
      return {
        response: photoText,
        sessionId: sessionId,
        language: language,
        responseTime: responseTime,
        metadata: {
          type: 'photo_request',
          tips: photoInstr?.tips
        },
        dataAudit: response.dataAudit,
        source: 'orchestrator_v1'
      };

    case 'SAFETY_BLOCKED':
      // Treatment blocked for safety
      const blockedReason = response.blocked_reason;
      const blockedText = (blockedReason as any)?.[`reason_${language}`] || blockedReason?.reason_en || 'This treatment is not safe.';
      
      let alternativesText = '';
      if (response.alternatives && response.alternatives.length > 0) {
        alternativesText = '\n\nSafe alternatives:\n' + 
          response.alternatives.map(a => `• ${a.product_name}: ${a.why_safer}`).join('\n');
      }
      
      return {
        response: blockedText + alternativesText,
        sessionId: sessionId,
        language: language,
        responseTime: responseTime,
        metadata: {
          type: 'safety_blocked',
          alternatives: response.alternatives
        },
        source: 'orchestrator_v1'
      };

    case 'ESCALATION_REQUIRED':
      // Need expert help
      const esc = response.escalation;
      const escText = (esc as any)?.[`message_${language}`] || esc?.message_en || 'Connecting you with an expert.';
      
      return {
        response: escText,
        sessionId: sessionId,
        language: language,
        responseTime: responseTime,
        metadata: {
          type: 'escalation',
          level: esc?.level,
          expert_type: esc?.expert_type,
          sla_hours: esc?.sla_hours
        },
        source: 'orchestrator_v1'
      };

    // 2026-08-20 — DIAGNOSTIC_ESCALATION must never fall through to default.
    case 'DIAGNOSTIC_ESCALATION' as any: {
      const dLandCtx = deriveLandCtx(response as any);
      const dComm = ((response.communication as any)?.main_message?.full_text as any);
      const dText = dComm?.[language] || dComm?.en
        || (response.communication as any)?.farmer_message
        || (response.escalation as any)?.[`message_${language}`]
        || response.escalation?.message_en
        || buildContextAwareFallback(dLandCtx, language)
        || 'Please share a bit more detail so I can advise you.';
      return {
        response: dText,
        sessionId: sessionId,
        language: language,
        responseTime: responseTime,
        dataAudit: response.dataAudit,
        metadata: {
          type: 'diagnostic_escalation',
          orchestrator_type: 'DIAGNOSTIC_ESCALATION',
          confidence: (response.metadata as any)?.confidence,
          agents_used: (response.metadata as any)?.agents_used,
          trace_id: (response.metadata as any)?.trace_id
        },
        source: 'orchestrator_v1'
      };
    }

    case 'SYSTEM_ERROR':
    default:
      // CRITICAL FIX: Try to provide helpful response instead of error
      // Use fallback advice from error response if available
      const fallbackAdvice = response.error?.fallback_advice;
      const errLandCtx = deriveLandCtx(response as any);
      const ctxPrompt = buildContextAwareFallback(errLandCtx, language);

      // Context-aware: never ask for crop/problem the land room already knows.
      const helpfulMessage = ctxPrompt
        ? `${fallbackAdvice ? fallbackAdvice + '\n\n' : ''}${ctxPrompt}`
        : `🙏 Working on your question.

${fallbackAdvice || 'Please ask your question again or provide more details.'}

📋 Help me help you:
• What is your crop?
• What is the problem?
• Can you send a photo?`;
      
      return {
        response: helpfulMessage,
        sessionId: sessionId,
        language: language,
        responseTime: responseTime,
        metadata: {
          type: 'clarification_needed',
          error: response.error?.message
        },
        quickReplies: getDefaultQuickReplies(language),
        source: 'orchestrator_v1'
      };
  }
}

function getLocalizedMessage(comm: any, language: string): string {
  if (!comm) return '';
  
  // Use the same flattening logic for consistency
  const flattened = flattenCommunicationToText(comm, language);
  if (flattened) return flattened;
  
  // Legacy fallback: Try to get language-specific message via dynamic key
  const langMsg = comm[`main_message_${language}`];
  if (langMsg) return langMsg;
  
  // Fallback to main_message
  return comm.main_message || '';
}

// CRITICAL FIX: Generate context-aware follow-up questions based on:
function generateQuickRepliesFromCommunication(
  comm: any, 
  language: string, 
  responseContent?: string,
  actionsReturned?: any[],
  dataAudit?: any
): string[] {
  const lang = language;
  
  // If communication has explicit follow-up options, use them
  if (comm?.follow_up_options && Array.isArray(comm.follow_up_options) && comm.follow_up_options.length > 0) {
    return comm.follow_up_options.slice(0, 4);
  }
  
  // CONTEXT-AWARE GENERATION based on response content
  const questions: string[] = [];
  const content = responseContent || '';
  const lowerContent = content.toLowerCase();
  
  // Get crop name for personalized questions
  const cropName = dataAudit?.land?.current_crop || dataAudit?.crop_schedule?.crop_name || '';
  
  // Detect topics from response content
  const hasPest = /pest|कीट|कीड|किडा|borer|aphid|mites|whitefly|bollworm|stem.*borer|shoot.*borer|early.*shoot|trichogramma/i.test(lowerContent);
  const hasDisease = /disease|रोग|blight|rust|mildew|fungus|bacterial|virus|yellowing|wilting|rot|dead.*heart/i.test(lowerContent);
  const hasFertilizer = /fertilizer|खाद|खत|urea|dap|npk|nitrogen|potash|phosphorus|nutrient/i.test(lowerContent);
  const hasIrrigation = /water|पानी|पाणी|irrigation|सिंचाई|drip|sprinkler/i.test(lowerContent);
  const hasSpray = /spray|फवारणी|छिड़काव|treatment|उपचार/i.test(lowerContent);
  const hasDiagnosis = /diagnos|तपास|निदान|symptom|लक्षण|check|confirm|possible.*cause|संभाव्य/i.test(lowerContent);
  
  // Check actions returned for more context
  const primaryActionType = actionsReturned?.[0]?.action_type || actionsReturned?.[0]?.action || '';
  const hasChemicalAction = /SPRAY|PESTICIDE|FUNGICIDE|INSECTICIDE/i.test(primaryActionType);
  const hasBiologicalAction = /BIOLOGICAL|TRICHOGRAMMA|IPM|INTEGRATED/i.test(primaryActionType);
  
  // Generate language-specific context-aware questions
  // English-only context-aware questions — LLM narration layer translates at runtime
  if (hasPest || hasDisease || hasSpray) {
    questions.push(`💊 When should I spray ${cropName || 'my crop'} again?`);
    questions.push('💰 How much crop loss will this treatment prevent?');
    if (hasBiologicalAction) {
      questions.push('🦠 Where can I get Trichogramma cards?');
    }
  }
  if (hasDiagnosis) {
    questions.push('🔍 How can I confirm which cause is affecting my crop?');
    questions.push('📸 Should I send a photo for diagnosis?');
  }
  if (hasFertilizer) {
    questions.push(`📊 How much fertilizer should I use for ${cropName || 'my crop'}?`);
    questions.push('💵 How much will yield increase with this fertilizer?');
  }
  if (hasIrrigation) {
    questions.push('💧 When should I water next?');
    questions.push('🌧️ Should I water even if it rains?');
  }
  if (questions.length < 3) {
    questions.push('📅 What should I do first thing tomorrow?');
  }
  if (questions.length < 3) {
    questions.push('📈 How is my crop growth progressing?');
  }
  
  // Return up to 4 unique questions
  const uniqueQuestions = [...new Set(questions)];
  return uniqueQuestions.slice(0, 4);
}

function getDefaultQuickReplies(_language: string): string[] {
  // English-only — LLM narration translates at runtime
  return [
    '🌅 What to do today?',
    '💧 When to water?',
    '🌾 How is my crop?',
    '📅 Next task?'
  ];
}

// Legacy training data collection handler
async function handleTrainingDataCollection(requestBody: any) {
  try {
    const { messageId, tenantId, farmerId } = requestBody;

    if (!messageId || !tenantId || !farmerId) {
      return new Response(
        JSON.stringify({ error: 'Missing required fields: messageId, tenantId, farmerId' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { data: message, error: messageError } = await supabase
      .from('ai_chat_messages')
      .select('*')
      .eq('id', messageId)
      .eq('tenant_id', tenantId)
      .eq('farmer_id', farmerId)
      .single();

    if (messageError || !message) {
      return new Response(
        JSON.stringify({ error: 'Message not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Mark as training candidate
    await supabase
      .from('ai_chat_messages')
      .update({ is_training_candidate: true, training_processed: false })
      .eq('id', messageId);

    return new Response(
      JSON.stringify({ success: true, message: 'Training data collected', messageId }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in training data collection:', error);
    return new Response(
      JSON.stringify({ error: 'Failed to collect training data' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
}
