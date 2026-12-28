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
