/**
 * CHANGE LOG (newest first)
 * 2026-12-27 — Prompt: write in the language's own script and say every fact in the farmer's language. Two new checks
 *   without word lists: a line left in the working language (untranslatedLines) and a word mixing two Indic scripts
 *   (strayScriptWords); both ask for one rewrite, and a draft that still has them is kept, not replaced by the facts
 *   card. A model reply with text around its JSON is read (parseJsonObject).
 * 2026-12-26 — numbersBacked: numbers that stand in the database fact text itself are backed.
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/agents__explainer.md; no code changed.
 */

export type FactRole = 'situation' | 'cause' | 'action' | 'input' | 'method' | 'safety' | 'check' | 'note';
export type ConceptType = 'pest' | 'disease' | 'deficiency' | 'stage' | 'practice' | 'product' | 'measure' | 'other';

export interface Fact {
  role: FactRole;
  concept?: ConceptType;
  code?: string | null;        // canonical DB code — lets the model know two facts are the same thing
  gloss: string;               // the DB's own wording (usually English). NEVER shown to the farmer as-is.
  quantities?: Array<{ value: number; unit: string; basis?: string }>;
}
export interface FactFrame {
  kind: 'ADVICE' | 'DO_NOT' | 'INFO';
  crop?: string | null; stage?: string | null; das?: number | null; area_acres?: number | null;
  facts: Fact[];
  rule_id?: string | null;
}
export interface ExplainedCard {
  greeting: string; what_happened: string; why: string; how_to_fix: string;
  how_lines: string[]; extras: Array<{ title: string; text: string }>;
  explained_by: 'LLM' | 'LLM_REPAIRED' | 'FACTS_ONLY';
  verification: { numbers_ok: boolean; script_ok: boolean; critic_flags: string[]; attempts: number };
}

/* ── quantity extraction: unit-agnostic, no vocabulary ─────────────────────────────────────────── */
// Zero code points of the Indic digit blocks (Devanagari, Bengali, Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam).
const INDIC_DIGIT_ZEROS = [0x0966, 0x09E6, 0x0A66, 0x0AE6, 0x0B66, 0x0BE6, 0x0C66, 0x0CE6, 0x0D66];
/** Fold every Indic digit to its ASCII digit. Script-agnostic; touches nothing else. */
export function toAsciiDigits(text: string): string {
  return String(text ?? '').replace(/[\u0966-\u096F\u09E6-\u09EF\u0A66-\u0A6F\u0AE6-\u0AEF\u0B66-\u0B6F\u0BE6-\u0BEF\u0C66-\u0C6F\u0CE6-\u0CEF\u0D66-\u0D6F]/g, (ch) => {
    const cp = ch.codePointAt(0)!;
    for (const z of INDIC_DIGIT_ZEROS) if (cp >= z && cp <= z + 9) return String(cp - z);
    return ch;
  });
}
const QTY = /(\d+(?:[.,]\d+)?)\s*([^\s\d,.;:()]{1,12})/gu;
export function quantitiesOf(text: string): Array<{ value: number; unit: string }> {
  const out: Array<{ value: number; unit: string }> = [];
  for (const m of toAsciiDigits(text).matchAll(QTY)) out.push({ value: parseFloat(m[1].replace(',', '.')), unit: m[2].toLowerCase() });
  return out;
}
/** Every number in the explanation must be a fact quantity, or a fact quantity × land area. Language-independent. */
export function numbersBacked(text: string, frame: FactFrame): { ok: boolean; offending: string[] } {
  const allowed: number[] = [];
  for (const f of frame.facts) for (const q of (f.quantities ?? [])) {
    allowed.push(q.value);
    const a = Number(frame.area_acres ?? NaN);
    if (Number.isFinite(a) && a > 0) for (const dp of [0, 1, 2]) allowed.push(Number((q.value * a).toFixed(dp)));
  }
  if (Number.isFinite(Number(frame.das))) allowed.push(Number(frame.das));
  if (Number.isFinite(Number(frame.area_acres))) allowed.push(Number(frame.area_acres));
  // 2026-12-26 — a number written inside the database's own fact text (a variety name, a product strength,
  // a day window) is a fact, not an invention. Live case 25 Dec: a variety code in the rule text was read
  // as an "unbacked number" and the whole farmer-language explanation was thrown away.
  for (const f of frame.facts) {
    for (const m of toAsciiDigits(String(f.gloss ?? '')).matchAll(/\d+(?:[.,]\d+)?/g)) allowed.push(parseFloat(m[0].replace(',', '.')));
  }
  const offending: string[] = [];
  for (const q of quantitiesOf(text)) {
    if (!allowed.some(a => Math.abs(a - q.value) < 1e-9)) offending.push(`${q.value}${q.unit}`);
  }
  return { ok: offending.length === 0, offending };
}
/**
 * Script integrity, list-free: in a non-Latin target language, a Latin-script token is acceptable ONLY if it
 * appears verbatim in the facts (brand names, formulation codes, units the DB itself wrote). Anything else is
 * an English word that leaked through — no vocabulary needed to catch it.
 */
