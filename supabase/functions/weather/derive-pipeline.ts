/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DAILY DERIVE PIPELINE + OBSERVATION SPINE DUAL-WRITE + RISK EPISODES
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * CHANGE LOG (newest first)
 * 2026-12-28 — SOIL_TEXTURE_DEFAULTS moved unchanged to soil-texture-defaults.ts, so the crop schedule reads the same table.
 * 2026-12-24 — The water balance no longer waits for the farmer to report an irrigation:
 *   A land with an open crop season and an irrigated water source (water_sources.is_irrigated) is taken to be
 *   irrigated the way FAO-56 schedules it (Ch. 8): on the day the root-zone depletion reaches the readily
 *   available water, with a net depth that refills the root zone. The day's row is unchanged (it shows the
 *   depletion and irrigation_needed = true, the day the watering is due); the assumed watering is written as a
 *   crop_lifecycle_events row of type IRRIGATION_ASSUMED and enters the next day's bucket. An irrigation the
 *   farmer records (IRRIGATION_APPLIED) is used as before, and on a day with a recorded irrigation none is
 *   assumed. Rainfed lands and lands whose water source is not known get no assumed irrigation.
 *   irrigation_events_used / irrigation_mm_applied still count recorded irrigations only.
 *   Root depth of a young crop grows from Zr min at planting to the Table 22 depth at the start of the
 *   mid-season (FAO-56 Annex 8, Eq. 8-3; registry ROOT_DEPTH_DEVELOPMENT_FAO56), so the first waterings of a
 *   crop come when a shallow root zone needs them. The water stress of a day is that of the soil after the
 *   day's irrigation (Annex 8, note 11).
 * 2026-12-23 — Crop water is calculated for a crop season, from published Kc data:
 *   (1) NO SEASON, NO CROP WATER. The crop of a land is the crop of its open land_crop_season row (built from the
 *       crop schedule). lands.current_crop, a name typed when the land was added or left by a cancelled schedule,
 *       is no longer read. A land with no open season keeps its weather, ET0, soil and risk values; Kc, ETc and the
 *       irrigation decision are null (NO_ACTIVE_CROP_SEASON) and its stored depletion is not advanced.
 *   (2) Kc OF THE DAY comes from the first published source that fits the crop, state, crop cycle, season and
 *       cultivation method, in the order of the registry row KC_REFERENCE_POLICY: an institute Kc equation, an
 *       institute weekly / 10-day table, lysimeter stage averages, then the FAO-56 stage curve. The day is counted
 *       from transplanting when the season has a transplant date, else from sowing. The season name comes from the
 *       crop's published sowing windows (the same classifySowingWindow the schedule uses). Past the last day a
 *       source was published for, its last value is held (KC_HELD_PAST_REFERENCE_PERIOD). When no source fits, the
 *       three-step KC_FAO56_TABLE12 value is used exactly as before.
 *   (3) ROOT DEPTH AND DEPLETION FRACTION come from crop_root_zone_parameter (FAO-56 Table 22) when the crop has a
 *       row; the in-file depth table and p_default remain the fallback. p is adjusted for the day's ETc
 *       (FAO-56 Ch. 8: p + 0.04 (5 - ETc), held to 0.1-0.8).
 *   (4) WATER STRESS. Past the readily available water the crop takes up less than ETc (FAO-56 Eq. 84, Ks). The
 *       bucket is charged Ks x ETc. etc_mm still stores the unstressed ETc, so its meaning is unchanged.
 *   The satellite Kc adjustment (KC_NDVI_ADJUST) is unchanged; with a published source its limits are that
 *   source's lowest and highest Kc. No land_weather_state column is added, removed or given a new meaning.
 * 2026-12-19 — IMD's 7-day forecast now enters env_observations (source IMD_API) for accuracy comparison only.
 *   The state confidence reads weather_cell_bias for the cell; IMD's rows there are left out, so IMD's score can
 *   never change a farm's confidence. No other change.
 * 2026-12-18 — The day's temperature, humidity and leaf wetness come from measured hours:
 *   (1) MEASURED DAY. The provider answer already fetched once per cell for rain (24 hourly values ending at this
 *       run) also carries each hour's air temperature, humidity and dew point. summarizeMeasuredHours() keeps them:
 *       the day's highest / lowest / mean temperature and mean humidity. Before, Tmax/Tmin came from
 *       weather_aggregates, where every row since 2026-09 is temp_source 'mean_only_synthesized' (a fixed seasonal
 *       width around the mean of a few readings — 14 °C in winter), and that invented range fed ET0, stress
 *       degree-hours, frost risk and (through accumulate_gdd_for_land) the crop's degree-days.
 *   (2) ORDER OF TRUST (resolveDailyTemps): measured hours → an aggregate row whose temp_source is 'observed' or
 *       'reanalysis' → the provider's daily forecast for the same IST day → none (the land is skipped with
 *       MISSING_TMAXMIN, as before). A 'mean_only_synthesized' aggregate is never an input.
 *   (3) The measured extremes are written back to the cell's weather_aggregates rows of the day as temp_source
 *       'observed' (once per cell per run), so the degree-day accumulator reads real values. The weather function
 *       already keeps an 'observed' range and only widens it with real readings.
 *   (4) Leaf wetness counts the measured hours (same LWD_RH_THRESHOLD rule). It used forecast rows: 3-hourly, and
 *       36 h of them, so the count was not a day's wet hours. Without measured hours it is null (LWD_NOT_MEASURED).
 *   (5) Spine: measured AIR_TEMP_MAX / AIR_TEMP_MIN / RH are written under the measuring provider's source.
 *   Providers in use: Tomorrow.io and OpenWeather only.
 * 2026-10-04 — Water balance runs on measured rain, not snapshots:
 *   (1) RAIN TRUTH. The bucket's rain was weather_aggregates.rain_mm_total,
 *       the sum of whatever "rain in the last hour" reading each weather call
 *       happened to see (1-11 calls a day). Measured on cell 16.8,74.1:
 *       June 0.0 mm, July 0.0 mm, August 3.0 mm, so every land drifted to an
 *       empty bucket. The rain now comes from a RainTruthResolver (the weather
 *       function passes one that sums the provider's 24 hourly rain amounts
 *       ending at this run). When no complete 24-hour total is available the
 *       bucket is HELD at yesterday's depletion (reason RAIN_UNVERIFIED) —
 *       unknown rain never dries a field on paper.
 *   (2) Irrigation events are counted from the previous derive's computed_at,
 *       not from 00:00 IST: an event logged after the 18:30 IST run used to
 *       fall between two days and was never counted.
 *   (3) Kc stage bucket: when the variety has no gdd_target, the position of
 *       the land's stage in its own crop_stage_master chain (phenology_index ÷
 *       the chain's highest index, same crop and cultivation method) picks
 *       ini/mid/end. Before, any stage name the regex did not know (e.g.
 *       grain_filling) stayed "mid" to harvest.
 *   (4) Spray "rain in the next 6 h" sums forecast rows whose time falls in
 *       the next 6 hours; the 6-row slice was 18 h on 3-hour provider rows.
 *   (5) SWSI rain sum reads land_weather_state.rain_24h_mm (the same rain the
 *       bucket used) instead of the snapshot aggregates.
 * 2026-08-25 18:55 UTC — P0 water-state repairs:
 *   (1) root-depletion ratchet stopped — daily IRRIGATION_APPLIED events from
 *       crop_lifecycle_events are resolved (depth → volume → pump runtime) and
 *       passed to the FAO-56 bucket; runoff = max(0, rain − infiltration_cap);
 *       DEPLETION_UNVERIFIED_CEILING guard caps water confidence at 0.3.
 *   (2) maize/generic Kc fallback removed — crop identity resolved through the
 *       SHARED DB crop resolver (_shared/crop-resolver.ts); unresolved crops
 *       yield null Kc/ETc and preserve previous depletion.
 *   (3) irrigation_needed/urgency now written ONLY from the root-zone
 *       decision (depletion > RAW); null when uncomputable.
 * 2026-08-07 11:40 UTC — Prompt 3: land daily derive (ET0 PM, LWD, Kc/ETc,
 *   TAW/RAW/depletion bucket, stress degree-hours, frost, spray, harvest
 *   window), dual-write of raw + derived values into env_observations with
 *   env_derivation_run / env_obs_lineage provenance, and hysteresis-based
 *   risk_episodes upserts.
 *
 * INVARIANTS
 * - Additive only. The `weather` endpoint response shape is untouched.
 * - Legacy land_weather_state columns keep their existing semantics; this
 *   module only fills the NEW columns (plus confidence).
 * - Never fabricate an input. Missing Tmax/Tmin, soil or NDVI produce a
 *   qc_flag / skip reason, never a substituted value.
 * - Every scientific coefficient comes from sci_method_registry (methods map).
 * - All writes are batched multi-row statements, never per-row round trips.
 */

import {
  calculateET0PenmanMonteith,
  calculateET0Hargreaves,
  calculateVPD,
  calculateDewPoint,
  estimateLeafWetnessHours,
  interpolateHourlyTemps,
  calculateStressDegreeHours,
  getHeatStressThreshold,
  calculateFrostRisk,
  calculateSprayScore,
  computeTawRaw,
  updateSoilWaterBucket,
  resolveKc,
  computeConfidence,
  calculateDiseaseRiskIndex,
  type HourlyWetnessInput,
  type MethodsMap,
} from "./agricultural-calculations.ts";
import { resolveNdviQuality, type NdviCandidateRow } from "./ndvi-resolver.ts";
import { methodParam, methodParams } from "./sci-methods.ts";
import { SOIL_TEXTURE_DEFAULTS } from "./soil-texture-defaults.ts";
import { depletionFractionForDay, rootDepthForDay, waterStressKs } from "./water-demand.ts";
import { assumedIrrigationForDay, EVENT_IRRIGATION_APPLIED, EVENT_IRRIGATION_ASSUMED } from "./assumed-irrigation.ts";
import {
  dayOfMaxRootDepth,
  kcForSeasonDay,
  kcReferencesForSeason,
  rootZoneForCrop,
  type KcPolicyTier,
  type KcReference,
  type RootZone,
} from "./water-reference.ts";
import { classifySowingWindow, type SowingWindowRow } from "./sowing-window.ts";
import { resolveCropCanonical } from "../_shared/crop-resolver.ts";
import { DEPTH_GUIDE_METHOD_ID, isSurfaceMethod, loadStageDepthRules, methodEfficiency, refillPointMm, stageDepth } from "../_shared/irrigation-depth.ts";
import {
  computeRunoffMm,
  cropUnresolvedReason,
  DEPLETION_UNVERIFIED_CONFIDENCE_CAP,
  irrigationUrgencyFromDepletion,
  isDepletionUnverifiedCeiling,
  kcUnresolvedReason,
  REASON_DEPLETION_UNVERIFIED_CEILING,
  rootZoneIrrigationDecision,
  summarizeIrrigationEvents,
  UNVERIFIED_LOOKBACK_DAYS,
} from "./water-events.ts";

// deno-lint-ignore no-explicit-any
type Sb = any;
type LogFn = (runId: string, level: "info" | "warn" | "error", event: string, data?: Record<string, unknown>) => void;

/** Measured rain for one weather cell over the 24 h that end at this run. */
export interface RainTruth {
  rain_mm: number;
  /** Hourly values the provider returned (24 = complete). */
  hours: number;
  window_start: string;
  window_end: string;
  /** Provider label, mapped to env_source_registry by providerSourceId(). */
  source: string;
  /** 2026-12-18 — the same hours' measured air temperature (°C) and humidity (%); absent when not supplied. */
  temp_hours?: number;
  tmax_c?: number | null;
  tmin_c?: number | null;
  tmean_c?: number | null;
  rh_hours?: number;
  rh_mean_pct?: number | null;
  /** One entry per hour that has a humidity value, oldest first (leaf wetness input). */
  hourly?: HourlyWetnessInput[];
}

