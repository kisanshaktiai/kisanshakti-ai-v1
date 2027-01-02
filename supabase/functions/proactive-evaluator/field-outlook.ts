// =====================================================
// field-outlook.ts — WHAT THE DATA SAYS ABOUT A FIELD NOW, AND THE NEXT FEW DAYS
// =====================================================
// CHANGE LOG
// 2027-01-02 — created. Audit of 190 alerts in 30 days: 146 were "Time to water",
//   raised on the day the soil water account was already dry; the forecast reached
//   no alert; one haze-affected satellite pass moved nearly every field on the same
//   day; and two fields carried a crop record the field itself did not show.
//   This file works out, from data alone (no farmer answer is needed):
//     1. the weather of the next days, one row per day from the newest forecast issue;
//     2. WATER  — the same root-zone account carried forward with forecast crop use
//                 and forecast rain: the day the readily available water runs out,
//                 as a range (no rain / the forecast's rain);
//     3. WEATHER — the facts of the coming days and the IMD cold / heat limits;
//     4. CANOPY — the field against its own recent passes, with passes ignored when
//                 most fields of the run fell together on the same date;
//     5. GREENNESS SINCE PLANTING — the field now against its own lowest level
//                 around the planting date (a fact; "no crop" is not concluded here).
//   RECORD ONLY: field-outlook-store.ts stores the result; no alert reads it yet.
//
// INVARIANTS
// - Pure. No database client, no clock.
// - No limit of its own. Every number that decides something is a param of the
//   approved sci_method_registry row FIELD_OUTLOOK (or ET0_HARGREAVES for ET0). A
//   missing param switches that test off and adds a gap; nothing is invented.
// - The water math is the account's own (FAO-56 Ch. 8: Dr,i = Dr,i-1 − P − I + ETc;
//   irrigate when Dr reaches RAW). The crop coefficient is the one the account used
//   on its latest day (ETc / ET0), so no Kc is decided here.
// - A line with no data says so and is never counted for or against.
// =====================================================

export const FIELD_OUTLOOK_METHOD = 'FIELD_OUTLOOK';

const IST_OFFSET_MS = 330 * 60 * 1000;

// deno-lint-ignore no-explicit-any
const num = (v: any): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
const mean = (a: number[]): number | null => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
const median = (a: number[]): number | null => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** The IST calendar date (YYYY-MM-DD) of an instant. */
export function istDate(instant: string | number | Date): string | null {
  const t = new Date(instant).getTime();
  return Number.isFinite(t) ? new Date(t + IST_OFFSET_MS).toISOString().slice(0, 10) : null;
}

export function addDays(isoDate: string, days: number): string {
  return new Date(new Date(`${isoDate.slice(0, 10)}T00:00:00Z`).getTime() + days * 86400000).toISOString().slice(0, 10);
}

export function daysBetween(laterIso: string, earlierIso: string): number | null {
  const ms = new Date(`${laterIso.slice(0, 10)}T00:00:00Z`).getTime() - new Date(`${earlierIso.slice(0, 10)}T00:00:00Z`).getTime();
  return Number.isFinite(ms) ? Math.round(ms / 86400000) : null;
}

// =====================================================
// 1. FORECAST — one row per day from the newest issue of every provider
// =====================================================

/** One weather_forecasts row (forecast_type = 'daily') as this file reads it. */
export interface ForecastRow {
  forecast_time: string;
  issued_at: string | null;
  data_source: string | null;
  // deno-lint-ignore no-explicit-any
  temperature_max_celsius: any;
  // deno-lint-ignore no-explicit-any
  temperature_min_celsius: any;
  // deno-lint-ignore no-explicit-any
  humidity_percent: any;
  // deno-lint-ignore no-explicit-any
  rain_probability_percent: any;
  // deno-lint-ignore no-explicit-any
  rain_amount_mm: any;
  // deno-lint-ignore no-explicit-any
  wind_speed_kmh: any;
}

