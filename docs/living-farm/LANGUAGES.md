# Languages

## State on 2026-11-29

The language list holds 14 languages. The pickers offer three (English, Hindi, Marathi), because `TRANSLATED_LANGUAGES` in `src/i18n/config.ts` lists only languages with every screen bundle, so that no screen falls back to English.

English has 34 screen bundles (5,081 strings) under `src/i18n/locales/en/`, plus the core file `src/i18n/locales/en.json` (426 strings). Punjabi and Tamil had only a core file (423 strings each). The other nine had nothing.

Decision (product owner, 2026-11-29): translate the whole app into all 11 remaining languages together, in phases, and switch a language on only when its set is complete.

## Progress

Run `node scripts/i18n-progress.mjs` for the live numbers.

| Phase | Bundle | Languages | Status |
|---|---|---|---|
| 1 | `auth.json` (login, PIN, reset) | pa, ta, te, bn, gu, kn, ml, or, as, ur, sa | written 2026-11-29, not reviewed by a native speaker |

33 bundles and the core file remain for each of the 11 languages.

## How a bundle is added

1. `python3 scripts/i18n/fill.py dump <bundle>` prints the English text, one string per line.
2. The translation is written to `scripts/i18n/work/<bundle>.<lang>.txt`, one line per string in the same order. A line `=` keeps the English value (used for the file's own `__meta` lines); `=N` repeats line N.
3. `python3 scripts/i18n/fill.py build <bundle> <lang> ...` checks the line count and every `{{placeholder}}`, then writes `src/i18n/locales/<lang>/<bundle>.json` with the English key order.
4. `src/i18n/partialLocales.test.ts` checks every bundle a half-done language has against English, key for key.

## Before a language is switched on

- All 34 bundles and the core file are present and pass the tests.
- Its code is added to `TRANSLATED_LANGUAGES` and to `pageImporters` in `src/i18n/config.ts`.
- A native speaker has read the farm terms. These translations are written by an AI model and have not been checked by a speaker of each language.
- Urdu is written right to left. The app has no right-to-left layout today; that is separate work before Urdu can be offered.
