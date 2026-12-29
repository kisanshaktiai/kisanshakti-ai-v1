# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/agents/intent-classifier.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-08-02 19:05 UTC — P0-B.1 (amended): the crop-scoped candidate list is
 *   now labelled from `intent_translations` in the farmer's language
 *   ("WEED_PROBLEM — तण समस्या / Weed problem") so vernacular queries bind to
 *   the right code on the FIRST call; added `[INTENT_CROP_SCOPE_REJECT]`
 *   backstop log and CODE-token extraction. No second classifier call.
 * 2026-08-02 — P0-B.1/B.2: (1) the canonical code list handed to the LLM is
 *   now intersected with the intents that `intent_observation_mapping` scopes
 *   to the LOCKED crop, so a cotton-scoped intent can never be returned for a
 *   rice field; (2) emergency keyword matching is Unicode-mark-insensitive
 *   (NFC + anusvara/candrabindu/nukta stripped on BOTH sides) so spelling
 *   variants like तन/तण match.
 * 2026-07-22 — Phase 2 expansion: added SHADOW dual-read against the shared
 *   observation-index (utils/db-ssot/observation-index.ts). Compares the
 *   legacy `observation_intent_master` load against `getObservationIntent()`
 *   and emits `[OBS_INDEX_DIFF]` on any missing intent. Non-authoritative;
 *   legacy set is still returned unchanged. Extends the 7-day watch beyond
 *   symbol-resolver so Phase 3b cutover has coverage on intent lookups.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ARCHITECTURAL CONTRACT — INTENT CLASSIFIER v4.0.0
 *
 * Role: language → canonical intent_code. Nothing else.
 *
 * v4.0.0 (Fix 1) changes:
 * - Intent code whitelist is loaded LIVE from observation_intent_master
 *   (the single source of truth — 88 codes verified). No more hand-maintained
 *   in-file lists drifting out of sync.
 * - LLM prompt receives the full canonical list as a hard constraint.
 * - LLM output is validated against the DB-loaded Set.
 * - Invalid output → 1 stricter retry → fallback GENERAL_CROP_INFO @ 0.3.
 * - Emergency keyword fallback is retained for total LLM outage, but every
 *   emitted code is gated through the same canonical Set before return.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/agents__intent-classifier.md; no code changed.
 * ───────────────────────────────────────────────────────────────────────────
 * 2026-12-14 UTC — crop scope read from observation_intent_master.applicable_crops, not from the card
 *   table (audit 13 Dec, B1).
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 574, above: `const MARK_RE = /[\u0901\u0902\u093C\u0981\u0982\u09BC\u0A01\u0A02\u0A3C\u0B01\u0B02\u0B3C\u0C00\u0C01\u0C02\u`

```text
/**
 * P0-B.2 — Unicode-mark-insensitive folding. NFC-normalises, then strips the
 * combining marks that farmers routinely omit or add: anusvara (U+0902),
 * candrabindu (U+0901) and nukta (U+093C), plus their Indic-block siblings
 * (U+0981/0982, U+0A01/0A02, U+0B01/0B02, U+0C01/0C02, U+0C82, U+0CBC,
 * U+0D02, U+0A3C, U+0B3C). Retroflex vs dental phonemes (ण vs न) are NOT
 * folded — that would collapse genuinely distinct words.
 */
```

### Line 465, above: `const lane = landContext?.cultivation_method || null;`

```text
  // P0-C — CULTIVATION LANE GUARD (DB-SSOT).
  // observation_intent_master.cultivation_method_applicable is the authority on which
  // intents are meaningful for the field's establishment lane. A transplant intent must
  // never be produced for a direct-seeded field.
```

### Line 442, above: `let allowedCodes = validCodes;`

```text
  // P0-B.1 — CROP SCOPE GUARD (DB-SSOT, no hardcoded crop or intent lists).
  // 2026-12-14 — the authority is observation_intent_master.applicable_crops: an intent defined for named
  // crops is offered only on those crops; an intent with no list is offered on every crop. The card table
  // (intent_observation_mapping) is no longer read here: it hid weeds, yellowing, fruit drop and sap-sucking
  // pests from most crops and offered cotton-only intents on wheat (audit 13 Dec, B1).
```

### Line 388, above: `async function callClassifierLLM(prompt: string, strict: boolean): Promise<{ intent_code: string; confidence: `

```text
// 2026-09-27 — model chain from registry task brain.classify (was getBestAvailableProvider():
// AI_MODELS.openai.default, else AI_MODELS.gemini.default, one provider, no fallback).
// Request knobs unchanged: 1024 tokens, temperature 0 / 0.1 where the model's contract allows one,
// JSON mode for every provider except Gemini (the old `!isGemini` rule). The old same-model 429
// retry loop is replaced by the route's next model.
```

### Line 251, above: `if (mode === 'SYMPTOM_DRIVEN' || mode === 'DIFFERENTIAL' || mode === 'AUTO') return 'DECISION';`

```text
  // Conservative DB-contract fallback: symptom/differential/auto intents remain
  // on the Decision Graph; explicit information-module/general contracts can use
  // the Knowledge Plane. DIRECT alone is not sufficient because many DIRECT
  // intents are actual advisories.
```

### Line 217, above: `const hits: string[] = [];`

```text
  // Inverse-document-frequency filter: a farmer word that matches many codes
  // (generic verbs, "is", "what") carries no signal — keep only discriminative
  // words. Pure IR statistics over DB rows, no curated stopword list.
```

### Line 154, above: `function editDistanceAtMost1(a: string, b: string): boolean {`

```text
/**
 * Generic (language-agnostic) fuzzy lexical bridge. Tokens of the farmer's
 * message are matched against the DB vocabulary in `intent_translations`
 * (display_text) exactly, or with Levenshtein distance 1 — which covers the
 * phonetic near-misses farmers type. This is a STRING algorithm over DB rows:
 * no crop list, synonym table or agronomic knowledge lives in TypeScript, and
 * no phoneme class (e.g. ण↔न) is folded. The matches are surfaced to the LLM
 * as evidence; the LLM still chooses the code.
 */
```

### Line 74, above: `let _intentLabels: Map<string, Record<string, string>> | null = null;`

```text
// INTENT LABEL REGISTRY (DB-SSOT) — `intent_translations` is the authority on
// how each canonical intent reads in the farmer's own language. Loaded once
// per cold start; used ONLY to label the candidate list handed to the LLM so
// vernacular queries ("तण" = weeds) bind to the right code. No agronomic
// knowledge, crop list or synonym table lives in TypeScript.
```
