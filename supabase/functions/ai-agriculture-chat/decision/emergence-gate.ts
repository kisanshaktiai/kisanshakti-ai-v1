/**
 * ═══════════════════════════════════════════════════════════════════════════
 * EMERGENCE GATE — no plant-symptom diagnosis before the crop can have come up.
 * ───────────────────────────────────────────────────────────────────────────
 * CHANGE LOG (newest first)
 *   2026-12-21 UTC — Initial (approved by the owner 2026-12-21: "no leaf questions before the
 *     earliest Indian emergence day"). A farmer's symptom question (yellow leaves, spots, wilting …)
 *     on a field whose crop cannot have come up yet gets a short explanation instead of plant
 *     observation cards. Example that started it: wheat sown 3 days earlier was shown lower-leaf
 *     and upper-leaf yellowing cards.
 *
 * WHAT DECIDES (all from the database, nothing agronomic in this file)
 *   1. system_config `emergence_gate` (JSON). Missing or `enabled` not true → the gate is off.
 *        {
 *          "enabled":             true,
 *          "clarification_modes": ["SYMPTOM_DRIVEN", ...],   observation_intent_master.clarification_mode
 *                                                            values the gate applies to
 *          "exempt_intents":      ["EMERGENCE_FAILURE", ...], intents that make sense before emergence
 *                                                            (seed, soil, water, weeds, animals …)
 *          "param_statuses":      ["reviewed", "approved"]    germination_gate_params.verification_status
 *                                                            values whose days may be used
 *        }
 *   2. public.check_germination_gate(land) — the same function the proactive germination question uses:
 *      the land's crop (crop-context authority), the sowing anchor date and whether emergence is already
 *      recorded (farmer confirmation or an applied observation transition).
 *   3. germination_gate_params.question_prompt_min_day for the crop (soil texture of the land first,
 *      then 'any'): the earliest day after sowing on which the crop can be up, from published Indian
 *      sources (source_id). Read whether or not is_enabled is set: is_enabled switches on the stage hold
 *      in resolve_crop_phenology and the proactive question; the published earliest day is a fact either
 *      way.
 *
 * THE GATE APPLIES ONLY WHEN ALL OF THESE HOLD
 *   - the turn's intent has a clarification_mode in the list and is not exempt;
 *   - the land has a crop, an unambiguous sowing anchor, and emergence is not recorded
 *     (gate state is neither 'confirmed' nor 'failure_suspected');
 *   - a usable earliest day exists for the crop, and the whole days since the anchor are below it.
 *   Anything missing, unreadable or failing → the gate does not apply and the turn runs exactly as before.
 *
 * TEXT
 *   The farmer text comes from system_config `emergence_pending_<lang>` (fallback `emergence_pending_en`).
 *   Placeholders: {crop} (crops table display name for the language), {sow_date} (DD-MM-YYYY), {das},
 *   {min_day}. No template → the gate does not apply (no text is ever written in code).
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { getConfigJson, getConfigRaw } from '../utils/db-ssot/system-config-cache.ts';
import { getCropDisplayName } from '../utils/crop-names-cache.ts';

export interface EmergenceGateConfig {
  enabled?: boolean;
  clarification_modes?: string[];
  exempt_intents?: string[];
  param_statuses?: string[];
}

export interface EmergenceGateInput {
  supabase: any;
  landId: string | null | undefined;
  intentCode: string | null | undefined;
  clarificationMode: string | null | undefined;
  traceId?: string;
  /** For tests only. Default: now. */
  now?: Date;
  /** For tests only. Default: system_config `emergence_gate`. */
  config?: EmergenceGateConfig;
}

export interface EmergenceGateResult {
  applies: boolean;
  reason: string;
  crop_code?: string;
  anchor_date?: string;
  das?: number;
  min_day?: number;
  max_day?: number | null;
  params_source?: string | null;
  gate_state?: string;
}

const upper = (v: unknown) => String(v ?? '').trim().toUpperCase();
const lower = (v: unknown) => String(v ?? '').trim().toLowerCase();

