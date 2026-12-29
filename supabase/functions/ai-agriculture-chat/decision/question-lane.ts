/**
 * CHANGE LOG (newest first)
 * 2026-12-29 UTC (2) — scheduleRuleDueNow: "due today" needs a short day window (setting question_due_window_days). Rules without
 *   days, or open for many weeks, answered "which fertiliser, how much" with a micronutrient mix in place of the crop's dose.
 *   A dose that stands only in the dose column is shown under the rule's text.
 * 2026-12-29 UTC — For question types in `question_any_time_types` (insurance, schemes, price, next crop) the crop's age does not matter.
 *   The fit scale is explained to the AI, and its limit is a setting of its own (question_pick_min_fit).
 *   A state rule that names a national rule in `supersedes_rule_id` replaces it in that state.
 * 2026-12-28 UTC (2) — factsAreEnough: for which question types a live fact is the whole answer (question_facts_enough).
 * 2026-12-28 UTC — New. Answers a question that reports no problem on the crop ("which variety", "when to spray", "what is
 * the price", "how do I treat the seed"). Before, most of these ended in one fixed sentence.
 *
 *   1 facts   the tables set up for the question type (decision/field-facts.ts)
 *   2 rules   approved rules of this crop that fit the land's region and sowing method, each marked now / later / earlier
 *             from its own stage and age window
 *   3 AI      reads the farmer's question and names the rules on that list that answer it. It can only pick from the list.
 *   4 answer  the picked rules' own texts with their timing, and the facts. Nothing else.
 *
 * Not offered here: diagnosis and gate rules, block rules, and pesticides (they need a confirmed cause, see spray-gate.ts).
 * A weedicide is offered only inside its own window.
 */
import { callAITask } from '../../_shared/aiConfig.ts';
import { aiRegistryClient } from '../utils/db-ssot/ai-registry-client.ts';
import { getConfigJson, getConfigRaw, preloadSystemConfig } from '../utils/db-ssot/system-config-cache.ts';
import { phiInvariantOr, SERVABILITY_OR } from '../data/rule-repository.ts';
import { farmerSafeActionText, isDiagnosisRule } from '../utils/farmer-text-filter.ts';
import { stageCompatibility } from './stage-symbol-resolver.ts';
import { hasDoseWords, hasFormulation, isChemicalRow, readSprayGate } from './spray-gate.ts';
import { loadFieldWaterCheck } from './field-water-check.ts';
import { readQuestionFacts } from './field-facts.ts';
import { filterScheduleCandidatesByIntent, selectContextRules } from './context-rule-selector.ts';

export interface QuestionInput {
  supabase: any; question: string; intent: string; cropCode: string; growthStage: string | null; das: number | null;
  cultivationMethod: string | null; regionCode: string | null; landId: string | null; language: string; traceId: string;
}
export type When = 'now' | 'later' | 'earlier' | 'any_time';
export interface RuleOption { rule_id: string; category: string; text: string; when: When; from_day: number | null; priority: number;
  /** the problems this rule treats (treatment links); empty = ordinary crop work */
  treats: string[];
  /** what the rule is about, its own cause text */
  about: string }
export interface QuestionAnswer { blocks: string[]; rule_ids: string[]; facts: string[]; candidates: number; ai_read: boolean }

const ANY = ['all', 'any', 'universal', '*', ''];
const low = (v: unknown) => String(v ?? '').trim().toLowerCase();
const list = (v: unknown): string[] => (Array.isArray(v) ? v : v ? [v] : []).map(low).filter(Boolean);
/** How many rules the AI sees; the nearest in time come first. */
const MAX_OPTIONS = 70;
const MAX_PICKS = 3;
const TEXT_SHOWN_TO_AI = 170;

