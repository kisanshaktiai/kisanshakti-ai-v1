/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CHANGE LOG (newest first)
 * 2026-12-26 UTC (2) — each resolution carries decisive_matches (matched signs marked is_discriminator) from the evaluator.
 * 2026-12-26 UTC — optional denied_observations (signs the farmer said are not present) is passed to the graph evaluator.
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/decision__observation-hypothesis-resolver.md; no code changed.
 * 2026-12-16 UTC — optional canonical_context is passed to the graph evaluator unchanged, so the evaluator can
 *   check a cause's structured WEATHER / SOIL rows against that land (decision brain item 3). Callers that do not
 *   pass it behave exactly as before.
 * 2026-12-14 UTC — Tier 2 (intent_observation_mapping peers) removed. When the farmer's own signs left no
 *   surviving cause, it added every sign that any related question type maps to (40 on wheat) and ran the
 *   graph again as if the farmer had reported them; a cause whose required sign the farmer did not report
 *   then won as "confirmed" (live trace_mxn331us_30cjky: premature leaf drying → waterlogging → "drain the
 *   field"). Only the farmer's signs and their aliases (Tier 1, same sign) reach the graph now.
 * 2026-12-13 UTC — predicted_stage_confidence is passed to the graph evaluator (it defaulted to 1.0, so an
 *   estimated stage was treated as certain and the stage gate was hard). Audit 12 Dec, cause 9.
 * 2026-12-22 UTC — toResolution carries candidate_treatment_rule_ids (links marked link_role = 'treatment').
 * 2026-12-12 07:30 UTC — toResolution carries candidate_rule_link_priority (rule_id →
 *   hypothesis_rule_mapping.priority) from the graph evaluator to the orchestrator.
 * ───────────────────────────────────────────────────────────────────────────
 */

import {
  evaluateHypothesisGraph,
  type GraphHypothesisResult,
  type GraphStructuredGapReason,
} from './hypothesis-graph-evaluator.ts';
import { resolveObservationSymbols, type ResolvedObservationSymbol } from './symbol-resolver.ts';
import { classifyEvidence } from '../runtime/evidence-classifier.ts';
import { expandObservationVocabularyViaAliases } from './observation-code-mapper.ts';

export interface ObservationHypothesisResolverInput {
  supabase: any;
  observations: ReadonlyArray<unknown>;
  crop_context?: {
    crop_code?: string | null;
    crop_group?: string | null;
    growth_stage?: string | null;
    das?: number | null;
  } | null;
  /** Locked BiologicalState.predicted_stage_confidence (0..1); omitted = the evaluator's own default. */
  predicted_stage_confidence?: number | null;
  trace_id?: string | null;
  /** 2026-12-16 — field context for the graph (callers pass only { land_id } for the weather / soil check). */
  canonical_context?: any;
  /** 2026-12-26 — signs the farmer said are not present; a cause whose required signs are all denied is removed. */
  denied_observations?: ReadonlyArray<unknown>;
}

export interface ObservationHypothesisResolution {
  hypothesis_id: string;
  matched_conditions: string[];
  missing_conditions: string[];
  confidence_score: number;
  candidate_rule_ids: string[];
  candidate_rule_link_priority?: Record<string, number>;
  candidate_treatment_rule_ids?: string[];
  /** 2026-12-26 — matched signs whose graph row is marked as identifying the cause alone. */
  decisive_matches?: string[];
  eliminated_reason?: string | null;
}

export type ObservationEdgeResult = 'MATCHED' | 'PARTIAL_MATCH_ONLY' | 'NO_MATCH';

export type SeedExpansionTier = 'CANONICAL' | 'ALIAS_CLOSURE';

export interface ObservationHypothesisResolverResult {
  resolved_symbols: ResolvedObservationSymbol[];
  hypotheses: ObservationHypothesisResolution[];
  attempted_edges: Array<{ observation_code: string; result: ObservationEdgeResult }>;
  real_observations: string[];
  /** Canonical codes actually handed to the graph (post-expansion). */
  canonical_confirmed: string[];
  /** Which expansion tier produced the returned hypothesis set. */
  seed_expansion_tier: SeedExpansionTier;
  /** Codes that resolved to no observation_master/alias row (passed through). */
  unresolved_codes: string[];
  /** Machine-readable graph gap classification (null when hypotheses exist). */
  structured_gap_reason: GraphStructuredGapReason | null;
  ignored_context_symbols: string[];
  nearest_hypotheses: ObservationHypothesisResolution[];
  graph_contract_error: null | {
    code: 'GRAPH_CONTRACT_ERROR' | 'GRAPH_NEEDS_DISAMBIGUATION';
    confirmed_observation_ids: string[];
    resolved_symbols: Array<string | null>;
    attempted_edges: Array<{ observation_code: string; result: ObservationEdgeResult }>;
    ignored_context_symbols: string[];
    structured_gap_reason: GraphStructuredGapReason | null;
  };
}

/** DB-canonical form used by observation_master.observation_code (lowercase). */
function dbCanonical(code: string): string {
  return String(code ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
}

const toResolution = (c: any): ObservationHypothesisResolution => ({
  hypothesis_id: c.hypothesis_id,
  matched_conditions: c.positive_matches ?? [],
  missing_conditions: c.missing_required ?? [],
  confidence_score: Number(c.confidence ?? 0),
  candidate_rule_ids: c.candidate_rule_ids ?? [],
  candidate_rule_link_priority: c.candidate_rule_link_priority ?? {},
  candidate_treatment_rule_ids: Array.isArray(c.candidate_treatment_rule_ids) ? c.candidate_treatment_rule_ids : [],
  decisive_matches: Array.isArray(c.decisive_matches) ? c.decisive_matches : [],
  eliminated_reason: c.eliminated_reason ?? null,
});

export async function resolveHypothesesFromObservations(
  input: ObservationHypothesisResolverInput,
): Promise<ObservationHypothesisResolverResult> {
  const trace = input.trace_id ?? `obs_hyp_${Date.now()}`;
  const evidence = classifyEvidence((input.observations ?? []).map((o) => String(o ?? '')));
  const resolved = await resolveObservationSymbols(input.supabase, evidence.real_codes);

  // ── Tier 0: canonical resolution ────────────────────────────────────────
  const canonicalSeeds: string[] = [];
  const unresolved_codes: string[] = [];
  for (const r of resolved) {
    const code = r.canonical_observation_code
      ? dbCanonical(r.canonical_observation_code)
      : dbCanonical(String(r.graph_symbol ?? r.raw_symbol ?? ''));
    if (!code) continue;
    if (!r.canonical_observation_code) unresolved_codes.push(code);
    if (!canonicalSeeds.includes(code)) canonicalSeeds.push(code);
  }

  if (unresolved_codes.length > 0) {
    console.warn(
      `[OBS_CANONICAL_PASSTHROUGH] trace=${trace} unresolved=[${unresolved_codes.join(',')}] ` +
        `action=passed_through_to_graph reason=missing_observation_alias_or_master_row`,
    );
  }

  // 2026-12-26 (3) — the evaluator throws STAGE_FILTER_KILLED_VALID_DIAGNOSIS when every matched cause was removed
  // for a reason that is not an agronomic contradiction (for example no linked rule applies at this stage). The
  // main graph path handles that error; the decision points and the card builder call this resolver and did not,
  // so the whole turn failed. Here it is returned as "no surviving cause" and logged.
  const runGraph = (codes: string[]): Promise<GraphHypothesisResult> =>
    runGraphUnguarded(codes).catch((e: unknown) => {
      const msg = (e as Error)?.message ?? String(e);
      if (!msg.startsWith('STAGE_FILTER_KILLED_VALID_DIAGNOSIS')) throw e;
      console.warn(`[OBS_HYP_RESOLVER] trace=${trace} graph_no_survivor reason="${msg.slice(0, 220)}" action=return_no_surviving_cause`);
      return { candidates: [], eliminated: [] } as unknown as GraphHypothesisResult;
    });
  const runGraphUnguarded = (codes: string[]): Promise<GraphHypothesisResult> =>
    evaluateHypothesisGraph({
      crop_code: input.crop_context?.crop_code ?? null,
      crop_group: input.crop_context?.crop_group ?? input.crop_context?.crop_code ?? null,
      growth_stage: input.crop_context?.growth_stage ?? null,
      das: input.crop_context?.das ?? null,
      observation_codes: codes,
      supabase: input.supabase,
      trace_id: trace,
      ...(typeof input.predicted_stage_confidence === 'number'
        ? { predicted_stage_confidence: input.predicted_stage_confidence } : {}),
      ...(input.canonical_context ? { canonical_context: input.canonical_context } : {}),
      // 2026-12-26 — signs the farmer said are not present.
      ...(Array.isArray(input.denied_observations) && input.denied_observations.length > 0
        ? { denied_observation_codes: input.denied_observations.map((o) => String(o ?? '')).filter(Boolean) } : {}),
    });

  let seedExpansionTier: SeedExpansionTier = 'CANONICAL';
  let seeds = canonicalSeeds;
  let graphOut = await runGraph(seeds);

  // ── Tier 1: observation_aliases closure ─────────────────────────────────
  if (graphOut.candidates.length === 0 && canonicalSeeds.length > 0) {
    try {
      const { expanded_codes, trace: aliasTrace } = await expandObservationVocabularyViaAliases(
        canonicalSeeds,
        input.supabase,
      );
      const aliasSeeds = Array.from(new Set(expanded_codes.map(dbCanonical).filter(Boolean)));
      const added = aliasSeeds.filter((c) => !canonicalSeeds.includes(c));
      if (added.length > 0) {
        console.log(
          `[OBS_CANONICAL_EXPAND] trace=${trace} tier=ALIAS_CLOSURE added=${added.length} ` +
            `codes=[${added.slice(0, 20).join(',')}] trace_edges=[${aliasTrace.slice(0, 10).join(',')}]`,
        );
        const aliasOut = await runGraph(aliasSeeds);
        if (aliasOut.candidates.length > 0) {
          graphOut = aliasOut;
          seeds = aliasSeeds;
          seedExpansionTier = 'ALIAS_CLOSURE';
        }
      }
    } catch (e) {
      console.warn(`[OBS_CANONICAL_EXPAND] trace=${trace} tier=ALIAS_CLOSURE failed=${(e as Error).message}`);
    }
  }

  const hypotheses = graphOut.candidates.map(toResolution);
  const nearest_hypotheses = graphOut.eliminated
    .filter((c: any) => (c.positive_matches ?? []).length > 0)
    .map(toResolution);

  // ── P2: per-code edge classification ────────────────────────────────────
  const matchedInSurvivors = new Set<string>();
  for (const h of hypotheses) for (const c of h.matched_conditions) matchedInSurvivors.add(dbCanonical(c));
  const matchedInEliminated = new Set<string>();
  for (const h of nearest_hypotheses) for (const c of h.matched_conditions) matchedInEliminated.add(dbCanonical(c));

  const attempted_edges = canonicalSeeds.map((observation_code) => {
    const key = dbCanonical(observation_code);
    const result: ObservationEdgeResult = matchedInSurvivors.has(key)
      ? 'MATCHED'
      : matchedInEliminated.has(key)
        ? 'PARTIAL_MATCH_ONLY'
        : 'NO_MATCH';
    return { observation_code, result };
  });

  const structured_gap_reason: GraphStructuredGapReason | null =
    hypotheses.length > 0 ? null : (graphOut.structured_gap_reason ?? 'NO_DISCOVERY_SEEDS');

  const gapCode: 'GRAPH_NEEDS_DISAMBIGUATION' | 'GRAPH_CONTRACT_ERROR' = nearest_hypotheses.length > 0
    ? 'GRAPH_NEEDS_DISAMBIGUATION'
    : 'GRAPH_CONTRACT_ERROR';

  const graph_contract_error = canonicalSeeds.length > 0 && hypotheses.length === 0
    ? {
        code: gapCode,
        confirmed_observation_ids: canonicalSeeds,
        resolved_symbols: resolved.map((r) => r.canonical_observation_code),
        attempted_edges,
        ignored_context_symbols: evidence.ignored_codes,
        structured_gap_reason,
      }
    : null;

  if (graph_contract_error) {
    console.error(
      `[GRAPH_CONTRACT_ERROR] trace=${trace} confirmed_observation_ids=[${canonicalSeeds.join(',')}] ` +
      `real_observations=${canonicalSeeds.length} ignored_context_symbols=${evidence.ignored_codes.length} ` +
      `structured_gap_reason=${structured_gap_reason} tiers_tried=${seedExpansionTier} ` +
      `unresolved=[${unresolved_codes.join(',')}] ` +
      `attempted_edges=${JSON.stringify(attempted_edges)} action=clarification_or_graph_gap`,
    );
  } else {
    console.log(
      `[OBS_HYP_RESOLVER] trace=${trace} real_observations=${canonicalSeeds.length} ` +
      `seed_expansion_tier=${seedExpansionTier} seeds_used=${seeds.length} ` +
      `ignored_context_symbols=${evidence.ignored_codes.length} hypotheses=${hypotheses.length}`,
    );
  }

  return {
    resolved_symbols: resolved,
    hypotheses,
    attempted_edges,
    real_observations: canonicalSeeds,
    canonical_confirmed: seeds,
    seed_expansion_tier: seedExpansionTier,
    unresolved_codes,
    structured_gap_reason,
    ignored_context_symbols: evidence.ignored_codes,
    nearest_hypotheses,
    graph_contract_error,
  };
}
