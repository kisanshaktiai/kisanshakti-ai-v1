/**
 * CHANGE LOG (audit trail — newest first, keep entries short)
 * 2026-12-22 UTC — Fallback cards obey the plant-part gate (decision/plant-part-gate.ts), as the
 *   hypothesis-graph cards do: with system_config.plant_part_gate.enabled true, the router fallback and the
 *   intent-group fallback drop a card whose observation_master.visible_plant_part does not exist on the crop
 *   at the current stage, logged [OBS_PLANT_PART_DROPPED]. Switch off or anything unknown: unchanged.
 * 2026-12-20 UTC — Fallback cards obey the card stage scope. When system_config.clarification_stage_scope is 1,
 *   the router fallback and the intent-group fallback drop a card whose observation_master.applies_to_stages
 *   names stages of this crop and not the current one — the builder's own test (observationStageScopeDrop),
 *   logged [OBS_STAGE_SCOPE_DROPPED] site=fallback. Switch off, unknown stage or crop, or an empty scope:
 *   unchanged. Before, only the hypothesis-graph cards read the scope (a wheat field at crown root
 *   initiation was offered a grain-stage card).
 * 2026-12-16 UTC — Fallback cards are bound to the field's crop. When the hypothesis graph gives no card,
 *   the router fallback and the intent-group fallback offer only a sign that is an OBSERVATION condition
 *   of an active cause of this crop (hypothesis_master.crop_group, as the builder's stage recovery reads it)
 *   whose required STAGE condition, if any, admits the current stage. Before, the intent-group fallback read
 *   observation_master for every crop (a brinjal fruit-drop question got rice emergence cards) and the router
 *   fallback rendered card-table codes that lead to no cause. Unknown crop: unchanged. No such sign: no card.
 * 2026-12-03 18:19 UTC — Preserve nonempty DB knowledge replies regardless of length; rescue or escalate empty decisions instead of throwing HTTP 500.
 * 2026-09-26 18:20 UTC — Empty CLARIFICATION options with zero confirmed observations no longer throw (HTTP 500); logs the violation, tries DB rescue, then true escalation.
 * 2026-09-26 21:40 UTC — Type-only fix: literal 'hypothesis_graph' in graphOptions map now uses `as const` so it matches ObservationOption.source's string-literal type instead of widening to `string`.
 * 2026-07-27 — Track A: retired clarification_fallback_questions; rescue path
 *   now reads observation_intent_master.allowed_observation_groups →
 *   observation_master → observation_translations, with a label-collision guard.
 * 2026-07-26 18:20 UTC — Fallback questions never fall back to the raw code as
 *   a farmer label (dropped + [OBS_LABEL_MISSING]); DB-sourced photo option is
 *   appended to rescued option lists.
 * 2026-07-26 12:00 UTC — R3a: hydrate crop/stage/DAS/intent/language from the
 *   canonical SessionSSOT (response.metadata.session_ssot or orchestrator
 *   state) before any contract check; SSOT_LOCK_LOST now only fires on a real
 *   upstream lock loss. SessionSSOT is forwarded to the clarification builder.
 * 2026-07-26 00:00 UTC — Q1/Q2: SSOT-lock invariant on the degrade path plus a
 *   two-stage DB rescue (hypothesis-graph options → intent-group observations)
 *   before any DIAGNOSTIC_ESCALATION degrade. Escalation is now last resort only.
 * 2026-07-09 13:58 UTC — Derive confirmed observations from response metadata
 *   before enforcing empty DECISION_PROVIDED/CLARIFICATION contracts, and pass
 *   those confirmed codes into the hypothesis clarification builder.
 */

// OBSERVATION SELECTOR CONTRACT

import {
  buildHypothesisClarificationOptions,
  withPhotoOption,
  extractObservationCodes,
  stageAllowedByGraphCondition,
  observationStageScopeDrop,
  readTunables,
} from '../decision/hypothesis-clarification-builder.ts';
import { loadPlantPartGate, cardPassesPlantPartGate } from '../decision/plant-part-gate.ts';
import { getSessionSSOT, type SessionSSOT } from './session-ssot.ts';
import { canonicalObsCode } from '../utils/canonical-code.ts';


export interface ObservationOption {
  value: string;
  label: string;
  observation_key: string;
  i18n_key: string;
  observation_id?: string;
  observation_code?: string;
  hypothesis_id?: string;
  hypothesis_condition_id?: string;
  graph_version?: string;
  source?: 'hypothesis_graph';
}

export interface ObservationContractContext {
  supabase: any;
  cropCode: string | null;
  growthStage: string | null;
  language: string;
  traceId?: string;
  /** Intent code used to load IOM-scoped observation options (SSOT). */
  intentCode?: string | null;
  /** Days since sowing — narrows the IOM cell. */
  daysSinceSowing?: number | null;
  /** Real farmer-visible symptoms already confirmed for this turn. */
  realObservationCount?: number | null;
  /** Confirmed farmer-visible observation codes already selected/extracted. */
  confirmedObservationCodes?: ReadonlyArray<string> | null;
  // 2026-08-12 — codes the F4 OBS_TO_HYP_GAP hard-router computed via
  // getObservationsForIntent (IOM). Previously stashed on the orchestrator as
  // write-only __observationCandidateCodes and never rendered (candidate_options=9
  // → options=0 dead end). Threaded here so the rescue renders them when the
  // hypothesis-graph path yields 0 options.
  observationCandidateCodes?: ReadonlyArray<string> | null;
  // RC-1 (2026-07-26) — codes the perception layer grounded this turn but the
  perceivedObservationCodes?: ReadonlyArray<string> | null;
  // Reason surfaced with the clarification so operators can debug graph
  graphReason?: string | null;
  // R3a — canonical SessionSSOT built at Layer 3. When present it is the
  session_ssot?: SessionSSOT | null;
  /** Optional orchestrator instance/state used to resolve the SSOT lazily. */
  orchestratorState?: any;
  // 2026-08-04 — lane/context threading for the applicability gate.
  cultivation_method?: string | null;
  canonical_context?: any;
  biological_state?: any;

}