/** Pure. Where a rule stands in time for this land. `stageStart` = first day of each stage of the crop. */
export function timingOf(row: any, land: { stage: string | null; das: number | null; crop: string }, stageStart: ReadonlyMap<string, number>): { when: When; from_day: number | null } {
  const stages = [...new Set([...list(row.stage_applicable), ...list(row.growth_stage)])];
  const anyStage = stages.length === 0 || stages.some((s) => ANY.includes(s));
  const lo = row.crop_age_days_min ?? null, hi = row.crop_age_days_max ?? null;
  if (anyStage && lo === null && hi === null) return { when: 'any_time', from_day: null };
  const starts = stages.map((s) => stageStart.get(s)).filter((n): n is number => typeof n === 'number');
  const from = lo ?? (starts.length ? Math.min(...starts) : null);
  const compat = !anyStage && land.stage ? stageCompatibility(low(land.stage), stages, land.crop) : null;
  const stageOk = anyStage || !!(compat && (compat.exact || compat.family));
  const ageOk = land.das === null || ((lo === null || land.das >= lo) && (hi === null || land.das <= hi));
  if (stageOk && ageOk) return { when: 'now', from_day: from };
  if (land.das !== null && starts.some((n) => n > land.das!) && (hi === null || hi > land.das)) return { when: 'later', from_day: Math.min(...starts.filter((n) => n > land.das!)) };
  if (land.das !== null && lo !== null && lo > land.das) return { when: 'later', from_day: lo };
  return { when: 'earlier', from_day: from };
}

/** Question types whose answer does not depend on the crop's age: no "time has passed", and no task that is due today takes their place. */
export const isAnyTimeType = (intent: string): boolean => getConfigJson<string[]>('question_any_time_types', []).includes(intent);

async function loadOptions(q: QuestionInput): Promise<RuleOption[]> {
  await preloadSystemConfig(q.supabase); // the waiting-period filter reads system_config
  const crop = low(q.cropCode), method = low(q.cultivationMethod), region = String(q.regionCode ?? '').trim().toUpperCase();
  const [scope, rules, stages, causes] = await Promise.all([
    q.supabase.from('direct_intent_rule_scope').select('rule_category').eq('intent_code', q.intent).eq('is_active', true),
    q.supabase.from('decision_rules')
      .select('rule_id, category, cause, action_text, reason_text, action_type, rule_intent, trigger_class, supersedes_rule_id, growth_stage, stage_applicable, crop_age_days_min, crop_age_days_max, cultivation_method_applicable, region_code, priority, active_ingredient, dosage_per_acre, input_class, etl_applicable')
      .eq('is_active', true).or(SERVABILITY_OR).or(phiInvariantOr()).in('crop_code', [crop, crop.toUpperCase()]).limit(1000),
    q.supabase.from('crop_stage_master').select('growth_stage, das_min, cultivation_method, crop_cycle, is_active').eq('crop_code', crop).limit(200),
    q.supabase.from('hypothesis_master').select('*').eq('crop_code', crop).eq('is_active', true).limit(200),
  ]);
  // rule → the problems it treats, in the farmer's language when the name is stored
  const treats = new Map<string, string[]>();
  const nameOf = new Map<string, string>((causes?.data ?? []).map((c: any) => [String(c.hypothesis_id), String(c[`cause_name_${low(q.language)}`] || c.cause_name_en || '').trim()]));
  if (nameOf.size > 0) {
    const links = await q.supabase.from('hypothesis_rule_mapping').select('hypothesis_id, rule_id').eq('link_role', 'treatment').in('hypothesis_id', [...nameOf.keys()]).limit(2000);
    if (links?.error) throw new Error(links.error.message);
    for (const l of (links?.data ?? [])) { const n = nameOf.get(String(l.hypothesis_id)); if (n) treats.set(String(l.rule_id), [...(treats.get(String(l.rule_id)) ?? []), n]); }
  }
  if (rules?.error) throw new Error(rules.error.message);
  const wanted = new Set([...list((scope?.data ?? []).map((r: any) => r.rule_category)), ...list(getConfigJson<Record<string, string[]>>('question_rule_scope', {})?.[q.intent])]);
  const start = new Map<string, number>();
  for (const s of (stages?.data ?? [])) {
    const m = low(s.cultivation_method);
    if (s.is_active === false || s.das_min === null || s.crop_cycle === 'ratoon' || (!ANY.includes(m) && m !== method)) continue;
    const k = low(s.growth_stage); if (!start.has(k) || s.das_min < start.get(k)!) start.set(k, Number(s.das_min));
  }
  const anyTime = isAnyTimeType(q.intent);
  const gate = readSprayGate();
  const out: RuleOption[] = [];
  // a rule that names the rule it replaces takes its place, but only where it applies itself (state dose instead of the national one)
  const inRegion = (r: any) => !r.region_code || String(r.region_code).trim().toUpperCase() === region;
  const replaced = new Set((rules?.data ?? []).filter(inRegion).map((r: any) => String(r.supersedes_rule_id ?? '')).filter(Boolean));
  for (const r of (rules?.data ?? [])) {
    if (replaced.has(String(r.rule_id))) continue;
    const category = low(r.category);
    const text = farmerSafeActionText(r.action_text, r);
    if (!text || isDiagnosisRule(r) || /gate|governance|system|clarification|data_quality/.test(category)) continue;
    if (/BLOCK|AVOID/.test(String(r.action_type ?? '').toUpperCase()) || low(r.rule_intent) === 'block' || r.trigger_class === 'CONTEXT_BLOCK') continue;
    if (wanted.size > 0 && !wanted.has(category)) continue;
    if (!inRegion(r)) continue;
    const methods = list(r.cultivation_method_applicable);
    if (methods.length > 0 && !methods.some((m) => ANY.includes(m) || m === method)) continue;
    const t: ReturnType<typeof timingOf> = anyTime ? { when: 'any_time', from_day: null } : timingOf(r, { stage: q.growthStage, das: q.das, crop }, start);
    if (isChemicalRow(r, gate) || hasFormulation(text)) { if (category !== 'weed' || t.when !== 'now') continue; }
    // a pest or disease rule with a dose in its words but no product column: the checks cannot see its product, so it waits for the cause
    if (/^(pest|disease)$/.test(category) && hasDoseWords(text)) continue;
    out.push({ rule_id: String(r.rule_id), category, text: withDose(text, r), ...t, priority: Number(r.priority ?? 0), treats: treats.get(String(r.rule_id)) ?? [], about: String(r.cause ?? '').replace(/\s+/g, ' ').trim() });
  }
  const rank: Record<When, number> = { now: 0, any_time: 1, later: 2, earlier: 3 };
  const dist = (o: RuleOption) => (q.das === null || o.from_day === null ? 0 : Math.abs(o.from_day - q.das));
  return out.sort((a, b) => rank[a.when] - rank[b.when] || dist(a) - dist(b) || a.priority - b.priority || a.rule_id.localeCompare(b.rule_id)).slice(0, MAX_OPTIONS);
}

