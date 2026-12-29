# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/runtime/runtime-trace-collector.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
//   2026-08-29 — FIX 6: explicit RULE_ACTION_DECISION_TYPE map so rule action
//     types resolve to real ai_decision_log decision_type values instead of
//     falling through to 'unknown'/blanket 'prescription'.
//   2026-08-29 — FIX 3: input_data.observations falls back to the collector's
//     observation snapshot when the caller supplies none.
//   2026-08-07 17:50 UTC — GAP D: ai_decision_log rows now carry a real
//     decision_type (turn terminal outcome) and input_data.crop /
//     growth_stage / days_since_sowing from the frozen canonical context.
//   2026-08-08 00:00 UTC — FIX 7: runtime_trace late serialization. buildRuntimeTrace
//     now flushes still-open spans, sorts stages, warns [RUNTIME_TRACE_EMPTY], and
//     new recordStage()/ingestLayerTimings() fold orchestrator layer timings in.
// PHASE Y — RuntimeTraceCollector
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/runtime__runtime-trace-collector.md; no code changed.
//   2026-12-04 14:10 UTC — Request-scoped collector: held in the request's async context
//     (AsyncLocalStorage) instead of one module variable, so concurrent requests in one
//     worker cannot read each other's trace. No change to what is collected or persisted.

```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

In-code note that stood above `recordStage(name: StageName, owner: string, latencyMs: number, patch: Partial<StageRecord> = {}): vo`:

```text
  // FIX 7 (2026-08-08) — post-hoc stage span. Layers that were timed with
  // plain Date.now() arithmetic (orchestrator layerTimings) can be folded into
  // the trace without being wrapped in `stage()`.
```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `const _matchedRules: number = Number(`:

```text
      // GAP D (2026-08-07) — terminal-type derivation.
      // ai_decision_log.decision_type was landing on 'unknown' for real turns.
      // Map the TURN OUTCOME first (rules matched → prescription/monitoring,
      // clarification returned → clarification, failure → safety_block/unknown),
      // then fall back to the previous heuristics. All values below are members
      // of AI_DECISION_LOG_TYPES, so the CHECK constraint cannot reject them.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 594, above: `const _traceALS = new AsyncLocalStorage<{ trace_id: string; collector: RuntimeTraceCollector | null }>();`

```text
// ─── request-scoped singleton ──────────────────────────────────────────────
// 2026-12-04: the collector belongs to ONE request. It used to live in a single
// module variable, so two requests running in the same worker at the same time
// could read each other's collector (a decision log written with another
// request's trace). It is now held in the request's async context, the same
// mechanism already used for the cultivation lane (utils/stage-knowledge-cache.ts)
// and the turn memo (agents/orchestrator.ts). The holder object is shared by the
// whole request and is tied to that request's trace_id: a later reset with the
// SAME trace_id (the orchestrator, after index.ts) replaces the collector in the
// same holder, so index.ts still sees it exactly as before; a reset with a
// different trace_id is another request and always gets its own holder. The
// module variable remains only as the fallback for code that runs outside any
// request context.
```

### Line 429, above: `observations:   extra.observations`

```text
          // FIX 3 (2026-08-29): callers that never ran NLU (OPTION_SELECTED
          // branch via index.ts SafetyNet) pass no observations; fall back to
          // the collector's own observation snapshot instead of persisting [].
```

### Line 374, above: `if (terminalType === 'unknown') {`

```text
        // FIX 6: keep the last-resort coercion (decision_type must never be
        // 'unknown' when a decision was returned) but log it — with the
        // explicit map above, reaching here means a NEW unmapped action type.
```

### Line 286, above: `try {`

```text
    // FIX 7 — LATE SERIALIZATION. Previously `stages` serialized as [] on every
    // turn because spans still open at persist time were dropped on the floor
    // (endStage never ran on early-return paths). Flush them here so the trace
    // reflects real execution instead of an empty array.
```

### Line 65, above: `const RULE_ACTION_DECISION_TYPE: Readonly<Record<string, string>> = {`

```text
// FIX 6 (2026-08-29) — explicit rule-action → decision_type map.
// `decision_rules` action types (RECOMMEND / MONITOR / BLOCK /
// NO_ACTION_REQUIRED / URGENT_ACTION) are NOT members of
// AI_DECISION_LOG_TYPES. Previously they fell through the regex ladder to
// 'unknown' and were then coerced to 'prescription' by the terminal-type
// guard below — correct for RECOMMEND, but it mislabelled
// NO_ACTION_REQUIRED as a prescription. Every value below is a member of
// the ai_decision_log decision_type CHECK constraint.
```
