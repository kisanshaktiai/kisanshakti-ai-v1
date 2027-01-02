/**
 * 2027-01-02 — the field outlook. Water and scene cases mirror live rows read on 2 Jan 2027:
 * Khari (jowar) on 27 Dec 2026: depletion 37.00 of RAW 55.83 mm, crop use 3.43 mm/day — the account
 * really crossed RAW on 1 Jan 2027; Ananda Patil Mala · 2 (new cane) on 1 Jan: 11.93 of 17.15 mm;
 * Shinghan Mal on 1 Jan: 46.11 of 26.62 mm; and the optical passes of 24 / 29 / 31 Dec 2026, when
 * nearly every field fell on the 29th and rose again on the 31st.
 * Shinghan Mal's passes of 9 Nov – 31 Dec 2026 are its live ones too (planting date on record: 2 Dec).
 */
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { emptyDerived } from "./env-derived.ts";
import {
  canopyOutlook, dailyForecast, istDate, sincePlanting, suspectSceneDates, waterOutlook, weatherOutlook,
  type CanopyPass, type ForecastDay, type ForecastRow, type WaterOutlookInput,
} from "./field-outlook.ts";
import { et0HargreavesForDay } from "./weather/et0-hargreaves.ts";
import { forecastCellKey, recordFieldOutlooks, type FieldOutlookContext } from "./field-outlook-store.ts";

// The limits a FIELD_OUTLOOK row would carry (test values; the live values are the row's).
const P = {
  horizon_days: 5, max_extrapolation_days: 10, cold_tmin_max_c: 4, heat_tmax_min_c: 40,
  min_evidence_rank: 1, scene_min_lands: 4, scene_drop_min: 0.03, scene_share_min: 0.6,
  trend_passes: 3, trend_lookback_days: 30, canopy_change_min: 0.05,
  presence_before_days: 45, presence_after_days: 10, presence_now_passes: 3,
};
const HS = { k: 0.0023, t_offset: 17.8 };

const fr = (forecast_time: string, issued_at: string, data_source: string, tmax: number | null, tmin: number | null, extra: Partial<ForecastRow> = {}): ForecastRow => ({
  forecast_time, issued_at, data_source, temperature_max_celsius: tmax, temperature_min_celsius: tmin,
  humidity_percent: 55, rain_probability_percent: 0, rain_amount_mm: 0, wind_speed_kmh: 7, ...extra,
});
const day = (date: string, o: Partial<ForecastDay> = {}): ForecastDay => ({ date, tmax: 31.6, tmin: 18.6, rh: 55, rain_prob: 0, rain_low_mm: 0, rain_high_mm: 0, wind_kmh: 7, providers: 2, ...o });
const days = (from: string, n: number, o: Partial<ForecastDay> = {}) => Array.from({ length: n }, (_, k) => day(new Date(new Date(`${from}T00:00:00Z`).getTime() + k * 86400000).toISOString().slice(0, 10), o));
const pass = (date: string, ndvi: number, ndmi: number | null = null, evidence_rank = 3): CanopyPass => ({ date, ndvi, ndmi, evidence_rank });

Deno.test("forecast: newest issue of each provider, providers averaged, rows without temperature skipped, IST day", () => {
  const rows = [
    fr("2027-01-03T00:30:00Z", "2027-01-02T07:50:22Z", "Tomorrow.io", 31.6, 18.64),
    fr("2027-01-03T00:30:00Z", "2027-01-01T07:50:22Z", "Tomorrow.io", 18.8, 18.8), // older issue of the same day
    fr("2027-01-03T00:00:00Z", "2027-01-02T07:50:21Z", "OpenWeather", 30.69, 17.15, { rain_amount_mm: 2, rain_probability_percent: 40 }),
    fr("2027-01-03T00:00:00Z", "2027-01-02T07:50:20Z", "OpenWeather", null, null),
    fr("2027-01-02T20:00:00Z", "2027-01-02T07:50:21Z", "OpenWeather", 29, 17),   // 01:30 IST on 3 Jan: same IST day, older issue
    fr("2027-01-09T00:00:00Z", "2027-01-02T07:50:21Z", "OpenWeather", 30, 17),   // past the horizon
    fr("2027-01-02T03:00:00Z", "2027-01-02T01:00:00Z", "OpenWeather", 30, 17),   // today: not a coming day
  ];
  const d = dailyForecast(rows, "2027-01-02", 5);
  assertEquals(d.length, 1);
  assertEquals(d[0], { date: "2027-01-03", tmax: 31.1, tmin: 17.9, rh: 55, rain_prob: 40, rain_low_mm: 0, rain_high_mm: 2, wind_kmh: 7, providers: 2 });
  assertEquals(istDate("2027-01-02T19:00:00Z"), "2027-01-03");
});

