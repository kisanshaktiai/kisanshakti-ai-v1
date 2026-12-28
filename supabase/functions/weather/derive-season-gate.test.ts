// Run: deno test supabase/functions/weather/derive-season-gate.test.ts
// The daily derive on a land with no open crop season, and on a land with one.
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { deriveLandDaily, istDayString, type RainTruth } from "./derive-pipeline.ts";
import { REGISTRY_FALLBACK } from "./sci-methods.ts";

type Rows = Record<string, Record<string, unknown>[]>;

/** A stand-in for the database client: tables are arrays, eq() filters them, writes are recorded. */
function fakeDb(tables: Rows) {
  const writes: { table: string; op: string; payload: unknown }[] = [];
  const from = (table: string) => {
    let rows = [...(tables[table] ?? [])];
    const q: Record<string, unknown> = {};
    const pass = () => q;
    for (const m of ["select", "gte", "lte", "lt", "gt", "not", "in", "order", "limit", "neq"]) q[m] = pass;
    q.eq = (col: string, v: unknown) => { rows = rows.filter((r) => !(col in r) || r[col] === v); return q; };
    q.ilike = (col: string, v: unknown) => { rows = rows.filter((r) => !(col in r) || String(r[col]).toLowerCase() === String(v).toLowerCase()); return q; };
    q.is = (col: string, v: unknown) => { rows = rows.filter((r) => !(col in r) || r[col] === v); return q; };
    q.maybeSingle = () => Promise.resolve({ data: rows[0] ?? null, error: null });
    q.single = q.maybeSingle;
    for (const op of ["upsert", "insert", "update", "delete"]) {
      q[op] = (payload: unknown) => { writes.push({ table, op, payload }); return q; };
    }
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok);
    return q;
  };
  return { db: { from, rpc: () => Promise.resolve({ data: null, error: null }) }, writes };
}

const LAND = "11111111-1111-1111-1111-111111111111";
const day = istDayString();
const daysAgo = (n: number) => new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) - n * 86400000).toISOString().slice(0, 10);

const land = {
  id: LAND, tenant_id: "t", cell_key: "16.8,74.1", center_lat: 16.8, center_lon: 74.1,
  current_crop: "Sugarcane", // a typed name that must NOT be read
  soil_type: "loamy", stage_uuid: null, crop_stage: null, current_gdd: null, elevation_meters: 560,
  current_crop_variety_id: null, area_acres: 1,
  farmer_id: "22222222-2222-2222-2222-222222222222", water_source: "river",
};
// A complete measured day: 24 hours, no rain.
const truth: RainTruth = {
  hours: 24, rain_mm: 0, temp_hours: 24, tmax_c: 30, tmin_c: 15, tmean_c: 22.5, rh_hours: 24, rh_mean_pct: 55,
  hourly: [],
} as unknown as RainTruth;
const rainTruth = () => Promise.resolve(truth);
const base: Rows = {
  weather_current: [{ location_key: "16.8,74.1", data_source: "tomorrow_io", temperature_celsius: 24, humidity_percent: 55, wind_speed_kmh: 7, cloud_cover_percent: 10, pressure_hpa: 950, dew_point_celsius: 14, observation_time: new Date().toISOString() }],
  crops: [{ id: "c-wheat", value: "wheat" }],
  v_land_region: [{ land_id: LAND, region_code: "IN-MH" }],
  crop_water_requirement: [{ crop_code: "wheat", crop_cycle: "plant", kc_ini: 0.3, kc_mid: 1.15, kc_end: 0.33, l_ini_days: 15, l_dev_days: 25, l_mid_days: 50, l_late_days: 30, review_status: "approved_range_midpoint" }],
  crop_root_zone_parameter: [{ crop_code: "wheat", region_code: null, max_root_depth_min_m: 1.0, max_root_depth_max_m: 1.5, depletion_fraction_p: 0.55, review_status: "approved", is_active: true }],
  crop_sowing_window: [{ crop_code: "wheat", cultivation_method: "direct_seeded", region_code: "IN-MH", season: "rabi", window_class: "timely", water_regime: "any", window_event: "sowing", start_month: 1, start_day: 1, end_month: 12, end_day: 31, review_status: "approved", is_active: true }],
  water_sources: [{ value: "river", is_irrigated: true }, { value: "rainfed", is_irrigated: false }],
  land_weather_state: [{ land_id: LAND, metric_date: daysAgo(1), root_depletion_mm: 100, taw_mm: 130, raw_mm: 65, computed_at: new Date(Date.now() - 86400000).toISOString() }],
};
const log = () => {};
const statePayload = (writes: { table: string; op: string; payload: unknown }[]) =>
  writes.find((w) => w.table === "land_weather_state" && w.op === "upsert")?.payload as Record<string, unknown> | undefined;

