// =====================================================
// field-outlook-store.ts — THE DAILY FIELD OUTLOOK OF EVERY FIELD WITH A CROP
// =====================================================
// CHANGE LOG
// 2027-01-02 — created. Once per run, for every land that has a crop in the field, the outlook
//   (field-outlook.ts) is worked out from what this run already holds — the soil water account, the
//   satellite water check, the optical passes — plus two reads of its own: the daily forecast of the
//   land's weather cell and the waterings the engine booked by itself. It is stored in
//   public.land_field_outlook (one row per land per IST day).
//   RECORD ONLY: nothing reads this table yet. No alert, card or decision changes with this file.
//   OFF until sci_method_registry holds an approved FIELD_OUTLOOK row: without it nothing is read
//   and nothing is stored. A failure here is logged and never stops the alert run.
// =====================================================

import type { MethodParams } from './config.ts';
import type { DerivedState, SatelliteWaterEvidence } from './env-derived.ts';
import { et0HargreavesForDay } from './weather/et0-hargreaves.ts';
import { UNVERIFIED_LOOKBACK_DAYS } from './weather/water-events.ts';
import {
  addDays, dailyForecast, fieldOutlook, istDate, suspectSceneDates,
  type CanopyPass, type FieldOutlook, type ForecastDay, type ForecastRow, type SceneDates,
} from './field-outlook.ts';

export const FIELD_OUTLOOK_TABLE = 'land_field_outlook';
/** crop_lifecycle_events.event_type of a watering the engine assumed (weather/assumed-irrigation.ts). */
const EVENT_IRRIGATION_ASSUMED = 'IRRIGATION_ASSUMED';

/** The part of a land's run context the outlook reads. */
export interface FieldOutlookContext {
  land_id: string;
  farmer_id: string;
  tenant_id: string;
  crop_code: string | null;
  derived: DerivedState;
  satellite_water: SatelliteWaterEvidence;
}

/** What the run knows about a land beside its context. */
export interface FieldOutlookLand {
  lat: number | null;
  lon: number | null;
  /** The day the crop was put on the field: the transplanting date when there is one, else the sowing date. */
  plantingDate: string | null;
}

/** The weather cell key the weather function writes forecasts under (weather/index.ts: one decimal on both axes). */
export function forecastCellKey(lat: number, lon: number): string {
  return `${lat.toFixed(1)},${lon.toFixed(1)}`;
}

const EVIDENCE_RANK: Record<string, number> = { high: 3, medium: 2, low: 1 };

/** v_ndvi_decision_grade rows of one land → passes. */
// deno-lint-ignore no-explicit-any
export function toCanopyPasses(rows: any[]): CanopyPass[] {
  // deno-lint-ignore no-explicit-any
  const n = (v: any) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  return (rows || []).filter((r) => r && r.acquisition_date).map((r) => ({
    date: String(r.acquisition_date).slice(0, 10),
    ndvi: n(r.ndvi_value),
    ndmi: n(r.ndmi_value),
    evidence_rank: EVIDENCE_RANK[String(r.evidence_confidence || '').toLowerCase()] ?? 0,
  }));
}

/** The outlook of one land from its run context. Pure. */
export function outlookForLand(
  ctx: FieldOutlookContext, land: FieldOutlookLand, days: ForecastDay[], passes: CanopyPass[], sceneDates: SceneDates,
  assumedWatering: boolean, todayIst: string, maxAgeDays: number, methods: MethodParams,
): FieldOutlook {
  const p = methods.fieldOutlook;
  const et0ByDate: Record<string, number | null> = {};
  for (const d of days) et0ByDate[d.date] = et0HargreavesForDay(d.tmax, d.tmin, land.lat, d.date, methods.et0Hargreaves);
  const extra = Number(p?.max_extrapolation_days);
  return fieldOutlook({
    water: {
      todayIst, asOf: ctx.derived.as_of, maxAgeDays,
      depletionMm: ctx.derived.root_depletion, rawMm: ctx.derived.raw_mm, tawMm: ctx.derived.taw_mm,
      etcMm: ctx.derived.etc, et0Mm: ctx.derived.et0, infiltrationCapMm: ctx.derived.infiltration_cap,
      days, et0ByDate, maxExtrapolationDays: Number.isFinite(extra) ? extra : null,
    },
    passes, sceneDates, plantingDate: land.plantingDate,
    satelliteWater: { verdict: ctx.satellite_water?.verdict ?? null, basis: ctx.satellite_water?.basis ?? null },
    assumedWateringInWindow: assumedWatering,
    params: p, methodVersion: methods.fieldOutlookVersion,
  });
}

/**
 * Reads the forecasts and the assumed waterings of the lands and stores one outlook row per land
 * for today (IST). `ndviRowsByLand` is every optical pass the run loaded, for ALL lands of the
 * tenant (the same-date scene check needs the fields around, crop or not).
 */
