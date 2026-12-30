// CHANGE LOG
// 2026-12-30 — (1) A card is written on the clock its stage is counted from. The writer got the day of the nursery sowing for
//   every card, so a transplanted crop was told "161 to 258 days after sowing" for work 136 to 233 days after planting.
//   The due day and the window now come with the event they are counted from. (2) A number the source writes as a word
//   ("two months later", "a second time") may be written in digits. (3) A refused card is told exactly which number or name
//   was wrong, so that the second writing can put it right.
// 2026-12-29 — NO LINE OF A CARD MAY BE LOST. The check compared only the acting quantities, so a card could drop a
//   whole sentence and pass: a planting card kept the advice for another season and lost the farmer's own, and the
//   micronutrients vanished from the fertilizer card. Now (1) the source lines are numbered and the model says which
//   lines each step carries; a card that leaves a line out, or the numbers of a line, is refused; (2) a refused card
//   is written once more, with the reason, before it falls back; (3) units, "to" in a range and other ordinary words
//   must be in the farmer's language (kg, g, ml, L, cm, mm stay); (4) the safety lines of a card are written in his
//   language too.
// 2026-10-03 — key pool (AI control plane Phase 2a): the API key for each request comes from
//   pickAIKey() (ai_key_slot — several keys per provider, free-pool-first, one key cooled per 429)
//   instead of getAPIKey(); "configured" means hasAIProviderKey(). The ledger row records which key
//   slot and pool the call used. Retry rules, chunking and the fact boundary unchanged.
// 2026-10-02 — review fix (ledger accuracy): lastStatus is reset per model and lastModel is set only once a
//   request is issued, so a failure row names the model that actually failed with its own status; the
//   error class comes from classifyAIFailure (404 ⇒ model_retired, not contract_rejected).
// 2026-09-27 — AI model SSOT: provider/model chain from the AI model registry task schedule.compose
//   (resolveAITaskChain) instead of getScheduleProviderChain(); request from the model's catalog
//   contract (buildTaskRequest) with the same knobs buildAIRequest sent (8000 tokens, temperature 0
//   where allowed, reasoning "none" where accepted, JSON mode on gemini/lovable only). Retry rules,
//   chunking and the fact boundary unchanged. Each composeChunk call → one ai_model_metrics row.
// 2026-09-09 — v1.0.0 SINGLE-PASS FARMER-LANGUAGE COMPOSITION. Replaces the assemble-in-English-
//   then-translate cycle for schedule generation.
//
//   OLD: deterministic English sentences → narrate.ts rewrote them into the farmer's language →
//        second pass → 5-minute sweep. Two LLM jobs over the same content, a "translation pending"
//        state the farmer could see, and drift between the English text and its translation.
//
//   NEW: the generator's STRUCTURED FACTS (what, when, how much, in how much water, why, wait
//        before harvest) are handed to the model once, together with the farmer's language, and the
//        model writes the farmer-facing text directly in that language. There is no English
//        intermediate to translate, so there is nothing to re-translate.
//
//   HARNESS (why this is safer than translating, not less safe): the old check compared the
//   translation against an English STRING. This one validates against the FACTS themselves —
//   every quantity, unit, dose, date, day number, PHI and product name supplied must appear in the
//   composed text, unchanged, and nothing numeric may appear that was not supplied. The model
//   chooses only words, never a number, never a product, never a timing. Anything that fails is
//   rejected and the task falls back to its deterministic text with needs_translation, exactly as
//   before — the existing sweep then remains the safety net.
//
//   The database stores agronomic prose in English by design — it is not duplicated per language.
//   Rendering that meaning into the farmer's language is explicitly this model's job, stated in the
//   prompt, and the fact boundary below is what makes it safe to delegate.
//   Language handling is by MEANING, not by word lists: the target language is passed as a code and
//   the instruction tells the model to write as a village extension officer speaking that language.
//   No language-specific vocabulary, no crop-specific wording, lives in this file.

import { buildTaskRequest, classifyAIFailure, getAPIEndpoint, hasAIProviderKey, mergeAIRouteParams, noteAIKeyResponse, pickAIKey, readAIUsage, recordAITaskCall, resolveAITaskChain, type AICatalogModel, type AIKeyPick, type AIProvider, type AIRouteParams } from "../../_shared/aiConfig.ts";
import { languageLabel, wrongSameScriptLanguage } from "./language-guard.ts";
// deno-lint-ignore no-explicit-any
export interface ComposeAIContext { db: { from(table: string): any }; farmerId?: string | null }
type ComposeRoute = { chain: AICatalogModel[]; params: AIRouteParams; emergency: boolean };