export interface ForecastDay {
  date: string;
  tmax: number | null;
  tmin: number | null;
  rh: number | null;
  rain_prob: number | null;
  /** Lowest and highest rain amount among the providers (mm). */
  rain_low_mm: number | null;
  rain_high_mm: number | null;
  wind_kmh: number | null;
  /** How many providers gave this day. */
  providers: number;
}

/**
 * The table keeps every issue of a day (10 rows for one day and place were found,
 * none marked superseded). For each IST day after `todayIst`, the NEWEST issue of
 * each provider is taken; the providers are then averaged (rain is kept as a low /
 * high pair and the highest rain chance is kept). A row with no temperature at all
 * is not a daily forecast and is skipped.
 */
export function dailyForecast(rows: ForecastRow[], todayIst: string, horizonDays: number): ForecastDay[] {
  const newest = new Map<string, ForecastRow>(); // date|provider -> row
  for (const r of rows || []) {
    const date = istDate(r.forecast_time);
    if (!date) continue;
    const ahead = daysBetween(date, todayIst);
    if (ahead === null || ahead < 1 || ahead > horizonDays) continue;
    if (num(r.temperature_max_celsius) === null && num(r.temperature_min_celsius) === null) continue;
    const key = `${date}|${r.data_source ?? ''}`;
    const had = newest.get(key);
    if (!had || String(r.issued_at ?? '') > String(had.issued_at ?? '')) newest.set(key, r);
  }
  const byDate = new Map<string, ForecastRow[]>();
  for (const [key, r] of newest) {
    const date = key.split('|')[0];
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date)!.push(r);
  }
  const days: ForecastDay[] = [];
  for (const [date, rs] of byDate) {
    const col = (f: keyof ForecastRow) => rs.map((r) => num(r[f])).filter((v): v is number => v !== null);
    const rain = col('rain_amount_mm');
    const prob = col('rain_probability_percent');
    const m = (f: keyof ForecastRow) => { const v = mean(col(f)); return v === null ? null : round(v, 1); };
    days.push({
      date,
      tmax: m('temperature_max_celsius'),
      tmin: m('temperature_min_celsius'),
      rh: m('humidity_percent'),
      rain_prob: prob.length ? Math.max(...prob) : null,
      rain_low_mm: rain.length ? round(Math.min(...rain), 1) : null,
      rain_high_mm: rain.length ? round(Math.max(...rain), 1) : null,
      wind_kmh: m('wind_speed_kmh'),
      providers: rs.length,
    });
  }
  return days.sort((a, b) => a.date.localeCompare(b.date));
}

// =====================================================
// 2. WATER — the root-zone account carried forward
// =====================================================

export type WaterOutlookState =
  /** no fresh, complete soil water account for the field */
  | 'not_known'
  /** the readily available water is already used up (Dr >= RAW) */
  | 'due_now'
  /** it runs out inside the forecast days */
  | 'due_in_forecast'
  /** it runs out after the forecast days, by the crop use of those days carried on */
  | 'due_later'
  /** it does not run out inside the days this method may look at */
  | 'not_due_in_range';

export interface WaterOutlookInput {
  todayIst: string;
  asOf: string | null;
  maxAgeDays: number;
  depletionMm: number | null;
  rawMm: number | null;
  tawMm: number | null;
  /** Crop use and ET0 of the account's latest day: their ratio is the crop coefficient it used. */
  etcMm: number | null;
  et0Mm: number | null;
  /** Rain above this depth in a day does not enter the soil (the account's own cap); null = not modelled. */
  infiltrationCapMm: number | null;
  days: ForecastDay[];
  /** ET0 of each forecast day (ET0_HARGREAVES), by date; a missing date = not available. */
  et0ByDate: Record<string, number | null>;
  /** Days past the last forecast day the crop use may be carried on (FIELD_OUTLOOK.max_extrapolation_days). */
  maxExtrapolationDays: number | null;
}

export interface WaterRun {
  /** Whole days from today to the day the account reaches RAW; 0 = today or already. null = not reached. */
  days: number | null;
  date: string | null;
  /** true when the day lies past the last forecast day. */
  beyond_forecast: boolean;
}

