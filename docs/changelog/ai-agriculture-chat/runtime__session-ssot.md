# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/runtime/session-ssot.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-07-28 05:00 UTC — FIX D1: added nullable `cultivation_method` to
 *     SessionSSOT (+input, freeze block, SSOT_ESTABLISHED log). Per-request
 *     lane from crop_schedules → BiologicalState; no module-scope state.
 *   2026-07-26 — Initial (R1). Built ONCE at Layer 3 (BIO_STATE_LOCKED /
 *     canonical-context + intent lock). Immutable (Object.frozen). Attached to
 *     the orchestrator instance (`_sessionSSOT`) and to
 *     `response.metadata.session_ssot`. Every downstream layer reads ONE
 *     source. NO agronomy encoded here — pure state plumbing.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/runtime__session-ssot.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

In-code note that stood above `cultivation_method: string | null;`:

```text
  // FIX D1 (2026-07-28): cultivation lane threaded per request from
```

In-code note that stood above `cultivation_method?: string | null;`:

```text
  // FIX D1 (2026-07-28): per-request cultivation lane
```

In-code note that stood above `cultivation_method: input.cultivation_method`:

```text
    // FIX D1 (2026-07-28): per-request cultivation lane (nullable = universal)
```
