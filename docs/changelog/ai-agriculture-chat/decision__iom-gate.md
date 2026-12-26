# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/decision/iom-gate.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-07-29 10:55 UTC — FIX C1-b: expandStageFamily accepts/forwards cultivationMethod to getStageFamilyFromDB; omitted → request-scoped lane.
 * ═══════════════════════════════════════════════════════════════════════════
 * IOM GATE — Intent×Observation×Stage×DAS allowlist filter
 * ═══════════════════════════════════════════════════════════════════════════
 * CHANGE LOG (newest first)
 *   2026-07-26 — F2/F3 audit: deleted the hardcoded `STAGE_SYNONYMS` agronomy
 *     map; stage families now come exclusively from `public.crop_stage_graph`
 *     via `utils/stage-knowledge-cache.ts::getStageFamilyFromDB`. All code
 *     normalization routed through `utils/canonical-code.ts`.
 *

 *
 * PURPOSE
 *   `intent_observation_mapping` (IOM) is the curated, agronomically valid
 *   set of observation codes for a given (intent, crop, stage, DAS) cell.
 *   It correctly maps GENERAL_CROP_INFO + rice + seedling + DAS≤21 to the
 *   three germination differentials and ZERO Tungro rows.
 *
 *   Historically, candidate/diagnosis assembly ignored IOM, so impossible
 *   diagnoses (e.g. Rice Tungro virus on an ungerminated crop) survived.
 *   This module is the single enforcement point that drops candidates and
 *   hypotheses whose observation_code is not in the IOM-allowed set.
 *
 * USAGE
 *   const { allowedSet, allowedRanked, traceMeta } =
 *     await loadIOMAllowed(supabase, intent, crop, stage, das);
 *   const safe = filterHypothesesByIOM(rawHypotheses, allowedSet, traceMeta);
 *   if (safe.length === 0 && allowedRanked.length > 0) {
 *     // surface allowedRanked as the differentials
 *   }
 *
 * NEVER FAIL OPEN. If the IOM lookup throws, the gate returns an empty
 * allowedSet and the caller decides whether to halt or surface "no
 * differentials"; it must not silently keep Tungro.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/decision__iom-gate.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
```