// SSOT loader — farmer-visible clarification options come from the hypothesis
export async function loadObservationSelectorOptions(
  ctx: ObservationContractContext,
): Promise<ObservationOption[]> {
  const lang = ctx.language || 'mr';

  try {
    const graph = await buildHypothesisClarificationOptions({
      supabase: ctx.supabase,
      intent_code: ctx.intentCode,
      crop_code: ctx.cropCode,
      crop_stage: ctx.growthStage,
      DAS: ctx.daysSinceSowing ?? null,
      language: lang,
      max: 6,
      confirmed_observations: ctx.confirmedObservationCodes ?? [],
      perceived_observations: ctx.perceivedObservationCodes ?? [],
      trace_id: ctx.traceId,
      session_ssot: ctx.session_ssot ?? null,
      cultivation_method: ctx.cultivation_method ?? null,
      canonical_context: ctx.canonical_context ?? null,
      biological_state: ctx.biological_state ?? null,

    });
    const graphOptions = graph.options.map((o) => ({
      value: o.value,
      label: o.label,
      observation_key: o.observation_key,
      i18n_key: `observation.${o.observation_code.toLowerCase()}`,
      observation_id: o.observation_id,
      observation_code: o.observation_code,
      hypothesis_id: o.hypothesis_id,
      hypothesis_condition_id: o.hypothesis_condition_id,
      graph_version: 'hypothesis_graph_v1',
      source: 'hypothesis_graph' as const,
    }));
    if (graphOptions.length > 0) return graphOptions;

    // 2026-08-12 — FIX (candidate_options=N → options=0 dead end). When the
    // hypothesis-graph path yields nothing (F4 OBS_TO_HYP_GAP: confirmed obs
    // has no hypothesis edge), render the router's IOM candidate codes instead
    // of returning []. Fail-closed: only ever ADDS options where there were 0.
    const routerCodes = (ctx.observationCandidateCodes ?? [])
      .map((c) => canonicalObsCode(String(c ?? '')))
      .filter(Boolean);
    if (routerCodes.length > 0) {
      const fromRouter = await renderObservationCodeOptions(ctx, routerCodes);
      if (fromRouter.length > 0) {
        console.log(
          `[OBS_SELECTOR_ROUTER_FALLBACK] trace=${ctx.traceId ?? 'n/a'} ` +
          `candidate_codes=${routerCodes.length} rendered=${fromRouter.length}`,
        );
        return fromRouter;
      }
    }
    return graphOptions; // empty — downstream intent-group fallback still runs
  } catch (err) {
    console.warn(
      `[OBS_SELECTOR_LOADER] trace=${ctx.traceId ?? 'n/a'} failed: ${(err as Error).message}`,
    );
    return [];
  }
}

// 2026-12-16 — Signs a fallback card may carry for this crop: OBSERVATION condition codes of the
// crop's active causes (hypothesis_master.crop_group = crop or 'all', or empty — the same test as the
// builder's stage recovery), skipping a cause whose required STAGE condition rejects the current stage
// (the graph's REQUIRED_STAGE_FAILED gate). Returns null when the crop is unknown, so callers keep their
// old behaviour; an empty set means this crop has no such sign and the fallback offers no card.
async function loadCropCauseSigns(ctx: ObservationContractContext): Promise<Set<string> | null> {
  const crop = canonicalObsCode(String(ctx.cropCode ?? ''));
  if (!crop || !ctx.supabase) return null;
  const { data: hypRows, error: hypErr } = await ctx.supabase
    .from('hypothesis_master')
    .select('hypothesis_id, crop_group')
    .eq('is_active', true);
  if (hypErr) throw new Error(`hypothesis_master: ${hypErr.message}`);
  const hypIds = (hypRows ?? [])
    .filter((h: any) => {
      const g = canonicalObsCode(String(h?.crop_group ?? ''));
      return !g || g === crop || g === 'all';
    })
    .map((h: any) => String(h.hypothesis_id));
  const signs = new Set<string>();
  if (hypIds.length === 0) return signs;
  const { data: condRows, error: condErr } = await ctx.supabase
    .from('hypothesis_conditions')
    .select('id, hypothesis_id, condition_type, condition_key, operator, value_json, is_required, is_discriminator, weight')
    .eq('is_quarantined', false)
    .in('hypothesis_id', hypIds);
  if (condErr) throw new Error(`hypothesis_conditions: ${condErr.message}`);
  const stageRejected = new Set<string>();
  for (const c of condRows ?? []) {
    if (c?.condition_type === 'STAGE' && c?.is_required === true && ctx.growthStage &&
        !stageAllowedByGraphCondition(c, ctx.growthStage, ctx.cropCode)) {
      stageRejected.add(String(c.hypothesis_id));
    }
  }
  for (const c of condRows ?? []) {
    if (c?.condition_type !== 'OBSERVATION' || stageRejected.has(String(c.hypothesis_id))) continue;
    for (const code of extractObservationCodes(c)) {
      const k = canonicalObsCode(code);
      if (k) signs.add(k);
    }
  }
  return signs;
}