export interface WaterOutlook {
  state: WaterOutlookState;
  /** No rain at all. */
  no_rain: WaterRun;
  /** The forecast's rain: amount (mean of low and high) × its chance, capped by the soil's intake. */
  with_forecast_rain: WaterRun;
  crop_coefficient_used: number | null;
  /** 'forecast_et0_x_account_kc' | 'crop_use_of_latest_day' */
  crop_use_basis: string | null;
  facts: Record<string, unknown>;
  gaps: string[];
}

const NO_RUN: WaterRun = { days: null, date: null, beyond_forecast: false };

export function waterOutlook(i: WaterOutlookInput): WaterOutlook {
  const gaps: string[] = [];
  const age = i.asOf ? daysBetween(i.todayIst, i.asOf) : null;
  const facts: Record<string, unknown> = {
    as_of: i.asOf, depletion_mm: i.depletionMm, raw_mm: i.rawMm, taw_mm: i.tawMm, crop_use_mm: i.etcMm,
  };
  const known = !!i.asOf && age !== null && age >= 0 && age <= i.maxAgeDays
    && i.depletionMm !== null && i.rawMm !== null && i.tawMm !== null && i.tawMm > 0;
  if (!known) {
    gaps.push(!i.asOf ? 'soil_water_account_missing' : (age === null || age > i.maxAgeDays) ? 'soil_water_account_stale' : 'soil_water_account_incomplete');
    return { state: 'not_known', no_rain: NO_RUN, with_forecast_rain: NO_RUN, crop_coefficient_used: null, crop_use_basis: null, facts, gaps };
  }
  const dr0 = i.depletionMm as number, raw = i.rawMm as number, taw = i.tawMm as number;
  if (dr0 >= raw) {
    const now: WaterRun = { days: 0, date: i.todayIst, beyond_forecast: false };
    return { state: 'due_now', no_rain: now, with_forecast_rain: now, crop_coefficient_used: null, crop_use_basis: null, facts, gaps };
  }

  const kc = i.etcMm !== null && i.et0Mm !== null && i.etcMm > 0 && i.et0Mm > 0 ? i.etcMm / i.et0Mm : null;
  const haveEt0 = i.days.some((d) => num(i.et0ByDate[d.date]) !== null);
  const useForecast = kc !== null && haveEt0;
  if (i.etcMm === null || !(i.etcMm > 0)) {
    gaps.push('crop_use_not_known');
    return { state: 'not_known', no_rain: NO_RUN, with_forecast_rain: NO_RUN, crop_coefficient_used: null, crop_use_basis: null, facts, gaps };
  }
  if (!useForecast) gaps.push(i.days.length === 0 ? 'forecast_missing' : 'forecast_crop_use_not_available');

  const byDate = new Map(i.days.map((d) => [d.date, d]));
  const lastForecast = i.days.length ? i.days[i.days.length - 1].date : null;
  const cropUse = (date: string): number => {
    const et0 = num(i.et0ByDate[date]);
    return useForecast && et0 !== null ? (kc as number) * et0 : (i.etcMm as number);
  };
  const forecastUses = i.days.map((d) => cropUse(d.date));
  const carryOn = mean(forecastUses) ?? (i.etcMm as number);
  const extra = i.maxExtrapolationDays !== null && i.maxExtrapolationDays > 0 ? Math.floor(i.maxExtrapolationDays) : 0;
  if (i.maxExtrapolationDays === null) gaps.push('look_past_forecast_off');
  const lastDate = addDays(lastForecast ?? i.todayIst, extra);

  const run = (withRain: boolean): WaterRun => {
    let dr = dr0;
    for (let date = addDays(i.asOf as string, 1); date <= lastDate; date = addDays(date, 1)) {
      const past = lastForecast === null || date > lastForecast;
      const use = past ? carryOn : cropUse(date);
      let rain = 0;
      const f = byDate.get(date);
      if (withRain && f && f.rain_prob !== null && f.rain_low_mm !== null && f.rain_high_mm !== null) {
        const expected = ((f.rain_low_mm + f.rain_high_mm) / 2) * (f.rain_prob / 100);
        rain = i.infiltrationCapMm !== null ? Math.min(expected, i.infiltrationCapMm) : expected;
      }
      dr = Math.min(taw, Math.max(0, dr + use - rain));
      if (dr >= raw) {
        const days = Math.max(0, daysBetween(date, i.todayIst) ?? 0);
        return { days, date: days === 0 ? i.todayIst : date, beyond_forecast: past };
      }
    }
    return NO_RUN;
  };
  const dry = run(false);
  const wet = run(true);
  const state: WaterOutlookState = dry.days === null ? 'not_due_in_range'
    : dry.days === 0 ? 'due_now' : dry.beyond_forecast ? 'due_later' : 'due_in_forecast';
  facts.forecast_days = i.days.length;
  facts.crop_use_forecast_mm = forecastUses.map((v) => round(v));
  return {
    state, no_rain: dry, with_forecast_rain: wet,
    crop_coefficient_used: kc === null ? null : round(kc),
    crop_use_basis: useForecast ? 'forecast_et0_x_account_kc' : 'crop_use_of_latest_day',
    facts, gaps,
  };
}

