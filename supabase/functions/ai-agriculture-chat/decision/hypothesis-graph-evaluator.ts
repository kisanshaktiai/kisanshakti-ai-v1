/**
 * CHANGE LOG (audit trail — newest first, keep entries short)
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
 * 2026-12-26 19:38 UTC — Archive: docs/changelog/ai-agriculture-chat/decision__hypothesis-graph-evaluator.md
 */
// HYPOTHESIS GRAPH EVALUATOR — v1.0 (Step 8, graph-first)

import { normalizeStageForDB } from '../utils/stage-normalizer.ts';
import { stageCompatibility } from './stage-symbol-resolver.ts';
import { resolveObservationSymbolMap } from './symbol-resolver.ts';
import {
  evaluateHypothesisEnvironment,
  hasStructuredEnvironmentRows,
  landIdFromContext,
  loadLandEnvironment,
  withLandRegion,
  type HypothesisEnvironmentResult,
 environmentHistoryDays } from './land-environment.ts';
import { counterHits, loadCounterRows } from './counter-evidence.ts';
import { getConfigJson, getConfigNumber } from '../utils/db-ssot/system-config-cache.ts';

export interface GraphHypothesisInput {
  crop_code: string | null;
  crop_group?: string | null;
  growth_stage: string | null;
  das: number | null;
  observation_codes: string[];
  // 2026-12-26 — signs the farmer said are NOT present (same code space as observation_codes).
  denied_observation_codes?: string[];
  supabase: any;
  trace_id?: string | null;
  // v2.1.0 — optional frozen field-twin. Not evaluated by this module; stored
  // for downstream predicate evaluators that reference the extended context.
  canonical_context?: unknown;
  // v5-P8 — biological stage-authority signal (0..1). When below the runtime
  predicted_stage_confidence?: number;
}

/** v5-P8 — graph-math fallback used when `system_config` key is missing. */
const DEFAULT_BIO_STAGE_HARD_GATE_THRESHOLD = 0.6;

// S2 (2026-07-28) — GENERIC APPLICABILITY GATE
interface ApplicabilityDimension {
  readonly conditionType: string;
  readonly contextField: string;
  readonly reasonTag: string;
}
export const APPLICABILITY_DIMENSIONS: readonly ApplicabilityDimension[] = [
  { conditionType: 'CULTIVATION_METHOD', contextField: 'cultivation_method', reasonTag: 'cultivation_mismatch' },
  { conditionType: 'SEASON',             contextField: 'season',             reasonTag: 'season_mismatch' },
  { conditionType: 'CLIMATE_ZONE',       contextField: 'climate_zone',       reasonTag: 'climate_zone_mismatch' },
  { conditionType: 'WATER_REGIME',       contextField: 'water_regime',       reasonTag: 'water_regime_mismatch' },
  { conditionType: 'SOIL_TEXTURE',       contextField: 'soil_texture',       reasonTag: 'soil_texture_mismatch' },
  { conditionType: 'REGION',             contextField: 'region',             reasonTag: 'region_mismatch' },
  { conditionType: 'VARIETY_TYPE',       contextField: 'variety_type',       reasonTag: 'variety_type_mismatch' },
];

export function _readCanonicalContextField(ctx: unknown, field: string): string | null {
  if (!ctx || typeof ctx !== 'object') return null;
  const rec = ctx as Record<string, unknown>;
  // Direct field on the frozen field-twin (e.g. cultivation_method).
  let raw = rec[field];
  // Some orchestrator paths nest the biological subtree under a "biological" or "bio_state" key.
  if (raw == null && rec['biological'] && typeof rec['biological'] === 'object') {
    raw = (rec['biological'] as Record<string, unknown>)[field];
  }
  if (raw == null && rec['bio_state'] && typeof rec['bio_state'] === 'object') {
    raw = (rec['bio_state'] as Record<string, unknown>)[field];
  }
  if (raw == null) return null;
  const s = String(raw).trim().toLowerCase();
  if (!s || s === 'unknown' || s === 'null' || s === 'undefined') return null;
  return s;
}

export function _extractApplicabilityAllowedValues(rows: ConditionRow[]): string[] {
  const out = new Set<string>();
  for (const r of rows) {
    const v = r.value_json;
    if (Array.isArray(v)) {
      for (const item of v) {
        const s = String(item ?? '').trim().toLowerCase();
        if (s) out.add(s);
      }
    } else if (typeof v === 'string') {
      const s = v.trim().toLowerCase();
      if (s) out.add(s);
    } else if (v && typeof v === 'object' && Array.isArray((v as any).values)) {
      for (const item of (v as any).values) {
        const s = String(item ?? '').trim().toLowerCase();
        if (s) out.add(s);
      }
    }
  }
  return [...out];
}

export interface ApplicabilityGateResult {
  eliminated: boolean;
  dimension?: string;
  reasonTag?: string;
  expected?: string[];
  got?: string;
}

export function checkApplicabilityConditions(
  conds: ConditionRow[],
  canonicalContext: unknown,
): ApplicabilityGateResult {
  for (const dim of APPLICABILITY_DIMENSIONS) {
    const rows = conds.filter(c => c.condition_type === dim.conditionType);
    if (rows.length === 0) continue;
    const currentValue = _readCanonicalContextField(canonicalContext, dim.contextField);
    if (!currentValue) continue;
    const allowed = _extractApplicabilityAllowedValues(rows);
    if (allowed.length === 0) continue;
    if (!allowed.includes(currentValue)) {
      return {
        eliminated: true,
        dimension: dim.conditionType,
        reasonTag: dim.reasonTag,
        expected: allowed,
        got: currentValue,
      };
    }
  }
  return { eliminated: false };
}
/** Graph-math fallback when `system_config.hypothesis_no_required_sign_share` is missing (previous behaviour). */
const DEFAULT_NO_REQUIRED_SIGN_SHARE = 1;
let _noRequiredSignShareCache: number | null = null;
async function readNoRequiredSignShare(supabase: any): Promise<number> {
  if (_noRequiredSignShareCache !== null) return _noRequiredSignShareCache;
  try {
    const { data } = await supabase
      .from('system_config')
      .select('config_value')
      .eq('config_key', 'hypothesis_no_required_sign_share')
      .maybeSingle();
    const raw = data?.config_value;
    const n = typeof raw === 'number'
      ? raw
      : typeof raw === 'string'
        ? Number(raw)
        : (raw && typeof raw === 'object' && 'value' in raw ? Number((raw as any).value) : NaN);
    _noRequiredSignShareCache = Number.isFinite(n) && n >= 0 && n <= 1
      ? n
      : DEFAULT_NO_REQUIRED_SIGN_SHARE;
  } catch {
    _noRequiredSignShareCache = DEFAULT_NO_REQUIRED_SIGN_SHARE;
  }
  return _noRequiredSignShareCache;
}
/** `system_config.hypothesis_rule_link_order`: 1 = hand hypothesis_rule_mapping.priority to the rule evaluator; missing row = 0 (previous behaviour). */
const DEFAULT_RULE_LINK_ORDER = 0;
let _ruleLinkOrderCache: number | null = null;
async function readRuleLinkOrder(supabase: any): Promise<number> {
  if (_ruleLinkOrderCache !== null) return _ruleLinkOrderCache;
  try {
    const { data } = await supabase
      .from('system_config')
      .select('config_value')
      .eq('config_key', 'hypothesis_rule_link_order')
      .maybeSingle();
    const raw = data?.config_value;
    const n = typeof raw === 'number'
      ? raw
      : typeof raw === 'string'
        ? Number(raw)
        : (raw && typeof raw === 'object' && 'value' in raw ? Number((raw as any).value) : NaN);
    _ruleLinkOrderCache = Number.isFinite(n) && n >= 1 ? 1 : DEFAULT_RULE_LINK_ORDER;
  } catch {
    _ruleLinkOrderCache = DEFAULT_RULE_LINK_ORDER;
  }
  return _ruleLinkOrderCache;
}
let _bioStageHardGateThresholdCache: number | null = null;
async function readBioStageHardGateThreshold(supabase: any): Promise<number> {
  if (_bioStageHardGateThresholdCache !== null) return _bioStageHardGateThresholdCache;
  try {
    const { data } = await supabase
      .from('system_config')
      .select('config_value')
      .eq('config_key', 'bio_stage_hard_gate_threshold')
      .maybeSingle();
    const raw = data?.config_value;
    const n = typeof raw === 'number'
      ? raw
      : typeof raw === 'string'
        ? Number(raw)
        : (raw && typeof raw === 'object' && 'value' in raw ? Number((raw as any).value) : NaN);
    _bioStageHardGateThresholdCache = Number.isFinite(n) && n >= 0 && n <= 1
      ? n
      : DEFAULT_BIO_STAGE_HARD_GATE_THRESHOLD;
  } catch {
    _bioStageHardGateThresholdCache = DEFAULT_BIO_STAGE_HARD_GATE_THRESHOLD;
  }
  return _bioStageHardGateThresholdCache;
}

// Only these reasons may REMOVE a hypothesis (true agronomic contradiction).
export type HypothesisEliminationReason =
  | 'CONTRADICTORY_OBSERVATION' // exclusion condition observed
  | 'IMPOSSIBLE_CROP'           // hypothesis crop_group ≠ known crop_group
  | 'NO_REQUIRED_MATCH'         // required conditions defined, zero observed
  | 'REQUIRED_SIGN_DENIED';     // every required sign was denied by the farmer
