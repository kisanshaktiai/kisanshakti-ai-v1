# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/agents/audit-logger.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
//   2026-09-26 21:10 UTC — Type-only fixes: made NLUContractOutput.has_forbidden_fields optional (caller sites often omit it); widened logSymbolicDecision's rules_fired param to accept AppliedRule-shaped objects in addition to strings, with a local cast on assignment to the still-string[] internal field (no behavior change).
//   2026-09-26 15:40 UTC — Type-only fix: relocated @ts-ignore directives to
//     the exact .insert() call lines (untyped Supabase client resolves
//     table rows as never) so deno check passes; no behavior changed.
// FORENSIC AUDIT LOGGER - Complete Decision Trail
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/agents__audit-logger.md; no code changed.

```
