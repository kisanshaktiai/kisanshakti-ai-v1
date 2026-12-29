# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/runtime/phenology-reconciler.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-08-30 — v12 (2nd forensic audit R2, P1): (a) arbitration is authority-first
 *     (policy.authority_rank), confidence second — a 0.62 validated photo now outranks a 0.90
 *     GDD window instead of losing to it; (b) non-calendar transitions keep their STORED
 *     confidence (Math.max(0.90, .) removed); (c) morphology tier moved to the DB helper
 *     stc_morphology_evidence (cycle-scoped, provenance-gated, NULL confidence excluded) —
 *     the land_id-only crop_growth_analysis read that accepted last season's photos is gone;
 *     (d) explicit conflict records + confirmation status + tier_errors in the result;
 *     (e) morphology/GDD tier failures log instead of vanishing (Fix 7); (f) transition tier
 *     scoped to this cycle (evaluated_at >= cycle start) and skips retracted rows; (g) GDD
 *     tier reads the REAL land_gdd_daily columns (cumulative_gdd / obs_date) and the resolver's
 *     current_gdd — the tier had been dead since v7 on a wrong column name.
 *   2026-08-30 — v11 (2nd forensic audit, P0 Fix 2/6/7): removed transitioned_at select;
 *     transition-tier failures warn; morphology confidence is the detector's own value.
 *   2026-08-19 — v10: autonomous_init capped at stored confidence; age decay; stale tie-break.
 *   2026-08-15 — v9: honor crop_stage_master.das_reference (DAT for transplant-anchored rows).
 *   2026-07-29 — v8: DAS demoted to provisional; transition tier on to_stage_uuid/evaluated_at.
 *   2026-07-12 — v7: NULL cultivation_method rows excluded from GDD candidates.
```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

```text
 * 2026-12-12 — the winning stage follows crop_stage_master.canonical_stage_id when its row is an operation or
 *   an alternative name (same rule as public.resolve_crop_phenology); only with stage_operation_policy.enabled.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 415, above: `let morphologyUnavailable: string | null = policyPresent ? null : 'policy_missing';`

```text
  // ── Candidate: morphological field evidence (photos of THIS crop on THIS land) ──
  // Provenance and cycle rules live in SQL (stc_morphology_evidence) — one definition for
  // the nightly writer, the SQL resolver preview and this runtime reader.
```

### Line 240, above: `const { data: gddRows, error: gddErr } = await supabase`

```text
    // v12 (wiring fix): land_gdd_daily columns are cumulative_gdd / obs_date (verified live
    // 2026-08-30). v7–v11 selected gdd_accumulated / gdd_date, which do not exist — PostgREST
    // errored and the silent catch disabled this tier on every turn. The resolver row
    // exposes the land's GDD as current_gdd, not gdd_accumulated.
```

### Line 93, above: `const FALLBACK_AUTHORITY_RANK = Object.freeze([`

```text
/**
 * Mirror of the migration default (20260830_stage_evidence_authority_p1.sql §0). Used ONLY
 * when the policy row is absent, and then logged as [STAGE_EVIDENCE_POLICY_MISSING]; the
 * photo tier is unavailable in that state regardless (the SQL helper returns nothing).
 */
```
