// CHANGE LOG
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

export const COMPOSER_VERSION = "farmer-language-composer@1.1.0";

const CHUNK_SIZE = 4;
const MAX_CONCURRENCY = 4;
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
}

export interface ComposedTask { task_name: string; task_description: string; instructions: string[] }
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

/** Every number the facts supply, as strings, for exact preservation checks. */
function factNumbers(f: TaskFacts): string[] {
  const out: string[] = [];
  const push = (v: unknown) => { if (v != null && Number.isFinite(Number(v))) out.push(String(Number(v))); };
  push(f.days_from_sowing);
  if (f.window) { push(f.window.from_das); push(f.window.to_das); }
  if (f.quantity) push(f.quantity.value);
  if (f.water_volume) { push(f.water_volume.stage_total_liters); push(f.water_volume.per_event_liters); push(f.water_volume.events); }
  push(f.phi_days);
  for (const i of f.inputs) { push(i.dose_value); push(i.water_volume_l_per_acre); }
  for (const p of f.product_equivalents) { push(p.product_kg); push(p.percent); }
  for (const t of [...f.source_text, f.fallback_description, ...f.fallback_instructions]) out.push(...numbersOf(String(t ?? "")));
  return out;
}

/** Product / grade tokens that must survive verbatim (farmers read these on the bag). */
function factTokens(f: TaskFacts): string[] {
  const out: string[] = [];
  for (const i of f.inputs) for (const k of ["name", "grade", "active_ingredient", "formulation"]) { const v = i[k]; if (typeof v === "string" && v.trim()) out.push(v.trim()); }
  for (const p of f.product_equivalents) { const v = p.product_name; if (typeof v === "string" && v.trim()) out.push(v.trim()); }
  if (f.quantity?.unit) out.push(f.quantity.unit);
  return [...new Set(out)];
}

/**
 * A composition is accepted only when it is (a) genuinely in the target language, (b) carries every
 * supplied number unchanged, (c) invents no number of its own, and (d) preserves product/grade names.
 */
export function respectsFactBoundary(composed: ComposedTask, f: TaskFacts, language: string): boolean {
  const all = [composed.task_name, composed.task_description, ...(composed.instructions ?? [])].join(" \n ");
  if (!all.trim()) return false;
  // Per FIELD, not on the joined text: a task_name left in English used to pass because the
  // description carried the script, so farmers saw English card titles marked as translated.
  if (!isTargetLanguage(composed.task_name, language)) return false;
  if (!isTargetLanguage(composed.task_description, language)) return false;
  for (const line of composed.instructions ?? []) if (line.trim() && !isTargetLanguage(line, language)) return false;
  // 2026-11-15: a card in ANOTHER language of the same script (Hindi for Marathi) passes the script
  // check above; judged on the whole card by the registered trigram model (language-guard.ts).
  if (wrongSameScriptLanguage(all, language)) return false;

  const supplied = factNumbers(f);
  const suppliedSet = new Set(supplied);
  const present = numbersOf(all);
  // (c) nothing numeric that was not supplied — the model may not invent a dose, a day or a price.
  for (const n of present) if (!suppliedSet.has(n)) return false;
  // (b) every quantity the farmer must act on is present. Only the acting values are mandatory;
  // day numbers already appear on the card as a date, so they are not required inside the prose.
  const mandatory: string[] = [];
  if (f.quantity) mandatory.push(String(f.quantity.value));
  for (const i of f.inputs) if (i.dose_value != null && Number.isFinite(Number(i.dose_value))) mandatory.push(String(Number(i.dose_value)));
  if (f.phi_days != null) mandatory.push(String(Number(f.phi_days)));
  const presentSet = new Set(present);
  for (const m of mandatory) if (!presentSet.has(m)) return false;
  // (d) product and grade names survive verbatim.
  const lowered = all.toLowerCase();
  for (const tok of factTokens(f)) if (!lowered.includes(tok.toLowerCase())) return false;
  return true;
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
function prompt(chunk: TaskFacts[], language: string, cropContext: CropContext = null): string {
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
      "Copy every number, unit, product name and fertilizer grade EXACTLY as supplied. Do not convert, round, add or drop a single number.",
      "Never introduce a number, dose, product, date or threshold that is not in the supplied facts.",
      // 2026-12-24: one application was written as one step per nutrient and one per product, so a
      // basal dose read like three separate jobs.
      "When one task supplies several inputs (for example several nutrients, each with its product quantity), they are the materials of ONE application on the same day: write ONE step that lists every product with its quantity together, then at most one further step that states the nutrient amounts. Never write a separate step for each nutrient or each product.",
      "For every product, chemical, fertilizer and biological-input name: first write the name as farmers and shops say it in the farmer's language, in that language's own script and with no numerals in it, then directly after it put the name exactly as supplied inside round brackets. The supplied name, with its grade or concentration, appears once, inside the brackets, unchanged. A name that is only a grade of numbers is written once, as supplied.",
      "Translate every ordinary English word, including day, days, week and DAS (days after sowing). Keep only numerals, the unit of a supplied quantity, product names and fertilizer grades exactly as given.",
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
      due_day_after_sowing: f.days_from_sowing,
      window_days: f.window,
      quantity: f.quantity,
      water_volume_liters: f.water_volume,
      inputs: f.inputs,
      product_equivalents: f.product_equivalents,
      wait_days_before_harvest: f.phi_days,
      only_if: f.condition,
      repeat: f.recurrence,
      source_text_english_translate_its_meaning: f.source_text,
      reference_text_english_do_not_copy: { name: f.fallback_name, description: f.fallback_description, steps: f.fallback_instructions },
    })),
    required_output: { tasks: [{ i: 0, task_name: "", task_description: "", instructions: [""] }] },
  });
}

