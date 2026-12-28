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

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `import { farmerSafeActionText, oneLine } from './utils/farmer-text-filter.ts';`:

```text
// FIX A (2026-08-16): brain-only text filter (diagnosis/differential/knowledge).
```

In-code note that stood above `function getOrchestrator(): AIAgentOrchestrator {`:

```text
// FIX-1 P0-1 (restored 2026-08-14): per-request orchestrator instance.
// The orchestrator stashes per-turn state on `this` (__conversationState,
// __graphRuntimeState, __embeddedConfirmed*, __lockedStageCtx,
// __canonicalContextForExit, __observationCandidateCodes, ...) across many
// await boundaries. A module-level singleton lets concurrent farmer requests
// interleave and overwrite each other's state (cross-farmer/tenant
// contamination). NEVER reintroduce a shared instance.
```

In-code note that stood above `session_ssot?: Record<string, unknown> | null;`:

```text
      // FIX 1 (2026-08-17): persisted SessionSSOT so the TAP turn inherits
      // intent_code / crop / stage / das instead of fail-closing.
```

In-code note that stood above `{`:

```text
    // ─────────────────────────────────────────────────────────────────────
    // FARMING-MODE CHIP / SHEET TAP (land-scoped, 2026-08-15).
    // The badge sheet sends the mode i18n key; we persist on land_crops
    // (tenant + land scoped) and confirm once. One code path for the sheet
    // and for the voice/text PREFERENCE_UPDATE confirmation chip.
    // ─────────────────────────────────────────────────────────────────────
```

In-code note that stood above `confirmedObservationKeys: (sessionState as any).confirmed_observation_keys || [],`:

```text
          // CUMULATIVE EVIDENCE LEDGERS (2026-07-27) — survive across turns so
          // prior farmer selections are never re-offered / re-asked.
```

In-code note that stood above `session_ssot: (sessionState as any).session_ssot ?? null,`:

```text
          // FIX 1 (2026-08-17): the key the orchestrator TAP path already reads.
```

In-code note that stood above `cultivation_method:`:

```text
        // 2026-08-04 — lane + context threading so the applicability gate can enforce.
        // Mirrors the resolution chain used at orchestrator.ts:3486.
```

In-code note that stood above `observationCandidateCodes:`:

```text
        // 2026-08-12 — F4 router IOM candidate codes: rendered by the rescue
        // when the hypothesis-graph path yields 0 options (fail-closed).
```

In-code note that stood above `let _clarificationRoundCounter = Number((sessionState as any)?.clarification_round_counter ?? 0);`:

```text
    // CLARIFICATION LOOP GUARD (2026-07-27)
```

In-code note that stood above `const _preparedForEscalation =`:

```text
          // 2026-08-15: never emit a 0-option escalation. Reuse the options that
          // were already built + translated for this turn (farmer-language label
          // + real observation_key). Photo fallback only if genuinely empty.
```

In-code note that stood above `if (_preparedForEscalation.length < 2) {`:

```text
          // FIX 3 (2026-08-26): never emit an escalation card with <2 real
          // options — fall through to the advisory / rule path instead.
```

In-code note that stood above `cultivation_method:`:

```text
                  // 2026-08-04 — lane + context threading so the applicability gate can enforce.
                  // Mirrors the resolution chain used at orchestrator.ts:3486.
```

In-code note that stood above `const _escOptionCount =`:

```text
            // Mark orchestrator response as DIAGNOSTIC_ESCALATION for frontend,
            // FIX 3 (2026-08-26): only when the card actually carries >=2 options.
```

In-code note that stood above `cultivation_method:`:

```text
              // 2026-08-04 — lane + context threading so the applicability gate can enforce.
              // Mirrors the resolution chain used at orchestrator.ts:3486.
```

In-code note that stood above `observationCandidateCodes:`:

```text
                // 2026-08-12 — F4 router IOM candidate codes (see site 1).
```

In-code note that stood above `cultivation_method:`:

```text
            // 2026-08-04 — lane + context threading so the applicability gate can enforce.
            // Mirrors the resolution chain used at orchestrator.ts:3486.
```

In-code note that stood above `{`:

```text
    // FIX 3 (2026-08-26) — SAFETY NET: a clarification / escalation response with
    // fewer than 2 real options is a dead-end card. Demote it to an advisory
    // response so the rule/advisory content is what the farmer receives.
```

In-code note that stood above `if (lockedCropContextForSession && landId) {`:

```text
    // SURGICAL FIX 2 (2026-08-19) — days_since_sowing is NEVER preserved from the
    // session. Recompute it from crop_schedules.sowing_date on every turn and
    // overwrite whatever the session carried.
```

In-code note that stood above `const _ssotForSession =`:

```text
    // ── FIX 1 (2026-08-17) — SSOT PERSISTENCE ────────────────────────────────
    // Chain: orchestrator._sessionSSOT / session_state_update.session_ssot
    //        → decision_tracking.session_ssot
    //        → next turn options.sessionState.session_ssot (TAP path).
```

In-code note that stood above `function verifyTranslationFidelity(`:

```text
/**
 * SAFETY GATE (restored 2026-08-14): deterministic post-check on LLM language
 * rewrites. Every dosage-like token (number + unit) and every symbolic product
 * name present before the rewrite MUST survive it verbatim. If anything is
 * dropped or mutated, the caller falls back to the untranslated, fully-gated
 * advisory rather than shipping an altered dose to the farmer.
 */
```

In-code note that stood above `export interface FallbackLandCtx {`:

```text
/**
 * 2026-08-20 — CONTEXT-AWARE FALLBACKS. A land-scoped room already knows the
 * crop / stage / DAS. No farmer-visible fallback may ask for them again.
 */
```

In-code note that stood above `const ctxText = buildContextAwareFallback(landCtx, lang);`:

```text
  // 2026-08-20 — when the land-scoped canonical context already knows the crop,
  // never ask the farmer what the crop is. Localized, context-aware prompt.
```

In-code note that stood above `const legacyPayload = transformOrchestratorResponse(response, language, sessionId, startTime);`:

```text
  // For other types, delegate to the original function
  // 2026-08-20 — the persisted, translated content is authoritative for every
  // turn: whatever the client sees must equal what ai_chat_messages stored.
```

In-code note that stood above `case 'DIAGNOSTIC_ESCALATION' as any: {`:

```text
    // 2026-08-20 — DIAGNOSTIC_ESCALATION must never fall through to default.
```