// 2026-12-20 — Card stage scope for the fallbacks: true when the card stays. Same switch and same test as
// the hypothesis-graph cards (see observationStageScopeDrop in the builder).
function fallbackCardInStageScope(
  ctx: ObservationContractContext,
  stageScope: number,
  row: any,
  site: string,
): boolean {
  if (stageScope !== 1) return true;
  const outOfScope = observationStageScopeDrop(
    row?.applies_to_stages, ctx.growthStage, ctx.cropCode, ctx.cultivation_method ?? null,
  );
  if (!outOfScope) return true;
  console.log(
    `[OBS_STAGE_SCOPE_DROPPED] trace=${ctx.traceId ?? 'n/a'} site=${site} code=${row?.observation_code} crop=${ctx.cropCode} ` +
    `stage=${String(ctx.growthStage).trim().toLowerCase()} applies_to=[${outOfScope.join(',')}]`,
  );
  return false;
}

// 2026-08-12 — Render a fixed list of observation codes into farmer-facing
// options. Mirrors loadIntentGroupOptions exactly (same tables, same
// farmer-lang→en labels, [OBS_LABEL_MISSING] drop, label dedupe, photo option)
// — only the code source differs: the F4 router's IOM candidates.
async function renderObservationCodeOptions(
  ctx: ObservationContractContext,
  codes: ReadonlyArray<string>,
): Promise<ObservationOption[]> {
  const lang = String(ctx.language || 'mr').trim().toLowerCase();
  const confirmed = new Set(
    (ctx.confirmedObservationCodes ?? []).map((c) => canonicalObsCode(String(c ?? ''))).filter(Boolean),
  );
  let candidates = Array.from(new Set(
    codes.map((c) => canonicalObsCode(String(c ?? ''))).filter(Boolean),
  )).filter((c) => !confirmed.has(c));
  if (candidates.length === 0) return [];

  try {
    // 2026-12-16 — only a sign of an active cause of this crop (see loadCropCauseSigns).
    const cropSigns = await loadCropCauseSigns(ctx);
    if (cropSigns) {
      const kept = candidates.filter((c) => cropSigns.has(c));
      if (kept.length < candidates.length) {
        console.warn(
          `[FALLBACK_CARD_NOT_CROP_CAUSE] site=router crop=${ctx.cropCode} stage=${ctx.growthStage ?? '?'} ` +
          `dropped=[${candidates.filter((c) => !cropSigns.has(c)).slice(0, 12).join(',')}] kept=${kept.length}`,
        );
      }
      candidates = kept;
      if (candidates.length === 0) return [];
    }
    candidates = candidates.slice(0, 12);

    // Farmer-observable gate — never surface an internal-only code.
    const { data: masterRows, error: masterErr } = await ctx.supabase
      .from('observation_master')
      .select('observation_code, can_generate_question, applies_to_stages, visible_plant_part')
      .in('observation_code', candidates)
      .eq('is_active', true)
      .eq('is_farmer_observable', true);
    if (masterErr) {
      console.warn(`[OBS_SELECTOR_ROUTER_FALLBACK] master query error=${masterErr.message}`);
      return [];
    }
    const stageScope = (await readTunables(ctx.supabase, 4)).stage_scope;
    const plantPartGate = await loadPlantPartGate(ctx.supabase, ctx.cropCode, ctx.cultivation_method ?? null, ctx.traceId);
    const observable = new Set(
      (masterRows ?? [])
        .filter((r: any) => r?.can_generate_question !== false)
        .filter((r: any) => fallbackCardInStageScope(ctx, stageScope, r, 'router'))
        .filter((r: any) => cardPassesPlantPartGate(plantPartGate, r, ctx.growthStage, ctx.daysSinceSowing ?? null, 'router', ctx.traceId))
        .map((r: any) => canonicalObsCode(String(r?.observation_code ?? '')))
        .filter(Boolean),
    );
    const gated = candidates.filter((c) => observable.has(c));
    if (gated.length === 0) {
      console.warn(`[OBS_SELECTOR_ROUTER_FALLBACK] no farmer-observable codes among [${candidates.join(',')}]`);
      return [];
    }

    const { data: trRows } = await ctx.supabase
      .from('observation_translations')
      .select('observation_code, display_text, description_text, language_code')
      .in('observation_code', gated)
      .in('language_code', Array.from(new Set([lang, 'en'])));

    const primary = new Map<string, string>();
    const fallback = new Map<string, string>();
    for (const t of trRows ?? []) {
      const k = canonicalObsCode(String(t?.observation_code ?? ''));
      const text = String(t?.display_text || t?.description_text || '').trim();
      if (!k || !text) continue;
      if (String(t?.language_code).toLowerCase() === lang) primary.set(k, text);
      else fallback.set(k, text);
    }

    const out: ObservationOption[] = [];
    const seenLabels = new Set<string>();
    for (const key of gated) {
      const label = primary.get(key) || fallback.get(key);
      if (!label) {
        console.warn(`[OBS_LABEL_MISSING] source=router_candidate code=${key} lang=${lang} → option dropped`);
        continue;
      }
      if (seenLabels.has(label)) {
        console.warn(`[CLARIFICATION_LABEL_COLLISION] code=${key} lang=${lang} label="${label}" → dropped`);
        continue;
      }
      seenLabels.add(label);
      out.push({
        value: key,
        label,
        observation_key: key,
        i18n_key: `observation.${key}`,
        observation_code: key,
      });
      if (out.length >= 4) break;
    }
    return out.length > 0 ? await withPhotoOption(ctx.supabase, lang, out) : out;
  } catch (err) {
    console.warn(`[OBS_SELECTOR_ROUTER_FALLBACK] exception=${(err as Error).message}`);
    return [];
  }
}

