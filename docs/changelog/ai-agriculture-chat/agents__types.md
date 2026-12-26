# Archived change log — `supabase/functions/ai-agriculture-chat/agents/types.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
// 2026-09-26 20:00 UTC — Widened LandContext.crop_code to optional to accept callers that build it before crop resolution (type-only).
//   2026-09-26 15:45 UTC — Added optional raw_observations to SymptomExtraction, is_safe_to_respond to SafetyFlags, recommended_agent to NextAgentRecommendation; widened NLUAgentInput.land_context to accept undefined crop_code; relaxed PhotoRecommendation.reason/specific_instructions to allow undefined when no text generated.

// INPUT SCHEMA

```
