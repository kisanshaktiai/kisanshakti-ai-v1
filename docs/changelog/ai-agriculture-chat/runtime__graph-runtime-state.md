# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/runtime/graph-runtime-state.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-07-29 — EVIDENCE IDENTITY REPAIR. ObservationLedger now folds every
 *     append/confirm/reject code through the canonical-code SSOT
 *     (`canonicalObsCode`) and is idempotent per canonical identity, so
 *     casing/separator variants can no longer create duplicate evidence
 *     nodes. Emits `[EVIDENCE_DEDUP]` when a duplicate is collapsed.
 * ═══════════════════════════════════════════════════════════════════════════
 * GRAPH RUNTIME STATE — Phase I (Graph SSOT)
 * ═══════════════════════════════════════════════════════════════════════════
 * ONE immutable per-request runtime graph shared by every module.

 * ONE immutable per-request runtime graph shared by every module.
 *
 * Replaces the previous pattern where each module (extractor → mapper →
 * validator → authority → clarification → rule-eval → builder) maintained
 * its own private copy of crop / stage / observations / candidates.
 *
 * Design principles:
 *   1. The shell is frozen — slots cannot be re-assigned once set.
 *   2. ObservationLedger is APPEND-ONLY. No rename, no replace, no drop.
 *      Transformations append a new node referencing the parent.
 *   3. RuleCandidate scores accumulate in-place. Validators never rebuild
 *      candidate lists.
 *   4. assertNoGraphDrift() throws fail-fast on any divergence.
 *   5. SYMBOLIC_ID_LEAK throws if a label-shaped value sneaks into a
 *      slot that expects a canonical code.
 *
 * NOTE: This module is the BLACKBOARD. It is plain data + invariants.
 *       No new agents, no new DB tables, no LLM calls.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/runtime__graph-runtime-state.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

In-code note that stood above `private canon(code: unknown): string {`:

```text
  // FIX (2026-07-29) — EVIDENCE IDENTITY.
```

In-code note that stood above `const codes = Array.from(`:

```text
    // FIX (2026-07-29): fold through the canonical-code SSOT so the frozen
    // round carries the SAME identities as the observation ledger.
```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `const CANONICAL_OBS_ID_RE = /^[a-z0-9_]+$/;`:

```text
// 2026-07-26 (clarification state-machine repair) — OBSERVATION codes are
```