// Pesticide formulation codes are printed on the pack the farmer buys; they are never an English leak.
const FORMULATION_CODES = new Set(['wp', 'ec', 'sc', 'wg', 'sg', 'sl']);
export function scriptIntegrity(text: string, frame: FactFrame, targetIsLatin: boolean): { ok: boolean; leaks: string[] } {
  if (targetIsLatin) return { ok: true, leaks: [] };
  const factCorpus = frame.facts.map(f => `${f.gloss} ${(f.quantities ?? []).map(q => q.unit).join(' ')}`).join(' ').toLowerCase();
  const leaks = new Set<string>();
  for (const m of String(text ?? '').matchAll(/[A-Za-z][A-Za-z.\-]{1,}/g)) {
    const w = m[0]; if (factCorpus.includes(w.toLowerCase()) || FORMULATION_CODES.has(w.toLowerCase())) continue;
    leaks.add(w);
  }
  return { ok: leaks.size === 0, leaks: Array.from(leaks) };
}

/**
 * 2026-12-27 — A line left in the working language when the farmer's language is not written in Latin letters.
 * The word check above accepts any Latin word that stands in the facts, so a fact sentence copied as given
 * passed it (live case 27 Dec: the dose line and two notes reached a Marathi farmer in English). A product
 * name is a few Latin words; a run of five or more Latin-script words in a row is a sentence. Numbers and
 * punctuation between the words do not break the run; a word of any other script does.
 */
export function untranslatedLines(lines: ReadonlyArray<unknown>): string[] {
  const out: string[] = [];
  for (const raw of lines) {
    const line = String(raw ?? '').trim(); if (!line) continue;
    let run = 0; let longest = 0;
    for (const m of line.matchAll(/[\p{L}\p{M}]+/gu)) {
      if (/^[\p{Script=Latin}]+$/u.test(m[0])) { run++; if (run > longest) longest = run; } else run = 0;
    }
    if (longest >= 5) out.push(line);
  }
  return out;
}
/**
 * 2026-12-27 — A word that mixes letters of two Indic scripts (live case 27 Dec: one Odia letter inside a
 * Marathi word). The Indic blocks are 128 code points each from U+0900 to U+0D7F; a word whose letters fall
 * in more than one of them is returned.
 */
export function strayScriptWords(text: string): string[] {
  const out = new Set<string>();
  for (const m of String(text ?? '').matchAll(/[\p{L}\p{M}]+/gu)) {
    const blocks = new Set<number>();
    for (const ch of m[0]) {
      const cp = ch.codePointAt(0)!;
      if (cp >= 0x0900 && cp <= 0x0D7F) blocks.add((cp - 0x0900) >> 7);
    }
    if (blocks.size > 1) out.add(m[0]);
  }
  return Array.from(out);
}
/** The first JSON object in a model reply (code fences and text around it are ignored); null when there is none. */
export function parseJsonObject(raw: unknown): any | null {
  const text = String(raw ?? '').replace(/```json|```/g, '').trim();
  try { const v = JSON.parse(text); return v && typeof v === 'object' ? v : null; } catch { /* look for the object inside */ }
  const a = text.indexOf('{'); const b = text.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { const v = JSON.parse(text.slice(a, b + 1)); return v && typeof v === 'object' ? v : null; } catch { return null; }
}

