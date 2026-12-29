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

## Entries moved on 2026-12-29

```text
// 2026-12-28 UTC (2) — No text sends the farmer to an officer or a centre; an empty schedule position is answered by decision/expert-answer.ts.
// 2026-12-28 UTC — Question lane texts are put into the farmer's language block by block; a translation that adds a number is
//   refused; stored-text replies skip the invented-advice word check; a one-card question keeps its state.
// 2026-12-27 UTC — STEP 0 SAFETY FIXES (docs/decision-brain/audit-v2/PLAN.md). When the card holds advice back, the reply text, structured_advisory, the
//   returned actions and the saved message hold it back too. A card that could not be built no longer lets a product through.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 4850, above: `const _actionTypeUp = String(primary.action_type || '').toUpperCase();`

```text
    // 2026-09-06 — WHAT / WHY / HOW wiring from decision_rules columns.
    // Live trace_mtppg69l_ke7z6s rendered RICE_NUTR_LATE_N_BLOCK_001 (a prohibition)
    // as "1. Recommended product / Morning 6-10 AM / 90% effective": the header,
    // the timing and the percentage were all template defaults, and the "% effective"
    // was the rule's confidence_score. A prohibition has no product, no spray time
    // and no efficacy; a recommendation is WHAT (action_text) → HOW (product, dose,
    // method, water, timing) → WHY (reason_text) → SAFETY (PHI, re-entry, safety
    // level) → CHECK (success_indicators). Every line comes from a DB column; when
    // the column is empty the line is omitted, never defaulted.
