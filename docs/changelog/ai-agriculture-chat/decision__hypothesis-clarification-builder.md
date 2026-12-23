# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/decision/hypothesis-clarification-builder.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-07-28 05:00 UTC — FIX D1: accept `cultivation_method` (SessionSSOT
 *   authority), log [CULTIVATION_LANE], and thread the lane into
 *   evaluateHypothesisGraph + stagesEquivalent for lane-correct options.
 * 2026-07-27 — Track B/D invariants: [CLARIFICATION_LABEL_COLLISION] drops a
 *   second option whose farmer label is textually identical to one already on
 *   the card; [HYPOTHESIS_UNDISCRIMINABLE] logs candidate hypotheses that
 *   contributed no UI-eligible discriminator.
 * 2026-07-26 18:20 UTC — Clarification UX batch: (a) farmer labels are now
 *   strictly DB-sourced (translation[lang] → translation[en] → description);
 *   an option with no text is DROPPED and logged [OBS_LABEL_MISSING] instead of
 *   rendering a raw observation_code. (b) Added [OBS_LABEL_SOURCE] trace.
 *   (c) Added DB-sourced photo option (`photo_upload`, text from
 *   system_config.clarification_photo_option_<lang>) appended last on every
 *   clarification card. (d) Added [CLARIFICATION_REPEAT_VIOLATION] invariant.
 *   (e) Translation lookup is now case-insensitive.
 * 2026-07-26 17:05 UTC — RC-1: IOM demoted from exclusive allowlist to weight.

 *   Seed is now UNION(confirmed, perceived, IOM-ranked); added [IOM_WEIGHT]
 *   trace and the [IOM_OBS_SUPPRESSION] invariant. Fixes the log-99
 *   rice/tillering/DAS-48 collapse to `rice_lodging`.
 * 2026-07-26 14:10 UTC — S3: added CLARIFICATION_DIVERSITY_VIOLATION invariant +
 *   diversity=<emitted>/<candidates> in the structured trace.
 * 2026-07-26 12:00 UTC — R3b: accept optional `session_ssot` and use it as the
 *   primary crop/stage/DAS/language source (explicit args first, land_context
 *   last), so the builder can never silently reason on a partial context.
 * 2026-07-22 — Phase 3a hotfix: system_config tunable loader now queries
 *   `config_key` / `config_value` (the real column names). Previously the
 *   `key`/`value` query silently returned zero rows, so every seeded
 *   `clarification_*` tunable fell back to the TS default. With this fix the
 *   Phase 3a rows land in the reasoner as intended.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Hypothesis-first clarification builder.
 *
 * IOM is used only as a discovery seed. Farmer UI options are emitted only
 * after traversing hypothesis_conditions and hypothesis_master for the locked
 * crop/stage/DAS context.
```
