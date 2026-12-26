/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CHANGE LOG (newest first)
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
 */

import { loadIOMAllowed } from './iom-gate.ts';
import { canonicalObsCode } from '../utils/canonical-code.ts';
import { resolveHypothesesFromObservations } from './observation-hypothesis-resolver.ts';
import { evaluateHypothesisGraph, checkApplicabilityConditions } from './hypothesis-graph-evaluator.ts';
import { resolveObservationSymbols } from './symbol-resolver.ts';
import { normalizeStageForDB } from '../utils/stage-normalizer.ts';
import { stagesEquivalent, isKnownStage } from '../runtime/stage-family-shim.ts';
import { loadPlantPartGate, cardPassesPlantPartGate } from './plant-part-gate.ts';
import { classifyEvidence } from '../runtime/evidence-classifier.ts';
import type { SessionSSOT } from '../runtime/session-ssot.ts';
import { evaluateHypothesisEnvironment, hasStructuredEnvironmentRows, landIdFromContext, loadLandEnvironment, withLandRegion } from './land-environment.ts';
import { getConfigNumber } from '../utils/db-ssot/system-config-cache.ts';


export interface HypothesisClarificationInput {
  supabase: any;
  intent_code?: string | null;
  crop_code?: string | null;
  crop_stage?: string | null;
  DAS?: number | null;
  land_context?: any;
  language?: string | null;
  max?: number;
  confirmed_observations?: ReadonlyArray<unknown>;
  // RC-1 (2026-07-26) — observations the perception layer grounded THIS turn
  perceived_observations?: ReadonlyArray<unknown>;
  // FIX 3 — observation keys that are already pending farmer confirmation
  pending_obs_keys?: ReadonlyArray<string>;
  trace_id?: string | null;
  /** R3b — canonical SessionSSOT (Layer 3 lock) as primary context source. */
  session_ssot?: SessionSSOT | null;
  // FIX D1 (2026-07-28) — per-request cultivation lane (e.g. 'direct_seeded',
  cultivation_method?: string | null;
  /** 2026-08-01 — canonical field-twin used by the generic applicability gate. */
  canonical_context?: any;
  /** Locked BiologicalState (fallback lane source when SSOT is null). */
  biological_state?: any;
  /** 2026-12-26 — signs the understanding step was not sure the farmer meant; when they are valid cards they are offered first. */
  confirm_first_observations?: ReadonlyArray<string>;
  /** 2026-12-26 — signs the farmer said are not present; never offered again and passed to the graph. */
  denied_observations?: ReadonlyArray<string>;
}



export interface HypothesisClarificationOption {
  observation_id: string;
  observation_code: string;
  observation_key: string;
  hypothesis_id: string;
  hypothesis_condition_id: string;
  display_text: string;
  label: string;
  value: string;
  confidence_weight: number;
  confidence_rank?: number;
  source: 'hypothesis_graph';
  /** Every hypothesis whose OBSERVATION conditions include this code. */
  hypothesis_ids?: string[];
  is_discriminator?: boolean;
  is_required?: boolean;
  aggregate_score?: number;
}

interface ConditionRow {
  id: string;
  hypothesis_id: string;
  condition_type: string;
  condition_key: string;
  operator: string;
  value_json: any;
  is_required: boolean;
  is_discriminator: boolean;
  weight: number | null;
}

export interface HypothesisClarificationResult {
  options: HypothesisClarificationOption[];
  source: 'hypothesis_graph';
  graph_gap?: string;
  candidate_hypotheses: number;
}

// Tunables sourced from `system_config` (DB is SSOT). Defaults are execution
interface ClarificationTunables {
  discriminator_bonus: number;
  required_bonus: number;
  nearest_expansion: number;
  collect_max: number;
  render_max: number;
  /** 1 = apply observation_master.applies_to_stages to cards; 0 (default) = do not. */
  stage_scope: number;
}

export async function readTunables(supabase: any, renderMaxFromCaller: number): Promise<ClarificationTunables> {
  const defaults: ClarificationTunables = {
    discriminator_bonus: 0.25,
    required_bonus: 0.15,
    nearest_expansion: 3,
    collect_max: 12,
    render_max: renderMaxFromCaller,
    stage_scope: 0,
  };
  try {
    // P3a hotfix (2026-07-22): system_config columns are `config_key`/`config_value`,
    const { data } = await supabase
      .from('system_config')
      .select('config_key, config_value')
      .in('config_key', [
        'clarification_discriminator_bonus',
        'clarification_required_bonus',
        'clarification_nearest_expansion',
        'clarification_collect_max',
        'clarification_render_max',
        'clarification_stage_scope',
      ]);
    for (const row of data ?? []) {
      const raw = typeof row.config_value === 'object' && row.config_value !== null
        ? (row.config_value as any).value ?? row.config_value
        : row.config_value;
      const v = Number(raw);
      if (!isFinite(v)) continue;
      if (row.config_key === 'clarification_discriminator_bonus') defaults.discriminator_bonus = v;
      else if (row.config_key === 'clarification_required_bonus') defaults.required_bonus = v;
      else if (row.config_key === 'clarification_nearest_expansion') defaults.nearest_expansion = Math.max(0, Math.floor(v));
      else if (row.config_key === 'clarification_collect_max') defaults.collect_max = Math.max(1, Math.floor(v));
      else if (row.config_key === 'clarification_render_max') defaults.render_max = Math.max(1, Math.floor(v));
      else if (row.config_key === 'clarification_stage_scope') defaults.stage_scope = v >= 1 ? 1 : 0;
    }
  } catch (e) {
    console.warn(`[HYP_CLARIFICATION] tunable load failed, using defaults: ${e instanceof Error ? e.message : String(e)}`);
  }
  return defaults;
}

