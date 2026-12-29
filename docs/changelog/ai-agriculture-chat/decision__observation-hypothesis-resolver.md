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


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-26 UTC (2) — each resolution carries decisive_matches (matched signs marked is_discriminator) from the evaluator.
 * 2026-12-26 UTC — optional denied_observations (signs the farmer said are not present) is passed to the graph evaluator.
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/decision__observation-hypothesis-resolver.md; no code changed.
 * 2026-12-16 UTC — optional canonical_context is passed to the graph evaluator unchanged, so the evaluator can
 *   check a cause's structured WEATHER / SOIL rows against that land (decision brain item 3). Callers that do not
 *   pass it behave exactly as before.
 * 2026-12-14 UTC — Tier 2 (intent_observation_mapping peers) removed. When the farmer's own signs left no
 *   surviving cause, it added every sign that any related question type maps to (40 on wheat) and ran the
 *   graph again as if the farmer had reported them; a cause whose required sign the farmer did not report
 *   then won as "confirmed" (live trace_mxn331us_30cjky: premature leaf drying → waterlogging → "drain the
 *   field"). Only the farmer's signs and their aliases (Tier 1, same sign) reach the graph now.
 * 2026-12-13 UTC — predicted_stage_confidence is passed to the graph evaluator (it defaulted to 1.0, so an
 *   estimated stage was treated as certain and the stage gate was hard). Audit 12 Dec, cause 9.
 * 2026-12-22 UTC — toResolution carries candidate_treatment_rule_ids (links marked link_role = 'treatment').
 * 2026-12-12 07:30 UTC — toResolution carries candidate_rule_link_priority (rule_id →
 *   hypothesis_rule_mapping.priority) from the graph evaluator to the orchestrator.
 * ───────────────────────────────────────────────────────────────────────────
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 122, above: `const runGraph = (codes: string[]): Promise<GraphHypothesisResult> =>`

```text
  // 2026-12-26 (3) — the evaluator throws STAGE_FILTER_KILLED_VALID_DIAGNOSIS when every matched cause was removed
  // for a reason that is not an agronomic contradiction (for example no linked rule applies at this stage). The
  // main graph path handles that error; the decision points and the card builder call this resolver and did not,
  // so the whole turn failed. Here it is returned as "no surviving cause" and logged.
```