// ─── Q1/Q2 — SSOT lock + DB rescue before any escalation degrade ───────────

// SSOT lock invariant. crop_code + growth_stage + DAS + intent_code are
function missingSsotField(ctx: ObservationContractContext): string | null {
  if (!ctx.cropCode) return 'crop_code';
  if (!ctx.growthStage) return 'growth_stage';
  if (typeof ctx.daysSinceSowing !== 'number') return 'days_since_sowing';
  if (!ctx.intentCode) return 'intent_code';
  return null;
}

// Track A (2026-07-27) — `clarification_fallback_questions` retired.
async function loadIntentGroups(
  supabase: any,
  intentCode: string | null | undefined,
): Promise<string[]> {
  const code = String(intentCode ?? '').trim();
  if (!supabase || !code) return [];
  try {
    const { data: intentRow } = await supabase
      .from('observation_intent_master')
      .select('intent_code, intent_category, is_biological, clarification_mode, allowed_observation_groups')
      .eq('intent_code', code)
      .eq('is_active', true)
      .maybeSingle();

    const groups = Array.isArray(intentRow?.allowed_observation_groups)
      ? intentRow!.allowed_observation_groups.map((g: any) => String(g ?? '').trim().toLowerCase()).filter(Boolean)
      : [];
    if (groups.length > 0) return groups;

    console.warn(
      `[CONTRACT_FALLBACK_NO_MAP] intent=${code} category=${intentRow?.intent_category ?? 'n/a'} ` +
      `reason=no_allowed_observation_groups`,
    );
    return [];
  } catch (err) {
    console.warn(`[CONTRACT_FALLBACK_NO_MAP] intent=${code} error=${(err as Error).message}`);
    return [];
  }
}

/** `01_physiology` → `physiology`; `physiology` → `physiology`. */
function groupSuffix(canonicalGroup: unknown): string {
  return String(canonicalGroup ?? '').trim().toLowerCase().replace(/^\d+_/, '');
}

async function loadIntentGroupOptions(
  ctx: ObservationContractContext,
): Promise<ObservationOption[]> {
  const groups = await loadIntentGroups(ctx.supabase, ctx.intentCode);
  if (groups.length === 0) return [];
  const lang = String(ctx.language || 'mr').trim().toLowerCase();
  const confirmed = new Set(
    (ctx.confirmedObservationCodes ?? []).map((c) => canonicalObsCode(String(c ?? ''))).filter(Boolean),
  );

  try {
    // 2026-12-16 — read only the signs of this crop's active causes (see loadCropCauseSigns); the
    // whole observation_master is read only when the crop is unknown.
    const cropSigns = await loadCropCauseSigns(ctx);
    if (cropSigns && cropSigns.size === 0) {
      console.warn(
        `[CONTRACT_FALLBACK_DB] groups=[${groups.join(',')}] crop=${ctx.cropCode} stage=${ctx.growthStage ?? '?'} ` +
        `no sign of an active cause of this crop → no fallback card`,
      );
      return [];
    }
    let masterQuery = ctx.supabase
      .from('observation_master')
      .select('observation_code, canonical_group, can_generate_question, discriminator_score, clarity_score, applies_to_stages, visible_plant_part')
      .eq('is_active', true)
      .eq('is_farmer_observable', true);
    if (cropSigns) masterQuery = masterQuery.in('observation_code', Array.from(cropSigns));
    const { data: masterRows, error: masterErr } = await masterQuery
      .order('discriminator_score', { ascending: false, nullsFirst: false })
      .limit(400);
    if (masterErr) {
      console.warn(`[CONTRACT_FALLBACK_DB] groups=[${groups.join(',')}] error=${masterErr.message}`);
      return [];
    }

    const wanted = new Set(groups);
    const stageScope = (await readTunables(ctx.supabase, 4)).stage_scope;
    const plantPartGate = await loadPlantPartGate(ctx.supabase, ctx.cropCode, ctx.cultivation_method ?? null, ctx.traceId);
    const candidates = (masterRows ?? [])
      .filter((r: any) => r?.can_generate_question !== false)
      .filter((r: any) => wanted.has(groupSuffix(r?.canonical_group)))
      .filter((r: any) => fallbackCardInStageScope(ctx, stageScope, r, 'intent_group'))
      .filter((r: any) => cardPassesPlantPartGate(plantPartGate, r, ctx.growthStage, ctx.daysSinceSowing ?? null, 'intent_group', ctx.traceId))
      .map((r: any) => canonicalObsCode(String(r?.observation_code ?? '')))
      .filter((c: string) => !!c && !confirmed.has(c))
      .slice(0, 12);

    if (candidates.length === 0) {
      console.warn(`[CONTRACT_FALLBACK_DB] groups=[${groups.join(',')}] no farmer-observable candidates`);
      return [];
    }

    const { data: trRows } = await ctx.supabase
      .from('observation_translations')
      .select('observation_code, display_text, description_text, language_code')
      .in('observation_code', candidates)
      .in('language_code', Array.from(new Set([lang, 'en'])));

    const primary = new Map<string, string>();
    const fallback = new Map<string, string>();
    for (const t of trRows ?? []) {
      const k = canonicalObsCode(String(t?.observation_code ?? ''));
      const text = String(t?.display_text || t?.description_text || '').trim();
      if (!k || !text) continue;
      if (String(t?.language_code).toLowerCase() === lang) primary.set(k, text);
      else fallback.set(k, text);
    }

    const out: ObservationOption[] = [];
    const seenLabels = new Set<string>();
    for (const key of candidates) {
      const label = primary.get(key) || fallback.get(key);
      if (!label) {
        console.warn(`[OBS_LABEL_MISSING] source=observation_translations code=${key} lang=${lang} → option dropped`);
        continue;
      }
      // Track D: never render two identical texts on one card.
      if (seenLabels.has(label)) {
        console.warn(`[CLARIFICATION_LABEL_COLLISION] code=${key} lang=${lang} label="${label}" → dropped`);
        continue;
      }
      seenLabels.add(label);
      out.push({
        value: key,
        label,
        observation_key: key,
        i18n_key: `observation.${key}`,
        observation_code: key,
      });
      if (out.length >= 4) break;
    }

    console.log(
      `[CONTRACT_FALLBACK_DB] groups=[${groups.join(',')}] candidates=${candidates.length} ` +
      `returned=${out.length} keys=[${out.map((o) => o.observation_key).join(',')}]`,
    );
    return out.length > 0 ? await withPhotoOption(ctx.supabase, lang, out) : out;
  } catch (err) {
    console.warn(`[CONTRACT_FALLBACK_DB] groups=[${groups.join(',')}] exception=${(err as Error).message}`);
    return [];
  }
}

