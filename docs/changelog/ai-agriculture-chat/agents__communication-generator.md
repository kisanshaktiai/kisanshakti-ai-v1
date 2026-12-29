# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/agents/communication-generator.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
//   2026-09-26 15:35 UTC — Type-only fixes: camelCase property access for
//   ExtractedCauseInfo/ExtractedEconomicInfo, narrow casts for English-only
//   TrilingualText literals, metadata/FollowUpPlan extra-field casts, voice
//   enum cast. No behavior/text changes.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/agents__communication-generator.md; no code changed.

```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 942, above: `threshold_info: (cause.severity === 'HIGH' || cause.severity === 'CRITICAL')`

```text
        // 2026-08-30: only state a coverage figure when one was actually
        // measured. Math.round(undefined) rendered "NaN% क्षेत्र प्रभावित", and
        // before that the number was a hardcoded 20 injected by orchestrator.ts.
```

### Line 401, above: `// LAYER 2: HOW TO DO IT (v3.1 - Full Data Population)`

```text
  // ═══════════════════════════════════════════════════════════════════════════
```

### Line 201, above: `metadata: {`

```text
      // sections_count is consumed by orchestrator.ts via optional chaining;
      // cast bypasses excess-property check since it is not part of the
      // shared FarmerCommunication['metadata'] type (owned by types agent).
```
