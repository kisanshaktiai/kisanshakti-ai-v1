# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/photo/perception-engine.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-11-23 — Vision audit fixes for land scans. (1) Photos are sent inline
 *   (base64 data URL from the private bucket, service role) instead of 10-minute
 *   signed URLs, so every provider in the vision.diagnose chain can read them —
 *   the Gemini step behind the free GPT-4o pool had never been exercised with a
 *   URL. Shared helper imageDataUrl() is also used by general-scan.ts.
 *   (2) Temperature 0.7 → 0.2: perception is classification, the answer should
 *   not vary between identical photos (General Scan already uses 0.2).
 * 2026-11-22 — General Scan support (no behaviour change for land scans):
 *   loadPolicies / visionPolicyUsable / policy types exported for
 *   general-scan.ts; optional vision_diagnosis_policy.general_scan overrides
 *   typed (2026-11-23: + timeout_ms, local_script_min_ratio, spray_plan); loadPhotoEvidenceForTurn refuses a land-less (general) diagnosis
 *   so identification-only results never reach the Decision Brain.
 * 2026-09-27 — AI model SSOT: the vision model chain now comes from the AI model
 *   registry task vision.diagnose (ai_task_route / ai_task_route_step, via
 *   callAITask) instead of vision_diagnosis_policy.primary_model/fallback_model,
 *   and the cost from ai_model_pricing instead of the policy's price_usd_per_1m.
 *   The policy keeps what is not a model choice: enabled, image_detail,
 *   max_output_tokens, timeout_ms (per model), prompt_version. Still fails
 *   closed: policy disabled/incomplete OR route inactive/without steps →
 *   VISION_POLICY_INCOMPLETE. Every call also lands in ai_model_metrics.
 * 2026-09-23 — NEW. Replaces photo-analyzer.ts + photo-observation-mapper.ts
 *   and the ai-crop-scan vision prompts. The vision model PERCEIVES only
 *   (usable?, crop check, plant part, visible stage, canonical observation
 *   codes, unmapped signs, candidate problems). Severity, alerts, treatment,
 *   doses and timing come only from the Decision Brain's governed rules.
 *
 * Contract: ./diagnosis-contract.ts. Storage: evidence store v2
 * (crop_growth_uploads, crop_photo_diagnosis, crop_photo_diagnosis_photo,
 * crop_photo_annotation, land_observation, observation_vocabulary_gaps).
 * Model chain and prices come from the AI model registry (task vision.diagnose,
 * ai_model_pricing); detail level, limits and prompt version from
 * system_config.vision_diagnosis_policy — never from code. The engine fails
 * closed when either is disabled or incomplete.
 *
 * Crop-agnostic and language-agnostic: every vocabulary (crops, stages,
 * observations, plant parts, hypotheses) is read from the database for the
 * land's own crop; the model writes English descriptions only (stored
 * evidence); the farmer-facing wording is produced later by the brain in the
 * farmer's language.
```
