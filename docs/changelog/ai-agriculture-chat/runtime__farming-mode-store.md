# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/runtime/farming-mode-store.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-08-17 18:40 UTC — Initial. The land's ACTIVE crop_schedules row is the
 *     single source of truth for farming_type. land_crops stays a mirror so the
 *     rest of the app keeps working. Resolution chain:
 *       crop_schedules(active) → land_crops → (caller falls back to
 *       farmers.farming_preference)
 *     Every read/write is scoped by land_id + tenant_id. No agronomy here.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/runtime__farming-mode-store.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
```
