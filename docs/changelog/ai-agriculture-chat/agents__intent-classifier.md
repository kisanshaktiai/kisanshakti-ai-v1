# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/agents/intent-classifier.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-08-02 19:05 UTC — P0-B.1 (amended): the crop-scoped candidate list is
 *   now labelled from `intent_translations` in the farmer's language
 *   ("WEED_PROBLEM — तण समस्या / Weed problem") so vernacular queries bind to
 *   the right code on the FIRST call; added `[INTENT_CROP_SCOPE_REJECT]`
 *   backstop log and CODE-token extraction. No second classifier call.
 * 2026-08-02 — P0-B.1/B.2: (1) the canonical code list handed to the LLM is
 *   now intersected with the intents that `intent_observation_mapping` scopes
 *   to the LOCKED crop, so a cotton-scoped intent can never be returned for a
 *   rice field; (2) emergency keyword matching is Unicode-mark-insensitive
 *   (NFC + anusvara/candrabindu/nukta stripped on BOTH sides) so spelling
 *   variants like तन/तण match.
 * 2026-07-22 — Phase 2 expansion: added SHADOW dual-read against the shared
 *   observation-index (utils/db-ssot/observation-index.ts). Compares the
 *   legacy `observation_intent_master` load against `getObservationIntent()`
 *   and emits `[OBS_INDEX_DIFF]` on any missing intent. Non-authoritative;
 *   legacy set is still returned unchanged. Extends the 7-day watch beyond
 *   symbol-resolver so Phase 3b cutover has coverage on intent lookups.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ARCHITECTURAL CONTRACT — INTENT CLASSIFIER v4.0.0
 *
 * Role: language → canonical intent_code. Nothing else.
 *
 * v4.0.0 (Fix 1) changes:
 * - Intent code whitelist is loaded LIVE from observation_intent_master
 *   (the single source of truth — 88 codes verified). No more hand-maintained
 *   in-file lists drifting out of sync.
 * - LLM prompt receives the full canonical list as a hard constraint.
 * - LLM output is validated against the DB-loaded Set.
 * - Invalid output → 1 stricter retry → fallback GENERAL_CROP_INFO @ 0.3.
 * - Emergency keyword fallback is retained for total LLM outage, but every
 *   emitted code is gated through the same canonical Set before return.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/agents__intent-classifier.md; no code changed.
 * ───────────────────────────────────────────────────────────────────────────
 * 2026-12-14 UTC — crop scope read from observation_intent_master.applicable_crops, not from the card
 *   table (audit 13 Dec, B1).
```