```

### Line 3878, above: `const r = await callAITask({`

```text
  // 2026-09-17 — TRANSLATION WIRING FIX: providers are tried in sequence, never one exclusive branch.
  // 2026-09-27 — AI model SSOT: that sequence (Lovable gateway → Gemini → OpenAI) and its models now
  // come from registry task brain.translate; a missing key skips a step, a failure moves to the next.
  // Same 8 s per model; 4000-token cap (was 2000 on the Gemini/OpenAI tiers and none on Lovable).
```

### Line 3791, above: `async function translateBlockChecked(`

```text
// 2026-12-07 — one English block → the farmer's language, kept only when every number survives as a
// whole token; retried once, then left in English. Shared by the schedule-position reply and the
// field water check (same rule as before, moved out of the branch so both use one copy).
```

### Line 3739, above: `function buildSchedulePositionReply(`

```text
// 2026-12-06 — reply for a direct question that was understood but has no rule for today's stage.
// English-only — forceTranslateResponse() handles localization at runtime. Every agronomic sentence
// is a decision_rules.action_text; this function adds field facts, labels and the timing reason
// (how far the rule's own stage is from today, from crop_stage_master / the rule's age window).
// Returned as separate blocks so each one is translated and number-checked on its own.
```

### Line 3582, above: `if (farmingMode === 'unset' && farmingPreference === 'unset' && recommendationsProvided && !isClarificationRes`

```text
    // ─── ONE-TIME ORGANIC-PREFERENCE ASK (FIX 1) ───
    // Rare fallback only: the chip appears when NEITHER land_crops.farming_type
    // NOR farmers.farming_preference is set. Never during clarification.
```

### Line 3424, above: `const _turnConfirmedSource: any[] | null = Array.isArray((orch as any)?._lastConfirmedObservationCodes)`

```text
    // ── CUMULATIVE SYMBOLIC EVIDENCE LEDGERS (2026-07-27) ──────────────────
    // 2026-12-06 — _lastRealObservations also holds CANDIDATE and SYNTHETIC codes (it is an audit
    // count). Saving it here recorded codes the farmer never confirmed as "confirmed" (live case: a
    // fertiliser question with no symptom words saved confirmed=11). When the orchestrator exposes
    // its CONFIRMED+EXTRACTED set for this turn, that set is the one persisted.
```

### Line 3235, above: `const candidateLockedCropContextFromResponse =`

```text
    // P0-3 FIX: Extract lockedCropContext for session persistence.
    // 2026-12-04: this turn's land data audit comes first. The response metadata only echoes
    // the context the session sent in, so preferring it re-saved an old stage on every turn
    // (live case: session kept "nursery / day 20" while the land was "transplanting / day 27").
```

### Line 2997, above: `if (_waterCheck && !_waterCheck.placed) {`

```text
      // 2026-12-07 — FIELD WATER CHECK on every path except the "understood, no rule" reply (which
      // placed it already): after the reply text, and as the first advisor-card note, because the
      // app shows the card instead of the text when a card exists.
```

### Line 2985, above: `if (advisorCard && (advisorCard.source?.explained_by === 'LLM' || advisorCard.source?.explained_by === 'LLM_RE`

```text
      // 2026-09-11 — SINGLE FARMER-FACING RENDERER: when the card was explained by the LLM from DB facts it is the
      // stored farmer text; the legacy renderers with hand-written bilingual strings leave the decision path.
      // 2026-12-26 — on likely-only evidence the card is the farmer text in every case, so a legacy text that
      // still names a held-back product is never shown.
```

### Line 2944, above: `const _bd: any = (orch as any)?.__brainDecision ?? null;`

```text
          // 2026-12-26 — EVIDENCE LEVEL from the brain's decision point for this turn. ASK that still reached an
          // answer (nothing more could be asked) = likely only; no decision point on this turn = unchanged card.
```

### Line 2928, above: `try {`

```text
      // 2026-09-09 — ADVISOR CARD: the structured farmer contract the UI renders
      // (greeting → what happened → why → how to fix → extras → market products).
      // The LLM is the EXPLAINER of these DB facts only; unbacked numbers fall back to the template.
      // 2026-09-17 — assigns the function-scope advisorCard declared above the storage try; a second
      // `let` here shadowed it, so the stored message had the card but the live response sent null.
```

### Line 2874, above: `if ((orchestratorResponse.decision_output as any)?.primary_decision) {`

```text
      // 2026-09-07 — live trace_mtqr4nqt_a2r8e3: after a DOSAGE_NOT_DB_BACKED rejection the farmer received
      // "1. POTASSIUM SULPHATE" and nothing else, because generateValidationFailureFallback reads
      // `dosage` (the field is `dosage_per_acre`) and never prints action/reason/method. When a primary
      // decision exists, render the same WHAT → HOW → WHY → SAFETY → CHECK card the template path uses.
```

### Line 2824, above: `const _areaAcres = Number((orchestratorResponse.decision_output as any)?.land_context?.area_acres`

```text
      // 2026-09-07 — the formatter prompt instructs "TOTAL dosage = dosage_per_acre × land area", then this gate
      // rejected the product (2 kg × 0.72 acre = 1.44 kg) as not DB-backed → fallback (trace_mtqr4nqt_a2r8e3).
      // A rendered quantity is accepted when it equals a DB quantity × the land area (rounded to 0/1/2 dp).
```

### Line 2710, above: `const _trOne = (_b: string): Promise<string> =>`

```text
              // English-only text — forceTranslateResponse() handles localization. Each block is
              // translated on its own (in parallel) and kept only when every number survives as a
              // whole token; a failed block is retried once, then left in English.
```

### Line 2699, above: `const _intentKnown = String(_zs.intent_code).trim().toUpperCase() !== 'UNKNOWN';`

```text
            // 2026-12-07 — a classified question whose type has no direct-lane scope (for example a
            // symptom question on a crop with no rows yet) is also "understood, nothing in the records":
            // it gets the same honest reply with the field facts, never the "not understood" text.
```

### Line 2680, above: `let _positionReply: string | null = null;`

```text
        // 2026-12-06 — UNDERSTOOD, BUT NO RULE FOR TODAY'S STAGE. A direct question the brain
        // classified (its intent has a direct_intent_rule_scope row) is NOT "not understood".
        // Reply with the field facts and the schedule position read from decision_rules
        // (nearest in-scope row before today, nearest after). Nothing is offered as today's action.
```

### Line 2628, above: `const _cardAnswerTurn =`

```text
      // 2026-12-13 — not on the turn where the farmer answers a card: the check was shown with the question,
      // and the answer can contradict it (live 12 Dec, wheat: "yellowing after waterlogging" was followed by
      // "the soil is drying, give water in 1–2 days"). Same signal the session transition reads below.
```

### Line 2621, above: `let _waterCheck: { header: string; blocks: string[]; placed: boolean } | null = null;`

```text
    // 2026-12-07 — FIELD WATER CHECK. A water question (intent scoped to `irrigation`) reads the
    // land's own water records (decision/field-water-check.ts) on every path. It is placed after
    // the field facts in the "understood, no rule" reply below; on any other path it is added after
    // the reply text and as the first advisor-card note (further down, after the card is built).
```

### Line 2609, above: `let _schedulePositionDbText = '';`

```text
    // ─────────────────────────────────────────────────────────────────────
    // P0-B.3 + P0-C — ZERO-CODE HONESTY GUARD (no generic English template).
    // When the symbolic brain produced NOTHING (no DB actions, no decision
    // output, no clarification options and no symbolic codes) we must not ship
    // a confident-looking generic answer. Emit an honest, DB-sourced message
    // ALREADY IN THE FARMER'S LANGUAGE (system_config not_understood_<lang>)
    // so forceTranslate never has to run. No agronomy is asserted here.
    // 2026-12-06 — English rule texts (decision_rules.action_text) rendered by the schedule-position
    // reply below. They are database text, so the dosage provenance gate further down counts them as
    // DB-backed; without this any Latin-digit dose in that reply was "unbacked" and the reply was
    // replaced by the validation-failure fallback.
```

### Line 1796, above: `(rawDecisionOutput as any).status = 'NO_AUTHORIZED_DECISION';`

```text
                // Never manufacture a MONITOR / CULTURAL action merely because
                // the primary-decision shape is missing. That would turn a system
                // integrity failure into an agronomic recommendation.
```

### Line 1391, above: `if (_isFreshDiagnosticQuery && _priorConfirmedObservationKeys.length > 0) {`

```text
      // 2026-12-04 — CONFIRMED_LEDGER_RESET. The confirmed-observation ledger only ever grew:
      // every observation the farmer confirmed in any earlier question of this session was
      // carried into each later option tap as if confirmed now (live case: 2 observations
      // tapped, 80 old ones counted, and the prescription gate's low-confidence block was
      // overridden as "strong confirmed evidence"). A fresh question starts a new evidence
      // set, by the same test FIX E2 already uses for the asked-keys ledger. The ledger is
      // read only by option-tap continuation turns, which are never "fresh".
```

### Line 1371, above: `const _staleClarificationCleared = (orch as any)?.__staleClarificationClearedThisTurn === true;`

```text
      // 2026-12-06 — a typed question sent while old options were still pending is also fresh: the
      // orchestrator's NewQueryDetector already cleared that stale clarification for this turn
      // (live case: wheat, 4 options pending since 3 days, new fertiliser question, ledger kept at 30).
```

### Line 1345, above: `let _priorDeniedObservationKeys: string[] = Array.isArray((sessionState as any)?.denied_observation_keys)`

```text
    // 2026-12-04: confirmed-observation ledger loaded the same way, so the fresh-question
    // reset below can bound it to the current question (see CONFIRMED_LEDGER_RESET).
    // 2026-12-26 — signs the farmer said are not present; same life as the confirmed ledger.
```

### Line 1045, above: `if (facts.authoritative_action_text) {`

```text
        // 2026-09-27 — AI model SSOT: model and provider come from registry task brain.alert_narrate
        // (was a hardcoded Lovable gateway call to google/gemini-3-flash-preview, gated on LOVABLE_API_KEY;
        // the router now skips any step whose provider key is missing, with the same raw-text fallback).
```

### Line 897, above: `{`

```text
    // ─────────────────────────────────────────────────────────────────────
    // ORGANIC-PREFERENCE CHIP TAP (FIX 1.3) — non-agronomic, answered here.
    // The chip sends the i18n key as the message value; we persist the choice
    // on the farmer row (tenant-safe by farmer UUID) and confirm once.
    // ─────────────────────────────────────────────────────────────────────
```

### Line 721, above: `try {`

```text
        // 2026-12-26 — EVIDENCE LEDGER AGE. Signs the farmer confirmed are remembered for one problem on one
        // land in one chat. When the farmer comes back to that chat after more than
        // system_config.evidence_ledger_reconfirm_days days (3 when the row is absent), the crop may have
        // changed, so the remembered signs and the "already asked" list are dropped and the brain asks again.
```

### Line 330, above: `const _rawSource = String(params.responseSource || '').toUpperCase();`

```text
      // 2026-12-04: ai_chat_audit_logs.response_source accepts only four values (DB check constraint).
      // Sources such as KNOWLEDGE_PLANE were written raw here and the whole audit row was rejected.
      // Same mapping as normalizeAuditResponseSource in agents/audit-logger.ts.
```

### Line 68, above: `import {`

```text
// Legacy helpers removed - dead code cleanup

// NOTE: General chat is handled by a separate edge function (`ai-general-chat`).
// This function is now strictly the symbolic-decision-brain endpoint.

// CRITICAL FIX: Import translation functions for farmer-friendly product names
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 5347, above: `const rawOptions = (typeof question === 'object' && Array.isArray(question?.options))`

```text
      // ✅ CRITICAL FIX: Safe extraction of options from multiple possible locations
      // Priority: question.options > communication.options > empty array
```

### Line 5164, above: `const isNumberOnlyInput = /^[१२३४1-4\s]+$/.test(text.trim());`

```text
  // ✅ FIX: Detect number-only inputs (option selections like "1", "2", "३") 
  // For these, always use the fallback (session language) to maintain conversation continuity
```

### Line 4840, above: `try {`

```text
    // FIX 4 — multi-observation completeness: every other fired rule gets a
    // short DB-text-only block (ordered by priority), so N + K both render.
```

### Line 4335, above: `// Build enriched action object with title/description`

```text
    // CRITICAL FIX: priority is optional - don't fail validation for missing priority
    // The decision brain may not always set priority, but the decision is still valid
```

### Line 4077, above: `if (actionsReturned && actionsReturned.length > 0) {`

```text
  // CRITICAL FIX: If we have actions, build a minimal response from them
  // This prevents "technical issue" messages when we actually have recommendations
```

### Line 3939, above: `if (responseContent.length > 100) {`

```text
        // CRITICAL FIX: Downgrade to WARNING instead of FAIL - this is a heuristic check
        // If we have actions and content > 100 chars, don't block the response
```

### Line 3812, above: `minContentChars: 31,`

```text
    // 2026-10-02 — the old attempt() treated a reply of 30 characters or fewer as a failure and moved to
    // the next provider; the router now does the same (minContentChars) instead of ending the chain.
```

### Line 3676, above: `blocks.push('Your field: ${facts}.\nThere is no verified schedule advice in our records for this stage of the `

```text
  // 2026-12-07 — "schedule advice" / "schedule task": a water question now also carries the field
  // water check (its own verdict), so this line speaks only for the schedule rules.
```

### Line 3635, above: `const translatedNumbers = new Set(numberTokensOf(translated));`

```text
  // 2026-12-06 — the number is compared as a WHOLE token. The substring test used before accepted
  // "200 g" rewritten as "2000 g" (live case: Azotobacter 200 g per acre shown as 2000 g).
```

### Line 3063, above: `const rulesAppliedArray: any[] = Array.isArray((orchestratorResponse.metadata as any)?.rules_applied)`

```text
    // CRITICAL FIX: Extract pest from multiple sources (not just action.target which may not exist)
    // Safely handle rules_applied which may be an object, array, or undefined
```

### Line 2912, above: `const _pd: any = orchestratorResponse.decision_output?.primary_decision;`

```text
        // 2026-12-27 — the card is where unclear causes and unchecked thresholds are held back. When it could not be
        // built, a product or an unsure answer must not go out through the older text.
```

### Line 2842, above: `let advisorCard: any = null;`

```text
    // 2026-09-16 — declared OUTSIDE the storage try/catch: the response wiring below reads it, and a
    // block-scoped declaration made that read a ReferenceError (swallowed), so the UI never got the card.
```

### Line 2749, above: `console.log('🔐 [${traceId}] VALIDATION SKIPPED: Response type is ${orchestratorResponse.type}');`

```text
      // CRITICAL FIX: Skip validation for clarification/photo responses
      // These responses don't have actions and shouldn't be validated as treatment outputs
```

### Line 2734, above: `const isStoredTextReply = !!(orchestratorResponse.metadata as any)?.fixed_text_source;`

```text
    // 2026-12-28 — a reply made of stored texts only (decision/config-reply-text.ts) is not an AI text: the word checks for
    // invented advice rejected correct stored advice that only mentions harvest.
```

### Line 2440, above: `if (NON_LATIN.has(detectedLanguage) && asciiRatio(_fbTranslated) > 0.30) {`

```text
            // FIX B: a "translation" that is still mostly ASCII means the LLM
            // echoed English — retry once on the core action/reason sections.
```

### Line 2412, above: `if ((orchestratorResponse.decision_output as any)?.primary_decision) {`

```text
        // CRITICAL FIX: When LLM times out, build response directly from decision_output
        // instead of relying on potentially incomplete FarmerCommunication
```

### Line 2209, above: `responseContent = generateObservationOnlyResponse(`

```text
            // 2026-12-22 — the young-crop monitoring text is gone with the young-crop gate (decision/unified-decision-gate.ts).
            // Every remaining non-treatment mode uses the observation response.
```

### Line 834, above: `const explicitValue = typeof (requestBody as any)?.selected_value === 'string'`

```text
      // FIX 1: chips arrive as LABEL text (any language), not as the i18n key.
      // Prefer an explicit value when the client sends one, else resolve by label.
```

### Line 511, above: `if (action === 'photo_capture_policy' || action === 'photo_begin_upload' || action === 'diagnose_photo') {`

```text
    // PHOTO EVIDENCE ROUTES (2026-09-23): register a photo / run perception.
    // Identity comes from the guard above; the service-role client does the writes.
```

### Line 365, above: `crop_code: (String(_rtc.context?.canonical?.crop_code ?? _rtc.context?.crop ?? '').trim().toLowerCase() || nul`

```text
        // 2026-12-22: crop and stage come from the turn's frozen canonical context first (the same values
        // persistDecisionLog writes to ai_decision_log.input_data); the caller's land label is the fallback.
```

### Line 351, above: `rules_fired: Array.isArray((_rtc as any).rules?.applied)`

```text
        // symbolic_decision_id set via ..._auditPatch below (duplicate removed to avoid TS2783)
        // FIX 3 (2026-08-29): was hardcoded [] — read the collector snapshot.
```

## Comments moved on 2026-12-29 (3) to keep the function under the deploy size limit; no code changed

### Line 5551, above: `if (hasPest || hasDisease || hasSpray) {`

```text
  // Generate language-specific context-aware questions
  // English-only context-aware questions — LLM narration layer translates at runtime
```

### Line 5467, above: `const fallbackAdvice = response.error?.fallback_advice;`

```text
      // CRITICAL FIX: Try to provide helpful response instead of error
      // Use fallback advice from error response if available
```

### Line 4834, above: `try {`

```text
    // FIX 4 — farming-mode matrix on the fallback/timeout path so the collapsed
    // organic teaser is not lost when the LLM formatter never ran.
```

### Line 4796, above: `const _yieldGain = app.roi_yield_gain_pct ?? richData.roi_yield_gain_pct ?? null;`

```text
      // Efficacy ONLY when the rule carries a measured yield gain (roi_yield_gain_pct);
      // expected_outcomes.efficacy_percent was derived from confidence_score and is not rendered.
```

### Line 4565, above: `const communicationText = flattenCommunicationToText(comm, language);`

```text
      // Step 1: Try FarmerCommunication structure FIRST (preferred - already translated)
      // This includes both sections format AND full_text format (LLM-first path)
```

### Line 4154, above: `return 🌾 **Hello Farmer Friend!**`

```text
  // Original fallback when no actions available
  // English-only fallback — forceTranslateResponse() handles localization at runtime
```

### Line 3943, above: `const inputContext = (orchestratorResponse.decision_output as any)?.input_context || {};`

```text
    // CRITICAL FIX: Also check decision_output.input_context for crop data when dataAudit is incomplete
```

### Line 3736, above: `async function forceTranslateResponse(`

```text
// Force translate response to target language.
// Force-translate response to target language using LLM.
```

### Line 3726, above: `const known = new Set(numberTokens);`

```text
  // 2026-12-28 — a number that is not in the source text is refused too: "2000 g" came back as "2000 g (200 g per acre)".
```

### Line 3689, above: `function numberTokensOf(text: string): string[] {`

```text
// Every number in a text as a normalised whole token: native digits → ASCII, thousands commas
// removed, "4.0" and "4" equal. Used so a translated number is matched exactly, never as a substring.
```

### Line 3640, above: `for (const product of products) {`

```text
  // Product names legitimately transliterate (Urea → युरिया). Never reject the
  // translation for this — warn and keep it. Dosage NUMBERS above stay hard-gated.
```

### Line 3573, above: `function normalizeToEnglish(content: string): string {`

```text
// Normalize message content to English for NLU processing
// @deprecated REMOVED — normalizeToEnglish had only 23 hardcoded mappings,
```

### Line 3317, above: `const previousBorerDiagnosis = currentProblems.find(p =>`

```text
    // CAUSAL CHAINING: Check if current issue might be consequence of previous diagnosis
    // e.g., poor growth after stem holes → likely consequence of Shoot Borer
```

### Line 3123, above: `if (isClarificationResponse && rawOptions.length === 0) {`

```text
    // Contract invariant: a clarification turn without any option is a dead-end
    // card for the farmer — surface it loudly instead of silently shipping it.
```

### Line 3090, above: `if (_isCard && _finalOptions.length < 1 && _metaOptions.length < 1) {`

```text
      // 2026-12-28 — one card is a real question ("send a photo"): the farmer gets it, so its state must be saved too.
```

### Line 3047, above: `const primaryAction = actions_returned?.find(a => a.type === 'primary');`

```text
    // Extract target info from primary action for session tracking
    // CRITICAL FIX: Search multiple possible locations for pest/crop data
```

### Line 2941, above: `const tokensUsed = llmFormatterOutput?.tokens_used || null;`

```text
      // Store assistant response with language-appropriate content
      // FIXED: Now includes tokens_used tracking for cost monitoring
```

### Line 2911, above: `if (advisorCard?.source?.product_withheld === true) _adviceHeld = true;`

```text
      // 2026-12-27 — held advice is held everywhere the app can read it: the reply, the saved message and its data.
```

### Line 2883, above: `denied_signs: Array.isArray((orch as any)?._lastDeniedObservationCodes)`

```text
                // 2026-12-27 — signs the farmer said are absent are not listed again as signs to check
```

### Line 2871, above: `const { explainerLLM: _explainerLLM } = await import('./agents/llm-response-formatter.ts');`

```text
          // the explainer's model chain comes from the AI model registry (task brain.explain); the
          // service-role client reads the route and writes the usage ledger for this farmer.
```

### Line 2730, above: `validationResult = validateResponseBeforeSave({`

```text
      // Only validate actual decision/treatment responses. Knowledge Plane
      // responses are fact answers with zero action rows by design.
```

### Line 2681, above: `(orchestratorResponse as any).type = 'ADVISORY_RESPONSE';`

```text
          // The text is an advisory note. The orchestrator's own type for an empty turn can be
          // PHOTO_REQUEST (seen live), which would present this reply as a request for a photo.
```

### Line 2661, above: `const _waterOut = _waterCheck ? [_waterCheck.header, ..._waterCheck.blocks] : [];`

```text
              // 2026-12-07 — a water question gets the field water check right after the field facts.
```

### Line 2649, above: `const { readConfigText: _rct } = await import('./decision/config-reply-text.ts');`

```text
              // 2026-12-28 — nothing before and nothing after: say honestly that there is no checked information
```

### Line 2607, above: `{`

```text
    // 2026-12-28 — question lane: every block is put into the farmer's language on its own and kept only when its numbers survive.
```

### Line 2551, above: `responseContent = isKnowledgePlaneResponse`

```text
      // Deterministic safety gate: never ship a rewrite that altered/dropped a
      // dosage number or symbolic product name.
```

### Line 2421, above: `if (detectedLanguage !== 'en' && responseContent) {`

```text
        // The deterministic builder emits English. Never ship English to a
        // non-English farmer on the timeout path — force-translate with the
        // same dosage-gated path used on the happy path.
```

### Line 2336, above: `const profilePreference = normalizeFarmingPreference((profile as any).farming_preference);`

```text
            // Resolution chain: land_crops.farming_type wins; farmers.farming_preference is the fallback.
```

### Line 2321, above: `const decisionOutputForFormatting = orchestratorResponse.decision_output;`

```text
          // Ensure decision_output includes rich SSOT fields (action_text/reason_text/knowledge_text)
          // so narration can always be generated from decision_rules, not templates.
```

### Line 2306, above: `if (landContext) {`

```text
              // Override to safe stage in landContext for LLM
              // PHASE 1 — biological SSOT lock wins; only the resolver may set stage.
```

### Line 2292, above: `const daysAfterSowing = finalDaysSinceSowing;`

```text
          // SANITY CHECK: Prevent impossible stage calculations before LLM formatting
          // Uses reconciled values from renderContext
```

### Line 2273, above: `if ((orchestratorResponse as any).type === 'CLARIFICATION_QUESTION') {`

```text
              // If we promoted to CLARIFICATION_QUESTION, prefer the question
              // text over the gate-generated escalation content.
```

### Line 1891, above: `console.log(   📚 [KnowledgePlane] Using deterministic response provider=${`

```text
      // Knowledge Plane is deterministic DB knowledge. Do not send it through
      // decision-action formatting, advisor cards, or decision-only heuristics.
```

### Line 1750, above: `const rawMatchedCount = Array.isArray(rawDecisionOutput.matched_responses) ? rawDecisionOutput.matched_respons`

```text
                // PRIORITY 4: No eligible responses - generate system fallback
                // PRODUCTION OBSERVABILITY: Log full diagnostic context before fallback
```

### Line 1235, above: `if (orchestratorResponse.decision_output) {`

```text
    // 2026-12-27 — notes of other rules whose own pesticide checks do not pass leave before any reply text is written.
```

### Line 1173, above: `let farmingMode: FarmingMode = 'unset';`

```text
    // Land-scoped farming mode. SSOT = active crop_schedules.farming_type,
    // land_crops.farming_type is the legacy mirror (self-heals on read).
```

### Line 838, above: `let modeLandId: string | null = landId ?? null;`

```text
      // FIX C: when the client omits land_id, resolve the farmer's active land
      // instead of silently dropping the write.
```

### Line 818, above: `// LANGUAGE DETECTION & CONSISTENCY CHECK`

```text
    // NOTE: General-chat requests are routed to the separate `ai-general-chat`
    // edge function by the client. This function is symbolic-brain only.
```

### Line 456, above: `photoDiagnosisId = null,`

```text
      // 2026-09-23: photos arrive only as a completed diagnosis from the
      // diagnose_photo route; raw image URLs are no longer analysed here.
```

### Line 367, above: `..._auditPatch,`

```text
        // Only response_source is a physical audit column today; the richer
        // Knowledge Plane fields live in ai_chat_messages.metadata until a
        // schema migration is explicitly approved.
```

### Line 1, above: `const BUILD_TAG = "ai-agri-chat::canonical-context-exit::2026-08-04T18:40Z";`

```text
// CHANGE LOG (newest first)
// 2026-12-29 04:00 UTC — Archive: docs/changelog/ai-agriculture-chat/index.md
```