// =====================================================
// 3. WEATHER — the coming days as facts, and the IMD cold / heat limits
// =====================================================

export interface WeatherOutlook {
  days: number;
  first_date: string | null;
  last_date: string | null;
  tmax_highest: { value: number; date: string } | null;
  tmin_lowest: { value: number; date: string } | null;
  rh_highest: { value: number; date: string } | null;
  wind_highest: { value: number; date: string } | null;
  rain_chance_highest: { value: number; date: string } | null;
  /** Sum of the providers' highest amounts over the days (mm). */
  rain_total_high_mm: number | null;
  /** Dates at or under FIELD_OUTLOOK.cold_tmin_max_c; null = the limit is not set. */
  cold_dates: string[] | null;
  /** Dates at or over FIELD_OUTLOOK.heat_tmax_min_c; null = the limit is not set. */
  heat_dates: string[] | null;
  gaps: string[];
}

// deno-lint-ignore no-explicit-any
export function weatherOutlook(days: ForecastDay[], params: Record<string, any> | null): WeatherOutlook {
  const gaps: string[] = [];
  if (days.length === 0) gaps.push('forecast_missing');
  const top = (f: 'tmax' | 'rh' | 'wind_kmh' | 'rain_prob', lowest = false) => {
    let best: { value: number; date: string } | null = null;
    for (const d of days) {
      const v = d[f];
      if (v === null) continue;
      if (!best || (lowest ? v < best.value : v > best.value)) best = { value: v, date: d.date };
    }
    return best;
  };
  let tminLowest: { value: number; date: string } | null = null;
  for (const d of days) if (d.tmin !== null && (!tminLowest || d.tmin < tminLowest.value)) tminLowest = { value: d.tmin, date: d.date };
  const cold = num(params?.cold_tmin_max_c);
  const heat = num(params?.heat_tmax_min_c);
  if (cold === null) gaps.push('cold_limit_not_set');
  if (heat === null) gaps.push('heat_limit_not_set');
  const rains = days.map((d) => d.rain_high_mm).filter((v): v is number => v !== null);
  return {
    days: days.length,
    first_date: days[0]?.date ?? null,
    last_date: days[days.length - 1]?.date ?? null,
    tmax_highest: top('tmax'),
    tmin_lowest: tminLowest,
    rh_highest: top('rh'),
    wind_highest: top('wind_kmh'),
    rain_chance_highest: top('rain_prob'),
    rain_total_high_mm: rains.length ? round(rains.reduce((s, v) => s + v, 0), 1) : null,
    cold_dates: cold === null ? null : days.filter((d) => d.tmin !== null && d.tmin <= cold).map((d) => d.date),
    heat_dates: heat === null ? null : days.filter((d) => d.tmax !== null && d.tmax >= heat).map((d) => d.date),
    gaps,
  };
}