async function composeChunk(chunk: TaskFacts[], language: string, signal: AbortSignal, route: ComposeRoute, ai: ComposeAIContext, cropContext: CropContext = null): Promise<{ items: Array<{ i: number; task_name?: string; task_description?: string; instructions?: string[] }>; provider: AIProvider; model: string }> {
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
          { role: "user", content: prompt(chunk, language, cropContext) },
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
  const keyOf = (f: TaskFacts) => JSON.stringify([f.task_type, f.stage_name, f.phase, f.fallback_name, f.fallback_description, f.fallback_instructions, f.quantity, f.inputs, f.phi_days, f.condition]);
  const byKey = new Map<string, number>(); const unique: TaskFacts[] = []; const members: number[][] = [];
  facts.forEach((f, idx) => { const k = keyOf(f); let u = byKey.get(k); if (u === undefined) { u = unique.length; byKey.set(k, u); unique.push({ ...f, index: u }); members.push([]); } members[u].push(idx); });

  const chunks: TaskFacts[][] = [];
  for (let i = 0; i < unique.length; i += CHUNK_SIZE) chunks.push(unique.slice(i, i + CHUNK_SIZE));

  const composedIndices = new Set<number>();
  let provider: AIProvider | undefined; let model: string | undefined; const failures: string[] = [];
  let timedOut = false;

  try {
    for (let c = 0; c < chunks.length; c += MAX_CONCURRENCY) {
      if (controller.signal.aborted) { timedOut = true; break; }
      const results = await Promise.allSettled(chunks.slice(c, c + MAX_CONCURRENCY).map((ch) => composeChunk(ch, language, controller.signal, route, ai, cropContext)));
      for (const r of results) {
        if (r.status !== "fulfilled") { const m = (r.reason as Error)?.message || "unknown"; failures.push(m); if (m === "COMPOSE_TIMEOUT") timedOut = true; continue; }
        provider = r.value.provider; model = r.value.model;
        for (const item of r.value.items) {
          const u = unique[Number(item.i)];
          if (!u) continue;
          const candidate: ComposedTask = {
            task_name: plainDigits(item.task_name).trim() || u.fallback_name,
            task_description: plainDigits(item.task_description).trim() || u.fallback_description,
            instructions: Array.isArray(item.instructions) ? item.instructions.map(plainDigits).map((x) => x.trim()).filter(Boolean) : [...u.fallback_instructions],
          };
          if (!respectsFactBoundary(candidate, u, language)) continue;   // rejected → keeps fallback
          // A reused composition is checked against EACH member's own facts: members share wording
          // but may differ in day or window, and a day number must never travel to another date.
          (members[Number(item.i)] ?? []).forEach((idx, position) => {
            // position 0 is the task the composition was validated against above.
            if (position > 0 && !respectsFactBoundary(candidate, facts[idx], language)) return;
            out[idx] = candidate; composedIndices.add(idx);
          });
        }
      }
    }
  } finally { clearTimeout(timer); }

  const composedCount = composedIndices.size;
  return {
    tasks: out,
    composedIndices: [...composedIndices].sort((a, b) => a - b),
    composed: composedCount > 0,
    composedCount,
    totalCount,
    reason: composedCount === totalCount ? undefined : (timedOut ? "compose_time_budget" : (failures[0] ?? "compose_fact_boundary_rejected")),
    provider, model, timedOut,
  };
}
