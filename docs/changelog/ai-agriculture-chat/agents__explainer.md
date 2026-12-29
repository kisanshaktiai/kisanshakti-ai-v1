# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/agents/explainer.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-10-05 10:30 UTC — Indic digits (all 9 Indian scripts) folded to ASCII before the number check, so a
 *     number written in Devanagari etc. is verified instead of slipping past; formulation codes (WP/EC/SC/WG/SG/SL)
 *     never count as English leaks; the critic only runs when the deterministic checks fail (a clean draft is
 *     accepted in one LLM call instead of two-to-four sequential ones).
 *
 * EXPLAINER — layer 3 of the neuro-symbolic brain (2026-09-09, replaces the curated farmer_glossary approach).
 *
 * ARCHITECTURE
 *   Layer 1 (LLM)      : farmer's words, any language → intent + observations.
 *   Layer 2 (symbolic) : hypotheses + SSOT + decision_rules → ONE decision. All agronomy is decided here.
 *   Layer 3 (LLM, this): explains that decision in the farmer's language. It may not add, remove or alter a fact.
 *
 * WHY NO WORD LIST. A curated term table caps the app at the languages and crops someone hand-seeded, which
 * breaks both the language-agnostic and the crop-agnostic policy. The model already knows how a farmer speaks in
 * every one of these languages; what it lacked was (a) instruction by MEANING instead of an English string to
 * translate, and (b) verification. So the symbolic layer emits a semantic FACT FRAME — each fact carries its
 * role, its concept type, its canonical code and its quantities — and this module instructs by meaning, then
 * verifies deterministically (facts and numbers, language-independent) and linguistically (a critic pass in the
 * same language that finds English-words-written-in-the-local-script without any hardcoded list), then repairs.
 * Nothing here names a language, a crop, a pest or a term.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-26 — numbersBacked: numbers that stand in the database fact text itself are backed.
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/agents__explainer.md; no code changed.
```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

```text
 * 2026-12-27 — Prompt: write in the language's own script and say every fact in the farmer's language. Two new checks
 *   without word lists: a line left in the working language (untranslatedLines) and a word mixing two Indic scripts
 *   (strayScriptWords); both ask for one rewrite, and a draft that still has them is kept, not replaced by the facts
 *   card. A model reply with text around its JSON is read (parseJsonObject).
 * 2026-12-26 — numbersBacked: numbers that stand in the database fact text itself are backed.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 223, above: `if (scriptWords.ok) {`

```text
      // 2026-12-27 — a draft whose facts, numbers and words are right but which still carries a copied line or
      // a wrong letter after the rewrite is kept (it was accepted before these two checks existed); the
      // farmer's-language text is of more use to the farmer than the working-language facts card.
```

### Line 105, above: `export function strayScriptWords(text: string): string[] {`

```text
/**
 * 2026-12-27 — A word that mixes letters of two Indic scripts (live case 27 Dec: one Odia letter inside a
 * Marathi word). The Indic blocks are 128 code points each from U+0900 to U+0D7F; a word whose letters fall
 * in more than one of them is returned.
 */
```

### Line 86, above: `export function untranslatedLines(lines: ReadonlyArray<unknown>): string[] {`

```text
/**
 * 2026-12-27 — A line left in the working language when the farmer's language is not written in Latin letters.
 * The word check above accepts any Latin word that stands in the facts, so a fact sentence copied as given
 * passed it (live case 27 Dec: the dose line and two notes reached a Marathi farmer in English). A product
 * name is a few Latin words; a run of five or more Latin-script words in a row is a sentence. Numbers and
 * punctuation between the words do not break the run; a word of any other script does.
 */
```

### Line 68, above: `const FORMULATION_CODES = new Set(['wp', 'ec', 'sc', 'wg', 'sg', 'sl']);`

```text
/**
 * Script integrity, list-free: in a non-Latin target language, a Latin-script token is acceptable ONLY if it
 * appears verbatim in the facts (brand names, formulation codes, units the DB itself wrote). Anything else is
 * an English word that leaked through — no vocabulary needed to catch it.
 */
// Pesticide formulation codes are printed on the pack the farmer buys; they are never an English leak.
```

### Line 56, above: `for (const f of frame.facts) {`

```text
  // 2026-12-26 — a number written inside the database's own fact text (a variety name, a product strength,
  // a day window) is a fact, not an invention. Live case 25 Dec: a variety code in the rule text was read
  // as an "unbacked number" and the whole farmer-language explanation was thrown away.
```

### Line 29, above: `const INDIC_DIGIT_ZEROS = [0x0966, 0x09E6, 0x0A66, 0x0AE6, 0x0B66, 0x0BE6, 0x0C66, 0x0CE6, 0x0D66];`

```text
/* ── quantity extraction: unit-agnostic, no vocabulary ─────────────────────────────────────────── */
// Zero code points of the Indic digit blocks (Devanagari, Bengali, Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam).
```