Deno.test("no open crop season: weather and ET0 are stored, crop water and the irrigation decision are not", async () => {
  const { db, writes } = fakeDb({ ...base, land_crop_season: [] });
  const out = await deriveLandDaily(db, "run", land, REGISTRY_FALLBACK, log, rainTruth);
  const p = statePayload(writes);
  assert(p, `no state row written: ${out.reasons.join(",")}`);
  assert(out.reasons.includes("NO_ACTIVE_CROP_SEASON"));
  assert(typeof p.et0_pm === "number" && (p.et0_pm as number) > 0);
  assertEquals([p.kc_static, p.kc_ndvi_adj, p.etc_mm], [null, null, null]);
  assertEquals([p.irrigation_needed, p.irrigation_urgency], [null, null]);
  assertEquals(p.root_depletion_mm, 100); // held, not advanced
});

Deno.test("open wheat season, day 23: FAO-56 stage curve, crop depletion fraction, stressed uptake in the bucket", async () => {
  const season = { id: "s1", land_id: LAND, status: "open", merged_into_season_id: null, crop_id: "c-wheat", crop_name: "Wheat", crop_cycle: "universal", cultivation_method: "direct_seeded", sowing_date: daysAgo(23), transplant_date: null, reference_schedule_id: null };
  const { db, writes } = fakeDb({ ...base, land_crop_season: [season] });
  const out = await deriveLandDaily(db, "run", land, REGISTRY_FALLBACK, log, rainTruth);
  const p = statePayload(writes);
  assert(p, `no state row written: ${out.reasons.join(",")}`);
  assert(out.reasons.includes("KC_SOURCE:fao56:wheat:plant"), out.reasons.join(","));
  assertEquals(p.kc_static, 0.57); // 0.30 + (23-15)/25 x (1.15-0.30) = 0.572
  const et0 = p.et0_pm as number, etc = p.etc_mm as number, taw = p.taw_mm as number, raw = p.raw_mm as number;
  assert(Math.abs(etc - 0.572 * et0) < 0.02, `etc ${etc} vs ${0.572 * et0}`);
  // p = 0.55 + 0.04 (5 - ETc), so RAW is above half of TAW on a low-demand day
  const pDay = Math.min(0.8, Math.max(0.1, 0.55 + 0.04 * (5 - etc)));
  assert(Math.abs(raw - pDay * taw) < 0.05, `raw ${raw} vs ${pDay * taw}`);
  // yesterday's depletion 100 mm is past RAW: uptake is Ks x ETc, Ks = (TAW-100)/((1-p) TAW)
  const ks = 100 > pDay * taw ? Math.min(1, Math.max(0, (taw - 100) / ((1 - pDay) * taw))) : 1;
  assert(Math.abs((p.root_depletion_mm as number) - Math.min(taw, 100 + etc * ks)) < 0.05, `depletion ${p.root_depletion_mm} vs ${100 + etc * ks}`);
  assertEquals(typeof p.irrigation_needed, "boolean");
});

Deno.test("open season of a crop with no published source and no registry Kc: Kc stays null, nothing is invented", async () => {
  const season = { id: "s2", land_id: LAND, status: "open", merged_into_season_id: null, crop_id: "c-x", crop_name: "Okra", crop_cycle: "universal", cultivation_method: "direct_seeded", sowing_date: daysAgo(30), transplant_date: null, reference_schedule_id: null };
  const { db, writes } = fakeDb({ ...base, crops: [{ id: "c-x", value: "okra" }], land_crop_season: [season] });
  const out = await deriveLandDaily(db, "run", land, REGISTRY_FALLBACK, log, rainTruth);
  const p = statePayload(writes);
  assert(p, `no state row written: ${out.reasons.join(",")}`);
  assert(out.reasons.includes("KC_UNRESOLVED:okra"), out.reasons.join(","));
  assertEquals([p.kc_static, p.etc_mm], [null, null]);
});

