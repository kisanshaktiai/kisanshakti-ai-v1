# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/agents/symbolic-rules-bridge.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
//   2026-09-26 21:20 UTC — No code change; relies on scientific_basis now being declared optional on RuleResult (rule-engine-types.ts) so the convertToRuleResult return literal type-checks.
//   2026-09-26 16:15 UTC — No code change; relies on scientific_source now being declared optional on RuleResult (rule-engine-types.ts) so convertToRuleResult's existing scientific_source assignment type-checks.
//   2026-09-26 15:35 UTC — Narrow casts on normalizePriority()/action_type to satisfy RuleResult's RulePriority/action union without altering runtime values
// SYMBOLIC RULES BRIDGE - Lightweight Stub (v1.0.0-stub)
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/agents__symbolic-rules-bridge.md; no code changed.

```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 70, above: `type KeywordInput = string[] | RuleExecutionInput | {`

```text
// KEYWORD MATCHING - Uses database rules

// BUG FIX #3: Implement actual keyword matching instead of empty stub

// Input type for matchRulesByKeywords - supports string array or object
```
