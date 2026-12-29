# Archived change log — `supabase/functions/ai-agriculture-chat/decision/field-water-check.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
 *   2026-12-07 — Created. A water question (its intent has an active `irrigation`
 *     row in direct_intent_rule_scope) was answered from the crop schedule alone:
 *     the land's water records were loaded (authoritative-state-loader
 *     weather.derived) but no code read them. This module reads them and returns
 *     English text blocks for the reply:
 *       • land_weather_state (weather pipeline, SOIL_WATER_BALANCE_FAO56@1.0):
 *         rain of the last 7 days and irrigation_needed — the pipeline's single
 *         irrigation authority (root-zone depletion vs RAW).
 *       • proactive_alerts, live IRRIGATION alerts of this land: the evaluator's
 *         decision with its satellite check (SAT_WATER_CORROBORATION@1.0) and the
 *         farmer wording stored on the alert.
 *       • crop_lifecycle_events IRRIGATION_APPLIED: the last watering recorded.
 *       • land_farm_state.canopy.vs_expected: whether the satellite picture of
 *         that date sits inside the stage's expected NDVI band
 *         (crop_stage_master). Outside the band the picture is not the crop.
 *         A two-picture verdict whose earlier picture predates sowing /
 *         transplanting (crop_schedules) is not about the crop either.
 *     Nothing is computed here: every verdict is a stored value. Numbers in the
 *     text are only farmer-visible ones (rain mm, dates). Root-zone depletion,
 *     TAW, RAW, ETc and SWSI are env_property_master.farmer_visible = false and
 *     never enter the text.
 *     English-only text — the caller translates each block with the whole-token
 *     number check; alert wording already stored in the farmer's language is
 *     passed through as is.
 * ═══════════════════════════════════════════════════════════════════════════
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 132, above: `const newest = lws.find((r) => num(r.rain_24h_mm) !== null) ?? null;`

```text
  // ── 1. Rain and the watering record ─────────────────────────────────────
  // The day's row is complete once its rain is known; a newer row with rain still empty is a day
  // the weather pipeline has not finished, so the rain window and the estimate both use the
  // newest completed row (its date is printed in every sentence that uses it).
```
