# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/agents/llm-response-generator.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
// 2026-10-06 10:05 UTC — neutral narration voice (persona removed).
//   2026-09-27 — AI model SSOT: generateNarratedResponse calls callAITask('brain.explain') instead of
//     getBestAvailableProvider() + a hand-picked endpoint (its Gemini branch sent an OpenAI-shaped body to
//     the native generateContent URL). Request knobs unchanged. Path is currently unreachable
//     (generateLLMResponse always passes NO_MATCH → fallback_text).
//   2026-09-26 15:35 UTC — Fixed TS2484 duplicate export conflict: SymbolicNarrationInput and NarrationOutput are already exported at their interface declarations, so removed them from the redundant `export type {...}` re-export line (kept ValidationResult since it's not exported elsewhere).
// LLM RESPONSE GENERATOR v2.0.0 - NARRATION-ONLY LAYER
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/agents__llm-response-generator.md; no code changed.

```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 469, above: `const db = aiRegistryClient();`

```text
    // 2026-09-27 — AI model SSOT: provider and model come from registry task brain.explain (whose
    // route description names this file), not getBestAvailableProvider() / AI_MODELS. Request knobs as
    // buildAIRequest sent them: AI_CONFIG.MAX_TOKENS, temperature 0.3 where allowed, reasoning "none"
    // where the model accepts it, JSON mode only on gemini/lovable, 15 s limit.
```