export interface MeasuredHourBounds {
  temp: { min: number; max: number };
  humidity: { min: number; max: number };
  rain: { min: number; max: number };
}

/**
 * 2026-12-18 — one provider answer of hourly measured values → the day's rain total, temperature extremes and
 * mean, mean humidity and the hourly series for leaf wetness. Nothing is filled in: an hour without a numeric,
 * in-bounds value is not counted for that quantity, and each quantity reports how many hours it has.
 */
export function summarizeMeasuredHours(
  rows: Array<{ time?: unknown; values?: Record<string, unknown> | null }>,
  bounds: MeasuredHourBounds,
  source: string,
): RainTruth {
  const ok = (v: unknown, b: { min: number; max: number }): number | null => {
    if (v === null || v === undefined || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= b.min && n <= b.max ? n : null;
  };
  let rainMm = 0, hours = 0, first = Infinity, last = -Infinity;
  const temps: number[] = [];
  const rhs: number[] = [];
  const timed: Array<{ t: number; h: HourlyWetnessInput }> = [];
  for (const row of rows ?? []) {
    const t = new Date(String(row?.time)).getTime();
    if (!Number.isFinite(t)) continue;
    const v = row?.values ?? {};
    const rain = ok(v.rainAccumulation, bounds.rain);
    if (rain !== null) {
      rainMm += rain;
      hours++;
      first = Math.min(first, t);
      last = Math.max(last, t);
    }
    const temp = ok(v.temperature, bounds.temp);
    if (temp !== null) temps.push(temp);
    const rh = ok(v.humidity, bounds.humidity);
    if (rh !== null) {
      rhs.push(rh);
      const dew = ok(v.dewPoint, bounds.temp);
      timed.push({ t, h: {
        rh,
        ...(temp !== null ? { temp } : {}),
        ...(dew !== null ? { dew_point: dew } : {}),
        ...(rain !== null ? { rain_mm: rain } : {}),
      } });
    }
  }
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
  return {
    rain_mm: Math.round(rainMm * 100) / 100,
    hours,
    window_start: Number.isFinite(first) ? new Date(first).toISOString() : "",
    window_end: Number.isFinite(last) ? new Date(last + 3600 * 1000).toISOString() : "",
    source,
    temp_hours: temps.length,
    tmax_c: temps.length ? r1(Math.max(...temps)) : null,
    tmin_c: temps.length ? r1(Math.min(...temps)) : null,
    tmean_c: temps.length ? r1(mean(temps)) : null,
    rh_hours: rhs.length,
    rh_mean_pct: rhs.length ? r1(mean(rhs)) : null,
    hourly: timed.sort((a, b) => a.t - b.t).map((x) => x.h),
  };
}

export type DailyTempSource = "measured_hourly" | "aggregate_observed" | "forecast_daily";

/** A complete measured day: enough hours and a real diurnal range. */
export function measuredDay(truth: RainTruth | null | undefined): { tmax: number; tmin: number } | null {
  if (!truth || (truth.temp_hours ?? 0) < RAIN_TRUTH_MIN_HOURS) return null;
  const tmax = truth.tmax_c, tmin = truth.tmin_c;
  if (typeof tmax !== "number" || typeof tmin !== "number" || !(tmax > tmin)) return null;
  return { tmax, tmin };
}

/**
 * 2026-12-18 — the day's Tmax / Tmin by order of trust. A 'mean_only_synthesized' aggregate (or one with no
 * temp_source) is never used: its range is a seasonal constant, not weather.
 */
export function resolveDailyTemps(
  truth: RainTruth | null | undefined,
  agg: { temp_max_celsius?: unknown; temp_min_celsius?: unknown; temp_source?: unknown } | null | undefined,
  todayDaily: { temperature_max_celsius?: unknown; temperature_min_celsius?: unknown } | null | undefined,
): { tmax: number | null; tmin: number | null; source: DailyTempSource | null } {
  const m = measuredDay(truth);
  if (m) return { tmax: m.tmax, tmin: m.tmin, source: "measured_hourly" };
  const src = String(agg?.temp_source ?? "");
  const aMax = num(agg?.temp_max_celsius), aMin = num(agg?.temp_min_celsius);
  if ((src === "observed" || src === "reanalysis") && aMax !== null && aMin !== null) {
    return { tmax: aMax, tmin: aMin, source: "aggregate_observed" };
  }
  const fMax = num(todayDaily?.temperature_max_celsius), fMin = num(todayDaily?.temperature_min_celsius);
  if (fMax !== null && fMin !== null) return { tmax: fMax, tmin: fMin, source: "forecast_daily" };
  return { tmax: null, tmin: null, source: null };
}

/** Supplied by the caller (the weather function owns provider calls and quota). */
export type RainTruthResolver = (cellKey: string, lat: number, lon: number) => Promise<RainTruth | null>;

/** Fewest hourly values that count as a full day (one boundary hour may be missing). */
export const RAIN_TRUTH_MIN_HOURS = 23;
export const REASON_RAIN_UNVERIFIED = "RAIN_UNVERIFIED";

// ---------------------------------------------------------------------------
// CONSTANTS
// ---------------------------------------------------------------------------

/** ENGINE_DERIVED row in env_source_registry (resolved lazily, cached). */
let engineSourceId: string | null = null;
let sourceCodeMap: Record<string, string> | null = null;
let propertyBounds: Record<string, { min: number | null; max: number | null }> | null = null;

/**
 * Effective rooting depth (m) per crop. FAO-56 Table 22 (max rooting depth,
 * lower bound of the published range, which is the irrigation-planning
 * convention for smallholder fields).
 */
const ROOT_DEPTH_M: Record<string, number> = {
  rice: 0.5, wheat: 1.0, maize: 1.0, cotton: 1.2,
  soybean: 0.8, sugarcane: 1.2, chickpea: 0.8, tomato: 0.7,
};
const ROOT_DEPTH_DEFAULT_M = 0.8;

/** Stage-name fragments that mark the reproductive / flowering window. */
const SENSITIVE_STAGE_RE = /flower|anthesis|bloom|panicle|tassel|silk|pollinat|reproduct|boot|heading|grain_fill|milk|pod|boll|fruit_set/i;

const IST_OFFSET_MS = 5.5 * 3600 * 1000;

export function istDayString(d: Date = new Date()): string {
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}
/** 00:00 IST of the given IST calendar day, as an absolute instant. */
export function istDayAnchor(day: string): Date {
  return new Date(new Date(`${day}T00:00:00.000Z`).getTime() - IST_OFFSET_MS);
}

const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : (v as number);
  return Number.isFinite(n) ? n : null;
};
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r2 = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100);

/** Canonical soil code for every registry / coefficient lookup. */
export function normalizeSoilType(s: string | null | undefined): string | null {
  if (!s) return null;
  const base = String(s).toLowerCase().trim().replace(/\s+/g, "_");
  if (!base) return null;
  const MAP: Record<string, string> = {
    black_soil: "black",
    red_soil: "red",
    black_cotton_soil: "black_cotton",
  };
  return MAP[base] ?? base;
}

// ---------------------------------------------------------------------------
// REFERENCE DATA (cached per isolate)
// ---------------------------------------------------------------------------

async function loadSpineRefs(supabase: Sb) {
  if (sourceCodeMap && propertyBounds && engineSourceId) return;
  const [{ data: sources }, { data: props }] = await Promise.all([
    supabase.from("env_source_registry").select("source_id, source_code"),
    supabase.from("env_property_master").select("property_code, plausible_min, plausible_max"),
  ]);
  sourceCodeMap = {};
  for (const s of sources ?? []) sourceCodeMap[s.source_code] = s.source_id;
  engineSourceId = sourceCodeMap["ENGINE_DERIVED"] ?? null;
  propertyBounds = {};
  for (const p of props ?? []) {
    propertyBounds[p.property_code] = { min: num(p.plausible_min), max: num(p.plausible_max) };
  }
}

/** Map a runtime provider label onto an env_source_registry source_code. */
function providerSourceId(provider: string | null | undefined): string | null {
  const p = String(provider ?? "").toLowerCase();
  const code = p.includes("imd")
    ? "IMD_API"
    : p.includes("tomorrow")
    ? "TOMORROW_IO"
    : p.includes("nasa")
    ? "NASA_POWER"
    : p.includes("era5")
    ? "ERA5"
    : "OPENWEATHER";
  return sourceCodeMap?.[code] ?? null;
}

/** qc_level 1 when the value sits inside the property's plausible band. */
function qcFor(property: string, value: number): { level: number; flags: string[] } {
  const b = propertyBounds?.[property];
  if (!b) return { level: 1, flags: [] };
  if (b.min !== null && value < b.min) return { level: 0, flags: ["OUT_OF_RANGE_LOW"] };
  if (b.max !== null && value > b.max) return { level: 0, flags: ["OUT_OF_RANGE_HIGH"] };
  return { level: 1, flags: [] };
}

/**
 * Historical provider skill for the confidence model (Prompt 3 item 5):
 * skill = clamp(1 − rolling_mae / (2·sigma_ref), 0, 1) once 30+ samples exist,
 * neutral 0.7 otherwise.
 */
export function skillFromBias(
  bias: { rolling_mae: number | null; sample_n: number | null } | null | undefined,
  sigmaRef: number,
  neutral = 0.7,
): number {
  const n = num(bias?.sample_n) ?? 0;
  const mae = num(bias?.rolling_mae);
  if (n < 30 || mae === null || sigmaRef <= 0) return neutral;
  return clamp(1 - mae / (2 * sigmaRef), 0, 1);
}

export function sigmaRefFor(property: string, methods?: MethodsMap): number {
  const table = (methods?.CONFIDENCE_MODEL?.params?.sigma_ref ?? {}) as Record<string, number>;
  const direct = table[property];
  if (Number.isFinite(direct)) return direct;
  if (property.startsWith("AIR_TEMP")) return table.AIR_TEMP ?? 2;
  if (property.startsWith("WIND")) return table.WIND_2M ?? 2;
  if (property === "RH") return table.RH ?? 10;
  if (property === "RAIN") return 5;
  return 1;
}

/** Highest phenology_index per crop_code + cultivation_method chain (cached per isolate). */
const stageChainTop = new Map<string, number | null>();

/**
 * Where the land's stage sits in its own crop_stage_master chain, 0..1:
 * phenology_index ÷ the chain's highest phenology_index (same crop_code and
 * cultivation_method, active rows). Null when the stage row or its index is
 * missing. Crop-agnostic: the chain is data.
 */
async function stageChainFraction(
  supabase: Sb,
  stage: { phenology_index?: unknown; crop_code?: unknown; cultivation_method?: unknown } | null,
): Promise<number | null> {
  const idx = num(stage?.phenology_index);
  const crop = stage?.crop_code ? String(stage.crop_code) : "";
  if (idx === null || !crop) return null;
  const method = stage?.cultivation_method ? String(stage.cultivation_method) : null;
  const key = `${crop}|${method ?? ""}`;
  if (!stageChainTop.has(key)) {
    let q = supabase.from("crop_stage_master").select("phenology_index")
      .eq("crop_code", crop).eq("is_active", true).not("phenology_index", "is", null);
    q = method ? q.eq("cultivation_method", method) : q.is("cultivation_method", null);
    const { data } = await q.order("phenology_index", { ascending: false }).limit(1).maybeSingle();
    stageChainTop.set(key, num(data?.phenology_index));
  }
  const top = stageChainTop.get(key) ?? null;
  if (top === null || !(top > 0)) return null;
  return clamp(idx / top, 0, 1);
}

// ---------------------------------------------------------------------------
// CROP SEASON + PUBLISHED WATER REFERENCE
// ---------------------------------------------------------------------------

