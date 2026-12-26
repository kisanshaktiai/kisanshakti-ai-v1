# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/decision/crop-calendar-lookup.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-07-29 10:55 UTC — FIX C1-b: optional cultivationMethod on calculateGrowthStageFromDAS/hasICARCalendar, forwarded to getStageByDAS/getStageRow; omitted → request-scoped lane.
 * ═══════════════════════════════════════════════════════════════════════════
 * CROP CALENDAR LOOKUP — DB-driven Growth Stage Determination
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * PR-3: This module is now a thin, DB-backed shim over StageKnowledgeCache.
 * The previous ~460-line `ICAR_CALENDARS` object and `calculateGenericStage`
 * fallback (5 hardcoded crops × 4-8 stages × per-locale name × pest/disease
 * watch lists) have been DELETED. The database is the single source of truth:
 *
 *   - `public.crop_stage_master`     → DAS → growth_stage (via getStageByDAS)
 *   - `public.crop_stage_knowledge`  → pest_watch / disease_watch / actions
 *   - `public.crops`                 → multilingual stage-adjacent crop labels
 *
 * Callers MUST invoke `loadStageKnowledge(supabase)` at request boot
 * (orchestrator already does this). All accessors here are sync and
 * cache-backed. On cache miss they return a `'UNKNOWN'` result with
 * confidence 0 — never a hardcoded agronomic guess.
 *
 * VERSION: 2.0.0 — DB SSOT
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/decision__crop-calendar-lookup.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
```
