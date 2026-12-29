# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/photo/diagnosis-contract.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-09-23 — v2: photo ids are crop_growth_uploads.id (evidence store v2);
 *   routes are body.action 'photo_begin_upload' and 'diagnose_photo'; the
 *   chat turn carries photoDiagnosisId; buildBrainPhotoEvidence() added.
 * 2026-09-23 — NEW (design, not wired). One contract for every photo surface.
 *   The vision model PERCEIVES only: usable or not, crop check, plant part,
 *   visible stage, canonical observation codes with confidence, unmapped signs,
 *   candidate problems as hypotheses. It has no field for severity, alert,
 *   treatment, dose or timing — those come only from the Decision Brain's
 *   governed rules. Replaces photo-analyzer.ts output (PhotoAnalysisOutput)
 *   and ai-crop-scan's three response shapes.
 *
 * Language: every free-text field the model writes is English ("*_en"), per
 * the rule that agronomic prose is stored in English and the explainer LLM
 * renders it in the farmer's language. Retake reasons are CODES; the client
 * renders them through i18n keys, never literal strings.
 * Crop-agnostic: no crop names or crop branches here — crop, stage and code
 * vocabularies arrive from the database at runtime.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 428, above: `export function buildBrainPhotoEvidence(`

```text
/**
 * Split validated perception into what the brain may treat as evidence now
 * (at or above the configured confidence gate) and what it must confirm with
 * the farmer first. Only codes that passed validatePerception() arrive here.
 */
```

### Line 392, above: `export interface BrainPhotoEvidence {`

```text
// ── What the Decision Brain receives ───────────────────────────────────────
// Observations enter through the existing evidence scorer
// (decision/evidence-confidence.ts scoreEvidenceSet) with source 'VISION',
// weighted by system_config.evidence_weight_source_vision (live: 0.85).
// Only observations at or above photo_diagnosis_policy.observation_min_confidence
// are injected; the rest are offered to the farmer as confirmation questions.
```

### Line 269, above: `export function validatePerception(raw: unknown, ctx: PerceptionContext): ValidatedPerception {`

```text
/**
 * Checks the model output against the database-supplied context.
 * - A missing or out-of-range confidence rejects the item (no 0.5 / 0.7 defaults).
 * - An observation code not in allowed_observations moves to unmapped_signs.
 * - Unknown crop / part / stage / hypothesis codes become null and are reported.
 */
```

### Line 169, above: `export const PERCEPTION_JSON_SCHEMA = {`

```text
/** JSON Schema for the OpenAI structured-output request (strict mode:
 *  every property required, no additional properties). Code values are
 *  plain strings here; membership in the allowed lists is enforced by
 *  validatePerception() below, not trusted from the model. */
```

### Line 52, above: `export interface BeginPhotoUploadRequest {`

```text
// ── Route 1: body.action = 'photo_begin_upload' ─────────────────────────────
// Session-verified (resolveVerifiedCaller from _shared/sessionVerify.ts) and
// land-ownership-checked. Creates the crop_photo_evidence row and returns a
// signed upload URL for the private crop-growth-media bucket. The client never
// writes storage or evidence tables directly.
```

### Line 16, above: `export type CapturePurpose =`

```text
// ── Shared vocabulary ───────────────────────────────────────────────────────

/** Mirrors the CHECK on photo_diagnosis.purpose / crop_photo_evidence.purpose. */
```

### Line 1, above: `export const DIAGNOSIS_ENGINE_VERSION = 'photo-diagnosis@2.0.0';`

```text
/**
 * ═══════════════════════════════════════════════════════════════════════════
 * PHOTO DIAGNOSIS — ENGINE CONTRACT
 *
 * REPO: kisanshaktiai/kisanshakti-ai-v1  (farmer app)
 * PATH: supabase/functions/ai-agriculture-chat/photo/diagnosis-contract.ts
 *
 * CHANGE LOG (newest first, keep entries short)
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/photo__diagnosis-contract.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
 */
```
