# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/utils/stage-normalizer.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-07-29 10:50 UTC — FIX C1-b: optional trailing `cultivationMethod` on
 *   areStagesCompatible / calculateStageRelevanceScore, forwarded to
 *   stagesEquivalent. Omitted → request-scoped lane (AsyncLocalStorage).
 * ═══════════════════════════════════════════════════════════════════════════

 * CENTRALIZED STAGE NORMALIZER (v2.0.0 — DB stage graph is the only authority)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * SINGLE SOURCE OF TRUTH for growth stage normalization across:
 * - orchestrator.ts
 * - hypothesis-evaluator.ts
 * - canonical-state-builder.ts
 * - diagnosis-first-generator.ts
 *
 * INVARIANTS:
 * - All stage normalization MUST go through this module
 * - DB stage format: lowercase with underscores (e.g., 'germination', 'grand_growth')
 * - Stage category / adjacency / compatibility come ONLY from
 *   crop_stage_master + crop_stage_graph (cultivation_method aware)
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/utils__stage-normalizer.md; no code changed.
 * 2026-12-14 UTC — normalizeStageForDB(stage, crop?, cultivationMethod?): with a crop, a stage keeps the name the
 *   crop's own chain gives it (crop_stage_master via stage-knowledge-cache.resolveCropStageName: alias rows follow
 *   canonical_stage_id, other rows keep their name). STAGE_DB_MAP is used only when the crop has no row of that
 *   name. Live 14 Dec: a wheat field at seedling (its own stage, day 10-17) was read as germination, so
 *   germination-only rules (seed treatment, sowing rate) were offered on day 14; cotton/brinjal/tomato/onion/potato
 *   'vegetative', cotton 'boll_development', rice 'seedling', maize/soybean 'emergence' were renamed to stages
 *   those chains do not have. The crop is now passed by every caller that has it.
 *
 * ═══════════════════════════════════════════════════════════════════════════
```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `const STAGE_DB_MAP: Record<string, string> = {`:

```text
// NOTE (2026-07-27): the hardcoded SEEDLING/PRE_SOWING/VEGETATIVE/REPRODUCTIVE/
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 80, above: `export function normalizeStageForDB(`

```text
// MAIN FUNCTIONS

// Normalize a stage name to database-compatible format.
// With a crop: the crop's own stage chain decides (crop_stage_master); STAGE_DB_MAP only when the crop has no
// row of that name (or the stage cache is not loaded).
```