// NOTE: Stage/DAS mismatch is NEVER an elimination reason. Farmer-visible

export interface ContextGap {
  missing: 'CROP_UNKNOWN' | 'STAGE_UNKNOWN' | 'DAS_UNKNOWN';
  confidence_penalty: number;
  clarification_required: boolean;
}

export interface GraphHypothesisCandidate {
  hypothesis_id: string;
  cause_en: string | null;
  cause_hi: string | null;
  cause_mr: string | null;
  canonical_group: string | null;
  crop_group: string | null;
  severity_model: string | null;

  positive_matches: string[];   // observed ∩ (required|supporting)
  /** 2026-12-26 — matched signs marked is_discriminator on their condition row. */
  decisive_matches?: string[];
  negative_matches: string[];   // observed ∩ (blocking|exclusion)
  missing_required: string[];   // required ∧ ¬observed
  blocking_conditions: string[]; // blocking hits currently active

  required_total: number;
  required_matched: number;
  required_match_pct: number;
  supporting_score: number;      // weighted 0..1
  confidence: number;            // aggregated 0..1

  context_gaps: ContextGap[];    // unknown/absent context (never blocks)
  warnings: string[];            // soft conflicts (e.g. STAGE_CONTEXT_CONFLICT)
  clarification_required: boolean;

  candidate_rule_ids: string[];  // ONLY from hypothesis_rule_mapping
  /** rule_id → hypothesis_rule_mapping.priority (lower number = first choice); empty unless system_config.hypothesis_rule_link_order = 1 */
  candidate_rule_link_priority?: Record<string, number>;
  /** rule ids whose hypothesis_rule_mapping.link_role is 'treatment' for this hypothesis; empty when none is marked */
  candidate_treatment_rule_ids?: string[];
  selected_rule_id: null;        // populated later by rule evaluator
  eliminated: boolean;
  eliminated_reason?: HypothesisEliminationReason | string;
  /** 2026-12-28 — why this cause may be named as likely but not as confirmed on this turn; null = no objection. */
  confirm_blocked?: 'COUNTER_EVIDENCE' | 'NOT_KNOWN_FOR_THIS_STAGE' | null;
  /** 2026-12-16 — land weather / soil checks (structured rows only); null when the cause has none. */
  environment?: HypothesisEnvironmentResult | null;
}

export interface GraphHypothesisResult {
  candidates: GraphHypothesisCandidate[];
  eliminated: GraphHypothesisCandidate[];
  input_observations: string[];
  trace_id: string;
  timings_ms: number;
  /** Map<hypothesis_id, rule_id[]> — orchestrator inverts to ruleToHypothesis. */
  rule_edges?: Map<string, string[]> | Record<string, string[]>;
  // P2 (Batch A) — machine-readable reason the graph produced no surviving
  structured_gap_reason?: GraphStructuredGapReason | null;
}

/** P2 (Batch A) — exhaustive set of graph no-survivor causes. */
export type GraphStructuredGapReason =
  | 'NO_OBSERVATION_EVIDENCE'    // nothing resolvable arrived at the graph
  | 'NO_DISCOVERY_SEEDS'         // codes resolved, zero hypothesis_conditions anchors
  | 'NO_STAGE_VALID_HYPOTHESES'  // anchors found, all killed by DB-required STAGE/DAS gates
  | 'PARTIAL_MATCH_ONLY'         // anchors found and partially matched, none survived
  | 'ALL_ELIMINATED';            // anchors found, eliminated by agronomic contradiction


export interface NormalizedObservationCode {
  canonicalCode: string;
  matchKey: string;
}

interface ObservationSet {
  observations: string[];
  keys: Set<string>;
  canonicalByKey: Map<string, string>;
}

type CanonicalCodeMap = Map<string, string>;

// PUBLIC API

// LATENCY BATCH L2 (2026-07-29): single graph traversal per turn.
const GRAPH_MEMO_TTL_MS = 20_000;
const graphMemo = new Map<string, { at: number; result: Promise<GraphHypothesisResult> }>();

function graphMemoKey(input: GraphHypothesisInput): string {
  const obs = [...new Set((input.observation_codes || []).map((c) => String(c).toLowerCase()))]
    .sort()
    .join('|');
  const conf = typeof input.predicted_stage_confidence === 'number'
    ? input.predicted_stage_confidence.toFixed(2)
    : 'na';
  // 2026-07-30 — the S2 applicability gate reads these fields off
  // canonical_context, so they MUST be part of the cache identity. Without them
  // a DSR farmer could inherit a transplanted-rice farmer's eliminated set.
  const applicability = APPLICABILITY_DIMENSIONS
    .map((d) => `${d.contextField}=${_readCanonicalContextField(input.canonical_context, d.contextField) ?? ''}`)
    .join(',');
  // 2026-12-16 — land weather / soil checks read the land, so the land is part of the identity.
  const land = `land=${landIdFromContext(input.canonical_context) ?? ''}`;
  // 2026-12-26 — denied signs change which causes are eliminated, so they are part of the identity.
  const denied = `denied=${[...new Set((input.denied_observation_codes || []).map((c) => String(c).toLowerCase()))].sort().join('|')}`;
  return [
    String(input.crop_code ?? ''),
    String(input.crop_group ?? ''),
    String(input.growth_stage ?? ''),
    String(input.das ?? ''),
    conf,
    applicability,
    land,
    denied,
    obs,
  ].join('::').toLowerCase();
}


export function evaluateHypothesisGraph(
  input: GraphHypothesisInput,
): Promise<GraphHypothesisResult> {
  const key = graphMemoKey(input);
  const now = Date.now();
  // Opportunistic eviction — the map is tiny and bounded by TTL.
  for (const [k, v] of graphMemo) if (now - v.at > GRAPH_MEMO_TTL_MS) graphMemo.delete(k);

  // Callers treat the result as their own; hand each one a fresh envelope so a
  // downstream sort/splice cannot corrupt the memoized value.
  const clone = (r: GraphHypothesisResult): GraphHypothesisResult => ({
    ...r,
    candidates: [...(r.candidates || [])],
    eliminated: [...(r.eliminated || [])],
    input_observations: [...(r.input_observations || [])],
  });

  const hit = graphMemo.get(key);
  if (hit) {
    console.log(`[GRAPH_MEMO_HIT] trace=${input.trace_id ?? 'n/a'} key=${key.slice(0, 120)} age_ms=${now - hit.at}`);
    return hit.result.then(clone);
  }

  const result = evaluateHypothesisGraphUncached(input).catch((e) => {
    // Never cache a rejection — drop it so the next caller retries.
    graphMemo.delete(key);
    throw e;
  });
  graphMemo.set(key, { at: now, result });
  return result.then(clone);
}

