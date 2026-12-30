// CHANGE LOG
// 2026-12-30 — WHY SOME CARDS STAYED "TRANSLATION PENDING". The translation was made, but the number check refused it: every
//   number had to stand exactly as many times as in the English line, so "21.5 kg each" for two nutrients of 21.5 kg, or "2
//   months" for "two months", was refused. The same question was then sent again without the reason, and it failed the same
//   way until the sweep gave up. Now (1) a number word of the source may be written in digits, and a supplied number may be
//   repeated; (2) one amount shared by several named items may be written once when every one of those names stands in the
//   line; (3) a refused card is written a second time in the same call, with the exact reason, sentence by sentence.
//   A number that is changed, left out or not supplied is refused as before.
// 2026-12-24 (2) — a card the gates reject now says which field and which gate (reason
//   "gate:steps[3]:numbers" and the like). Until now a rejected card left only "no_output", so
//   nobody could tell why a card stayed untranslated (one card: 3,471 attempts over 24 days).
// 2026-12-24 — A fertilizer card whose line is mostly a product label could never be accepted
//   (replay: wheat schedule 139b5ceb, card "Apply fertilizer: N + P + K", rejected on 4 attempts with
//   a complete model reply each time). The script floor counted every Latin letter of the source,
//   including the product name the model is told to keep as printed on the bag: for
//   "... 31.87 kg Single Super Phosphate (SSP) 16% P2O5 (16% P2O5)" it asked for 19 target-script
//   letters, more than a correct one-sentence translation has. The caller now passes the task's
//   product names (fact_terms, from resources.product_equivalents) and the floor is measured on the
//   rest of the line. Numbers are compared with the composer's numbersOf, so the digits of a chemical
//   formula (P2O5, K2O) are one fact and not two loose numbers. Every other gate is unchanged.
// 2026-10-03 — key pool (AI control plane Phase 2a): the API key for each request comes from
//   pickAIKey() (ai_key_slot — several keys per provider, free-pool-first, one key cooled per 429)
//   instead of getAPIKey(); "configured" means hasAIProviderKey(). The ledger row records which key
//   slot and pool the call used. Retry, provider cooldown, chunking, headers and fact gates unchanged.
// 2026-10-02 — review fix (ledger accuracy): lastStatus is reset per model and lastModel is set only once a
//   request is issued, so a failure row names the model that actually failed with its own status; the
//   error class comes from classifyAIFailure (404 ⇒ model_retired, not contract_rejected).
// 2026-09-27 — AI model SSOT: the provider/model chain comes from the AI model registry task
//   schedule.compose (resolveAITaskChain) instead of getScheduleProviderChain() (secrets
//   LOVABLE_/OPENAI_/GEMINI_SCHEDULE_MODEL + code defaults), and each request is built from the
//   model's catalog contract (buildTaskRequest) with the same knobs buildAIRequest sent: 8000
//   tokens, temperature 0 where allowed, reasoning "none" where accepted, JSON mode on
//   gemini/lovable only. Retry, cooldown, chunking, headers and fact gates are unchanged. Every
//   narrateChunk call is recorded once in ai_model_metrics (recordAITaskCall).
// 2026-09-09 — A task returned UNCHANGED in English was being accepted as translated: with no target
//   script, every Latin word counted as 'carried from the source', the ratio had nothing to judge and
//   the short-string fallback returned true. Target script is now mandatory for a non-English target.
// 2026-09-08 — Language-quality ratio now ignores Latin words carried over from the SOURCE (product
//   names, fertilizer grades, units, codes). A faithful translation of a fact-dense line is mostly
//   Latin by necessity; counting it as 'untranslated' rejected such tasks permanently, so they stayed
//   English forever and the narration sweep retried them for ever.
// 2026-09-08 — farmer-simple register (by meaning, no language-specific words): extension-officer voice, short
//   sentences, what/when/how much/how to mix/why; numbers, units, dates, product names and grades untouched.
// 2026-09-07 — DURABLE NARRATION. Live measurement (schedule of 91 tasks, Marathi): 28-task
//   chunks at maxTokens 3000 overflow the output (Devanagari costs 3-4 tokens per word), the
//   model returns truncated JSON, every retry burns the budget, 0/91 tasks narrated. Fixes:
//   (1) chunk size 10, output budget 4500 tokens; (2) identical task texts are narrated ONCE and
//   the result is applied to every task that shares them (recurring irrigation/scouting cards);
//   (3) the caller's order is honoured, so soonest-due tasks are narrated first; (4) internal
//   ceiling raised to 90 s — the caller's budget governs; (5) or/as/ur scripts restored (all 13
//   app languages). Fact boundary (numeric fidelity + script share) unchanged.
// 2026-09-05 — Surgical timeout fix: one normal crop schedule is narrated in one bounded
// LLM request instead of several sequential/parallel chunk requests. This prevents the
// Supabase Edge invocation from exhausting its request lifetime before persistence.
// Farmer-language narration is a presentation step only. Agronomic selection stays DB/deterministic.
import { varietyContextBlock } from "../db/variety-profile.ts";
import { languageLabel, wrongSameScriptLanguage } from "./language-guard.ts";
import { buildTaskRequest, classifyAIFailure, getAPIEndpoint, hasAIProviderKey, mergeAIRouteParams, noteAIKeyResponse, pickAIKey, readAIUsage, recordAITaskCall, resolveAITaskChain, type AICatalogModel, type AIKeyPick, type AIProvider, type AIRouteParams } from "../../_shared/aiConfig.ts";
// deno-lint-ignore no-explicit-any
export interface NarrationAIContext { db: { from(table: string): any }; farmerId?: string | null }
type NarrationRoute = { chain: AICatalogModel[]; params: AIRouteParams; emergency: boolean };
import { isTechnicalLine } from "./farmer-text.ts";
import { FORMULA_RE, numbersOf, numberWordsOf, plainDigits } from "./compose-farmer-text.ts";
/** fact_terms: product names of this task that stay as printed (never translated). */
export interface NarratableTask { task_name: string; task_description: string; instructions?: string[]; fact_terms?: string[]; }
/** A second writing of refused cards is started only when at least this much of the budget is left. */
const SECOND_WRITING_MIN_MS = 8_000;
const CHUNK_SIZE = 4; const MAX_CONCURRENCY = 4; const NARRATION_BUDGET_MS = 90_000; const MAX_OUTPUT_TOKENS = 8_000; const RETRY_DELAYS_MS = [2_000, 5_000]; const MAX_RETRY_AFTER_MS = 8_000; let rateLimited = false;
const cooldownUntil = new Map<AIProvider, number>();
const sleep = (ms: number, signal: AbortSignal) => new Promise<void>((resolve) => { const id = setTimeout(resolve, ms); signal.addEventListener("abort", () => { clearTimeout(id); resolve(); }, { once: true }); });
function cooldownRemaining(provider: AIProvider) { return (cooldownUntil.get(provider) ?? 0) - Date.now(); }
async function waitForCooldown(provider: AIProvider, signal: AbortSignal) { const wait = cooldownRemaining(provider); if (wait > 0) await sleep(Math.min(wait, MAX_RETRY_AFTER_MS), signal); }
function noteRateLimit(provider: AIProvider, retryAfterMs: number | null) { rateLimited = true; cooldownUntil.set(provider, Math.max(cooldownUntil.get(provider) ?? 0, Date.now() + (retryAfterMs ?? 5_000))); }
class RetryableError extends Error { constructor(message: string, readonly retryAfterMs: number | null) { super(message); } }
/**
 * 2026-12-24 — "Apply fertilizer: N + P + K" stayed in English on every schedule: its description
 * names the nutrient bases P2O5 and K2O, and the check recorded gate:desc:numbers. A formula written
 * in Latin letters is skipped by numbersOf, but a translator may write the formula in the farmer's
 * script, and then its subscripts (2, 5) are read as numbers the source does not have. The numbers
 * of the source must all be present, exactly as before; the only extra numbers allowed are the
 * subscripts of formulas that the source line itself contains, each at most as often as it occurs.
 */
