# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/runtime/contradiction-engine.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-07-29 10:55 UTC — FIX C1-b: stagesEquivalent checks resolve within the request-scoped cultivation lane bound by the orchestrator.
 * ═══════════════════════════════════════════════════════════════════════════
 * CONTRADICTION ENGINE — v3 pre-navigation guard
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Detects contradictions between the farmer's current utterance and the
 * frozen canonical context BEFORE any hypothesis activation or clarification
 * generation. Halts the brain with a deterministic reconciliation prompt
 * (rendered by orchestrator) instead of synthesizing symptoms.
 *
 * Reads `intent_assertion_pattern.stage_compatibility` if present;
 * otherwise applies built-in stage-family logic mirroring
 * `clarification-contract.STAGE_SYNONYMS`.
 *
 * NO DB writes. ONE indexed `.in()` read.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/runtime__contradiction-engine.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `const { data, error } = await supabase`:

```text
    // intent_assertion_pattern schema (as of 2026-07-04):
```