/** Whole days from the anchor date (YYYY-MM-DD) to `now`, or null when the date is unreadable. */
export function wholeDaysSince(anchorDate: string, now: Date): number | null {
  const t = new Date(`${String(anchorDate).slice(0, 10)}T00:00:00Z`).getTime();
  if (!Number.isFinite(t)) return null;
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.floor((today - t) / 86400000);
}

/**
 * Pure decision on already-read data. Exported for tests.
 * `gate` is the JSON returned by check_germination_gate; `params` are germination_gate_params rows
 * for the crop.
 */
/** Why the turn's intent is outside the gate, or null when the gate may apply to it. Exported for tests. */
export function intentOutsideGate(
  config: EmergenceGateConfig,
  intentCode: string | null | undefined,
  clarificationMode: string | null | undefined,
): string | null {
  if (config?.enabled !== true) return 'gate_disabled';
  const modes = (config.clarification_modes ?? []).map(upper);
  const mode = upper(clarificationMode);
  if (!mode || !modes.includes(mode)) return `mode_not_gated:${mode || 'none'}`;
  const intent = upper(intentCode);
  if (!intent) return 'no_intent';
  if ((config.exempt_intents ?? []).map(upper).includes(intent)) return `intent_exempt:${intent}`;
  return null;
}

export function decideEmergenceGate(args: {
  config: EmergenceGateConfig;
  intentCode: string | null | undefined;
  clarificationMode: string | null | undefined;
  gate: any;
  cropCode: string;
  params: Array<{ soil_texture: string | null; question_prompt_min_day: number | null; question_prompt_max_day: number | null; source_id: string | null; verification_status: string | null }>;
  now: Date;
}): EmergenceGateResult {
  const { config, gate, params, now } = args;
  const outside = intentOutsideGate(config, args.intentCode, args.clarificationMode);
  if (outside) return { applies: false, reason: outside };

  if (!gate || typeof gate !== 'object') return { applies: false, reason: 'no_gate_result' };
  const state = lower(gate.state);
  if (state === 'not_applicable') return { applies: false, reason: `gate_not_applicable:${gate.reason ?? ''}`, gate_state: state };
  if (state === 'confirmed') return { applies: false, reason: 'emergence_recorded', gate_state: state };
  if (state === 'failure_suspected') return { applies: false, reason: 'farmer_reported_no_emergence', gate_state: state };

  const anchor = gate?.signal?.anchor ?? null;
  if (anchor?.needs_farmer_clarification === true) return { applies: false, reason: 'anchor_needs_clarification', gate_state: state };
  const anchorDate = anchor?.anchor_date ? String(anchor.anchor_date).slice(0, 10) : '';
  if (!anchorDate) return { applies: false, reason: 'no_anchor_date', gate_state: state };

  const crop = lower(args.cropCode);
  if (!crop) return { applies: false, reason: 'no_crop', gate_state: state };

  const statuses = (config.param_statuses ?? []).map(lower);
  const usable = (params ?? []).filter((p) =>
    p && Number.isInteger(p.question_prompt_min_day) && (p.question_prompt_min_day as number) >= 0 &&
    statuses.includes(lower(p.verification_status)),
  );
  if (usable.length === 0) return { applies: false, reason: 'no_published_emergence_day', crop_code: crop, gate_state: state };
  // Same preference as check_germination_gate: the land's own soil texture first, then 'any'.
  const texture = lower(gate?.signal?.soil_texture) || 'any';
  const row = usable.find((p) => lower(p.soil_texture) === texture) ?? usable.find((p) => lower(p.soil_texture) === 'any');
  if (!row) return { applies: false, reason: 'no_row_for_texture', crop_code: crop, gate_state: state };

  const das = wholeDaysSince(anchorDate, now);
  if (das == null || das < 0) return { applies: false, reason: 'anchor_in_future_or_unreadable', crop_code: crop, anchor_date: anchorDate, gate_state: state };

  const minDay = row.question_prompt_min_day as number;
  const base = {
    crop_code: crop, anchor_date: anchorDate, das, min_day: minDay,
    max_day: row.question_prompt_max_day ?? null, params_source: row.source_id ?? null, gate_state: state,
  };
  if (das >= minDay) return { applies: false, reason: 'past_earliest_emergence_day', ...base };
  return { applies: true, reason: 'before_earliest_emergence_day', ...base };
}