export function isFaithful(source: string, translated: string): boolean {
  const { missing, extra } = numberDifference(source, translated);
  return !missing.length && !extra.length;
}
/** Numbers of the source that the translation lacks, and numbers it has that the source does not give. */
export function numberDifference(source: string, translated: string): { missing: string[]; extra: string[] } {
  const required = numbersOf(source), present = numbersOf(translated);
  const rest = [...present], unmatched: string[] = [];
  for (const n of required) { const at = rest.indexOf(n); if (at < 0) unmatched.push(n); else rest.splice(at, 1); }
  // One amount for several named items ("21.5 kg of P2O5 and of K2O") may be written once, when every name code stands in the line.
  const codes = [...new Set([...(source.match(FORMULA_RE) || []), ...(source.match(/\b[A-Z]{2,}\b/g) || [])])];
  const allNamed = codes.length > 1 && codes.every((c) => translated.includes(c));
  const missing = unmatched.filter((n) => !(allNamed && present.includes(n)));
  const given = new Set([...required, ...numberWordsOf(source)]);
  const subscripts = (source.match(FORMULA_RE) || []).flatMap((f) => f.match(/\d+/g) || []);
  const extra = rest.filter((n) => { if (given.has(n)) return false; const at = subscripts.indexOf(n); if (at < 0) return true; subscripts.splice(at, 1); return false; });
  return { missing, extra };
}
/** Sentences of a description. A decimal point is not an end of sentence. */
export const sentencesOf = (text: string): string[] => String(text ?? "").split(/(?<=[.!?])\s+(?=[A-Z0-9])/).map((x) => x.trim()).filter(Boolean);
function parseModelJson(content: string): unknown {
  const text = String(content).replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try { return JSON.parse(text); } catch {}
  const items: unknown[] = []; let depth = 0, start = -1, inStr = false, esc = false;
  for (let i = 0; i < text.length; i++) { const c = text[i]; if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; } if (c === '"') { inStr = true; continue; } if (c === "{") { if (depth === 0) start = i; depth++; } else if (c === "}") { depth--; if (depth === 0 && start >= 0) { try { items.push(JSON.parse(text.slice(start, i + 1))); } catch {} start = -1; } } }
  return items;
}
function isProvenanceLine(s: string): boolean { return isTechnicalLine(s); }
function farmerInstructionSource(instructions: string[] | undefined): string[] { return (instructions ?? []).map(String).map((x) => x.trim()).filter(Boolean).filter((x) => !isProvenanceLine(x)); }