export const COMPOSER_VERSION = "farmer-language-composer@1.3.0";

const CHUNK_SIZE = 4;
const MAX_CONCURRENCY = 5;
/** A second writing of refused cards is started only when at least this much of the budget is left. */
const SECOND_PASS_MIN_MS = 8_000;
const MAX_OUTPUT_TOKENS = 8_000;
const COMPOSE_BUDGET_MS = 90_000;
const RETRY_DELAYS_MS = [2_000, 5_000];

/** The facts a task is built from. Everything here is DB-derived; the model may not alter any of it. */
export interface TaskFacts {
  index: number;
  task_type: string;
  stage_name: string | null;
  phase: string | null;
  days_from_sowing: number;
  /** The event the due day and the window are counted from, in plain words (the day the seedlings were planted, for example). */
  counted_from?: string;
  window: { from_das: number | null; to_das: number | null } | null;
  /** Ready-made deterministic text, used as source material AND as the fallback if composition fails. */
  fallback_name: string;
  fallback_description: string;
  fallback_instructions: string[];
  /** Structured, language-neutral values the composed text must preserve exactly. */
  quantity: { value: number; unit: string } | null;
  water_volume: { stage_total_liters: number; per_event_liters: number | null; events: number | null } | null;
  inputs: Array<Record<string, unknown>>;
  product_equivalents: Array<Record<string, unknown>>;
  phi_days: number | null;
  condition: Record<string, unknown> | null;
  recurrence: Record<string, unknown> | null;
  /** Authoritative source prose (DB rule text) the model renders into the farmer's language. */
  source_text: string[];
  /** Safety lines of the card (gloves, drift, label dose). Written in the farmer's language, never merged into the steps. */
  precautions?: string[];
}

export interface ComposedTask { task_name: string; task_description: string; instructions: string[]; precautions?: string[];
  /** Numbers (1-based) of the source lines this text carries, as the model reports them; undefined when it does not say. */
  covers?: number[] }
export interface ComposeResult {
  tasks: ComposedTask[];
  composedIndices: number[];
  composed: boolean;
  composedCount: number;
  totalCount: number;
  reason?: string;
  provider?: AIProvider;
  model?: string;
  timedOut?: boolean;
}

/* ── Fact boundary ─────────────────────────────────────────────────────────── */

const NUM_RE = /\d+(?:[.,]\d+)?/g;
/** A chemical formula (K2O, P2O5, ZnSO4, NH4): its digits are subscripts of the name, not quantities. */
export const FORMULA_RE = /\b(?=[A-Za-z]*\d)(?:[A-Z][a-z]?\d*){2,}\b/g;
/**
 * Numbers a farmer could act on. Formula tokens are removed on BOTH sides of every comparison
 * (supplied facts and composed text), so "K2O" / "P2O5" neither invent a "2" or "5" nor make a
 * correct composition fail, while every real quantity, day and dose is still compared exactly.
 */
export const numbersOf = (s: string) => (s.replace(FORMULA_RE, " ").match(NUM_RE) || []).map((n) => n.replace(",", "."));

/**
 * 2026-12-29 — One kind of digit on a card. The model sometimes wrote the numbers of a card in the digits of its own script
 * digits. The fact check reads the digits 0-9 only, so a correct card was refused and stayed in English (the nitrogen
 * cards), or a card showed both kinds. Every decimal digit of any script becomes 0-9 before the check: Unicode keeps
 * each script's ten digits together, so the value is the distance from the first of its run.
 */
export function plainDigits(value: unknown): string {
  return String(value ?? "").replace(/\p{Nd}/gu, (d) => {
    const at = d.codePointAt(0)!;
    if (at <= 0x39) return d;
    let first = at;
    while (first > at - 9 && /\p{Nd}/u.test(String.fromCodePoint(first - 1))) first -= 1;
    return String(at - first);
  });
}

/** The rule text is English by design; these are its number words. A translator may write them in digits. */
const NUMBER_WORDS: Record<string, string> = {
  one: "1", once: "1", first: "1", two: "2", twice: "2", second: "2", three: "3", thrice: "3", third: "3", four: "4", fourth: "4",
  five: "5", fifth: "5", six: "6", sixth: "6", seven: "7", seventh: "7", eight: "8", eighth: "8", nine: "9", ninth: "9",
  ten: "10", tenth: "10", eleven: "11", twelve: "12",
};
/** Numbers the English source writes as words. They may appear as digits in the translation; they need not. */
export const numberWordsOf = (s: string): string[] => (String(s ?? "").toLowerCase().match(/[a-z]+/g) || []).flatMap((w) => Object.hasOwn(NUMBER_WORDS, w) ? [NUMBER_WORDS[w]] : []);

