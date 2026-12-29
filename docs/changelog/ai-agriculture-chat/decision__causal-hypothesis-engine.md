# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/decision/causal-hypothesis-engine.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
// 2026-09-26 00:00 UTC — Type fix: widened decision_path/clarification_reason unions to include ORPHAN_HYPOTHESIS_FALLBACK and dynamic reason strings (no runtime change)
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/decision__causal-hypothesis-engine.md; no code changed.

```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 699, above: `question_text_en: '',`

```text
        // Phase 7: no hardcoded English. Carry the canonical observation code;
        // the language layer / observation_translations produce the farmer text.
```