/* ── prompts: instruct by MEANING, never by word list, never naming a language or crop ─────────── */
function systemPrompt(langCode: string): string {
  return [
    `You are the voice of a village agriculture advisor speaking to a farmer. The farmer's language code is "${langCode}". Write ONLY in that language, in the script that language is normally printed in. Never write it in the letters of another language.`,
    `You are an EXPLAINER. Every agronomic decision has already been made by the system and is given to you as FACTS.`,
    `You may not add, remove, generalise or alter any fact. No extra advice, no extra product, no extra reason, no extra safety note.`,
    `HOW TO SPEAK:`,
    `- Use the word a farmer of that language actually uses in the field for each concept. Not the textbook word, and never an English word written in that language's script.`,
    `- If you do not know a farmer's word for a concept, explain it in three or four simple words of that language instead of borrowing the English one.`,
    `- Address the farmer the way a respected younger advisor addresses an adult farmer in that language and culture. Never casual or familiar.`,
    `- Short sentences. One idea per sentence. A farmer with a few years of schooling must understand it on first reading.`,
    `- Every fact is given to you in a working language. Say every fact in the farmer's language: never copy a fact sentence as it is given. Only a product or brand name, a formulation code and a number stay as they appear in the facts. Keep all numbers exactly as given; you may also state the total for the land area when the area is provided.`,
    `- When a fact is an instruction followed by a list, keep both the instruction and the list.`,
    `Return ONLY a JSON object: {"greeting","what_happened","why","how_to_fix","how_lines":[],"extras":[{"title","text"}]}.`,
    `greeting = the respectful opening line. what_happened = the situation facts. why = the cause facts. how_to_fix = the action facts in plain words. how_lines = one short line per input/method/safety/check fact, in the order given. extras = the note facts.`,
    `Say each fact once. how_lines and extras never repeat a sentence already said in what_happened, why or how_to_fix.`,
  ].join('\n');
}
function criticPrompt(langCode: string): string {
  return [
    `You check text written for a farmer whose language code is "${langCode}".`,
    `Find ONLY these problems and list the exact offending words:`,
    `1. an English or technical word written in this language's script instead of the word farmers really use;`,
    `2. an abbreviation or acronym a farmer would not know;`,
    `3. a textbook or scientific word where an everyday farming word exists in this language;`,
    `4. wording that addresses the farmer casually or disrespectfully.`,
    `Do not comment on agronomy, correctness, numbers or completeness — those are verified elsewhere.`,
    `Return ONLY JSON: {"flags":[{"span":"<offending word>","fix":"<the word or short phrase a farmer of this language would use>"}]}. Empty list if the text is already farmer's language.`,
  ].join('\n');
}

const LATIN_SCRIPT_LANGS = new Set(['en']); // a language is treated as Latin-script only when the app says so

