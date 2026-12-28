# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/index.ts`

Moved out of the source file on 2026-12-12, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
// 2026-10-29 16:20 UTC — Pass verified tenant into photo ownership guards; no decision changes.
// 2026-10-06 10:05 UTC — forceTranslate: neutral voice (no persona/self-intro), script-purity gate rejects garbled rewrites.
// 2026-10-06 09:30 UTC — Persist data_audit in stored assistant metadata; forward dataAudit on
//   CLARIFICATION_QUESTION and PHOTO_REQUEST so the land card shows on every land turn and after reload.
// 2026-10-05 10:30 UTC — verifyTranslationFidelity folds Indic digits to ASCII on both sides, so a correct
//   translation that writes 120 as १२० is no longer rejected back to the untranslated English advisory.
// 2026-09-27 — AI model SSOT: the two model calls left in this file now go through the registry
//   (_shared/aiConfig.ts callAITask) instead of naming models in code:
//     * proactive-alert narration → task brain.alert_narrate (was Lovable google/gemini-3-flash-preview);
//     * forceTranslateResponse    → task brain.translate (was Lovable → native Gemini → OpenAI from AI_MODELS),
//       now takes { db, farmerId, traceId } so every call lands in ai_model_metrics.
//   The formatter input also carries farmer_id for brain.format ledger attribution.
// 2026-09-26 20:00 UTC — Type-only fixes: getConfigNumber call signature, any-casts for PrimaryDecision/warnings/metadata/rulesAppliedArray/communication/dataAudit to satisfy deno check.
//   2026-09-26 15:35 UTC — Type-only fixes: narrow casts for loosely-typed
//     runtime objects (orchestratorResponse.metadata/decision_output/
//     communication, sessionState, layeredPrimaryDecision, decisionOutput,
//     etc.) to eliminate deno-check TS errors; no behavior changed.
// CHANGE LOG (newest first)
//   2026-09-17 20:30 UTC — TRANSLATION WIRING FIX: forceTranslateResponse used
//     an exclusive if(OPENAI)/else if(GEMINI) chain, so with an OpenAI key
//     present (live: 429 insufficient_quota) no other provider was ever tried
//     and farmer responses shipped untranslated English. Providers are now
//     tried in sequence: Lovable AI Gateway → Gemini → OpenAI.
//   2026-08-19 09:10 UTC — FIX 2: locked_context.days_since_sowing is recomputed
//     from crop_schedules.sowing_date on EVERY turn and overwrites the value
//     preserved from the session (no more frozen DAS).
//   2026-08-15 18:20 UTC — Farming-mode resolution chain: land_crops.farming_type
//     (land-scoped SSOT) overrides farmers.farming_preference; farming_mode +
//     label attached to every response metadata; one-time ask chip now fires
//     only when BOTH sources are unset.
/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CHANGE LOG (audit trail — newest first, keep entries short)
 * ───────────────────────────────────────────────────────────────────────────
 * 2026-08-15 02:05 UTC — CLARIFICATION_ROUND_EXHAUSTED escalation now ships the
 *   already-translated option objects (photo fallback) instead of an empty
 *   clarification_options array; trigger logic unchanged.
 * 2026-08-08 02:20 UTC — FIX C: persist pending options whenever the turn
 *   ships question.options, regardless of response type string.
 * 2026-08-02 18:02 UTC — PERF: start farmer-profile read alongside orchestrator
 *   and share request-local market-product promises with formatter fallbacks.
 * 2026-12-04 14:45 UTC — Session crop context is saved from this turn's land data audit first;
 *   the day count is recomputed from the ACTIVE schedule only.
 * 2026-12-04 14:30 UTC — CONFIRMED_LEDGER_RESET: a fresh question no longer inherits the
 *   observations confirmed in earlier questions of the same session (ledger was grow-only).
 * 2026-07-28 14:35 UTC — FIX E2: fresh-query clarification state reset
 *   (round counter + asked keys cleared when no pending options, no option
 *   tap and intent is not CLARIFICATION_REPLY/OPTION_SELECTED).
 * 2026-07-27 09:00 UTC — Track 2/3: cumulative evidence ledgers

 *   (confirmed_observation_keys / asked_observation_keys / round counter)
 *   persisted in decision_tracking + CLARIFICATION_ROUND_EXHAUSTED loop guard
 *   that escalates instead of re-rendering an already-asked option set.
 * 2026-07-26 18:40 UTC — option_selected=true may no longer coexist with
 *   awaiting_clarification when the outgoing card repeats the option set the
 *   farmer just answered; that turn is forced to decision_in_progress.
 * 2026-07-26 12:00 UTC — R4/R6: Q3 rescue now reads the canonical SessionSSOT;
 *   Layer 14 DB-first fallback hydrates empty CLARIFICATION_QUESTION responses
 *   from DB observation tables + system_config intro text (no raw
 *   i18n keys, no LLM); added [TURN_START]/[TURN_END] boundary logs.
 * 2026-07-09 03:15 UTC — FIX 2 (GRAPH_HANDOFF_CHECK). New audit log in
 *   [ORCHESTRATOR_EXIT] compares snapshot vs canonical-state vs exit
 *   counters and emits [GRAPH_CONTRACT_VIOLATION] on drift (no throw;
 *   response already framed). Makes graph→state handoff greppable.
 * ═══════════════════════════════════════════════════════════════════════════
 */
