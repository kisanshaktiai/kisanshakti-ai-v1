// CHANGE LOG (newest first)
// 2026-12-26 (2) — Type contract only: the AI registry client is read once and checked before the model call, so a
//   missing credential returns the same ran=false empty result the step already returns when it cannot run.
// 2026-12-26 — New. Sign understanding for the neuro-symbolic decision brain graph (owner's design, step 2).
//   The language model reads the farmer's own message, in the farmer's own language, and says which of the
//   crop's signs the farmer is describing. It understands by MEANING: there is no word list, no translation
//   step and no word-by-word matching anywhere in this file.
//   What keeps it honest is symbolic and comes from the database:
//     - the model may answer only with codes from the crop's own sign list (observation_master rows that the
//       crop's causes use); any other code is discarded;
//     - each answer carries the model's confidence; the Decision Brain's policy (system_config
//       `decision_policy`) turns it into evidence, a confirm question to the farmer, or nothing;
//     - a sign the farmer says is NOT present is returned separately, so it can remove causes.
//   The model never names a cause, a product or a number.
//   Live case behind this file (wheat, 23 and 25 Dec 2026): the farmer wrote the signs in the question, the
//   brain kept only the question type, counted zero signs and showed cards for unrelated causes.
//   No crop, sign, stage or language is named here. The sign list and its texts come from hypothesis_master,
//   hypothesis_conditions, observation_master and observation_translations; the model from AI registry
//   task `brain.nlu`.

import { callAITask } from '../../_shared/aiConfig.ts';
import { aiRegistryClient } from '../utils/db-ssot/ai-registry-client.ts';
import { type DecisionPolicy, signBand } from '../decision/decision-policy.ts';

export interface SignCandidate {
  /** observation_master.observation_code, lower case. */
  readonly code: string;
  /** Meaning shown to the model: the database texts for the sign (farmer language, English, description). */
  readonly text: string;
}

export interface UnderstoodSign {
  readonly code: string;
  /** The model's confidence that the farmer's words describe this sign, 0..1. */
  readonly confidence: number;
  /** The farmer's words the model pointed at. Kept for the log and for later training; never used as a check. */
  readonly words: string;
}

export interface SignUnderstanding {
  /** Signs the farmer stated, confident enough to be evidence. */
  readonly accepted: UnderstoodSign[];
  /** Signs the farmer may have meant; the brain asks the farmer to confirm them. */
  readonly to_confirm: UnderstoodSign[];
  /** Signs the farmer said are not present. */
  readonly denied: UnderstoodSign[];
  /** False when the step could not run (no sign list, model failed); the turn then continues without it. */
  readonly ran: boolean;
}

const EMPTY: SignUnderstanding = Object.freeze({ accepted: [], to_confirm: [], denied: [], ran: false });

/** Most signs taken from one message; a longer answer from the model is cut here. */
const MAX_SIGNS_PER_LIST = 8;
/** One read per crop and language per 10 minutes (edge instance memory), like the land-environment cache. */
const CANDIDATE_TTL_MS = 10 * 60 * 1000;
const _candidateCache = new Map<string, { at: number; rows: SignCandidate[] }>();

/**
 * Symbolic side of the step. Pure: no database, no model.
 * Keeps only codes from the database list, clamps the confidence, and sorts each sign into its band by policy.
 * A sign both stated and denied in one answer is treated as unsure and goes to the confirm list.
 */
export function sortUnderstoodSigns(
  candidates: readonly SignCandidate[],
  modelAnswer: unknown,
  policy: DecisionPolicy,
): { accepted: UnderstoodSign[]; to_confirm: UnderstoodSign[]; denied: UnderstoodSign[] } {
  const allowed = new Set(candidates.map((c) => String(c.code).toLowerCase()));
  const read = (rows: unknown): UnderstoodSign[] => {
    const out: UnderstoodSign[] = [];
    const seen = new Set<string>();
    for (const r of (Array.isArray(rows) ? rows : [])) {
      const code = String((r as any)?.code ?? '').trim().toLowerCase();
      if (!code || !allowed.has(code) || seen.has(code)) continue;
      const raw = Number((r as any)?.confidence);
      if (!Number.isFinite(raw)) continue;
      seen.add(code);
      out.push({ code, confidence: Math.max(0, Math.min(1, raw)), words: String((r as any)?.words ?? '').trim().slice(0, 200) });
      if (out.length >= MAX_SIGNS_PER_LIST) break;
    }
    return out;
  };
  const stated = read((modelAnswer as any)?.stated);
  const deniedRaw = read((modelAnswer as any)?.denied);
  const statedCodes = new Set(stated.map((s) => s.code));
  const deniedCodes = new Set(deniedRaw.map((s) => s.code));

  const accepted: UnderstoodSign[] = [];
  const to_confirm: UnderstoodSign[] = [];
  const denied: UnderstoodSign[] = [];
  for (const s of stated) {
    if (deniedCodes.has(s.code)) { to_confirm.push(s); continue; }
    const band = signBand(s.confidence, policy);
    if (band === 'ACCEPT') accepted.push(s);
    else if (band === 'CONFIRM') to_confirm.push(s);
  }
  for (const d of deniedRaw) {
    if (statedCodes.has(d.code)) continue;
    // A denial removes causes, so it needs the same confidence as an accepted sign.
    if (signBand(d.confidence, policy) === 'ACCEPT') denied.push(d);
  }
  return { accepted, to_confirm, denied };
}

