# Archived change log — `supabase/functions/ai-agriculture-chat/decision/prescription-gate-enforcer.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
// 2026-12-22 UTC — Young-crop gate removed (was Gate 4), with its stage-name list, its table of day limits for
//   12 crops and generateYoungCropMonitoringResponse. Same reason as decision/unified-decision-gate.ts: the values
//   had no source and the gate discarded decisions the brain had reached. Stage and crop-age protection is each
//   rule's own decision_rules.stage_applicable and crop_age_days window.

```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `'APPLY_TREATMENT',`:

```text
  // FIX-3 (P1-3, 2026-08-09): canonical DB action types that denote treatment.
  // DB stores lowercase (apply_treatment, release_biocontrol, immediate_action,
  // urgent_action); comparison is case-normalized in checkHasTreatmentActions.
  // NOTE: 'RECOMMEND' is intentionally NOT listed — 865/1857 rules are general
  // recommendations; chemical RECOMMENDs are caught by the product/dosage
  // payload check instead (see checkHasTreatmentActions).
```

In-code note that stood above `const isTreatmentType = (t?: string): boolean =>`:

```text
  // FIX-3 (P1-3, 2026-08-09): (a) case-normalize — DB stores lowercase action
  // types so the previous raw .has() never matched any live rule; (b) a decision
  // carrying a product/dosage payload IS a prescription regardless of its
  // action_type label (covers chemical RECOMMENDs after normalizeActionType
  // collapses apply_treatment → RECOMMEND on the bundled path).
```