// FILE:      supabase/functions/ai-agriculture-chat/index.ts

// BUILD_TAG bumps force the edge runtime to pick up dependent module changes
// (e.g. intent-classifier v4 canonical-intent whitelist). Visible in cold-start logs.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-26 (2) — The advisor card receives the decision point's evidence level (likely-only answers say so and hold back a
//   chemical product); the "none of these" card key is never stored as an asked or seen sign.
// 2026-12-26 — Denied signs (signs the farmer said are not present) are kept with the session beside the confirmed
//   signs, passed to the brain, and cleared with them when a new question starts.
// 2026-12-26 — Evidence ledger age: signs remembered in a session are dropped when the farmer returns after more
//   than system_config.evidence_ledger_reconfirm_days days (3 when absent); the brain then asks again.
// 2026-12-22 — The young-crop monitoring text is no longer used: the young-crop gate and its hardcoded day table
//   are removed (decision/unified-decision-gate.ts). Non-treatment gate modes use the observation response.
// 2026-12-22 — Safety-net audit insert writes crop_code and growth_stage from the turn's canonical context
//   (42 of 71 audit rows in the last 30 days had no crop although ai_decision_log had it); no decision changes.
// 2026-12-07 — Field water check: a water question (intent scoped to `irrigation`) now carries the land's
//   own water records (decision/field-water-check.ts: rain, the live irrigation alert's verdict and
//   satellite check, the last recorded watering) after the field facts or after the reply / advisor card.
//   translateBlockChecked() is the one block translator with the whole-token number check. The
//   "understood, no rule" first line now speaks for schedule rules only. A classified question with no
//   direct-lane scope also gets the "understood, no rule" reply (not the "not understood" text).
// 2026-12-04 12:45 UTC — Safety-net audit insert maps response_source to the four values the
//   ai_chat_audit_logs check constraint accepts (same mapping as agents/audit-logger.ts); no decision changes.
// Change-log entries before 2026-12-01 for this file are kept in docs/changelog/ai-agriculture-chat/index.md (moved 2026-12-12 to keep the function under the deploy size limit; no code changed).
```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

In-code note that stood above `{`:

```text
    // FIX E2 (2026-07-28): Fresh-query state reset.
```

In-code note that stood above `const _netNew = (Array.isArray(_outKeys) ? _outKeys : [])`:

```text
        // FIX B3 (2026-07-28): Round-0 override for repeat_subset false-positive.
```

In-code note that stood above `const isClarificationResponse = (orchestratorResponse.type as string) === 'CLARIFICATION_QUESTION' |`:

```text
    // FIX C (2026-08-08) — PERSISTENCE ACCEPTANCE: any turn that actually ships
    // options must persist them as pending, regardless of the type string.
```

In-code note that stood above `case 'DIAGNOSTIC_ESCALATION' as any: {`:

```text
    // SC-2 FIX (2026-07-25): DIAGNOSTIC_ESCALATION — emitted by
```
