# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/decision/unified-decision-gate.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
// 2026-10-27 17:56 UTC — Preserve treatment-denial authority in emergency and suppression paths; detection remains audit-only.
// UNIFIED DECISION GATE - Single Point of Treatment Validation
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/decision__unified-decision-gate.md; no code changed.
// 2026-12-22 UTC — YOUNG CROP PROTECTION gate removed (was Gate 5). It held a table of day limits for 12 crops
//   written in this file, with no source, and inside those days replaced every decision of the brain that did not
//   fill target.pest_code / disease_code / nutrient_deficiency with a fixed monitoring text or a diagnostic
//   escalation. A rule decision never fills those fields, so a cause the hypothesis graph had confirmed and a rule
//   it had matched were discarded (live 2026-12-22 trace_mxz0ez87_keft0q: wheat day 22, WHEAT_NUTRITION_SULPHUR_001
//   matched, farmer got "monitor the crop"). Stage and crop-age protection is data: every servable treatment rule
//   carries decision_rules.stage_applicable (549 of 549 on 2026-12-22) and its crop_age_days window, which the
//   rule evaluator enforces before a rule can be a decision. Nothing crop-specific is left in this file.

```
