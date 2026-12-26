# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/runtime/symbol-contract.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-07-09 04:14 UTC — Pointer to SYMBOL_IDENTITY_CONTRACT (P5). DB-backed
 *     existence checks for observation / hypothesis / rule symbols live in
 *     `runtime/graph-contracts.ts` (assertObservationsExist,
 *     assertHypothesesExist, assertRulesExist). This module remains the
 *     agriculture-free normalization / equality layer.
 *
 * Owns ONE responsibility: "Are these two symbolic graph nodes identical?"
 *
 * MUST NOT contain agriculture meaning:
 *   - No crop / pest / disease / intent / stage logic
 *   - No observation allowlists
 *   - No prefix assumptions (obs_*, sc_*, etc.)
 *
 * All agricultural authority lives in the database:
 *   - public.observation_master
 *   - public.intent_observation_mapping
 *   - public.hypothesis_conditions / hypothesis_master
 *   - public.decision_rules / hypothesis_rule_mapping
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/runtime__symbol-contract.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
```