export async function explainDecision(opts: {
  frame: FactFrame; lang: string;
  llm: (system: string, user: string) => Promise<string>;
  factsOnlyCard: Omit<ExplainedCard, 'explained_by' | 'verification'>;
  traceId?: string; maxRepairs?: number;
}): Promise<ExplainedCard> {
  const { frame, lang, llm } = opts;
  const targetIsLatin = LATIN_SCRIPT_LANGS.has(String(lang).toLowerCase());
  const factsOnly: ExplainedCard = { ...opts.factsOnlyCard, explained_by: 'FACTS_ONLY', verification: { numbers_ok: true, script_ok: true, critic_flags: [], attempts: 0 } };
  const userPrompt = `FACTS (the only source of truth):\n${JSON.stringify(frame, null, 1)}`;
  const maxRepairs = opts.maxRepairs ?? 1;
  let attempts = 0; let critique: string[] = [];

  let draft: any = null;
  let repairNote = '';
  while (attempts <= maxRepairs) {
    attempts++;
    let raw: string;
    try { raw = await llm(systemPrompt(lang), userPrompt + repairNote); }
    catch (e) { console.warn(`[EXPLAINER] generate failed (${(e as Error)?.message ?? e}) — facts-only card used`); return { ...factsOnly, verification: { ...factsOnly.verification, attempts } }; }
    draft = parseJsonObject(raw);
    if (!draft) { console.warn('[EXPLAINER] non-JSON output — facts-only card used'); return { ...factsOnly, verification: { ...factsOnly.verification, attempts } }; }

    const joined = [draft.greeting, draft.what_happened, draft.why, draft.how_to_fix, ...(draft.how_lines ?? []), ...(draft.extras ?? []).map((e: any) => e?.text)].filter(Boolean).join('\n');
    const nums = numbersBacked(joined, frame);
    const scriptWords = scriptIntegrity(joined, frame, targetIsLatin);
    // 2026-12-27 — two more script checks, both without any word list (see the functions).
    const untranslated = targetIsLatin ? [] : untranslatedLines([draft.what_happened, draft.why, draft.how_to_fix,
      ...(draft.how_lines ?? []), ...(draft.extras ?? []).map((e: any) => e?.text)]);
    const strayLetters = strayScriptWords(joined);
    const script = {
      ok: scriptWords.ok && untranslated.length === 0 && strayLetters.length === 0,
      leaks: scriptWords.leaks,
    };

    // Deterministic checks passed → accept in one call; the critic is advisory and only consulted on failure.
    critique = [];
    if (!(nums.ok && script.ok)) try {
      const cRaw = await llm(criticPrompt(lang), joined);
      const cj = JSON.parse(cRaw.replace(/```json|```/g, '').trim());
      critique = Array.isArray(cj?.flags) ? cj.flags.filter((f: any) => f?.span).map((f: any) => `${f.span}→${f.fix ?? ''}`) : [];
    } catch { /* critic is advisory; its absence never blocks a valid draft */ }

    const clean = nums.ok && script.ok && critique.length === 0;
    if (clean) {
      console.log(`[EXPLAINER] trace=${opts.traceId ?? '-'} lang=${lang} attempts=${attempts} verified`);
      return { greeting: draft.greeting ?? factsOnly.greeting, what_happened: draft.what_happened ?? '', why: draft.why ?? '', how_to_fix: draft.how_to_fix ?? '',
        how_lines: Array.isArray(draft.how_lines) ? draft.how_lines.map(String) : factsOnly.how_lines,
        extras: Array.isArray(draft.extras) ? draft.extras.filter((e: any) => e?.text).map((e: any) => ({ title: String(e.title ?? ''), text: String(e.text) })) : factsOnly.extras,
        explained_by: attempts > 1 ? 'LLM_REPAIRED' : 'LLM',
        verification: { numbers_ok: true, script_ok: true, critic_flags: [], attempts } };
    }

    if (!nums.ok) {
      // a number that is not in the facts is an invention — never repaired, always dropped to the facts
      console.warn(`[EXPLAINER] trace=${opts.traceId ?? '-'} unbacked numbers ${nums.offending.join(', ')} — facts-only card used`);
      return { ...factsOnly, verification: { numbers_ok: false, script_ok: script.ok, critic_flags: critique, attempts } };
    }
    if (attempts > maxRepairs) {
      // 2026-12-27 — a draft whose facts, numbers and words are right but which still carries a copied line or
      // a wrong letter after the rewrite is kept (it was accepted before these two checks existed); the
      // farmer's-language text is of more use to the farmer than the working-language facts card.
      if (scriptWords.ok) {
        console.warn(`[EXPLAINER] trace=${opts.traceId ?? '-'} lang=${lang} attempts=${attempts} kept with untranslated_lines=${untranslated.length} stray_script_words=${strayLetters.length}`);
        return { greeting: draft.greeting ?? factsOnly.greeting, what_happened: draft.what_happened ?? '', why: draft.why ?? '', how_to_fix: draft.how_to_fix ?? '',
          how_lines: Array.isArray(draft.how_lines) ? draft.how_lines.map(String) : factsOnly.how_lines,
          extras: Array.isArray(draft.extras) ? draft.extras.filter((e: any) => e?.text).map((e: any) => ({ title: String(e.title ?? ''), text: String(e.text) })) : factsOnly.extras,
          explained_by: 'LLM_REPAIRED',
          verification: { numbers_ok: true, script_ok: false, critic_flags: critique, attempts } };
      }
      break;
    }
    repairNote = `\n\nREWRITE. Problems found in your previous answer — fix ONLY the wording, keep every fact and number identical:\n`
      + (script.leaks.length ? `- these English words leaked into the farmer's script: ${script.leaks.join(', ')}. Use the farmer's word of this language, or explain in simple words.\n` : '')
      + (untranslated.length ? `- these lines were left in the working language instead of the farmer's language and script; say them in the farmer's language: ${untranslated.map((l) => JSON.stringify(l)).join(' ')}\n` : '')
      + (strayLetters.length ? `- these words contain letters of a different script than the rest of the text; write them correctly: ${strayLetters.join(', ')}\n` : '')
      + (critique.length ? `- replace these: ${critique.join('; ')}\n` : '');
    console.log(`[EXPLAINER] trace=${opts.traceId ?? '-'} repair pass: leaks=[${script.leaks.join(',')}] untranslated_lines=${untranslated.length} stray_script_words=[${strayLetters.join(',')}] critic=[${critique.join(',')}]`);
  }
  console.warn(`[EXPLAINER] trace=${opts.traceId ?? '-'} still not farmer-clean after ${attempts} passes — facts-only card used`);
  return { ...factsOnly, explained_by: 'FACTS_ONLY', verification: { numbers_ok: true, script_ok: false, critic_flags: critique, attempts } };
}
