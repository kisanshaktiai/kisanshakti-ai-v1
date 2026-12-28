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
