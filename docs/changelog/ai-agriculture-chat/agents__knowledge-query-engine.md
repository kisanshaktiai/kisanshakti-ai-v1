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

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 599, above: `const knowledgeOperation = hasKnowledgeOperation(input.farmer_message);`

```text
  // A general knowledge turn should normally be phrased as a fact/explanation
  // query. When the semantic classifier has already supplied the GENERAL intent,
  // we still allow the provider because that classifier is the authority on
  // multilingual meaning. These terms are used only to disambiguate the
  // structured provider, never to grant a decision.
```

### Line 493, above: `return null;`

```text
  // No dedicated approved herbicide knowledge master exists in the verified
  // schema. Do not repurpose conditional treatment rules as static facts.
  // Named regulatory status questions are still answered by chemicalStatusProvider.
```

### Line 152, above: `const _hasFact = !!String(data.description ?? '').trim() || !!String(data.season ?? '').trim() || data.duratio`

```text
  // 2026-12-07 — the crop's name alone is not an answer. When the crop master row carries no
  // description, season or duration, this provider used to return "Crop: <name>" as a VERIFIED
  // answer at 0.98 confidence, and the farmer received only that (live: jowar, sugarcane).
  // With no fact to give, the provider declines so the stage provider / evidence gap can run.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 408, above: `const started = performance.now();`

```text
  // TDZ FIX (2026-10-09): `started` was declared below the try block but read
  // inside it — ReferenceError on the named-pest path. Hoisted above the try.
```
