# Change log — `supabase/functions/ai-agriculture-chat/utils/crop-code-normalizer.ts`

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `const CANONICAL_CODES = new Set<string>([`:

```text
// ─────────────────────────────────────────────────────────────────────────
// CANONICAL CODES — every value below verified present & active in
// public.crops.value on 2026-08-08. Do NOT add codes here without a
// corresponding crops-master row.
// ─────────────────────────────────────────────────────────────────────────
```

In-code note that stood above `const ALIAS_TO_CANONICAL: Record<string, string> = {`:

```text
// ─────────────────────────────────────────────────────────────────────────
// ALIAS MAP: any input spelling → canonical crops.value
// Sections: canonical passthrough · English · legacy v1 SHORT codes ·
// Marathi (verified vs crops.label_mr 2026-08-08) · Hindi.
// ─────────────────────────────────────────────────────────────────────────
```

In-code note that stood above `'कापूस': 'cotton', 'सोयाबीन': 'soybean', 'सोयाबिन': 'soybean',`:

```text
  // Marathi — every mapping verified against crops.label_mr (2026-08-08)
```

In-code note that stood above `export const UNREGISTERED_CROPS: Record<string, string> = {`:

```text
// Crops the app receives as input but which have NO row in public.crops
// (verified absent 2026-08-08). Per the no-fabrication rule they resolve to
// '' (unknown → clarification). To support them: INSERT into public.crops
// first, then move the alias into ALIAS_TO_CANONICAL.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 201, above: `export function getCropCodeVariants(raw: string | undefined | null): string[] {`

```text
/**
 * All match variants for filtering rule/mapping rows by crop.
 * v2 guarantees the CANONICAL LOWERCASE value is present (v1 did not — DB
 * matching only worked via case-folding of the UPPER full name), keeps the
 * v1 legacy variants (SHORT + UPPER full + raw-upper) transitionally so any
 * still-contaminated DB rows match until cleanup completes, and includes the
 * sanctioned scope tokens exactly as they appear in the database.
 */
```

### Line 145, above: `export function normalizeCropCode(raw: string | undefined | null): string {`

```text
// ─────────────────────────────────────────────────────────────────────────
// PUBLIC API (drop-in: same four exported symbols as v1)
// ─────────────────────────────────────────────────────────────────────────

/**
 * Normalize any crop name/code (EN/HI/MR, any case, legacy short codes) to
 * the canonical lowercase public.crops.value.
 * Returns '' (falsy) when the crop is unknown/unregistered/ambiguous —
 * NEVER 'ALL'. Existing guards (`|| undefined`, `|| ''`) route '' into the
 * no-crop-context / clarification path instead of universal-scope leakage.
 * Scope tokens ('all','ALL','*','universal','general') pass through
 * lowercased, since DB rows legitimately use them as applicability scope.
 */
```

## Comments moved on 2026-12-29 (2) to keep the function under the deploy size limit; no code changed

### Line 1, above: `export const CROP_CODE_NORMALIZER_VERSION = '2.0.0';`

```text
// 2026-12-28 19:15 UTC — Archive: docs/changelog/ai-agriculture-chat/utils__crop-code-normalizer.md
// ═══════════════════════════════════════════════════════════════════════════
// CROP CODE NORMALIZER — Single Source of Truth  (v2.0.0, 2026-08-08)
// ═══════════════════════════════════════════════════════════════════════════
// CANONICAL WIRE FORMAT (final decision, crop_code audit 2026-08-08):
//   lowercase snake_case values of  public.crops.value  (UNIQUE constraint).
//   e.g. 'sugarcane', 'cotton', 'pigeon_pea', 'green_gram', 'grapes'.
//
// WHAT CHANGED vs v1.0.0 (and why):
//   • v1 normalized to UPPERCASE SHORT codes ('SC','CTN','SOY','WHT'...) — a
//     third vocabulary matching NEITHER the DB (lowercase full names,
//     1,802/1,866 decision_rules verified) NOR the UPPER full-name literals
//     in agents. Short codes leaked into canonical_hint_mapping (42 rows) and
//     observation_translations (18 rows). v2 outputs the DB value directly.
//   • v1 mapped unknown crops to 'ALL' — silent scope escalation (a farmer
//     with an unrecognized crop received ALL-crop rules; Invariant-8
//     violation). v2 returns '' (falsy) so existing `|| undefined` / `|| ''`
//     guards route to clarification instead. Strict variant provided below.
//   • v1 targets 'TUR','GRAM','MUNG','URAD','GRP' do not exist in crops.value
//     (verified 2026-08-08: canonical are pigeon_pea, chickpea, green_gram,
//     black_gram, grapes). v2 maps aliases to the verified values.
//   • 'TURMERIC'/'HALDI' and 'GINGER'/'ADRAK' were mapped to codes ('TUR_C',
//     'GNG') that have NO row in crops master. v2 does NOT invent codes for
//     them — see UNREGISTERED_CROPS. Register them in public.crops first.
//   • 'PEPPER' alias removed: ambiguous between crops.value 'chilli' and
//     'capsicum' (both exist). Ambiguous input → clarification, not a guess.
//     ('MIRCHI'/'मिरची'/'मिर्च' remain → 'chilli'.)
//
// DROP-IN COMPATIBILITY (verified against live import graph, 182 files):
//   Exported symbols unchanged: CROP_CODE_NORMALIZER_VERSION,
//   normalizeCropCode(raw): string, getFullCropName(code): string,
//   getCropCodeVariants(raw): string[].
//   • orchestrator.ts calls `.toLowerCase()` on normalizeCropCode() output —
//     return type stays `string`; output is already lowercase (no-op).
//   • bundled-rules/loader.ts & layered-rule-evaluator.ts lowercase the
//     variants and match rule.crop_code — v2 variants now INCLUDE the
//     canonical lowercase value (v1 did not; matching only worked via the
//     legacy shotgun). Legacy SHORT/UPPER variants retained transitionally
//     so any contaminated DB rows still match until Phase-cleanup runs.
//   • getFullCropName keeps v1 behavior (UPPERCASE display name) — it is
//     DISPLAY-ONLY. Never write its output to any crop_code column.
// ═══════════════════════════════════════════════════════════════════════════
```