async function evaluateHypothesisGraphUncached(
  input: GraphHypothesisInput,
): Promise<GraphHypothesisResult> {
  const started = Date.now();
  const trace = String(input.trace_id ?? `hg_${started}`);
  const observed = await normalizeObservationSet(input.observation_codes, input.supabase);

  if (observed.keys.size === 0) {
    emitObsToHyp(trace, input, [], [], [], []);
    emitEmptyHypToRule(trace, 'NO_OBSERVATION_EVIDENCE');
    return {
      candidates: [],
      eliminated: [],
      input_observations: [],
      trace_id: trace,
      timings_ms: Date.now() - started,
      structured_gap_reason: 'NO_OBSERVATION_EVIDENCE',
    };
  }

  // Step 1 — anchor hypotheses that mention ANY observed code
  const anchorHypIds = await queryAnchorHypotheses(input.supabase, observed, trace, input.crop_code);
  if (anchorHypIds.length === 0) {
    emitObsToHyp(trace, input, observed.observations, [], [], []);
    emitGraphDataGap(trace, observed.observations, 'NO_OBSERVATION_CONDITION_MATCH');
    emitEmptyHypToRule(trace, 'NO_HYPOTHESIS_EDGE');
    return {
      candidates: [],
      eliminated: [],
      input_observations: observed.observations,
      trace_id: trace,
      timings_ms: Date.now() - started,
      structured_gap_reason: 'NO_DISCOVERY_SEEDS',
    };
  }

  // Step 2 — pull FULL condition sets for those hypotheses (positive + negative)
  const allConditions = await queryAllConditions(input.supabase, anchorHypIds);

  // 2026-12-16 — land weather / soil: read the land only when a structured WEATHER / SOIL row exists.
  const envNeeded = hasStructuredEnvironmentRows(Array.from(allConditions.values()).flat());
  const envLandId = landIdFromContext(input.canonical_context);
  // 2026-12-27 (3) — a row with the "since_sowing" window needs the crop's whole life and its age.
  const _envAge = typeof input.das === 'number' && Number.isFinite(input.das) ? input.das : null;
  const landEnv = envNeeded
    ? await loadLandEnvironment(input.supabase, envLandId, undefined, environmentHistoryDays(Array.from(allConditions.values()).flat(), _envAge))
    : null;
  // 2026-12-26 — REGION rows are checked against this land's own region (read only when a REGION row exists).
  const applicabilityContext = await withLandRegion(
    input.supabase, input.canonical_context, Array.from(allConditions.values()).flat(), envLandId,
  );
  const envRankWeight = getConfigNumber('hypothesis_environment_rank_weight', 0.05);
  const envRankCap = getConfigNumber('hypothesis_environment_rank_cap', 0.15);
  if (envNeeded) {
    console.log(`[HYP_ENV_CONTEXT] trace=${trace} land=${envLandId ?? 'none'} loaded=${!!landEnv} ` +
      `weather_days=${landEnv?.days.size ?? 0} soil=${landEnv?.soil ? (landEnv.soil.source ?? 'unknown') : 'none'}`);
  }

  // v5-P8 — biological stage-authority threshold (graph math, not agronomy).
  const bioStageThreshold = await readBioStageHardGateThreshold(input.supabase);
  const noRequiredSignShare = await readNoRequiredSignShare(input.supabase);
  // 2026-12-26 — score weights from system_config `hypothesis_score_weights`; the fallbacks are the values that
  // were typed in the formula before (required 0.6, supporting 0.3, negative 0.1).
  const _scoreWeightsRow = getConfigJson<Record<string, unknown>>('hypothesis_score_weights', {});
  const _weightOf = (k: string, fallback: number): number => {
    const n = Number((_scoreWeightsRow as any)[k]);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };
  const scoreWeightRequired = _weightOf('required', 0.6);
  const scoreWeightSupporting = _weightOf('supporting', 0.3);
  const scoreWeightNegative = _weightOf('negative', 0.1);
  // 2026-12-27 (2) — 1 = a failed required DAS_RANGE row removes the cause; no row = it only lowers it.
  const requiredDasGate = Number(getConfigNumber('hypothesis_required_das_gate', 0)) >= 1;
  // 2026-12-27 — weight of the farmer's "not there" answers; 0 (no row value) keeps the earlier score.
  const scoreWeightDenied = _weightOf('denied', 0);
  // 2026-12-28 — evidence against a cause, and a cause whose rules are all for another stage (see change log).
  const scoreWeightCounter = _weightOf('counter_evidence', 0.3);
  const scoreWeightRuleScope = _weightOf('rule_scope', 0.25);
  const counterRows = await loadCounterRows(input.supabase, anchorHypIds);
  const counterCanonical = await buildCanonicalCodeMap(
    input.supabase, Array.from(counterRows.values()).flat().filter((r) => r.contradiction_type === 'OBSERVATION').map((r) => String(r.contradiction_value ?? '')),
  );
  /** Causes whose own STAGE or DAS_RANGE row fits today. */
  const _ownStageFits = new Set<string>();
  // 2026-12-27 — guard on the is_discriminator marking (see change log). No row: marking used as stored.
  const _decisiveGuardRow = getConfigJson<Record<string, unknown>>('decisive_sign_guard', {});
  const guardSharedSign = (_decisiveGuardRow as any)?.shared_sign_not_decisive === true;
  const _guardMin = Number((_decisiveGuardRow as any)?.all_decisive_min_signs);
  const guardAllDecisiveMinSigns = Number.isFinite(_guardMin) && _guardMin >= 1 ? Math.floor(_guardMin) : 0;
  /** hypothesis_id → the match keys of its expected-present signs (for the shared-sign check after the loop). */
  const _signKeysByCause = new Map<string, Set<string>>();
  const _allDecisiveCauses = new Set<string>();
  // 2026-12-26 — signs the farmer said are not present, in the same normal form as the observed set.
  const deniedSet = (input.denied_observation_codes && input.denied_observation_codes.length > 0)
    ? await normalizeObservationSet(input.denied_observation_codes, input.supabase)
    : null;
  if (deniedSet && deniedSet.keys.size > 0) {
    console.log(`[HYP_DENIED_SIGNS] trace=${trace} denied=[${deniedSet.observations.join(',')}]`);
  }
  const predictedStageConfidence =
    typeof input.predicted_stage_confidence === 'number'
      ? input.predicted_stage_confidence
      : 1.0;
  const stageHardGateActive = predictedStageConfidence >= bioStageThreshold;
  console.log(
    `[BIO_STAGE_AUTHORITY] trace=${trace} predicted_stage_confidence=${predictedStageConfidence.toFixed(2)} ` +
      `threshold=${bioStageThreshold.toFixed(2)} hard_gate=${stageHardGateActive}`,
  );

  // Step 3 — join hypothesis_master metadata (active only; NO crop filter here;
  // crop mismatch is evaluated per-candidate as a true contradiction below).
  const master = await queryMaster(input.supabase, anchorHypIds);

  // Step 4 — rule edges
  const ruleEdges = await queryRuleMapping(input.supabase, anchorHypIds);
  const ruleLinkOrder = await readRuleLinkOrder(input.supabase);

  const candidates: GraphHypothesisCandidate[] = [];
  const eliminated: GraphHypothesisCandidate[] = [];
  const droppedInactive: string[] = [];
  const droppedMissingMaster: string[] = [];

  // Normalize the known crop identity (null / unknown / '' → UNKNOWN)
  const knownCropGroup = normalizeCropGroup(input.crop_group ?? input.crop_code);
  const cropKnown = knownCropGroup !== null;

  // One batched canonical lookup for every anchor hypothesis' condition codes.
  const conditionCanonical = await buildCanonicalCodeMap(
    input.supabase,
    anchorHypIds.flatMap((h) => (allConditions.get(h) ?? []).flatMap(resolveConditionObservationCodes)),
  );

  for (const hid of anchorHypIds) {
    const m = master.get(hid);
    if (!m) { droppedMissingMaster.push(hid); continue; }
    if (m.is_active === false) { droppedInactive.push(hid); continue; }

    const conds = allConditions.get(hid) ?? [];
    const buckets = bucketizeConditions(conds, observed, conditionCanonical);

    const rules = ruleEdges.ids.get(hid) ?? [];

    const requiredTotal = buckets.requiredCodes.size;
    const requiredMatched = buckets.positive_matches.filter((c) =>
      buckets.requiredCodes.has(normalizeObservationCode(c)?.matchKey ?? ''),
    ).length;
    const requiredPct = requiredTotal === 0 ? noRequiredSignShare : requiredMatched / requiredTotal;

    const supportingScore = buckets.positive_weight_total === 0
      ? 0
      : Math.min(1, buckets.positive_weight_matched / buckets.positive_weight_total);
    const hasObservationEvidence = buckets.positive_matches.length > 0;

    // STAGE / DAS are DB-authored context signals. Once farmer-visible
    const stagePassRaw = checkStageCondition(conds, input.growth_stage, input.crop_code ?? input.crop_group ?? null);
    const dasPass = checkDasCondition(conds, input.das);

    // v5-P8 — downgrade STAGE hard-fail to soft when biological stage
    // authority is below the DB-defined threshold. DAS hard-fail is unchanged.
    const stagePass = (stagePassRaw.required_fail && !stageHardGateActive)
      ? (() => {
          console.log(
            `[BIO_STAGE_AUTHORITY][downgrade] trace=${trace} hypothesis_id=${hid} ` +
              `stage_reason="${stagePassRaw.reason}" → SOFT (predicted_stage_confidence=${predictedStageConfidence.toFixed(2)} < ${bioStageThreshold.toFixed(2)})`,
          );
          return { pass: false, reason: stagePassRaw.reason, required_fail: false };
        })()
      : stagePassRaw;

    // ── S2 — APPLICABILITY GATE (2026-07-28) ──────────────────────────────
    const _applicabilityGate = checkApplicabilityConditions(conds, applicabilityContext);
    if (_applicabilityGate.eliminated) {
      const _reason =
        `APPLICABILITY_MISMATCH(${_applicabilityGate.dimension}:` +
        `expected=${(_applicabilityGate.expected ?? []).join('|')},` +
        `got=${_applicabilityGate.got})`;
      console.warn(
        `[HYP_APPLICABILITY_GATE] eliminated hypothesis=${hid} ` +
          `reason=${_applicabilityGate.reasonTag ?? 'applicability_mismatch'} ` +
          `dimension=${_applicabilityGate.dimension} ` +
          `expected=[${(_applicabilityGate.expected ?? []).join('|')}] ` +
          `got=${_applicabilityGate.got} ` +
          `trace=${trace}`,
      );
      eliminated.push({
        hypothesis_id: hid,
        cause_en: m.cause_name_en ?? null,
        cause_hi: m.cause_name_hi ?? null,
        cause_mr: m.cause_name_mr ?? null,
        canonical_group: m.canonical_group ?? null,
        crop_group: m.crop_group ?? null,
        severity_model: m.severity_model ?? null,
        positive_matches: buckets.positive_matches,
      decisive_matches: buckets.decisive_matches,
        negative_matches: buckets.negative_matches,
        missing_required: buckets.missing_required,
        blocking_conditions: buckets.blocking_conditions,
        required_total: requiredTotal,
        required_matched: requiredMatched,
        required_match_pct: requiredPct,
        supporting_score: supportingScore,
        confidence: 0,
        context_gaps: [],
        warnings: [`ELIMINATED:${_reason}`],
        clarification_required: false,
        candidate_rule_ids: [],
        selected_rule_id: null,
        eliminated: true,
        eliminated_reason: _reason,
      } as GraphHypothesisCandidate);
      continue;
    }

    // ── S1 — HARD biological stage gate ───────────────────────────────────
    const expectedStages = collectExpectedStages(conds);
    // 2026-12-14 — read with the crop: the crop's own stage chain decides the name (fix 3).
    const currentStage = input.growth_stage
      ? normalizeStageForDB(String(input.growth_stage), input.crop_code ?? input.crop_group ?? null).toLowerCase()
      : null;
    // 2026-09-03 — S1 must honour hypothesis_conditions.is_required. A STAGE
    // row with is_required=false is a soft preference (penalty later), not a
    // biological impossibility. Live: HYP_RICE_N_DEFICIT_001 (STAGE
    // is_required=false, {tillering,panicle_initiation}) was hard-eliminated
    // at booting, so N deficiency could never be offered for a yellow crop.
    const _biologicallyImpossible =
      expectedStages.length > 0 &&
      !!currentStage &&
      !stagePassRaw.pass &&
      stagePassRaw.required_fail &&
      stagePassRaw.reason.startsWith('expected=');
    if (!stagePassRaw.pass && !stagePassRaw.required_fail && stagePassRaw.reason.startsWith('expected=')) {
      console.log(
        `[HYP_STAGE_SOFT] trace=${trace} hypothesis_id=${hid} ${stagePassRaw.reason} ` +
        `is_required=false → soft penalty, not eliminated`,
      );
    }
    // 2026-12-27 (2) — a failed required crop-age row removes the cause when the setting is on.
    const _requiredDasFailed = requiredDasGate && !dasPass.pass && dasPass.required_fail;
    if (_biologicallyImpossible || _requiredDasFailed) {
      const reason = _biologicallyImpossible
        ? `REQUIRED_STAGE_FAILED(BIOLOGICALLY_IMPOSSIBLE:${stagePassRaw.reason})`
        : `REQUIRED_DAS_FAILED(${dasPass.reason})`;
      console.warn(
        `[HYP_BIOLOGICAL_GATE] eliminated hypothesis=${hid} ` +
          `reason=stage_impossible expected=[${expectedStages.join('|')}] got=${currentStage} ` +
          `trace=${trace}`,
      );
      eliminated.push({
        hypothesis_id: hid,
        cause_en: m.cause_name_en ?? null,
        cause_hi: m.cause_name_hi ?? null,
        cause_mr: m.cause_name_mr ?? null,
        canonical_group: m.canonical_group ?? null,
        crop_group: m.crop_group ?? null,
        severity_model: m.severity_model ?? null,
        positive_matches: buckets.positive_matches,
      decisive_matches: buckets.decisive_matches,
        negative_matches: buckets.negative_matches,
        missing_required: buckets.missing_required,
        blocking_conditions: buckets.blocking_conditions,
        required_total: requiredTotal,
        required_matched: requiredMatched,
        required_match_pct: requiredPct,
        supporting_score: supportingScore,
        confidence: 0,
        context_gaps: [],
        warnings: [`ELIMINATED:${reason}`],
        clarification_required: false,
        candidate_rule_ids: [],
        selected_rule_id: null,
        eliminated: true,
        eliminated_reason: reason,
      } as GraphHypothesisCandidate);
      continue;
    }

    // ── 2026-12-16 — LAND WEATHER / SOIL (structured rows only) ──────────
    const envResult = envNeeded ? evaluateHypothesisEnvironment(conds, landEnv, _envAge) : null;
    if (envResult) {
      console.log(`[HYP_ENV_CHECK] trace=${trace} hypothesis_id=${hid} ruled_out=${!!envResult.ruled_out} ` +
        `passed=${envResult.passed} failed=${envResult.failed} no_data=[${envResult.no_data.join(',')}] ` +
        `checks=${JSON.stringify(envResult.checks.map((c) => `${c.field}:${c.role}:${c.status}`))}`);
    }
    if (envResult?.ruled_out) {
      const reason = envResult.ruled_out;
      console.warn(`[HYP_ENV_RULED_OUT] eliminated hypothesis=${hid} reason=${reason} trace=${trace}`);
      eliminated.push({
        hypothesis_id: hid,
        cause_en: m.cause_name_en ?? null,
        cause_hi: m.cause_name_hi ?? null,
        cause_mr: m.cause_name_mr ?? null,
        canonical_group: m.canonical_group ?? null,
        crop_group: m.crop_group ?? null,
        severity_model: m.severity_model ?? null,
        positive_matches: buckets.positive_matches,
      decisive_matches: buckets.decisive_matches,
        negative_matches: buckets.negative_matches,
        missing_required: buckets.missing_required,
        blocking_conditions: buckets.blocking_conditions,
        required_total: requiredTotal,
        required_matched: requiredMatched,
        required_match_pct: requiredPct,
        supporting_score: supportingScore,
        confidence: 0,
        context_gaps: [],
        warnings: [`ELIMINATED:${reason}`],
        clarification_required: false,
        candidate_rule_ids: [],
        selected_rule_id: null,
        eliminated: true,
        eliminated_reason: reason,
        environment: envResult,
      } as GraphHypothesisCandidate);
      continue;
    }

    if ((stagePass.required_fail || dasPass.required_fail) && !hasObservationEvidence) {

      const reason = stagePass.required_fail
        ? `REQUIRED_STAGE_FAILED(${stagePass.reason})`
        : `REQUIRED_DAS_FAILED(${dasPass.reason})`;
      console.log(`[HYP_ELIMINATED] trace=${trace} hypothesis_id=${hid} reason=${reason} evidence=false`);
      eliminated.push({
        hypothesis_id: hid,
        cause_en: m.cause_name_en ?? null,
        cause_hi: m.cause_name_hi ?? null,
        cause_mr: m.cause_name_mr ?? null,
        canonical_group: m.canonical_group ?? null,
        crop_group: m.crop_group ?? null,
        severity_model: m.severity_model ?? null,
        positive_matches: buckets.positive_matches,
      decisive_matches: buckets.decisive_matches,
        negative_matches: buckets.negative_matches,
        missing_required: buckets.missing_required,
        blocking_conditions: buckets.blocking_conditions,
        required_total: requiredTotal,
        required_matched: requiredMatched,
        required_match_pct: requiredPct,
        supporting_score: supportingScore,
        confidence: 0,
        context_gaps: [],
        warnings: [`ELIMINATED:${reason}`],
        clarification_required: false,
        candidate_rule_ids: [],
        selected_rule_id: null,
        eliminated: true,
        eliminated_reason: reason,
      } as GraphHypothesisCandidate);
      continue;
    }

    // ── Context gap detection (unknown ≠ contradiction) ──────────────────
    const context_gaps: ContextGap[] = [];
    const warnings: string[] = [];
    let softPenalty = 0;

    if (!cropKnown) {
      context_gaps.push({ missing: 'CROP_UNKNOWN', confidence_penalty: 0.10, clarification_required: true });
    }
    if (stagePass.pass && stagePass.reason === 'STAGE_UNKNOWN' && hasStageCondition(conds)) {
      context_gaps.push({ missing: 'STAGE_UNKNOWN', confidence_penalty: 0.05, clarification_required: false });
    }
    if (dasPass.pass && dasPass.reason === 'DAS_UNKNOWN' && hasDasCondition(conds)) {
      context_gaps.push({ missing: 'DAS_UNKNOWN', confidence_penalty: 0.05, clarification_required: false });
    }
    if (!stagePass.pass) {
      warnings.push(`STAGE_CONTEXT_CONFLICT(${stagePass.reason})`);
      if (stagePass.required_fail && hasObservationEvidence) warnings.push('SURVIVED_WITH_STAGE_WARNING');
      softPenalty += 0.15;
    }
    if (!dasPass.pass) {
      warnings.push(`DAS_CONTEXT_CONFLICT(${dasPass.reason})`);
      if (dasPass.required_fail && hasObservationEvidence) warnings.push('SURVIVED_WITH_DAS_WARNING');
      softPenalty += 0.10;
    }
    const contextPenalty = context_gaps.reduce((s, g) => s + g.confidence_penalty, 0);

    // Aggregated confidence — required 60 %, supporting 30 %, negative penalty 10 %,
    // minus context-gap + soft-conflict penalties (never block).
    const negativePenalty = Math.min(
      1,
      (buckets.negative_matches.length + buckets.blocking_conditions.length * 0.5) / 4,
    );
    let confidence = scoreWeightRequired * requiredPct + scoreWeightSupporting * supportingScore
      - scoreWeightNegative * negativePenalty - contextPenalty - softPenalty;
    // 2026-12-16 — favourable / unfavourable land weather or soil moves the cause up or down (never removes it).
    if (envResult && (envResult.passed > 0 || envResult.failed > 0)) {
      const envShift = Math.max(-envRankCap, Math.min(envRankCap, envRankWeight * (envResult.passed - envResult.failed)));
      confidence += envShift;
    }
    // 2026-12-27 — signs of this cause the farmer said are not there lower it, by their share of the cause's sign weight.
    if (deniedSet && scoreWeightDenied > 0 && buckets.positive_weight_total > 0) {
      let deniedWeight = 0;
      for (const [k, w] of buckets.positive_weight_by_key) {
        if (deniedSet.keys.has(k) && !observed.keys.has(k)) deniedWeight += w;
      }
      if (deniedWeight > 0) confidence -= scoreWeightDenied * (deniedWeight / buckets.positive_weight_total);
    }
    const _against = counterHits(counterRows.get(String(hid)) ?? [], {
      observedKeys: observed.keys, ownSignKeys: new Set(buckets.positive_weight_by_key.keys()),
      keyOf: (code) => normalizeObservationCode(canonicalizeWithMap(code, counterCanonical))?.matchKey ?? null,
      stage: input.growth_stage, crop: input.crop_code ?? input.crop_group ?? null,
    });
    if (_against.length > 0) {
      confidence -= scoreWeightCounter;
      warnings.push(`COUNTER_EVIDENCE(${_against.map((h) => `${h.type}:${h.value}`).join(',')})`);
      console.log(`[COUNTER_EVIDENCE] trace=${trace} cause=${hid} against=[${_against.map((h) => `${h.type}:${h.value}`).join(',')}] lowered_by=${scoreWeightCounter}`);
    }
    if ((hasStageCondition(conds) && stagePass.pass && stagePass.reason !== 'STAGE_UNKNOWN') ||
        (hasDasCondition(conds) && dasPass.pass && dasPass.reason !== 'DAS_UNKNOWN')) _ownStageFits.add(String(hid));
    confidence = Math.max(0, Math.min(1, confidence));
    _signKeysByCause.set(String(hid), new Set(buckets.positive_weight_by_key.keys()));
    if (
      guardAllDecisiveMinSigns > 0 && buckets.positive_weight_by_key.size >= guardAllDecisiveMinSigns &&
      buckets.decisive_keys.size === buckets.positive_weight_by_key.size
    ) _allDecisiveCauses.add(String(hid));

    const candidate: GraphHypothesisCandidate = {
      hypothesis_id: hid,
      cause_en: m.cause_name_en ?? null,
      cause_hi: m.cause_name_hi ?? null,
      cause_mr: m.cause_name_mr ?? null,
      canonical_group: m.canonical_group ?? null,
      crop_group: m.crop_group ?? null,
      severity_model: m.severity_model ?? null,

      positive_matches: buckets.positive_matches,
      decisive_matches: buckets.decisive_matches,
      negative_matches: buckets.negative_matches,
      missing_required: buckets.missing_required,
      blocking_conditions: buckets.blocking_conditions,

      required_total: requiredTotal,
      required_matched: requiredMatched,
      required_match_pct: requiredPct,
      supporting_score: supportingScore,
      confidence,

      context_gaps,
      warnings,
      clarification_required:
        context_gaps.some((g) => g.clarification_required) || warnings.length > 0,

      candidate_rule_ids: rules,
      candidate_rule_link_priority: ruleLinkOrder === 1 ? (ruleEdges.priority.get(hid) ?? {}) : {},
      candidate_treatment_rule_ids: ruleEdges.treatment.get(hid) ?? [],
      selected_rule_id: null,
      confirm_blocked: _against.length > 0 ? 'COUNTER_EVIDENCE' : null,
      eliminated: false,
      environment: envResult,
    };

    // ── ELIMINATION: only true agronomic contradictions may remove ────────
    const hypCropGroup = normalizeCropGroup(m.crop_group);
    const cropContradiction =
      cropKnown &&
      hypCropGroup !== null &&
      hypCropGroup !== 'universal' &&
      hypCropGroup !== knownCropGroup;

    if (buckets.negative_matches.some((c) => buckets.exclusionCodes.has(normalizeObservationCode(c)?.matchKey ?? ''))) {
      candidate.eliminated = true;
      candidate.eliminated_reason = 'CONTRADICTORY_OBSERVATION';
    } else if (cropContradiction) {
      candidate.eliminated = true;
      candidate.eliminated_reason = `IMPOSSIBLE_CROP(hyp=${hypCropGroup} ctx=${knownCropGroup})`;
    } else if (requiredTotal > 0 && requiredMatched === 0) {
      candidate.eliminated = true;
      candidate.eliminated_reason = 'NO_REQUIRED_MATCH';
    } else if (
      deniedSet && requiredTotal > 0 &&
      [...buckets.requiredCodes].every((k) => deniedSet.keys.has(k))
    ) {
      // 2026-12-26 — the farmer said every sign this cause requires is not there.
      candidate.eliminated = true;
      candidate.eliminated_reason = 'REQUIRED_SIGN_DENIED';
    }

    if (candidate.eliminated) eliminated.push(candidate);
    else candidates.push(candidate);
  }

  // 2026-12-27 — DECISIVE-SIGN GUARD (settings above). Runs once all surviving causes are known.
  if (guardSharedSign || _allDecisiveCauses.size > 0) {
    for (const c of candidates) {
      const before = Array.isArray(c.decisive_matches) ? c.decisive_matches : [];
      if (before.length === 0) continue;
      let kept = before;
      if (_allDecisiveCauses.has(String(c.hypothesis_id))) kept = [];
      else if (guardSharedSign) {
        kept = before.filter((code) => {
          const key = normalizeObservationCode(code)?.matchKey;
          if (!key) return true;
          return !candidates.some((o) => o !== c && _signKeysByCause.get(String(o.hypothesis_id))?.has(key));
        });
      }
      if (kept.length !== before.length) {
        console.log(`[DECISIVE_SIGN_GUARD] trace=${trace} cause=${c.hypothesis_id} marked=[${before.join(',')}] counted=[${kept.join(',')}]`);
        c.decisive_matches = kept;
      }
    }
  }

  // ── RULE/STAGE COHERENCE INVARIANT (2026-07-27) ─────────────────────────
  {
    const allRuleIds = Array.from(
      new Set(candidates.flatMap((c) => c.candidate_rule_ids ?? []).map(String)),
    );
    const scopes = await queryRuleStageScope(input.supabase, allRuleIds);
    if (scopes.size > 0) {
      const curStage = input.growth_stage
        ? normalizeStageForDB(String(input.growth_stage), input.crop_code ?? input.crop_group ?? null).toLowerCase()
        : null;
      const curDas = typeof input.das === 'number' && Number.isFinite(input.das) ? input.das : null;
      const admits = (rid: string): boolean => {
        const s = scopes.get(String(rid));
        if (!s) return true; // unknown scope → never eliminate on missing data
        if (curStage && s.stages.length > 0) {
          const compat = stageCompatibility(curStage, s.stages, input.crop_code ?? input.crop_group ?? null);
          if (!(compat.unknown || compat.exact || compat.family)) return false;
        }
        if (curDas != null) {
          if (s.age_min != null && curDas < s.age_min) return false;
          if (s.age_max != null && curDas > s.age_max) return false;
        }
        return true;
      };
      // 2026-12-28 — see change log (2): most signs explained by a cause that has a rule for today.
      const ruleFits = (c: GraphHypothesisCandidate): boolean => {
        const rids = (c.candidate_rule_ids ?? []).map(String);
        return rids.length === 0 || rids.some(admits);
      };
      const signsOfFitting = candidates.filter(ruleFits).reduce((m, c) => Math.max(m, c.positive_matches.length), 0);
      for (let i = candidates.length - 1; i >= 0; i--) {
        const c = candidates[i];
        const rids = (c.candidate_rule_ids ?? []).map(String);
        if (ruleFits(c)) continue;
        if (c.positive_matches.length > signsOfFitting) {
          if (!_ownStageFits.has(String(c.hypothesis_id))) {
            c.confidence = Math.max(0, c.confidence - scoreWeightRuleScope);
            c.confirm_blocked = c.confirm_blocked ?? 'NOT_KNOWN_FOR_THIS_STAGE';
          }
          c.warnings.push('NO_RULE_FOR_THIS_STAGE');
          console.log(`[HYP_RULE_STAGE_INCOHERENT] trace=${trace} hypothesis=${c.hypothesis_id} stage=${curStage} das=${curDas} ` +
            `action=kept own_stage_fits=${_ownStageFits.has(String(c.hypothesis_id))} confirm_blocked=${c.confirm_blocked ?? 'no'}`);
          continue;
        }
        console.warn(
          `[HYP_RULE_STAGE_INCOHERENT] trace=${trace} hypothesis=${c.hypothesis_id} ` +
            `stage=${curStage} das=${curDas} rules=[${rids.slice(0, 5).join(',')}] ` +
            `action=eliminated reason=no_rule_applicable_at_context`,
        );
        c.eliminated = true;
        c.eliminated_reason = 'RULE_SCOPE_INCOHERENT';
        c.confidence = 0;
        candidates.splice(i, 1);
        eliminated.push(c);
      }
    }
  }




  // Rank surviving candidates
  candidates.sort((a, b) => {
    if (b.confidence !== a.confidence) return b.confidence - a.confidence;
    if (b.required_match_pct !== a.required_match_pct) return b.required_match_pct - a.required_match_pct;
    return b.positive_matches.length - a.positive_matches.length;
  });

  const matchedHypothesisIds = [...candidates, ...eliminated].map((c) => c.hypothesis_id);
  if (droppedMissingMaster.length > 0) {
    emitGraphDataGap(trace, droppedMissingMaster, 'ANCHOR_MATCHED_BUT_NO_MASTER_ROW');
  }
  if (droppedInactive.length > 0) {
    console.warn(`[HYP_VALIDATION] trace=${trace} inactive_dropped=[${cap(droppedInactive).join(',')}]`);
  }

  emitObsToHyp(
    trace,
    input,
    observed.observations,
    matchedHypothesisIds,
    eliminated.map((c) => c.hypothesis_id),
    [], // stage/das mismatch no longer blocks
  );

  // ── HYP_VALIDATION trace — full decision visibility, no silent pruning ─
  console.log(
    `[HYP_VALIDATION] trace=${trace} ` +
      `survived=[${cap(candidates.map((c) => c.hypothesis_id)).join(',')}] ` +
      `blocked=${JSON.stringify(eliminated.map((c) => ({ h: c.hypothesis_id, r: c.eliminated_reason })))} ` +
      `warnings=${JSON.stringify(candidates.map((c) => ({ h: c.hypothesis_id, w: c.warnings })).filter((x) => x.w.length > 0))} ` +
      `stage_penalty_applied=${candidates.some((c) => c.warnings.some((w) => w.includes('STAGE_CONTEXT_CONFLICT')))} ` +
      `context_gaps=${JSON.stringify(candidates.map((c) => ({ h: c.hypothesis_id, g: c.context_gaps.map((x) => x.missing) })).filter((x) => x.g.length > 0))}`,
  );

  // ── GRAPH DEATH INVARIANT ─────────────────────────────────────────────
  const CONTRADICTION_REASONS = new Set(['CONTRADICTORY_OBSERVATION', 'NO_REQUIRED_MATCH']);
  // S2 (2026-07-28): applicability mismatch is a true agronomic contradiction —
  const CONTRADICTION_PREFIXES = ['IMPOSSIBLE_CROP', 'APPLICABILITY_MISMATCH', 'ENV_RULED_OUT'];
  const DB_REQUIRED_GATE_PREFIXES = ['REQUIRED_STAGE_FAILED', 'REQUIRED_DAS_FAILED'];
  const isDbRequiredGateElimination = (r?: string) =>
    !!r && DB_REQUIRED_GATE_PREFIXES.some((p) => r.startsWith(p));
  const isAgronomicContradiction = (r?: string) =>
    !!r && (
      CONTRADICTION_REASONS.has(r) ||
      CONTRADICTION_PREFIXES.some((p) => r.startsWith(p)) ||
      isDbRequiredGateElimination(r)
    );
  const allEliminatedByDbRequiredGate =
    eliminated.length > 0 && eliminated.every((e) => isDbRequiredGateElimination(e.eliminated_reason));
  if (matchedHypothesisIds.length > 0 && candidates.length === 0 && allEliminatedByDbRequiredGate) {
    const detail = eliminated.map((e) => `${e.hypothesis_id}:${e.eliminated_reason ?? '?'}`).join('|');
    console.warn(
      `[GRAPH_STAGE_CONTEXT_EXHAUSTED] trace=${trace} matched=${matchedHypothesisIds.length} ` +
        `survived=0 db_required_gate=[${detail}] action=return_no_surviving_hypothesis`,
    );
  } else if (
    matchedHypothesisIds.length > 0 &&
    candidates.length === 0 &&
    eliminated.every((e) => !isAgronomicContradiction(e.eliminated_reason))
  ) {
    const detail = eliminated.map((e) => `${e.hypothesis_id}:${e.eliminated_reason ?? '?'}`).join('|');
    console.error(`[STAGE_FILTER_KILLED_VALID_DIAGNOSIS] trace=${trace} matched=${matchedHypothesisIds.length} survived=0 non_contradiction_reasons=[${detail}]`);
    throw new Error(`STAGE_FILTER_KILLED_VALID_DIAGNOSIS: hypotheses removed without agronomic contradiction — ${detail}`);
  }


  if (candidates.length === 0) {
    emitEmptyHypToRule(trace, anchorHypIds.length > 0 ? 'NO_SURVIVING_HYPOTHESIS' : 'NO_HYPOTHESIS_EDGE');
  }

  // ── P2 (Batch A) — structured gap classification ───────────────────────
  let structured_gap_reason: GraphStructuredGapReason | null = null;
  if (candidates.length === 0) {
    const hasPartialEvidence = eliminated.some((e) => (e.positive_matches ?? []).length > 0);
    if (allEliminatedByDbRequiredGate) {
      structured_gap_reason = 'NO_STAGE_VALID_HYPOTHESES';
    } else if (hasPartialEvidence) {
      structured_gap_reason = 'PARTIAL_MATCH_ONLY';
    } else if (eliminated.length > 0) {
      structured_gap_reason = 'ALL_ELIMINATED';
    } else {
      structured_gap_reason = 'NO_DISCOVERY_SEEDS';
    }
    console.warn(
      `[GRAPH_STRUCTURED_GAP] trace=${trace} reason=${structured_gap_reason} ` +
        `anchors=${anchorHypIds.length} eliminated=${eliminated.length} ` +
        `partial=[${cap(eliminated.filter((e) => (e.positive_matches ?? []).length > 0).map((e) => e.hypothesis_id)).join(',')}]`,
    );
  }

  return {
    candidates,
    eliminated,
    input_observations: observed.observations,
    trace_id: trace,
    timings_ms: Date.now() - started,
    // Map<hypothesis_id, rule_id[]> — exposed so the orchestrator can invert
    rule_edges: ruleEdges.ids,
    structured_gap_reason,
  };
}

