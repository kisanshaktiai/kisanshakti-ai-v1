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
