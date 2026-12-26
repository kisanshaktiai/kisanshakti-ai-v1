# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/agents/knowledge-query-engine.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-10-09 12:30 UTC — TDZ fix: `started` was declared below the try block in
 *   pestProvider but read inside it — ReferenceError on the named-pest path.
 *   Hoisted the declaration above the try.
 *
 * Deterministic, DB-backed Knowledge Plane for the land-specific brain.
 *
 * Contract:
 *   - This module never calls an LLM.
 *   - It never executes the observation → hypothesis → rule decision graph.
 *   - It only serves facts from explicitly approved / agronomist-reviewed SSOT rows.
 *   - Unsupported facts fail closed with an evidence-gap response.
 *
 * The orchestrator decides WHEN this plane is eligible (NLU execution_mode=KNOWLEDGE
 * with zero real symptom evidence). This module owns only deterministic fact
 * resolution and provenance.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/agents__knowledge-query-engine.md; no code changed.
```