/** Reject mixed English output that merely contains one target-language word. */
/** The source line without the task's product names: the part that is ordinary text to translate. */
export function withoutFactTerms(source: string, factTerms: string[] | undefined): string {
  let out = source;
  for (const term of [...(factTerms ?? [])].map((x) => String(x ?? "").trim()).filter(Boolean).sort((a, b) => b.length - a.length)) out = out.split(term).join(" ");
  return out;
}
export function hasFarmerLanguageQuality(value: string, language: string, source?: string, factTerms?: string[]): boolean {
  if (language === "en") return true;
  const patterns: Record<string, RegExp> = {
    hi: /[\u0900-\u097F]/g, mr: /[\u0900-\u097F]/g, pa: /[\u0A00-\u0A7F]/g,
    ta: /[\u0B80-\u0BFF]/g, te: /[\u0C00-\u0C7F]/g, bn: /[\u0980-\u09FF]/g,
    gu: /[\u0A80-\u0AFF]/g, kn: /[\u0C80-\u0CFF]/g, ml: /[\u0D00-\u0D7F]/g,
    or: /[\u0B00-\u0B7F]/g, as: /[\u0980-\u09FF]/g, ur: /[\u0600-\u06FF]/g,
  };
  const target = patterns[language]; if (!target) return false;
  const scriptChars = (value.match(target) || []).length;
  // A translation of a farm instruction always contains some target script. Text the model handed
  // back unchanged has none — and because every Latin word in it is then "carried from the source",
  // the ratio test below would see nothing left to judge and wave it through. Reject it here, so an
  // English title can never be stamped as the farmer's language; it stays pending and is retried.
  if (scriptChars === 0) return false;
  // Latin that CAME FROM THE SOURCE (product names, grades, units, codes) is a preserved fact, not
  // untranslated text: excluding it stops a correct line such as "…17.2 kg Muriate of Potash (MOP)
  // 60% K2O" from being rejected forever for being "mostly English".
  const carried = source ? new Set((source.match(/[A-Za-z]{2,}/g) || []).map((w) => w.toLowerCase())) : null;
  const latinWords = value.match(/[A-Za-z]{2,}/g) || [];
  const untranslatedLatin = carried ? latinWords.filter((w) => !carried.has(w.toLowerCase())) : latinWords;
  const latinChars = untranslatedLatin.join("").length + (value.match(/(?<![A-Za-z])[A-Za-z](?![A-Za-z])/g) || []).length;
  const totalLetters = scriptChars + latinChars;
  // Floor: a real translation carries target script roughly in proportion to how much ordinary text
  // the source had. Without this, "Apply Potassium fertilizer <one target word>" passes, because
  // every Latin word is "carried" and the ratio has nothing left to weigh.
  const sourceLetters = source ? (withoutFactTerms(source, factTerms).match(/[A-Za-z]/g) || []).length : 0;
  if (sourceLetters > 0 && scriptChars < sourceLetters * 0.3) return false;
  // Fact-only remainder (product names, grades, units carried over verbatim): the checks above
  // already proved this is a real translation, so accept it.
  if (totalLetters < 3) return true;
  return scriptChars / totalLetters >= 0.65;
}
function containsExpectedScript(value: string, language: string, source?: string, factTerms?: string[]): boolean { return hasFarmerLanguageQuality(value, language, source, factTerms); }

