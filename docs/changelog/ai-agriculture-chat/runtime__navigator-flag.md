# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/runtime/navigator-flag.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 * 2026-07-09 14:35 UTC — Phase B. Default flipped to ACTIVE. Navigator is now
 *   the graph authority for every tenant unless explicitly disabled via
 *   DECISION_GRAPH_NAVIGATOR="off". Shadow mode stays independent (ON by
 *   default) so legacy producer traces continue to be recorded for compare.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * NAVIGATOR FEATURE FLAG — v3 Phase B (Authority)
 * ───────────────────────────────────────────────────────────────────────────
 * Resolves whether the Decision Graph Navigator runs in **shadow** mode
 * (log-only) or **active** mode (authoritative decision producer).
 *
 * Resolution order (first match wins):
 *   1. Per-tenant blocklist:  DECISION_GRAPH_NAVIGATOR_TENANTS_OFF="t1,t2"
 *   2. Per-tenant allowlist:  DECISION_GRAPH_NAVIGATOR_TENANTS="t1,t2,..."
 *      (kept for staged rollout / rollback drills)
 *   3. Global env:            DECISION_GRAPH_NAVIGATOR="off"|"on"
 *   4. Default:               ACTIVE (Phase B graph-authority default)
 *
 * Shadow mode:
 *   NAVIGATOR_SHADOW="off"  → disable shadow logging (default: ON)
 *
 * No DB IO. Pure env read.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-26 UTC — the switch is read from system_config `decision_graph_navigator` first
 *   ({"active": bool, "shadow": bool, "tenants_off": [..], "tenants_on": [..]}); each field that the row does not
 *   carry falls back to the environment variable used before, so behaviour is unchanged until the row is written.
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/runtime__navigator-flag.md; no code changed.
 * ───────────────────────────────────────────────────────────────────────────
 * ═══════════════════════════════════════════════════════════════════════════
```
