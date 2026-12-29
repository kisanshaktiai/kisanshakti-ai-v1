# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/utils/db-driven-taxonomies.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-08-02 (P0-A.1) — observation_master / observation_aliases now come
 *     from the shared `db-ssot/observation-source.ts` single-read loader.
 *     Projections unchanged (master still UNFILTERED here).
 *   2026-07-29 (Phase 0′ Step 3) — CREATED. Replaces the hardcoded
 *     PEST_EVIDENCE_CODES / PEST_RULE_CATEGORIES / BIOTIC_INDICATORS /
 *     ABIOTIC_CATEGORIES / BIOTIC_OBS_KEYS lists in `agents/orchestrator.ts`
 *     and `decision/symbolic-reasoner.ts`.
 *
 * SOURCES OF TRUTH (no agronomy is written in this file):
 *   observation_master.observation_code + .semantic_class  → observation class
 *   observation_aliases.alias_code → .canonical_code        → alias resolution
 *   decision_rules.biological_group (fallback .category)    → rule class
 *   system_config.taxonomy_*_semantic_classes / *_rule_groups → class buckets
 *
 * CONTRACT:
 *   - Matching is EXACT on canonicalized codes. Never substring `includes()`.
 *   - When the cache is not loaded or a code is unknown, callers MUST degrade
 *     to "no filter" — never substitute another hardcoded list.
 *   - Observability: [TAXONOMY_LOADED], [TAXONOMY_MISS].
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/utils__db-driven-taxonomies.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 54, above: `await loadObservationSource(supabase, {});`

```text
      // P0-A.1: observation_master / observation_aliases come from the shared
      // single-read source. Taxonomy intentionally uses ALL master rows
      // (no is_active filter) — unchanged from the previous direct query.
```