// =====================================================
// 4. CANOPY — the field against its own passes; bad scenes left out
// =====================================================

/** One optical pass of one land. */
export interface CanopyPass {
  date: string;
  ndvi: number | null;
  ndmi: number | null;
  /** high=3 medium=2 low=1 insufficient/unrated=0 */
  evidence_rank: number;
}

const usable = (p: CanopyPass, minRank: number) => !!p.date && p.ndvi !== null && p.evidence_rank >= minRank;
const newestFirst = (a: CanopyPass, b: CanopyPass) => b.date.localeCompare(a.date);

export interface SceneDates {
  /** Most fields fell on this date AND most of them came back on their next pass: the pass was bad. */
  confirmed: string[];
  /** Most fields fell on this date and too few have a later pass yet: not believed until the next pass. */
  unconfirmed: string[];
}

/**
 * Dates on which most fields of the run fell together. One cloud or haze layer
 * lowers every field under it on the same pass and the fields come back on the
 * next one; a real fall (ripening, harvest, drying) does not come back.
 * For a date, among lands that have that pass and the pass before it
 * (at least `scene_min_lands` of them): the share whose NDVI fell by
 * `scene_drop_min` or more must be at least `scene_share_min`. Then, among those
 * that fell and have a later pass:
 *   - fewer than `scene_share_min` of them have a later pass yet → unconfirmed
 *     (left out for now, decided by the next pass);
 *   - `scene_share_min` of those with a later pass rose again by `scene_drop_min`
 *     or more → confirmed bad pass;
 *   - otherwise the fall stayed: the date is a real reading and is used.
 * Any of the three params missing → nothing is left out (the test is off).
 */
export function suspectSceneDates(
  passesByLand: Map<string, CanopyPass[]>,
  // deno-lint-ignore no-explicit-any
  params: Record<string, any> | null,
): SceneDates {
  const out: SceneDates = { confirmed: [], unconfirmed: [] };
  const minLands = num(params?.scene_min_lands);
  const dropMin = num(params?.scene_drop_min);
  const shareMin = num(params?.scene_share_min);
  const minRank = num(params?.min_evidence_rank) ?? 1;
  if (minLands === null || dropMin === null || shareMin === null) return out;
  const tally = new Map<string, { lands: number; fell: number; withNext: number; cameBack: number }>();
  for (const passes of passesByLand.values()) {
    const ps = (passes || []).filter((p) => usable(p, minRank)).sort(newestFirst);
    for (let k = 0; k < ps.length - 1; k++) {
      const t = tally.get(ps[k].date) ?? { lands: 0, fell: 0, withNext: 0, cameBack: 0 };
      t.lands++;
      if ((ps[k + 1].ndvi as number) - (ps[k].ndvi as number) >= dropMin) {
        t.fell++;
        if (k > 0) {
          t.withNext++;
          if ((ps[k - 1].ndvi as number) - (ps[k].ndvi as number) >= dropMin) t.cameBack++;
        }
      }
      tally.set(ps[k].date, t);
    }
  }
  for (const [date, t] of tally) {
    if (t.lands < minLands || t.fell / t.lands < shareMin) continue;
    if (t.withNext / t.fell < shareMin) out.unconfirmed.push(date);
    else if (t.cameBack / t.withNext >= shareMin) out.confirmed.push(date);
  }
  out.confirmed.sort(); out.unconfirmed.sort();
  return out;
}

export interface CanopyOutlook {
  /** The field's greenness over its newest clean passes. */
  trend: 'rising' | 'steady' | 'falling' | 'no_basis';
  change: number | null;
  newest: { date: string; ndvi: number; ndmi: number | null } | null;
  oldest_used_date: string | null;
  passes_used: number;
  /** Passes left out because most fields fell together on that date. */
  ignored_dates: string[];
  gaps: string[];
}

/**
 * Trend over the newest `trend_passes` clean passes inside `trend_lookback_days`:
 * newest − oldest of them. `canopy_change_min` decides rising / falling; smaller
 * changes are "steady". Params missing → no_basis.
 */
