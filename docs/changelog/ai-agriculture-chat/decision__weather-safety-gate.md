# Change log before 2026-12-01 — `supabase/functions/ai-agriculture-chat/decision/weather-safety-gate.ts`

Moved out of the source file on 2026-12-23 08:15, word for word, so the deployed function stays under the size limit. Newer entries stay at the top of the source file.

```
 *   2026-09-26 21:35 UTC — Type-only fix: fallback weather_data literal now
 *     coalesces to `undefined` (not `null`) for rain_probability/wind_speed_kmh/
 *     temperature_c/humidity to match the optional-number field types; no
 *     runtime value change since both null and undefined fail the existing
 *     downstream truthy/`!== null` guards identically in practice here.
 *   2026-09-26 21:00 UTC — Type-only fixes: widened fallback weather_data
 *     object literal to include dew_point_c/recent_rainfall_mm/forecast_hours
 *     so it structurally matches the input.weather_data shape (removes union
 *     mismatch errors); added non-null assertions on rain/wind/temperature
 *     comparisons that are already runtime-guarded by explicit `!== null`
 *     checks. No behavior changes.
 *   2026-07-24 — P3: SPRAY_THRESHOLDS moved to system_config. Legacy TS map
 *     retained ONLY as cold-boot fallback for cases where the cache has not
 *     yet preloaded (systemConfigReady()===false). Values in the DB were
 *     seeded identical to the legacy map, so behavior is preserved.
```
