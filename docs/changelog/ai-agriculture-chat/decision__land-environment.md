# Archived change log — `supabase/functions/ai-agriculture-chat/decision/land-environment.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
 *   2026-12-26 UTC — loadLandRegion / withLandRegion: the land's own region (v_land_region.region_code) is
 *     given to the applicability gate when a cause carries a REGION row and the caller's context has no
 *     `region`. Before, no caller passed a region, so REGION rows were never checked.
 *   2026-12-16 UTC — Initial (decision brain item 3, approved by the owner 2026-12-16).
 *     A hypothesis_conditions row of type WEATHER or SOIL is checked ONLY when its value_json
 *     carries the structured form below; every other row is ignored, exactly as before (the
 *     graph evaluator and the card builder never read WEATHER / SOIL rows until now). So nothing
 *     changes until a row has been rewritten from a published source.
 *
 *     value_json (structured form):
 *       {
 *         "field":       tmax_c | tmin_c | tmean_c | rh_pct | rain_mm | wind_kmh | leaf_wet_h |
 *                        depletion_ratio                                                            (weather, daily)
 *                        soil_ph | soil_n_level | soil_p_level | soil_k_level |
 *                        soil_moisture_status | soil_texture                                       (soil, latest row)
 *         "stat":        min | max | mean | sum | count_days                (weather)   latest (soil)
 *         "window_days": 1..60                                              (weather: the last N days up to today;
 *                                                                            soil: optional, the oldest test age accepted)
 *         "value":       number | string | string[]                         (compared with hypothesis_conditions.operator)
 *         "value_max":   number                                             (operator BETWEEN only)
 *         "day_op", "day_value":                                            (stat count_days only: which days count)
 *         "role":        rule_out | rank
 *         "source_id":   knowledge_sources id of the published source the threshold comes from
 *       }
 *     operator (column): GT GTE LT LTE EQUALS NOT_EQUALS BETWEEN IN
 *
 *     role rule_out — owner's rule: only a decisive physical contradiction of a stress cause may
 *       remove it (no rain + dry field ⇒ no waterlogging; never near freezing ⇒ no frost). The row's
 *       author marks it so. A FAIL with complete data removes the cause; anything else ranks.
 *     role rank — favourable weather / soil (disease, pest): PASS moves the cause up, FAIL down;
 *       it is never removed because the weather was not favourable.
 *     Modelled soil (owner's rule): a soil value from a model (e.g. SoilGrids) only ranks; only a
 *       measured soil row (source listed in system_config environment_soil_measured_sources) can rule a
 *       cause out. Default: no source is measured, so soil never rules out — the 10 live soil_health rows
 *       with source 'manual' are a testing dataset (their note says so), not laboratory tests.
 *     Missing or incomplete data never blocks: the condition is NO_DATA and is skipped.
 *     Data-quality policy (graph math, not agronomy): system_config environment_window_policy
 *       {min_coverage, max_age_days}, default {0.8, 2} — at least 80 % of the window's days present
 *       and the newest day at most 2 days old.
 *
 *     tmean_c = land_weather_state.temperature_c: on the live data (1,096 land-days with both tables) it lies between
 *       land_gdd_daily tmin_c and tmax_c on 1,095 days and averages 1.3 °C above (tmax+tmin)/2, i.e. a daily mean.
 *       Daily tmax_c / tmin_c come only from land_gdd_daily, which is current for 5 of 48 lands (2026-12-16).
 *     depletion_ratio = land_weather_state.root_depletion_mm / raw_mm (root-zone depletion over readily available
 *       water, FAO Irrigation and Drainage Paper 56 water balance; above 1 the crop is under water stress). It is
 *       the field-water signal for a "dry soil" condition: soil_health.moisture_status is empty on every live row.
 *       NOT YET TRUSTWORTHY on live data: on 2026-12-16 irrigation_events_used is 0 on every row, raw_mm/taw_mm is 0.5
 *       for every crop (FAO-56 gives 0.65 for sugarcane), and every land — flooded rice included — shows depletion
 *       above readily available water on about 99 % of days. No sourced row should use this field until irrigation
 *       reaches the water balance.
 *
 *     Tables (read-only): land_gdd_daily (tmax_c, tmin_c by obs_date), land_weather_state
 *     (temperature_c, humidity_percent, rain_24h_mm / total_rainfall_mm, wind_speed_kmh,
 *     lwd_est_hours, root_depletion_mm, raw_mm by metric_date; the latest computed_at row of a day wins),
 *     soil_health (the latest measured row of the land, else its latest row of any source).
 * ═══════════════════════════════════════════════════════════════════════════
```

## Moved 2026-12-28

Change-log entries and dated fix notes moved out of the source file, word for word, to keep the function under the deploy size limit.

```text
 * 2026-12-27 UTC — WEATHER rows: value_json.window_days may be "since_sowing" (every day from the sowing day to
 *   today) besides 1..60. It needs the crop age; without it the row is NO_DATA and is skipped. The land read covers
 *   the crop's whole life when such a row exists (environmentHistoryDays). Used for "never since sowing"
 *   contradictions such as frost. Rows with a number of days behave as before.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 167, above: `export async function withLandRegion(`

```text
/**
 * The context the applicability gate reads, with the land's region filled in when it is needed and missing.
 * Returns the caller's context unchanged when no REGION row exists, when it already carries `region`, or when
 * the land or its region is unknown (the gate then skips the REGION check, as before).
 */
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 395, above: `export function environmentHistoryDays(`

```text
/**
 * 2026-12-27 — how many past days the land read must cover for these conditions: 60 (as before), or the crop's
 * whole life so far when a row uses the "since_sowing" window.
 */
```

### Line 143, above: `const regionMemo = new Map<string, { at: number; value: Promise<string | null> }>();`

```text
// 2026-12-26 — the land's region, for REGION rows of hypothesis_conditions (allow-list of regions where a
// cause occurs). Same source the rule lane already uses for decision_rules.region_code: v_land_region.
```