const SYSTEM =
  'You match a farmer\'s question to approved advice for his crop. The question can be in any language, dialect or script, with spelling mistakes. ' +
  'You get a numbered list of approved advice texts. Return the numbers of the texts that answer what the farmer asks. ' +
  'A text answers the question only when a farmer who asked it would say "yes, that is what I wanted to know". ' +
  'A text that is only about the same crop, or about a neighbouring subject, does not answer it. ' +
  'A text marked "only for" is a treatment for a crop that already has that problem. Choose it only when the farmer asks about that problem, or asks how to control such problems. ' +
  'A text whose "about" names a shortage, pest or disease is such a treatment too. Never choose one for a general question about fertiliser, water or work to do. ' +
  'Prefer texts marked now over later, and later over earlier. Return at most 3 numbers, the best first. ' +
  'When no text answers the question, return an empty list. That is a correct and common result. ' +
  'Do not answer the question yourself. Answer with JSON only: {"answers":[{"n":1,"fit":0.0}]} where fit is: ' +
  '0.9 = it answers the question directly; 0.7 = it answers part of it, or answers a general question for one common case; ' +
  '0.4 = same subject, but not what he asked; 0.1 = something else. ' +
  'A general question about controlling pests or diseases is answered in part by each text that controls a common one. ' +
  'A question about the next crop is answered by a text about crop rotation.';

