# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/agents/safety-guardian.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
// 2026-09-26 20:00 UTC — Type-only fixes: cast escalationLevel for EMERGENCY comparison, cast ESCALATION_SLA_HOURS index, cast insert() calls to any (client lacks Database generic).
 *   2026-07-24 — P4: DB-SSOT migration.
 *     • P4a `checkBannedSubstances`: replaced `Object.entries(BANNED_SUBSTANCES_INDIA)`
 *       loop with `isBannedChemical` / `isRestrictedChemical` / `isWatchListChemical`
 *       from phase1-caches. On `SafetyCacheUnavailableError` the gate hard-fails
 *       BLOCK to refuse to advise without DB truth.
 *     • P4b Emergency `banned_used` branch: replaced hardcoded
 *       `EMERGENCY_KEYWORDS.banned_used` scan with `findBannedChemicalMention`
 *       (DB SSOT). Human-distress branches (`poisoning`, `mass_death`) are
 *       preserved — they are medical, not agronomic.
 *     • P4c `SAFETY_THRESHOLDS` runtime reads replaced with `getConfigNumber`
 *       against `system_config` (safety_phi_min_days, safety_high_value_crop_inr,
 *       safety_max_failed_treatments, safety_large_area_acres,
 *       confidence_threshold_min). The type-file export is preserved for
 *       Phase-4 back-compat (P4d gated on schema-column work).
 *     • P4d Deferred: `BANNED_SUBSTANCES_INDIA` map shape, `PHI_DATABASE`,
 *       `WHO_TOXICITY_CLASSES`, `getWHOToxicityClass()` — need per-substance
 *       agronomist columns before cutover. Retained via type-file import only.
 *   1.0.0 — Initial 5-gate safety architecture.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-25 UTC — the waiting period compared with the harvest date comes only from the fired rule (decision_rules.phi_days). The fixed
 *   product table PHI_DATABASE that was read when the rule carried none is removed: its day counts were not crop-specific label data.
 *   The fixed list BANNED_SUBSTANCES_INDIA was imported and never read (the banned check reads chemical_regulatory_status); it is removed too.
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/agents__safety-guardian.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 428, above: `const _gateHeld = readEmergencyGate() !== null;`

```text
    // 2026-12-27 — with the system_config row `emergency_first_aid_gate` present, poisoning is decided before every
    // other step (decision/emergency-gate.ts). The two lists below match parts of words ("about" contains "poison",
    // "all" is on the dying-field list) and raised false alarms, so they are used only while that row is missing.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 280, above: `const rulePhiRaw = (decision.primary_decision?.application_details as any)?.phi_days;`

```text
    // 2026-12-06 — the waiting period comes from the fired rule itself (decision_rules.phi_days, carried on
    // application_details.phi_days). 2026-12-25 — and from nowhere else: the fixed product table is gone.
```