function normalizeCropGroup(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).trim().toLowerCase();
  if (!s || s === 'unknown' || s === 'null' || s === 'undefined') return null;
  return s;
}

/** S1 — union of DB-authored allowed stages across all STAGE conditions. */
function collectExpectedStages(conds: ConditionRow[]): string[] {
  const out = new Set<string>();
  for (const c of conds) {
    if (c.condition_type !== 'STAGE') continue;
    for (const s of extractStages(c.value_json)) out.add(String(s).toLowerCase());
  }
  return [...out];
}

function hasStageCondition(conds: ConditionRow[]): boolean {

  return conds.some((c) => c.condition_type === 'STAGE');
}
function hasDasCondition(conds: ConditionRow[]): boolean {
  return conds.some((c) => c.condition_type === 'DAS_RANGE');
}

// DB QUERIES

async function queryAnchorHypotheses(
  supabase: any,
  observed: ObservationSet,
  trace: string,
  crop?: string | null,
): Promise<string[]> {
  try {
    // SURGICAL FIX 3 (2026-08-19) — crop scoping at the SOURCE.
    // Previously every OBSERVATION condition row (565+) was scanned, so a
    // generic key like `leaf_yellowing` anchored wheat/sugarcane hypotheses on
    // a rice field. Restrict to the crop's own hypotheses (+ universal ones)
    // inside the query itself.
    let cropHypIds: string[] | null = null;
    const cropKey = String(crop ?? '').trim().toLowerCase();
    if (cropKey) {
      const { data: masterRows, error: masterErr } = await supabase
        .from('hypothesis_master')
        .select('hypothesis_id')
        .eq('is_active', true)
        .in('crop_code', [cropKey, 'all', 'universal']);
      if (masterErr) {
        console.warn(`[HYP_GRAPH_CROP_SCOPE_ERR] ${masterErr.message} — falling back to unscoped scan`);
      } else {
        const resolvedCropHypIds: string[] = [...new Set((masterRows ?? []).map((r: any) => String(r.hypothesis_id)).filter(Boolean))] as string[];
        console.log(`[HYP_GRAPH_CROP_SCOPE] trace=${trace} crop=${cropKey} hypotheses=${resolvedCropHypIds.length}`);
        cropHypIds = resolvedCropHypIds.length === 0 ? null : resolvedCropHypIds; // nothing curated → don't blank the graph
      }
    }

    const rows: ConditionRow[] = [];
    const pageSize = 1000;
    for (let from = 0; ; from += pageSize) {
      let q = supabase
        .from('hypothesis_conditions')
        .select('hypothesis_id, condition_type, condition_key, operator, value_json, is_required, weight, is_discriminator')
        .eq('condition_type', 'OBSERVATION')
        .eq('is_quarantined', false);
      if (cropHypIds) q = q.in('hypothesis_id', cropHypIds);
      const { data, error } = await q.range(from, from + pageSize - 1);
      if (error) {
        console.warn(`[HYP_GRAPH_ANCHOR_ERR] ${error.message}`);
        return [];
      }
      const batch = (data ?? []) as ConditionRow[];
      rows.push(...batch);
      if (batch.length < pageSize) break;
    }

    const conditionCanonical = await buildCanonicalCodeMap(supabase, rows.flatMap(resolveConditionObservationCodes));
    const set = new Set<string>();
    const matchedRows: Array<{ hypothesis_id: string; matched: string[]; via: string }> = [];
    for (const r of rows) {
      const m = ObservationConditionMatcher(r, observed, conditionCanonical);
      if (m.matched && r?.hypothesis_id) {
        const hid = String(r.hypothesis_id);
        set.add(hid);
        matchedRows.push({ hypothesis_id: hid, matched: m.matched_observations, via: m.source });
      }
    }
    console.log(
      `[OBS_CONDITION_MATCHER] trace=${trace} crop=${cropKey || 'n/a'} scanned=${rows.length} matched_rows=${matchedRows.length} ` +
        `hyp=[${cap(matchedRows.map((m) => m.hypothesis_id)).join(',')}]`,
    );
    return [...set];

  } catch (e) {
    console.warn(`[HYP_GRAPH_ANCHOR_EX] ${(e as Error).message}`);
    return [];
  }
}