Deno.test("ET0 of a forecast day comes only from the approved coefficients", () => {
  assertEquals(et0HargreavesForDay(31.6, 18.6, 16.87, "2027-01-03", null), null);
  const et0 = et0HargreavesForDay(31.6, 18.6, 16.87, "2027-01-03", HS) as number;
  assert(et0 > 3 && et0 < 5, `ET0 ${et0}`); // the account's own PM values on these days were 4.6-5.6
});

const water = (o: Partial<WaterOutlookInput>): WaterOutlookInput => ({
  todayIst: "2026-12-28", asOf: "2026-12-27", maxAgeDays: 2, depletionMm: 37, rawMm: 55.83, tawMm: 91.08,
  etcMm: 3.43, et0Mm: 3.88, infiltrationCapMm: null, days: days("2026-12-29", 5), et0ByDate: {}, maxExtrapolationDays: 10, ...o,
});

Deno.test("water: Khari on 27 Dec — the account runs out in about 5 days (it crossed on 1 Jan)", () => {
  const w = waterOutlook(water({}));
  assertEquals(w.state, "due_in_forecast");
  assertEquals(w.no_rain.days, 5);
  assertEquals(w.no_rain.date, "2027-01-02");
  assertEquals(w.crop_use_basis, "crop_use_of_latest_day"); // no ET0 for the forecast days was given
  assert(w.gaps.includes("forecast_crop_use_not_available"));
});

Deno.test("water: forecast ET0 × the account's own crop coefficient; rain moves the day later", () => {
  const ds = days("2027-01-02", 5);
  const et0ByDate = Object.fromEntries(ds.map((d) => [d.date, et0HargreavesForDay(d.tmax, d.tmin, 16.87, d.date, HS)]));
  const base = water({ todayIst: "2027-01-02", asOf: "2027-01-01", depletionMm: 11.93, rawMm: 17.15, tawMm: 22.31, etcMm: 2.03, et0Mm: 5.46, days: ds, et0ByDate });
  const dry = waterOutlook(base);
  assertEquals(dry.state, "due_in_forecast");
  assertEquals(dry.crop_use_basis, "forecast_et0_x_account_kc");
  assertEquals(dry.crop_coefficient_used, 0.37);
  assert((dry.no_rain.days as number) >= 2 && (dry.no_rain.days as number) <= 4, `days ${dry.no_rain.days}`);
  const rainy = waterOutlook({ ...base, days: ds.map((d) => ({ ...d, rain_prob: 80, rain_low_mm: 8, rain_high_mm: 12 })), infiltrationCapMm: 6 });
  assertEquals(rainy.no_rain.days, dry.no_rain.days);
  assert(rainy.with_forecast_rain.days === null || rainy.with_forecast_rain.days > (dry.no_rain.days as number));
});

Deno.test("water: already dry, stale account, past the forecast, and out of range", () => {
  assertEquals(waterOutlook(water({ depletionMm: 46.11, rawMm: 26.62, tawMm: 51.59 })).state, "due_now");
  const stale = waterOutlook(water({ asOf: "2026-12-20" }));
  assertEquals(stale.state, "not_known");
  assertEquals(stale.gaps, ["soil_water_account_stale"]);
  const later = waterOutlook(water({ depletionMm: 8.23, rawMm: 41.51, tawMm: 60.77, etcMm: 1.67, et0Mm: 5.58 }));
  assertEquals(later.state, "not_due_in_range"); // 33 mm at 1.67 mm/day is about 20 days: past 5 + 10
  const near = waterOutlook(water({ depletionMm: 30, rawMm: 55.83 }));
  assertEquals(near.state, "due_later");
  assertEquals(near.no_rain.beyond_forecast, true);
  const noLook = waterOutlook(water({ depletionMm: 30, rawMm: 55.83, maxExtrapolationDays: null }));
  assertEquals(noLook.state, "not_due_in_range");
  assert(noLook.gaps.includes("look_past_forecast_off"));
});

Deno.test("weather: facts of the coming days; cold and heat only from the limits of the row", () => {
  const ds = [day("2027-01-03", { tmin: 3.5 }), day("2027-01-04", { tmax: 41, rain_prob: 60, rain_high_mm: 12 }), day("2027-01-05")];
  const w = weatherOutlook(ds, P);
  assertEquals(w.cold_dates, ["2027-01-03"]);
  assertEquals(w.heat_dates, ["2027-01-04"]);
  assertEquals(w.tmin_lowest, { value: 3.5, date: "2027-01-03" });
  assertEquals(w.rain_chance_highest, { value: 60, date: "2027-01-04" });
  assertEquals(w.rain_total_high_mm, 12);
  const off = weatherOutlook(ds, null);
  assertEquals(off.cold_dates, null);
  assertEquals(off.heat_dates, null);
  assert(off.gaps.includes("cold_limit_not_set") && off.gaps.includes("heat_limit_not_set"));
});