/** Every number the facts supply, as strings, for exact preservation checks. */
function factNumbers(f: TaskFacts): string[] {
  const out: string[] = [];
  const push = (v: unknown) => { if (v != null && Number.isFinite(Number(v))) out.push(String(Number(v))); };
  // A day before the counted event is a negative number here and "10 days before" on the card.
  const pushDay = (v: number | null) => { push(v); if (v != null && v < 0) push(-v); };
  pushDay(f.days_from_sowing);
  if (f.window) { pushDay(f.window.from_das); pushDay(f.window.to_das); }
  if (f.quantity) push(f.quantity.value);
  if (f.water_volume) { push(f.water_volume.stage_total_liters); push(f.water_volume.per_event_liters); push(f.water_volume.events); }
  push(f.phi_days);
  for (const i of f.inputs) { push(i.dose_value); push(i.water_volume_l_per_acre); }
  for (const p of f.product_equivalents) { push(p.product_kg); push(p.percent); }
  for (const t of [...f.source_text, f.fallback_description, ...f.fallback_instructions]) out.push(...numbersOf(String(t ?? "")), ...numberWordsOf(String(t ?? "")));
  return out;
}

/** Product / grade tokens that must survive verbatim (farmers read these on the bag). */
function factTokens(f: TaskFacts): string[] {
  const out: string[] = [];
  for (const i of f.inputs) for (const k of ["name", "grade", "active_ingredient", "formulation"]) { const v = i[k]; if (typeof v === "string" && v.trim()) out.push(v.trim()); }
  for (const p of f.product_equivalents) { const v = p.product_name; if (typeof v === "string" && v.trim()) out.push(v.trim()); }
  // A unit symbol (kg, ml) stays as printed; a unit word (tonnes, litres) is written in the farmer's language.
  if (f.quantity?.unit && /^[a-z]{1,2}$/i.test(f.quantity.unit)) out.push(f.quantity.unit);
  return [...new Set(out)];
}

/**
 * A composition is accepted only when it is (a) genuinely in the target language, (b) carries every
 * supplied number unchanged, (c) invents no number of its own, and (d) preserves product/grade names.
 */
export function respectsFactBoundary(composed: ComposedTask, f: TaskFacts, language: string): boolean {
  return boundaryProblem(composed, f, language) === null;
}

/** What is wrong with a written card, in words the writer can act on; null when it may be shown. */
export function boundaryProblem(composed: ComposedTask, f: TaskFacts, language: string): string | null {
  const all = [composed.task_name, composed.task_description, ...(composed.instructions ?? [])].join(" \n ");
  if (!all.trim()) return "the card is empty";
  // Per FIELD, not on the joined text: a task_name left in English used to pass because the
  // description carried the script, so farmers saw English card titles marked as translated.
  if (!isTargetLanguage(composed.task_name, language)) return "task_name is not in the requested language";
  if (!isTargetLanguage(composed.task_description, language)) return "task_description is not in the requested language";
  for (const line of composed.instructions ?? []) if (line.trim() && !isTargetLanguage(line, language)) return "a step is not in the requested language";
  // 2026-11-15: a card in ANOTHER language of the same script (Hindi for Marathi) passes the script
  // check above; judged on the whole card by the registered trigram model (language-guard.ts).
  if (wrongSameScriptLanguage(all, language)) return "the card is in another language of the same script";

  const supplied = factNumbers(f);
  const suppliedSet = new Set(supplied);
  const present = numbersOf(all);
  // (c) nothing numeric that was not supplied — the model may not invent a dose, a day or a price.
  const invented = [...new Set(present.filter((n) => !suppliedSet.has(n)))];
  if (invented.length) return `these numbers are not in the supplied facts: ${invented.join(", ")}`;
  // (b) every quantity the farmer must act on is present. Only the acting values are mandatory;
  // day numbers already appear on the card as a date, so they are not required inside the prose.
  const mandatory: string[] = [];
  if (f.quantity) mandatory.push(String(f.quantity.value));
  for (const i of f.inputs) if (i.dose_value != null && Number.isFinite(Number(i.dose_value))) mandatory.push(String(Number(i.dose_value)));
  if (f.phi_days != null) mandatory.push(String(Number(f.phi_days)));
  const presentSet = new Set(present);
  const left = [...new Set(mandatory.filter((m) => !presentSet.has(m)))];
  if (left.length) return `these amounts were left out: ${left.join(", ")}`;
  // (d) product and grade names survive verbatim.
  const lowered = all.toLowerCase();
  const names = factTokens(f).filter((tok) => !lowered.includes(tok.toLowerCase()));
  return names.length ? `these names must stand in the text exactly as supplied: ${names.join(", ")}` : null;
}

