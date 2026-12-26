# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/runtime/conversation-state.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
//   2026-08-08 00:00 UTC — FIX 3: presentation-string leak into evidence.
//     Clarification selections were arriving as rendered farmer-facing labels
//     (Devanagari sentences, emoji-prefixed option text, "Yellow leaves" etc.)
//     and were being counted as confirmed symbolic observations, inflating
//     informative_count and coverage with strings no rule could ever match.
//     Only canonical symbolic codes (ASCII snake/UPPER_SNAKE) are admitted;
//     everything else is dropped and logged as [EVIDENCE_PRESENTATION_LEAK].
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/runtime__conversation-state.md; no code changed.

```
