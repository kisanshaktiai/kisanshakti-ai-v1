# Archived change log — `supabase/functions/ai-agriculture-chat/agents/llm-response-formatter.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
 * 2026-10-02 — review fix: brain.format answer budget 4000 tokens (the old Gemini tier's value, the largest
 *   of the three tiers) instead of 2800, so no step truncates a Devanagari answer earlier than before.
 * 2026-09-27 — AI model SSOT: formatRecommendationsWithLLM's three hardcoded tiers
 *   (OpenAI AI_MODELS.openai.default 8s → native Gemini AI_MODELS.gemini.default 6s →
 *   Lovable AI_MODELS.lovable.default 5s) replaced by one callAITask('brain.format').
 *   Chain and models come from ai_task_route_step; same 14s budget, 8s per model,
 *   2800 tokens, same ai_model label format; every call lands in ai_model_metrics.
 *   callOpenAIWithTimeout / callGeminiWithTimeout / callLovableAIWithTimeout removed
 *   (no other caller). Gemini is now reached through its OpenAI-compatible endpoint
 *   with a real system message instead of system+user concatenated into one part.
 * 2026-09-26 12:00 UTC — TYPE FIX: added local RuntimePrimaryDecision/
 *   RuntimeApplicationDetails/RuntimeDecisionOutput extension interfaces to
 *   cover runtime-only decision_output fields not present on the shared
 *   DecisionOutput/PrimaryDecision/ApplicationDetails types (symptom_keys,
 *   clarification_options, primary_i18n_key, action_codes, severity,
 *   decision_brain_source, products, recommended_products, risk_level,
 *   canonical_group, dosage, method, monitoring_note, action_type on
 *   SecondaryAction). Cast actions_returned (typed number, runtime array) via
 *   the extension interface. Fixed startTime-out-of-scope bug in
 *   buildRecommendationSummary, added missing reasoning_included field to the
 *   ERROR_NO_ACTIONS return, and replaced the non-existent
 *   GateAction.ALLOW_TREATMENT with GateAction.ALLOW_TREATMENT.
 *   Type-only change — no runtime/logic behavior altered.
 * 2026-08-15 09:50 UTC — FIX 2 (organic preference): farming_preference threaded
 *   into the deterministic builder (both LLM + template paths), no-invention
 *   directive added to the system prompt, and [NARRATION_NUMERIC_DRIFT]
 *   post-check falls back to deterministic rendering when the narration
 *   introduces numbers absent from the rule data.
 * 2026-08-02 18:02 UTC — PERF: reuse request-local market-product lookup
 *   promises across validation and narration; validation logic unchanged.
 * 2026-07-29 10:30 UTC — LATENCY L1: narration budget capped at 14s total
 *   (tiers 8s/6s/5s, rate-limit sleeps removed). Cascade previously cost up to
 *   56s before falling back to template. Render-only contract unchanged.
```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

```text
// 2026-10-06 10:05 UTC — rewrite instruction no longer uses officer persona.
```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `import { getUiString } from '../i18n/ui-strings.ts';`:

```text
// FIX A (2026-08-16): brain-only text filter (diagnosis/differential/knowledge).
```

In-code note that stood above `const NARRATION_BUDGET_MS = 14_000;`:

```text
  // LATENCY BATCH L1 (2026-07-29): narration budget capped.
```