/** The open crop season of a land (land_crop_season, built from the crop schedule). */
interface OpenSeason {
  id: string;
  crop_id: string | null;
  crop_name: string | null;
  crop_cycle: string | null;
  cultivation_method: string | null;
  sowing_date: string | null;
  transplant_date: string | null;
  reference_schedule_id: string | null;
}

interface CropWaterRows {
  equations: Record<string, unknown>[];
  curves: Record<string, unknown>[];
  stageMeasured: Record<string, unknown>[];
  fao: Record<string, unknown>[];
  rootZone: Record<string, unknown>[];
  sowingWindows: SowingWindowRow[];
}

/** Published water rows per crop code, read once per run. */
const cropWaterRows = new Map<string, CropWaterRows>();
/** Depths the universities print for a crop stage, read once per run. */
let stageDepthRules: Record<string, unknown>[] | null = null;

async function loadCropWaterRows(supabase: Sb, cropCode: string): Promise<CropWaterRows> {
  const cached = cropWaterRows.get(cropCode);
  if (cached) return cached;
  const [eq, cv, sm, fao, rz, sw] = await Promise.all([
    supabase.from("crop_kc_equation").select("*").eq("crop_code", cropCode).eq("is_active", true),
    supabase.from("crop_kc_curve").select("*").eq("crop_code", cropCode).eq("is_active", true),
    supabase.from("crop_kc_stage_measured").select("*").eq("crop_code", cropCode).eq("is_active", true),
    supabase.from("crop_water_requirement").select("*").eq("crop_code", cropCode),
    supabase.from("crop_root_zone_parameter").select("*").eq("crop_code", cropCode).eq("is_active", true),
    supabase.from("crop_sowing_window")
      .select("id, cultivation_method, region_code, season, window_class, water_regime, window_event, start_month, start_day, end_month, end_day")
      .ilike("crop_code", cropCode).eq("review_status", "approved").eq("is_active", true),
  ]);
  const rows: CropWaterRows = {
    equations: (eq?.data ?? []) as Record<string, unknown>[],
    curves: (cv?.data ?? []) as Record<string, unknown>[],
    stageMeasured: (sm?.data ?? []) as Record<string, unknown>[],
    fao: (fao?.data ?? []) as Record<string, unknown>[],
    rootZone: (rz?.data ?? []) as Record<string, unknown>[],
    sowingWindows: (sw?.data ?? []) as SowingWindowRow[],
  };
  cropWaterRows.set(cropCode, rows);
  return rows;
}

/** Whole days from one ISO date (YYYY-MM-DD) to another. */
export function daysBetweenIso(fromIso: string, toIso: string): number | null {
  const a = /^(\d{4})-(\d{2})-(\d{2})/.exec(fromIso), b = /^(\d{4})-(\d{2})-(\d{2})/.exec(toIso);
  if (!a || !b) return null;
  const ms = Date.UTC(+b[1], +b[2] - 1, +b[3]) - Date.UTC(+a[1], +a[2] - 1, +a[3]);
  return Math.round(ms / 86400000);
}

/** KC_NDVI_ADJUST@1.0 applied to a published Kc: same equation, limits are the source's own lowest and highest Kc. */
export function ndviAdjustedKc(kcStatic: number, ndviRel: number, lo: number, hi: number, methods?: MethodsMap): number {
  const a = methodParam(methods, "KC_NDVI_ADJUST", "a", 0.3);
  const b = methodParam(methods, "KC_NDVI_ADJUST", "b", 1.2);
  const rel = Math.min(1, Math.max(0, ndviRel));
  return Math.min(hi, Math.max(lo, kcStatic * (a + b * rel)));
}

// ---------------------------------------------------------------------------
// PER-LAND INPUT BUNDLE
// ---------------------------------------------------------------------------

interface LandRow {
  id: string; tenant_id: string; cell_key: string;
  center_lat: number | string | null; center_lon: number | string | null;
  current_crop: string | null; soil_type: string | null;
  stage_uuid: string | null; crop_stage: string | null;
  current_gdd: number | string | null; elevation_meters: number | string | null;
  current_crop_variety_id: string | null;
  area_acres: number | string | null;
  /** 2026-12-24: owner and water source, for the assumed-irrigation event. */
  farmer_id?: string | null;
  water_source?: string | null;
  irrigation_type?: string | null;
}

interface DeriveOutcome {
  land_id: string;
  status: "derived" | "skipped";
  reasons: string[];
  raw_obs: number;
  derived_obs: number;
  runs: number;
  lineage: number;
  episodes: number;
}

/**
 * Derive one land's daily agronomic state and dual-write it to the spine.
 */