/** Pure. Keeps only numbers from the list with enough fit. */
export function readPicks(answer: unknown, options: ReadonlyArray<RuleOption>, minFit: number): RuleOption[] {
  const out: RuleOption[] = [];
  for (const a of (Array.isArray((answer as any)?.answers) ? (answer as any).answers : [])) {
    const o = options[Number(a?.n) - 1];
    if (o && Number(a?.fit) >= minFit && !out.includes(o)) out.push(o);
  }
  return out.slice(0, MAX_PICKS);
}

async function pick(q: QuestionInput, options: RuleOption[], minFit: number): Promise<RuleOption[] | null> {
  const db = aiRegistryClient();
  if (!db || options.length === 0) return options.length === 0 ? [] : null;
  const lines = options.map((o, i) => `${i + 1}. [${o.when === 'any_time' ? 'any time' : o.when}] (${o.category.replace(/_/g, ' ')}${o.treats.length ? `; only for: ${o.treats.slice(0, 3).join(', ')}` : ''}) ${o.about ? `[about: ${o.about.slice(0, 100)}] ` : ''}${o.text.replace(/\s+/g, ' ').slice(0, TEXT_SHOWN_TO_AI)}`);
  const r = await callAITask({
    db, task: 'brain.nlu', functionName: 'ai-agriculture-chat',
    messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: `Crop: ${q.cropCode}\nApproved advice:\n${lines.join('\n')}\n\nFarmer's question:\n${q.question}` }],
    maxOutputTokens: 200, temperature: 0.1, attemptTimeoutMs: 5000, timeoutMs: 9000, metadata: { caller: 'questionLane' },
  });
  if (!r.ok) { console.warn(`[QUESTION_LANE] trace=${q.traceId} model_failed=${r.errorClass}`); return null; }
  try { return readPicks(JSON.parse(r.content.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')), options, minFit); }
  catch { console.warn(`[QUESTION_LANE] trace=${q.traceId} answer_not_json`); return null; }
}

/** Pure. The rule's own text with its timing, for the farmer. */
export function ruleBlock(o: RuleOption, das: number | null): string {
  if (o.treats.length > 0 && o.category !== 'weed') return `Only when your crop has ${o.treats.slice(0, 3).join(', ')}:\n${o.text}`;
  if (o.when === 'later' && o.from_day !== null) {
    return `Not now. This is for later, from about day ${o.from_day}${das !== null ? `, in about ${o.from_day - das} days` : ''}:\n${o.text}`;
  }
  if (o.when === 'earlier') return `The time for this has passed on your crop. For your information:\n${o.text}`;
  return o.text;
}

/** The lowest fit that is shown: a text that answers at least a part of the question. */
export const questionMinFit = (): number => { const n = Number(getConfigRaw<unknown>('question_pick_min_fit', 0.6)); return n > 0 && n <= 1 ? n : 0.6; };

/** Facts and approved rules that answer the question. blocks is empty when nothing answers it; null = it could not be checked. Never throws. */
export async function answerQuestion(q: QuestionInput, minFit: number): Promise<QuestionAnswer | null> {
  try {
    const factsP = readQuestionFacts(q.intent, { ...q });
    // a water question also gets the check from the field's own rain, soil and watering records
    const waterP = loadFieldWaterCheck(q.supabase, { landId: q.landId ?? '', intentCode: q.intent, language: low(q.language), cropLabel: q.cropCode, traceId: q.traceId })
      .catch((e) => { console.error(`[QUESTION_LANE] trace=${q.traceId} water_check_failed err=${(e as Error).message}`); return null; });
    const options = await loadOptions(q);
    const [facts, picked, water] = await Promise.all([factsP, pick(q, options, minFit), waterP]);
    if (water) { facts.blocks.push([water.header, ...water.blocks.map((b) => b.text)].join('\n')); facts.sources.push('water_check'); }
    const rules = picked ?? [];
    // an "earlier" text is only background, so it is left out when a better one exists
    const shown = rules.some((r) => r.when !== 'earlier') ? rules.filter((r) => r.when !== 'earlier') : rules;
    console.log(`[QUESTION_LANE] trace=${q.traceId} intent=${q.intent} crop=${q.cropCode} options=${options.length} ` +
      `now=${options.filter((o) => o.when === 'now').length} picked=[${rules.map((r) => `${r.rule_id}:${r.when}`).join(',')}] facts=[${facts.sources.join(',')}] facts_empty=[${facts.asked.filter((k) => !facts.sources.includes(k)).join(',')}] ai_read=${picked !== null}`);
    if (picked === null && facts.blocks.length === 0) return null; // the AI could not read it: not the same as "nothing stored"
    return { blocks: [...shown.map((r) => ruleBlock(r, q.das)), ...facts.blocks], rule_ids: shown.map((r) => r.rule_id), facts: facts.sources, candidates: options.length, ai_read: picked !== null };
  } catch (e) {
    console.error(`[QUESTION_LANE] trace=${q.traceId} failed err=${(e as Error).message}`);
    return null;
  }
}

/** Pure. True when the rule has a first and a last day of its own, at most `maxDays` apart. */
export function isShortWindow(row: any, maxDays: number): boolean {
  const lo = row?.crop_age_days_min, hi = row?.crop_age_days_max;
  return lo != null && hi != null && Number(hi) - Number(lo) <= (Number.isFinite(maxDays) && maxDays >= 0 ? maxDays : 15);
}

/** Pure. The rule's text; its product and dose are added when no figure of the dose stands in the text. */
export function withDose(text: string, row: any): string {
  const product = String(row?.active_ingredient ?? '').trim(), dose = String(row?.dosage_per_acre ?? '').trim();
  if (!product) return text; // without a product the dose column holds other notes ("loan facility")
  const figures = dose.match(/\d+(?:\.\d+)?/g) ?? [];
  if (figures.length === 0 || figures.some((n) => new RegExp(`(?<![\\d.])${n.replace('.', '\\.')}(?![\\d]|\\.\\d)`).test(text))) return text;
  return `${text}\nDose per acre: ${product} - ${dose}`;
}

/** 'due' = a schedule rule of this question type with a short day window is due today, and the schedule lane answers with its card.
 *  'open' = only rules without days or with a long window are open; the schedule lane answers only when the AI could not read the list. */
export async function scheduleRuleDueNow(q: QuestionInput): Promise<'due' | 'open' | null> {
  if (isAnyTimeType(q.intent)) return null;
  const { data } = await q.supabase.from('direct_intent_rule_scope').select('rule_category').eq('intent_code', q.intent).eq('is_active', true);
  const cats = new Set(list((data ?? []).map((r: any) => r.rule_category)));
  if (cats.size === 0) return null;
  const now = await selectContextRules(q.supabase, {
    cropCode: q.cropCode, growthStage: q.growthStage, das: q.das, cultivationMethod: q.cultivationMethod, regionCode: q.regionCode, traceId: q.traceId } as any);
  const own = now.applicable.filter((r: any) => cats.has(low(r?.category)));
  if (own.length === 0) return null;
  const kept = await filterScheduleCandidatesByIntent(q.supabase, own, q.intent, q.cropCode, q.traceId);
  if (kept.kept.length === 0) return null;
  return kept.kept.some((r: any) => isShortWindow(r, Number(getConfigRaw<unknown>('question_due_window_days', 15)))) ? 'due' : 'open';
}

/** True when the live facts answer this question type by themselves. Without the setting every type counts as answered. */
export function factsAreEnough(intent: string): boolean {
  const l = getConfigJson<string[]>('question_facts_enough', []);
  return !Array.isArray(l) || l.length === 0 || l.includes(intent);
}

/** True when this question type belongs to this lane: it asks for advice or a fact and reports no problem on the crop. */
export function isQuestionIntent(intent: string, clarificationMode: string | null | undefined): boolean {
  const has = (key: string) => (getConfigJson<Record<string, string[]>>(key, {})?.[intent] ?? []).length > 0;
  return ['DIRECT', 'NONE'].includes(String(clarificationMode ?? '').toUpperCase()) || has('question_fact_sources') || has('question_rule_scope');
}
