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

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 188, above: `export async function loadUiTranslations(supabase: any): Promise<void> {`

```text
/**
 * Load the whole `ui_translations` table once per cold start (DB is SSOT).
 * PostgREST caps a single select at 1000 rows and the catalog (62 keys × 14
 * languages) is already past that — page with an explicit range window.
 */
```

### Line 44, above: `const SEED: Record<UiStringKey, Record<string, string>> = {`

```text
/**
 * DISASTER FALLBACK ONLY.
 *
 * `ui_translations` in the database is the single author of every
 * farmer-facing server string. This SEED map exists purely so a cold start
 * that cannot reach the DB still renders something non-broken. It is a
 * verbatim mirror of the current en/hi/mr rows — if you change copy, change
 * the DB row first and then refresh this mirror. Never author new copy here.
 */
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 287, above: `export function normalizeChip(text: string): string {`

```text
// ── FIX 1: tap resolution by LABEL (chips send display text, not keys) ───────

/** Trim, drop leading emoji/pictographs, collapse whitespace, lowercase Latin. */
```

### Line 217, above: `const flat = (x: string) => x.toUpperCase().replace(/[._\s-]+/g, ' ').trim();`

```text
  // getTranslation() returns a de-underscored key echo when nothing is cached.
  // 2026-12-27 — both sides are flattened: the echo keeps the dot of the key, so it was shown to farmers as text.
```