interface ConditionRow {
  hypothesis_id: string;
  condition_type: string;
  condition_key: string;
  operator: string;
  value_json: any;
  is_required: boolean;
  weight: number | null;
}

async function queryAllConditions(supabase: any, hypIds: string[]): Promise<Map<string, ConditionRow[]>> {
  const out = new Map<string, ConditionRow[]>();
  if (hypIds.length === 0) return out;
  try {
    const { data, error } = await supabase
      .from('hypothesis_conditions')
      .select('hypothesis_id, condition_type, condition_key, operator, value_json, is_required, weight, is_discriminator')
      .eq('is_quarantined', false)
      .in('hypothesis_id', hypIds);
    if (error) {
      console.warn(`[HYP_GRAPH_COND_ERR] ${error.message}`);
      return out;
    }
    for (const r of (data ?? []) as ConditionRow[]) {
      const arr = out.get(r.hypothesis_id) ?? [];
      arr.push(r);
      out.set(r.hypothesis_id, arr);
    }
  } catch (e) {
    console.warn(`[HYP_GRAPH_COND_EX] ${(e as Error).message}`);
  }
  return out;
}

interface MasterRow {
  hypothesis_id: string;
  crop_group: string | null;
  canonical_group: string | null;
  cause_name_en: string | null;
  cause_name_hi: string | null;
  cause_name_mr: string | null;
  severity_model: string | null;
  is_active: boolean;
}