export interface RescueResult {
  rescued: boolean;
  site: 'hyp_graph_options' | 'intent_group_options' | null;
  option_count: number;
}


// Q2 — DB rescue: hypothesis-graph options first, then the DB fallback
export async function attemptDbClarificationRescue(
  response: any,
  ctx: ObservationContractContext,
): Promise<RescueResult> {
  if (!response || typeof response !== 'object') {
    return { rescued: false, site: null, option_count: 0 };
  }

  // R3a — SSOT hydration (see ensureObservationSelectorContract for rationale).
  {
    const _ssot = (ctx as any).session_ssot ?? getSessionSSOT(response, (ctx as any).orchestratorState ?? null);
    if (_ssot) {
      ctx = {
        ...ctx,
        cropCode: ctx.cropCode || _ssot.crop_code,
        growthStage: ctx.growthStage || _ssot.growth_stage,
        daysSinceSowing: typeof ctx.daysSinceSowing === 'number' ? ctx.daysSinceSowing : _ssot.days_since_sowing,
        intentCode: ctx.intentCode || _ssot.intent_code,
        language: ctx.language || _ssot.language,
        traceId: ctx.traceId || _ssot.trace_id,
      };
    }
    // RC-1 — hydrate perceived (grounded, unconfirmed) observations from the
    // frozen GraphTruth so the builder unions them with the IOM cell.
    if (!ctx.perceivedObservationCodes || ctx.perceivedObservationCodes.length === 0) {
      const gt = ((ctx as any).orchestratorState ?? {})._graphTruth;
      const gtObs = Array.isArray(gt?.canonical_observations) ? gt.canonical_observations : [];
      if (gtObs.length > 0) {
        ctx = { ...ctx, perceivedObservationCodes: gtObs.map((c: unknown) => canonicalObsCode(c)).filter(Boolean) };
        console.log(
          `[OBS_PERCEIVED_HYDRATE] source=graph_truth count=${ctx.perceivedObservationCodes!.length} trace=${ctx.traceId ?? 'n/a'}`,
        );
      }
    }
  }




  const graphOptions = await loadObservationSelectorOptions(ctx);
  if (graphOptions.length > 0) {
    promoteToClarification(response, graphOptions, ctx);
    stampMetadata(response, graphOptions.length);
    response.metadata.graph_reason = ctx.graphReason || 'INSUFFICIENT_EVIDENCE';
    console.log(
      `[OBSERVATION_CONTRACT_RESCUE] site=hyp_graph_options options=${graphOptions.length} trace=${ctx.traceId ?? 'n/a'}`,
    );
    return { rescued: true, site: 'hyp_graph_options', option_count: graphOptions.length };
  }

  const fallbackOptions = await loadIntentGroupOptions(ctx);
  if (fallbackOptions.length > 0) {
    promoteToClarification(response, fallbackOptions, ctx);
    stampMetadata(response, fallbackOptions.length);
    response.metadata.observation_source = 'observation_master_intent_group';
    response.metadata.graph_reason = ctx.graphReason || 'NO_STAGE_VALID_HYPOTHESES';
    console.log(
      `[OBSERVATION_CONTRACT_RESCUE] site=intent_group_options options=${fallbackOptions.length} trace=${ctx.traceId ?? 'n/a'}`,
    );
    return { rescued: true, site: 'intent_group_options', option_count: fallbackOptions.length };
  }

  return { rescued: false, site: null, option_count: 0 };
}

