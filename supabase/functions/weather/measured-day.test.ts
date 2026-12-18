/**
 * Deno tests for the 2026-12-18 measured-day change (weather function).
 * Run: supabase--test_edge_functions (functions: ["weather"])
 *
 * Covers:
 *   1. summarizeMeasuredHours: rain total unchanged; Tmax / Tmin / mean and mean humidity from the same hours
 *   2. hours without a value are not counted and nothing is filled in
 *   3. resolveDailyTemps order of trust; a synthesized aggregate is never used
 *   4. an incomplete measured day (fewer than 23 hours, or no diurnal range) is not "measured"
 *   5. leaf wetness counts the measured hours with the existing LWD_RH_THRESHOLD rule
 * The numbers below are test inputs, not agronomy.
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { measuredDay, resolveDailyTemps, summarizeMeasuredHours } from "./derive-pipeline.ts";
import { estimateLeafWetnessHours } from "./agricultural-calculations.ts";

const BOUNDS = { temp: { min: -60, max: 60 }, humidity: { min: 0, max: 100 }, rain: { min: 0, max: 2000 } };
const t0 = Date.UTC(2026, 11, 17, 13, 0, 0);
const hour = (i: number, values: Record<string, unknown>) => ({ time: new Date(t0 + i * 3600_000).toISOString(), values });
// 24 hours: temperature 18..31, 6 humid night hours, 1.5 mm rain in two hours.
const day = Array.from({ length: 24 }, (_, i) => hour(i, {
  temperature: i < 12 ? 18 + i * 0.5 : 31 - (i - 12),
  humidity: i >= 8 && i < 14 ? 92 : 50,
  dewPoint: 10,
  rainAccumulation: i === 3 ? 1 : i === 4 ? 0.5 : 0,
}));

Deno.test("measured hours → rain, extremes, means", () => {
  const s = summarizeMeasuredHours(day, BOUNDS, "Tomorrow.io");
  assertEquals([s.rain_mm, s.hours, s.source], [1.5, 24, "Tomorrow.io"]);
  assertEquals([s.temp_hours, s.tmax_c, s.tmin_c], [24, 31, 18]);
  assertEquals([s.rh_hours, s.rh_mean_pct, s.hourly?.length], [24, 60.5, 24]);
  assertEquals(s.window_end, new Date(t0 + 24 * 3600_000).toISOString());
});

Deno.test("missing or out-of-bounds values are not counted, never filled in", () => {
  const rows = [...day.slice(0, 20), hour(20, { rainAccumulation: 0 }), hour(21, { temperature: 999, humidity: null, rainAccumulation: 0 }), { time: "bad", values: { temperature: 20 } }];
  const s = summarizeMeasuredHours(rows, BOUNDS, "Tomorrow.io");
  assertEquals([s.hours, s.temp_hours, s.rh_hours], [22, 20, 20]);
  assertEquals(measuredDay(s), null);
  const empty = summarizeMeasuredHours([], BOUNDS, "Tomorrow.io");
  assertEquals([empty.hours, empty.tmax_c, empty.rh_mean_pct, empty.hourly?.length], [0, null, null, 0]);
});

Deno.test("order of trust for the day's Tmax / Tmin", () => {
  const truth = summarizeMeasuredHours(day, BOUNDS, "Tomorrow.io");
  const syn = { temp_max_celsius: 33, temp_min_celsius: 12.5, temp_source: "mean_only_synthesized" };
  const obs = { temp_max_celsius: 30, temp_min_celsius: 17, temp_source: "observed" };
  const fc = { temperature_max_celsius: 29, temperature_min_celsius: 16 };
  assertEquals(resolveDailyTemps(truth, syn, fc), { tmax: 31, tmin: 18, source: "measured_hourly" });
  assertEquals(resolveDailyTemps(null, obs, fc), { tmax: 30, tmin: 17, source: "aggregate_observed" });
  assertEquals(resolveDailyTemps(null, syn, fc), { tmax: 29, tmin: 16, source: "forecast_daily" });
  assertEquals(resolveDailyTemps(null, { ...syn, temp_source: null }, fc).source, "forecast_daily");
  assertEquals(resolveDailyTemps(null, syn, null), { tmax: null, tmin: null, source: null });
});

Deno.test("an incomplete or flat measured day is not measured", () => {
  assertEquals(measuredDay(summarizeMeasuredHours(day.slice(0, 22), BOUNDS, "Tomorrow.io")), null);
  const flat = day.map((h) => ({ ...h, values: { ...h.values, temperature: 25 } }));
  assertEquals(measuredDay(summarizeMeasuredHours(flat, BOUNDS, "Tomorrow.io")), null);
  assertEquals(measuredDay(summarizeMeasuredHours(day.slice(0, 23), BOUNDS, "Tomorrow.io")) !== null, true);
});

Deno.test("leaf wetness counts the measured hours", () => {
  const s = summarizeMeasuredHours(day, BOUNDS, "Tomorrow.io");
  // 6 humid hours (rh 92) + 2 rain hours; dew point 10 is never within 2 °C of the air temperature.
  assertEquals(estimateLeafWetnessHours(s.hourly!), 8);
});