// ---- 2026-12-24: assumed irrigation --------------------------------------------------------
const wheat = { id: "s1", land_id: LAND, status: "open", merged_into_season_id: null, crop_id: "c-wheat", crop_name: "Wheat", crop_cycle: "universal", cultivation_method: "direct_seeded", sowing_date: daysAgo(23), transplant_date: null, reference_schedule_id: null };
// Day 23 wheat roots reach about 0.64 m (FAO-56 Annex 8), so TAW is about 83 mm: 60 mm is past RAW but short of empty.
const stateAt = (mm: number) => [{ land_id: LAND, metric_date: daysAgo(1), root_depletion_mm: mm, taw_mm: 83, raw_mm: 55, computed_at: new Date(Date.now() - 86400000).toISOString() }];
const assumedWrites = (writes: { table: string; op: string; payload: unknown }[]) =>
  writes.filter((w) => w.table === "crop_lifecycle_events" && w.op === "insert").map((w) => w.payload as Record<string, unknown>);

Deno.test("irrigated land past RAW, nothing recorded: the watering is due today and an assumed refill is booked for tomorrow", async () => {
  const { db, writes } = fakeDb({ ...base, land_weather_state: stateAt(60), land_crop_season: [wheat] });
  const out = await deriveLandDaily(db, "run", land, REGISTRY_FALLBACK, log, rainTruth);
  const p = statePayload(writes)!;
  assertEquals(p.irrigation_needed, true);
  assert((p.root_depletion_mm as number) > (p.raw_mm as number));
  assertEquals([p.irrigation_events_used, p.irrigation_mm_applied], [0, 0]); // recorded irrigations only
  const booked = assumedWrites(writes);
  assertEquals(booked.length, 1);
  assertEquals(booked[0].event_type, "IRRIGATION_ASSUMED");
  const payload = booked[0].payload as Record<string, unknown>;
  assertEquals([payload.metric_date, payload.basis], [day, "fao56_refill_at_raw"]);
  assertEquals(payload.applied_depth_mm, p.root_depletion_mm);
  assert(out.reasons.includes("IRRIGATION_ASSUMED_BOOKED:fao56_refill_at_raw"), out.reasons.join(","));
});

Deno.test("the day after: yesterday's assumed refill enters the bucket once and no new one is booked", async () => {
  const events = [{ id: "e1", land_id: LAND, event_type: "IRRIGATION_ASSUMED", payload: { metric_date: daysAgo(1), applied_depth_mm: 100 }, created_at: new Date(Date.now() - 3600000).toISOString() }];
  const { db, writes } = fakeDb({ ...base, land_crop_season: [wheat], crop_lifecycle_events: events });
  const out = await deriveLandDaily(db, "run", land, REGISTRY_FALLBACK, log, rainTruth);
  const p = statePayload(writes)!;
  // 100 mm depletion - 100 mm refill + today's crop use
  assert(Math.abs((p.root_depletion_mm as number) - (p.etc_mm as number)) < 0.05, `depletion ${p.root_depletion_mm} etc ${p.etc_mm}`);
  assertEquals(p.irrigation_needed, false);
  assertEquals(assumedWrites(writes).length, 0);
  assert(out.reasons.includes("IRRIGATION_ASSUMED_APPLIED"));
});

Deno.test("a second run on the same day books nothing more and does not apply today's own booking", async () => {
  const events = [{ id: "e2", land_id: LAND, event_type: "IRRIGATION_ASSUMED", payload: { metric_date: day, applied_depth_mm: 101 }, created_at: new Date().toISOString() }];
  const { db, writes } = fakeDb({ ...base, land_weather_state: stateAt(60), land_crop_season: [wheat], crop_lifecycle_events: events });
  await deriveLandDaily(db, "run", land, REGISTRY_FALLBACK, log, rainTruth);
  const p = statePayload(writes)!;
  assert((p.root_depletion_mm as number) > 60); // still the due day
  assertEquals(assumedWrites(writes).length, 0);
});