// Absolute last-resort escalation. Only reachable when BOTH DB rescue paths
function applyTrueEscalation(
  response: any,
  ctx: ObservationContractContext,
  graphReasonFallback: string,
): void {
  console.warn(
    `[OBSERVATION_CONTRACT_TRUE_ESCALATION] trace=${ctx.traceId ?? 'n/a'} reason=no_db_clarification_available intent=${ctx.intentCode} crop=${ctx.cropCode} stage=${ctx.growthStage}`,
  );
  response.type = 'DIAGNOSTIC_ESCALATION';
  response.metadata = response.metadata && typeof response.metadata === 'object' ? response.metadata : {};
  response.metadata.orchestrator_type = 'DIAGNOSTIC_ESCALATION';
  response.metadata.graph_reason = ctx.graphReason || graphReasonFallback;
  response.metadata.observation_required = false;
  response.metadata.confirmed_observation_count = ctx.realObservationCount ?? 0;
  response.metadata.escalation_payload = {
    confirmed: ctx.confirmedObservationCodes ?? [],
    graph_gap: ctx.graphReason || graphReasonFallback,
    trace_id: ctx.traceId ?? null,
  };
}


// Single enforcement point invoked immediately after the orchestrator returns.
export interface ContractResult {
  promoted: boolean;
  hydrated: boolean;
  option_count: number;
  observation_required: boolean;
  reason: string | null;
}

