# Archived change log — `supabase/functions/ai-agriculture-chat/agents/canonical-observation-loader.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
// 2026-12-14 UTC — fix 3: the private STAGE_NORMALIZATION_MAP is removed; the shared crop-aware
//   normalizeStageForDB (utils/stage-normalizer.ts) names the stage from the crop's own chain.
// 2026-07-29 10:55 UTC — FIX C1-b: expandStageSynonyms forwards cultivationMethod

// INSECTS/YELLOW/WILT/SPOTS static list was firing as a universal
// CANONICAL OBSERVATION KEYS LOADER v3.0
 
```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `const STAGE_PRIORITY_CACHE_TTL_MS = 5 * 60 * 1000;`:

```text
// STAGE-WISE KEY PRIORITIES — DB-SSOT (P7, 2026-07-25)
```

In-code note that stood above `function expandStageSynonyms(stage: string, crop?: string | null, cultivationMethod?: string | null)`:

```text
// 2026-07-26 (forensic audit F2): the hardcoded `STAGE_SYNONYM_GROUPS` map was
```

In-code note that stood above `CANONICAL_LOADER_VERSION`:

```text
  // STAGE_KEY_PRIORITIES removed (P7, 2026-07-25) — DB-SSOT only.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 277, above: `const dbStage = normalizeStageForCrop(stage, cropCode);`

```text
    // 2026-12-14 — the shared crop-aware normaliser (fix 3); the private map renamed 'flowering' to
    // 'grand_growth' and 'vegetative' to 'tillering' for every crop.
```
