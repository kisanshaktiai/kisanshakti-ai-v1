# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/agents/deterministic-response-builder.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
//   2026-08-20 04:20 UTC — MULTI-OBSERVATION RENDERING: secondary findings are
//     confirmed observations with their OWN DB rule, so they now keep their own
//     full verbatim action text + their own dose (never the primary's).
//     buildSecondaryDecisions() exported for the orchestrator. Organic-leaning
//     modes (organic_only AND organic_fertilizer) both lead with organic.
//   2026-08-16 09:30 UTC — FIX 4 (incomplete answer): buildSecondaryRuleBlocks()
//     renders short DB-text-only blocks for non-primary fired rules (multi
//     observation turns, e.g. N + K), ordered by priority; buildOrganicTailBlock()
//     applies the farming-mode matrix on the template/timeout fallback paths.
//   2026-08-15 18:20 UTC — Farming-mode response matrix: conventional now emits a
//     COLLAPSED organic teaser (organic_teaser) instead of full suppression;
//     organic_only with no organic text offers the chemical reveal ask.
// DETERMINISTIC RESPONSE BUILDER v2.1.0
//
// CHANGE LOG (newest first)
//   2026-08-15 09:45 UTC — FIX 2 (organic preference): buildDeterministicResponse
//     takes farming_preference and computes organic render control flags
//     (lead_with_organic / suppress_organic / organic_same / no_organic_available).
//     formatStructuredResponseForLLM renders the organic block accordingly using
//     i18n headers. Organic content stays verbatim from decision_rules — never invented.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/agents__deterministic-response-builder.md; no code changed.

```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

```text
// 2026-12-27 — buildSecondaryDecisions: other treatment rules of the same confirmed cause as the primary are not listed again.
```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `import { farmerSafeActionText, isDiagnosisRule, isDifferentialText, oneLine } from '../utils/farmer-`:

```text
// FIX A (2026-08-16): diagnosis/differential/knowledge text is brain-only.
```

In-code note that stood above `farming_preference?: 'unset' | 'conventional' | 'organic' | 'integrated';`:

```text
    // FIX 2 (2026-08-15): farmer farming_preference-driven render control.
```

In-code note that stood above `import { getMaxDosePerHa as _getMaxDosePerHaDb } from '../utils/db-ssot/phase1-caches.ts';`:

```text
// MAX SAFE DOSES — DB-SSOT (Tier 1 V1 cutover, 2026-07-24)
```

In-code note that stood above `const organicText = (ruleData.organic_alternative || '').trim();`:

```text
  // Section 5: Organic/IPM — farming-mode aware (2026-08-15 response matrix)
  // Content is ALWAYS verbatim from decision_rules.organic_alternative; the
  // mode only decides ordering / collapse. Never invent an option.
  //   conventional (fertilizer_pesticide) → chemical primary + COLLAPSED teaser
  //   integrated   (organic_fertilizer)   → chemical primary + expanded organic
  //   organic      (organic_only)         → organic primary, chemical on request
```

In-code note that stood above `const leadWithOrganic = (farmingPreference === 'organic' || farmingPreference === 'integrated')`:

```text
  // 2026-08-20 — organic-leaning modes (organic_only AND organic_fertilizer)
  // both lead with the organic block; chemical follows as labelled secondary.
```

In-code note that stood above `const action = farmerSafeActionText(resp?.action_text, resp);`:

```text
    // 2026-08-20 — a secondary finding is a CONFIRMED observation with its own
    // DB rule, so it gets its own full advisory text (and its own dose), not a
    // one-line teaser. Provenance stays 1 rule = 1 block: nothing is merged.
```

## Entries moved on 2026-12-29

```text
// 2026-12-27 UTC — STEP 0 SAFETY FIXES (docs/decision-brain/audit-v2/PLAN.md). A note of another rule is left out while its own pesticide checks do not pass.
// 2026-12-27 — buildSecondaryDecisions: other treatment rules of the same confirmed cause as the primary are not listed again.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 1371, above: `alternativeTreatmentRuleIds: ReadonlyArray<string> = [],`

```text
  // 2026-12-27 — rule ids that are other treatments of the SAME confirmed cause as the primary rule. They are
  // alternatives to the primary (for example the all-India version of a state rule), not additional findings,
  // and are not listed again (live case 27 Dec, wheat: the state dose and the national dose were both shown).
```

### Line 1308, above: `export interface SecondaryRuleBlock {`

```text
// ─────────────────────────────────────────────────────────────────────────────
// FIX 4 — MULTI-RULE COMPLETENESS
// When several confirmed observations fire several rules, the primary is
// rendered in full and every other fired rule gets a SHORT secondary block.
// DB text only (action_text / reason_text) — never synthesized agronomy,
// never a dosage from a non-primary rule.
// ─────────────────────────────────────────────────────────────────────────────
```