export async function buildHypothesisClarificationOptions(
  input: HypothesisClarificationInput,
): Promise<HypothesisClarificationResult> {
  const trace = input.trace_id ?? `hyp_clar_${Date.now()}`;
  // R3b — SessionSSOT is the primary context source; explicit fields win only
  // when the caller passed them; land_context remains the last fallback.
  const _ssot = (input as any).session_ssot ?? null;
  const crop = String(input.crop_code || _ssot?.crop_code || input.land_context?.current_crop || '').trim();
  const stage = input.crop_stage ?? _ssot?.growth_stage ?? input.land_context?.growth_stage ?? null;
  const das = input.DAS ?? _ssot?.days_since_sowing ?? input.land_context?.days_since_sowing ?? null;
  const lang = String(input.language || _ssot?.language || 'en').toLowerCase();
  // 2026-08-01 — explicit lane precedence chain (NO module-scope state).
  const cultivationMethod =
    (input as any).cultivation_method
    ?? (input as any).canonical_context?.cultivation_method
    ?? (_ssot as any)?.cultivation_method
    ?? (input as any).biological_state?.cultivation_method
    ?? null;

  // 2026-12-13 — the locked stage's own confidence goes to the graph, so an estimated stage is a soft gate.
  const _stageConfRaw = (input as any).biological_state?.predicted_stage_confidence
    ?? (input as any).canonical_context?.biological_state?.predicted_stage_confidence
    ?? input.land_context?.biological_state?.predicted_stage_confidence;
  const predictedStageConfidence = typeof _stageConfRaw === 'number' ? _stageConfRaw : undefined;

  const _gateContext = {
    ...((input as any).canonical_context ?? {}),
    cultivation_method: cultivationMethod,
  };
  // 2026-12-16 — the land whose weather and soil the WEATHER / SOIL rows are checked against.
  const envLandId = landIdFromContext((input as any).canonical_context, input.land_context, _ssot);
  const envGraphContext = envLandId ? { land_id: envLandId } : undefined;

  if (!cultivationMethod) {
    console.warn(
      `[CLARIFICATION_LANE_MISSING] trace=${trace} crop=${crop} stage=${stage} das=${das} ` +
      `has_explicit=${(input as any).cultivation_method != null} ` +
      `has_ctx=${!!(input as any).canonical_context} has_ssot=${!!_ssot} ` +
      `has_bio=${!!(input as any).biological_state} — APPLICABILITY GATE WILL NOT ENFORCE`,
    );
  } else {
    console.warn(
      `[HYP_CLARIFICATION_LANE] trace=${trace} crop=${crop} stage=${stage} das=${das} ` +
      `cultivation=${cultivationMethod} source=explicit_arg`,
    );
  }

  const renderMaxIn = input.max ?? 4;
  const tun = await readTunables(input.supabase, renderMaxIn);
  const renderMax = tun.render_max;
  const collectMax = Math.max(tun.collect_max, renderMax);

  const confirmedEvidence = classifyEvidence((input.confirmed_observations ?? []).map((o) => String(o ?? '')));
  const confirmedResolved = await resolveObservationSymbols(input.supabase, confirmedEvidence.real_codes);
  const confirmedCodes = confirmedResolved
    .map((r) => r.canonical_observation_code)
    .filter((x): x is string => !!x);

  // RC-1 (2026-07-26) — IOM IS A WEIGHT, NEVER A FILTER.
  const perceivedIn = Array.isArray((input as any).perceived_observations)
    ? ((input as any).perceived_observations as unknown[])
    : [];
  const groundedCodes = Array.from(
    new Set([...confirmedCodes, ...perceivedIn.map((c) => canonicalObsCode(c))].filter(Boolean)),
  );

  let iomSeedCount = 0;
  let iomCodes: string[] = [];
  if (input.intent_code) {
    const iom = await loadIOMAllowed(
      input.supabase,
      input.intent_code,
      crop || 'all',
      stage,
      typeof das === 'number' ? das : null,
    );
    iomCodes = iom.allowedRanked.map((r) => canonicalObsCode(r.observation_code)).filter(Boolean);
    iomSeedCount = iomCodes.length;
  }

  const seedCodes = Array.from(new Set([...groundedCodes, ...iomCodes]));

  console.log(
    `[IOM_WEIGHT] trace=${trace} grounded=${groundedCodes.length} iom=${iomSeedCount} ` +
      `union=${seedCodes.length} dropped=0`,
  );
  if (seedCodes.length < groundedCodes.length) {
    console.error(
      `[IOM_OBS_SUPPRESSION] trace=${trace} grounded=${groundedCodes.length} ` +
        `post_gate=${seedCodes.length} — grounded observations must never be removed`,
    );
  }


  const seedResolved = await resolveObservationSymbols(input.supabase, seedCodes);
  const graphSeeds = seedResolved
    .map((r) => r.canonical_observation_code)
    .filter((x): x is string => !!x);

  if (graphSeeds.length === 0) {
    console.warn(`[HYP_CLARIFICATION] trace=${trace} graph_gap=NO_DISCOVERY_SEEDS intent=${input.intent_code ?? '?'} crop=${crop || '?'}`);
    return { options: [], source: 'hypothesis_graph', graph_gap: 'NO_DISCOVERY_SEEDS', candidate_hypotheses: 0 };
  }

  const resolver = await resolveHypothesesFromObservations({
    supabase: input.supabase,
    observations: graphSeeds,
    crop_context: { crop_code: crop || null, crop_group: crop || null, growth_stage: stage, das: typeof das === 'number' ? das : null },
    predicted_stage_confidence: predictedStageConfidence,
    trace_id: trace,
    ...(envGraphContext ? { canonical_context: envGraphContext } : {}),
    ...(Array.isArray(input.denied_observations) && input.denied_observations.length > 0
      ? { denied_observations: input.denied_observations } : {}),
  });

  // Patch C — union matched + nearest hypotheses so competing lineage survives.
  const matchedIds = resolver.hypotheses.map((h) => h.hypothesis_id);
  // DEFECT C (2026-08-01) — the "nearest" pool exists to recover hypotheses
  // eliminated for INCOMPLETE EVIDENCE only. Candidates eliminated by a
  // DB-backed contradiction must never be resurrected into farmer cards.
  const CONTRADICTION_PREFIXES = [
    'APPLICABILITY_MISMATCH',
    'IMPOSSIBLE_CROP',
    'REQUIRED_STAGE_FAILED',
    'REQUIRED_DAS_FAILED',
    'RULE_SCOPE_INCOHERENT',
    'ENV_RULED_OUT',
  ];
  const _nearestAll = resolver.nearest_hypotheses;
  const _nearestKept = _nearestAll.filter((h) => {
    const reason = String((h as any).eliminated_reason ?? '').toUpperCase();
    if (!reason) return true;
    return !CONTRADICTION_PREFIXES.some((p) => reason.startsWith(p));
  });
  console.log(
    `[HYP_CLARIFICATION_NEAREST_FILTER] trace=${trace} nearest_in=${_nearestAll.length} ` +
    `nearest_out=${_nearestKept.length} dropped_contradictions=${_nearestAll.length - _nearestKept.length}`,
  );
  const nearestIds = _nearestKept
    .map((h) => h.hypothesis_id)
    .slice(0, tun.nearest_expansion);
  let hypothesisIds = Array.from(new Set([...matchedIds, ...nearestIds]));

  // When confirmed evidence is absent AND the observation→hypothesis resolver
  // returned nothing, run the wider graph evaluator over all IOM seeds.
  if (hypothesisIds.length === 0 && seedCodes.length > 0) {
    const graphOut = await evaluateHypothesisGraph({
      crop_code: crop || null,
      crop_group: crop || null,
      growth_stage: stage,
      das: typeof das === 'number' ? das : null,
      observation_codes: graphSeeds,
      supabase: input.supabase,
      trace_id: `${trace}_seed_graph`,
      // FIX D1 — lane-aware stage gating downstream
      cultivation_method: cultivationMethod,
      ...(predictedStageConfidence !== undefined ? { predicted_stage_confidence: predictedStageConfidence } : {}),
      ...(envGraphContext ? { canonical_context: envGraphContext } : {}),
    } as any);
    hypothesisIds = Array.from(new Set(graphOut.candidates.map((c) => c.hypothesis_id)));
  }

  // Step 4 (2026-07-26) — STAGE-SCOPED DIFFERENTIAL RECOVERY.
  if (hypothesisIds.length === 0 && crop && stage) {
    try {
      const stageKey = canonicalObsCode(normalizeStageForDB(stage, crop, cultivationMethod) || stage);
      const { data: stageRows } = await input.supabase
        .from('hypothesis_conditions')
        .select('hypothesis_id, condition_type, value_json')
        .eq('condition_type', 'STAGE')
        .limit(4000);
      const validAtStage = new Set<string>();
      for (const r of stageRows ?? []) {
        const raw = (r as any).value_json;
        const list = Array.isArray(raw) ? raw : Array.isArray(raw?.value) ? raw.value : [raw?.value ?? raw];
        const hit = list.some((v: unknown) => {
          const k = canonicalObsCode(v);
          return !!k && (k === stageKey || stagesEquivalent(k, stageKey, crop || null, cultivationMethod));
        });
        if (hit) validAtStage.add(String((r as any).hypothesis_id));
      }
      if (validAtStage.size > 0) {
        const { data: masters } = await input.supabase
          .from('hypothesis_master')
          .select('hypothesis_id, crop_group')
          .eq('is_active', true)
          .in('hypothesis_id', Array.from(validAtStage).slice(0, 500));
        const cropKey = canonicalObsCode(crop);
        hypothesisIds = (masters ?? [])
          .filter((m: any) => {
            const g = canonicalObsCode(m.crop_group);
            return !g || g === cropKey || g === 'all';
          })
          .map((m: any) => String(m.hypothesis_id));
      }
      console.log(
        `[STAGE_DIFFERENTIAL_RECOVERY] trace=${trace} crop=${crop} stage=${stageKey} ` +
          `stage_valid=${validAtStage.size} recovered=${hypothesisIds.length}`,
      );
    } catch (e) {
      console.warn(
        `[STAGE_DIFFERENTIAL_RECOVERY] trace=${trace} failed: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }


  if (hypothesisIds.length === 0) {
    console.warn(
      `[HYP_CLARIFICATION] trace=${trace} graph_gap=NO_STAGE_VALID_HYPOTHESES ` +
      `intent=${input.intent_code ?? '?'} crop=${crop || '?'} stage=${stage ?? '?'} das=${das ?? '?'}`,
    );
    return { options: [], source: 'hypothesis_graph', graph_gap: 'NO_STAGE_VALID_HYPOTHESES', candidate_hypotheses: 0 };
  }

  const conditionsAll = await loadConditions(input.supabase, hypothesisIds);

  // 2026-08-01 — GENERIC APPLICABILITY GATE at the clarification surface.
  // Same DB-driven gate the main graph runs; reuses the rows already in memory.
  const condsByHyp = new Map<string, ConditionRow[]>();
  for (const c of conditionsAll) {
    const k = String(c.hypothesis_id);
    const arr = condsByHyp.get(k);
    if (arr) arr.push(c); else condsByHyp.set(k, [c]);
  }
  // 2026-12-26 — the land's region for REGION rows, so a card is not built for a cause outside its region.
  const _gateContextWithRegion = await withLandRegion(input.supabase, _gateContext, conditionsAll as any, envLandId);
  const _hypIdsBeforeGate = hypothesisIds.slice();
  const survivingHypothesisIds: string[] = [];
  for (const hypId of hypothesisIds) {
    const hypConditions = condsByHyp.get(hypId) ?? [];
    const _appGate = checkApplicabilityConditions(hypConditions as any, _gateContextWithRegion);
    if (_appGate.eliminated) {
      console.warn(
        `[HYP_CLARIFICATION_APPLICABILITY_ELIMINATED] hypothesis=${hypId} ` +
        `reason=${_appGate.reasonTag ?? 'applicability_mismatch'} ` +
        `dimension=${_appGate.dimension} ` +
        `expected=[${(_appGate.expected ?? []).join('|')}] got=${_appGate.got} ` +
        `trace=${trace}`,
      );
      continue;
    }
    survivingHypothesisIds.push(hypId);
  }
  hypothesisIds = survivingHypothesisIds;

  console.warn(
    `[HYP_CLARIFICATION_APPLICABILITY_SUMMARY] trace=${trace} ` +
    `cultivation=${cultivationMethod ?? 'null'} in=${_hypIdsBeforeGate.length} ` +
    `out=${survivingHypothesisIds.length} ` +
    `eliminated=${_hypIdsBeforeGate.length - survivingHypothesisIds.length} ` +
    `enforced=${cultivationMethod ? 'true' : 'false'}`,
  );



  // 2026-12-16 — LAND WEATHER / SOIL (structured rows only; missing data never blocks).
  const envShiftByHyp = new Map<string, number>();
  if (hypothesisIds.length > 0 && hasStructuredEnvironmentRows(hypothesisIds.flatMap((h) => condsByHyp.get(h) ?? []))) {
    const landEnv = await loadLandEnvironment(input.supabase, envLandId);
    const rankWeight = getConfigNumber('hypothesis_environment_rank_weight', 0.05);
    const rankCap = getConfigNumber('hypothesis_environment_rank_cap', 0.15);
    const envKept: string[] = [];
    for (const hypId of hypothesisIds) {
      const env = evaluateHypothesisEnvironment(condsByHyp.get(hypId) ?? [], landEnv);
      if (env?.ruled_out) {
        console.warn(`[HYP_CLARIFICATION_ENV_RULED_OUT] hypothesis=${hypId} reason=${env.ruled_out} trace=${trace}`);
        continue;
      }
      if (env && (env.passed > 0 || env.failed > 0)) {
        envShiftByHyp.set(hypId, Math.max(-rankCap, Math.min(rankCap, rankWeight * (env.passed - env.failed))));
      }
      envKept.push(hypId);
    }
    console.log(
      `[HYP_CLARIFICATION_ENV_SUMMARY] trace=${trace} land=${envLandId ?? 'none'} loaded=${!!landEnv} ` +
      `in=${hypothesisIds.length} out=${envKept.length} ranked=${envShiftByHyp.size}`,
    );
    hypothesisIds = envKept;
  }

  if (hypothesisIds.length === 0) {
    console.warn(
      `[HYP_CLARIFICATION] trace=${trace} graph_gap=NO_APPLICABLE_HYPOTHESES ` +
      `intent=${input.intent_code ?? '?'} crop=${crop || '?'} stage=${stage ?? '?'} ` +
      `cultivation=${cultivationMethod ?? 'null'}`,
    );
    return { options: [], source: 'hypothesis_graph', graph_gap: 'NO_APPLICABLE_HYPOTHESES', candidate_hypotheses: 0 };
  }

  const conditions = conditionsAll.filter((c) => hypothesisIds.includes(String(c.hypothesis_id)));
  const observationConditions = conditions.filter((c) => c.condition_type === 'OBSERVATION');
  const optionEdges: Array<{ code: string; condition: ConditionRow }> = [];
  const confirmedSet = new Set(confirmedCodes.map((c) => c.toLowerCase()));

  // FIX 3 — exclude keys already pending farmer confirmation from a prior
  const pendingObs: string[] = Array.isArray(input.pending_obs_keys)
    ? input.pending_obs_keys.map((k) => String(k || '').toLowerCase()).filter(Boolean)
    : [];
  for (const k of pendingObs) confirmedSet.add(k);

  for (const condition of observationConditions) {
    for (const code of extractObservationCodes(condition)) {
      if (!code || confirmedSet.has(code.toLowerCase())) continue;
      optionEdges.push({ code, condition });
    }
  }

  console.log(
    `[HYP_CLARIFICATION][FILTER] trace=${trace} removed_confirmed=${confirmedCodes.length} ` +
    `removed_pending=${pendingObs.length} eligible_edges=${optionEdges.length}`,
  );


  // Patch A — preserve hypothesis lineage: group edges per code, keep ALL
  // contributing hypotheses, compute an aggregate information-gain score.
  interface CodeBucket {
    code: string;
    edges: Array<{ condition: ConditionRow }>;
    hypothesis_ids: Set<string>;
    max_weight: number;
    is_discriminator: boolean;
    is_required: boolean;
    top_condition: ConditionRow;
    aggregate_score: number;
  }
  const buckets = new Map<string, CodeBucket>();
  for (const edge of optionEdges) {
    const key = edge.code.toLowerCase();
    const w = Number(edge.condition.weight ?? 0);
    let b = buckets.get(key);
    if (!b) {
      b = {
        code: edge.code,
        edges: [],
        hypothesis_ids: new Set<string>(),
        max_weight: w,
        is_discriminator: !!edge.condition.is_discriminator,
        is_required: !!edge.condition.is_required,
        top_condition: edge.condition,
        aggregate_score: 0,
      };
      buckets.set(key, b);
    }
    b.edges.push({ condition: edge.condition });
    b.hypothesis_ids.add(edge.condition.hypothesis_id);
    if (w > b.max_weight) { b.max_weight = w; b.top_condition = edge.condition; }
    if (edge.condition.is_discriminator) b.is_discriminator = true;
    if (edge.condition.is_required) b.is_required = true;
  }
  for (const b of buckets.values()) {
    // 2026-12-16 — the best land weather / soil shift among the causes this sign belongs to (0 when none).
    const envShifts = Array.from(b.hypothesis_ids).map((h) => envShiftByHyp.get(String(h))).filter((x): x is number => typeof x === 'number');
    b.aggregate_score =
      b.max_weight +
      (b.is_discriminator ? tun.discriminator_bonus : 0) +
      (b.is_required ? tun.required_bonus : 0) +
      (envShifts.length > 0 ? Math.max(...envShifts) : 0);
  }

  const edgesPreDedup = optionEdges.length;
  const edgesPostDedup = buckets.size;

  // Global rank by aggregate score, then cap the collect window.
  // 2026-12-26 — a sign the farmer may have meant (understanding step not sure) is the first thing to ask;
  // a sign the farmer already denied is not asked again.
  const _confirmFirst = new Set((input.confirm_first_observations ?? []).map((c) => String(c ?? '').trim().toLowerCase()).filter(Boolean));
  const _deniedCards = new Set((input.denied_observations ?? []).map((c) => String(c ?? '').trim().toLowerCase()).filter(Boolean));
  const _confirmRank = (b: CodeBucket): number => (_confirmFirst.has(b.code.toLowerCase()) ? 0 : 1);
  const rankedBuckets = Array.from(buckets.values())
    .filter((b) => !_deniedCards.has(b.code.toLowerCase()))
    .sort((a, b) => (_confirmRank(a) - _confirmRank(b)) || (b.aggregate_score - a.aggregate_score))
    .slice(0, collectMax);

  const masterRows = await loadObservationMaster(input.supabase, rankedBuckets.map((b) => b.code));
  const plantPartGate = await loadPlantPartGate(input.supabase, crop, cultivationMethod, trace);
  const labels = await loadTranslations(input.supabase, Array.from(masterRows.keys()), lang);

  // Patch B — round-robin diversification across candidate hypotheses.
  const hypothesisFor = (b: CodeBucket): string => {
    // Prefer the intersection with the resolved candidate hypothesis set
    // (matched ∪ nearest), then fall back to the top-weight condition.
    for (const hid of b.hypothesis_ids) {
      if (hypothesisIds.includes(hid)) return hid;
    }
    return b.top_condition.hypothesis_id;
  };

  // T5 — NON-PEST-FIRST ORDERING ON A FRESH QUERY (DB-CONFIG DRIVEN)
  let groupRankByHypothesis = new Map<string, number>();
  try {
    const { getConfigJson } = await import('../utils/db-ssot/system-config-cache.ts');
    const priority = getConfigJson<{ order?: string[] }>('clarification_group_priority', {}).order ?? [];
    if (confirmedCodes.length === 0 && priority.length > 0 && hypothesisIds.length > 1) {
      const { data: hmRows } = await input.supabase
        .from('hypothesis_master')
        .select('hypothesis_id, canonical_group')
        .in('hypothesis_id', hypothesisIds);
      const rankOf = (g: string | null) => {
        const idx = priority.findIndex((p) => String(p).toLowerCase() === String(g ?? '').toLowerCase());
        return idx === -1 ? priority.length : idx;
      };
      groupRankByHypothesis = new Map(
        (hmRows ?? []).map((r: any) => [String(r.hypothesis_id), rankOf(r.canonical_group)]),
      );
      console.log(
        `[CLARIFICATION_GROUP_PRIORITY] trace=${trace} source=system_config groups=${priority.length} ` +
        `ranked_hypotheses=${groupRankByHypothesis.size}`,
      );
    }
  } catch (e) {
    console.warn(`[CLARIFICATION_GROUP_PRIORITY_SKIP] trace=${trace} err=${(e as Error).message}`);
  }

  const remaining = rankedBuckets.slice();
  if (groupRankByHypothesis.size > 0) {
    const rankFor = (b: CodeBucket) => {
      let best = Number.MAX_SAFE_INTEGER;
      for (const hid of b.hypothesis_ids) {
        const r = groupRankByHypothesis.get(hid);
        if (typeof r === 'number' && r < best) best = r;
      }
      return best;
    };
    remaining.sort((a, b) => (_confirmRank(a) - _confirmRank(b)) || (rankFor(a) - rankFor(b)) || (b.aggregate_score - a.aggregate_score));
  }
  const emittedHypotheses = new Set<string>();
  const options: HypothesisClarificationOption[] = [];
  const optionsByHypothesis: Record<string, number> = {};
  const labelSources: string[] = [];
  // Track D (2026-07-27) — one card must never carry two identical labels.
  const emittedLabels = new Map<string, string>(); // normalized label → owning code

  const emitBucket = (b: CodeBucket, primary: string) => {
    const master = masterRows.get(b.code.toLowerCase());
    if (!master) return false;
    // 2026-12-11 — STAGE SCOPE (observation_master.applies_to_stages, stage names from
    // crop_stage_master). Applied only when system_config.clarification_stage_scope is 1
    // and the current stage and at least one scoped stage are stages of this crop;
    // missing data never removes a card.
    if (tun.stage_scope === 1) {
      const outOfScope = observationStageScopeDrop(master.applies_to_stages, stage, crop, cultivationMethod);
      if (outOfScope) {
        console.log(
          `[OBS_STAGE_SCOPE_DROPPED] trace=${trace} code=${master.observation_code} crop=${crop} ` +
          `stage=${String(stage).trim().toLowerCase()} applies_to=[${outOfScope.join(',')}]`,
        );
        return false;
      }
    }
    // 2026-12-22 — PLANT-PART GATE (see decision/plant-part-gate.ts). Off or unknown keeps the card.
    if (!cardPassesPlantPartGate(plantPartGate, master, stage, typeof das === 'number' ? das : null, 'graph', trace)) return false;
    // Farmer-visible label MUST come from a DB text source. Order:
    const tr = labels.get(master.observation_code.toLowerCase());
    const label = (tr?.text || master.description || '').trim();
    if (!label) {
      console.warn(
        `[OBS_LABEL_MISSING] trace=${trace} code=${master.observation_code} lang=${lang} ` +
        `reason=no_translation_no_description → option dropped`,
      );
      return false;
    }
    const labelKey = label.replace(/\s+/g, ' ').trim().toLowerCase();
    const owner = emittedLabels.get(labelKey);
    if (owner) {
      console.warn(
        `[CLARIFICATION_LABEL_COLLISION] trace=${trace} lang=${lang} label="${label}" ` +
        `duplicate_code=${master.observation_code} kept_code=${owner} → option dropped`,
      );
      return false;
    }
    emittedLabels.set(labelKey, master.observation_code);
    labelSources.push(`${master.observation_code}:${tr?.source ?? 'description'}`);

    options.push({
      observation_id: master.observation_code,
      observation_code: master.observation_code,
      observation_key: master.observation_code,
      hypothesis_id: primary,
      hypothesis_condition_id: b.top_condition.id,
      display_text: label,
      label,
      value: master.observation_code,
      confidence_weight: b.max_weight || 0.5,
      source: 'hypothesis_graph',
      hypothesis_ids: Array.from(b.hypothesis_ids),
      is_discriminator: b.is_discriminator,
      is_required: b.is_required,
      aggregate_score: b.aggregate_score,
    });
    optionsByHypothesis[primary] = (optionsByHypothesis[primary] ?? 0) + 1;
    return true;
  };


  // Pass 1: one per uncovered hypothesis, in rank order.
  for (let i = 0; i < remaining.length && options.length < Math.max(renderMax, hypothesisIds.length); ) {
    const b = remaining[i];
    const primary = hypothesisFor(b);
    if (emittedHypotheses.has(primary)) { i++; continue; }
    if (emitBucket(b, primary)) {
      emittedHypotheses.add(primary);
      remaining.splice(i, 1);
    } else {
      remaining.splice(i, 1);
    }
    if (options.length >= renderMax && emittedHypotheses.size >= hypothesisIds.length) break;
  }
  // Pass 2: fill remaining renderMax slots from top of the ranked list.
  for (const b of remaining) {
    if (options.length >= renderMax) break;
    const primary = hypothesisFor(b);
    emitBucket(b, primary);
  }

  // S3 — diversification invariant: when >1 candidate hypothesis survives the
  const distinctEmitted = Object.keys(optionsByHypothesis).length;
  if (hypothesisIds.length > 1 && options.length > 1 && distinctEmitted < 2) {
    console.warn(
      `[CLARIFICATION_DIVERSITY_VIOLATION] trace=${trace} candidate_hypotheses=${hypothesisIds.length} ` +
      `emitted_hypotheses=${distinctEmitted} options=${options.length} ` +
      `reason=options_do_not_discriminate keys=[${options.map((o) => o.observation_code).join(',')}]`,
    );
  }

  // Track B step 4 (2026-07-27) — a candidate hypothesis that contributed no
  // UI-eligible option can never be confirmed or ruled out in the field.
  const undiscriminable = hypothesisIds.filter((h) => !optionsByHypothesis[h]);
  if (undiscriminable.length > 0) {
    console.warn(
      `[HYPOTHESIS_UNDISCRIMINABLE] trace=${trace} crop=${crop || '?'} ` +
      `count=${undiscriminable.length}/${hypothesisIds.length} ids=[${undiscriminable.join(',')}] ` +
      `reason=no_farmer_observable_discriminator`,
    );
  }



  // Patch E — structured trace.
  console.log(
    `[HYP_CLARIFICATION] trace=${trace} source=hypothesis_graph intent=${input.intent_code ?? '?'} ` +
    `crop=${crop || '?'} stage=${stage ?? '?'} das=${das ?? '?'} ` +
    `real_observations=${confirmedEvidence.real_symptom_count} ignored_context_symbols=${confirmedEvidence.ignored_metadata_count} ` +
    `iom_seeds=${iomSeedCount} graph_seeds=${graphSeeds.length} ` +
    `hypotheses_matched=${matchedIds.length} hypotheses_nearest=${nearestIds.length} hypotheses_used=${hypothesisIds.length} ` +
    `edges_pre_dedup=${edgesPreDedup} edges_post_dedup=${edgesPostDedup} codes_ranked=${rankedBuckets.length} ` +
    `collect_max=${collectMax} render_max=${renderMax} options=${options.length} ` +
    `diversity=${distinctEmitted}/${hypothesisIds.length} ` +
    `options_by_hypothesis=${JSON.stringify(optionsByHypothesis)} ` +
    `keys=[${options.map((o) => o.observation_code).join(',')}]`,
  );

  console.log(`[OBS_LABEL_SOURCE] trace=${trace} lang=${lang} [${labelSources.join(',')}]`);

  // Repeat-loop invariant: the option set MUST NOT be a subset of the keys the
  if (pendingObs.length > 0 && options.length > 0) {
    const pendingSet = new Set(pendingObs);
    const allRepeat = options.every((o) => pendingSet.has(o.observation_code.toLowerCase()));
    if (allRepeat) {
      console.error(
        `[CLARIFICATION_REPEAT_VIOLATION] trace=${trace} pending=${pendingObs.length} ` +
        `emitted=${options.length} keys=[${options.map((o) => o.observation_code).join(',')}] ` +
        `reason=option_set_identical_to_previous_turn`,
      );
    }
  }

  // Photo option is appended last on every clarification card (DB-sourced text).
  // 2026-12-26 (2) — the farmer who sees none of the offered signs needs a card to say so. It is offered only
  // when the farmer has already given a sign, because the answer then rests on that sign.
  const optionsWithNone = confirmedEvidence.real_codes.length > 0
    ? await withNoneOption(input.supabase, lang, options)
    : options;
  const optionsWithPhoto = await withPhotoOption(input.supabase, lang, optionsWithNone);

  return {
    options: optionsWithPhoto as HypothesisClarificationOption[],
    source: 'hypothesis_graph',
    candidate_hypotheses: hypothesisIds.length,
  };
}


async function loadConditions(supabase: any, hypIds: string[]): Promise<ConditionRow[]> {
  if (hypIds.length === 0) return [];
  const { data, error } = await supabase
    .from('hypothesis_conditions')
    .select('id, hypothesis_id, condition_type, condition_key, operator, value_json, is_required, is_discriminator, weight')
    .eq('is_quarantined', false)
    .in('hypothesis_id', hypIds);
  if (error) {
    console.warn(`[HYP_CLARIFICATION] condition load failed: ${error.message}`);
    return [];
  }
  return (data ?? []) as ConditionRow[];
}

async function loadObservationMaster(
  supabase: any,
  codes: string[],
): Promise<Map<string, { observation_code: string; description: string | null; applies_to_stages: string[]; visible_plant_part: string | null }>> {
  const out = new Map<string, { observation_code: string; description: string | null; applies_to_stages: string[]; visible_plant_part: string | null }>();
  const variants = Array.from(new Set(codes.flatMap((c) => [c, c.toLowerCase(), c.toUpperCase()]).filter(Boolean)));
  if (variants.length === 0) return out;
  const { data, error } = await supabase
    .from('observation_master')
    .select('observation_code, description, is_active, is_farmer_observable, can_generate_question, applies_to_stages, visible_plant_part')
    .in('observation_code', variants);
  if (error) {
    console.warn(`[HYP_CLARIFICATION] observation_master load failed: ${error.message}`);
    return out;
  }
  for (const row of data ?? []) {
    if (row.is_active === false) continue;
    if (row.is_farmer_observable === false) continue;
    if ('can_generate_question' in row && row.can_generate_question !== true) continue;
    out.set(String(row.observation_code).toLowerCase(), {
      observation_code: row.observation_code,
      description: row.description ?? null,
      applies_to_stages: Array.isArray(row.applies_to_stages) ? row.applies_to_stages.map((x: unknown) => String(x ?? '')).filter(Boolean) : [],
      visible_plant_part: row.visible_plant_part ?? null,
    });
  }
  return out;
}

async function loadTranslations(
  supabase: any,
  codes: string[],
  lang: string,
): Promise<Map<string, { text: string; source: string }>> {
  const out = new Map<string, { text: string; source: string }>();
  if (codes.length === 0) return out;
  // Case-insensitive lookup: observation_translations may store either casing.
  const variants = Array.from(
    new Set(codes.flatMap((c) => [c, c.toLowerCase(), c.toUpperCase()]).filter(Boolean)),
  );
  const { data, error } = await supabase
    .from('observation_translations')
    .select('observation_code, display_text, description_text, language_code')
    .in('observation_code', variants)
    .in('language_code', Array.from(new Set([lang, 'en'])));
  if (error) {
    console.warn(`[HYP_CLARIFICATION] translation load failed: ${error.message}`);
    return out;
  }
  const fallback = new Map<string, { text: string; source: string }>();
  for (const row of data ?? []) {
    const key = String(row.observation_code).toLowerCase();
    const text = String(row.display_text || row.description_text || '').trim();
    if (!text) continue;
    if (row.language_code === lang) out.set(key, { text, source: `translation_${lang}` });
    else if (row.language_code === 'en') fallback.set(key, { text, source: 'translation_en' });
  }
  for (const [k, v] of fallback) if (!out.has(k)) out.set(k, v);
  return out;
}

// PHOTO OPTION (DB-sourced).
export const PHOTO_OPTION_KEY = 'photo_upload';

export async function buildPhotoOption(
  supabase: any,
  lang: string,
): Promise<HypothesisClarificationOption | null> {
  try {
    const { data } = await supabase
      .from('system_config')
      .select('config_key, config_value')
      .in('config_key', [`clarification_photo_option_${lang}`, 'clarification_photo_option_en']);
    const byKey = new Map<string, any>();
    for (const r of data ?? []) byKey.set(String(r.config_key), r.config_value);
    const raw =
      byKey.get(`clarification_photo_option_${lang}`) ??
      byKey.get('clarification_photo_option_en') ??
      null;
    const label = typeof raw === 'object' && raw !== null ? String(raw.value ?? '') : String(raw ?? '');
    if (!label.trim()) {
      console.warn(
        `[PHOTO_OPTION_MISSING] system_config clarification_photo_option_${lang} / _en not seeded — photo option skipped`,
      );
      return null;
    }
    return {
      observation_id: PHOTO_OPTION_KEY,
      observation_code: PHOTO_OPTION_KEY,
      observation_key: PHOTO_OPTION_KEY,
      hypothesis_id: 'N/A',
      hypothesis_condition_id: 'N/A',
      display_text: label.trim(),
      label: label.trim(),
      value: PHOTO_OPTION_KEY,
      confidence_weight: 0,
      source: 'hypothesis_graph',
      hypothesis_ids: [],
      is_discriminator: false,
      is_required: false,
      aggregate_score: 0,
    };
  } catch (e) {
    console.warn(`[PHOTO_OPTION_SKIP] ${(e as Error).message}`);
    return null;
  }
}

/** Appends the photo option to a list (idempotent, always last). */
export async function withPhotoOption<T extends { observation_key?: string }>(
  supabase: any,
  lang: string,
  options: T[],
): Promise<T[]> {
  if (!Array.isArray(options) || options.length === 0) return options;
  if (options.some((o) => String(o?.observation_key || '').toLowerCase() === PHOTO_OPTION_KEY)) {
    return options;
  }
  const photo = await buildPhotoOption(supabase, lang);
  return photo ? [...options, photo as unknown as T] : options;
}


// "NONE OF THESE" OPTION (DB-sourced, same pattern as the photo option).
export const NONE_OPTION_KEY = 'none_of_these';

/** True for a card that is not a sign (photo, none of these): it is never stored as an asked or seen sign. */
export function isNonSignOptionKey(key: unknown): boolean {
  const k = String(key ?? '').trim().toLowerCase();
  return k === PHOTO_OPTION_KEY || k === NONE_OPTION_KEY;
}

export async function buildNoneOption(
  supabase: any,
  lang: string,
): Promise<HypothesisClarificationOption | null> {
  try {
    const { data } = await supabase
      .from('system_config')
      .select('config_key, config_value')
      .in('config_key', [`clarification_none_option_${lang}`, 'clarification_none_option_en']);
    const byKey = new Map<string, any>();
    for (const r of data ?? []) byKey.set(String(r.config_key), r.config_value);
    const raw =
      byKey.get(`clarification_none_option_${lang}`) ??
      byKey.get('clarification_none_option_en') ??
      null;
    const label = typeof raw === 'object' && raw !== null ? String(raw.value ?? '') : String(raw ?? '');
    if (!label.trim()) {
      console.warn(
        `[NONE_OPTION_MISSING] system_config clarification_none_option_${lang} / _en not seeded — "none of these" card skipped`,
      );
      return null;
    }
    return {
      observation_id: NONE_OPTION_KEY,
      observation_code: NONE_OPTION_KEY,
      observation_key: NONE_OPTION_KEY,
      hypothesis_id: 'N/A',
      hypothesis_condition_id: 'N/A',
      display_text: label.trim(),
      label: label.trim(),
      value: NONE_OPTION_KEY,
      confidence_weight: 0,
      source: 'hypothesis_graph',
      hypothesis_ids: [],
      is_discriminator: false,
      is_required: false,
      aggregate_score: 0,
    };
  } catch (e) {
    console.warn(`[NONE_OPTION_FAILED] err=${(e as Error).message}`);
    return null;
  }
}

/** Appends the "none of these" option after the sign cards (idempotent; needs at least one sign card). */
export async function withNoneOption<T extends { observation_key?: string }>(
  supabase: any,
  lang: string,
  options: T[],
): Promise<T[]> {
  if (!Array.isArray(options) || options.length === 0) return options;
  if (options.some((o) => String(o?.observation_key || '').toLowerCase() === NONE_OPTION_KEY)) return options;
  const none = await buildNoneOption(supabase, lang);
  return none ? [...options, none as unknown as T] : options;
}

/**
 * The database wording of signs, in the farmer's language (English when that language has no row), in the order
 * given. A sign with no wording in the database is left out; nothing is worded in code.
 */
export async function loadSignLabels(supabase: any, codes: ReadonlyArray<unknown>, lang: string): Promise<string[]> {
  const list = Array.from(new Set((codes ?? []).map((c) => String(c ?? '').trim().toLowerCase()).filter(Boolean)))
    .filter((c) => !isNonSignOptionKey(c));
  if (list.length === 0) return [];
  try {
    const byCode = await loadTranslations(supabase, list, String(lang || 'en').toLowerCase().split('-')[0]);
    const out: string[] = [];
    for (const c of list) {
      const hit = byCode.get(c) ?? byCode.get(c.toUpperCase());
      const text = String(hit?.text ?? '').trim();
      if (text && !out.includes(text)) out.push(text);
    }
    return out;
  } catch (e) {
    console.warn(`[SIGN_LABELS_FAILED] err=${(e as Error).message}`);
    return [];
  }
}

export function extractObservationCodes(condition: ConditionRow): string[] {
  const out: string[] = [];
  const push = (v: any) => {
    if (v == null || typeof v === 'boolean' || typeof v === 'number') return;
    const s = String(v).trim();
    if (s && s.toLowerCase() !== 'true' && s.toLowerCase() !== 'false') out.push(s);
  };
  const walk = (v: any, keyHint?: string) => {
    if (v == null || typeof v === 'boolean' || typeof v === 'number') return;
    if (typeof v === 'string') { if (!keyHint || isObservationKey(keyHint)) push(v); return; }
    if (Array.isArray(v)) { for (const item of v) typeof item === 'string' ? push(item) : walk(item, keyHint); return; }
    if (typeof v === 'object') for (const [k, child] of Object.entries(v)) walk(child, isObservationKey(k) ? k : undefined);
  };
  walk(condition.value_json);
  if (out.length === 0 && condition.condition_key && condition.condition_key !== 'reported_codes') push(condition.condition_key);
  return Array.from(new Set(out));
}

function isObservationKey(key: string): boolean {
  const k = key.trim().toLowerCase();
  return ['code', 'codes', 'observation', 'observations', 'observation_code', 'observation_codes', 'reported_code', 'reported_codes', 'symptom', 'symptoms'].includes(k);
}

// 2026-12-20 — STAGE SCOPE test of one card (observation_master.applies_to_stages, stage names from
// crop_stage_master). Returns the scoped stages of this crop when the card is out of scope at the current
// stage, otherwise null. Unknown stage, unknown crop or a scope that names no stage of this crop gives null:
// missing data never removes a card. Callers apply it only when system_config.clarification_stage_scope is 1.
export function observationStageScopeDrop(
  appliesToStages: ReadonlyArray<string> | null | undefined,
  stage: string | null | undefined,
  crop: string | null | undefined,
  cultivationMethod?: string | null,
): string[] | null {
  const scope = Array.isArray(appliesToStages) ? appliesToStages.map((x) => String(x ?? '')).filter(Boolean) : [];
  if (!stage || !crop || scope.length === 0) return null;
  const curStage = String(stage).trim().toLowerCase();
  const scopeOfCrop = scope.filter((s) => isKnownStage(s, crop, cultivationMethod) === true);
  if (
    isKnownStage(curStage, crop, cultivationMethod) === true &&
    scopeOfCrop.length > 0 &&
    !scopeOfCrop.some((s) => stagesEquivalent(s, curStage, crop, cultivationMethod))
  ) {
    return scopeOfCrop;
  }
  return null;
}

export function stageAllowedByGraphCondition(
  condition: ConditionRow,
  stage: string | null | undefined,
  crop: string | null | undefined,
): boolean {
  if (condition.condition_type !== 'STAGE' || !stage) return true;
  const allowed = Array.isArray(condition.value_json)
    ? condition.value_json
    : Array.isArray(condition.value_json?.stages)
      ? condition.value_json.stages
      : Array.isArray(condition.value_json?.allowed_stages)
        ? condition.value_json.allowed_stages
        : [];
  if (allowed.length === 0) return true;
  const s = normalizeStageForDB(stage, crop).toLowerCase();
  return allowed.some((x: any) => {
    const a = normalizeStageForDB(String(x), crop).toLowerCase();
    return a === s || stagesEquivalent(a, s, crop ?? null);
  });
}