async function queryMaster(supabase: any, hypIds: string[]): Promise<Map<string, MasterRow>> {
  const out = new Map<string, MasterRow>();
  if (hypIds.length === 0) return out;
  try {
    // NO crop filter here — crop mismatch is evaluated per-candidate as
    const { data, error } = await supabase
      .from('hypothesis_master')
      .select('hypothesis_id, crop_group, canonical_group, cause_name_en, cause_name_hi, cause_name_mr, severity_model, is_active')
      .in('hypothesis_id', hypIds);
    if (error) {
      console.warn(`[HYP_GRAPH_MASTER_ERR] ${error.message}`);
      return out;
    }
    for (const r of (data ?? []) as MasterRow[]) out.set(r.hypothesis_id, r);
  } catch (e) {
    console.warn(`[HYP_GRAPH_MASTER_EX] ${(e as Error).message}`);
  }
  return out;
}

// DB-only scope reader for the rule/stage coherence invariant.
async function queryRuleStageScope(
  supabase: any,
  ruleIds: string[],
): Promise<Map<string, { stages: string[]; age_min: number | null; age_max: number | null }>> {
  const out = new Map<string, { stages: string[]; age_min: number | null; age_max: number | null }>();
  if (!ruleIds || ruleIds.length === 0) return out;
  try {
    const { data, error } = await supabase
      .from('decision_rules')
      .select('rule_id, stage_applicable, crop_age_days_min, crop_age_days_max')
      .or('scope.eq.global,scope.is.null') // FIX-7 (P1-8)
      .in('rule_id', ruleIds);
    if (error) {
      console.warn(`[HYP_RULE_SCOPE_ERR] ${error.message}`);
      return out;
    }
    for (const r of (data ?? []) as any[]) {
      out.set(String(r.rule_id), {
        stages: Array.isArray(r.stage_applicable)
          ? r.stage_applicable.map((s: unknown) => String(s ?? '').trim().toLowerCase()).filter(Boolean)
          : [],
        age_min: typeof r.crop_age_days_min === 'number' ? r.crop_age_days_min : null,
        age_max: typeof r.crop_age_days_max === 'number' ? r.crop_age_days_max : null,
      });
    }
  } catch (e) {
    console.warn(`[HYP_RULE_SCOPE_EX] ${(e as Error).message}`);
  }
  return out;
}

