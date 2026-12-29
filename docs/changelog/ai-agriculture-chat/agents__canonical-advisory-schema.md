# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/agents/canonical-advisory-schema.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
//   2026-08-20 04:20 UTC — secondary observations keep their own verbatim
//     action_text / dosage_per_acre / organic_alternative (1 rule = 1 block).
//     Cross-rule contamination is prevented by never merging blocks, not by
//     blanking the secondary's own DB text.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/agents__canonical-advisory-schema.md; no code changed.

```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 314, above: `const secondaryObs = sorted.slice(0, 3).map((d: any) => ({`

```text
  // ═══ 1 RULE = 1 BLOCK ═══
  // Each secondary is a confirmed observation with its OWN DB rule, so it keeps
  // its own verbatim action text and its own dose. Nothing is ever copied
  // between rules — that is what rule atomicity protects against.
```
