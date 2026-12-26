# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/i18n/ui-strings.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
//   2026-08-17 14:10 UTC — i18n forensic fix PART A: added the previously
//     hardcoded farmer-visible keys (advisory.reason_header, clarify.*,
//     data_audit.*, chat.greeting, chat.closing) to the key union, refreshed
//     every SEED entry so it matches the current `ui_translations` en/hi/mr
//     rows verbatim, and paginated the ui_translations load (the table now
//     exceeds the PostgREST 1000-row cap).
//   2026-08-16 08:20 UTC — FIX 1 (mode tap never saved): the app sends the
//     LABEL text, not the i18n key, so MODE_OPTION_VALUES[label] always missed.
//     Added normalizeChip / uiKeyForDisplayText / resolveTappedFarmingMode /
//     resolveTappedPreference — label→ui_key resolution across every loaded
//     language (ui_translations + SEED), key-first, label fallback.
//   2026-08-15 17:45 UTC — Farming-mode system: land-scoped mode taxonomy
//     (`land_crops.farming_type`), DB-first resolution through `ui_translations`
//     (loadUiTranslations), mode<->preference mapping helpers and MODE_OPTION
//     values for the badge/sheet + PREFERENCE_UPDATE chip. No agronomic content.
//   2026-08-15 09:40 UTC — NEW: DB-first resolver for the organic-preference
//     flow keys (DOC 1 / FIX 1 + FIX 2). Resolution order:
//       1. ui_translations (DB SSOT)
//       2. translation cache (observation_translations / decision_rules i18n_key)
//       3. spec-provided seed copy below
//     No agronomic content lives here — chrome/UI copy only.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/i18n__ui-strings.md; no code changed.

```
