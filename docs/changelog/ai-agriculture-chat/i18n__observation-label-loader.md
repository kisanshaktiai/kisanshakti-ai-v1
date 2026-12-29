# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/i18n/observation-label-loader.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
// 2026-08-08 — v1.1.0 — Two DB-verified fixes to farmer-label resolution:
//   (1) AGNOSTIC-TOKEN FIX: the crop-agnostic fallback tested `!t.crop_code`
//       (NULL/empty only). Live observation_translations now holds 0 NULL rows
//       and 3,115 rows with crop_code='all' (wildcard unified 'universal'→'all'
//       on 2026-08-08). `!('all')` is false, so the crop-agnostic fallback
//       matched ZERO rows: 60+ generic Marathi labels (general_yellowing,
//       chlorosis, interveinal_chlorosis…) were unreachable for any
//       crop-specific query. Now agnostic = {NULL, '', 'all', 'universal', '*'}
//       via isAgnostic(), aligned to crop_code_registry scope tokens.
//   (2) DUAL-LANGUAGE + FAIL-CLOSED: query now fetches the farmer language AND
//       'en' in one call; resolution order is crop-specific+lang →
//       agnostic+lang → crop-specific+en → agnostic+en. When nothing exists,
//       the entry is marked is_fallback=true (synthetic formatCodeAsLabel) and
//       [OBS_LABEL_MISSING] is logged, so the farmer-facing path
//       (diagnosis-first-generator) can DROP the option instead of showing a
//       raw snake_case code. Non-farmer consumers keep working unchanged — the
//       Map still contains every requested code (additive, non-breaking).
//   Signature, return type, and RC-3 crop-aware selection preserved. Verified
//   against live schema: observation_translations(observation_code,
//   language_code, display_text, description_text, crop_code).
// 2026-07-26 17:10 UTC — RC-2/RC-3: label map keyed by canonicalObsCode.
// OBSERVATION LABEL LOADER - SSOT-COMPLIANT
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/i18n__observation-label-loader.md; no code changed.

```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `export const DEFAULT_CLARIFICATION_CODES: string[] = [];`:

```text
// 2026-07-09 21:15 UTC — Neutralized DEFAULT_CLARIFICATION_CODES to [].
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 90, above: `const pickTranslation = (canon: string): { row: any; lang: string } | null => {`

```text
    // Resolution priority (RC-3 crop-aware, v1.1.0 language-aware):
    //   crop-specific + farmer-lang
    //   crop-agnostic + farmer-lang   ('all'/'universal'/'*'/NULL)
    //   crop-specific + en
    //   crop-agnostic + en
    // Rows for a DIFFERENT crop are ignored entirely (RC-3).
```

### Line 27, above: `is_fallback?: boolean;`

```text
  /** v1.1.0: true when display_text is a synthetic code fallback (no DB row
   *  in farmer language or English). Farmer-facing callers should DROP options
   *  whose label is_fallback; internal/debug callers may keep it. */
```
