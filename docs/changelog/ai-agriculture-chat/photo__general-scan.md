# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/photo/general-scan.ts`

Moved out of the source file on 2026-12-12, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-11-23 — v1.1 (prompt @2). (1) Farmer-language fix: the prompt now names
 *   the language (English name + autonym from Intl.DisplayNames, no word
 *   tables) and no longer allows an English fallback; the server checks that
 *   the *_local text is written in the language's script (script from
 *   Intl.Locale.maximize(), ratio from config) and, if not, rewrites only
 *   those texts once through registry task brain.translate. A local_name not
 *   in that script is dropped (names are never rewritten). Tone contract
 *   NARRATION_VOICE_RULES reused. (2) Management: prevention, biological
 *   agents and chemical ACTIVE INGREDIENTS (ISO common names, no brands, no
 *   doses) with mode-of-action group. Server gates: products only when the
 *   identification is completed and the category is actionable; banned /
 *   restricted ingredients removed via chemical_regulatory_status (fail
 *   closed: no products when the list cannot be read); MoA group taken from
 *   chemical_rotation_group when known. Optional config general_scan.timeout_ms.
 * 2026-11-22 — NEW. Identification engine for the "General Scan" option of the
 *   central capture tool. Isolated from the land diagnosis
 *   (perception-engine.ts): no land, no crop context, no Decision Brain.
 *
 * What it does
 * - Every photo goes to the vision model chain of the AI model registry task
 *   vision.diagnose (callAITask) with an agronomy "harness" prompt: image
 *   quality gate → observed features → differential of look-alikes →
 *   most specific supportable name → calibrated confidence → abstain when
 *   unsure. Strict JSON schema output, validated again on the server.
 * - Names come from the model, not from master tables: accepted scientific
 *   name (only at the rank it is sure of), English common name, and the name
 *   farmers actually use in the farmer's language (null when unknown — never
 *   a transliteration presented as a local name).
 * - Farmer-facing text is written by the model directly in the farmer's
 *   language in one pass (instructed by language code, never translated).
 * - Management (v1.2): prevention, biological agents, chemical active
 *   ingredients by ISO common name with mode-of-action group, and one spray
 *   plan (label dose as stated on the label, never brands). The model copies
 *   label facts; all dose arithmetic is done by code in the app.
 * - Images are sent inline (base64 data URL) so every provider in the chain —
 *   OpenAI and Gemini's OpenAI-compatible endpoint — receives the pixels.
 *
 * Config, never code: model chain and prices from the AI model registry;
 * enabled / image_detail / timeout_ms / max_output_tokens from
 * system_config.vision_diagnosis_policy (optional "general_scan" overrides:
 * max_output_tokens, min_confidence, timeout_ms, local_script_min_ratio,
 * spray_plan {pump_sizes_l, default_pump_l, stock_l_per_pump, stock_min_dilution});
 * the confidence floor falls back to
 * photo_diagnosis_policy.observation_min_confidence. Fails closed when the
 * policy or the route is not usable.
 *
 * Evidence (one row each, append-only tables): crop_growth_uploads
 * (land_id NULL, upload_type 'general'), crop_photo_diagnosis (land_id NULL,
 * perception = GeneralIdentification with scan_scope 'general'),
 * crop_photo_diagnosis_photo links. Requires migration
 * 20261122140000_photo_general_scan.sql (land-less branches in the photo
 * evidence triggers).
 *
 * Crop-agnostic and language-agnostic: no crop names, no language words.
 * ═══════════════════════════════════════════════════════════════════════════
 */
```