// NDVI of 24, 29 and 31 Dec 2026 (v_ndvi_decision_grade, high-evidence rows).
const LIVE: Record<string, [number, number, number]> = {
  ananda1: [0.468, 0.379, 0.458], ananda: [0.464, 0.373, 0.465], kodoli: [0.393, 0.289, 0.368],
  kodoliNew: [0.223, 0.223, 0.212], mala1: [0.427, 0.363, 0.432], mala2: [0.351, 0.289, 0.336], shinghan: [0.290, 0.230, 0.253],
};
const liveMap = () => new Map(Object.entries(LIVE).map(([k, v]) => [k, [pass("2026-12-24", v[0]), pass("2026-12-29", v[1]), pass("2026-12-31", v[2])]]));

Deno.test("scene: 29 Dec — most fields fell and came back on 31 Dec — is a bad pass; a fall that stays is real", () => {
  assertEquals(suspectSceneDates(liveMap(), P), { confirmed: ["2026-12-29"], unconfirmed: [] });
  // Without the 31 Dec pass the same date is not yet decided: left out, marked unconfirmed.
  const until29 = new Map([...liveMap()].map(([k, v]) => [k, v.slice(0, 2)]));
  assertEquals(suspectSceneDates(until29, P), { confirmed: [], unconfirmed: ["2026-12-29"] });
  // The fields fall on the 29th and stay down on the 31st (ripening, harvest): a real reading, nothing left out.
  const stays = new Map([...liveMap()].map(([k, v]) => [k, [v[0], v[1], { ...v[2], ndvi: (v[1].ndvi as number) - 0.01 }]]));
  assertEquals(suspectSceneDates(stays, P), { confirmed: [], unconfirmed: [] });
  assertEquals(suspectSceneDates(liveMap(), { ...P, scene_share_min: undefined }), { confirmed: [], unconfirmed: [] }); // off without its limit
  assertEquals(suspectSceneDates(new Map([...liveMap()].slice(0, 3)), P), { confirmed: [], unconfirmed: [] }); // fewer lands than scene_min_lands
});

Deno.test("canopy: the suspect pass is left out, so Kodoli Mala's 24 → 31 Dec reads steady, not a fall", () => {
  const passes = liveMap().get("kodoli")!;
  const withBad = canopyOutlook(passes.slice(0, 2), [], "2027-01-02", P);
  assertEquals(withBad.trend, "falling"); // 0.393 → 0.289 if the 29 Dec pass is believed
  const c = canopyOutlook(passes, ["2026-12-29"], "2027-01-02", P);
  assertEquals(c.trend, "steady");
  assertEquals(c.change, -0.025);
  assertEquals(c.ignored_dates, ["2026-12-29"]);
  assertEquals(c.passes_used, 2);
  assertEquals(canopyOutlook(passes, [], "2027-01-02", null).trend, "no_basis");
  assertEquals(canopyOutlook([pass("2026-12-31", 0.4, null, 0)], [], "2027-01-02", P).gaps, ["no_clean_pass"]);
});

Deno.test("greenness since planting: Shinghan Mal has not risen above its own level at planting", () => {
  const live: [string, number][] = [["2026-11-09", 0.43], ["2026-11-11", 0.39], ["2026-11-14", 0.38], ["2026-11-24", 0.35], ["2026-12-04", 0.32],
    ["2026-12-09", 0.30], ["2026-12-21", 0.252], ["2026-12-24", 0.290], ["2026-12-29", 0.230], ["2026-12-31", 0.253]];
  const passes = live.map(([d, v]) => pass(d, v));
  const s = sincePlanting(passes, ["2026-12-29"], "2026-12-02", "2027-01-02", P);
  assertEquals(s.state, "not_risen");
  assertEquals([s.at_planting, s.at_planting_date, s.now, s.now_passes, s.rise, s.days_since_planting], [0.3, "2026-12-09", 0.253, 3, -0.047, 31]);
  // The same field with a crop that grows after planting.
  const grown = sincePlanting(passes.map((p) => (p.date > "2026-12-12" ? { ...p, ndvi: (p.ndvi as number) + 0.2 } : p)), ["2026-12-29"], "2026-12-02", "2027-01-02", P);
  assertEquals(grown.state, "risen");
  // A standing crop before planting does not count: only the lowest level around planting does.
  const oldCrop = sincePlanting([pass("2026-11-20", 0.67), ...passes.filter((p) => p.date >= "2026-12-04")], ["2026-12-29"], "2026-12-02", "2027-01-02", P);
  assertEquals([oldCrop.at_planting, oldCrop.state], [0.3, "not_risen"]);
  assertEquals(sincePlanting(passes, [], "2026-12-30", "2027-01-02", P).gaps, ["too_few_passes_after_planting"]);
  assertEquals(sincePlanting(passes.filter((p) => p.date > "2026-12-12"), [], "2026-12-02", "2027-01-02", P).gaps, ["no_pass_around_planting"]);
  assertEquals(sincePlanting(passes, [], null, "2027-01-02", P).gaps, ["planting_date_missing"]);
  assertEquals(sincePlanting(passes, [], "2026-12-02", "2027-01-02", null).gaps, ["since_planting_limits_not_set"]);
});