async function queryRuleMapping(
  supabase: any,
  hypIds: string[],
): Promise<{ ids: Map<string, string[]>; priority: Map<string, Record<string, number>>; treatment: Map<string, string[]> }> {
  const ids = new Map<string, string[]>();
  const priority = new Map<string, Record<string, number>>();
  // 2026-12-22 — hypothesis_id → rule ids whose link is marked link_role = 'treatment'.
  const treatment = new Map<string, string[]>();
  const out = { ids, priority, treatment };
  if (hypIds.length === 0) return out;
  try {
    let { data, error } = await supabase
      .from('hypothesis_rule_mapping')
      .select('hypothesis_id, rule_id, priority, link_role')
      .in('hypothesis_id', hypIds)
      .order('priority', { ascending: false });
    if (error) {
      // The link_role column may not exist yet on this database: read the links without it.
      console.warn(`[HYP_GRAPH_MAP_ROLE_UNAVAILABLE] ${error.message} → links read without link_role`);
      const retry = await supabase
        .from('hypothesis_rule_mapping')
        .select('hypothesis_id, rule_id, priority')
        .in('hypothesis_id', hypIds)
        .order('priority', { ascending: false });
      data = retry.data;
      error = retry.error;
    }
    if (error) {
      console.warn(`[HYP_GRAPH_MAP_ERR] ${error.message}`);
      return out;
    }
    for (const r of (data ?? []) as any[]) {
      const hid = String(r.hypothesis_id);
      const arr = ids.get(hid) ?? [];
      if (r.rule_id) arr.push(String(r.rule_id));
      ids.set(hid, arr);
      const pri = Number(r.priority);
      if (r.rule_id && r.priority !== null && r.priority !== undefined && Number.isFinite(pri)) {
        const m = priority.get(hid) ?? {};
        m[String(r.rule_id)] = pri;
        priority.set(hid, m);
      }
      if (r.rule_id && String(r.link_role ?? '').trim().toLowerCase() === 'treatment') {
        treatment.set(hid, [...(treatment.get(hid) ?? []), String(r.rule_id)]);
      }
    }
  } catch (e) {
    console.warn(`[HYP_GRAPH_MAP_EX] ${(e as Error).message}`);
  }
  return out;
}

// BUCKETING & STAGE/DAS GATES

interface Buckets {
  requiredCodes: Set<string>;
  supportingCodes: Set<string>;
  blockingCodes: Set<string>;
  exclusionCodes: Set<string>;

  positive_matches: string[];
  negative_matches: string[];
  missing_required: string[];
  blocking_conditions: string[];
  /** 2026-12-26 — matched signs whose condition row is marked is_discriminator (the sign alone identifies the cause). */
  decisive_matches: string[];

  positive_weight_total: number;
  positive_weight_matched: number;
  /** 2026-12-27 — match key → weight of each expected-present sign of the cause. */
  positive_weight_by_key: Map<string, number>;
  /** 2026-12-27 — match keys of the expected-present signs marked is_discriminator. */
  decisive_keys: Set<string>;
}

function bucketizeConditions(conds: ConditionRow[], observed: ObservationSet, conditionCanonical: CanonicalCodeMap): Buckets {
  const b: Buckets = {
    requiredCodes: new Set(),
    supportingCodes: new Set(),
    blockingCodes: new Set(),
    exclusionCodes: new Set(),
    positive_matches: [],
    negative_matches: [],
    missing_required: [],
    blocking_conditions: [],
    decisive_matches: [],
    positive_weight_total: 0,
    positive_weight_matched: 0,
    positive_weight_by_key: new Map(),
    decisive_keys: new Set(),
  };

  for (const c of conds) {
    if (c.condition_type !== 'OBSERVATION') continue;
    const conditionCodes = resolveConditionObservationCodes(c);
    if (conditionCodes.length === 0) continue;
    const expectPresent = isValueTruthy(c.value_json);
    const w = Number(c.weight ?? 0) || (c.is_required ? 1 : 0.5);

    for (const conditionCode of conditionCodes) {
      const norm = normalizeObservationCode(canonicalizeWithMap(conditionCode, conditionCanonical));
      if (!norm) continue;
      const key = norm.matchKey;
      const displayCode = observed.canonicalByKey.get(key) ?? norm.canonicalCode;

      if (expectPresent) {
        if (c.is_required) b.requiredCodes.add(key);
        else b.supportingCodes.add(key);
        b.positive_weight_total += w;
        b.positive_weight_by_key.set(key, (b.positive_weight_by_key.get(key) ?? 0) + w);
        if ((c as any).is_discriminator === true) b.decisive_keys.add(key);
        if (observed.keys.has(key)) {
          if (!b.positive_matches.includes(displayCode)) b.positive_matches.push(displayCode);
          if ((c as any).is_discriminator === true && !b.decisive_matches.includes(displayCode)) b.decisive_matches.push(displayCode);
          b.positive_weight_matched += w;
        } else if (c.is_required) {
          if (!b.missing_required.includes(norm.canonicalCode)) b.missing_required.push(norm.canonicalCode);
        }
      } else {
        if (c.is_required) b.exclusionCodes.add(key);
        else b.blockingCodes.add(key);
        if (observed.keys.has(key)) {
          if (!b.negative_matches.includes(displayCode)) b.negative_matches.push(displayCode);
          if (!c.is_required && !b.blocking_conditions.includes(displayCode)) b.blocking_conditions.push(displayCode);
        }
      }
    }
  }
  return b;
}

function checkStageCondition(
  conds: ConditionRow[],
  stage: string | null,
  crop: string | null,
): { pass: boolean; reason: string; required_fail: boolean } {
  const rows = conds.filter((c) => c.condition_type === 'STAGE');
  if (rows.length === 0) return { pass: true, reason: 'NO_STAGE_COND', required_fail: false };
  if (!stage) return { pass: true, reason: 'STAGE_UNKNOWN', required_fail: false }; // don't eliminate without ground truth
  const s = normalizeStageForDB(String(stage), crop).toLowerCase();
  // 2026-12-27 (2) — every STAGE row is checked; a failed required row decides, whatever the row order.
  let softFail: string | null = null;
  for (const r of rows) {
    const allowed = extractStages(r.value_json);
    if (allowed.length === 0) continue;
    const compatibility = stageCompatibility(s, allowed, crop);
    // FIX (2026-07-27): `crop_stage_graph` edges are ADJACENCY, not identity.
    const ok = compatibility.unknown ||
      compatibility.exact ||
      (r.is_required === true ? false : compatibility.family);
    if (!ok) {
      let failReason = `expected=[${allowed.join('|')}] got=${s}`;
      // FIX (2026-07-08): Honor DB SSOT — is_required=true STAGE mismatch
      // is a HARD elimination, not a soft penalty. See hypothesis_conditions.
      if (r.is_required === true) {
        if (compatibility.family) failReason += ' match=adjacent_only';
        return { pass: false, reason: failReason, required_fail: true };
      }
      // soft fail (is_required=false) — penalty later, unless a required row also fails
      if (softFail === null) softFail = failReason;
    }
  }
  if (softFail !== null) return { pass: false, reason: softFail, required_fail: false };
  return { pass: true, reason: 'STAGE_OK', required_fail: false };
}