export async function recordFieldOutlooks(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  now: Date,
  contexts: FieldOutlookContext[],
  landInfo: Map<string, FieldOutlookLand>,
  // deno-lint-ignore no-explicit-any
  ndviRowsByLand: Map<string, any[]>,
  methods: MethodParams,
  maxAgeDays: number,
): Promise<number> {
  const lands = contexts.filter((c) => !!c.crop_code);
  if (lands.length === 0) return 0;
  const p = methods.fieldOutlook;
  const horizon = Number(p?.horizon_days);
  if (!p || !Number.isFinite(horizon) || horizon < 1) {
    console.log('[FIELD_OUTLOOK] off: no approved FIELD_OUTLOOK row with horizon_days');
    return 0;
  }
  try {
    const todayIst = istDate(now) as string;
    const ids = lands.map((c) => c.land_id);

    const keyByLand = new Map<string, string>();
    for (const c of lands) {
      const g = landInfo.get(c.land_id);
      if (g && g.lat !== null && g.lon !== null) keyByLand.set(c.land_id, forecastCellKey(g.lat, g.lon));
    }
    const keys = Array.from(new Set(keyByLand.values()));
    const rowsByKey = new Map<string, ForecastRow[]>();
    if (keys.length > 0) {
      // Bounds in UTC cover the IST days today+1 … today+horizon on both sides.
      const { data, error } = await supabase.from('weather_forecasts')
        .select('location_key, forecast_time, issued_at, data_source, temperature_max_celsius, temperature_min_celsius, humidity_percent, rain_probability_percent, rain_amount_mm, wind_speed_kmh')
        .in('location_key', keys).eq('forecast_type', 'daily')
        .gte('forecast_time', `${todayIst}T00:00:00Z`).lte('forecast_time', `${addDays(todayIst, horizon + 1)}T00:00:00Z`)
        .order('issued_at', { ascending: false }).limit(5000);
      if (error) console.warn(`[FIELD_OUTLOOK] forecast read failed: ${error.message}`);
      for (const r of (data ?? []) as Array<ForecastRow & { location_key: string }>) {
        if (!rowsByKey.has(r.location_key)) rowsByKey.set(r.location_key, []);
        rowsByKey.get(r.location_key)!.push(r);
      }
    }
    const daysByKey = new Map<string, ForecastDay[]>();
    for (const [k, rows] of rowsByKey) daysByKey.set(k, dailyForecast(rows, todayIst, horizon));

    const since = new Date(now.getTime() - UNVERIFIED_LOOKBACK_DAYS * 86400000).toISOString();
    const { data: assumedRows, error: assumedErr } = await supabase.from('crop_lifecycle_events')
      .select('land_id').in('land_id', ids).eq('event_type', EVENT_IRRIGATION_ASSUMED).gte('created_at', since);
    if (assumedErr) console.warn(`[FIELD_OUTLOOK] assumed-watering read failed: ${assumedErr.message}`);
    const assumed = new Set<string>(((assumedRows ?? []) as Array<{ land_id: string }>).map((r) => r.land_id));

    const passesByLand = new Map<string, CanopyPass[]>();
    for (const [landId, rows] of ndviRowsByLand) passesByLand.set(landId, toCanopyPasses(rows));
    const suspect = suspectSceneDates(passesByLand, p);

    const computedAt = new Date().toISOString();
    const rows = lands.map((ctx) => {
      const info = landInfo.get(ctx.land_id) ?? { lat: null, lon: null, plantingDate: null };
      const key = keyByLand.get(ctx.land_id) ?? null;
      const days = key ? (daysByKey.get(key) ?? []) : [];
      const o = outlookForLand(ctx, info, days, passesByLand.get(ctx.land_id) ?? [], suspect, assumed.has(ctx.land_id), todayIst, maxAgeDays, methods);
      return {
        land_id: ctx.land_id, tenant_id: ctx.tenant_id, farmer_id: ctx.farmer_id, outlook_date: todayIst,
        crop_code: ctx.crop_code, horizon_days: horizon, weather_cell: key,
        water_state: o.water.state, water_days_no_rain: o.water.no_rain.days, water_days_with_rain: o.water.with_forecast_rain.days,
        canopy_trend: o.canopy.trend, since_planting: o.since_planting.state,
        outlook: o, forecast_days: days, gaps: o.gaps,
        engine_as_of: ctx.derived.as_of, method: o.method, computed_at: computedAt,
      };
    });
    const { error } = await supabase.from(FIELD_OUTLOOK_TABLE).upsert(rows, { onConflict: 'land_id,outlook_date' });
    if (error) { console.warn(`[FIELD_OUTLOOK] not stored: ${error.message}`); return 0; }
    console.log(`[FIELD_OUTLOOK] stored ${rows.length} land(s): water=${rows.map((r) => r.water_state).sort().join(',')} scenes_left_out=${[...suspect.confirmed, ...suspect.unconfirmed.map((d) => `${d}?`)].join('|') || 'none'}`);
    return rows.length;
  } catch (e) {
    console.warn(`[FIELD_OUTLOOK] failed: ${String(e)}`);
    return 0;
  }
}