/**
 * The crop's own sign nodes: every farmer-observable sign that a cause of this crop uses.
 * `cropCodes` are the spellings to try for the crop (the caller passes what the land context holds).
 */
export async function loadSignCandidates(
  supabase: any,
  cropCodes: readonly string[],
  language: string,
): Promise<SignCandidate[]> {
  const crops = [...new Set(cropCodes.map((c) => String(c ?? '').trim().toLowerCase()).filter(Boolean))];
  if (crops.length === 0) return [];
  const lang = String(language || 'en').trim().toLowerCase();
  const cacheKey = `${crops.join(',')}|${lang}`;
  const hit = _candidateCache.get(cacheKey);
  if (hit && Date.now() - hit.at < CANDIDATE_TTL_MS) return hit.rows;

  const { data: causes, error: causeErr } = await supabase
    .from('hypothesis_master')
    .select('hypothesis_id')
    .eq('is_active', true)
    .in('crop_code', [...crops, 'all', 'universal']);
  if (causeErr) throw new Error(`hypothesis_master: ${causeErr.message}`);
  const causeIds: string[] = [...new Set((causes ?? []).map((r: any) => String(r.hypothesis_id)).filter(Boolean))] as string[];
  if (causeIds.length === 0) return [];

  const { data: conds, error: condErr } = await supabase
    .from('hypothesis_conditions')
    .select('condition_key')
    .eq('condition_type', 'OBSERVATION')
    .eq('is_quarantined', false)
    .in('hypothesis_id', causeIds);
  if (condErr) throw new Error(`hypothesis_conditions: ${condErr.message}`);
  const codes: string[] = [...new Set((conds ?? []).map((r: any) => String(r.condition_key ?? '').trim().toLowerCase()).filter(Boolean))] as string[];
  if (codes.length === 0) return [];

  const { data: master, error: masterErr } = await supabase
    .from('observation_master')
    .select('observation_code, description, is_active, is_farmer_observable')
    .in('observation_code', codes);
  if (masterErr) throw new Error(`observation_master: ${masterErr.message}`);

  const { data: labels, error: labelErr } = await supabase
    .from('observation_translations')
    .select('observation_code, language_code, display_text')
    .in('observation_code', codes)
    .in('language_code', [...new Set([lang, 'en'])]);
  if (labelErr) throw new Error(`observation_translations: ${labelErr.message}`);
  const labelByCode = new Map<string, { own?: string; en?: string }>();
  for (const l of (labels ?? []) as any[]) {
    const code = String(l.observation_code ?? '').toLowerCase();
    const text = String(l.display_text ?? '').trim();
    if (!code || !text) continue;
    const slot = labelByCode.get(code) ?? {};
    if (String(l.language_code).toLowerCase() === lang) slot.own = slot.own ?? text;
    if (String(l.language_code).toLowerCase() === 'en') slot.en = slot.en ?? text;
    labelByCode.set(code, slot);
  }

  const rows: SignCandidate[] = [];
  for (const m of (master ?? []) as any[]) {
    if (m.is_active === false || m.is_farmer_observable !== true) continue;
    const code = String(m.observation_code ?? '').toLowerCase();
    const lab = labelByCode.get(code) ?? {};
    const parts = [lab.own, lab.en, String(m.description ?? '').trim()].filter((p) => !!p);
    const text = [...new Set(parts)].join(' | ');
    if (code && text) rows.push({ code, text });
  }
  rows.sort((a, b) => a.code.localeCompare(b.code));
  _candidateCache.set(cacheKey, { at: Date.now(), rows });
  return rows;
}

