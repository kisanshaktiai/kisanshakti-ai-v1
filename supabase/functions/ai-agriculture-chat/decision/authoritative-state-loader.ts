// ✅ FORENSIC REFACTOR COMPLETE
// Authority: SINGLE SOURCE OF TRUTH for NDVI interpretation, soil interpretation, and land state assembly

// AUTHORITATIVE STATE LOADER v2.0.0 - SSOT ENFORCED

import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { getConfigJson, getConfigNumber } from '../utils/db-ssot/system-config-cache.ts';

export const AUTHORITATIVE_STATE_LOADER_VERSION = '2.1.0';

// CHANGE LOG (newest first)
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
export enum NDVIStatus {
  EXCELLENT = 'EXCELLENT',      // >= 0.7
  GOOD = 'GOOD',                // 0.55 - 0.69
  MODERATE = 'MODERATE',        // 0.4 - 0.54
  POOR = 'POOR',                // 0.25 - 0.39
  CRITICAL = 'CRITICAL',        // < 0.25
  UNKNOWN = 'UNKNOWN'           // No data
}

// Canonical soil nutrient level - SSOT interpretation
export enum SoilNutrientLevel {
  HIGH = 'HIGH',
  ADEQUATE = 'ADEQUATE',
  LOW = 'LOW',
  CRITICAL = 'CRITICAL',
  UNKNOWN = 'UNKNOWN'
}

// Canonical water stress level - derived from NDVI + rainfall
export enum WaterStressLevel {
  NONE = 'NONE',
  MILD = 'MILD',
  MODERATE = 'MODERATE',
  SEVERE = 'SEVERE',
  UNKNOWN = 'UNKNOWN'
}

// Canonical NDVI trend - calculated from historical data
export enum NDVITrend {
  IMPROVING = 'IMPROVING',
  STABLE = 'STABLE',
  DECLINING = 'DECLINING',
  UNKNOWN = 'UNKNOWN'
}

// INTERPRETATION THRESHOLDS - SINGLE SOURCE OF TRUTH

// 2026-08-27 — NO agronomic constants in code. Thresholds come ONLY from
// public.system_config rows (`ndvi_status_thresholds`, `soil_nutrient_thresholds`,
// `water_stress_thresholds`). When a row is missing or the cache is cold the
// interpretation is UNKNOWN (fail-closed) — never a value from this file.
interface NdviThresholds { EXCELLENT: number; GOOD: number; MODERATE: number; POOR: number }
interface NutrientBand { HIGH: number; ADEQUATE: number; LOW: number }
interface SoilThresholds { NITROGEN: NutrientBand; PHOSPHORUS: NutrientBand; POTASSIUM: NutrientBand }
interface WaterStressThresholds {
  SEVERE:   { ndvi_below: number; rain_below_mm: number };
  MODERATE: { ndvi_below: number; rain_below_mm: number };
  MILD:     { ndvi_below: number };
}
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function validNdvi(t: any): t is NdviThresholds {
  return !!t && isNum(t.EXCELLENT) && isNum(t.GOOD) && isNum(t.MODERATE) && isNum(t.POOR);
}
function validBand(b: any): b is NutrientBand {
  return !!b && isNum(b.HIGH) && isNum(b.ADEQUATE) && isNum(b.LOW);
}
function validWaterStress(t: any): t is WaterStressThresholds {
  return !!t && isNum(t?.SEVERE?.ndvi_below) && isNum(t?.SEVERE?.rain_below_mm)
    && isNum(t?.MODERATE?.ndvi_below) && isNum(t?.MODERATE?.rain_below_mm) && isNum(t?.MILD?.ndvi_below);
}

// F5 (2026-07-29): NOT externalized to system_config by design.
// weather_current / weather_observations / weather_aggregates are the ONLY
// weather SSOT — a second weather config source is forbidden. These are pure
// staleness windows applied to the SSOT rows, kept in code.
const FRESHNESS_THRESHOLDS = {
  WEATHER_HOURS: 6,
  SCHEDULE_DAYS: 365,
} as const;
export function weatherFreshnessHours(): number {
  return FRESHNESS_THRESHOLDS.WEATHER_HOURS;
}

// 2026-12-04 — ONE weather read for the chat, keyed by the land's own weather
// cell (lands.cell_key — the exact key the weather function writes).
//   current  : weather_current (unexpired, same cell) when present, else the
//              newest weather_observations row of the cell (never deleted).
//   rain 24h : land_weather_state.rain_24h_mm — the only measured 24-hour
//              total. Used when present; null means "not known", never 0.
//   forecast : weather_forecasts for the cell, read on its own.
// A missing fact stays null with a reason. No rounded key, no nearest search.
export type LandCellWeatherStatus = 'OK' | 'STALE' | 'UNKNOWN';
export interface LandCellWeather {
  cell_key: string | null;
  status: LandCellWeatherStatus;
  reason: string | null;
  source: 'weather_current' | 'weather_observations' | null;
  observed_at: string | null;
  age_hours: number | null;
  current: {
    temperature_celsius: number | null;
    humidity_percent: number | null;
    wind_speed_kmh: number | null;
    feels_like_celsius: number | null;
    pressure_hpa: number | null;
    uv_index: number | null;
    cloud_cover_percent: number | null;
    visibility_km: number | null;
    wind_direction_degrees: number | null;
    wind_gust_kmh: number | null;
    weather_main: string | null;
    weather_description: string | null;
  } | null;
  rain_24h_mm: number | null;
  rain_status: 'OK' | 'UNKNOWN';
  rain_reason: string | null;
  rain_as_of: string | null;
  forecast: {
    temperature_min_celsius: number | null;
    temperature_max_celsius: number | null;
    rain_probability_percent: number | null;
    rain_amount_mm: number | null;
    wind_speed_kmh: number | null;
    wind_gust_kmh: number | null;
    weather_main: string | null;
    forecast_time: string | null;
    issued_at: string | null;
  } | null;
  forecast_status: 'OK' | 'UNKNOWN';
}

function cellNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function loadLandCellWeather(supabase: any, landId: string): Promise<LandCellWeather> {
  const out: LandCellWeather = {
    cell_key: null, status: 'UNKNOWN', reason: null, source: null, observed_at: null, age_hours: null,
    current: null,
    rain_24h_mm: null, rain_status: 'UNKNOWN', rain_reason: 'RAIN_HISTORY_UNAVAILABLE', rain_as_of: null,
    forecast: null, forecast_status: 'UNKNOWN',
  };
  try {
    const nowIso = new Date().toISOString();
    // Yesterday's date: the daily derived row is written once a day, so the
    // newest measured total is dated today or yesterday. Anything older is no
    // longer "the last 24 hours".
    const sinceDay = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const [landRes, rainRes] = await Promise.all([
      supabase.from('lands').select('cell_key').eq('id', landId).maybeSingle(),
      supabase
        .from('land_weather_state')
        .select('metric_date, rain_24h_mm, computed_at')
        .eq('land_id', landId)
        .not('rain_24h_mm', 'is', null)
        .gt('metric_date', sinceDay)
        .order('metric_date', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const rainRow: any = rainRes?.data ?? null;
    const rain = cellNum(rainRow?.rain_24h_mm);
    if (rain !== null) {
      out.rain_24h_mm = rain;
      out.rain_status = 'OK';
      out.rain_reason = null;
      out.rain_as_of = rainRow?.computed_at ?? rainRow?.metric_date ?? null;
    }

    const cellKey = String((landRes?.data as any)?.cell_key ?? '').trim();
    if (!cellKey) {
      out.reason = 'NO_CELL_KEY';
      return out;
    }
    out.cell_key = cellKey;

    const [cacheRes, obsRes, fcRes] = await Promise.all([
      supabase
        .from('weather_current')
        .select('temperature_celsius, humidity_percent, wind_speed_kmh, weather_main, weather_description, uv_index, cloud_cover_percent, feels_like_celsius, pressure_hpa, wind_direction_degrees, wind_gust_kmh, visibility_km, observation_time')
        .eq('location_key', cellKey)
        .gt('expires_at', nowIso)
        .order('observation_time', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('weather_observations')
        .select('temperature_celsius, humidity_percent, wind_speed_kmh, weather_condition, uv_index, cloud_coverage_percent, feels_like_celsius, pressure_hpa, wind_direction, visibility_km, observation_time, metadata')
        .eq('location_key', cellKey)
        .order('observation_time', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('weather_forecasts')
        .select('temperature_min_celsius, temperature_max_celsius, rain_probability_percent, rain_amount_mm, wind_speed_kmh, wind_gust_kmh, weather_main, forecast_time, issued_at')
        .eq('location_key', cellKey)
        .eq('forecast_type', 'daily')
        .gte('forecast_time', nowIso)
        .order('forecast_time', { ascending: true })
        .order('issued_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const cache: any = cacheRes?.data ?? null;
    const obs: any = obsRes?.data ?? null;
    const cacheTime = cache?.observation_time ? new Date(cache.observation_time).getTime() : null;
    const obsTime = obs?.observation_time ? new Date(obs.observation_time).getTime() : null;
    // The cache is only a fresher first read for the same cell; it is never the only path.
    const useCache = cacheTime !== null && (obsTime === null || cacheTime >= obsTime);

    if (useCache) {
      out.source = 'weather_current';
      out.observed_at = cache.observation_time;
      out.current = {
        temperature_celsius: cellNum(cache.temperature_celsius),
        humidity_percent: cellNum(cache.humidity_percent),
        wind_speed_kmh: cellNum(cache.wind_speed_kmh),
        feels_like_celsius: cellNum(cache.feels_like_celsius),
        pressure_hpa: cellNum(cache.pressure_hpa),
        uv_index: cellNum(cache.uv_index),
        cloud_cover_percent: cellNum(cache.cloud_cover_percent),
        visibility_km: cellNum(cache.visibility_km),
        wind_direction_degrees: cellNum(cache.wind_direction_degrees),
        wind_gust_kmh: cellNum(cache.wind_gust_kmh),
        weather_main: cache.weather_main ?? null,
        weather_description: cache.weather_description ?? null,
      };
    } else if (obsTime !== null) {
      out.source = 'weather_observations';
      out.observed_at = obs.observation_time;
      out.current = {
        temperature_celsius: cellNum(obs.temperature_celsius),
        humidity_percent: cellNum(obs.humidity_percent),
        wind_speed_kmh: cellNum(obs.wind_speed_kmh),
        feels_like_celsius: cellNum(obs.feels_like_celsius),
        pressure_hpa: cellNum(obs.pressure_hpa),
        uv_index: cellNum(obs.uv_index),
        cloud_cover_percent: cellNum(obs.cloud_coverage_percent),
        visibility_km: cellNum(obs.visibility_km),
        wind_direction_degrees: cellNum(obs.wind_direction),
        wind_gust_kmh: null,
        weather_main: obs.weather_condition ?? null,
        weather_description: (obs.metadata as any)?.description ?? null,
      };
    }

    if (out.current && out.observed_at) {
      const ageHours = (Date.now() - new Date(out.observed_at).getTime()) / (1000 * 60 * 60);
      out.age_hours = Math.max(0, Math.floor(ageHours));
      const stale = ageHours > weatherFreshnessHours();
      out.status = stale ? 'STALE' : 'OK';
      out.reason = stale ? 'OBSERVATION_TOO_OLD' : null;
    } else {
      out.reason = 'NO_OBSERVATION_FOR_CELL';
    }

    const fc: any = fcRes?.data ?? null;
    if (fc) {
      out.forecast = {
        temperature_min_celsius: cellNum(fc.temperature_min_celsius),
        temperature_max_celsius: cellNum(fc.temperature_max_celsius),
        rain_probability_percent: cellNum(fc.rain_probability_percent),
        rain_amount_mm: cellNum(fc.rain_amount_mm),
        wind_speed_kmh: cellNum(fc.wind_speed_kmh),
        wind_gust_kmh: cellNum(fc.wind_gust_kmh),
        weather_main: fc.weather_main ?? null,
        forecast_time: fc.forecast_time ?? null,
        issued_at: fc.issued_at ?? null,
      };
      out.forecast_status = 'OK';
    }
    console.log(
      `🌤️ [LandCellWeather] land=${landId} cell=${cellKey} status=${out.status} source=${out.source ?? 'none'} ` +
      `age_h=${out.age_hours ?? 'n/a'} rain=${out.rain_status} forecast=${out.forecast_status}` +
      (out.reason ? ` reason=${out.reason}` : ''),
    );
    return out;
  } catch (e) {
    console.warn('⚠️ [LandCellWeather] read failed:', (e as any)?.message ?? e);
    out.reason = out.reason ?? 'WEATHER_READ_FAILED';
    return out;
  }
}
export function scheduleFreshnessDays(): number {
  return FRESHNESS_THRESHOLDS.SCHEDULE_DAYS;
}

function ndviThresholds(): NdviThresholds | null {
  const t = getConfigJson<Record<string, unknown>>('ndvi_status_thresholds', {});
  return validNdvi(t) ? t : null;
}
function soilThresholds(): SoilThresholds | null {
  const t = getConfigJson<Record<string, any>>('soil_nutrient_thresholds', {});
  return validBand(t?.NITROGEN) && validBand(t?.PHOSPHORUS) && validBand(t?.POTASSIUM) ? (t as SoilThresholds) : null;
}
function waterStressThresholds(): WaterStressThresholds | null {
  const t = getConfigJson<Record<string, unknown>>('water_stress_thresholds', {});
  return validWaterStress(t) ? t : null;
}
function soilFreshnessDays() {
  return getConfigNumber('soil_data_freshness_days', 90);
}
function ndviFreshnessDays() {
  // Kharif window is the tighter and current default; a per-season selector
  // can be layered on top later without touching this loader.
  return getConfigNumber('ndvi_staleness_days_kharif', 7);
}

// SSOT INTERPRETATION FUNCTIONS

// Interpret NDVI value to canonical status
export function interpretNDVI(value: number | null | undefined): NDVIStatus {
  if (value === null || value === undefined || isNaN(value)) {
    return NDVIStatus.UNKNOWN;
  }
  const t = ndviThresholds();
  if (!t) return NDVIStatus.UNKNOWN;
  if (value >= t.EXCELLENT) return NDVIStatus.EXCELLENT;
  if (value >= t.GOOD) return NDVIStatus.GOOD;
  if (value >= t.MODERATE) return NDVIStatus.MODERATE;
  if (value >= t.POOR) return NDVIStatus.POOR;
  return NDVIStatus.CRITICAL;
}

// Interpret nitrogen value to canonical level
export function interpretNitrogen(value: number | null | undefined): SoilNutrientLevel {
  if (value === null || value === undefined || isNaN(value)) {
    return SoilNutrientLevel.UNKNOWN;
  }
  const t = soilThresholds()?.NITROGEN;
  if (!t) return SoilNutrientLevel.UNKNOWN;
  if (value >= t.HIGH) return SoilNutrientLevel.HIGH;
  if (value >= t.ADEQUATE) return SoilNutrientLevel.ADEQUATE;
  if (value >= t.LOW) return SoilNutrientLevel.LOW;
  return SoilNutrientLevel.CRITICAL;
}

// Interpret phosphorus value to canonical level
export function interpretPhosphorus(value: number | null | undefined): SoilNutrientLevel {
  if (value === null || value === undefined || isNaN(value)) {
    return SoilNutrientLevel.UNKNOWN;
  }
  const t = soilThresholds()?.PHOSPHORUS;
  if (!t) return SoilNutrientLevel.UNKNOWN;
  if (value >= t.HIGH) return SoilNutrientLevel.HIGH;
  if (value >= t.ADEQUATE) return SoilNutrientLevel.ADEQUATE;
  if (value >= t.LOW) return SoilNutrientLevel.LOW;
  return SoilNutrientLevel.CRITICAL;
}

// Interpret potassium value to canonical level
export function interpretPotassium(value: number | null | undefined): SoilNutrientLevel {
  if (value === null || value === undefined || isNaN(value)) {
    return SoilNutrientLevel.UNKNOWN;
  }
  const t = soilThresholds()?.POTASSIUM;
  if (!t) return SoilNutrientLevel.UNKNOWN;
  if (value >= t.HIGH) return SoilNutrientLevel.HIGH;
  if (value >= t.ADEQUATE) return SoilNutrientLevel.ADEQUATE;
  if (value >= t.LOW) return SoilNutrientLevel.LOW;
  return SoilNutrientLevel.CRITICAL;
}

// Calculate water stress level from NDVI and rainfall — thresholds from
// system_config `water_stress_thresholds` only; UNKNOWN when not configured.
export function calculateWaterStress(
  ndviValue: number | null | undefined,
  recentRainfall: number | null | undefined
): WaterStressLevel {
  if (ndviValue === null || ndviValue === undefined || !Number.isFinite(ndviValue)) {
    return WaterStressLevel.UNKNOWN;
  }
  const t = waterStressThresholds();
  if (!t) return WaterStressLevel.UNKNOWN;
  const rainfall = typeof recentRainfall === 'number' && Number.isFinite(recentRainfall) ? recentRainfall : null;
  if (rainfall !== null && ndviValue < t.SEVERE.ndvi_below && rainfall < t.SEVERE.rain_below_mm) return WaterStressLevel.SEVERE;
  if (rainfall !== null && ndviValue < t.MODERATE.ndvi_below && rainfall < t.MODERATE.rain_below_mm) return WaterStressLevel.MODERATE;
  if (ndviValue < t.MILD.ndvi_below) return WaterStressLevel.MILD;
  return WaterStressLevel.NONE;
}

// Calculate NDVI trend from historical readings
export function calculateNDVITrend(
  readings: { value: number; date: string }[]
): NDVITrend {
  if (!readings || readings.length < 2) {
    return NDVITrend.UNKNOWN;
  }
  
  const recentAvg = readings.slice(0, 3).reduce((sum, r) => sum + (r.value || 0), 0) / Math.min(3, readings.length);
  const olderCount = Math.min(3, readings.length - 3);
  
  if (olderCount <= 0) return NDVITrend.UNKNOWN;
  
  const olderAvg = readings.slice(3, 6).reduce((sum, r) => sum + (r.value || 0), 0) / olderCount;
  
  if (olderAvg <= 0) return NDVITrend.UNKNOWN;
  
  const change = (recentAvg - olderAvg) / olderAvg;
  
  if (change > 0.05) return NDVITrend.IMPROVING;
  if (change < -0.05) return NDVITrend.DECLINING;
  return NDVITrend.STABLE;
}

// TYPE DEFINITIONS - AUTHORITATIVE LAND STATE

export interface AuthoritativeLandState {
  // Identity
  land_id: string;
  tenant_id: string;
  farmer_id: string;
  
  // Land Properties
  land_name: string;
  area_hectares: number;
  area_acres: number;
  latitude: number | null;
  longitude: number | null;
  district: string | null;
  state: string | null;
  
  // Crop Schedule (AUTHORITATIVE) — PR-4d: extended with canonical identity
  crop: {
    current_crop: string | null;
    crop_code: string | null;
    crop_id: string | null;               // lands.current_crop_id (uuid, canonical)
    variety_id: string | null;            // lands.current_crop_variety_id or crop_schedules.variety_id
    variety_name: string | null;          // crop_schedules.crop_variety
    growth_stage: string | null;
    stage_uuid: string | null;            // phenology RPC > lands.stage_uuid (F4)
    cultivation_method: string | null;    // F1: crop_schedules.cultivation_method lane
    stage_source_authoritative: string | null; // lands.stage_source ('phenology_ssot' | 'planting_date' | ...)
    stage_resolved_at: string | null;     // lands.stage_resolved_at
    days_since_sowing: number | null;     // precomputed lands.das when present, else computed
    precomputed_das: number | null;       // raw lands.das (null when not persisted)
    sowing_date: string | null;
    planting_date: string | null;         // lands.planting_date
    last_sowing_date: string | null;      // lands.last_sowing_date
    transplant_date: string | null;       // lands.transplant_date ?? crop_schedules.transplant_date
    crop_cycle: string | null;            // lands.crop_cycle
    current_gdd: number | null;           // lands.current_gdd
    expected_harvest_date: string | null;
    schedule_status: string | null;
  };
  
  // Soil Health (AUTHORITATIVE)
  soil: {
    ph: number | null;
    organic_carbon: number | null;
    nitrogen_kg_per_ha: number | null;
    phosphorus_kg_per_ha: number | null;
    potassium_kg_per_ha: number | null;
    texture: string | null;
    test_date: string | null;
    test_age_days: number | null;
    data_fresh: boolean;
  };
  
  // NDVI / Satellite (AUTHORITATIVE)
  ndvi: {
    latest_value: number | null;
    latest_date: string | null;
    trend: NDVITrend;
    age_days: number | null;
    history: { value: number; date: string }[];
    data_fresh: boolean;
    evidence?: unknown;
    decision_grade?: unknown;
    trend_method_mixed?: boolean;
  };
  
  // Weather (AUTHORITATIVE)
  weather: {
    temperature: number | null;
    humidity: number | null;
    rainfall_last_24h: number | null;
    rain_probability: number | null;
    wind_speed: number | null;
    data_timestamp: string | null;
    data_age_hours: number | null;
    data_fresh: boolean;
    data_source?: string | null;
    /** D7 — Environmental Intelligence derived namespace (additive) */
    derived?: EnvDerivedNamespace;
  };
  
  // Derived Metrics - SSOT INTERPRETATIONS
  derived: {
    // NDVI interpretation - SSOT
    ndvi_status: NDVIStatus;
    
    // Soil interpretation - SSOT
    nitrogen_level: SoilNutrientLevel;
    phosphorus_level: SoilNutrientLevel;
    potassium_level: SoilNutrientLevel;
    
    // Water stress - SSOT
    water_stress_level: WaterStressLevel;
    
    // Legacy fields for backward compatibility
    crop_health_status: 'excellent' | 'good' | 'moderate' | 'poor' | 'critical' | 'unknown';
    
    // Data quality
    data_completeness_score: number; // 0-100
    data_freshness_score: number; // 0-100
    critical_missing: string[];
  };
  
  // Metadata
  loaded_at: string;
  sources_available: string[];
  sources_missing: string[];
}

export interface StateLoadingResult {
  success: boolean;
  state: AuthoritativeLandState | null;
  error?: string;
  loading_time_ms: number;
}

// D7 — ENVIRONMENTAL INTELLIGENCE DERIVED NAMESPACE
export interface EnvDerivedNamespace {
  et0: number | null;
  et0_method: string | null;
  vpd: number | null;
  gdd_cumulative: number | null;
  lwd_est: number | null;
  spray_score: number | null;
  frost_risk: number | null;
  heat_stress_dh: number | null;
  cold_stress_dh: number | null;
  water_deficit: number | null;
  root_depletion: number | null;
  raw_mm: number | null;
  taw_mm: number | null;
  irrigation_urgency: string | null;
  harvest_window: number | null;
  confidence: number | null;
  as_of: string | null;
  active_episodes: { risk_code: string; phase: string; current_value: number | null; confidence: number | null }[];
}

// MAIN LOADER FUNCTION

export async function loadAuthoritativeLandState(
  landId: string,
  farmerId: string,
  tenantId: string
): Promise<StateLoadingResult> {
  const startTime = Date.now();
  
  console.log(`📊 [AuthoritativeStateLoader] Loading state for land: ${landId}`);
  
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );
  
  try {
    // PARALLEL DATA LOADING - Query all authoritative tables simultaneously
    const [
      landResult,
      cropScheduleResult,
      soilHealthResult,
      ndviResult,
      weatherResult,
      phenologyResult,
      landWeatherStateResult,
      gddDailyResult,
      riskEpisodesResult
    ] = await Promise.all([
      // 1. Land base data — PR-4d: pull the authoritative SSOT columns
      supabase
        .from('lands')
        .select(
          'id, name, area_acres, center_lat, center_lon, farmer_id, tenant_id, ' +
          'district_id, state_id, soil_type, irrigation_type, water_source, cultivation_date, ' +
          'das, stage_uuid, crop_stage, stage_source, stage_resolved_at, ' +
          'current_crop, current_crop_id, current_crop_variety_id, ' +
          'planting_date, last_sowing_date, transplant_date, crop_cycle, current_gdd'
        )
        .eq('id', landId)
        .eq('farmer_id', farmerId)
        .eq('tenant_id', tenantId)
        .single(),

      // 2. Crop schedule (active season) — PR-4d: include variety_id,
      supabase
        .from('crop_schedules')
        .select('crop_name, crop_variety, variety_id, cultivation_method, sowing_date, transplant_date, stages_covered, expected_harvest_date, status, is_active')
        .eq('land_id', landId)
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      
      // 3. Soil health (latest test) — FIXED: soil_texture → texture
      supabase
        .from('soil_health')
        .select('ph_level, organic_carbon, nitrogen_kg_per_ha, phosphorus_kg_per_ha, potassium_kg_per_ha, texture, test_date, created_at')
        .eq('land_id', landId)
        .order('test_date', { ascending: false })
        .limit(1)
        .maybeSingle(),
      
      // 4. NDVI — v2.2 (audit F-4): read the DECISION-GRADE view, never raw
      //    ndvi_data ordered by `date`. Raw ndvi_data interleaves Sentinel-1
      //    rows (ndvi_value NULL) with optical rows; ordering by date made the
      //    newest radar row hide a valid optical value and turned it into 0 in
      //    the trend. v_ndvi_decision_grade = observed, optical, quality >= 0.55,
      //    with acquisition_date / age_days / is_fresh precomputed.
      supabase
        .from('v_ndvi_decision_grade')
        .select('ndvi_value, acquisition_date, quality_score, confidence_level, ndre_value, ndmi_value, uniformity_cv, age_days, is_fresh, effective_pixel_count, coverage_weighted_purity, ndvi_spatial_se, evidence_confidence, measurement_status, spatial_stat_method')
        .eq('land_id', landId)
        .order('acquisition_date', { ascending: false })
        .limit(10),
      
      // 5. Weather data — the land's own weather cell (see loadLandCellWeather)
      loadLandCellWeather(supabase, landId).then((data) => ({ data })),

      // 6. PR-1 · Crop-stage SSOT — variety-aware phenology resolver.
      supabase.rpc('resolve_crop_phenology_for_land', { p_land_id: landId }),

      // 7. D7 · Environmental Intelligence derived state (additive, non-breaking)
      supabase
        .from('land_weather_state')
        .select('metric_date, et0_mm, et0_pm, et0_method, vpd_kpa, lwd_est_hours, spray_score, frost_risk_score, heat_stress_dh, cold_stress_dh, water_deficit_mm, root_depletion_mm, raw_mm, taw_mm, irrigation_urgency, harvest_window_score, confidence')
        .eq('land_id', landId)
        .order('metric_date', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('land_gdd_daily')
        .select('cumulative_gdd, obs_date')
        .eq('land_id', landId)
        .order('obs_date', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('risk_episodes')
        .select('risk_code, phase, current_value, confidence')
        .eq('land_id', landId)
        .neq('phase', 'ended')
        .limit(20)
    ]);
    
    // VALIDATE LAND ACCESS
    if (landResult.error || !landResult.data) {
      console.error(`❌ [AuthoritativeStateLoader] Land not found or access denied: ${landId}`);
      return {
        success: false,
        state: null,
        error: 'Land not found or access denied',
        loading_time_ms: Date.now() - startTime
      };
    }
    
    // Supabase generated types may lag newly-added lands SSOT columns and
    const land: any = landResult.data as any;
    const now = new Date();
    
    // PROCESS CROP SCHEDULE
    const cropSchedule = cropScheduleResult.data;
    const precomputedDas: number | null =
      typeof (land as any)?.das === 'number' ? (land as any).das : null;
    const anchorSowingDate: string | null =
      (land as any)?.planting_date ??
      (land as any)?.last_sowing_date ??
      cropSchedule?.transplant_date ??
      (land as any)?.transplant_date ??
      cropSchedule?.sowing_date ??
      null;

    let daysSinceSowing: number | null = precomputedDas;
    if (daysSinceSowing === null && anchorSowingDate) {
      const sowingDate = new Date(anchorSowingDate);
      daysSinceSowing = Math.floor((now.getTime() - sowingDate.getTime()) / (1000 * 60 * 60 * 24));
    }
    
    // PROCESS SOIL HEALTH
    const soilHealth = soilHealthResult.data;
    let soilTestAgeDays: number | null = null;
    let soilDataFresh = false;
    
    if (soilHealth?.test_date) {
      const testDate = new Date(soilHealth.test_date);
      soilTestAgeDays = Math.floor((now.getTime() - testDate.getTime()) / (1000 * 60 * 60 * 24));
      soilDataFresh = soilTestAgeDays <= soilFreshnessDays();
    }
    
    // PROCESS NDVI DATA WITH SSOT INTERPRETATION
    const ndviReadings = ndviResult.data || [];
    let ndviLatest: number | null = null;
    let ndviEvidence: Record<string, unknown> | null = null;
    let ndviDecisionGrade = false;
    let ndviLatestDate: string | null = null;
    let ndviAgeDays: number | null = null;
    let ndviDataFresh = false;
    
    // v2.2: the view guarantees ndvi_value IS NOT NULL and optical source;
    // keep a defensive null filter so a schema regression can never feed
    // NULL/0 into the trend again (audit F-4).
    const ndviOptical = ndviReadings.filter(
      (r: any) => r.ndvi_value !== null && r.ndvi_value !== undefined && r.acquisition_date
    );
    if (ndviOptical.length > 0) {
      ndviLatest = Number(ndviOptical[0].ndvi_value);
      ndviLatestDate = ndviOptical[0].acquisition_date;   // TRUE acquisition date
      
      if (ndviLatestDate) {
        const latestDate = new Date(ndviLatestDate);
        ndviAgeDays = Math.floor((now.getTime() - latestDate.getTime()) / (1000 * 60 * 60 * 24));
        ndviDataFresh = ndviAgeDays <= ndviFreshnessDays();
      }

      // v3 SPATIAL SUPPORT. On a 10-guntha field a Sentinel-2 statistic may
      // rest on only a few effective pixels; EPC says how many. A number
      // with EPC 2.4 is not the same evidence as the same number with EPC
      // 9.6, and a prescriptive alert must not treat them alike.
      // EPC >= 8 is the published anchor (Sitokonstantinou et al. 2020);
      // the lower bands are the pipeline's engineering rules, carried here
      // verbatim rather than re-invented.
      const top: any = ndviOptical[0];
      ndviEvidence = {
        effectivePixelCount: top.effective_pixel_count ?? null,
        purity: top.coverage_weighted_purity ?? null,
        spatialSE: top.ndvi_spatial_se ?? null,
        confidence: top.evidence_confidence ?? 'unrated',
        status: top.measurement_status ?? 'PRE_V3_NO_EPC',
        method: top.spatial_stat_method ?? 'pixel_mask_legacy',
      };
      // Weak or unrated spatial support can inform, but must never be the
      // sole basis of a prescriptive agronomic action.
      ndviDecisionGrade = (top.evidence_confidence === 'high' ||
                           top.evidence_confidence === 'medium');
    }
    
    // NDVI trend over REAL optical acquisitions only (no zero-filled rows).
    // Trend across mixed extraction methods is not comparable: a v2.2
    // unweighted mean and a v3 coverage-weighted mean measure different
    // things on a small field. Prefer a single-method series.
    const dominantMethod = ndviOptical[0]?.spatial_stat_method ?? null;
    const sameMethod = ndviOptical.filter(
      (r: any) => (r.spatial_stat_method ?? null) === dominantMethod
    );
    const trendSource = sameMethod.length >= 3 ? sameMethod : ndviOptical;
    const ndviMethodMixed = sameMethod.length < ndviOptical.length;

    const ndviHistory = trendSource.slice(0, 6).map((r: any) => ({
      value: Number(r.ndvi_value),
      date: r.acquisition_date
    }));
    const ndviTrend = calculateNDVITrend(ndviHistory);
    
    // PROCESS WEATHER DATA
    // 2026-12-04 — read by lands.cell_key from the persistent tables. Rain is
    // the measured 24-hour total or null; a missing value is never turned into 0.
    const cellWeather: LandCellWeather | null = (weatherResult as any)?.data ?? null;
    let weather: any = null;
    let weatherAgeHours: number | null = null;
    let weatherDataFresh = false;
    const weatherSource: string = cellWeather?.source ?? 'UNKNOWN';

    if (cellWeather && (cellWeather.current || cellWeather.rain_24h_mm !== null)) {
      weather = {
        temperature_celsius: cellWeather.current?.temperature_celsius ?? null,
        humidity_percent: cellWeather.current?.humidity_percent ?? null,
        rainfall_mm: cellWeather.rain_24h_mm,
        wind_speed_kmh: cellWeather.current?.wind_speed_kmh ?? null,
        observation_date: cellWeather.observed_at,
        land_id: landId,
        metadata: {
          humidity: cellWeather.current?.humidity_percent ?? null,
          rainfall: cellWeather.rain_24h_mm,
          rainfall_last_24h: cellWeather.rain_24h_mm,
          rain_probability: null,
          wind_speed: cellWeather.current?.wind_speed_kmh ?? null,
          uv_index: cellWeather.current?.uv_index ?? null,
          weather_main: cellWeather.current?.weather_main ?? null,
          source: cellWeather.source,
          cell_key: cellWeather.cell_key,
          status: cellWeather.status,
          reason: cellWeather.reason,
          rain_status: cellWeather.rain_status,
          rain_reason: cellWeather.rain_reason,
          rain_as_of: cellWeather.rain_as_of,
        }
      };
    } else {
      console.log(`🌤️ [AuthoritativeStateLoader] Weather unknown for land ${landId} (reason: ${cellWeather?.reason ?? 'WEATHER_READ_FAILED'})`);
    }
    
    // Parse metadata for humidity, rainfall, wind etc. if available
    const weatherMeta = (weather as any)?.metadata as any || {};
    
    if ((weather as any)?.observation_date) {
      const fetchedAt = new Date((weather as any).observation_date);
      weatherAgeHours = Math.floor((now.getTime() - fetchedAt.getTime()) / (1000 * 60 * 60));
      weatherDataFresh = weatherAgeHours <= weatherFreshnessHours();
    }
    
    // CALCULATE DERIVED METRICS USING SSOT INTERPRETATION FUNCTIONS
    const sourcesAvailable: string[] = [];
    const sourcesMissing: string[] = [];
    
    if (cropSchedule) sourcesAvailable.push('crop_schedule'); else sourcesMissing.push('crop_schedule');
    if (soilHealth) sourcesAvailable.push('soil_health'); else sourcesMissing.push('soil_health');
    if (ndviReadings.length > 0) sourcesAvailable.push('ndvi'); else sourcesMissing.push('ndvi');
    if (weather) sourcesAvailable.push('weather'); else sourcesMissing.push('weather');
    
    const dataCompletenessScore = (sourcesAvailable.length / 4) * 100;
    
    // Freshness score (average of fresh data points)
    const freshnessPoints = [
      soilDataFresh ? 1 : 0,
      ndviDataFresh ? 1 : 0,
      weatherDataFresh ? 1 : 0,
      cropSchedule ? 1 : 0 // Schedule is either current or not
    ];
    const dataFreshnessScore = (freshnessPoints.reduce((a, b) => a + b, 0) / 4) * 100;
    
    // SSOT INTERPRETATION: Use interpretation functions
    const ndviStatus = interpretNDVI(ndviLatest);
    const nitrogenLevel = interpretNitrogen(soilHealth?.nitrogen_kg_per_ha);
    const phosphorusLevel = interpretPhosphorus(soilHealth?.phosphorus_kg_per_ha);
    const potassiumLevel = interpretPotassium(soilHealth?.potassium_kg_per_ha);
    const waterStressLevel = calculateWaterStress(ndviLatest, weatherMeta?.rainfall ?? weatherMeta?.rainfall_last_24h ?? null);
    
    // Legacy crop health status mapping
    const cropHealthMap: Record<NDVIStatus, 'excellent' | 'good' | 'moderate' | 'poor' | 'critical' | 'unknown'> = {
      [NDVIStatus.EXCELLENT]: 'excellent',
      [NDVIStatus.GOOD]: 'good',
      [NDVIStatus.MODERATE]: 'moderate',
      [NDVIStatus.POOR]: 'poor',
      [NDVIStatus.CRITICAL]: 'critical',
      [NDVIStatus.UNKNOWN]: 'unknown'
    };
    
    // Critical missing data
    const criticalMissing: string[] = [];
    if (!cropSchedule) criticalMissing.push('No active crop schedule');
    if (!soilDataFresh && soilHealth) criticalMissing.push('Soil test outdated');
    if (!ndviDataFresh && ndviReadings.length > 0) criticalMissing.push('NDVI data stale');
    if (!weatherDataFresh && weather) criticalMissing.push('Weather data stale');
    if (!soilHealth) criticalMissing.push('No soil test data');
    
    // BUILD AUTHORITATIVE STATE OBJECT
    const phenologyRow: any = Array.isArray(phenologyResult?.data)
      ? (phenologyResult.data[0] ?? null)
      : (phenologyResult?.data ?? null);
    if (phenologyResult?.error) {
      console.warn('⚠️ [AuthoritativeStateLoader] resolve_crop_phenology RPC failed:', phenologyResult.error?.message);
    }

    // PR-4d: stage precedence — RPC row > persisted lands.crop_stage.
    const computedGrowthStage: string | null =
      phenologyRow?.growth_stage
        ?? phenologyRow?.stage_code
        ?? (land as any)?.crop_stage
        ?? null;
    const stageSource: 'phenology_rpc' | 'lands_persisted' | 'UNKNOWN' =
      (phenologyRow?.growth_stage || phenologyRow?.stage_code)
        ? 'phenology_rpc'
        : ((land as any)?.crop_stage ? 'lands_persisted' : 'UNKNOWN');
    console.log(
      `🌱 [AuthoritativeStateLoader] growth_stage=${computedGrowthStage ?? 'null'} ` +
      `source=${stageSource} das=${daysSinceSowing ?? 'n/a'} ` +
      `precomputed_das=${precomputedDas ?? 'n/a'} ` +
      `stage_uuid=${(land as any)?.stage_uuid ?? 'n/a'} ` +
      `(PR-4d: SSOT-only; lands.das/stage_uuid preferred)`
    );


    const authoritativeState: AuthoritativeLandState = {
      land_id: land.id,
      tenant_id: tenantId,
      farmer_id: farmerId,
      land_name: land.name,
      // FIXED: area_acres is the DB column; compute hectares from it
      area_hectares: (land.area_acres || 0) / 2.471,
      area_acres: land.area_acres || 0,
      // FIXED: latitude/longitude → center_lat/center_lon
      latitude: land.center_lat ?? null,
      longitude: land.center_lon ?? null,
      district: null,
      state: null,
      
      crop: {
        // PR-4d: prefer canonical text label from phenology RPC / lands, fall back
        // to schedule mirror only when the FK-driven sources are absent.
        current_crop: phenologyRow?.crop_code ?? (land as any)?.current_crop ?? cropSchedule?.crop_name ?? null,
        crop_code: phenologyRow?.crop_code ?? null,
        crop_id: (land as any)?.current_crop_id ?? null,
        variety_id: (land as any)?.current_crop_variety_id ?? cropSchedule?.variety_id ?? null,
        variety_name: cropSchedule?.crop_variety ?? null,
        growth_stage: computedGrowthStage,
        // F4 (2026-07-29): phenology RPC is the stage authority; lands.stage_uuid
        // is only a persisted mirror and may lag a biological transition.
        stage_uuid: phenologyRow?.stage_uuid ?? (land as any)?.stage_uuid ?? null,
        // F1 (2026-07-29): cultivation lane is part of the authoritative state.
        cultivation_method: (
          phenologyRow?.cultivation_method
          ?? (cropSchedule as any)?.cultivation_method
          ?? null
        ) ? String(phenologyRow?.cultivation_method ?? (cropSchedule as any)?.cultivation_method).toLowerCase() : null,
        stage_source_authoritative: (land as any)?.stage_source ?? stageSource,
        stage_resolved_at: (land as any)?.stage_resolved_at ?? null,
        days_since_sowing: daysSinceSowing,
        precomputed_das: precomputedDas,
        sowing_date: anchorSowingDate ?? cropSchedule?.sowing_date ?? null,
        planting_date: (land as any)?.planting_date ?? null,
        last_sowing_date: (land as any)?.last_sowing_date ?? null,
        transplant_date: (land as any)?.transplant_date ?? cropSchedule?.transplant_date ?? null,
        crop_cycle: (land as any)?.crop_cycle ?? null,
        current_gdd: typeof (land as any)?.current_gdd === 'number' ? (land as any).current_gdd : null,
        expected_harvest_date: cropSchedule?.expected_harvest_date || null,
        schedule_status: cropSchedule?.status || null
      },
      
      soil: {
        ph: soilHealth?.ph_level ?? null,
        organic_carbon: soilHealth?.organic_carbon ?? null,
        nitrogen_kg_per_ha: soilHealth?.nitrogen_kg_per_ha ?? null,
        phosphorus_kg_per_ha: soilHealth?.phosphorus_kg_per_ha ?? null,
        potassium_kg_per_ha: soilHealth?.potassium_kg_per_ha ?? null,
        texture: soilHealth?.texture ?? null, // FIXED: soil_texture → texture
        test_date: soilHealth?.test_date ?? null,
        test_age_days: soilTestAgeDays,
        data_fresh: soilDataFresh
      },
      
      ndvi: {
        latest_value: ndviLatest,
        latest_date: ndviLatestDate,
        trend: ndviTrend,
        age_days: ndviAgeDays,
        history: ndviHistory,
        data_fresh: ndviDataFresh,
        // v3 evidence layer. MEASUREMENT (latest_value) and EVIDENCE
        // (below) are deliberately separate: rules may read the number
        // freely, but must check decision_grade before prescribing an
        // action on it. trend_method_mixed=true means the history spans
        // two extraction methods and the slope is not comparable.
        evidence: ndviEvidence,
        decision_grade: ndviDecisionGrade,
        trend_method_mixed: ndviMethodMixed
      },
      
      weather: {
        derived: buildEnvDerived(
          (landWeatherStateResult as any)?.data ?? null,
          (gddDailyResult as any)?.data ?? null,
          (riskEpisodesResult as any)?.data ?? null,
        ),
        temperature: (weather as any)?.temperature_celsius ?? weatherMeta?.temperature ?? null,
        humidity: (weather as any)?.humidity_percent ?? weatherMeta?.humidity ?? null,
        rainfall_last_24h: (weather as any)?.rainfall_mm ?? weatherMeta?.rainfall ?? weatherMeta?.rainfall_last_24h ?? null,
        rain_probability: weatherMeta?.rain_probability ?? null,
        wind_speed: (weather as any)?.wind_speed_kmh ?? weatherMeta?.wind_speed ?? null,
        data_timestamp: (weather as any)?.observation_date ?? null,
        data_age_hours: weatherAgeHours,
        data_fresh: weatherDataFresh,
        data_source: weatherSource
      },
      
      // SSOT INTERPRETATIONS
      derived: {
        ndvi_status: ndviStatus,
        nitrogen_level: nitrogenLevel,
        phosphorus_level: phosphorusLevel,
        potassium_level: potassiumLevel,
        water_stress_level: waterStressLevel,
        crop_health_status: cropHealthMap[ndviStatus],
        data_completeness_score: dataCompletenessScore,
        data_freshness_score: dataFreshnessScore,
        critical_missing: criticalMissing
      },
      
      loaded_at: now.toISOString(),
      sources_available: sourcesAvailable,
      sources_missing: sourcesMissing
    };
    
    const loadingTime = Date.now() - startTime;
    console.log(`✅ [AuthoritativeStateLoader] State loaded in ${loadingTime}ms`);
    console.log(`   Sources: ${sourcesAvailable.join(', ')} | Missing: ${sourcesMissing.join(', ')}`);
    console.log(`   NDVI: ${ndviLatest} → ${ndviStatus} | Water Stress: ${waterStressLevel}`);
    console.log(`   Soil N: ${nitrogenLevel}, P: ${phosphorusLevel}, K: ${potassiumLevel}`);
    
    return {
      success: true,
      state: authoritativeState,
      loading_time_ms: loadingTime
    };
    
  } catch (error) {
    console.error(`❌ [AuthoritativeStateLoader] Error loading state:`, error);
    return {
      success: false,
      state: null,
      error: error instanceof Error ? error.message : 'Unknown error',
      loading_time_ms: Date.now() - startTime
    };
  }
}

// CONFIDENCE CALCULATION - Based on data completeness and freshness

export function calculateDecisionConfidence(
  state: AuthoritativeLandState,
  rulesMatched: number,
  ruleConfidenceSum: number
): { 
  final_confidence: number; 
  confidence_breakdown: {
    data_completeness: number;
    data_freshness: number;
    rule_strength: number;
  };
  can_advise: boolean;
  reason?: string;
} {
  const dataCompleteness = state.derived.data_completeness_score / 100;
  const dataFreshness = state.derived.data_freshness_score / 100;
  const ruleStrength = rulesMatched > 0 ? ruleConfidenceSum / rulesMatched : 0;
  
  // Weighted confidence calculation
  // 40% data completeness, 30% freshness, 30% rule match strength
  const finalConfidence = (dataCompleteness * 0.4) + (dataFreshness * 0.3) + (ruleStrength * 0.3);
  
  // Minimum thresholds for advice
  const canAdvise = dataCompleteness >= 0.25 && rulesMatched > 0;
  
  let reason: string | undefined;
  if (!canAdvise) {
    if (dataCompleteness < 0.25) {
      reason = 'Insufficient data to provide reliable advice';
    } else if (rulesMatched === 0) {
      reason = 'No applicable rules found for this situation';
    }
  }
  
  return {
    final_confidence: finalConfidence,
    confidence_breakdown: {
      data_completeness: dataCompleteness,
      data_freshness: dataFreshness,
      rule_strength: ruleStrength
    },
    can_advise: canAdvise,
    reason
  };
}

// STRUCTURED FOLLOW-UP QUESTION GENERATOR

export interface StructuredQuestion {
  fact_type: string;
  question_key: string;  // Language-neutral key for translation
  options: { value: string; label_key: string }[];  // Language-neutral keys
  why_needed: string;
  priority: 'critical' | 'important' | 'helpful';
}

export function generateMissingDataQuestions(
  state: AuthoritativeLandState | null,
  missingFacts: string[]
): StructuredQuestion[] {
  const questions: StructuredQuestion[] = [];
  
  // Crop not known
  if (!state?.crop.current_crop || missingFacts.includes('crop')) {
    questions.push({
      fact_type: 'current_crop',
      question_key: 'QUESTION_WHICH_CROP',
      options: [
        { value: 'sugarcane', label_key: 'CROP_SUGARCANE' },
        { value: 'wheat', label_key: 'CROP_WHEAT' },
        { value: 'cotton', label_key: 'CROP_COTTON' },
        { value: 'rice', label_key: 'CROP_RICE' }
      ],
      why_needed: 'Required to provide crop-specific recommendations',
      priority: 'critical'
    });
  }
  
  // Soil moisture not known
  if (!state?.soil.ph || missingFacts.includes('soil_moisture')) {
    questions.push({
      fact_type: 'soil_moisture',
      question_key: 'QUESTION_SOIL_MOISTURE',
      options: [
        { value: 'dry', label_key: 'SOIL_DRY' },
        { value: 'moist', label_key: 'SOIL_MOIST' },
        { value: 'wet', label_key: 'SOIL_WET' },
        { value: 'waterlogged', label_key: 'SOIL_WATERLOGGED' }
      ],
      why_needed: 'Required for irrigation and fertilizer recommendations',
      priority: 'important'
    });
  }
  
  // Symptom severity not known
  if (missingFacts.includes('severity')) {
    questions.push({
      fact_type: 'symptom_severity',
      question_key: 'QUESTION_SEVERITY',
      options: [
        { value: 'few_plants', label_key: 'SEVERITY_FEW' },
        { value: 'one_patch', label_key: 'SEVERITY_PATCH' },
        { value: 'many_patches', label_key: 'SEVERITY_MANY' },
        { value: 'entire_field', label_key: 'SEVERITY_ENTIRE' }
      ],
      why_needed: 'Required to determine urgency and treatment intensity',
      priority: 'critical'
    });
  }
  
  // Days since sowing not known
  if (!state?.crop.days_since_sowing || missingFacts.includes('crop_age')) {
    questions.push({
      fact_type: 'days_since_sowing',
      question_key: 'QUESTION_CROP_AGE',
      options: [
        { value: '0-15', label_key: 'AGE_0_15' },
        { value: '15-30', label_key: 'AGE_15_30' },
        { value: '30-60', label_key: 'AGE_30_60' },
        { value: '60-90', label_key: 'AGE_60_90' },
        { value: '90+', label_key: 'AGE_90_PLUS' }
      ],
      why_needed: 'Required for growth stage-specific recommendations',
      priority: 'important'
    });
  }
  
  // Sort by priority
  const priorityOrder = { 'critical': 0, 'important': 1, 'helpful': 2 };
  questions.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);
  
  return questions.slice(0, 3); // Maximum 3 questions at a time
}

// Export version for consumers to verify SSOT compliance
export { AUTHORITATIVE_STATE_LOADER_VERSION as VERSION };


// D7 — build the environmental derived namespace from land_weather_state +
// land_gdd_daily + risk_episodes. Raw weather fields above stay untouched.
function buildEnvDerived(lws: any, gdd: any, episodes: any[] | null): EnvDerivedNamespace {
  const n = (v: any): number | null => {
    if (v === null || v === undefined || v === '') return null;
    const x = Number(v);
    return Number.isFinite(x) ? x : null;
  };
  return {
    et0: n(lws?.et0_pm) ?? n(lws?.et0_mm),
    et0_method: lws?.et0_method ?? null,
    vpd: n(lws?.vpd_kpa),
    gdd_cumulative: n(gdd?.cumulative_gdd),
    lwd_est: n(lws?.lwd_est_hours),
    spray_score: n(lws?.spray_score),
    frost_risk: n(lws?.frost_risk_score),
    heat_stress_dh: n(lws?.heat_stress_dh),
    cold_stress_dh: n(lws?.cold_stress_dh),
    water_deficit: n(lws?.water_deficit_mm),
    root_depletion: n(lws?.root_depletion_mm),
    raw_mm: n(lws?.raw_mm),
    taw_mm: n(lws?.taw_mm),
    irrigation_urgency: lws?.irrigation_urgency ?? null,
    harvest_window: n(lws?.harvest_window_score),
    confidence: n(lws?.confidence),
    as_of: lws?.metric_date ?? null,
    active_episodes: (episodes || []).map((e: any) => ({
      risk_code: String(e.risk_code || ''),
      phase: String(e.phase || ''),
      current_value: n(e.current_value),
      confidence: n(e.confidence),
    })),
  };
}
