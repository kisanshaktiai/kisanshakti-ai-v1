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