const SYSTEM_PROMPT =
  'You read a farmer\'s message for a crop advisory system and say which field signs the farmer is describing. ' +
  'The message can be in any language, any dialect, any script, typed or spoken, with spelling mistakes. ' +
  'Understand it by its meaning, the way a field agronomist who speaks that language would. ' +
  'You are given a list of signs for the farmer\'s crop. Each sign has a code and a description of what it means. ' +
  'Task: return the signs from the list that the farmer says he sees (stated), and the signs from the list that the farmer says are not there (denied). ' +
  'For each sign give your confidence from 0 to 1 that the farmer\'s words mean exactly that sign. ' +
  'Be exact about detail: when the farmer\'s words fit a sign only in general, and listed signs differ in a detail the farmer did not give ' +
  '(which part of the plant, which leaves, which colour or pattern, how much of the field), return each fitting sign with a confidence below 0.8 instead of choosing one. ' +
  'Return a sign only for something the farmer reports about the crop or field. A question, a wish, a crop stage or a thing the farmer plans to do is not a sign. ' +
  'Do not add a sign because it usually comes together with another one. Do not name or guess a cause, a pest, a disease or a treatment. ' +
  'Use only codes from the list. If the message reports nothing from the list, return empty lists. ' +
  'For each sign also copy the farmer\'s words you relied on into "words". ' +
  'Answer with JSON only, in this shape: ' +
  '{"stated":[{"code":"<code from the list>","confidence":0.0,"words":"<farmer\'s words>"}],' +
  '"denied":[{"code":"<code from the list>","confidence":0.0,"words":"<farmer\'s words>"}]}';

export interface UnderstandSignsInput {
  supabase: any;
  farmerMessage: string;
  cropCodes: readonly string[];
  language: string;
  policy: DecisionPolicy;
  traceId: string;
}

/**
 * The signs the farmer's message states, may mean, or denies — by meaning, from the crop's own sign list.
 * Never throws: when the step cannot run the result has ran=false and empty lists, and the brain asks as before.
 */
export async function understandStatedSigns(input: UnderstandSignsInput): Promise<SignUnderstanding> {
  const message = String(input.farmerMessage ?? '').trim();
  if (!message) return EMPTY;
  try {
    const candidates = await loadSignCandidates(input.supabase, input.cropCodes, input.language);
    if (candidates.length === 0) {
      console.log(`[SIGN_UNDERSTANDING] trace=${input.traceId} sign_list=0 crops=[${input.cropCodes.join(',')}] → skipped`);
      return EMPTY;
    }
    const db = aiRegistryClient();
    if (!db) {
      console.warn(`[SIGN_UNDERSTANDING] trace=${input.traceId} no AI registry credentials → skipped`);
      return EMPTY;
    }
    const list = candidates.map((c) => `${c.code}: ${c.text}`).join('\n');
    const r = await callAITask({
      db,
      task: 'brain.nlu',
      functionName: 'ai-agriculture-chat',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: `Signs for this crop:\n${list}\n\nFarmer's message:\n${message}` },
      ],
      maxOutputTokens: 500,
      temperature: 0.1,
      attemptTimeoutMs: 4000,
      timeoutMs: 4000,
      metadata: { caller: 'understandStatedSigns' },
    });
    if (!r.ok) {
      console.warn(`[SIGN_UNDERSTANDING] trace=${input.traceId} model_failed=${r.errorClass} → none`);
      return EMPTY;
    }
    let jsonStr = r.content.trim();
    if (jsonStr.startsWith('```')) {
      jsonStr = jsonStr.replace(/```json?\n?/g, '').replace(/```/g, '').trim();
    }
    const parsed = JSON.parse(jsonStr);
    const sorted = sortUnderstoodSigns(candidates, parsed, input.policy);
    const show = (rows: UnderstoodSign[]) => rows.map((s) => `${s.code}@${s.confidence.toFixed(2)}`).join(',');
    console.log(
      `[SIGN_UNDERSTANDING] trace=${input.traceId} model=${r.modelKey} sign_list=${candidates.length} ` +
      `accepted=[${show(sorted.accepted)}] to_confirm=[${show(sorted.to_confirm)}] denied=[${show(sorted.denied)}] ` +
      `policy(accept=${input.policy.sign_accept_confidence},confirm=${input.policy.sign_confirm_confidence})`,
    );
    return { ...sorted, ran: true };
  } catch (e) {
    console.warn(`[SIGN_UNDERSTANDING] trace=${input.traceId} failed (${e instanceof Error ? e.message : String(e)}) → none`);
    return EMPTY;
  }
}
