# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/decision/diagnosis-first-generator.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
//   2026-09-26 00:00 UTC — Type fix: explicit annotation for `options` array so optional `cause` field is preserved when pushing photo option (no runtime change)
//   2026-08-07 17:50 UTC — GAP A: cause labels resolve by decision_rules.i18n_key
//     first; sentence-based translateCause is fallback only; [I18N_KEY_MISS]
//     warning deduped per key per request.
//   2026-08-08 00:00 UTC — FIX 5: i18n by key. Diagnosis question resolved via
//     DB translation cache (UI_DIAGNOSIS_QUESTION_*) instead of a hardcoded
//     English sentence; English retained as last-resort fallback only.
// DIAGNOSIS-FIRST RESPONSE GENERATOR (v1.0.0)
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/decision__diagnosis-first-generator.md; no code changed.

```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

In-code note that stood above `const DIAGNOSIS_QUESTION_FALLBACK = {`:

```text
// FIX 5 (2026-08-08) — i18n BY KEY, NOT BY ENGLISH SENTENCE.
// These English strings are LAST-RESORT fallbacks. The question is resolved
// through the DB translation cache using a stable i18n key so a Marathi or
// Hindi farmer never receives an English sentence that the narration layer
// then has to guess at.
```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `export const DIAGNOSIS_FIRST_VERSION = '2.2.0';  // v2.0.0: DB-driven i18n, removed hardcoded CAUSE_`:

```text
// 2026-08-12 — v2.2.0 — Fail-closed farmer options (forensic audit fix):
//   (a) formatForClarificationUI renders the OBSERVATION label (visible symptom)
//       as the farmer chip, never the English decision_rules.cause;
//   (b) options whose observation label is missing/synthetic are DROPPED with
//       [OPTION_DROPPED_NO_OBSERVATION] (verified: RICE_NUTR_*_DEFICIT_001 are
//       rule ids absent from observation_master — exactly the bad card seen);
//   (c) language-leak lock: non-English session options must contain native
//       script or are dropped with [LANGUAGE_LEAK];
//   (d) DiagnosisFirstOutput.language carries session language into the
//       formatter. Depends on observation-label-loader v1.1.0 (is_fallback).
```

In-code note that stood above `const _i18nKeyMissSeen = new Set<string>();`:

```text
// GAP A (2026-08-07) — KEY-FIRST CAUSE TRANSLATION.
// Previously the cause label was resolved by feeding the English sentence into
// translateCause(), which produced one production warning per sentence per
// option. decision_rules.i18n_key is populated for 1,817 rules, so the key is
// the authority: look it up first, and only fall back to the sentence when the
// row carries no key or the key has no translation row.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 734, above: `const codeLike = (s: string): boolean =>`

```text
  // Synthetic code fallbacks (raw observation_key / rule tokens), not labels:
  // empty, contains underscores, or ALL_CAPS token. Real DB labels never carry
  // underscores (verified against observation_translations.display_text).
```

### Line 718, above: `const sessionLang = String(output.language || 'en').toLowerCase();`

```text
  // v2.2.0: fail-closed, observation-first. The farmer chip is the OBSERVATION
  // (visible symptom in the farmer's language); options with no farmer-
  // observable observation label are dropped, never shown as an English rule
  // cause or a raw code. Language-leak lock enforces native script.
```

### Line 173, above: `if (label && label.display_text && (label as any).is_fallback !== true) {`

```text
  // v2.2.0: is_fallback === true means no real DB label existed in the farmer
  // language or English (observation-label-loader v1.1.0). Treat as "no
  // observation label" so the option is dropped downstream instead of showing
  // a raw snake_case code to the farmer.
```
