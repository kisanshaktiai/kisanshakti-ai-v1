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

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 1, above: `import type { AuthoritativeLandState } from './authoritative-state-loader.ts';`

```text
/**
 * ═══════════════════════════════════════════════════════════════════════════
 * WEATHER SAFETY GATE - G5: Block Spray When Weather Unsafe
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Implements Gate G5 from 8-gate architecture:
 * - Block spray recommendations when rain probability > 50%
 * - Block spray when wind speed > 15 km/h
 * - Block spray when temperature > 35°C or < 10°C
 * - NEW: Disease risk assessment for preventive spray recommendations
 * 
 * CRITICAL: Prevents farmer from wasting money on washed-away pesticides
 * 
 * VERSION: 2.1.0 - Thresholds sourced from system_config (M2 DB-SSOT).
 *
 * CHANGE LOG (newest first)
 * 2026-12-23 08:15 UTC — Change-log entries before 2026-12-01 moved to docs/changelog/ai-agriculture-chat/decision__weather-safety-gate.md; no code changed.
 */
```