export async function ensureObservationSelectorContract(
  response: any,
  ctx: ObservationContractContext,
): Promise<ContractResult> {
  if (!response || typeof response !== 'object') {
    return { promoted: false, hydrated: false, option_count: 0, observation_required: false, reason: null };
  }

  // ── R3a — SSOT hydration: if the caller supplied session_ssot OR the
  {
    const _ssot = (ctx as any).session_ssot ?? getSessionSSOT(response, (ctx as any).orchestratorState ?? null);
    if (_ssot) {
      ctx = {
        ...ctx,
        cropCode: ctx.cropCode || _ssot.crop_code,
        growthStage: ctx.growthStage || _ssot.growth_stage,
        daysSinceSowing: typeof ctx.daysSinceSowing === 'number' ? ctx.daysSinceSowing : _ssot.days_since_sowing,
        intentCode: ctx.intentCode || _ssot.intent_code,
        language: ctx.language || _ssot.language,
        traceId: ctx.traceId || _ssot.trace_id,
      };
    }
  }



  const responseObservationCodes = extractConfirmedObservationCodes(response);
  const explicitObservationCodes = (ctx.confirmedObservationCodes ?? [])
    .map((code) => String(code ?? '').trim())
    .filter(Boolean);
  const confirmedObservationCodes = Array.from(new Set([...explicitObservationCodes, ...responseObservationCodes]));
  const realObservationCount = Math.max(ctx.realObservationCount ?? 0, confirmedObservationCodes.length);
  const effectiveCtx: ObservationContractContext = {
    ...ctx,
    realObservationCount,
    confirmedObservationCodes,
  };

  const type = String(response.type || '');
  const existingOptions: any[] = Array.isArray(response?.question?.options)
    ? response.question.options
    : (Array.isArray(response?.communication?.options) ? response.communication.options : []);

  // ── Case A: CLARIFICATION_QUESTION with populated options → no-op.
  if (type === 'CLARIFICATION_QUESTION' && existingOptions.length > 0) {
    stampMetadata(response, existingOptions.length);
    return {
      promoted: false,
      hydrated: false,
      option_count: existingOptions.length,
      observation_required: true,
      reason: 'already_populated',
    };
  }

  // ── Case B: CLARIFICATION_QUESTION with empty options → hydrate.
  if (type === 'CLARIFICATION_QUESTION' && existingOptions.length === 0) {
    const options = await loadObservationSelectorOptions(effectiveCtx);
    if (options.length === 0) {
      // Q1/Q2 — never degrade before the DB rescue. SSOT lock must be intact.
      if (realObservationCount > 0) {
        const missing = missingSsotField(effectiveCtx);
        if (missing) {
          console.error(
            `[INVARIANT_VIOLATION] site=OBSERVATION_CONTRACT_DEGRADE reason=SSOT_LOCK_LOST field=${missing} trace=${effectiveCtx.traceId ?? 'n/a'}`,
          );
          return { promoted: false, hydrated: false, option_count: 0, observation_required: false, reason: 'ssot_lock_lost_degrade_skipped' };
        }
        console.warn(
          `[OBSERVATION_CONTRACT_DEGRADE] trace=${effectiveCtx.traceId ?? 'n/a'} from=CLARIFICATION_QUESTION reason=graph_exhausted_after_confirmed_observations crop=${effectiveCtx.cropCode} stage=${effectiveCtx.growthStage} das=${effectiveCtx.daysSinceSowing} intent=${effectiveCtx.intentCode} real_observations=${realObservationCount}`,
        );
        const rescue = await attemptDbClarificationRescue(response, effectiveCtx);
        if (rescue.rescued) {
          return {
            promoted: true,
            hydrated: true,
            option_count: rescue.option_count,
            observation_required: true,
            reason: `rescued_${rescue.site}`,
          };
        }
        applyTrueEscalation(response, effectiveCtx, 'NO_HYPOTHESIS_EDGE_FOR_CONFIRMED_OBSERVATIONS');
        return { promoted: false, hydrated: false, option_count: 0, observation_required: false, reason: 'true_escalation_no_db_clarification' };
      }

      // No confirmed observations AND no options loadable — contract leak.
      // Log loudly (greppable), then try the DB rescue and fall back to a true
      // escalation instead of failing the whole farmer request with HTTP 500.
      console.error(
        `[OBSERVATION_CONTRACT] OBSERVATION_CONTRACT_VIOLATION: empty_options type=CLARIFICATION_QUESTION crop=${effectiveCtx.cropCode ?? '?'} trace_id=${effectiveCtx.traceId ?? 'n/a'} action=rescue_then_escalate`,
      );
      const rescueNoObs = await attemptDbClarificationRescue(response, effectiveCtx);
      if (rescueNoObs.rescued) {
        return {
          promoted: true,
          hydrated: true,
          option_count: rescueNoObs.option_count,
          observation_required: true,
          reason: `rescued_${rescueNoObs.site}`,
        };
      }
      applyTrueEscalation(response, effectiveCtx, 'EMPTY_CLARIFICATION_NO_DB_OPTIONS');
      return { promoted: false, hydrated: false, option_count: 0, observation_required: false, reason: 'true_escalation_empty_options' };
    }
    injectOptions(response, options);
    stampMetadata(response, options.length);
    console.log(
      `[OBSERVATION_REQUIRED_HYDRATED] trace=${ctx.traceId ?? 'n/a'} reason=empty_clarification_options crop=${ctx.cropCode ?? '?'} stage=${ctx.growthStage ?? '?'} options=${options.length}`,
    );
    return { promoted: false, hydrated: true, option_count: options.length, observation_required: true, reason: 'hydrated_empty_options' };
  }

  // ── Case C: DECISION_PROVIDED with no actionable content → promote.
  if (type === 'DECISION_PROVIDED') {
    // Knowledge replies contain facts, not treatment actions. Their DB provider
    // may legitimately return a short crop-master label; length is not evidence
    // of an empty answer. Require the provider result as well as its source tag
    // so an arbitrary message cannot bypass the decision contract.
    const knowledge = response?.decision_output?.knowledge_result;
    const isKnowledgeReply = response?.decision_output?.metadata?.response_source === 'KNOWLEDGE_PLANE'
      && knowledge?.handled === true
      && typeof knowledge.response === 'string'
      && knowledge.response.trim().length > 0;
    if (isKnowledgeReply) {
      return { promoted: false, hydrated: false, option_count: 0, observation_required: false, reason: 'knowledge_response_present' };
    }

    const hasPrimary = !!response?.decision_output?.primary_decision;
    const hasSecondary = Array.isArray(response?.decision_output?.secondary_actions)
      && response.decision_output.secondary_actions.length > 0;
    const commFullText = response?.communication?.main_message?.full_text;
    const hasCommText = commFullText && Object.values(commFullText).some(
      (v: any) => typeof v === 'string' && v.trim().length > 40,
    );

    if (!hasPrimary && !hasSecondary && !hasCommText) {
      const options = await loadObservationSelectorOptions(effectiveCtx);
      if (options.length === 0) {
        // Q1/Q2 — DB rescue first, escalation only as absolute last resort.
        if (realObservationCount > 0) {
          const missing = missingSsotField(effectiveCtx);
          if (missing) {
            console.error(
              `[INVARIANT_VIOLATION] site=OBSERVATION_CONTRACT_DEGRADE reason=SSOT_LOCK_LOST field=${missing} trace=${effectiveCtx.traceId ?? 'n/a'}`,
            );
            return { promoted: false, hydrated: false, option_count: 0, observation_required: false, reason: 'ssot_lock_lost_degrade_skipped' };
          }
          console.warn(
            `[OBSERVATION_CONTRACT_DEGRADE] trace=${effectiveCtx.traceId ?? 'n/a'} from=DECISION_PROVIDED reason=stage_fallback_no_rules_after_confirmed_observations crop=${effectiveCtx.cropCode} stage=${effectiveCtx.growthStage} das=${effectiveCtx.daysSinceSowing} intent=${effectiveCtx.intentCode} real_observations=${realObservationCount}`,
          );
          const rescue = await attemptDbClarificationRescue(response, effectiveCtx);
          if (rescue.rescued) {
            return {
              promoted: true,
              hydrated: true,
              option_count: rescue.option_count,
              observation_required: true,
              reason: `rescued_${rescue.site}`,
            };
          }
          applyTrueEscalation(response, effectiveCtx, 'NO_RULES_MATCHED_AFTER_OBSERVATION');
          return { promoted: false, hydrated: false, option_count: 0, observation_required: false, reason: 'true_escalation_no_db_clarification' };
        }

        console.error(
          `[OBSERVATION_CONTRACT] OBSERVATION_CONTRACT_VIOLATION: empty_options type=DECISION_PROVIDED reason=no_recommendations crop=${effectiveCtx.cropCode ?? '?'} trace_id=${effectiveCtx.traceId ?? 'n/a'} action=rescue_then_escalate`,
        );
        const rescueNoObs = await attemptDbClarificationRescue(response, effectiveCtx);
        if (rescueNoObs.rescued) {
          return {
            promoted: true,
            hydrated: true,
            option_count: rescueNoObs.option_count,
            observation_required: true,
            reason: `rescued_${rescueNoObs.site}`,
          };
        }
        applyTrueEscalation(response, effectiveCtx, 'EMPTY_DECISION_NO_DB_OPTIONS');
        return { promoted: false, hydrated: false, option_count: 0, observation_required: false, reason: 'true_escalation_empty_decision' };
      }
      promoteToClarification(response, options, effectiveCtx);
      stampMetadata(response, options.length);
      console.log(
        `[OBSERVATION_REQUIRED_PROMOTED] trace=${ctx.traceId ?? 'n/a'} reason=decision_provided_empty crop=${ctx.cropCode ?? '?'} stage=${ctx.growthStage ?? '?'} options=${options.length}`,
      );
      return { promoted: true, hydrated: true, option_count: options.length, observation_required: true, reason: 'promoted_empty_decision' };
    }
  }

  // ── Case D: DIAGNOSTIC_ESCALATION with no options → promote to
  if (type === 'DIAGNOSTIC_ESCALATION' && existingOptions.length === 0) {
    const options = await loadObservationSelectorOptions(effectiveCtx);
    if (options.length === 0) {
      // Q2 — DB fallback questions before conceding an empty escalation card.
      const fallbackRescue = await attemptDbClarificationRescue(response, effectiveCtx);
      if (fallbackRescue.rescued) {
        return {
          promoted: true,
          hydrated: true,
          option_count: fallbackRescue.option_count,
          observation_required: true,
          reason: `rescued_${fallbackRescue.site}`,
        };
      }
      if (realObservationCount > 0) {
        console.warn(
          `[OBSERVATION_CONTRACT_TRUE_ESCALATION] trace=${effectiveCtx.traceId ?? 'n/a'} reason=no_db_clarification_available intent=${effectiveCtx.intentCode} crop=${effectiveCtx.cropCode} stage=${effectiveCtx.growthStage}`,
        );
      }
      // No DB evidence surface at all — leave escalation as-is (better than
      // synthesising options in TypeScript). Log for curator triage.
      console.warn(
        `[OBSERVATION_REQUIRED_PROMOTE_SKIPPED] trace=${ctx.traceId ?? 'n/a'} reason=diagnostic_escalation_no_iom_or_rules crop=${ctx.cropCode ?? '?'} intent=${ctx.intentCode ?? '?'}`,
      );
      return { promoted: false, hydrated: false, option_count: 0, observation_required: false, reason: 'diagnostic_escalation_no_options_available' };
    }

    promoteToClarification(response, options, effectiveCtx);
    stampMetadata(response, options.length);
    response.metadata.graph_reason = ctx.graphReason || 'INSUFFICIENT_EVIDENCE';
    console.log(
      `[OBSERVATION_REQUIRED_PROMOTED] trace=${ctx.traceId ?? 'n/a'} reason=diagnostic_escalation_empty crop=${ctx.cropCode ?? '?'} intent=${ctx.intentCode ?? '?'} stage=${ctx.growthStage ?? '?'} options=${options.length} graph_reason=${response.metadata.graph_reason}`,
    );
    return { promoted: true, hydrated: true, option_count: options.length, observation_required: true, reason: 'promoted_diagnostic_escalation' };
  }

  return { promoted: false, hydrated: false, option_count: 0, observation_required: false, reason: null };
}