/**
 * Source lines that the composed card does not carry. A line counts as carried when the model names it AND most of its
 * numbers stand on the card. The per-acre sentence of a rule is also carried by the line after it that restates the same
 * numbers for the farmer's field.
 */
export function missingLines(composed: ComposedTask, f: TaskFacts): number[] {
  const covers = composed.covers ? new Set(composed.covers) : null;
  const present = new Set(numbersOf([composed.task_name, composed.task_description, ...composed.instructions].join(" \n ")));
  const share = (line: string) => { const n = [...new Set(numbersOf(line))]; return n.length ? n.filter((x) => present.has(x)).length / n.length : 1; };
  return f.source_text.flatMap((line, i) => {
    if (covers && !covers.has(i + 1)) return [i + 1];
    if (share(line) >= 0.5) return [];
    const next = f.source_text[i + 1], own = [...new Set(numbersOf(line))], restated = next ? new Set(numbersOf(next)) : new Set<string>();
    return own.some((x) => restated.has(x)) && share(next) >= 0.4 ? [] : [i + 1];
  });
}

/**
 * Ordinary English words left in text written for another script ("6 feet", "8 to 10", "per cent"). A name in brackets,
 * the task's own product names, chemical formulas, unit symbols and capital-letter codes are not such words.
 */