/** Reads the data and decides. Never throws: any failure means the gate does not apply. */
export async function evaluateEmergenceGate(input: EmergenceGateInput): Promise<EmergenceGateResult> {
  const trace = input.traceId ?? 'n/a';
  try {
    const config = input.config ?? getConfigJson<EmergenceGateConfig>('emergence_gate', {});
    // Cheap checks first, so a non-symptom turn costs no database call.
    const outside = intentOutsideGate(config, input.intentCode, input.clarificationMode);
    if (outside) return { applies: false, reason: outside };
    if (!input.landId) return { applies: false, reason: 'no_land' };

    const { data: gate, error: gateErr } = await input.supabase.rpc('check_germination_gate', { p_land_id: input.landId });
    if (gateErr) {
      console.warn(`[EMERGENCE_GATE] trace=${trace} check_germination_gate error=${gateErr.message} → not applied`);
      return { applies: false, reason: 'gate_rpc_error' };
    }

    // The crop comes from the same crop-context authority check_germination_gate uses.
    let cropCode = lower((gate as any)?.crop);
    if (!cropCode) {
      const { data: ctxRows, error: ctxErr } = await input.supabase.rpc('resolve_crop_context', { p_land_id: input.landId });
      if (ctxErr) {
        console.warn(`[EMERGENCE_GATE] trace=${trace} resolve_crop_context error=${ctxErr.message} → not applied`);
        return { applies: false, reason: 'crop_context_error' };
      }
      const ctx = Array.isArray(ctxRows) ? ctxRows[0] : ctxRows;
      cropCode = lower(ctx?.crop_code);
    }

    let params: any[] = [];
    if (cropCode) {
      const { data, error } = await input.supabase
        .from('germination_gate_params')
        .select('soil_texture, question_prompt_min_day, question_prompt_max_day, source_id, verification_status')
        .eq('crop_code', cropCode);
      if (error) {
        console.warn(`[EMERGENCE_GATE] trace=${trace} germination_gate_params error=${error.message} → not applied`);
        return { applies: false, reason: 'params_error' };
      }
      params = data ?? [];
    }

    const result = decideEmergenceGate({
      config, intentCode: input.intentCode, clarificationMode: input.clarificationMode,
      gate, cropCode, params, now: input.now ?? new Date(),
    });
    console.log(
      `[EMERGENCE_GATE] trace=${trace} applies=${result.applies} reason=${result.reason} intent=${upper(input.intentCode)} ` +
      `crop=${result.crop_code ?? cropCode ?? '-'} das=${result.das ?? '-'} min_day=${result.min_day ?? '-'} ` +
      `state=${result.gate_state ?? '-'} source=${result.params_source ?? '-'}`,
    );
    return result;
  } catch (e) {
    console.warn(`[EMERGENCE_GATE] trace=${trace} non-fatal: ${(e as Error)?.message ?? e} → not applied`);
    return { applies: false, reason: 'exception' };
  }
}

/** DD-MM-YYYY from YYYY-MM-DD (numbers only, the same in every language). */
export function formatAnchorDate(anchorDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(anchorDate));
  return m ? `${m[3]}-${m[2]}-${m[1]}` : String(anchorDate);
}

/** The farmer text, or null when no template exists for the language or English. */
export function renderEmergenceMessage(result: EmergenceGateResult, language: string): { text: string; lang_used: string } | null {
  const lang = lower(language) || 'en';
  let langUsed = lang;
  let tpl = String(getConfigRaw<string>(`emergence_pending_${lang}`, '') ?? '').trim();
  if (!tpl) {
    tpl = String(getConfigRaw<string>('emergence_pending_en', '') ?? '').trim();
    langUsed = 'en';
  }
  if (!tpl) return null;
  const crop = result.crop_code ? getCropDisplayName(result.crop_code, langUsed) : '';
  const text = tpl
    .split('{crop}').join(crop)
    .split('{sow_date}').join(result.anchor_date ? formatAnchorDate(result.anchor_date) : '')
    .split('{das}').join(String(result.das ?? ''))
    .split('{min_day}').join(String(result.min_day ?? ''));
  return { text, lang_used: langUsed };
}