// ---- store ----
const sat = { verdict: 0, basis: "no_pass_pair", ndmi: null, ndmi_previous: null, ndmi_drop: null, pass_gap_days: null, surface_water_p90: null, surface_water_date: null, ndmi_recent: null, ndmi_baseline_max: null, ndmi_baseline_passes: null, ndmi_shortfall: null };
const ctx: FieldOutlookContext = {
  land_id: "L1", farmer_id: "F", tenant_id: "T", crop_code: "SUGARCANE", satellite_water: sat,
  derived: { ...emptyDerived(), as_of: "2027-01-01", root_depletion: 11.93, raw_mm: 17.15, taw_mm: 22.31, etc: 2.03, et0: 5.46 },
};
// deno-lint-ignore no-explicit-any
const methods = (fieldOutlook: any) => ({ irrigation: null, urgency: null, infiltration: null, satWater: null, depthGuide: null, fieldOutlook, fieldOutlookVersion: fieldOutlook ? "1.0" : null, et0Hargreaves: HS });

function fakeDb(tables: Record<string, unknown[]>) {
  const written: Record<string, unknown>[] = [];
  const reads: string[] = [];
  const chain = (rows: unknown[]) => {
    // deno-lint-ignore no-explicit-any
    const q: any = { select: () => q, in: () => q, eq: () => q, gte: () => q, lte: () => q, order: () => q, limit: () => q, then: (ok: (v: unknown) => unknown) => ok({ data: rows, error: null }) };
    return q;
  };
  return { written, reads, db: { from: (t: string) => { reads.push(t); return { ...chain(tables[t] ?? []), upsert: (rows: Record<string, unknown>[]) => { written.push(...rows); return Promise.resolve({ error: null }); } }; } } };
}

Deno.test("store: nothing is read or written without an approved FIELD_OUTLOOK row", async () => {
  const { db, written, reads } = fakeDb({});
  const n = await recordFieldOutlooks(db, new Date("2027-01-02T09:00:00Z"), [ctx], new Map(), new Map(), methods(null), 2);
  assertEquals([n, written.length, reads.length], [0, 0, 0]);
});

Deno.test("store: one row per land with a crop, keyed by the one-decimal weather cell", async () => {
  assertEquals(forecastCellKey(16.8749, 74.1798), "16.9,74.2");
  const forecast = ["03", "04", "05", "06", "07"].flatMap((d) => [
    { location_key: "16.9,74.2", ...fr(`2027-01-${d}T00:30:00Z`, "2027-01-02T07:50:22Z", "Tomorrow.io", 31.6, 18.6) },
  ]);
  const { db, written } = fakeDb({ weather_forecasts: forecast, crop_lifecycle_events: [{ land_id: "L1" }] });
  const info = new Map([["L1", { lat: 16.8749, lon: 74.1798, plantingDate: "2026-12-30" }]]);
  const ndvi = new Map([["L1", [{ acquisition_date: "2026-12-31", ndvi_value: "0.458", ndmi_value: "-0.016", evidence_confidence: "high" }]]]);
  const n = await recordFieldOutlooks(db, new Date("2027-01-02T09:00:00Z"), [ctx, { ...ctx, land_id: "L2", crop_code: null }], info, ndvi, methods(P), 2);
  assertEquals(n, 1);
  const row = written[0] as Record<string, any>; // deno-lint-ignore-line no-explicit-any
  assertEquals([row.land_id, row.outlook_date, row.weather_cell, row.horizon_days, row.method], ["L1", "2027-01-02", "16.9,74.2", 5, "FIELD_OUTLOOK@1.0"]);
  assertEquals(row.water_state, "due_in_forecast");
  assertEquals(row.forecast_days.length, 5);
  assertEquals(row.since_planting, "no_basis");
  assert(row.gaps.includes("soil_water_account_holds_assumed_watering"));
});