function extractConfirmedObservationCodes(response: any): string[] {
  const out: string[] = [];
  const push = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) push(item);
      return;
    }
    if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>;
      push(record.observation_code ?? record.observation_key ?? record.code ?? record.value);
      return;
    }
    const code = String(value ?? '').trim();
    if (code) out.push(code);
  };

  push(response?.metadata?.real_observations);
  push(response?.metadata?.confirmed_observations);
  push(response?.metadata?.confirmedObservationCodes);
  push(response?.metadata?.mapped_observation);
  push(response?.metadata?.selected_graph_node?.observation_code);
  push(response?.decision_output?.metadata?.real_observations);
  push(response?.decision_output?.metadata?.confirmed_observations);
  push(response?.decision_output?.metadata?.confirmedObservationCodes);
  push(response?.decision_output?.metadata?.mapped_observation);
  push(response?.decision_output?.metadata?.selected_graph_node?.observation_code);

  return Array.from(new Set(out));
}

function injectOptions(response: any, options: ObservationOption[]): void {
  response.question = response.question && typeof response.question === 'object' ? response.question : {};
  response.question.options = options;
  if (response.communication && typeof response.communication === 'object') {
    response.communication.options = options;
  }
}

function promoteToClarification(
  response: any,
  options: ObservationOption[],
  ctx: ObservationContractContext,
): void {
  response.type = 'CLARIFICATION_QUESTION';
  response.question = {
    question_id: `obs_required_${Date.now()}`,
    text_en: 'To help diagnose your crop issue, please select what you observe:',
    options,
    scope: 'OBSERVATION_REQUIRED',
    source: 'hypothesis_graph',
  };
  response.communication = response.communication && typeof response.communication === 'object'
    ? response.communication
    : {};
  response.communication.options = options;
}

function stampMetadata(response: any, optionCount: number): void {
  response.metadata = response.metadata && typeof response.metadata === 'object' ? response.metadata : {};
  response.metadata.orchestrator_type = 'CLARIFICATION_QUESTION';
  if (!response.metadata.selectionType) response.metadata.selectionType = 'MULTIPLE_CHOICE';
  response.metadata.observation_source = response.metadata.observation_source || 'hypothesis_graph';
  response.metadata.observation_required = true;
  response.metadata.observation_option_count = optionCount;
}

