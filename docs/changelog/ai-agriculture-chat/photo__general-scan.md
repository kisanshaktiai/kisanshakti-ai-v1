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

---

# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/photo/general-scan.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-11-23d — v1.3.0 (prompt @5), safety and category audit. (1) Banned-list
 *   matching no longer depends on spelling: ph/f variants are folded on both
 *   sides (chlorpyriphos = chlorpyrifos, sulphate = sulfate). (2) Every chemical
 *   carries its product class (type) and how it is applied (application), so
 *   all classes used in farming are covered: insecticide, fungicide, herbicide,
 *   bactericide, acaricide, nematicide, rodenticide, molluscicide, biopesticide,
 *   growth regulator, fertilizer, micronutrient, biostimulant, adjuvant; seed
 *   treatment / soil / bait as application. Spray roles: nutrient split into
 *   fertilizer + micronutrient; biopesticide and biostimulant added;
 *   rodenticides, molluscicides and baits can never enter a tank. (3) A live
 *   biopesticide is dropped from a tank that holds a fungicide or bactericide.
 *   (4) Prompt: product class must match the cause; rodents, snails and slugs
 *   are animal damage; only streptomycin / tetracycline antibiotics are barred
 *   (registered ones such as kasugamycin stay possible).
 * 2026-11-23c — v1.2.1 (prompt @4), from the first live scan audit: (1) dose
 *   and spray water must come from the same label line and the same end of a
 *   range (the live run paired the highest dose with the lowest water = double
 *   strength); (2) a crop's local_name is its everyday name in the farmer's
 *   language (the live run left the crop name in English); (3) mode-of-action
 *   groups as system + full code (the live run mixed "FRAC M" and "M5").
 *   Inline image download moved to perception-engine imageDataUrl() (shared).
 * 2026-11-23b — v1.2 (prompt @3, audited for tokens and agronomy). Static
 *   system prompt (cache-friendly) — the farmer's language line moved to the
 *   user message; NARRATION_VOICE_RULES dropped (chat tone with language
 *   examples). STEP 0 agri gate: non-farm photos return category
 *   not_agricultural with every other field empty (status completed, no
 *   products, no rewrite). Root cause (primary agent, contributing factors,
 *   life cycle) replaces life_cycle/spread in the card. Spray plan: up to 3
 *   products + 1 adjuvant with formulation, label dose copied in the label's own
 *   unit (per acre / per ha / per litre — the model does no arithmetic), water
 *   volume, waiting days (PHI), MoA group, clash note. Server gates on the
 *   plan: only when completed; doses only when the host crop is named;
 *   banned / restricted removed; duplicate MoA removed; herbicide alone;
 *   non-sprayable formulations dropped. The app computes pumps and the stock
 *   solution (src/lib/sprayPlan.ts) from config spray defaults returned here.
 * Change-log entries before 2026-12-01 for this file are kept in docs/changelog/ai-agriculture-chat/photo__general-scan.md (moved 2026-12-12 to keep the function under the deploy size limit; no code changed).
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 772, above: `export const GENERAL_SCAN_SYSTEM_PROMPT = [`

```text
// ── Harness prompt — instruct by meaning, no crop or language words ────────
//
// Static on purpose: the same text for every farmer and language, so the
// provider's automatic prompt caching applies (system prompt + schema are the
// stable prefix). Everything that varies — language, photos, farmer words —
// goes in the user message. Audited 2026-11-23: ~1,230 tokens (o200k).
```

### Line 581, above: `function regulatoryLookup(regulatory: RegulatoryRow[], rotation: RotationRow[] | null) {`

```text
/**
 * Removes banned and restricted ingredients (whole-word match, so a mixture
 * naming one is removed too), flags watch-list ones, and takes the mode-of-
 * action group from chemical_rotation_group when the ingredient is listed.
 * regulatory === null means the list could not be read → no chemicals (fail closed).
 */
```

### Line 544, above: `export function withholdProductsUnlessSure(m: GeneralManagement, status: GeneralScanResponse['status']): Gener`

```text
// ── Products only for a sure identification ────────────────────────────────

/** Biological agents and chemical ingredients are shown only when the server marked the identification completed. */
```

### Line 526, above: `export function decideGeneralStatus(`

```text
/**
 * The server, not the model, decides how the result is presented:
 * unusable photo → retake; not agricultural → completed (agri gate answer);
 * model abstained, category unknown, or confidence
 * under the configured floor → needs_follow_up (shown as "not sure" with the
 * candidates); otherwise completed.
 */
```

### Line 338, above: `export function cleanSprayPlan(v: any, category: GeneralScanCategory, actionable: boolean): GeneralSprayPlan {`

```text
/**
 * Structural rules of a sprayable tank (formulation chemistry, not crop logic):
 * valid role and units; granules / dusts / baits are not sprayed; a herbicide is
 * sprayed alone (kept only for a weed result); no two products of the same
 * mode-of-action group; no live biopesticide beside a fungicide or bactericide; at most LIST_LIMITS.spray_products products plus
 * LIST_LIMITS.spray_adjuvants adjuvant; a dose needs a unit.
 */
```

### Line 1, above: `import { callAITask, resolveAITaskChain } from '../../_shared/aiConfig.ts';`

```text
/**
 * ═══════════════════════════════════════════════════════════════════════════
 * GENERAL SCAN — land-less identification of any crop, weed, pest or disease
 *
 * REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)
 * PATH: supabase/functions/ai-agriculture-chat/photo/general-scan.ts
 *
 * CHANGE LOG (newest first, keep entries short)
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/photo__general-scan.md; no code changed.
 */
```
