# Archived change log — `supabase/functions/ai-agriculture-chat/agents/nlu-agent.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
 * 2026-09-27 — AI model SSOT: callAIForPerception calls callAITask('brain.nlu'); the model
 *   comes from ai_task_route_step. Removed the dead native gemini-2.0-flash fallback (shut down,
 *   404) and fetchWithRetry/sleep (their only caller). Prompt, tokens, 4 s limit unchanged.
 * 2026-09-26 16:20 UTC — Type-only fixes: localized `as any` casts on three literal
 *   fields (identification_source, safety_flags.contains_harmful_advice_request,
 *   next_agent_recommendation.reason_code) whose runtime values are legitimate but
 *   wider/different than the shared types.ts interfaces (NextAgentRecommendation,
 *   SafetyFlags, crop_identification.identification_source) currently declare.
 *   types.ts is not owned by this task; values/logic unchanged.
 * 2026-07-29 10:30 UTC — LATENCY L7: perception model gpt-4o -> gpt-4o-mini;
 *   retry budget 2x5s -> 1x4s. Extraction contract unchanged.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 358, above: `return {`

```text
  // PURE PERCEPTION OUTPUT - NO intent, NO entities, NO clarification

  // Type-only note: the returned literal below carries a few fields
  // (identification_source value, safety_flags.contains_harmful_advice_request,
  // next_agent_recommendation.reason_code) that are valid at runtime but do not
  // structurally match the shared types.ts interfaces owned outside this task.
  // The literal is asserted via `as unknown as NLUAgentOutput` at the end to avoid
  // both excess/missing-property structural checks without altering any values.
```

### Line 141, above: `try {`

```text
  // 2026-09-27 — AI model SSOT: model chain from registry task brain.nlu (was OpenAI
  // AI_MODELS.openai.default, then a hardcoded native gemini-2.0-flash call that Google shut down
  // 2026-06-01 and that answered 404). Same 300-token budget, temperature 0.1 where the model's
  // contract allows one, same 4 s limit (LATENCY L7), same fence-strip + JSON.parse.
```
