# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/agents/generic-multi-match-detector.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
// 2026-09-26 20:00 UTC — Fixed undefined-name call: getDefaultClarificationOptions -> getDefaultClarificationOptionsFallback (matching sibling call sites' sync string[] fallback used elsewhere in this function family).
// 2026-08-15 08:15 UTC — MultiMatch differential options now render the rule's
// condition_code observation label from observation_translations in the farmer's
// language (English `cause` only as last resort); obsKeys carries condition_code.
// 2026-07-09 21:15 UTC — getDefaultClarificationOptionsFallback() now
// GENERIC MULTI-MATCH DETECTOR - World-Class Clarification System
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/agents__generic-multi-match-detector.md; no code changed.

```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `const condCodes = Array.from(new Set(`:

```text
  // 2026-08-15 — resolve farmer-language observation labels from each rule's
  // condition_code (global table, no tenant coupling, no hardcoded codes).
```

In-code note that stood above `const hasFarmerObservableChars = (c: ObservableCharacteristics | null | undefined): boolean =>`:

```text
  // FIX-V18 (P0-UI, 2026-08-09): a rule with NO farmer-observable
  // characteristics must not fabricate a UI option. Previously such rules fell
  // through buildDescriptionFromCharacteristics with empty parts and received
  // the hardcoded pest base-noun — four distinct nutrient-deficiency rules all
  // rendered as "🐛 insects" (verified: RICE_NUTR_{N,K,P,FE}_DEFICIT_001 have
  // observable_characteristics=NULL in live DB; stored turn metadata showed
  // 4× identical labels). Policy mirrors decision/hypothesis-evaluator.ts:1027.
  // Rules without characteristics still participate as competitors — their
  // option label comes from the rule's own DB `cause` text (real, distinct,
  // no invented agronomy). Duplicate labels are deduped (the exact regression
  // class seen in production). Nothing in the output contract changes.
```

In-code note that stood above `const lang = String(language || 'mr').toLowerCase();`:

```text
      // 2026-08-15 — prefer the rule's farmer-observable observation label in the
      // farmer's language (observation_translations). English `cause` is a
      // last-resort fallback only.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 287, above: `if (options.length === 0) {`

```text
  // FIX-V18: if no rule produced a farmer-meaningful option, do not emit a
  // photo-only differential. Returning null lands on the orchestrator's
  // existing guard (`has_competition && clarification_output`) and the turn
  // proceeds exactly as it did before multi-match existed.
```