Deno.test("rainfed land, land with no known water source, and land with no season: no irrigation is assumed", async () => {
  for (const water_source of ["rainfed", null, "something else"]) {
    const { db, writes } = fakeDb({ ...base, land_crop_season: [wheat] });
    const out = await deriveLandDaily(db, "run", { ...land, water_source }, REGISTRY_FALLBACK, log, rainTruth);
    assertEquals(assumedWrites(writes).length, 0, String(water_source));
    if (water_source !== "rainfed") assert(out.reasons.includes("WATER_REGIME_UNKNOWN_NO_ASSUMED_IRRIGATION"), out.reasons.join(","));
  }
  const { db, writes } = fakeDb({ ...base, land_crop_season: [] });
  await deriveLandDaily(db, "run", land, REGISTRY_FALLBACK, log, rainTruth);
  assertEquals(assumedWrites(writes).length, 0);
});

Deno.test("an irrigation the farmer recorded today is used, and none is assumed on top of it", async () => {
  const events = [{ id: "e3", land_id: LAND, event_type: "IRRIGATION_APPLIED", payload: { applied_depth_mm: 20 }, created_at: new Date().toISOString() }];
  const { db, writes } = fakeDb({ ...base, land_crop_season: [wheat], crop_lifecycle_events: events });
  await deriveLandDaily(db, "run", land, REGISTRY_FALLBACK, log, rainTruth);
  const p = statePayload(writes)!;
  assertEquals([p.irrigation_events_used, p.irrigation_mm_applied], [1, 20]);
  assertEquals(assumedWrites(writes).length, 0);
});

Deno.test("a field whose stored depletion is at the wilting point with no record is reset, and the event says so", async () => {
  const { db, writes } = fakeDb({ ...base, land_crop_season: [wheat] }); // stored depletion 100 mm > TAW of a 23-day crop
  await deriveLandDaily(db, "run", land, REGISTRY_FALLBACK, log, rainTruth);
  const p = statePayload(writes)!;
  assertEquals(p.root_depletion_mm, p.taw_mm);
  assertEquals((assumedWrites(writes)[0].payload as Record<string, unknown>).basis, "state_reset_no_irrigation_record");
});

// ---- 2026-12-29: the refill point follows the university's depth for the crop stage --------
Deno.test("where the university prints the stage's depth, the watering is due when the field can take up that irrigation", async () => {
  const methods = {
    ...REGISTRY_FALLBACK,
    IRRIGATION_METHOD_PARAMS: { method_id: "IRRIGATION_METHOD_PARAMS", version: "1.0", params: { efficiency: { SURFACE: 0.5, default: 0.55 } } },
    IRRIGATION_DEPTH_GUIDE_IN: { method_id: "IRRIGATION_DEPTH_GUIDE_IN", version: "1.0", params: { surface_methods: ["surface"] } },
  };
  const tables = {
    ...base, land_weather_state: stateAt(36), land_crop_season: [wheat],
    crop_stage_master: [{ id: "st", growth_stage: "tillering", crop_code: "wheat" }],
    decision_rules: [{ rule_id: "R1", crop_code: "wheat", stage_applicable: ["tillering"], region_code: "IN-MH", crop_cycle: null, cultivation_method_applicable: ["any"], irrigation_method_applicable: ["surface"], irrigation_depth_mm_min: 60, irrigation_depth_mm_max: 70, is_active: true }],
  };
  const run = async (irrigation_type: string) => {
    const { db, writes } = fakeDb(tables);
    const out = await deriveLandDaily(db, "run", { ...land, stage_uuid: "st", irrigation_type }, methods, log, rainTruth);
    return { p: statePayload(writes)!, reasons: out.reasons, booked: assumedWrites(writes).length };
  };
  const surface = await run("surface");
  assertEquals([surface.p.raw_mm, surface.p.irrigation_needed, surface.booked], [35, true, 1]); // 70 mm x 0.5
  assert(surface.reasons.includes("REFILL_POINT_UNIVERSITY_DEPTH:R1"));
  const drip = await run("drip"); // printed for surface irrigation only: FAO-56 RAW stands
  assert((drip.p.raw_mm as number) > 40);
  assertEquals([drip.p.irrigation_needed, drip.booked], [false, 0]);
});
