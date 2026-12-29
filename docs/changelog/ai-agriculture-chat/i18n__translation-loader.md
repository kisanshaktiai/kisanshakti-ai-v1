# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/i18n/translation-loader.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
//   2026-08-08 — v2.1.0 — FIX (I18N truncation, root cause of Marathi option
//     leakage): initializeTranslationCache() paginated. Both source reads
//     previously used a single .limit(5000) / .limit(2000); PostgREST caps a
//     single response at 1,000 rows, so observation_translations (5,438 rows)
//     loaded only ~1,000 (~80% of Marathi labels silently missing) and
//     decision_rules i18n_keys (1,824) capped at 1,000. Reads now page in
//     1,000-row keyset windows until exhausted, with a post-load assertion
//     that logs [I18N_COVERAGE] loaded-vs-expected so any future truncation is
//     visible instead of silent. No signature or cache-shape change — pure
//     drop-in. Verified against live schema 2026-08-08: observation_translations
//     columns (observation_code, language_code, display_text, description_text);
//     decision_rules columns (i18n_key, action_text, reason_text, cause,
//     category). Ordering keys: observation_translations has no single unique
//     column exposed, so we page by a stable composite cursor
//     (observation_code, language_code); decision_rules pages by id.
//   (prior) v2.0.0 — key-first resolution, English-only rule storage.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/i18n__translation-loader.md; no code changed.

```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 114, above: `async function loadAllRows(`

```text
// ─────────────────────────────────────────────────────────────────────────
// PAGINATION HELPER — pulls an entire table in PAGE_SIZE windows.
// Uses range() offset paging (works for any table; no unique-cursor needed).
// Stops when a short page returns, or MAX_PAGES is hit (logged as a warning).
// ─────────────────────────────────────────────────────────────────────────
```
