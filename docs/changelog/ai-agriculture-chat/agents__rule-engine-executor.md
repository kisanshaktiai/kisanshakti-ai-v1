# Archived change log — `supabase/functions/ai-agriculture-chat/agents/rule-engine-executor.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
//   2026-09-26 15:36 UTC — Cast AppliedRule.result to narrow union (map DELAY->WARN) to fix TS2322
//   2026-09-26 15:35 UTC — Narrow type fixes: RuleEvaluationContext import source, bridgeContext/bridgeResults casts, RecommendedProduct/RuleRecommendation field casts, matchRulesByKeywords call shape, convertToRuleResult arg, AuditTrail/ResolvedDecision casts, forEach param type
// FILE:      supabase/functions/ai-agriculture-chat/agents/rule-engine-executor.ts

// ARCHITECTURAL ROLE:

```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `if (keywordMatches.length > 0) {`:

```text
      // HARD AUTHORITY BOUNDARY (2026-08-28, forensic trace_mtcqvkbf): keyword
      // similarity is retrieval, never agronomic authority. On the live trace
      // this lane matched 50 cross-crop rules (incl. sugarcane rotation rules)
      // for a rice irrigation query AFTER the decision graph returned zero
      // authoritative edges. Keyword matches are TELEMETRY ONLY - never merged
      // into decision buckets. Only graph-authorized rules, Lane B context
      // rules and DB safety gates may decide.
```
