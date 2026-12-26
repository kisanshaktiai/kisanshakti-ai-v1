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
