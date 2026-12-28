# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/utils/stage-knowledge-cache.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-08-29 — FIX 2 (StageGate): stageAdjacency is built from equivalence
 *   edges only (CONCURRENT_WITH). STAGE_PRECEDES/TRIGGERS/ENABLES no longer
 *   make neighbouring stages equivalent, so a rule whose stage_applicable
 *   names the previous stage cannot pass the gate on the current one.
 * 2026-08-08 00:00 UTC — FIX 4: deterministic stage resolution. crop_stage_master
 *   is now loaded with is_active=true and a stable server-side ORDER BY, and
 *   2026-08-07 17:50 UTC — GAP C: rank axis 5 now tests stage_node_type
 *     'biological' (real DB enum) and 'alias' picks resolve to their
 *     canonical_stage_id row via the new masterById index.
 *   getStageByDAS ranks overlapping windows by a total order (lane → cycle →
 *   das_reference → non-concurrent → canonical node → narrowest span → das_min
 *   → stage_code). Emits [STAGE_RESOLUTION_DETERMINISTIC] when >1 candidate.
 * 2026-07-29 10:20 UTC — FIX C1-b: request-scoped cultivation lane via
 *   AsyncLocalStorage (`runWithCultivationLane` / `enterCultivationLane` /
 *   `currentLane`). All lookups resolve the lane from the explicit arg first,
 *   then the request store. `byCropStage` is now lane-keyed (rice DSR vs
 *   transplanted no longer collide), `getStageByDAS` lost its "first hit"
 *   branch (deterministic: exact lane → 'any' → lowest das_min, logged as
 *   [STAGE_LANE_UNKNOWN]), and `laneMatches` degrades NULL row methods to
 *   'any' so the 134 NULL-lane crop_stage_graph edges stay visible.
 * 2026-07-28 04:45 UTC — FIX C1: deleted module-scope `activeCultivationMethod`
 *   (cross-request contamination hazard). Setter/getter are deprecated stubs;
 *   stage lookups default to lane-agnostic when no explicit method is passed.
 * ═══════════════════════════════════════════════════════════════════════════

 * STAGE KNOWLEDGE CACHE — Phase E SSOT
 * ═══════════════════════════════════════════════════════════════════════════
 * Single runtime source for crop growth-stage data. Loads:
 *   - public.crop_stage_master    (DAS → stage_code, stage_category)
 *   - public.crop_stage_knowledge (per-stage agronomic knowledge)
 *
 * Replaces the hardcoded SEEDLING/VEGETATIVE/REPRODUCTIVE/MATURITY lists in
 * utils/stage-normalizer.ts. Those lists now act as a last-resort fallback
 * only when the DB rows are missing for a given crop.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/utils__stage-knowledge-cache.md; no code changed.
 * 2026-12-14 — resolveCropStageName(): the crop's own name for a stage (an 'alias' row → the stage its
 *   canonical_stage_id points to; any other row → its own name; no row → null). Read by
 *   stage-normalizer.normalizeStageForDB so a stage is no longer renamed by one fixed map for every crop.
 * 2026-12-12 — OPEN OPERATIONS + STAGE POINTERS (active only when system_config.stage_operation_policy.enabled
 *   is true; a missing row keeps the previous behaviour): (1) request-scoped open operations
 *   (enterOpenOperations / currentOpenOperations) so a rule that names an operation (sowing, harvest ...)
 *   can match while that operation's window is open; (2) an 'alias' row is equivalent to the stage its
 *   crop_stage_master.canonical_stage_id points to, without needing a crop_stage_graph edge.
 * ═══════════════════════════════════════════════════════════════════════════
```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

In-code note that stood above `export function setActiveCultivationMethod(method: string | null | undefined): void {`:

```text
// FIX C1 (2026-07-28): Deleted `activeCultivationMethod` module-scope state.
```

In-code note that stood above `interface LaneStore {`:

```text
// FIX C1-b (2026-07-29) — REQUEST-SCOPED CULTIVATION LANE
```

In-code note that stood above `export function getStageByDAS(`:

```text
// FIX 4 (2026-08-08) — DETERMINISTIC STAGE RESOLUTION.
// Overlapping DAS windows are the norm in crop_stage_master (concurrent
// windows, multiple cycles, multiple das_reference systems). "First hit"
// ordering made the same (crop, das) resolve to different stages between
// requests. Selection is now a total order:
//   1. lane match      (exact cultivation_method > 'any')
//   2. cycle match     (explicit crop_cycle > null)
//   3. reference match (explicit das_reference > null)
//   4. NOT is_concurrent_window (primary timeline beats overlay windows)
//   5. stage_node_type === 'biological' (DB enum is
//      'biological' | 'operational' | 'alias' | 'lifecycle_variant';
//      GAP C fixed axis 5, which previously tested a value that never occurs)
//   6. narrowest DAS window (das_max - das_min)
//   7. lowest das_min
//   8. stage_code ASC (final, stable tiebreak)
```
