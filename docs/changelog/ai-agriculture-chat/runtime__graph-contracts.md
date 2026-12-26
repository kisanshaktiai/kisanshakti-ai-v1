# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/runtime/graph-contracts.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-10-05 10:30 UTC — observation_master lookup queries and keys by the lowercase DB
 *     form (PostgREST .in() is case-sensitive); uppercase codes were dropped as unknown.
 *   2026-07-09 04:10 UTC — Initial. Implements v4 crop-agnostic patches:
 *     P5 SYMBOL_IDENTITY_CONTRACT      (runs first)
 *     P1 BIOLOGICAL_SCOPE_CONTRACT     (runs after identity)
 *     P2 GRAPH_AUTHORITY_GATE          (pure function; caller enforces)
 *     P3 GRAPH_ONLY_RULE_FIREWALL      (pure function; caller enforces)
 *     P4 DECISION_OUTPUT_CONTRACT      (pure function; caller enforces)
 *
 * DESIGN CONTRACT:
 *   - NO hardcoded agronomy, crops, families, or stages.
 *   - Every scope / identity signal comes from Postgres master tables:
 *       observation_master  (crop_group, applicable_crop_groups, is_active)
 *       hypothesis_master   (hypothesis_id, is_active)
 *       decision_rules      (rule_id, is_active)
 *       crops               (value, crop_group_id)
 *   - LLM is never consulted for identity or scope.
 *   - Failing symbols/scope drop out with structured logs; the runtime
 *     never fabricates replacements.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/runtime__graph-contracts.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
```
