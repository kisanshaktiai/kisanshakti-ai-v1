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

## Entries moved on 2026-12-29

```text
 * 2026-12-28 UTC — A stored dose times the land area is no longer refused as an invented number.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 1839, above: `export async function explainerLLM(`

```text
// LLM API CALLS WITH TIMEOUT

/**
 * 2026-09-09 — LLM callback for the EXPLAINER (agents/explainer.ts). Returns raw text so the explainer
 * can parse and verify it. No agronomy passes through here.
 *
 * 2026-09-26 — AI model SSOT: the model chain comes from the registry task `brain.explain`
 * (ai_task_route / ai_task_route_step: gpt-5.6-luna → gemini-3.5-flash-lite → Lovable gemini-3.8-flash),
 * the request from each model's catalog contract, and the reasoning effort from the route's params.
 * Live 2026-09-26 (trace_muib5ioe_2jc6ov): the hardcoded chain sent gpt-5.6-luna no reasoning_effort, so
 * it ran at its documented default `medium`; both explanation passes hit the 8 s cap and the farmer got a
 * facts-only card. Each step keeps its 8 s cap (attemptTimeoutMs) so the fallbacks still get their turn,
 * and every attempt is recorded in ai_model_metrics (tokens, cost, latency, fallback).
 */
```

### Line 1098, above: `function detectNarrationNumericDrift(narration: string, sourceData: string, areaAcres = NaN): string[] {`

```text
/**
 * NARRATION NUMERIC DRIFT DETECTOR
 * Returns the list of measured values present in the narration but absent from
 * the rule data given to the LLM. Only unit-bearing numbers are checked
 * (%, g, kg, ml, l, ppm) so day counts / area multiplications stay allowed.
 */
```

### Line 745, above: `const drift = detectNarrationNumericDrift(formattedResponse, '${userPrompt}\n${systemPrompt}', Number(input.la`

```text
  // ═══ NARRATION NUMERIC DRIFT GATE (FIX 2 / no-invention guardrail) ═══
  // Any measured number in the narration must exist in the rule data supplied to
  // the LLM. Invented dosages/percentages (the bio-insecticide incident) are a
  // safety defect → fall back to deterministic rendering of the raw fields.
```

### Line 591, above: `const r = await callAITask({`

```text
    // 2026-09-27 — AI model SSOT: the tier order (OpenAI → Gemini → Lovable) and the models now come
    // from the registry task `brain.format` (ai_task_route / ai_task_route_step), not from AI_MODELS.
    // Same 14 s budget, same 8 s cap per model. Answer budget 4000 tokens = the largest of the old tiers
    // (OpenAI 2800 / Gemini 4000 "for complete Devanagari responses" / Lovable 800): the route has one
    // budget for every step, and 4000 is the only value that truncates no step earlier than before.
```

### Line 37, above: `import { callAITask, type AITaskCall } from '../../_shared/aiConfig.ts';`

```text
// 2026-09-11 — MODEL SSOT. The formatter had `model: 'gpt-4o-mini'` + legacy `max_tokens`/`temperature` while the
// project standard (_shared/aiConfig.ts) is gpt-5.6-luna with `max_completion_tokens` and no custom temperature.
// The 5.x API rejects the legacy body, so every OpenAI call here failed and the chain fell to Gemini.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 2175, above: `const cleanedOutputLower = cleanedOutput.toLowerCase();`

```text
  // CRITICAL FIX: For Devanagari/non-Latin scripts, also do direct substring matching
  // (not just English subject patterns which miss Marathi/Hindi crop names)
```

### Line 1660, above: `let actionText = farmerSafeActionText(appDetails.action_text, { ...appDetails, rule_id: primary.rule_id, categ`

```text
    // FIX A: diagnosis-category action_text is brain-only differential reasoning;
    // knowledge_text is internal science. Neither may reach the farmer message.
```

### Line 1099, above: `const stored = [...new Set((src.match(/\d+(?:\.\d+)?/g) ?? []).map(Number))];`

```text
  // 2026-12-28 — the prompt asks for "dose per acre × land area", so a stored number times the area is not invented
  // (43 kg on 1.02 acre = 43.86 kg was refused and the whole wording was thrown away).
```

### Line 970, above: `const devanagariToAscii = (text: string): string =>`

```text
     // LANGUAGE-AGNOSTIC FIX: Convert Devanagari/regional numerals to ASCII before checking
     // LLM may write "४५" instead of "45" when translating to Marathi/Hindi/etc.
```

### Line 839, above: `const DIAGNOSTIC_KEYWORDS = ['decline', 'drop', 'poor', 'stunted', 'yellowing', 'wilting',`

```text
  // CRITICAL FIX: Additional guard — if "product name" looks like a diagnostic phrase
  // (contains multiple words that are observation/symptom terms), skip product validation
```