export function canopyOutlook(
  passes: CanopyPass[],
  suspectDates: string[],
  todayIst: string,
  // deno-lint-ignore no-explicit-any
  params: Record<string, any> | null,
): CanopyOutlook {
  const gaps: string[] = [];
  const n = num(params?.trend_passes);
  const lookback = num(params?.trend_lookback_days);
  const changeMin = num(params?.canopy_change_min);
  const minRank = num(params?.min_evidence_rank) ?? 1;
  const suspect = new Set(suspectDates);
  const all = (passes || []).filter((p) => usable(p, minRank)).sort(newestFirst);
  const ignored = all.filter((p) => suspect.has(p.date)).map((p) => p.date);
  const none = (gap: string): CanopyOutlook => ({ trend: 'no_basis', change: null, newest: null, oldest_used_date: null, passes_used: 0, ignored_dates: ignored, gaps: [...gaps, gap] });
  if (n === null || lookback === null || changeMin === null) return none('canopy_limits_not_set');
  const clean = all.filter((p) => !suspect.has(p.date) && (daysBetween(todayIst, p.date) ?? Infinity) <= lookback).slice(0, Math.max(2, n));
  if (clean.length === 0) return none('no_clean_pass');
  const newest = { date: clean[0].date, ndvi: clean[0].ndvi as number, ndmi: clean[0].ndmi };
  if (clean.length < 2) return { trend: 'no_basis', change: null, newest, oldest_used_date: null, passes_used: 1, ignored_dates: ignored, gaps: [...gaps, 'one_clean_pass_only'] };
  const oldest = clean[clean.length - 1];
  const change = round((clean[0].ndvi as number) - (oldest.ndvi as number), 3);
  return {
    trend: change >= changeMin ? 'rising' : change <= -changeMin ? 'falling' : 'steady',
    change, newest, oldest_used_date: oldest.date, passes_used: clean.length, ignored_dates: ignored, gaps,
  };
}

// =====================================================
// 5. GREENNESS SINCE PLANTING — the field against its own level at planting
// =====================================================

export interface SincePlanting {
  /**
   * A FACT about the field, not a verdict about the crop:
   * 'risen'      greenness is above the field's own lowest level around planting;
   * 'not_risen'  it is not;
   * 'no_basis'   not enough passes or history to say.
   * How many days a crop needs before it shows from above differs by crop and
   * planting method, so "no crop" is never concluded here: days_since_planting
   * travels with the fact for the step that knows the crop.
   */
  state: 'risen' | 'not_risen' | 'no_basis';
  planting_date: string | null;
  days_since_planting: number | null;
  /** Lowest NDVI of the clean passes around planting (the field as prepared for the crop). */
  at_planting: number | null;
  at_planting_date: string | null;
  /** Median NDVI of the newest clean passes after the planting window. */
  now: number | null;
  now_passes: number;
  rise: number | null;
  gaps: string[];
}

/**
 * The record says a crop was put on the field on `plantingDate`. Whatever stood
 * there before (an old crop, weeds after the rains) is cleared for planting, so the
 * field's LOWEST greenness around planting is the level the new crop starts from.
 *   at planting = lowest clean pass in [planting − presence_before_days, planting + presence_after_days]
 *   now         = median of the newest `presence_now_passes` clean passes after that window
 *   'risen' when now − at planting >= canopy_change_min, else 'not_risen'.
 * Nothing here is crop-specific: the field is compared with itself.
 */
