# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/decision/observation-code-mapper.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
//   2026-09-26 21:00 UTC — Type-only fix: no code changes needed here; the
//     TS2339 errors on ObservationKey.BOLL_DAMAGE / WEBBING_PRESENT /
//     HONEYDEW_STICKY / INSECT_PRESENCE_CONFIRMED were resolved by adding the
//     missing (but clearly intended) members to decision/observation-ontology.ts.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
// 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/decision__observation-code-mapper.md; no code changed.

```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `if (intentCode && intentCode !== 'UNKNOWN_OBSERVATION') {`:

```text
  // PRIMARY PATH — DB-SSOT intent → observations (scope-aware, 2026-07-09)
```

In-code note that stood above `if (_observationIndexReady()) {`:

```text
  // P8 (2026-07-24): SHADOW-DIFF observation_aliases against shared index.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 30, above: `const AFFECTED_PART_KEY_BY_DB_VALUE: Record<string, ObservationKey> = {`

```text
// INTENT CODE → OBSERVATION CODES  (v3.0.0 — DB-DRIVEN, SSOT)

// is now derived from the modal `observation_master.affected_plant_part`

/** DB `affected_plant_part` value → canonical ObservationKey AFFECTED_PART_*.
 *  Purely a code-shape adapter (framework, not agronomy). */
```
