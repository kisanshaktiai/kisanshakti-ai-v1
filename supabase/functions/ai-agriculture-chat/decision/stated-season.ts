// Note: docs/changelog.
// A field without a running crop season: what the farmer himself says about crop, date and method in this chat.
// The AI only reads his words; crop, method and date are checked here, and the stage comes from the database calendar.
import { callAITask } from '../../_shared/aiConfig.ts';
import { aiRegistryClient } from '../utils/db-ssot/ai-registry-client.ts';
import { getConfigRaw } from '../utils/db-ssot/system-config-cache.ts';

export interface StatedSeason {
  land_id: string; crop_code: string | null; method: string | null; cycle: string | null;
  sow_date: string | null; transplant_date: string | null; complete: boolean;
  /** the question that waits for these facts */
  open_question: string | null; photo_id: string | null;
}
export interface CropOption { crop_code: string; names: string[]; methods: { code: string; cycle: string; names: string[]; last_day: number; nursery_days: number | null }[] }
export interface SeasonRead { crop: string | null; method: string | null; date: string | null; date_is: 'sowing' | 'transplanting'; asks: boolean; needs_standing_crop: boolean; type: string | null }
export type SeasonStep =
  | { kind: 'ready'; state: StatedSeason; question: string }
  | { kind: 'question'; state: StatedSeason; crop: string; type: string; question: string }
  | { kind: 'ask'; state: StatedSeason; missing: ('crop' | 'date' | 'method')[] };

