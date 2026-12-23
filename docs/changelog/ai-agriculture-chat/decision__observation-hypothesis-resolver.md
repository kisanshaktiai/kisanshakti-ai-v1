# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/decision/observation-hypothesis-resolver.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-10-05 10:30 UTC — toResolution now carries eliminated_reason, so the clarification
 *   builder's contradiction filter (IMPOSSIBLE_CROP / REQUIRED_STAGE_FAILED / ...) actually
 *   removes biologically impossible causes instead of re-offering them as options.
 * 2026-07-25 UTC — Batch A / P1 + P2: tiered DB-driven seed expansion.
 *   Tier 0 = canonical symbol resolution (unresolved codes now PASS THROUGH
 *   normalized instead of being silently dropped). Tier 1 = observation_aliases
 *   closure. Tier 2 = intent_observation_mapping peer expansion. Each tier only
 *   runs when the previous one produced zero surviving hypotheses, so the happy
 *   path is byte-identical. `attempted_edges` is now classified per code
 *   (MATCHED | PARTIAL_MATCH_ONLY | NO_MATCH) and the graph's
 *   `structured_gap_reason` is surfaced on the result.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Mandatory Observation → Hypothesis graph resolver.
 *
 * Uses DB graph edges only:
 * observation_master / observation_aliases → hypothesis_conditions →
 * hypothesis_master → hypothesis_rule_mapping.
 *
 * NO hardcoded agronomy. Every expansion tier is a pure identity/adjacency
 * lookup against curated tables.
```
