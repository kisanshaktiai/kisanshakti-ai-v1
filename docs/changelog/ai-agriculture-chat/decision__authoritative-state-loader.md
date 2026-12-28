# Archived change log — `supabase/functions/ai-agriculture-chat/decision/authoritative-state-loader.ts`

Entries moved from the source header on 2026-12-26; no code changed.

## Entries before 2026-12-27

```text
// 2026-12-04 12:30 UTC — Weather is read by lands.cell_key from weather_observations / weather_forecasts /
//   land_weather_state (weather_current only as a fresher first read of the same cell). Removed the
//   land_id lookup that never matched, the 2-decimal key and the nearest-record search. Missing rain stays null.
// 2026-09-26 00:00 UTC — Type fix: added optional evidence/decision_grade/trend_method_mixed fields to ndvi interface (no runtime change)
// 2026-08-07 12:30 UTC — D7: additive weather.derived namespace (ET0/VPD/GDD cum/
//   LWD/spray/frost/stress/soil-water/harvest + active risk episodes) from
//   land_weather_state, land_gdd_daily and risk_episodes. Raw weather untouched.
// 2026-07-24 — P7: NDVI status bands, soil nutrient bands, and freshness

// CANONICAL INTERPRETATION ENUMS - SINGLE SOURCE OF TRUTH

// Canonical NDVI status - SSOT interpretation
```

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `interface NdviThresholds { EXCELLENT: number; GOOD: number; MODERATE: number; POOR: number }`:

```text
// 2026-08-27 — NO agronomic constants in code. Thresholds come ONLY from
// public.system_config rows (`ndvi_status_thresholds`, `soil_nutrient_thresholds`,
// `water_stress_thresholds`). When a row is missing or the cache is cold the
// interpretation is UNKNOWN (fail-closed) — never a value from this file.
```

In-code note that stood above `const FRESHNESS_THRESHOLDS = {`:

```text
// F5 (2026-07-29): NOT externalized to system_config by design.
// weather_current / weather_observations / weather_aggregates are the ONLY
// weather SSOT — a second weather config source is forbidden. These are pure
// staleness windows applied to the SSOT rows, kept in code.
```

In-code note that stood above `stage_uuid: phenologyRow?.stage_uuid ?? (land as any)?.stage_uuid ?? null,`:

```text
        // F4 (2026-07-29): phenology RPC is the stage authority; lands.stage_uuid
        // is only a persisted mirror and may lag a biological transition.
```

In-code note that stood above `cultivation_method: (`:

```text
        // F1 (2026-07-29): cultivation lane is part of the authoritative state.
```