async function narrateChunk(chunk: NarratableTask[], offset: number, language: string, signal: AbortSignal, route: NarrationRoute, ai: NarrationAIContext, cropContext: Record<string, unknown> | null = null, problems: ReadonlyMap<number, string> = new Map()): Promise<{ items: Array<{ i: number; name?: string; desc?: string; instructions?: string[] }>; provider: AIProvider; model: string }> {
  const payload = chunk.map((t, i) => ({ i, name: t.task_name, desc: t.task_description, instructions: farmerInstructionSource(t.instructions), ...(problems.has(offset + i) ? { your_last_answer_was_refused_because: problems.get(offset + i) } : {}) }));
  const prompt = [
    `You are a village agriculture officer explaining farm tasks to a smallholder farmer who left school early.`,
    language === "en" ? `Rewrite the supplied text in very simple spoken English, as a village extension officer would say it to a farmer with little schooling: short sentences; say what to do, when, how much to buy, how to mix, and why; keep every number, unit, product name and date exactly as given.` : `Rewrite the supplied text in natural, simple spoken ${languageLabel(language)}, as a village extension officer would say it to a farmer with little schooling: short sentences; everyday farming words the farmer already uses; say what to do, when, how much to buy, how to mix, and why. Use the target language as the main language, not English transliteration. Keep every number, date, product name and fertilizer grade exactly as given, in Latin script where the farmer reads them that way on the bag.`,
    language === "en" ? `` : `Translate EVERY ordinary English word, including words like day, days, week, field, spray, apply, seed and fertilizer type names where a common farmer word exists. Write unit words and the word between two numbers of a range in the target language too (acre, feet, tonnes, litres, hours, minutes, per cent); only the symbols kg, g, ml, L, cm, mm and m stay. Keep numerals and fertilizer grades as given. For every product, chemical, fertilizer and biological-input name: first write the name as farmers and shops say it in the target language, in that language's own script and with no numerals in it, then directly after it put the name exactly as supplied inside round brackets; the supplied name with its grade or concentration appears once, inside the brackets, unchanged. No other English word may remain.`,
    `The database and deterministic pipeline are the agricultural authority. You only re-word the supplied facts.`,
    `Do NOT use model memory to add agricultural facts, products, doses, timings or treatments.`,
    `Never add, remove, calculate, convert or change a number, unit, date, product, chemical, dose, timing or threshold.`,
    `Never recommend treatment when the supplied task only says to inspect or monitor.`,
    `Never output rule IDs, database field names, source labels, evidence tags, bracketed codes, or machine-style identifiers.`,
    `If information is missing, leave the field empty. Never fill a gap with a guess.`,
    `Use short spoken sentences and ordinary farmer words. No scientific or Latin names, jargon or abbreviations unless they are supplied facts that cannot be safely translated.`,
    `Every number of a line must stand in the translation of that same line. When a line gives the same amount for two items, write the amount for each item.`,
    ...(problems.size ? [`Some items carry your_last_answer_was_refused_because: put exactly that right. An empty desc stays empty.`] : []),
    `name: a short action title, 2-5 words.`,
    `desc: 1-2 short sentences using only supplied facts.`,
    `instructions: rewrite each supplied line into one clear farmer action step; keep count and order.`,
    `Return STRICT JSON only: [{"i":0,"name":"...","desc":"...","instructions":["..."]}]`,
    ...(cropContext ? [varietyContextBlock(cropContext)] : []),
    `INPUT:`, JSON.stringify(payload)
  ].join("\n");
  let lastError: unknown = new Error("MODEL_UNAVAILABLE"); const chain = route.chain.filter((m) => hasAIProviderKey(m.provider));
  const ordered = [...chain].sort((a, b) => Math.max(0, cooldownRemaining(a.provider)) - Math.max(0, cooldownRemaining(b.provider)));
  const callStarted = Date.now(); const attempts: Array<{ model_key: string; outcome: string; http_status?: number; key_slot?: number }> = []; let lastModel: AICatalogModel | null = null; let lastStatus: number | null = null; let lastKey: AIKeyPick | null = null;
  for (const m of ordered) { const provider = m.provider; const model = m.api_model_id; const pick = await pickAIKey(ai.db, m); if (pick.slot === null) continue; const apiKey = pick.apiKey; lastModel = m; lastStatus = null; lastKey = pick; try {
    await waitForCooldown(provider, signal); if (signal.aborted) throw new Error("narration_budget_exhausted");
    const body = buildTaskRequest(m, [{ role: "system", content: "Return only valid JSON. Preserve the supplied agricultural fact boundary exactly. Write for a low-literacy farmer in the requested language." }, { role: "user", content: prompt }], mergeAIRouteParams(route.params, { maxOutputTokens: MAX_OUTPUT_TOKENS, temperature: 0, reasoningEffort: "none", jsonModeProviders: ["gemini", "lovable"] }));
    const authHeaders: Record<string, string> = provider === "lovable"
      ? { "Content-Type": "application/json", "Lovable-API-Key": apiKey }
      : { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` };
    const res = await fetch(getAPIEndpoint(provider), { method: "POST", headers: authHeaders, body: JSON.stringify(body), signal }); lastStatus = res.status;
    if (!res.ok) { attempts.push({ model_key: m.model_key, outcome: `http_${res.status}`, http_status: res.status, key_slot: pick.slot }); if (res.status === 429 || res.status >= 500) { const h = res.headers.get("Retry-After"); const retryAfterMs = h && !isNaN(Number(h)) ? Math.min(Number(h) * 1000, MAX_RETRY_AFTER_MS) : null; if (res.status === 429) { noteRateLimit(provider, retryAfterMs); noteAIKeyResponse(provider, pick.slot, res.status, await res.text().catch(() => ""), h); } throw new RetryableError(`llm_http_${res.status}`, retryAfterMs); } throw new Error(`llm_http_${res.status}`); }
    const responseJson = await res.json(); const raw = parseModelJson(responseJson?.choices?.[0]?.message?.content ?? "[]"); const parsed = (Array.isArray(raw) ? raw : Array.isArray((raw as any)?.tasks) ? (raw as any).tasks : []) as Array<{ i: number; name?: string; desc?: string; instructions?: string[] }>;
    if (parsed.length < chunk.length) { attempts.push({ model_key: m.model_key, outcome: "incomplete", http_status: res.status }); throw new RetryableError(`llm_incomplete_${parsed.length}/${chunk.length}`, null); }
    attempts.push({ model_key: m.model_key, outcome: "ok", http_status: res.status, key_slot: pick.slot });
    await recordAITaskCall(ai.db, { task: "schedule.compose", functionName: "ai-smart-schedule", model: m, modelRequested: route.chain[0], ok: true, httpStatus: res.status, latencyMs: Date.now() - callStarted, usage: readAIUsage(responseJson), farmerId: ai.farmerId ?? null, emergency: route.emergency, metadata: { caller: "narrateChunk", attempts }, key: { slot: pick.slot, pool: pick.pool, group: pick.group } });
    return { items: parsed.map((p) => ({ ...p, ...(p.name != null ? { name: plainDigits(p.name) } : {}), ...(p.desc != null ? { desc: plainDigits(p.desc) } : {}), ...(Array.isArray(p.instructions) ? { instructions: p.instructions.map(plainDigits) } : {}), i: offset + Number(p.i) })), provider, model };
  } catch (error) { lastError = error; if (!attempts.length || attempts[attempts.length - 1].model_key !== m.model_key) attempts.push({ model_key: m.model_key, outcome: (error as Error)?.name === "AbortError" ? "timeout" : "error" }); console.error(`[narrate] ${provider}/${model} failed: ${(error as Error)?.message}`); } }
  if (lastModel && route.chain.length) await recordAITaskCall(ai.db, { task: "schedule.compose", functionName: "ai-smart-schedule", model: lastModel, modelRequested: route.chain[0], ok: false, errorClass: lastStatus ? classifyAIFailure(lastStatus, "") : signal.aborted ? "timeout" : "other", httpStatus: lastStatus, latencyMs: Date.now() - callStarted, farmerId: ai.farmerId ?? null, emergency: route.emergency, metadata: { caller: "narrateChunk", attempts, detail: (lastError as Error)?.message ?? null }, key: lastKey && lastKey.slot !== null ? { slot: lastKey.slot, pool: lastKey.pool, group: lastKey.group } : null });
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
async function narrateChunkWithRetry(chunk: NarratableTask[], offset: number, language: string, signal: AbortSignal, route: NarrationRoute, ai: NarrationAIContext, cropContext: Record<string, unknown> | null = null, problems: ReadonlyMap<number, string> = new Map()) {
  let lastError: unknown = new Error("MODEL_UNAVAILABLE");
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    if (attempt > 0) { const wait = lastError instanceof RetryableError && lastError.retryAfterMs != null ? lastError.retryAfterMs : RETRY_DELAYS_MS[attempt - 1]; await sleep(wait, signal); if (signal.aborted) break; }
    try { return await narrateChunk(chunk, offset, language, signal, route, ai, cropContext, problems); } catch (error) { lastError = error; if (signal.aborted || !(error instanceof RetryableError)) break; }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
const numbersReason = (src: string, out: string): string => {
  const { missing, extra } = numberDifference(src, out);
  return `numbers(${[missing.length ? `missing ${missing.join(" ")}` : "", extra.length ? `extra ${extra.join(" ")}` : ""].filter(Boolean).join("; ")})`;
};
/** Which field of a rejected card failed, and on which gate: "gate:<field>:<missing|numbers|script>". */
export function gateRejection(unique: NarratableTask, item: { name?: unknown; desc?: unknown; instructions?: unknown }, source: string[], translated: string[] | null, language: string, nameOk: boolean, descFailed: boolean): string {
  const why = (src: string, out: unknown) => !out ? "missing" : !isFaithful(src, String(out)) ? numbersReason(src, String(out)) : "script";
  if (!nameOk) return `gate:name:${why(unique.task_name, item.name)}`;
  if (descFailed) return `gate:desc:${why(unique.task_description, item.desc)}`;
  if (!translated) return `gate:steps:count_${Array.isArray(item.instructions) ? item.instructions.length : 0}_of_${source.length}`;
  const bad = translated.findIndex((line, idx) => !(isFaithful(source[idx] ?? "", line) && hasFarmerLanguageQuality(line, language, source[idx] ?? "", unique.fact_terms)));
  return `gate:steps[${bad + 1}]:${why(source[bad] ?? "", translated[bad])}`;
}

export async function narrateTasks(tasks: NarratableTask[], language: string, budgetMs: number | undefined, ai: NarrationAIContext, cropContext: Record<string, unknown> | null = null): Promise<{ tasks: NarratableTask[]; narrated: boolean; narratedCount: number; totalCount: number; appliedIndices: number[]; timedOut: boolean; reason?: string; provider?: string; model?: string }> {
  const totalCount = tasks.length; if (budgetMs !== undefined && budgetMs <= 2_000) return { tasks, narrated: false, narratedCount: 0, totalCount, appliedIndices: [], timedOut: true, reason: "narration_skipped_time_budget" };
  if (!totalCount) return { tasks, narrated: false, narratedCount: 0, totalCount, appliedIndices: [], timedOut: false, reason: "no_tasks" };
  // Model chain from the registry (task schedule.compose); "configured" keeps its old meaning: route steps whose provider key is set.
  const resolved = await resolveAITaskChain(ai.db, "schedule.compose");
  if (!resolved.ok) return { tasks, narrated: false, narratedCount: 0, totalCount, appliedIndices: [], timedOut: false, reason: `model_route_unavailable:${resolved.errorClass}` };
  const route: NarrationRoute = { chain: resolved.chain, params: resolved.params, emergency: resolved.emergency };
  const configured = route.chain.filter((m) => hasAIProviderKey(m.provider));
  if (!configured.length) return { tasks, narrated: false, narratedCount: 0, totalCount, appliedIndices: [], timedOut: false, reason: "no_llm_key" };
  let provider: AIProvider | undefined; let model: string | undefined; rateLimited = false; cooldownUntil.clear();
  // Narrate each distinct text once (recurring cards share name/desc/steps); fan the result out.
  const keyOf = (t: NarratableTask) => JSON.stringify([t.task_name, t.task_description, farmerInstructionSource(t.instructions)]);
  const uniqueIndexByKey = new Map<string, number>(); const uniqueTasks: NarratableTask[] = []; const members: number[][] = [];
  tasks.forEach((t, idx) => { const k = keyOf(t); let u = uniqueIndexByKey.get(k); if (u === undefined) { u = uniqueTasks.length; uniqueIndexByKey.set(k, u); uniqueTasks.push(t); members.push([]); } members[u].push(idx); });
  const controller = new AbortController(); const budget = Math.max(0, Math.min(NARRATION_BUDGET_MS, budgetMs ?? NARRATION_BUDGET_MS)); const startedAt = Date.now(); const budgetTimer = setTimeout(() => controller.abort(), budget); const out = tasks.map((t) => ({ ...t, instructions: farmerInstructionSource(t.instructions) })); let failures: string[] = []; const appliedIndices = new Set<number>();
  type Item = { i: number; name?: string; desc?: string; instructions?: string[] };
  /** The written card when every field of it passes the gates, else the field and gate that refused it. */
  const judge = (unique: NarratableTask, item: Item): { name: string; desc: string | null; steps: string[] } | { refused: string } => {
    const source = farmerInstructionSource(unique.instructions);
    const nameOk = !!item.name && isFaithful(unique.task_name, item.name) && containsExpectedScript(item.name, language, unique.task_name, unique.fact_terms);
    const descOk = !!item.desc && isFaithful(unique.task_description, item.desc) && containsExpectedScript(item.desc, language, unique.task_description, unique.fact_terms);
    const translated = Array.isArray(item.instructions) && item.instructions.length === source.length ? item.instructions.map(String) : null;
    const stepsOk = !!translated && translated.every((line, idx) => isFaithful(source[idx] ?? "", line) && containsExpectedScript(line, language, source[idx] ?? "", unique.fact_terms));
    // 2026-11-13: a card counts as written only when EVERY field it has passed. Accepting a
    // card on its title alone marked it complete while its description stayed in English.
    const descNeeded = !!String(unique.task_description ?? "").trim(); const stepsNeeded = source.length > 0;
    if (!nameOk || (descNeeded && !descOk) || (stepsNeeded && !stepsOk)) return { refused: gateRejection(unique, item, source, translated, language, nameOk, descNeeded && !descOk) };
    // 2026-11-15: the whole card must read as the requested language, not another one of its script.
    if (wrongSameScriptLanguage([item.name, item.desc, ...(translated ?? [])].map((x) => String(x ?? "")).join(" \n "), language)) return { refused: "gate:card:other_language_of_same_script" };
    return { name: String(item.name), desc: descOk ? String(item.desc) : null, steps: stepsOk && translated ? translated : [] };
  };
  /** One writing of a list of cards; `accept` gets each card that passed, `refuse` the reason of each that did not. */
  const write = async (list: NarratableTask[], problems: ReadonlyMap<number, string>, accept: (at: number, card: { name: string; desc: string | null; steps: string[] }) => void, refuse: (at: number, reason: string) => void) => {
    const chunks: Array<{ items: NarratableTask[]; offset: number }> = []; for (let i = 0; i < list.length; i += CHUNK_SIZE) chunks.push({ items: list.slice(i, i + CHUNK_SIZE), offset: i });
    const results: PromiseSettledResult<Awaited<ReturnType<typeof narrateChunk>>>[] = []; let i = 0;
    while (i < chunks.length) { if (controller.signal.aborted) break; if (configured.every((p) => cooldownRemaining(p.provider) > 0)) break; results.push(...await Promise.allSettled(chunks.slice(i, i + MAX_CONCURRENCY).map((c) => narrateChunkWithRetry(c.items, c.offset, language, controller.signal, route, ai, cropContext, problems)))); i += MAX_CONCURRENCY; }
    for (const result of results) {
      if (result.status !== "fulfilled") { failures.push((result.reason as Error)?.message || "unknown"); continue; }
      provider = result.value.provider; model = result.value.model;
      for (const item of result.value.items) { const unique = list[item.i]; if (!unique) continue; const verdict = judge(unique, item); if ("refused" in verdict) refuse(item.i, verdict.refused); else accept(item.i, verdict); }
    }
  };
  const save = (u: number, card: { name: string; desc: string | null; steps: string[] }) => { for (const idx of members[u] ?? []) { const target = out[idx]; if (!target) continue; target.task_name = card.name; if (card.desc != null) target.task_description = card.desc; if (card.steps.length) target.instructions = card.steps; appliedIndices.add(idx); } };
  try {
    const refused = new Map<number, string>();
    await write(uniqueTasks, new Map(), save, (u, reason) => { refused.set(u, reason); });
    // The second writing: the reason is told, and each sentence of the description is a line of its own, checked by itself.
    if (refused.size && !controller.signal.aborted && budget - (Date.now() - startedAt) >= SECOND_WRITING_MIN_MS) {
      const again = [...refused.keys()]; const parts = again.map((u) => sentencesOf(uniqueTasks[u].task_description));
      const list = again.map((u, k) => ({ ...uniqueTasks[u], task_description: "", instructions: [...parts[k], ...farmerInstructionSource(uniqueTasks[u].instructions)] }));
      // The sentences must come back one for one; a sentence that the line filter would drop cannot be counted, so such a card is left for the next run.
      const usable = list.map((t, k) => farmerInstructionSource(t.instructions).length === parts[k].length + farmerInstructionSource(uniqueTasks[again[k]].instructions).length);
      await write(list, new Map(again.map((u, k) => [k, refused.get(u)!])), (k, card) => {
        if (!usable[k]) return;
        const cut = parts[k].length; refused.delete(again[k]);
        save(again[k], { name: card.name, desc: cut ? card.steps.slice(0, cut).join(" ") : null, steps: card.steps.slice(cut) });
      }, (k, reason) => { refused.set(again[k], reason); });
    }
    failures = [...refused.values(), ...failures];
  } finally { clearTimeout(budgetTimer); }
  const applied = appliedIndices.size; const uniqueFailures = [...new Set(failures)].slice(0, 4);
  const timedOut = controller.signal.aborted || uniqueFailures.some((failure) => /budget_exhausted|AbortError|aborted/i.test(failure));
  if (!applied) return { tasks: out, narrated: false, narratedCount: 0, totalCount, appliedIndices: [], timedOut, reason: `llm_failed:${uniqueFailures.join("|") || "no_output"}`, provider, model };
  return { tasks: out, narrated: applied === totalCount, narratedCount: applied, totalCount, appliedIndices: [...appliedIndices].sort((a, b) => a - b), timedOut, reason: applied < totalCount ? `partial:${applied}/${totalCount}:${uniqueFailures.join("|") || "translation_unavailable"}` : undefined, provider, model };
}