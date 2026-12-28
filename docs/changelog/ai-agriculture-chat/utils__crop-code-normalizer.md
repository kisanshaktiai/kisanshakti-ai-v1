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