export function sincePlanting(
  passes: CanopyPass[],
  leftOutDates: string[],
  plantingDate: string | null,
  todayIst: string,
  // deno-lint-ignore no-explicit-any
  params: Record<string, any> | null,
): SincePlanting {
  const base: SincePlanting = { state: 'no_basis', planting_date: plantingDate, days_since_planting: null, at_planting: null, at_planting_date: null, now: null, now_passes: 0, rise: null, gaps: [] };
  const beforeDays = num(params?.presence_before_days);
  const afterDays = num(params?.presence_after_days);
  const nowPasses = num(params?.presence_now_passes);
  const changeMin = num(params?.canopy_change_min);
  const minRank = num(params?.min_evidence_rank) ?? 1;
  if (beforeDays === null || afterDays === null || nowPasses === null || changeMin === null) return { ...base, gaps: ['since_planting_limits_not_set'] };
  if (!plantingDate) return { ...base, gaps: ['planting_date_missing'] };
  const since = daysBetween(todayIst, plantingDate);
  const leftOut = new Set(leftOutDates);
  const clean = (passes || []).filter((p) => usable(p, minRank) && !leftOut.has(p.date)).sort(newestFirst);
  const from = addDays(plantingDate, -beforeDays);
  const to = addDays(plantingDate, afterDays);
  const around = clean.filter((p) => p.date >= from && p.date <= to);
  const after = clean.filter((p) => p.date > to).slice(0, nowPasses);
  let lowest: CanopyPass | null = null;
  for (const p of around) if (!lowest || (p.ndvi as number) < (lowest.ndvi as number)) lowest = p;
  const now = median(after.map((p) => p.ndvi as number));
  const out: SincePlanting = {
    ...base, days_since_planting: since,
    at_planting: lowest ? round(lowest.ndvi as number, 3) : null, at_planting_date: lowest?.date ?? null,
    now: now === null ? null : round(now, 3), now_passes: after.length,
    rise: now !== null && lowest ? round(now - (lowest.ndvi as number), 3) : null,
  };
  if (!lowest) return { ...out, gaps: ['no_pass_around_planting'] };
  if (after.length < nowPasses) return { ...out, gaps: ['too_few_passes_after_planting'] };
  return { ...out, state: (out.rise as number) >= changeMin ? 'risen' : 'not_risen' };
}

// =====================================================
// THE OUTLOOK OF ONE FIELD
// =====================================================

export interface FieldOutlook {
  water: WaterOutlook;
  weather: WeatherOutlook;
  canopy: CanopyOutlook;
  since_planting: SincePlanting;
  /** Pass dates left out of the canopy lines because most fields fell together on them. */
  scene_dates: SceneDates;
  /** What the satellite says about the soil water account (the run's SAT_WATER_CORROBORATION verdict). */
  satellite_water: { verdict: number | null; basis: string | null };
  /** The account holds a watering the engine booked by itself in the look-back window: its level is not a measured fact. */
  account_holds_assumed_watering: boolean;
  gaps: string[];
  method: string;
}

export interface FieldOutlookInput {
  water: WaterOutlookInput;
  passes: CanopyPass[];
  sceneDates: SceneDates;
  plantingDate: string | null;
  satelliteWater: { verdict: number | null; basis: string | null };
  assumedWateringInWindow: boolean;
  // deno-lint-ignore no-explicit-any
  params: Record<string, any> | null;
  methodVersion: string | null;
}

export function fieldOutlook(i: FieldOutlookInput): FieldOutlook {
  const water = waterOutlook(i.water);
  const weather = weatherOutlook(i.water.days, i.params);
  const leftOut = [...i.sceneDates.confirmed, ...i.sceneDates.unconfirmed];
  const canopy = canopyOutlook(i.passes, leftOut, i.water.todayIst, i.params);
  const presence = sincePlanting(i.passes, leftOut, i.plantingDate, i.water.todayIst, i.params);
  const gaps = Array.from(new Set([...water.gaps, ...weather.gaps, ...canopy.gaps, ...presence.gaps]));
  if (i.assumedWateringInWindow) gaps.push('soil_water_account_holds_assumed_watering');
  if (!i.params) gaps.push('field_outlook_limits_not_approved');
  return {
    water, weather, canopy, since_planting: presence, scene_dates: i.sceneDates,
    satellite_water: i.satelliteWater,
    account_holds_assumed_watering: i.assumedWateringInWindow,
    gaps,
    method: `${FIELD_OUTLOOK_METHOD}@${i.methodVersion ?? 'none'}`,
  };
}
