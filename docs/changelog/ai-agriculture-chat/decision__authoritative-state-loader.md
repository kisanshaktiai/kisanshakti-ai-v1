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

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 939, above: `evidence: ndviEvidence,`

```text
        // v3 evidence layer. MEASUREMENT (latest_value) and EVIDENCE
        // (below) are deliberately separate: rules may read the number
        // freely, but must check decision_grade before prescribing an
        // action on it. trend_method_mixed=true means the history spans
        // two extraction methods and the slope is not comparable.
```

### Line 741, above: `const dominantMethod = ndviOptical[0]?.spatial_stat_method ?? null;`

```text
    // NDVI trend over REAL optical acquisitions only (no zero-filled rows).
    // Trend across mixed extraction methods is not comparable: a v2.2
    // unweighted mean and a v3 coverage-weighted mean measure different
    // things on a small field. Prefer a single-method series.
```

### Line 719, above: `const top: any = ndviOptical[0];`

```text
      // v3 SPATIAL SUPPORT. On a 10-guntha field a Sentinel-2 statistic may
      // rest on only a few effective pixels; EPC says how many. A number
      // with EPC 2.4 is not the same evidence as the same number with EPC
      // 9.6, and a prescriptive alert must not treat them alike.
      // EPC >= 8 is the published anchor (Sitokonstantinou et al. 2020);
      // the lower bands are the pipeline's engineering rules, carried here
      // verbatim rather than re-invented.
```

### Line 608, above: `supabase`

```text
      // 4. NDVI — v2.2 (audit F-4): read the DECISION-GRADE view, never raw
      //    ndvi_data ordered by `date`. Raw ndvi_data interleaves Sentinel-1
      //    rows (ndvi_value NULL) with optical rows; ordering by date made the
      //    newest radar row hide a valid optical value and turned it into 0 in
      //    the trend. v_ndvi_decision_grade = observed, optical, quality >= 0.55,
      //    with acquisition_date / age_days / is_fresh precomputed.
```

### Line 79, above: `export type LandCellWeatherStatus = 'OK' | 'STALE' | 'UNKNOWN';`

```text
// 2026-12-04 — ONE weather read for the chat, keyed by the land's own weather
// cell (lands.cell_key — the exact key the weather function writes).
//   current  : weather_current (unexpired, same cell) when present, else the
//              newest weather_observations row of the cell (never deleted).
//   rain 24h : land_weather_state.rain_24h_mm — the only measured 24-hour
//              total. Used when present; null means "not known", never 0.
//   forecast : weather_forecasts for the cell, read on its own.
// A missing fact stays null with a reason. No rounded key, no nearest search.
```

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 737, above: `const cellWeather: LandCellWeather | null = (weatherResult as any)?.data ?? null;`

```text
    // PROCESS WEATHER DATA
    // 2026-12-04 — read by lands.cell_key from the persistent tables. Rain is
    // the measured 24-hour total or null; a missing value is never turned into 0.
```
