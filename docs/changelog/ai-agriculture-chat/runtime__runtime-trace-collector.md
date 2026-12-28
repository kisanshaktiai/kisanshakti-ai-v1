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