export async function deriveLandDaily(
  supabase: Sb,
  runId: string,
  land: LandRow,
  methods: MethodsMap,
  log: LogFn,
  rainTruth?: RainTruthResolver,
): Promise<DeriveOutcome> {
  const out: DeriveOutcome = {
    land_id: land.id, status: "skipped", reasons: [],
    raw_obs: 0, derived_obs: 0, runs: 0, lineage: 0, episodes: 0,
  };
  await loadSpineRefs(supabase);

  const day = istDayString();
  const anchor = istDayAnchor(day);
  const nowIso = new Date().toISOString();
  const cell = land.cell_key;
  const lat = num(land.center_lat);
  const lon = num(land.center_lon);
  // P0-2B: canonical crop identity through the SHARED DB crop resolver
  // (crops SSOT + multilingual labels + crop_synonyms) — the same resolver
  // ai-smart-schedule uses. No hardcoded translations, no "generic" crop
  // fallback for Kc/ETc. `cropKey` below only feeds the pre-existing
  // non-authoritative lookups (root depth, heat threshold, N demand) whose
  // behaviour is unchanged.
  // 2026-12-23: the crop is the crop of the land's open season. No open season
  // -> no crop: Kc, ETc and the irrigation decision stay null for this land.
  const seasonRes = await supabase.from("land_crop_season")
    .select("id, crop_id, crop_name, crop_cycle, cultivation_method, sowing_date, transplant_date, reference_schedule_id")
    .eq("land_id", land.id).eq("status", "open").is("merged_into_season_id", null)
    .order("sowing_date", { ascending: false }).limit(1).maybeSingle();
  if (seasonRes?.error) log(runId, "warn", "crop_season_read_failed", { land_id: land.id, error: seasonRes.error.message });
  const season = (seasonRes?.data ?? null) as OpenSeason | null;
  let crop: string | null = null;
  if (season === null) {
    out.reasons.push(seasonRes?.error ? "CROP_SEASON_READ_FAILED" : "NO_ACTIVE_CROP_SEASON");
  } else {
    if (season.crop_id) {
      const { data: cropRow } = await supabase.from("crops").select("value").eq("id", season.crop_id).maybeSingle();
      crop = cropRow?.value ? String(cropRow.value) : null;
    }
    if (!crop) {
      const rawCropLabel = String(season.crop_name ?? "").trim();
      const cropMatch = rawCropLabel ? await resolveCropCanonical(supabase, rawCropLabel) : null;
      crop = cropMatch?.code ?? null;
      if (!crop) out.reasons.push(cropUnresolvedReason(rawCropLabel));
    }
  }
  const cropKey = crop ?? "generic";

  // ---- 1. FUSED DAILY INPUTS ----------------------------------------------
  const [aggRes, fcRes, soilRes, ndviRes, prevRes, curRes, stageRes, irrigRes] = await Promise.all([
    supabase.from("weather_aggregates").select("*")
      .eq("location_key", cell).eq("aggregate_date", day).is("land_id", null).maybeSingle(),
    supabase.from("weather_forecasts").select("*")
      .eq("location_key", cell)
      .gte("forecast_time", new Date(Date.now() - 36 * 3600 * 1000).toISOString())
      .order("forecast_time", { ascending: true }).limit(400),
    supabase.from("soil_health").select("sand_percent, clay_percent, organic_carbon, sand_std, clay_std")
      .eq("land_id", land.id).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("ndvi_data")
      .select("ndvi_value, mean_ndvi, median_ndvi, date, quality_score, valid_fraction, is_interpolated, rvi_value")
      .eq("land_id", land.id).order("date", { ascending: false }).limit(8),
    supabase.from("land_weather_state").select("metric_date, root_depletion_mm, taw_mm, disease_risk_score, heat_stress_dh, frost_risk_score, raw_mm, computed_at")
      .eq("land_id", land.id).lt("metric_date", day)
      .order("metric_date", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("weather_current").select("data_source, temperature_celsius, humidity_percent, wind_speed_kmh, cloud_cover_percent, pressure_hpa, dew_point_celsius, observation_time")
      .eq("location_key", cell).order("observation_time", { ascending: false }).limit(1).maybeSingle(),
    land.stage_uuid
      ? supabase.from("crop_stage_master").select("growth_stage, stage_code, phenology_index, gdd_min, gdd_max, crop_code, cultivation_method")
        .eq("id", land.stage_uuid).maybeSingle()
      : Promise.resolve({ data: null }),
    // P0-1A/1E: irrigation events — today's for the water bucket, the whole
    // previous-21-day window for the unverified-ceiling guard.
    supabase.from("crop_lifecycle_events").select("id, event_type, payload, created_at")
      .eq("land_id", land.id).in("event_type", [EVENT_IRRIGATION_APPLIED, EVENT_IRRIGATION_ASSUMED])
      .gte("created_at", new Date(anchor.getTime() - UNVERIFIED_LOOKBACK_DAYS * 86400000).toISOString())
      .lte("created_at", nowIso),
  ]);

  const agg = aggRes?.data ?? null;
  const forecasts = (fcRes?.data ?? []) as Array<Record<string, unknown>>;
  const soil = soilRes?.data ?? null;
  const ndviRows = (ndviRes?.data ?? []) as NdviCandidateRow[];
  const prev = prevRes?.data ?? null;
  const cur = curRes?.data ?? null;
  const stage = stageRes?.data ?? null;

  // ---- P0-1B: resolve today's irrigation events to an applied depth -------
  // Priority per event: applied_depth_mm → volume_litres ÷ area → pump
  // runtime × discharge ÷ area. Events with missing area/discharge are
  // SKIPPED with an explicit reason — never estimated.
  // 2026-10-04: the window starts where the previous derive stopped (its
  // computed_at), so an event logged after that run is counted exactly once.
  const allIrrEvents = (irrigRes?.data ?? []) as Array<{ id: string; event_type?: string; payload: unknown; created_at: string }>;
  // Recorded irrigations only: the farmer's own reports (and a tap on an irrigation alert).
  const irrEvents = allIrrEvents.filter((e) => (e.event_type ?? EVENT_IRRIGATION_APPLIED) === EVENT_IRRIGATION_APPLIED);
  // 2026-12-24: assumed irrigations are matched by the day they were booked for, never by clock time.
  const assumedEvents = allIrrEvents
    .filter((e) => e.event_type === EVENT_IRRIGATION_ASSUMED)
    .map((e) => (e.payload ?? {}) as Record<string, unknown>);
  const assumedForPrevDay = prev?.metric_date
    ? assumedEvents.filter((p) => String(p.metric_date ?? "") === String(prev.metric_date).slice(0, 10))
    : [];
  const assumedCarryMm = assumedForPrevDay.reduce((m, p) => Math.max(m, num(p.applied_depth_mm) ?? 0), 0);
  const assumedBookedToday = assumedEvents.some((p) => String(p.metric_date ?? "") === day);
  const prevComputedMs = prev?.computed_at ? new Date(String(prev.computed_at)).getTime() : NaN;
  const irrigSinceMs = Number.isFinite(prevComputedMs) ? prevComputedMs : anchor.getTime();
  const todayIrrigPayloads = irrEvents
    .filter((e) => new Date(String(e.created_at)).getTime() > irrigSinceMs)
    .map((e) => e.payload);
  const hadIrrigationLast21d = irrEvents.length > 0;
  const areaAcres = num(land.area_acres);
  const applicationEfficiency = methodEfficiency(methodParams(methods, "IRRIGATION_METHOD_PARAMS"), land.irrigation_type ?? null);
  const irrig = summarizeIrrigationEvents(todayIrrigPayloads, areaAcres, applicationEfficiency);
  out.reasons.push(...irrig.reasons);
  // The bucket takes the recorded depth plus the watering assumed at the end of the previous day.
  const irrigationMm = irrig.irrigationMm + assumedCarryMm;
  if (assumedCarryMm > 0) out.reasons.push("IRRIGATION_ASSUMED_APPLIED");

  // Newest issue per forecast slot (weather_forecasts is append-only).
  const bySlot = new Map<string, Record<string, unknown>>();
  for (const f of forecasts) {
    const slot = `${f.forecast_type}:${new Date(String(f.forecast_time)).toISOString()}`;
    const prevF = bySlot.get(slot);
    const issued = (v: unknown) => new Date(String(v ?? 0)).getTime();
    if (!prevF || issued(f.issued_at) > issued(prevF.issued_at)) bySlot.set(slot, f);
  }
  const slots = [...bySlot.values()].sort(
    (a, b) => new Date(String(a.forecast_time)).getTime() - new Date(String(b.forecast_time)).getTime(),
  );
  const hourlyRows = slots.filter((f) => f.forecast_type === "hourly");
  const dailyRows = slots.filter((f) => f.forecast_type === "daily");

  const todayDaily = dailyRows.find((d) => istDayString(new Date(String(d.forecast_time))) === day) ?? null;

  // 2026-10-04: the water balance uses only a complete measured 24-hour total
  // (RainTruth). 2026-12-18: the same answer carries the measured hours' air
  // temperature and humidity, so it is read before Tmax/Tmin are chosen.
  let truth: RainTruth | null = null;
  if (rainTruth && lat !== null && lon !== null) {
    try {
      truth = await rainTruth(cell, lat, lon);
    } catch (e) {
      log(runId, "warn", "rain_truth_failed", { land_id: land.id, cell, error: String(e) });
    }
  }
  // Tmax/Tmin by order of trust (resolveDailyTemps): measured hours, an observed
  // aggregate, the forecast for the same IST day. Never a synthesized range.
  const temps = resolveDailyTemps(truth, agg, todayDaily);
  const tmax = temps.tmax;
  const tmin = temps.tmin;
  if (temps.source && temps.source !== "measured_hourly") out.reasons.push(`TEMP_${temps.source.toUpperCase()}`);
  const rhMeasured = truth && (truth.rh_hours ?? 0) >= RAIN_TRUTH_MIN_HOURS ? num(truth.rh_mean_pct) : null;
  const rhMean = rhMeasured ?? num(agg?.humidity_avg_percent) ?? num(todayDaily?.humidity_percent) ?? num(cur?.humidity_percent);
  const windKmh = num(agg?.wind_speed_avg_kmh) ?? num(todayDaily?.wind_speed_kmh);
  const curWindKmh = num(cur?.wind_speed_kmh);
  const wind10 = windKmh !== null ? windKmh / 3.6 : (curWindKmh !== null ? curWindKmh / 3.6 : null);
  const rain = num(agg?.rain_mm_total) ?? num(todayDaily?.rain_amount_mm) ?? 0;
  // `rain` above is the snapshot sum and stays in its old uses only when no
  // measured total exists (disease index, spine raw RAIN).
  const rainMeasured: number | null = truth && truth.hours >= RAIN_TRUTH_MIN_HOURS ? truth.rain_mm : null;
  if (rainMeasured === null) out.reasons.push(REASON_RAIN_UNVERIFIED);
  const cloud = num(todayDaily?.cloud_cover_percent) ?? num(cur?.cloud_cover_percent);
  const tempNow = num(cur?.temperature_celsius) ?? (tmax !== null && tmin !== null ? (tmax + tmin) / 2 : null);
  const elevation = num(land.elevation_meters) ?? undefined;
  const providerSrc = providerSourceId((cur?.data_source ?? todayDaily?.data_source) as string);

  if (tmax === null || tmin === null) {
    out.reasons.push("MISSING_TMAXMIN");
    log(runId, "info", "derive_skipped", { land_id: land.id, reason: "MISSING_TMAXMIN" });
    return out;
  }
  if (lat === null) {
    out.reasons.push("MISSING_LATITUDE");
    return out;
  }

  const dayOfYear = Math.floor(
    (anchor.getTime() - Date.UTC(new Date(anchor).getUTCFullYear(), 0, 0)) / 86400000,
  );

  // ---- hourly series (LWD) --------------------------------------------------
  // 2026-12-18: the measured hours of the last 24 h (no `dt`, so every hour of
  // the window is counted). Forecast rows are no longer counted as wet hours.
  const wetness: HourlyWetnessInput[] = truth?.hourly && truth.hourly.length >= RAIN_TRUTH_MIN_HOURS
    ? truth.hourly
    : [];
  if (!wetness.length) out.reasons.push("LWD_NOT_MEASURED");

  // ---- (a) ET0 -------------------------------------------------------------
  const pm = calculateET0PenmanMonteith({
    tmax_c: tmax, tmin_c: tmin, latitude: lat, day_of_year: dayOfYear,
    rh_mean_pct: rhMean ?? undefined,
    wind_10m_ms: wind10 ?? undefined,
    cloud_cover_pct: cloud ?? undefined,
    elevation_m: elevation,
  }, methods);
  const hargreaves = calculateET0Hargreaves(tmax, tmin, lat, dayOfYear, methods);
  const et0 = pm.et0 ?? hargreaves;
  const et0Method = pm.et0 !== null ? pm.method : "ET0_HARGREAVES@1.0";
  if (pm.et0 === null) out.reasons.push(...pm.qc_flags.map((f) => `PM_${f}`));

  // ---- (b) VPD -------------------------------------------------------------
  const vpd = tempNow !== null && rhMean !== null ? calculateVPD(tempNow, rhMean, methods) : null;
  const dewPoint = num(cur?.dew_point_celsius)
    ?? (tempNow !== null && rhMean !== null ? calculateDewPoint(tempNow, rhMean) : null);

  // ---- (c) leaf wetness ----------------------------------------------------
  const lwd = wetness.length ? estimateLeafWetnessHours(wetness, methods) : null;

  // ---- stage bucket / sensitivity -----------------------------------------
  const { data: variety } = land.current_crop_variety_id
    ? await supabase.from("variety_phenology_profile").select("gdd_target")
      .eq("variety_id", land.current_crop_variety_id).not("gdd_target", "is", null)
      .order("gdd_target", { ascending: false }).limit(1).maybeSingle()
    : { data: null };
  const gddTarget = num(variety?.gdd_target);
  const cumGdd = num(land.current_gdd);
  const gddFrac = gddTarget && cumGdd !== null ? clamp(cumGdd / gddTarget, 0, 1) : null;
  const stageName = String(stage?.growth_stage ?? land.crop_stage ?? "");
  // 2026-10-04: no gdd_target → the stage's position in its own chain.
  const stageFrac = gddFrac === null ? await stageChainFraction(supabase, stage) : null;
  const seasonFrac = gddFrac ?? stageFrac;
  const stageBucket: "ini" | "mid" | "end" = seasonFrac !== null
    ? (seasonFrac < 0.25 ? "ini" : seasonFrac < 0.75 ? "mid" : "end")
    : /germin|nursery|seedl|emerg|establish|sow|transplant/i.test(stageName)
    ? "ini"
    : /matur|ripen|harvest|senesc|dry/i.test(stageName)
    ? "end"
    : "mid";
  const isSensitiveStage = SENSITIVE_STAGE_RE.test(stageName);

  // ---- (d) Kc / ETc --------------------------------------------------------
  // NDVI_QUALITY_RESOLVER@1.0: quality-gated selection (skips cloud-null and
  // stale scenes; interpolation and age reduce confidence). Replaces the
  // naive latest-row read that died on monsoon null scenes.
  const ndviPick = resolveNdviQuality(ndviRows, methods);
  const ndviRel = ndviPick?.ndviRel ?? null;
  if (ndviPick === null) {
    out.reasons.push("NO_NDVI");
  } else if (ndviPick.mode === "SAR_PENDING") {
    // Governance gate falls out of the loader: sci-methods loads ONLY approved
    // rows, so KC_SAR_RVI_FALLBACK is absent from `methods` until an
    // agronomist approves it. Until then: optical-unavailable, Kc stays static.
    out.reasons.push("NDVI_UNAVAILABLE_OPTICAL");
  }
  // P0-2A/2C: resolveKc has NO maize/generic fallback. Unresolvable canonical
  // crop, or a crop with no approved Kc registry row, yields null — ETc is
  // then null and the root-water state is NOT advanced on a fabricated ETc.
  // 2026-12-23: published Kc of the day for the season, when a source fits it.
  let rootZone: RootZone | null = null;
  let rootDepthDeveloping: number | null = null;
  let kcReference: KcReference | null = null;
  let kc: { kcStatic: number; kcAdjusted: number } | null = null;
  let printedDepth: ReturnType<typeof stageDepth> = null;
  if (crop !== null && season !== null) {
    const waterRows = await loadCropWaterRows(supabase, crop);
    const policy = methodParams(methods, "KC_REFERENCE_POLICY");
    const { data: region } = await supabase.from("v_land_region").select("region_code").eq("land_id", land.id).maybeSingle();
    const regionCode = region?.region_code ? String(region.region_code) : null;
    // An empty answer is read again for the next land: one failed read must not hide the depths for the run.
    if (!stageDepthRules?.length) stageDepthRules = await loadStageDepthRules(supabase);
    printedDepth = stageDepth(stageDepthRules, {
      cropCode: crop, regionCode, growthStage: stage?.growth_stage ? String(stage.growth_stage) : null,
      cropCycle: season.crop_cycle, cultivationMethod: season.cultivation_method, irrigationType: land.irrigation_type ?? null,
    });
    const { data: sched } = season.reference_schedule_id
      ? await supabase.from("crop_schedules").select("total_duration_days").eq("id", season.reference_schedule_id).maybeSingle()
      : { data: null };
    const kcPolicy = { tiers: (policy.tiers ?? []) as KcPolicyTier[], singleCycleValues: (policy.single_cycle_values ?? []) as string[] };
    const window = classifySowingWindow(waterRows.sowingWindows, {
      regionCode, waterRegime: null, sowingDate: season.sowing_date, transplantDate: season.transplant_date,
      methodCodes: season.cultivation_method ? [season.cultivation_method] : [],
    });
    if (!window.season) out.reasons.push("CROP_SEASON_NAME_UNDECIDED");
    rootZone = rootZoneForCrop(crop, regionCode, waterRows.rootZone, (policy.root_zone_statuses ?? []) as string[]);
    const seasonCtx = {
      cropCode: crop, regionCode, cropCycle: season.crop_cycle, season: window.season,
      cultivationMethod: season.cultivation_method, totalDays: num(sched?.total_duration_days),
    };
    const references = kcReferencesForSeason(
      seasonCtx,
      { equations: waterRows.equations, curves: waterRows.curves, stageMeasured: waterRows.stageMeasured, fao: waterRows.fao },
      kcPolicy,
    );
    const plantedOn = season.transplant_date ?? season.sowing_date;
    const dayAfterPlanting = plantedOn ? daysBetweenIso(plantedOn, day) : null;
    // 2026-12-24: a young crop draws from a shallow root zone (FAO-56 Annex 8, Eq. 8-3). A crop that
    // regrows on established roots has its full depth from the first day.
    if (rootZone && dayAfterPlanting !== null && dayAfterPlanting >= 0) {
      const rootDev = methodParams(methods, "ROOT_DEPTH_DEVELOPMENT_FAO56");
      const established = ((rootDev.established_root_cycles ?? []) as string[])
        .map((c) => String(c).toLowerCase()).includes(String(season.crop_cycle ?? "").toLowerCase());
      const zrMin = num(rootDev.zr_min_m);
      const maxDay = dayOfMaxRootDepth(seasonCtx, waterRows.fao, references, kcPolicy);
      if (!established && zrMin !== null && maxDay !== null) {
        rootDepthDeveloping = rootDepthForDay(zrMin, rootZone.rootDepthM, dayAfterPlanting, maxDay);
      } else if (!established) {
        out.reasons.push("ROOT_DEPTH_DEVELOPMENT_UNKNOWN_USING_MAX");
      }
    }
    const kcDay = dayAfterPlanting !== null ? kcForSeasonDay(references, dayAfterPlanting) : null;
    if (kcDay) {
      kcReference = kcDay.reference;
      const kcStatic = Math.round(kcDay.kc * 1000) / 1000;
      const kcAdjusted = ndviRel !== null && Number.isFinite(ndviRel)
        ? Math.round(ndviAdjustedKc(kcStatic, ndviRel, kcReference.kcMin, kcReference.kcMax, methods) * 1000) / 1000
        : kcStatic;
      kc = { kcStatic, kcAdjusted };
      out.reasons.push(`KC_SOURCE:${kcReference.code}`);
      if (kcDay.heldPastPeriod) out.reasons.push("KC_HELD_PAST_REFERENCE_PERIOD");
    } else {
      // No published source fits this season: the three-step registry value, as before.
      kc = resolveKc(crop, stageBucket, ndviRel, methods);
      if (kc !== null) out.reasons.push("KC_SOURCE:KC_FAO56_TABLE12");
    }
  }
  if (crop !== null && kc === null) out.reasons.push(kcUnresolvedReason(crop));
  const kcUsed = kc === null ? null : (ndviRel === null ? kc.kcStatic : kc.kcAdjusted);
  const etc = et0 !== null && kcUsed !== null ? kcUsed * et0 : null;

  // ---- (e) soil water bucket ----------------------------------------------
  let sandFrac = num(soil?.sand_percent) !== null ? (num(soil!.sand_percent) as number) / 100 : null;
  let clayFrac = num(soil?.clay_percent) !== null ? (num(soil!.clay_percent) as number) / 100 : null;
  let omPct = num(soil?.organic_carbon) !== null ? (num(soil!.organic_carbon) as number) * 1.724 : undefined;
  let tawMethod: string | null = sandFrac !== null && clayFrac !== null ? "saxton_rawls" : null;
  if (sandFrac === null || clayFrac === null) {
    const t = SOIL_TEXTURE_DEFAULTS[String(land.soil_type ?? "").toLowerCase()];
    if (t) {
      sandFrac = t.sand; clayFrac = t.clay; omPct = omPct ?? t.om;
      tawMethod = "soil_type_fallback";
      out.reasons.push("SOIL_TEXTURE_FROM_CLASS_DEFAULT");
    } else {
      out.reasons.push("NO_SOIL_TEXTURE");
    }
  }
  const rootDepth = rootDepthDeveloping ?? rootZone?.rootDepthM ?? ROOT_DEPTH_M[cropKey] ?? ROOT_DEPTH_DEFAULT_M;
  const tawBase = sandFrac !== null && clayFrac !== null
    ? computeTawRaw({ sandFrac, clayFrac, omPct }, rootDepth, methods)
    : null;
  // 2026-12-23: the crop's own depletion fraction (FAO-56 Table 22), adjusted for the day's ETc.
  // Without a root-zone row the registry p_default inside computeTawRaw stands, as before.
  const depletionFraction = tawBase && tawBase.taw_mm > 0
    ? (rootZone
      ? (etc !== null ? depletionFractionForDay(rootZone.depletionFractionP, etc) : rootZone.depletionFractionP)
      : tawBase.raw_mm / tawBase.taw_mm)
    : null;
  const tawRaw = tawBase
    ? (rootZone && depletionFraction !== null ? { ...tawBase, raw_mm: depletionFraction * tawBase.taw_mm } : tawBase)
    : null;
  // 2026-12-29: the depletion at which the next irrigation is due. It is RAW, except where the university
  // prints the depth of one irrigation for the crop's stage: then the field is due when it can take up
  // what that irrigation delivers, so the day and the amount agree. The stress coefficient, SWSI and
  // the stress episode keep the FAO-56 RAW.
  const refillPoint = tawRaw
    ? refillPointMm(tawRaw.raw_mm, printedDepth, applicationEfficiency,
      isSurfaceMethod(methodParams(methods, DEPTH_GUIDE_METHOD_ID), land.irrigation_type ?? null))
    : null;
  if (tawRaw && printedDepth && refillPoint !== null && refillPoint < tawRaw.raw_mm) out.reasons.push(`REFILL_POINT_UNIVERSITY_DEPTH:${printedDepth.ruleId}`);
  // u_std(TAW) by symmetric perturbation through the pedotransfer, using the
  // SoilGrids per-land spread columns when measured fractions are present
  // (GUM finite-difference pattern, as in Prompt 2).
  let uStdTaw: number | null = null;
  const sandStd = num(soil?.sand_std);
  const clayStd = num(soil?.clay_std);
  if (tawRaw && tawMethod === "saxton_rawls" && (sandStd !== null || clayStd !== null)) {
    const dSand = (sandStd ?? 0) / 100, dClay = (clayStd ?? 0) / 100;
    const hi = computeTawRaw({ sandFrac: clamp(sandFrac! + dSand, 0, 1), clayFrac: clamp(clayFrac! + dClay, 0, 1), omPct }, rootDepth, methods);
    const lo = computeTawRaw({ sandFrac: clamp(sandFrac! - dSand, 0, 1), clayFrac: clamp(clayFrac! - dClay, 0, 1), omPct }, rootDepth, methods);
    uStdTaw = Math.abs(hi.taw_mm - lo.taw_mm) / 2;
  }

  // ---- P0-1D: runoff from the persisted infiltration capacity --------------
  // runoff = max(0, rain − infiltration_cap). Null capacity → 0 + reason;
  // the capacity is never invented. (soilKey/infiltrationCap are also reused
  // by the SWSI / rain_24h block below.)
  const soilKey = normalizeSoilType(land.soil_type);
  const infilCaps = (methods.SOIL_INFILTRATION_CAPS?.params?.max_single_application_mm ?? {}) as Record<string, number>;
  const infiltrationCap = num(infilCaps[soilKey ?? ""] ?? infilCaps.default);
  const runoff = computeRunoffMm(rainMeasured ?? 0, infiltrationCap);
  if (runoff.reason) out.reasons.push(runoff.reason);

  let depletion: number | null = null;
  if (tawRaw) {
    if (kc === null) {
      // P0-2C: unresolved crop/Kc → never advance the root-water state on a
      // fabricated ETc. Preserve the previous depletion as-is.
      depletion = num(prev?.root_depletion_mm);
    } else if (rainMeasured === null) {
      // 2026-10-04: rain unknown → hold the bucket. Only a recorded irrigation
      // (a known input) moves it; crop use is not charged against a day whose
      // rain we cannot see.
      const held = num(prev?.root_depletion_mm);
      depletion = held === null ? null : clamp(held - irrigationMm, 0, tawRaw.taw_mm);
    } else {
      const prevDepletion = num(prev?.root_depletion_mm) ?? 0.5 * tawRaw.raw_mm;
      // P0-1B/1D: real irrigation depth + modelled runoff (no more zeros).
      // 2026-12-23: past the readily available water the crop takes up Ks x ETc (FAO-56 Eq. 84).
      // 2026-12-24: the stress is that of the soil after the day's irrigation, so a field watered today is not charged as dry.
      const ks = depletionFraction !== null
        ? waterStressKs(Math.max(0, prevDepletion - irrigationMm), tawRaw.taw_mm, depletionFraction) : 1;
      const bucket = updateSoilWaterBucket(prevDepletion, {
        etcMm: (etc ?? 0) * ks, rainMm: rainMeasured, irrigationMm, runoffMm: runoff.runoffMm,
      }, methods);
      depletion = clamp(bucket.depletionMm, 0, tawRaw.taw_mm);
    }
  }

  // ---- P0-1E: saturation / unverified-state guard --------------------------
  // Depletion pinned at the ceiling with no irrigation evidence in 21 days
  // means the bucket may have ratcheted without ground truth. QC/confidence
  // signal only — the numeric depletion is still persisted, never nulled.
  let waterConfidenceCap: number | null = null;
  if (tawRaw && isDepletionUnverifiedCeiling(depletion, tawRaw.taw_mm, irrigationMm, hadIrrigationLast21d)) {
    out.reasons.push(REASON_DEPLETION_UNVERIFIED_CEILING);
    waterConfidenceCap = DEPLETION_UNVERIFIED_CONFIDENCE_CAP;
  }

  // ---- (f) stress degree-hours --------------------------------------------
  const hourlyTemps = interpolateHourlyTemps(tmax, tmin);
  const heatThreshold = getHeatStressThreshold(cropKey, methods);
  const heatDh = calculateStressDegreeHours(hourlyTemps, heatThreshold, "above", isSensitiveStage);
  const coldDh = calculateStressDegreeHours(hourlyTemps, 10, "below", isSensitiveStage);

  // ---- (g) frost -----------------------------------------------------------
  const frost = calculateFrostRisk({
    tmin_c: tmin, crop_frost_threshold_c: 2,
    cloud_pct: cloud ?? undefined,
    wind_ms: wind10 ?? undefined,
    dew_point_c: dewPoint ?? undefined,
  }, methods);

  // ---- (h) spray -----------------------------------------------------------
  // 2026-10-04: by time, not row count — rows are 3-hourly from OpenWeather and
  // the list starts 36 h in the past, so slice(0, 6) read old rows.
  const nowMs = Date.now();
  const next6 = hourlyRows.filter((h) => {
    const t = new Date(String(h.forecast_time)).getTime();
    return t > nowMs && t <= nowMs + 6 * 3600 * 1000;
  });
  const rainNext6 = next6.reduce((s, h) => s + (num(h.rain_amount_mm) ?? 0), 0);
  const spray = calculateSprayScore({
    wind_2m_ms: (wind10 ?? 0) * 0.748,
    temp_c: tempNow ?? (tmax + tmin) / 2,
    rh_pct: rhMean ?? 60,
    rain_prob_pct: num(todayDaily?.rain_probability_percent) ?? undefined,
    rain_next6h_mm: rainNext6,
    hourly: hourlyRows.filter((h) => new Date(String(h.forecast_time)).getTime() > nowMs).slice(0, 24).map((h) => ({
      wind_2m_ms: (num(h.wind_speed_kmh) ?? 0) / 3.6 * 0.748,
      temp_c: num(h.temperature_celsius) ?? undefined,
      rh_pct: num(h.humidity_percent) ?? undefined,
      rain_prob_pct: num(h.rain_probability_percent) ?? undefined,
      rain_mm: num(h.rain_amount_mm) ?? 0,
    })),
  }, methods);

  // ---- (i) harvest window (heuristic v1) -----------------------------------
  // Product of: GDD maturity proximity, dryness of the next 5 forecast days,
  // and a topsoil-dryness proxy from the root-zone depletion fraction.
  // Heuristic v1 — not a published index; revisit once harvest outcomes are
  // logged and the weights can be fitted.
  const next5 = dailyRows.slice(0, 5);
  const rainProbAvg = next5.length
    ? next5.reduce((s, d) => s + (num(d.rain_probability_percent) ?? 0), 0) / next5.length
    : 0;
  const drynessProxy = tawRaw && depletion !== null && tawRaw.taw_mm > 0
    ? clamp(depletion / tawRaw.taw_mm, 0, 1)
    : 0.5;
  const harvestWindow = gddFrac !== null
    ? clamp(gddFrac * (1 - rainProbAvg / 100) * (0.5 + 0.5 * drynessProxy), 0, 1)
    : null;

  // ---- disease risk (now fed with real leaf wetness) -----------------------
  const disease = tempNow !== null && rhMean !== null
    ? calculateDiseaseRiskIndex(tempNow, rhMean, dewPoint, rainMeasured ?? rain, lwd ?? 0)
    : null;

  // ---- (j) rain_24h / SWSI / N supply-demand -------------------------------
  // All coefficients come from sci_method_registry (SSOT); nothing hardcoded.
  // (soilKey + infiltrationCap are computed above, before the water bucket.)
  const swsiParams = methods.SWSI_STAGE_SENSITIVITY?.params ?? {};
  const lookbackDays = num(swsiParams.lookback_days) ?? 14;
  const sinceDay = istDayString(new Date(Date.now() - lookbackDays * 86400000));

  // 2026-10-04: the look-back reads this land's own daily rows — the same
  // measured rain (rain_24h_mm) and recorded irrigation the bucket used.
  const [stateHistRes, soilNRes] = await Promise.all([
    supabase.from("land_weather_state").select("metric_date, etc_mm, rain_24h_mm, irrigation_mm_applied")
      .eq("land_id", land.id).gte("metric_date", sinceDay).lt("metric_date", day).limit(60),
    supabase.from("soil_health").select("nitrogen_kg_per_ha, organic_carbon")
      .eq("land_id", land.id).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
  ]);

  // (a) rain_24h_mm — the measured 24-hour total this run used; null = unknown.
  const rain24h = r2(rainMeasured);

  // (c) SWSI — unmet demand over the lookback window, stage-weighted.
  const effRainTable = (methods.SOIL_TYPE_EFFECTIVE_RAIN?.params ?? {}) as Record<string, number>;
  const effRainFactor = num(effRainTable[soilKey ?? ""] ?? effRainTable.default) ?? 0.7;
  const stageKey = stageName.toLowerCase().trim().replace(/\s+/g, "_");
  const stageMult = (swsiParams.stage_multiplier ?? {}) as Record<string, number>;
  const swsiMult = num(stageMult[stageKey]) ?? num(stageMult.default) ?? 1;

  const hist = (stateHistRes?.data ?? []) as Array<{ etc_mm: unknown; rain_24h_mm: unknown; irrigation_mm_applied: unknown }>;
  const etcSum = hist.reduce((s, r) => s + (num(r.etc_mm) ?? 0), 0) + (etc ?? 0);
  const rainSum = hist.reduce((s, r) => s + (num(r.rain_24h_mm) ?? 0), 0) + (rainMeasured ?? 0);
  const irrigSum = hist.reduce((s, r) => s + (num(r.irrigation_mm_applied) ?? 0), 0) + irrigationMm;
  let swsi: number | null = null;
  let swsiClass: string | null = null;
  if (rainMeasured === null) {
    out.reasons.push("SWSI_RAIN_UNVERIFIED");
  } else if (tawRaw && tawRaw.raw_mm > 0) {
    const unmet = Math.max(0, etcSum - rainSum * effRainFactor - irrigSum);
    swsi = clamp((unmet / tawRaw.raw_mm) * swsiMult, 0, 1);
    const breaks = (swsiParams.class_breaks ?? {}) as Record<string, number>;
    swsiClass = swsi >= (num(breaks.severe) ?? 0.75)
      ? "severe"
      : swsi >= (num(breaks.moderate) ?? 0.55)
      ? "moderate"
      : swsi >= (num(breaks.mild) ?? 0.35)
      ? "mild"
      : "none";
    swsi = r2(swsi);
  } else {
    out.reasons.push("SWSI_NO_RAW");
  }

  // (d) N supply/demand ratio — N_SUPPLY_DEMAND_STAGE@1.0 + N_MINERALIZATION_SOC@1.0
  const nParams = methods.N_SUPPLY_DEMAND_STAGE?.params ?? {};
  const minParams = methods.N_MINERALIZATION_SOC?.params ?? {};
  const demandTable = (nParams.season_n_demand_kg_ha ?? {}) as Record<string, number>;
  const uptakeTable = (nParams.stage_uptake_fraction ?? {}) as Record<string, number>;
  const stageFraction = num(uptakeTable[stageKey]) ?? num(uptakeTable.default);
  const seasonDemand = num(demandTable[cropKey]) ?? num(demandTable.default);
  const soilN = num(soilNRes?.data?.nitrogen_kg_per_ha);
  const soilOc = num(soilNRes?.data?.organic_carbon);
  const legume = (nParams.legume_suppression ?? {}) as { crops?: string[]; after_stage_fraction?: number };
  let nSdRatio: number | null = null;
  if (
    legume.crops?.includes(cropKey) &&
    stageFraction !== null && stageFraction > (num(legume.after_stage_fraction) ?? 1)
  ) {
    out.reasons.push("N_SD_SUPPRESSED_LEGUME");
  } else if (soilN === null || soilOc === null) {
    out.reasons.push("N_SD_NO_SOIL_TEST");
  } else if (seasonDemand !== null && stageFraction !== null && stageFraction > 0) {
    const demand = seasonDemand * stageFraction;
    const mineralized = soilOc
      * (num(minParams.rate_kg_per_pct_per_day) ?? 0)
      * (num(minParams.season_days_default) ?? 0)
      * stageFraction;
    const supply = soilN + mineralized;
    nSdRatio = demand > 0 ? r2(supply / demand) : null;
  }



  // ---- confidence ----------------------------------------------------------
  // 2026-12-19: IMD's forecast is in the spine for accuracy comparison only, so
  // its weather_cell_bias rows never feed the state confidence.
  const imdSourceId = providerSourceId("IMD");
  let biasQ = supabase.from("weather_cell_bias")
    .select("property_code, rolling_mae, sample_n").eq("cell_key", cell);
  if (imdSourceId) biasQ = biasQ.neq("source_id", imdSourceId);
  const { data: biasRows } = await biasQ;
  const biasByProp: Record<string, { rolling_mae: number | null; sample_n: number | null }> = {};
  for (const b of biasRows ?? []) biasByProp[b.property_code] = b;
  const skillTemp = skillFromBias(biasByProp.AIR_TEMP_MAX ?? biasByProp.AIR_TEMP, sigmaRefFor("AIR_TEMP", methods));
  const ageMin = cur?.observation_time
    ? (Date.now() - new Date(String(cur.observation_time)).getTime()) / 60000
    : 0;
  const stateConfidenceRaw = computeConfidence(
    { agreement: 1.0, freshnessAgeMin: ageMin, ttlMin: 60, horizonDays: 0, skill: skillTemp },
    methods,
  );
  // P0-1E: unverified-ceiling guard caps the WATER confidence component.
  const stateConfidence = waterConfidenceCap !== null
    ? Math.min(stateConfidenceRaw, waterConfidenceCap)
    : stateConfidenceRaw;

  // ---- PERSIST land_weather_state -----------------------------------------
  const { error: upErr } = await supabase.from("land_weather_state").upsert({
    land_id: land.id,
    tenant_id: land.tenant_id,
    cell_key: cell,
    metric_date: day,
    et0_pm: r2(pm.et0),
    et0_method: et0Method,
    u_std_et0: r2(pm.u_std),
    lwd_est_hours: lwd,
    kc_static: kc ? r2(kc.kcStatic) : null,
    kc_ndvi_adj: kc && ndviRel !== null ? r2(kc.kcAdjusted) : null,
    taw_method: tawMethod,
    u_std_taw: r2(uStdTaw),
    ndvi_used: ndviPick?.mode === "OPTICAL" ? r2(ndviPick.ndvi) : null,
    ndvi_age_days: ndviPick?.mode === "OPTICAL" ? ndviPick.ageDays : null,
    ndvi_source: ndviPick?.mode === "OPTICAL" ? ndviPick.satellite : null,
    etc_mm: r2(etc),
    taw_mm: tawRaw ? r2(tawRaw.taw_mm) : null,
    raw_mm: r2(refillPoint),
    root_depletion_mm: r2(depletion),
    heat_stress_dh: heatDh,
    cold_stress_dh: coldDh,
    frost_risk_score: r2(frost.score),
    spray_score: r2(spray.score),
    spray_window: spray.window ?? null,
    harvest_window_score: r2(harvestWindow),
    rain_24h_mm: rain24h,
    infiltration_cap_mm: infiltrationCap,
    swsi: swsi,
    swsi_class: swsiClass,
    n_sd_ratio: nSdRatio,
    // P0-1C: water-event trace (0/0 when no valid event exists).
    irrigation_events_used: irrig.eventsUsed,
    irrigation_mm_applied: r2(irrigationMm),
    // P0-3B: the ONLY irrigation authority — root-zone depletion vs RAW.
    // NULL (never false) when the computation is unavailable.
    // 2026-12-23: no open crop season -> no irrigation decision.
    irrigation_needed: season === null ? null : rootZoneIrrigationDecision(depletion, refillPoint),
    irrigation_urgency: season === null ? null : irrigationUrgencyFromDepletion(depletion, tawRaw ? tawRaw.taw_mm : null, methods),
    // Re-derived rows are fresh measurements again — clears the P0-6
    // 'pre_ratchet_fix' backfill mark on rows touched after the fix.
    source: "observed",
    confidence: r2(stateConfidence),
    // legacy columns are written by computeLandWeatherMetrics and are only
    // filled here when this derive created the row.
    et0_mm: r2(et0),
    vpd_kpa: r2(vpd),
    computed_at: nowIso,
  }, { onConflict: "land_id,metric_date" });
  if (upErr) {
    out.reasons.push(`STATE_WRITE_FAILED:${upErr.message}`);
    log(runId, "warn", "derive_state_write_failed", { land_id: land.id, error: upErr.message });
    return out;
  }

  // ---- 2026-12-24: ASSUMED IRRIGATION (FAO-56 Ch. 8 scheduling) -------------
  // An irrigated field with a crop is watered when depletion reaches RAW, with the net depth that
  // refills the root zone. Booked once per day, for tomorrow's bucket; never on a day the farmer
  // recorded an irrigation, never for a rainfed land or one whose water source is not known.
  if (season !== null && kc !== null && tawRaw && depletion !== null && land.farmer_id) {
    const { data: sources } = await supabase.from("water_sources").select("value, is_irrigated");
    const landSource = String(land.water_source ?? "").trim().toLowerCase();
    const source = ((sources ?? []) as Array<Record<string, unknown>>)
      .find((r) => String(r.value ?? "").trim().toLowerCase() === landSource);
    const irrigated = landSource && source && typeof source.is_irrigated === "boolean" ? source.is_irrigated : null;
    if (irrigated === null) out.reasons.push("WATER_REGIME_UNKNOWN_NO_ASSUMED_IRRIGATION");
    const assumed = assumedIrrigationForDay({
      irrigated: irrigated === true, depletionMm: depletion, rawMm: refillPoint ?? tawRaw.raw_mm, tawMm: tawRaw.taw_mm,
      recordedEventsToday: irrig.eventsUsed, alreadyBookedToday: assumedBookedToday,
    });
    if (assumed) {
      const { error: evErr } = await supabase.from("crop_lifecycle_events").insert({
        tenant_id: land.tenant_id, farmer_id: land.farmer_id, land_id: land.id,
        schedule_id: season.reference_schedule_id, event_type: EVENT_IRRIGATION_ASSUMED,
        payload: {
          metric_date: day, applied_depth_mm: r2(assumed.netDepthMm), basis: assumed.basis,
          root_depletion_mm: r2(depletion), raw_mm: r2(refillPoint), taw_mm: r2(tawRaw.taw_mm),
          water_source: landSource, method: "SOIL_WATER_BALANCE_FAO56@1.0", season_id: season.id,
        },
      });
      if (evErr) log(runId, "warn", "assumed_irrigation_write_failed", { land_id: land.id, error: evErr.message });
      else out.reasons.push(`IRRIGATION_ASSUMED_BOOKED:${assumed.basis}`);
    }
  }

  // ---- DUAL-WRITE TO THE OBSERVATION SPINE --------------------------------
  const measuredSrc = truth ? providerSourceId(truth.source) : null;
  const spine = await writeSpine(supabase, runId, {
    land, day, anchor, nowIso, providerSrc, methods, skill: skillTemp,
    raw: {
      // 2026-12-18: measured values are written below under the measuring provider's source.
      AIR_TEMP_MAX: measuredSrc && temps.source === "measured_hourly" ? null : tmax,
      AIR_TEMP_MIN: measuredSrc && temps.source === "measured_hourly" ? null : tmin,
      // 2026-10-04: a measured 24-hour total is written below under its own source.
      RH: measuredSrc && rhMeasured !== null ? null : rhMean,
      RAIN: rainMeasured === null ? rain : null, WIND_10M: wind10,
    },
    extraObs: [
      ...(ndviPick?.mode === "OPTICAL" && sourceCodeMap?.["SENTINEL2"]
        ? [{
            land_id: land.id, cell_key: land.cell_key, property_code: "NDVI",
            valid_time: ndviPick.sceneIso, issue_time: ndviPick.sceneIso,
            value: ndviPick.ndvi, source_id: sourceCodeMap["SENTINEL2"],
            qc_level: 2, qc_flags: ndviPick.qcFlags,
            confidence: Math.round(ndviPick.confidence * 1000) / 1000,
          }]
        : []),
      ...(measuredSrc
        ? ([
            ["AIR_TEMP_MAX", temps.source === "measured_hourly" ? tmax : null],
            ["AIR_TEMP_MIN", temps.source === "measured_hourly" ? tmin : null],
            ["RH", rhMeasured],
          ] as Array<[string, number | null]>)
          .filter(([, v]) => v !== null)
          .map(([property, v]) => ({
            land_id: land.id, cell_key: land.cell_key, property_code: property,
            valid_time: anchor.toISOString(), issue_time: anchor.toISOString(),
            value: v as number, source_id: measuredSrc,
            qc_level: qcFor(property, v as number).level, qc_flags: qcFor(property, v as number).flags,
            confidence: Math.round(computeConfidence({
              agreement: 1.0, freshnessAgeMin: 0, ttlMin: 1440, horizonDays: 0, skill: skillTemp,
            }, methods) * 1000) / 1000,
          }))
        : []),
      ...(rainMeasured !== null && truth && providerSourceId(truth.source)
        ? [{
            land_id: land.id, cell_key: land.cell_key, property_code: "RAIN",
            valid_time: anchor.toISOString(), issue_time: anchor.toISOString(),
            value: rainMeasured, source_id: providerSourceId(truth.source),
            qc_level: qcFor("RAIN", rainMeasured).level, qc_flags: qcFor("RAIN", rainMeasured).flags,
            confidence: Math.round(computeConfidence({
              agreement: 1.0, freshnessAgeMin: 0, ttlMin: 1440, horizonDays: 0, skill: skillTemp, isPrecip: true,
            }, methods) * 1000) / 1000,
          }]
        : []),
    ],
    derived: {
      ET0: { value: et0, u_std: pm.u_std, method: et0Method },
      VPD: { value: vpd, method: "VPD_TETENS@1.0" },
      LWD_EST: { value: lwd, method: "LWD_RH_THRESHOLD@1.0" },
      ETC: { value: etc, method: "KC_FAO56_TABLE12@1.0" },
      TAW: { value: tawRaw?.taw_mm ?? null, method: "SAXTON_RAWLS_PTF@1.0" },
      RAW_THRESHOLD: { value: tawRaw?.raw_mm ?? null, method: "SOIL_WATER_BALANCE_FAO56@1.0" },
      ROOT_DEPLETION: { value: depletion, method: "SOIL_WATER_BALANCE_FAO56@1.0" },
      HEAT_STRESS_DH: { value: heatDh, method: "HEAT_STRESS_FLOWERING@1.0" },
      COLD_STRESS_DH: { value: coldDh, method: "HEAT_STRESS_FLOWERING@1.0" },
      FROST_RISK: { value: frost.score, method: "FROST_COMPOSITE@1.0" },
      SPRAY_SCORE: { value: spray.score, method: "SPRAY_SUITABILITY@1.0" },
      HARVEST_WINDOW: { value: harvestWindow, method: "HARVEST_WINDOW_HEURISTIC@1.0" },
      RAIN_24H: { value: rain24h, method: "SOIL_TYPE_EFFECTIVE_RAIN@1.0" },
      SWSI: { value: swsi, method: "SWSI_STAGE_SENSITIVITY@1.0" },
      N_SD_RATIO: { value: nSdRatio, method: "N_SUPPLY_DEMAND_STAGE@1.0" },
    },
  }, log);
  out.raw_obs = spine.rawCount;
  out.derived_obs = spine.derivedCount;
  out.runs = spine.runCount;
  out.lineage = spine.lineageCount;

  // ---- RISK EPISODES -------------------------------------------------------
  out.episodes = await upsertRiskEpisodes(supabase, runId, land, {
    DISEASE: { value: disease?.score ?? null, enter: 60, confidence: stateConfidence },
    WATER_DEFICIT: {
      value: depletion !== null && tawRaw ? depletion : null,
      enter: tawRaw?.raw_mm ?? null, confidence: stateConfidence,
    },
    HEAT_STRESS: { value: heatDh, enter: 0.0001, confidence: stateConfidence },
    FROST: { value: frost.score, enter: 0.6, confidence: stateConfidence },
  }, spine.derivedIds, prev, log);

  out.status = "derived";
  log(runId, "info", "land_derive_complete", {
    land_id: land.id, et0, method: et0Method, lwd, etc, depletion,
    spray: spray.score, frost: frost.score, qc: out.reasons,
  });
  return out;
}

// ---------------------------------------------------------------------------
// OBSERVATION SPINE
// ---------------------------------------------------------------------------

interface SpinePayload {
  land: LandRow;
  day: string;
  anchor: Date;
  nowIso: string;
  providerSrc: string | null;
  methods: MethodsMap;
  skill: number;
  raw: Record<string, number | null>;
  derived: Record<string, { value: number | null; u_std?: number | null; method: string }>;
  /** Fully-specified measured observations from non-provider sources (e.g. the
   *  NDVI scene actually used for Kc). Appended to the raw batch so their
   *  obs_ids enter the lineage of every derived value of the day. */
  extraObs?: Array<Record<string, unknown>>;
}

async function writeSpine(supabase: Sb, runId: string, p: SpinePayload, log: LogFn) {
  const result = { rawCount: 0, derivedCount: 0, runCount: 0, lineageCount: 0, derivedIds: [] as number[] };
  if (!engineSourceId) { log(runId, "warn", "spine_no_engine_source", {}); return result; }

  const validTime = p.anchor.toISOString();
  // issue_time is the IST day anchor (not wall-clock now) so a re-run of the
  // same day upserts the same rows instead of appending duplicates. The dedup
  // index is (entity_key, property_code, valid_time, source_id, issue_time).
  const issueTime = validTime;
  const conflict = "entity_key,property_code,valid_time,source_id,issue_time";

  // ---- raw inputs ----------------------------------------------------------
  const rawRows = Object.entries(p.raw)
    .filter(([, v]) => v !== null && Number.isFinite(v as number))
    .map(([property, v]) => {
      const value = v as number;
      const qc = qcFor(property, value);
      const conf = computeConfidence({
        agreement: 1.0, freshnessAgeMin: 0, ttlMin: 1440, horizonDays: 0,
        skill: p.skill, isPrecip: property === "RAIN",
      }, p.methods);
      return {
        land_id: p.land.id, cell_key: p.land.cell_key, property_code: property,
        valid_time: validTime, issue_time: issueTime,
        value, source_id: p.providerSrc ?? engineSourceId,
        qc_level: qc.level, qc_flags: qc.flags, confidence: Math.round(conf * 1000) / 1000,
      };
    });

  if (p.extraObs?.length) rawRows.push(...(p.extraObs as typeof rawRows));

  let inputIds: number[] = [];
  if (rawRows.length) {
    const { data, error } = await supabase.from("env_observations")
      .upsert(rawRows, { onConflict: conflict }).select("obs_id");
    if (error) log(runId, "warn", "spine_raw_write_failed", { error: error.message });
    else { inputIds = (data ?? []).map((r: { obs_id: number }) => r.obs_id); result.rawCount = inputIds.length; }
  }

  // ---- derivation runs -----------------------------------------------------
  const methodsUsed = [...new Set(Object.values(p.derived).filter((d) => d.value !== null).map((d) => d.method))];
  const runRows = methodsUsed.map((m) => {
    const [method_id, method_version] = m.split("@");
    return {
      run_id: crypto.randomUUID(), method_id, method_version: method_version ?? "1.0",
      executed_at: p.nowIso, engine_source_id: engineSourceId,
      land_id: p.land.id, cell_key: p.land.cell_key, status: "ok",
    };
  });
  const runIdByMethod: Record<string, string> = {};
  if (runRows.length) {
    const { error } = await supabase.from("env_derivation_run").insert(runRows);
    if (error) log(runId, "warn", "spine_run_write_failed", { error: error.message });
    else {
      result.runCount = runRows.length;
      runRows.forEach((r, i) => { runIdByMethod[methodsUsed[i]] = r.run_id; });
    }
  }

  // ---- derived values ------------------------------------------------------
  const derivedRows = Object.entries(p.derived)
    .filter(([, d]) => d.value !== null && Number.isFinite(d.value as number))
    .map(([property, d]) => {
      const value = d.value as number;
      const qc = qcFor(property, value);
      const conf = computeConfidence({
        agreement: 1.0, freshnessAgeMin: 0, ttlMin: 1440, horizonDays: 0, skill: p.skill,
      }, p.methods);
      return {
        land_id: p.land.id, cell_key: p.land.cell_key, property_code: property,
        valid_time: validTime, issue_time: issueTime,
        value, u_std: d.u_std ?? null, source_id: engineSourceId,
        qc_level: qc.level, qc_flags: qc.flags, confidence: Math.round(conf * 1000) / 1000,
      };
    });

  if (derivedRows.length) {
    const { data, error } = await supabase.from("env_observations")
      .upsert(derivedRows, { onConflict: conflict }).select("obs_id, property_code");
    if (error) {
      log(runId, "warn", "spine_derived_write_failed", { error: error.message });
      return result;
    }
    const rows = (data ?? []) as Array<{ obs_id: number; property_code: string }>;
    result.derivedCount = rows.length;
    result.derivedIds = rows.map((r) => r.obs_id);

    // ---- lineage: every derived value depends on the raw inputs of the day -
    if (inputIds.length) {
      const lineage: Array<Record<string, unknown>> = [];
      for (const r of rows) {
        const method = p.derived[r.property_code]?.method ?? "";
        for (const inputId of inputIds) {
          lineage.push({
            derived_obs_id: r.obs_id, input_obs_id: inputId,
            run_id: runIdByMethod[method] ?? null,
          });
        }
      }
      const { error: lErr } = await supabase.from("env_obs_lineage")
        .upsert(lineage, { onConflict: "derived_obs_id,input_obs_id" });
      if (lErr) log(runId, "warn", "spine_lineage_write_failed", { error: lErr.message });
      else result.lineageCount = lineage.length;
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// RISK EPISODES (hysteresis)
// ---------------------------------------------------------------------------

interface RiskSignal { value: number | null; enter: number | null; confidence: number }

/**
 * Episode lifecycle: onset → rising / peak / declining → ended.
 * Exit threshold = enter − 15 % relative; ending requires the value to have
 * been below it while the episode was already declining (two consecutive
 * lower days, since `current_value` always holds yesterday's reading).
 */
async function upsertRiskEpisodes(
  supabase: Sb,
  runId: string,
  land: LandRow,
  signals: Record<string, RiskSignal>,
  evidenceIds: number[],
  _prev: unknown,
  log: LogFn,
): Promise<number> {
  const codes = Object.keys(signals);
  const { data: existing } = await supabase.from("risk_episodes")
    .select("*").eq("land_id", land.id).in("risk_code", codes).neq("phase", "ended");
  const byCode: Record<string, Record<string, unknown>> = {};
  for (const e of existing ?? []) byCode[e.risk_code as string] = e;

  const nowIso = new Date().toISOString();
  const inserts: Array<Record<string, unknown>> = [];
  const updates: Array<{ id: string; patch: Record<string, unknown> }> = [];

  for (const code of codes) {
    const s = signals[code];
    if (s.value === null || s.enter === null || !Number.isFinite(s.enter)) continue;
    const active = byCode[code];
    const over = s.value >= s.enter;
    const exitThreshold = s.enter * 0.85;

    if (!active) {
      if (!over) continue;
      inserts.push({
        land_id: land.id, tenant_id: land.tenant_id, risk_code: code,
        phase: "onset", started_at: nowIso, phase_updated_at: nowIso,
        current_value: s.value, peak_value: s.value,
        evidence_obs_ids: evidenceIds.slice(-30),
        confidence: Math.round(s.confidence * 1000) / 1000,
      });
      continue;
    }

    const prevValue = Number(active.current_value ?? 0);
    const prevPhase = String(active.phase);
    const peak = Math.max(Number(active.peak_value ?? 0), s.value);
    const evidence = [...((active.evidence_obs_ids as number[]) ?? []), ...evidenceIds].slice(-30);

    let phase = prevPhase;
    let endedAt: string | null = null;
    if (s.value > prevValue) phase = "rising";
    else if (s.value < prevValue) phase = prevPhase === "declining" ? "declining" : "declining";
    if (s.value >= peak) phase = "peak";
    if (s.value < exitThreshold && (prevPhase === "declining" || prevPhase === "peak")) {
      phase = "ended";
      endedAt = nowIso;
    }

    updates.push({
      id: String(active.episode_id),
      patch: {
        phase, phase_updated_at: nowIso, ended_at: endedAt,
        current_value: s.value, peak_value: peak,
        evidence_obs_ids: evidence,
        confidence: Math.min(Number(active.confidence ?? 1), Math.round(s.confidence * 1000) / 1000),
      },
    });
  }

  let touched = 0;
  if (inserts.length) {
    const { error } = await supabase.from("risk_episodes").insert(inserts);
    if (error) log(runId, "warn", "risk_episode_insert_failed", { error: error.message });
    else touched += inserts.length;
  }
  for (const u of updates) {
    const { error } = await supabase.from("risk_episodes").update(u.patch).eq("episode_id", u.id);
    if (error) log(runId, "warn", "risk_episode_update_failed", { error: error.message });
    else touched++;
  }
  return touched;
}

// ---------------------------------------------------------------------------
// BATCH ENTRY POINT
// ---------------------------------------------------------------------------

/**
 * 2026-12-18 — write a complete measured day's Tmax / Tmin to the cell's weather_aggregates rows of the IST day
 * (the shared cell row and any land-scoped row) as temp_source 'observed', so accumulate_gdd_for_land reads real
 * extremes. Rows are only updated, never created; a failure is logged and never stops the derive.
 */
async function persistMeasuredExtremes(supabase: Sb, runId: string, cellKey: string, truth: RainTruth | null, log: LogFn) {
  const m = measuredDay(truth);
  if (!m) return;
  try {
    const { error } = await supabase.from("weather_aggregates")
      .update({
        temp_max_celsius: m.tmax, temp_min_celsius: m.tmin, temp_source: "observed",
        updated_at: new Date().toISOString(),
      })
      .eq("location_key", cellKey).eq("aggregate_date", istDayString());
    if (error) log(runId, "warn", "measured_extremes_write_failed", { cell: cellKey, error: error.message });
    else log(runId, "info", "measured_extremes_written", { cell: cellKey, tmax: m.tmax, tmin: m.tmin, hours: truth?.temp_hours });
  } catch (e) {
    log(runId, "warn", "measured_extremes_write_failed", { cell: cellKey, error: String(e) });
  }
}

export async function runDailyDerive(
  supabase: Sb,
  runId: string,
  methods: MethodsMap,
  log: LogFn,
  landIdFilter?: string,
  rainTruth?: RainTruthResolver,
) {
  // 2026-12-23: published water rows are read fresh on every run (a warm instance must not keep old rows).
  cropWaterRows.clear();
  stageDepthRules = null;
  // One measured-rain lookup per weather cell per run, shared by its lands.
  const rainByCell = new Map<string, Promise<RainTruth | null>>();
  const cellRain: RainTruthResolver | undefined = rainTruth
    ? (cellKey, lat, lon) => {
      if (!rainByCell.has(cellKey)) {
        rainByCell.set(cellKey, rainTruth(cellKey, lat, lon)
          .then(async (t) => { await persistMeasuredExtremes(supabase, runId, cellKey, t, log); return t; })
          .catch(() => null));
      }
      return rainByCell.get(cellKey)!;
    }
    : undefined;
  let q = supabase.from("lands")
    .select("id, tenant_id, cell_key, center_lat, center_lon, current_crop, soil_type, stage_uuid, crop_stage, current_gdd, elevation_meters, current_crop_variety_id, area_acres, farmer_id, water_source, irrigation_type")
    .eq("is_active", true).not("cell_key", "is", null);
  if (landIdFilter) q = q.eq("id", landIdFilter);
  const { data: lands, error } = await q;
  if (error) throw new Error(`lands read failed: ${error.message}`);

  const outcomes: DeriveOutcome[] = [];
  for (const land of (lands ?? []) as LandRow[]) {
    try {
      outcomes.push(await deriveLandDaily(supabase, runId, land, methods, log, cellRain));
    } catch (e) {
      log(runId, "warn", "land_derive_exception", { land_id: land.id, error: String(e) });
      outcomes.push({
        land_id: land.id, status: "skipped", reasons: [`EXCEPTION:${String(e)}`],
        raw_obs: 0, derived_obs: 0, runs: 0, lineage: 0, episodes: 0,
      });
    }
  }

  const summary = {
    lands: outcomes.length,
    derived: outcomes.filter((o) => o.status === "derived").length,
    skipped: outcomes.filter((o) => o.status === "skipped").length,
    raw_obs: outcomes.reduce((s, o) => s + o.raw_obs, 0),
    derived_obs: outcomes.reduce((s, o) => s + o.derived_obs, 0),
    derivation_runs: outcomes.reduce((s, o) => s + o.runs, 0),
    lineage_rows: outcomes.reduce((s, o) => s + o.lineage, 0),
    episodes_touched: outcomes.reduce((s, o) => s + o.episodes, 0),
    skips: outcomes.filter((o) => o.status === "skipped").map((o) => ({ land_id: o.land_id, reasons: o.reasons })),
  };
  log(runId, "info", "daily_derive_summary", summary);
  return { summary, outcomes };
}

// ---------------------------------------------------------------------------
// D11 — FORECAST ENSEMBLE SPINE WRITE
// ---------------------------------------------------------------------------
/**
 * 2026-08-08 — D11: write the next 7 forecast days of BOTH the serving provider
 * and the best-effort Tomorrow.io second opinion into env_observations.
 * Best-effort and invisible to clients: never throws, never alters the
 * `weather` response shape. Provider priority is untouched.
 */
interface ForecastDayLike {
  dt: number;
  temp: { min: number; max: number };
  pop: number;
  rain?: number | null;
  wind_speed: number;
}

const FC_PROPS = ["AIR_TEMP_MAX", "AIR_TEMP_MIN", "RAIN", "RAIN_PROB", "WIND_10M"] as const;
type FcProp = typeof FC_PROPS[number];

function fcValues(d: ForecastDayLike): Record<FcProp, number | null> {
  return {
    AIR_TEMP_MAX: num(d.temp?.max),
    AIR_TEMP_MIN: num(d.temp?.min),
    RAIN: num(d.rain ?? 0),
    RAIN_PROB: num((d.pop ?? 0) * 100),
    // wind_speed is m/s; the spine stores m/s (wind_speed_kmh / 3.6).
    WIND_10M: num((d.wind_speed ?? 0) * 3.6 / 3.6),
  };
}

function agreementFor(prop: FcProp, a: number | null, b: number | null, methods?: MethodsMap): number {
  if (a === null || b === null) return 1.0; // no evidence of disagreement
  if (prop === "RAIN") {
    const wa = a >= 0.5, wb = b >= 0.5;
    if (!wa && !wb) return 1.0;
    if (wa && wb) return 0.8;
    return 0.3;
  }
  if (prop === "RAIN_PROB") {
    const wa = a >= 50, wb = b >= 50;
    if (wa === wb) return wa ? 0.8 : 1.0;
    return 0.3;
  }
  const sigma = prop.startsWith("AIR_TEMP") ? (sigmaRefFor("AIR_TEMP", methods) || 2) : 2;
  return Math.max(0, 1 - Math.abs(a - b) / sigma);
}

export async function writeForecastSpine(
  supabase: Sb,
  runId: string,
  cellKey: string,
  primaryDaily: { provider: string; days: ForecastDayLike[] } | null,
  ensembleDaily: { provider: string; days: ForecastDayLike[] } | null,
  methods: MethodsMap,
): Promise<void> {
  try {
    if (!cellKey) return;
    await loadSpineRefs(supabase);
    const nowIso = new Date().toISOString();
    const conflict = "entity_key,property_code,valid_time,source_id,issue_time";

    const byDay = (f: { days: ForecastDayLike[] } | null) => {
      const m = new Map<string, ForecastDayLike>();
      for (const d of (f?.days ?? []).slice(0, 7)) {
        if (!Number.isFinite(d?.dt)) continue;
        m.set(istDayString(new Date(d.dt * 1000)), d);
      }
      return m;
    };
    const pMap = byDay(primaryDaily);
    const eMap = byDay(ensembleDaily);
    const days = [...new Set([...pMap.keys(), ...eMap.keys()])].sort().slice(0, 7);
    if (!days.length) return;

    const rows: Array<Record<string, unknown>> = [];
    const push = (
      day: string, idx: number, d: ForecastDayLike | undefined,
      other: ForecastDayLike | undefined, provider: string,
    ) => {
      if (!d) return;
      const srcId = providerSourceId(provider);
      if (!srcId) return;
      const mine = fcValues(d);
      const theirs = other ? fcValues(other) : null;
      const validTime = istDayAnchor(day).toISOString();
      for (const prop of FC_PROPS) {
        const value = mine[prop];
        if (value === null) continue;
        const qc = qcFor(prop, value);
        const conf = computeConfidence({
          agreement: agreementFor(prop, value, theirs ? theirs[prop] : null, methods),
          freshnessAgeMin: 0, ttlMin: 1440, horizonDays: idx,
          isPrecip: prop === "RAIN" || prop === "RAIN_PROB",
        }, methods);
        rows.push({
          land_id: null, cell_key: cellKey, property_code: prop,
          valid_time: validTime, issue_time: nowIso,
          value, source_id: srcId,
          qc_level: qc.level, qc_flags: qc.flags,
          confidence: Math.round(conf * 1000) / 1000,
        });
      }
    };

    days.forEach((day, idx) => {
      push(day, idx, pMap.get(day), eMap.get(day), primaryDaily?.provider ?? "OPENWEATHER");
      push(day, idx, eMap.get(day), pMap.get(day), ensembleDaily?.provider ?? "TOMORROW_IO");
    });

    if (!rows.length) return;
    const { error } = await supabase.from("env_observations").upsert(rows, { onConflict: conflict });
    if (error) console.warn(`[${runId}] forecast_spine_write_failed`, error.message);
    else console.log(`[${runId}] forecast_spine_written rows=${rows.length} days=${days.length}`);
  } catch (e) {
    console.warn(`[${runId}] forecast_spine_failed`, String(e));
  }
}
