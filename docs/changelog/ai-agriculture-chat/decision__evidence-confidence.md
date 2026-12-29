# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/decision/evidence-confidence.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-07-26 — CREATED. Forensic audit F1/F4. `assertion_strength` was being
 *     used as a hard SQL exclusion gate (`.eq('assertion_strength','LITERAL')`)
 *     which made 13,245 of 13,594 active `intent_observation_mapping` rows
 *     invisible to the graph. `decision/confidence-calculator.ts` is a
 *     POST-decision calibrator and cannot repair that loss because it never
 *     sees observation candidates.
 *
 *     This module is the missing FIRST confidence stage:
 *
 *       intent → observation mapping
 *            ↓
 *       EVIDENCE CONFIDENCE   ← this file
 *            ↓
 *       hypothesis competition
 *            ↓
 *       decision rules
 *            ↓
 *       ConfidenceCalculator (unchanged, post-decision)
 *
 * CONTRACT
 *   - `assertion_strength` and `confidence_rank` are WEIGHTS, never filters.
 *     No observation is ever excluded from the graph by its strength.
 *   - Every numeric weight is read from `public.system_config`. There are no
 *     agronomy constants in this file; the fallbacks exist only so a cold
 *     boot preserves today's ordering (LITERAL > STRONG_HYPOTHESIS >
 *     DIFFERENTIAL) and are logged via `[SYSCFG_MISS]` by the cache.
```


## Entries before 2026-12-27

Archived 2026-12-26; no code changed.

```text
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/decision__evidence-confidence.md; no code changed.
 * ═══════════════════════════════════════════════════════════════════════════
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 106, above: `if (v <= 1) return clamp01(v);`

```text
  // Values already on 0–1 pass through. Anything larger is divided by the
  // configured scale maximum (system_config: evidence_quality_score_scale_max).
  // observation_master curates these on 0–100; dividing by 10 saturated 99.9%
  // of rows to 1.0 and made `quality` a constant.
```
