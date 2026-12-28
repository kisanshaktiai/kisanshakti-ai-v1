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
