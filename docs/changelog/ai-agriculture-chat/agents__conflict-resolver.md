# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/agents/conflict-resolver.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
//   2026-09-26 15:35 UTC — Narrow type casts for rule metadata fields (pest_code/disease_code/action_text/reason_text/knowledge_text) missing on RuleResult/RecommendationDetails types; cast actionType to ActionType.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/agents__conflict-resolver.md; no code changed.

```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

In-code note that stood above `if (!selectedAction) {`:

```text
  // CRITICAL FIX (Forensic 2026-06-28): If no viable action has a real action_type,
```

In-code note that stood above `if (validActions.length === 0) {`:

```text
  // CRITICAL FIX (Forensic 2026-06-28): When NO rule has a real action_type,
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 406, above: `product_name: productName || (rec?.efficacy_percent ? 'Recommended treatment' : 'Consult agricultural expert')`

```text
      // CRITICAL FIX: NEVER use reason_mr/hi as product_name - those contain user messages, not products
      // If no product found, provide a clear placeholder that the LLM formatter can handle
```

### Line 367, above: `const productName = rec?.product_name ||`

```text
  // CRITICAL FIX: Extract product name properly, NEVER use reason_mr/hi as product name
  // reason fields contain user-facing messages like weather warnings, NOT product names
```

### Line 196, above: `viableActions`

```text
  // Convert remaining viable actions to secondary recommendations
  // CRITICAL FIX: Never use reason_mr/hi as action name - those are user messages, not product/action identifiers
```
