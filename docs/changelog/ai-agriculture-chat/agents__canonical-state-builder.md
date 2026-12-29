# Archived change log — `supabase/functions/ai-agriculture-chat/agents/canonical-state-builder.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
 * 2026-09-26 15:44 UTC — Type-only fixes: cast ndviData.trend access; coerce
 *   days_after_sowing_exact null to undefined to match CanonicalState type.
 *   No behavior changed.
 * ───────────────────────────────────────────────────────────────────────────
 * 2026-07-09 03:15 UTC — FIX 1 (STATE_SYNC). Added
 *   `syncCanonicalStateFromSnapshot(state, snapshot, opts)` — the ONLY
 *   writer of `candidate_hypothesis_count` / `matched_rules_count` /
 *   `hypothesis_ids` / `rule_ids` / `orphan_rule_ids` on CanonicalState.
 *   Emits `[STATE_SYNC] source=GRAPH_RUNTIME` exactly once per turn.
 *   Idempotent; second call with same snapshot is a no-op; mismatch logs
 *   `GRAPH_CONTRACT_VIOLATION` and rewrites (fail-loud, no silent drift).
 * ═══════════════════════════════════════════════════════════════════════════
```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `region_code?: string | null;`:

```text
  // FIX 4 (2026-08-29): land region ('IN-MH') for decision_rules.region_code gating; null = unresolved.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 577, above: `export interface BuildCanonicalStateInput {`

```text
// ==================== MAIN STATE BUILDER ====================

// Extended input interface that supports both flat properties AND nested objects
// This ensures the function works with the orchestrator's actual call pattern
```