export function leftoverEnglish(composed: ComposedTask, f: TaskFacts, language: string): string[] {
  if (!SCRIPTS[language]) return [];
  let text = [composed.task_name, composed.task_description, ...composed.instructions, ...(composed.precautions ?? [])].join(" \n ").replace(/\([^()]*\)/g, " ").replace(/\([^()]*\)/g, " ").replace(FORMULA_RE, " ");
  for (const tok of factTokens(f).filter((x) => x.length > 2)) text = text.split(tok).join(" ");
  return [...new Set((text.match(/[A-Za-z][A-Za-z.'-]*/g) || []).filter((w) => w !== w.toUpperCase() && !/^(?:kg|g|gm|mg|ml|l|cm|mm|m|km|ha|pH|hp)\.?$/i.test(w)))];
}

const SCRIPTS: Record<string, RegExp> = {
  hi: /[\u0900-\u097F]/g, mr: /[\u0900-\u097F]/g, pa: /[\u0A00-\u0A7F]/g,
  ta: /[\u0B80-\u0BFF]/g, te: /[\u0C00-\u0C7F]/g, bn: /[\u0980-\u09FF]/g,
  gu: /[\u0A80-\u0AFF]/g, kn: /[\u0C80-\u0CFF]/g, ml: /[\u0D00-\u0D7F]/g,
  or: /[\u0B00-\u0B7F]/g, as: /[\u0980-\u09FF]/g, ur: /[\u0600-\u06FF]/g,
};

/** True when the text is actually written in the target language, not English wearing its label. */
export function isTargetLanguage(value: string, language: string): boolean {
  if (language === "en") return true;
  const target = SCRIPTS[language];
  if (!target) return false;                       // unknown target → fail closed, task stays pending
  const scriptChars = (value.match(target) || []).length;
  if (scriptChars === 0) return false;             // no target script at all is never a translation
  const latinLetters = (value.match(/[A-Za-z]/g) || []).length;
  // Facts (product names, grades, units) are legitimately Latin, so the bar is not "no Latin" but
  // "the sentence itself is in the target language".
  return scriptChars >= Math.max(3, latinLetters * 0.25);
}

/* ── Composition ───────────────────────────────────────────────────────────── */

export type CropContext = Record<string, unknown> | null;
function prompt(chunk: TaskFacts[], language: string, cropContext: CropContext = null, problems: ReadonlyMap<number, string> = new Map()): string {
  return JSON.stringify({
    write_in_language: languageLabel(language),
    audience: "a smallholder farmer who left school early and reads slowly on a small phone",
    voice: "a village agriculture extension officer speaking to him in his own language",
    your_job: [
      "Only the validated selected agronomic facts are authoritative. Other source text is background, not permission to recommend alternate doses or to overcome missing evidence.",
      "YOUR JOB IS TO SAY THE SAME THING TO THE FARMER IN HIS OWN LANGUAGE. Carry the meaning across — do not transliterate English words into the local script, and do not leave English sentences standing.",
      "Every farmer-facing sentence you return (task_name, task_description, instructions) must be written in the requested language. If a sentence in the reference material is English, translating it is part of your job, not a reason to copy it.",
    ],
    rules: [
      "task_name is a short label (a few words) naming the job.",
      "task_description is one plain sentence: what to do and why it matters now.",
      "instructions are short steps: what to do, how, how much, in how much water, and the wait before harvest when one is given.",
      "A whole-stage water depth or stage_total_liters is NOT an irrigation-event dose. Never instruct a farmer to apply it during one visit. Only state an irrigation-event volume if per_event_liters is explicitly validated and provided.",
      "Use the everyday farming word a farmer in that language actually uses for each operation, input and plant part. Prefer the common spoken word over the textbook term.",
      "When the reference material uses a technical or scientific term the farmer may not know, express the meaning in plain words of his language rather than reproducing the term.",
      "Copy every number, product name and fertilizer grade EXACTLY as supplied. Do not convert, round, add or drop a single number.",
      "Every numbered line of source_text_english_translate_its_meaning must be carried by task_description or by a step: its condition (only if, only where), its amounts and its timing included. Leave no line out and do not shorten a line so far that its condition or its amounts are lost. In `from`, give the numbers of the source lines that the sentence carries.",
      "Where one line gives an amount per acre and the next line gives the amount for the farmer's own field, state the amount for his field; the per-acre amount may be left out.",
      "Write every ordinary word in the farmer's language and script: the word between two numbers of a range, per cent, acre, feet, tonnes, litres, hours, minutes, months. Only the symbols kg, g, ml, L, cm, mm and m may stay as they are.",
      "precautions: write each supplied safety line in the farmer's language, one for one, in the same order.",
      "Never introduce a number, dose, product, date or threshold that is not in the supplied facts.",
      // 2026-12-24: one application was written as one step per nutrient and one per product, so a
      // basal dose read like three separate jobs.
      "When one task supplies several inputs (for example several nutrients, each with its product quantity), they are the materials of ONE application on the same day: write ONE step that lists every product with its quantity together, then at most one further step that states the nutrient amounts. Never write a separate step for each nutrient or each product.",
      "For every product, chemical, fertilizer and biological-input name: first write the name as farmers and shops say it in the farmer's language, in that language's own script and with no numerals in it, then directly after it put the name exactly as supplied inside round brackets. The supplied name, with its grade or concentration, appears once, inside the brackets, unchanged. A name that is only a grade of numbers is written once, as supplied.",
      "due_day and window_days are counted from the event named in days_are_counted_from. When you state such a day, name that event and no other: never say sowing for a day counted from planting, or planting for a day counted from sowing.",
      "Translate every ordinary English word, including day, days, week and DAS (days after sowing). Keep only numerals, unit symbols, product names and fertilizer grades exactly as given.",
      "When a condition is supplied, begin the steps with that condition so the farmer knows this is done only if he sees it.",
      "Do not add advice, cautions or agronomy of your own — only what the supplied facts and reference material already say.",
      "One card is one job at one crop stage. Put the steps in the order the farmer does them in the field. Say each thing once: when two supplied lines state the same dose or the same instruction, write it one time.",
      "A crop-check card (task_type monitoring) only tells the farmer what to look for and to get it checked. Never name a pesticide, a dose or a spray on it, even if you know one.",
      "Never output internal codes or English placeholders (words joined by underscores, rule names, 'stage general'). If a supplied line is only such a code, leave it out.",
      ...(cropContext ? [
        "selected_crop is the crop and variety this farmer chose. Every task is for that crop and variety at the growth stage given in the task's `stage`. Never describe the crop in general, another crop or another variety.",
        "task_name says the operation for THIS stage of THIS crop (the stage or the crop name may appear in it when that makes it clearer), not a generic heading.",
        "selected_crop is background only: never copy a number, product, dose or treatment from it unless that exact value is in the task's own supplied facts. Never say a resistant variety cannot get a problem.",
      ] : []),
    ],
    ...(cropContext ? { selected_crop: cropContext } : {}),
    reference_material_is_english_by_design: true,
    tasks: chunk.map((f) => ({
      i: f.index,
      job_type: f.task_type,
      stage: f.stage_name,
      due_day: f.days_from_sowing,
      days_are_counted_from: f.counted_from ?? "the day of sowing",
      window_days: f.window,
      quantity: f.quantity,
      water_volume_liters: f.water_volume,
      inputs: f.inputs,
      product_equivalents: f.product_equivalents,
      wait_days_before_harvest: f.phi_days,
      only_if: f.condition,
      repeat: f.recurrence,
      reference_name_english_do_not_copy: f.fallback_name,
      source_text_english_translate_its_meaning: f.source_text.map((text, n) => ({ n: n + 1, text })),
      precautions: f.precautions ?? [],
      ...(problems.has(f.index) ? { your_last_answer_was_refused_because: problems.get(f.index) } : {}),
    })),
    required_output: { tasks: [{ i: 0, task_name: "", task_description: { text: "", from: [1] }, instructions: [{ text: "", from: [2, 3] }], precautions: [""] }] },
  });
}

type ModelItem = { i: number; task_name?: string; task_description?: unknown; instructions?: unknown; precautions?: unknown };
/** The model's answer as a card. A sentence is a string or { text, from }; without any `from` nothing is claimed about coverage. */
export function readComposed(item: ModelItem, f: TaskFacts): ComposedTask {
  const covers: number[] = []; let says = false;
  const textOf = (v: unknown): string => {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const o = v as { text?: unknown; from?: unknown };
      if (Array.isArray(o.from)) { says = true; covers.push(...o.from.map(Number).filter(Number.isInteger)); }
      return plainDigits(o.text).trim();
    }
    return plainDigits(v).trim();
  };
  const description = textOf(item.task_description);
  const steps = Array.isArray(item.instructions) ? item.instructions.map(textOf).filter(Boolean) : null;
  const safety = Array.isArray(item.precautions) ? item.precautions.map(textOf).filter(Boolean) : [];
  return {
    task_name: plainDigits(item.task_name).trim() || f.fallback_name,
    task_description: description || f.fallback_description,
    instructions: steps ?? [...f.fallback_instructions],
    ...(safety.length ? { precautions: safety } : {}),
    ...(says ? { covers } : {}),
  };
}
const safetyIsWritten = (c: ComposedTask, f: TaskFacts, language: string): boolean => {
  const want = f.precautions ?? [], have = c.precautions ?? [];
  return want.length === have.length && have.every((line, i) => isTargetLanguage(line, language) && numbersOf(want[i]).every((n) => numbersOf(line).includes(n)) && numbersOf(line).every((n) => numbersOf(want[i]).includes(n)));
};

async function composeChunk(chunk: TaskFacts[], language: string, signal: AbortSignal, route: ComposeRoute, ai: ComposeAIContext, cropContext: CropContext = null, problems: ReadonlyMap<number, string> = new Map()): Promise<{ items: ModelItem[]; provider: AIProvider; model: string }> {
  const providers = route.chain.filter((m) => hasAIProviderKey(m.provider));
  let lastError: Error = new Error("MODEL_UNAVAILABLE");
  const callStarted = Date.now(); const attempts: Array<{ model_key: string; outcome: string; http_status?: number; key_slot?: number }> = []; let lastModel: AICatalogModel | null = null; let lastStatus: number | null = null; let lastKey: AIKeyPick | null = null;
  const ledgerFail = async () => { if (lastModel && route.chain.length) await recordAITaskCall(ai.db, { task: "schedule.compose", functionName: "ai-smart-schedule", model: lastModel, modelRequested: route.chain[0], ok: false, errorClass: lastStatus ? classifyAIFailure(lastStatus, "") : lastError.message === "COMPOSE_TIMEOUT" ? "timeout" : lastError.message === "MODEL_EMPTY_RESPONSE" ? "empty_output" : "other", httpStatus: lastStatus, latencyMs: Date.now() - callStarted, farmerId: ai.farmerId ?? null, emergency: route.emergency, metadata: { caller: "composeChunk", attempts, detail: lastError.message }, key: lastKey && lastKey.slot !== null ? { slot: lastKey.slot, pool: lastKey.pool, group: lastKey.group } : null }); };
  for (const m of providers) {
    const provider = m.provider; const model = m.api_model_id; lastModel = m; lastStatus = null;
    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
      // A key cooled down by an earlier 429 is skipped here, so a retry lands on the next key.
      const pick = await pickAIKey(ai.db, m); if (pick.slot === null) break; lastKey = pick;
      try {
        const body = buildTaskRequest(m, [
          { role: "system", content: "You are a village agriculture extension officer writing a farmer's crop schedule in his own language. The agronomic reference material you are given is stored in English by design; rendering its meaning into the farmer's language is your job. Return only valid JSON. Preserve the supplied agricultural fact boundary exactly: never change, add or drop a number, dose, product or date." },
          { role: "user", content: prompt(chunk, language, cropContext, problems) },
        ], mergeAIRouteParams(route.params, { maxOutputTokens: MAX_OUTPUT_TOKENS, temperature: 0, reasoningEffort: "none", jsonModeProviders: ["gemini", "lovable"] }));
        const res = await fetch(getAPIEndpoint(provider), { method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${pick.apiKey}` }, body: JSON.stringify(body), signal }); lastStatus = res.status;
        if (res.status === 429 || res.status >= 500) { if (res.status === 429) noteAIKeyResponse(provider, pick.slot, res.status, await res.text().catch(() => ""), res.headers.get("Retry-After")); lastError = new Error(`MODEL_HTTP_${res.status}`); attempts.push({ model_key: m.model_key, outcome: lastError.message, http_status: res.status, key_slot: pick.slot }); break; }
        if (!res.ok) { lastError = new Error(`MODEL_HTTP_${res.status}`); attempts.push({ model_key: m.model_key, outcome: lastError.message, http_status: res.status, key_slot: pick.slot }); break; }
        const data = await res.json();
        const content = data?.choices?.[0]?.message?.content;
        if (typeof content !== "string" || !content.trim()) { lastError = new Error("MODEL_EMPTY_RESPONSE"); attempts.push({ model_key: m.model_key, outcome: lastError.message, http_status: res.status }); break; }
        const parsed = JSON.parse(content.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim());
        const items = Array.isArray(parsed?.tasks) ? parsed.tasks : Array.isArray(parsed) ? parsed : [];
        attempts.push({ model_key: m.model_key, outcome: "ok", http_status: res.status, key_slot: pick.slot });
        await recordAITaskCall(ai.db, { task: "schedule.compose", functionName: "ai-smart-schedule", model: m, modelRequested: route.chain[0], ok: true, httpStatus: res.status, latencyMs: Date.now() - callStarted, usage: readAIUsage(data), farmerId: ai.farmerId ?? null, emergency: route.emergency, metadata: { caller: "composeChunk", attempts }, key: { slot: pick.slot, pool: pick.pool, group: pick.group } });
        return { items, provider, model };
      } catch (e) {
        lastError = e instanceof Error ? e : new Error(String(e));
        attempts.push({ model_key: m.model_key, outcome: lastError.name === "AbortError" ? "timeout" : "error" });
        if (signal.aborted || lastError.name === "AbortError") { lastError = new Error("COMPOSE_TIMEOUT"); await ledgerFail(); throw lastError; }
        if (attempt < RETRY_DELAYS_MS.length) await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
      }
    }
  }
  await ledgerFail();
  throw lastError;
}

/**
 * Compose farmer-language text for a batch of tasks in ONE pass.
 * Tasks whose composition fails the fact boundary keep their deterministic text and are reported as
 * not composed, so the caller persists them with needs_translation and the sweep finishes them.
 */
export async function composeFarmerText(facts: TaskFacts[], language: string, budgetMs: number | undefined, ai: ComposeAIContext, cropContext: CropContext = null): Promise<ComposeResult> {
  const out: ComposedTask[] = facts.map((f) => ({ task_name: f.fallback_name, task_description: f.fallback_description, instructions: [...f.fallback_instructions] }));
  const totalCount = facts.length;
  if (!totalCount) return { tasks: out, composedIndices: [], composed: true, composedCount: 0, totalCount: 0 };

  const controller = new AbortController();
  const budget = Math.max(0, Math.min(budgetMs ?? COMPOSE_BUDGET_MS, COMPOSE_BUDGET_MS));
  if (budget < 5_000) return { tasks: out, composedIndices: [], composed: false, composedCount: 0, totalCount, reason: "compose_budget_too_small" };
  // Model chain from the registry (task schedule.compose), read once for this schedule.
  const resolved = await resolveAITaskChain(ai.db, "schedule.compose");
  if (!resolved.ok) return { tasks: out, composedIndices: [], composed: false, composedCount: 0, totalCount, reason: `model_route_unavailable:${resolved.errorClass}` };
  const route: ComposeRoute = { chain: resolved.chain, params: resolved.params, emergency: resolved.emergency };
  const timer = setTimeout(() => controller.abort(), budget);

  // Identical text is composed once and reused (recurring irrigation / scouting cards).
  // The key includes the task type, stage and phase: identical wording at two different growth
  // stages is two different tasks, and reusing one stage's composition for the other drifts the
  // wording (and any stage name) to the wrong stage.
  const keyOf = (f: TaskFacts) => JSON.stringify([f.task_type, f.stage_name, f.phase, f.fallback_name, f.fallback_description, f.fallback_instructions, f.quantity, f.inputs, f.phi_days, f.condition, f.precautions ?? []]);
  const byKey = new Map<string, number>(); const unique: TaskFacts[] = []; const members: number[][] = [];
  facts.forEach((f, idx) => { const k = keyOf(f); let u = byKey.get(k); if (u === undefined) { u = unique.length; byKey.set(k, u); unique.push({ ...f, index: u }); members.push([]); } members[u].push(idx); });

  const composedIndices = new Set<number>();
  let provider: AIProvider | undefined; let model: string | undefined; const failures: string[] = [];
  let timedOut = false;
  const started = Date.now();
  /** Why a card was refused in the first pass; it is told to the model in the second. */
  const problems = new Map<number, string>();

  /** One writing of the given cards. The second pass accepts a leftover English word, never a lost line or number. */
  const pass = async (cards: TaskFacts[], last: boolean) => {
    const chunks: TaskFacts[][] = [];
    for (let i = 0; i < cards.length; i += CHUNK_SIZE) chunks.push(cards.slice(i, i + CHUNK_SIZE));
    for (let c = 0; c < chunks.length; c += MAX_CONCURRENCY) {
      if (controller.signal.aborted) { timedOut = true; break; }
      const results = await Promise.allSettled(chunks.slice(c, c + MAX_CONCURRENCY).map((ch) => composeChunk(ch, language, controller.signal, route, ai, cropContext, problems)));
      for (const r of results) {
        if (r.status !== "fulfilled") { const m = (r.reason as Error)?.message || "unknown"; failures.push(m); if (m === "COMPOSE_TIMEOUT") timedOut = true; continue; }
        provider = r.value.provider; model = r.value.model;
        for (const item of r.value.items) {
          const at = Number(item.i), u = unique[at];
          if (!u || !cards.includes(u)) continue;
          const candidate = readComposed(item, u);
          const refuse = (why: string) => { problems.set(at, why); };
          const wrong = boundaryProblem(candidate, u, language);
          if (wrong) { refuse(wrong); continue; }
          const lost = missingLines(candidate, u);
          if (lost.length) { refuse(`source lines ${lost.join(", ")} were left out or lost their amounts`); continue; }
          const english = leftoverEnglish(candidate, u, language);
          if (english.length && !last) { refuse(`these words are still English: ${english.slice(0, 12).join(", ")}`); continue; }
          if (!safetyIsWritten(candidate, u, language)) { refuse("precautions must hold one line in the requested language for each supplied line"); continue; }
          delete candidate.covers;
          // A reused composition is checked against EACH member's own facts: members share wording
          // but may differ in day or window, and a day number must never travel to another date.
          (members[at] ?? []).forEach((idx, position) => {
            // position 0 is the task the composition was validated against above.
            if (position > 0 && !respectsFactBoundary(candidate, facts[idx], language)) return;
            out[idx] = candidate; composedIndices.add(idx);
          });
        }
      }
    }
  };

  try {
    await pass(unique, false);
    const again = unique.filter((u) => !(members[u.index] ?? []).some((idx) => composedIndices.has(idx)));
    if (again.length && !controller.signal.aborted && budget - (Date.now() - started) >= SECOND_PASS_MIN_MS) await pass(again, true);
  } finally { clearTimeout(timer); }

  const composedCount = composedIndices.size;
  return {
    tasks: out,
    composedIndices: [...composedIndices].sort((a, b) => a - b),
    composed: composedCount > 0,
    composedCount,
    totalCount,
    reason: composedCount === totalCount ? undefined : (timedOut ? "compose_time_budget" : (failures[0] ?? `compose_fact_boundary_rejected:${unique.flatMap((u) => composedIndices.has((members[u.index] ?? [-1])[0]) ? [] : [problems.get(u.index) ?? "no_answer"]).slice(0, 4).join("|")}`)),
    provider, model, timedOut,
  };
}
