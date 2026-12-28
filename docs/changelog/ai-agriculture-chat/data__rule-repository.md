# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/data/rule-repository.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-09-03 — SERVABILITY GATE: snapshot + version fingerprint now read only
 *     rows that are farmer-servable OR block rows (SERVABILITY_OR). Previously
 *     every is_active row (357 non-servable in live DB) entered the snapshot.
 *   2026-08-19 09:10 UTC — FIX 4: snapshot TTL 5min → 30min so warm invocations
 *     skip the ~15s decision_rules load.
 * ═══════════════════════════════════════════════════════════════════════════
 * FILE:      supabase/functions/ai-agriculture-chat/data/rule-repository.ts
 * ROLE:      Single in-memory snapshot of public.decision_rules (PERF ONLY).
 * AUTHORITY: Data access only. NO agronomic logic lives here.
 * STATUS:    ACTIVE
 *
 * CHANGE LOG (newest first):
 *   2026-08-02 16:30 UTC — Created. Collapses 4 duplicate decision_rules
 *       reads per turn into ONE snapshot with an in-flight concurrency lock
 *       (pattern copied from utils/crop-vocabulary-cache.ts), pre-bucketed
 *       crop / canonical_group maps, version_hash invalidation + TTL backstop.
 *       Raw rows are served verbatim so no consumer loses a column and no
 *       consumer receives different normalization than before.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-25 UTC — ONE rule-serving gate. The two filters and the warning gate are defined in ../../_shared/ruleServingGate.ts and
 *   used by every lane: the snapshot here, decision/context-rule-selector.ts, decision/symbolic-reasoner.ts (which had no
 *   waiting-period filter) and the ai-smart-schedule function. phiInvariantOr() adds the statuses of the system_config row
 *   `phi_warning_gate`; no row keeps the filter exactly as before. The snapshot preloads system_config before it builds the filter.
 * ═══════════════════════════════════════════════════════════════════════════
```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

In-code note that stood above `function scopeToTenant<T extends RawRuleRow>(rows: T[], tenantId?: string | null): T[] {`:

```text
// FIX 6 (2026-08-08) — TENANT SCOPING.
// public.decision_rules carries `owner_tenant_id`: NULL = platform-global rule,
// non-NULL = a rule authored by (and only valid for) that tenant. The snapshot
// is shared across tenants for performance, so scoping MUST happen on read.
// Callers that pass no tenantId receive GLOBAL rules only — fail-closed, so a
// missing tenant can never leak another tenant's private agronomy.
```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `const SNAPSHOT_TTL_MS = (() => {`:

```text
// FIX 4 (2026-08-19): 30 min backstop — warm invocations skip the 15s rule load.
// A3 (2026-08-20): TTL now configurable via env RULE_SNAPSHOT_TTL_MS.
```

In-code note that stood above `async function readVersionFingerprint(sb: any): Promise<string> {`:

```text
// A3 (2026-08-20): fingerprint = count(*) + max(updated_at) over active rules.
// max(version_hash) missed edits to non-hashed columns; any mismatch forces a reload.
```