const low = (v: unknown) => String(v ?? '').trim().toLowerCase();
const flat = (v: unknown) => low(v).normalize('NFC').replace(/[\s,.;:!?।'"-]+/g, ' ').trim();
const DAY = 864e5;
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
/** Today's date in India. */
export const todayInIndia = (): string => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);

/** Pure. Keeps only what is on the lists and what stands in the farmer's own words. */
export function readSeasonAnswer(raw: any, message: string, crops: ReadonlyArray<CropOption>, types: ReadonlySet<string>, today: string): SeasonRead {
  const said = (w: unknown) => { const f = flat(w); return f.length > 0 && flat(message).includes(f); };
  const crop = crops.find((c) => c.crop_code === low(raw?.crop)) && said(raw?.crop_words) ? low(raw.crop) : null;
  const method = said(raw?.method_words) ? low(raw?.method) || null : null;
  let date: string | null = said(raw?.date_words) && /^\d{4}-\d{2}-\d{2}$/.test(String(raw?.date ?? '')) && !Number.isNaN(Date.parse(raw.date)) ? raw.date : null;
  if (date && date > today) { // "10 July" said in January is last year's July
    date = `${Number(date.slice(0, 4)) - 1}${date.slice(4)}`;
    if (date > today || Number.isNaN(Date.parse(date))) date = null;
  }
  const type = String(raw?.type ?? '').trim().toUpperCase();
  return { crop, method, date, date_is: raw?.date_is === 'transplanting' ? 'transplanting' : 'sowing', asks: raw?.asks === true,
    needs_standing_crop: raw?.needs_standing_crop !== false, type: types.has(type) ? type : null };
}

/** Pure. What to do next with what is known. `recorded` = the crop last recorded for the field. */
export function nextSeasonStep(a: { prev: StatedSeason | null; read: SeasonRead; message: string; landId: string; recorded: string | null; photoId: string | null; crops: ReadonlyArray<CropOption>; today: string }): SeasonStep {
  const { prev, read } = a;
  const question = read.asks || !prev?.open_question ? a.message : prev.open_question;
  const known = (c: string | null | undefined) => (c && a.crops.some((o) => o.crop_code === c) ? c : null);
  const crop = read.crop ?? known(prev?.crop_code) ?? known(low(a.recorded));
  const sameCrop = !read.crop || read.crop === prev?.crop_code;
  const state: StatedSeason = {
    land_id: a.landId, crop_code: crop, method: null, cycle: null,
    sow_date: sameCrop ? prev?.sow_date ?? null : null, transplant_date: sameCrop ? prev?.transplant_date ?? null : null,
    complete: false, open_question: question, photo_id: a.photoId ?? (read.asks ? null : prev?.photo_id ?? null),
  };
  if (crop && read.asks && !read.needs_standing_crop && read.type) return { kind: 'question', state: { ...state, open_question: null }, crop, type: read.type, question };
  const option = a.crops.find((o) => o.crop_code === crop);
  const wanted = read.method ?? (sameCrop ? prev?.method : null);
  const method = option?.methods.find((m) => m.code === wanted) ?? (option?.methods.length === 1 ? option.methods[0] : null);
  if (method) { state.method = method.code; state.cycle = method.cycle; }
  if (read.date) {
    if (read.date_is === 'transplanting') { state.transplant_date = read.date; state.sow_date = null; } else { state.sow_date = read.date; state.transplant_date = null; }
  }
  const last = Math.max(...(method ? [method] : option?.methods ?? []).map((m) => m.last_day), 0);
  const start = state.sow_date ?? state.transplant_date;
  // a date from an earlier season is not the crop that stands in the field now
  if (start && last > 0 && daysBetween(start, a.today) > last * 1.5) { state.sow_date = null; state.transplant_date = null; }
  const missing: ('crop' | 'date' | 'method')[] = [];
  if (!crop) missing.push('crop');
  if (!state.sow_date && !state.transplant_date) missing.push('date');
  if (crop && !method) missing.push('method');
  if (missing.length > 0) return { kind: 'ask', state, missing };
  if (method!.nursery_days !== null) { // a crop raised in a nursery first: the other date follows from the nursery's length
    if (!state.sow_date) state.sow_date = addDays(state.transplant_date!, -method!.nursery_days);
    else if (!state.transplant_date && daysBetween(state.sow_date, a.today) > method!.nursery_days) state.transplant_date = addDays(state.sow_date, method!.nursery_days);
  } else if (!state.sow_date) state.sow_date = state.transplant_date;
  return { kind: 'ready', state: { ...state, complete: true, open_question: null }, question };
}

const SYSTEM =
  'You read what a farmer writes about the crop on his field. The message can be in any language or script, with spelling mistakes. Only read. Never guess and never advise. ' +
  'Return JSON only: {"crop":code or null,"crop_words":"","date":"YYYY-MM-DD" or null,"date_words":"","date_is":"sowing" or "transplanting","method":code or null,"method_words":"",' +
  '"asks":true or false,"needs_standing_crop":true or false,"type":code or null}. ' +
  'crop: the crop he names, a code from the crop list. method: how it was planted, a code from that crop\'s methods; null when he does not say it. ' +
  'date: the day it was sown, planted or transplanted. Work out "two months ago" from today\'s date. When he gives only a month, take its 15th day. Null when he gives no such date. ' +
  'The *_words fields hold the exact words of the message you read it from. ' +
  'asks: true when the message holds a question or a problem, false when it only gives crop, date or method. ' +
  'needs_standing_crop: false only when the answer does not depend on a crop growing in the field now: which variety, when or how to sow, seed rate, seed treatment, land preparation, price, scheme, next crop. ' +
  'True for every problem on a crop and for what to do now. type: the question type from the list that fits best, null for a problem on the crop.';

/** Crops that have a stage calendar, with their methods. */
export async function loadCropOptions(supabase: any): Promise<CropOption[]> {
  const [stages, crops, methods] = await Promise.all([
    supabase.from('crop_stage_master').select('crop_code, growth_stage, cultivation_method, crop_cycle, das_max, das_reference, stage_node_type').eq('is_active', true).limit(1000),
    supabase.from('crops').select('value, label, label_mr, label_hi').limit(500),
    supabase.from('cultivation_method_master').select('method_code, method_name_en, method_name_mr, method_name_hi').limit(100),
  ]);
  if (stages?.error) throw new Error(stages.error.message);
  const namesOf = (r: any, k: string[]) => k.map((x) => String(r?.[x] ?? '').trim()).filter(Boolean);
  const cropName = new Map<string, string[]>((crops?.data ?? []).map((c: any) => [low(c.value), namesOf(c, ['label', 'label_mr', 'label_hi'])]));
  const methodName = new Map<string, string[]>((methods?.data ?? []).map((m: any) => [low(m.method_code), namesOf(m, ['method_name_en', 'method_name_mr', 'method_name_hi'])]));
  const out = new Map<string, CropOption>();
  for (const s of (stages?.data ?? [])) {
    const crop = low(s.crop_code), code = low(s.cultivation_method);
    if (!crop || !code || code === 'any' || ['operational', 'alias'].includes(low(s.stage_node_type))) continue;
    const o = out.get(crop) ?? { crop_code: crop, names: cropName.get(crop) ?? [crop], methods: [] };
    let m = o.methods.find((x) => x.code === code);
    if (!m) { m = { code, cycle: low(s.crop_cycle), names: methodName.get(code) ?? [code], last_day: 0, nursery_days: null }; o.methods.push(m); }
    m.last_day = Math.max(m.last_day, Number(s.das_max ?? 0));
    if (low(s.das_reference) === 'nursery_sowing' && low(s.growth_stage).includes('nursery')) m.nursery_days = Math.max(m.nursery_days ?? 0, Number(s.das_max ?? 0));
    out.set(crop, o);
  }
  return [...out.values()];
}

/** Null when the AI could not read it. */
export async function readSeasonWords(message: string, prev: StatedSeason | null, crops: ReadonlyArray<CropOption>, types: ReadonlyArray<string>, traceId: string): Promise<SeasonRead | null> {
  const db = aiRegistryClient();
  if (!db) return null;
  const today = todayInIndia();
  const lines = crops.map((c) => `${c.crop_code} (${c.names.join(', ')})${c.methods.length > 1 ? ` methods: ${c.methods.map((m) => `${m.code} (${m.names.join(', ')})`).join('; ')}` : ''}`);
  const r = await callAITask({
    db, task: 'brain.nlu', functionName: 'ai-agriculture-chat',
    messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: `Today: ${today}\nCrops:\n${lines.join('\n')}\nQuestion types: ${types.join(', ')}\n` +
      `${prev?.open_question ? 'He was just asked for the crop, the date and the method.\n' : ''}\nFarmer's message:\n${message}` }],
    maxOutputTokens: 250, temperature: 0, attemptTimeoutMs: 5000, timeoutMs: 9000, metadata: { caller: 'statedSeason' },
  });
  if (!r.ok) { console.warn(`[STATED_SEASON] trace=${traceId} model_failed=${r.errorClass}`); return null; }
  try { return readSeasonAnswer(JSON.parse(r.content.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')), message, crops, new Set(types), today); }
  catch { console.warn(`[STATED_SEASON] trace=${traceId} answer_not_json`); return null; }
}

/** The question back to the farmer, from the texts in system_config. Null when the texts are not stored. */
export function seasonAskText(step: Extract<SeasonStep, { kind: 'ask' }>, crops: ReadonlyArray<CropOption>, language: string): string | null {
  const lang = low(language).split('-')[0];
  const text = (key: string) => [lang, 'en'].map((l) => getConfigRaw<unknown>(`${key}_${l}`, '')).find((t) => typeof t === 'string' && t.trim()) as string | undefined;
  const option = crops.find((c) => c.crop_code === step.state.crop_code);
  const at = lang === 'mr' ? 1 : lang === 'hi' ? 2 : 0;
  const name = (n: string[] | undefined, code: string) => n?.[at] ?? n?.[0] ?? code;
  const parts: (string | undefined)[] = [];
  if (step.missing.includes('crop')) parts.push(text('season_ask_crop_and_date'));
  else if (step.missing.includes('date')) parts.push(text('season_ask_date'));
  if (step.missing.includes('method')) parts.push(text('season_ask_method'));
  if (parts.length === 0 || parts.some((p) => !p)) return null;
  return parts.join('\n').replaceAll('{crop}', name(option?.names, option?.crop_code ?? '')).replaceAll('{methods}', (option?.methods ?? []).map((m) => name(m.names, m.code)).join(', '));
}