function checkDasCondition(
  conds: ConditionRow[],
  das: number | null,
): { pass: boolean; reason: string; required_fail: boolean } {
  const rows = conds.filter((c) => c.condition_type === 'DAS_RANGE');
  if (rows.length === 0) return { pass: true, reason: 'NO_DAS_COND', required_fail: false };
  if (das == null || !Number.isFinite(das)) return { pass: true, reason: 'DAS_UNKNOWN', required_fail: false };
  for (const r of rows) {
    const v = r.value_json ?? {};
    const min = typeof v.min === 'number' ? v.min : null;
    const max = typeof v.max === 'number' ? v.max : null;
    const op = String(r.operator ?? 'BETWEEN').toUpperCase();
    let failReason: string | null = null;
    if (op === 'BETWEEN') {
      if (min != null && das < min) failReason = `das=${das}<min=${min}`;
      else if (max != null && das > max) failReason = `das=${das}>max=${max}`;
    } else if (op === 'GT') {
      if (min != null && das < min) failReason = `das=${das}<gt_min=${min}`;
    } else if (op === 'LT') {
      if (max != null && das > max) failReason = `das=${das}>lt_max=${max}`;
    }
    if (failReason) {
      // FIX (2026-07-08): Hard-eliminate on is_required=true DAS_RANGE fail.
      return { pass: false, reason: failReason, required_fail: r.is_required === true };
    }
  }
  return { pass: true, reason: 'DAS_OK', required_fail: false };
}

function extractStages(v: any): string[] {
  if (!v) return [];
  if (Array.isArray(v)) return v.map((x) => String(x).toLowerCase());
  if (Array.isArray(v?.stages)) return v.stages.map((x: any) => String(x).toLowerCase());
  if (Array.isArray(v?.allowed_stages)) return v.allowed_stages.map((x: any) => String(x).toLowerCase());
  if (typeof v === 'string') return [v.toLowerCase()];
  return [];
}

function isValueTruthy(v: any): boolean {
  if (v === true || v === 'true') return true;
  if (v === false || v === 'false') return false;
  if (v && typeof v === 'object' && 'value' in v) return isValueTruthy((v as any).value);
  return true; // for structured values (WEATHER/SOIL) treat as positive
}

export function normalizeObservationCode(code: unknown): NormalizedObservationCode | null {
  if (code == null) return null;
  const canonicalCode = String(code).trim();
  if (!canonicalCode) return null;
  return {
    canonicalCode,
    matchKey: canonicalCode.toLowerCase(),
  };
}

async function normalizeObservationSet(codes: string[], supabase?: any): Promise<ObservationSet> {
  const observations: string[] = [];
  const keys = new Set<string>();
  const canonicalByKey = new Map<string, string>();
  const canonicalMap = await buildCanonicalCodeMap(supabase, codes ?? []);
  for (const c of codes ?? []) {
    const norm = normalizeObservationCode(canonicalizeWithMap(c, canonicalMap));
    if (!norm || keys.has(norm.matchKey)) continue;
    keys.add(norm.matchKey);
    canonicalByKey.set(norm.matchKey, norm.canonicalCode);
    observations.push(norm.canonicalCode);
  }
  return { observations, keys, canonicalByKey };
}

interface ObservationConditionMatch {
  matched: boolean;
  matched_observations: string[];
  source: 'condition_key' | 'value_json' | 'condition_key_and_value_json';
}

function ObservationConditionMatcher(row: ConditionRow, observed: ObservationSet, conditionCanonical: CanonicalCodeMap): ObservationConditionMatch {
  const keyCodes = normalizeObservationCode(row.condition_key) ? [String(row.condition_key)] : [];
  const valueCodes = extractObservationCodesFromValueJson(row.value_json);
  const keyMatches = keyCodes
    .map((c) => normalizeObservationCode(canonicalizeWithMap(c, conditionCanonical)))
    .filter((x): x is NormalizedObservationCode => !!x && observed.keys.has(x.matchKey))
    .map((x) => observed.canonicalByKey.get(x.matchKey) ?? x.canonicalCode);
  const valueMatches = valueCodes
    .map((c) => normalizeObservationCode(canonicalizeWithMap(c, conditionCanonical)))
    .filter((x): x is NormalizedObservationCode => !!x && observed.keys.has(x.matchKey))
    .map((x) => observed.canonicalByKey.get(x.matchKey) ?? x.canonicalCode);
  const matched_observations = Array.from(new Set([...keyMatches, ...valueMatches]));
  const source = keyMatches.length > 0 && valueMatches.length > 0
    ? 'condition_key_and_value_json'
    : valueMatches.length > 0
      ? 'value_json'
      : 'condition_key';
  return { matched: matched_observations.length > 0, matched_observations, source };
}

async function buildCanonicalCodeMap(supabase: any, codes: ReadonlyArray<unknown>): Promise<CanonicalCodeMap> {
  const unique = Array.from(new Set((codes ?? []).map((c) => String(c ?? '').trim()).filter(Boolean)));
  if (unique.length === 0) return new Map();
  return await resolveObservationSymbolMap(supabase, unique);
}

function canonicalizeWithMap(code: unknown, canonical: CanonicalCodeMap): string {
  const raw = String(code ?? '').trim();
  for (const v of codeVariants(raw)) {
    const found = canonical.get(v);
    if (found) return found;
  }
  return raw;
}

function codeVariants(code: unknown): string[] {
  const raw = String(code ?? '').trim();
  if (!raw) return [];
  return Array.from(new Set([
    raw,
    raw.toLowerCase(),
    raw.toUpperCase(),
    raw.toLowerCase().replace(/[\s-]+/g, '_'),
  ]));
}

function resolveConditionObservationCodes(row: ConditionRow): string[] {
  const valueCodes = extractObservationCodesFromValueJson(row.value_json);
  if (valueCodes.length > 0) return Array.from(new Set(valueCodes.map((x) => String(x).trim()).filter(Boolean)));
  const key = normalizeObservationCode(row.condition_key);
  return key ? [key.canonicalCode] : [];
}

function extractObservationCodesFromValueJson(value: any): string[] {
  const out: string[] = [];
  const push = (v: any) => {
    const norm = normalizeObservationCode(v);
    if (norm) out.push(norm.canonicalCode);
  };
  const walk = (v: any, keyHint?: string) => {
    if (v == null || typeof v === 'boolean' || typeof v === 'number') return;
    if (typeof v === 'string') {
      const s = v.trim().toLowerCase();
      if ((keyHint && isObservationValueKey(keyHint)) || (s !== 'true' && s !== 'false')) push(v);
      return;
    }
    if (Array.isArray(v)) {
      if (keyHint && isObservationValueKey(keyHint)) {
        for (const item of v) push(item);
      } else {
        for (const item of v) {
          if (typeof item === 'string') push(item);
          else walk(item, keyHint);
        }
      }
      return;
    }
    if (typeof v === 'object') {
      for (const [k, child] of Object.entries(v)) {
        walk(child, isObservationValueKey(k) ? k : undefined);
      }
    }
  };
  walk(value);
  return Array.from(new Set(out));
}

function isObservationValueKey(key: string): boolean {
  const k = key.trim().toLowerCase();
  return k === 'code'
    || k === 'codes'
    || k === 'observation'
    || k === 'observations'
    || k === 'observation_code'
    || k === 'observation_codes'
    || k === 'reported_code'
    || k === 'reported_codes'
    || k === 'symptom'
    || k === 'symptoms';
}

function emitGraphDataGap(trace: string, observations: string[], reason: string): void {
  console.warn(
    `[GRAPH_DATA_GAP] trace=${trace} reason=${reason} missing_observation_to_hypothesis_edge=[${cap(observations).join(',')}]`,
  );
}

function emitEmptyHypToRule(trace: string, reason: string): void {
  console.log(`[HYP_TO_RULE] trace=${trace} hyp=[] candidate_rules=[] missing_edges=[] reason=${reason}`);
  console.log(`[RULE_RESULT] trace=${trace} winner=none reason=${reason}`);
}

function cap(arr: string[]): string[] {
  return arr.length <= 12 ? arr : [...arr.slice(0, 12), `+${arr.length - 12}`];
}

// TRACE

function emitObsToHyp(
  trace: string,
  input: GraphHypothesisInput,
  observations: string[],
  matched: string[],
  excluded: string[],
  blocked: string[],
): void {
  console.log(
    `[OBS_TO_HYP] trace=${trace} crop=${input.crop_code ?? '?'} stage=${input.growth_stage ?? '?'} das=${input.das ?? '?'} ` +
      `obs=[${cap(observations).join(',')}] matched=[${cap(matched).join(',')}] blocked=[${cap(blocked).join(',')}] excluded=[${cap(excluded).join(',')}]`,
  );
}
