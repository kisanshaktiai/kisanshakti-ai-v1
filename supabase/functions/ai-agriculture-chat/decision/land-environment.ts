/**
 * ═══════════════════════════════════════════════════════════════════════════
 * LAND ENVIRONMENT — the field's own weather history and soil, read for one land,
 * and the check of a cause's WEATHER / SOIL condition against it.
 * ───────────────────────────────────────────────────────────────────────────
 * CHANGE LOG (newest first)
 * 2026-12-28 19:05 UTC — Archive: docs/changelog/ai-agriculture-chat/decision__land-environment.md
 */

import { getConfigJson } from '../utils/db-ssot/system-config-cache.ts';
import { isPlaceholderSoil, pickSoilRow } from '../utils/soil-rows.ts';

export type EnvironmentRole = 'rule_out' | 'rank';
export type EnvironmentStatus = 'PASS' | 'FAIL' | 'NO_DATA';

const WEATHER_FIELDS = ['tmax_c', 'tmin_c', 'tmean_c', 'rh_pct', 'rain_mm', 'wind_kmh', 'leaf_wet_h', 'depletion_ratio'] as const;
const SOIL_FIELDS = ['soil_ph', 'soil_n_level', 'soil_p_level', 'soil_k_level', 'soil_moisture_status', 'soil_texture'] as const;
type WeatherField = typeof WEATHER_FIELDS[number];
type SoilField = typeof SOIL_FIELDS[number];
const WEATHER_STATS = ['min', 'max', 'mean', 'sum', 'count_days'] as const;
const OPERATORS = ['GT', 'GTE', 'LT', 'LTE', 'EQUALS', 'NOT_EQUALS', 'BETWEEN', 'IN'] as const;

export interface EnvironmentConditionSpec {
  kind: 'WEATHER' | 'SOIL';
  field: string;
  stat: string;
  window_days: number | null;
  /** 2026-12-27 — window is every day from the sowing day to today (value_json.window_days = "since_sowing"). */
  since_sowing: boolean;
  operator: string;
  value: unknown;
  value_max: number | null;
  day_op: string | null;
  day_value: number | null;
  role: EnvironmentRole;
  source_id: string;
}

export interface EnvironmentCheck {
  status: EnvironmentStatus;
  /** rule_out is downgraded to rank when the evidence cannot decide (modelled soil). */
  effective_role: EnvironmentRole;
  observed: number | string | null;
  detail: string;
}

interface DayRow {
  tmax_c?: number | null;
  tmin_c?: number | null;
  tmean_c?: number | null;
  rh_pct?: number | null;
  rain_mm?: number | null;
  wind_kmh?: number | null;
  leaf_wet_h?: number | null;
  depletion_ratio?: number | null;
}

export interface LandEnvironment {
  land_id: string;
  as_of: string;                       // YYYY-MM-DD (UTC)
  days: Map<string, DayRow>;           // date → that day's values
  soil: {
    soil_ph: number | null;
    soil_n_level: string | null;
    soil_p_level: string | null;
    soil_k_level: string | null;
    soil_moisture_status: string | null;
    soil_texture: string | null;
    source: string | null;
    measured_on: string | null;        // test_date, else updated_at date
  } | null;
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const str = (v: unknown): string | null => {
  const s = String(v ?? '').trim();
  return s ? s : null;
};
const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return isoDay(d);
};
const dayDiff = (a: string, b: string) =>
  Math.round((new Date(`${a}T00:00:00Z`).getTime() - new Date(`${b}T00:00:00Z`).getTime()) / 86_400_000);

/** Structured WEATHER / SOIL row → spec. Any other shape → null (row ignored, as before). */
export function parseEnvironmentCondition(row: {
  condition_type?: string | null; operator?: string | null; value_json?: unknown;
}): EnvironmentConditionSpec | null {
  const kind = String(row?.condition_type ?? '').toUpperCase();
  if (kind !== 'WEATHER' && kind !== 'SOIL') return null;
  const v = row?.value_json;
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const j = v as Record<string, unknown>;
  const field = String(j.field ?? '').trim().toLowerCase();
  const stat = String(j.stat ?? '').trim().toLowerCase();
  const role = String(j.role ?? '').trim().toLowerCase();
  const source_id = String(j.source_id ?? '').trim();
  const operator = String(row?.operator ?? '').trim().toUpperCase();
  if (!source_id || (role !== 'rule_out' && role !== 'rank')) return null;
  if (!(OPERATORS as readonly string[]).includes(operator)) return null;
  if (!('value' in j)) return null;
  const since_sowing = kind === 'WEATHER' && String(j.window_days ?? '').trim().toLowerCase() === 'since_sowing';
  const window_days = since_sowing ? null : num(j.window_days);
  if (kind === 'WEATHER') {
    if (!(WEATHER_FIELDS as readonly string[]).includes(field)) return null;
    if (!(WEATHER_STATS as readonly string[]).includes(stat)) return null;
    if (!since_sowing && (window_days === null || window_days < 1 || window_days > 60)) return null;
    if (stat === 'count_days' && (!j.day_op || num(j.day_value) === null)) return null;
  } else {
    if (!(SOIL_FIELDS as readonly string[]).includes(field)) return null;
    if (stat !== 'latest') return null;
  }
  return {
    kind, field, stat, window_days, since_sowing, operator, value: j.value,
    value_max: num(j.value_max),
    day_op: j.day_op ? String(j.day_op).toUpperCase() : null,
    day_value: num(j.day_value),
    role: role as EnvironmentRole,
    source_id,
  };
}

/** land_id from any of the context objects the callers carry (first non-empty wins). */
export function landIdFromContext(...ctxs: unknown[]): string | null {
  for (const c of ctxs) {
    if (!c || typeof c !== 'object') continue;
    const r = c as Record<string, unknown>;
    const id = str(r.land_id ?? r.landId);
    if (id) return id;
  }
  return null;
}

// One read per land per 10 minutes (edge instance memory), like the system_config cache.
const ENV_TTL_MS = 10 * 60 * 1000;

// Note: docs/changelog.
const regionMemo = new Map<string, { at: number; value: Promise<string | null> }>();

export function loadLandRegion(supabase: any, landId: string | null): Promise<string | null> {
  if (!supabase || !landId) return Promise.resolve(null);
  const now = Date.now();
  for (const [k, v] of regionMemo) if (now - v.at > ENV_TTL_MS) regionMemo.delete(k);
  const hit = regionMemo.get(landId);
  if (hit) return hit.value;
  const value: Promise<string | null> = (async () => {
    const { data, error } = await supabase
      .from('v_land_region').select('region_code').eq('land_id', landId).maybeSingle();
    if (error) throw new Error(error.message);
    return str((data as any)?.region_code)?.toLowerCase() ?? null;
  })().catch((e) => {
    regionMemo.delete(landId);
    console.warn(`[LAND_REGION_READ_FAILED] land=${landId} err=${(e as Error).message}`);
    return null;
  });
  regionMemo.set(landId, { at: now, value });
  return value;
}

// Note: docs/changelog.
export async function withLandRegion(
  supabase: any,
  context: unknown,
  conds: ReadonlyArray<{ condition_type?: string | null }>,
  landId: string | null,
): Promise<unknown> {
  if (!conds.some((c) => String(c?.condition_type ?? '').toUpperCase() === 'REGION')) return context;
  const base = (context && typeof context === 'object') ? (context as Record<string, unknown>) : {};
  if (str(base.region)) return context;
  const region = await loadLandRegion(supabase, landId);
  if (!region) return context;
  return { ...base, region };
}

const envMemo = new Map<string, { at: number; value: Promise<LandEnvironment | null> }>();

export function loadLandEnvironment(
  supabase: any,
  landId: string | null,
  asOf: string = isoDay(new Date()),
  historyDays: number = 60,
): Promise<LandEnvironment | null> {
  if (!supabase || !landId) return Promise.resolve(null);
  const key = `${landId}::${asOf}::${historyDays}`;
  const now = Date.now();
  for (const [k, v] of envMemo) if (now - v.at > ENV_TTL_MS) envMemo.delete(k);
  const hit = envMemo.get(key);
  if (hit) return hit.value;
  const value = readLandEnvironment(supabase, landId, asOf, historyDays).catch((e) => {
    envMemo.delete(key);
    console.warn(`[LAND_ENV_READ_FAILED] land=${landId} err=${(e as Error).message}`);
    return null;
  });
  envMemo.set(key, { at: now, value });
  return value;
}

async function readLandEnvironment(supabase: any, landId: string, asOf: string, historyDays: number = 60): Promise<LandEnvironment> {
  const from = addDays(asOf, -Math.max(60, Math.ceil(historyDays)));
  const [gdd, lws, soil, land] = await Promise.all([
    supabase.from('land_gdd_daily').select('obs_date, tmax_c, tmin_c')
      .eq('land_id', landId).gte('obs_date', from).lte('obs_date', asOf),
    supabase.from('land_weather_state')
      .select('metric_date, temperature_c, humidity_percent, rain_24h_mm, total_rainfall_mm, wind_speed_kmh, lwd_est_hours, root_depletion_mm, raw_mm, computed_at')
      .eq('land_id', landId).gte('metric_date', from).lte('metric_date', asOf),
    supabase.from('soil_health')
      .select('ph_level, nitrogen_level, phosphorus_level, potassium_level, moisture_status, texture, soil_type, source, test_date, updated_at, data_quality_flags')
      .eq('land_id', landId).order('updated_at', { ascending: false }).limit(20),
    supabase.from('lands').select('cell_key').eq('id', landId).limit(1),
  ]);
  for (const r of [gdd, lws, soil]) if (r?.error) throw new Error(r.error.message);

  const days = new Map<string, DayRow>();
  const day = (d: string) => { let x = days.get(d); if (!x) { x = {}; days.set(d, x); } return x; };
  for (const r of gdd.data ?? []) {
    const d = str(r.obs_date)?.slice(0, 10); if (!d) continue;
    const x = day(d); x.tmax_c = num(r.tmax_c); x.tmin_c = num(r.tmin_c);
  }
  // A land without heat-unit rows still has its weather cell's own measured day maximum and minimum.
  const cell = str(land?.data?.[0]?.cell_key);
  if (cell && (gdd.data ?? []).length < Math.ceil(Math.max(60, historyDays) * 0.8)) {
    const agg = await supabase.from('weather_aggregates').select('aggregate_date, temp_max_celsius, temp_min_celsius')
      .eq('location_key', cell).eq('temp_source', 'observed').gte('aggregate_date', from).lte('aggregate_date', asOf).limit(1000)
      .then((r: any) => r, (e: unknown) => ({ data: [], error: { message: (e as Error)?.message ?? 'read failed' } }));
    if (agg?.error) console.warn(`[LAND_ENV_CELL_TEMP_FAILED] land=${landId} err=${agg.error.message}`);
    for (const r of agg?.data ?? []) {
      const d = str(r.aggregate_date)?.slice(0, 10); if (!d) continue;
      const x = day(d); x.tmax_c ??= num(r.temp_max_celsius); x.tmin_c ??= num(r.temp_min_celsius);
    }
  }
  // land_weather_state can hold more than one row for a day: the latest computed row wins.
  const lwsRows = [...(lws.data ?? [])].sort((a: any, b: any) =>
    String(a.computed_at ?? '').localeCompare(String(b.computed_at ?? '')));
  for (const r of lwsRows) {
    const d = str(r.metric_date)?.slice(0, 10); if (!d) continue;
    const x = day(d);
    x.tmean_c = num(r.temperature_c) ?? x.tmean_c ?? null;
    x.rh_pct = num(r.humidity_percent) ?? x.rh_pct ?? null;
    x.rain_mm = num(r.rain_24h_mm) ?? num(r.total_rainfall_mm) ?? x.rain_mm ?? null;
    x.wind_kmh = num(r.wind_speed_kmh) ?? x.wind_kmh ?? null;
    x.leaf_wet_h = num(r.lwd_est_hours) ?? x.leaf_wet_h ?? null;
    const dr = num(r.root_depletion_mm);
    const rawMm = num(r.raw_mm);
    x.depletion_ratio = dr !== null && rawMm !== null && rawMm > 0
      ? Math.round((dr / rawMm) * 1000) / 1000
      : x.depletion_ratio ?? null;
  }
  const soilRows = ((soil.data ?? []) as any[]).filter((r) => !isPlaceholderSoil(r));
  const s = soilRows.find((r) => measuredSoilSources().includes(String(r.source ?? '').toLowerCase())) ?? pickSoilRow(soilRows);
  return {
    land_id: landId,
    as_of: asOf,
    days,
    soil: s ? {
      soil_ph: num(s.ph_level),
      soil_n_level: str(s.nitrogen_level),
      soil_p_level: str(s.phosphorus_level),
      soil_k_level: str(s.potassium_level),
      soil_moisture_status: str(s.moisture_status),
      soil_texture: str(s.texture) ?? str(s.soil_type),
      source: str(s.source),
      measured_on: str(s.test_date)?.slice(0, 10) ?? str(s.updated_at)?.slice(0, 10) ?? null,
    } : null,
  };
}

function measuredSoilSources(): string[] {
  return (getConfigJson<{ sources?: string[] }>('environment_soil_measured_sources', { sources: [] })
    .sources ?? []).map((x) => String(x).toLowerCase());
}

function compare(op: string, observed: number | string, value: unknown, valueMax: number | null): boolean | null {
  if (typeof observed === 'number') {
    if (op === 'BETWEEN') {
      const lo = num(value); if (lo === null || valueMax === null) return null;
      return observed >= lo && observed <= valueMax;
    }
    if (op === 'IN') return null;
    const v = num(value); if (v === null) return null;
    switch (op) {
      case 'GT': return observed > v;
      case 'GTE': return observed >= v;
      case 'LT': return observed < v;
      case 'LTE': return observed <= v;
      case 'EQUALS': return observed === v;
      case 'NOT_EQUALS': return observed !== v;
    }
    return null;
  }
  const o = observed.trim().toLowerCase();
  if (op === 'IN') {
    if (!Array.isArray(value)) return null;
    return value.map((x) => String(x).trim().toLowerCase()).includes(o);
  }
  if (op === 'EQUALS') return o === String(value ?? '').trim().toLowerCase();
  if (op === 'NOT_EQUALS') return o !== String(value ?? '').trim().toLowerCase();
  return null;
}

/** Check one structured condition against the land. Missing or weak data → NO_DATA (skipped). */
export function evaluateEnvironmentCondition(
  spec: EnvironmentConditionSpec,
  env: LandEnvironment | null,
  cropAgeDays: number | null = null,
): EnvironmentCheck {
  const noData = (detail: string): EnvironmentCheck =>
    ({ status: 'NO_DATA', effective_role: spec.role, observed: null, detail });
  if (!env) return noData('no_land_environment');

  if (spec.kind === 'SOIL') {
    const soil = env.soil;
    if (!soil) return noData('no_soil_row');
    const isMeasured = !!soil.source && measuredSoilSources().includes(soil.source.toLowerCase());
    const effective_role: EnvironmentRole = spec.role === 'rule_out' && !isMeasured ? 'rank' : spec.role;
    if (spec.window_days !== null) {
      if (!soil.measured_on) return noData('soil_date_unknown');
      if (dayDiff(env.as_of, soil.measured_on) > spec.window_days) return noData(`soil_older_than_${spec.window_days}d`);
    }
    const observed = (soil as Record<string, unknown>)[spec.field as SoilField] as number | string | null;
    if (observed === null || observed === undefined) return noData(`no_${spec.field}`);
    const ok = compare(spec.operator, observed, spec.value, spec.value_max);
    if (ok === null) return noData('operator_value_mismatch');
    return { status: ok ? 'PASS' : 'FAIL', effective_role, observed,
      detail: `${spec.field}=${observed} ${spec.operator} ${JSON.stringify(spec.value)} source=${soil.source ?? '?'}` };
  }

  const policy = getConfigJson<{ min_coverage?: number; max_age_days?: number }>(
    'environment_window_policy', { min_coverage: 0.8, max_age_days: 2 });
  const minCoverage = Number.isFinite(Number(policy.min_coverage)) ? Number(policy.min_coverage) : 0.8;
  const maxAge = Number.isFinite(Number(policy.max_age_days)) ? Number(policy.max_age_days) : 2;
  // 2026-12-27 — "since_sowing": the window is the crop's own life so far; without the crop age it is not judged.
  if (spec.since_sowing && !(typeof cropAgeDays === 'number' && Number.isFinite(cropAgeDays) && cropAgeDays >= 0)) return noData('crop_age_unknown');
  const w = spec.since_sowing ? Math.floor(cropAgeDays as number) + 1 : (spec.window_days as number);
  const values: number[] = [];
  let newest: string | null = null;
  for (let i = 0; i < w; i++) {
    const d = addDays(env.as_of, -i);
    const v = env.days.get(d)?.[spec.field as WeatherField];
    if (v === null || v === undefined) continue;
    values.push(v);
    if (!newest || d > newest) newest = d;
  }
  if (values.length === 0 || !newest) return noData(`no_${spec.field}_in_${w}d`);
  if (values.length < Math.ceil(w * minCoverage)) return noData(`${spec.field}_${values.length}_of_${w}d`);
  if (dayDiff(env.as_of, newest) > maxAge) return noData(`${spec.field}_newest_${newest}`);
  let observed: number;
  switch (spec.stat) {
    case 'min': observed = Math.min(...values); break;
    case 'max': observed = Math.max(...values); break;
    case 'mean': observed = values.reduce((a, b) => a + b, 0) / values.length; break;
    case 'sum': observed = values.reduce((a, b) => a + b, 0); break;
    default: { // count_days
      observed = values.filter((v) => compare(spec.day_op as string, v, spec.day_value, null) === true).length;
    }
  }
  observed = Math.round(observed * 100) / 100;
  const ok = compare(spec.operator, observed, spec.value, spec.value_max);
  if (ok === null) return noData('operator_value_mismatch');
  return { status: ok ? 'PASS' : 'FAIL', effective_role: spec.role, observed,
    detail: `${spec.stat}(${spec.field},${w}d)=${observed} ${spec.operator} ${JSON.stringify(spec.value)} days=${values.length}` };
}

export interface HypothesisEnvironmentResult {
  ruled_out: string | null;            // reason when a rule_out row decisively fails
  passed: number;                      // rank rows that held
  failed: number;                      // rank rows that did not hold
  no_data: string[];                   // fields that could not be checked
  checks: Array<{ field: string; role: EnvironmentRole; status: EnvironmentStatus; detail: string; source_id: string }>;
}

/** All structured WEATHER / SOIL rows of one cause, checked against the land. */
export function evaluateHypothesisEnvironment(
  conds: ReadonlyArray<{ condition_type?: string | null; operator?: string | null; value_json?: unknown }>,
  env: LandEnvironment | null,
  cropAgeDays: number | null = null,
): HypothesisEnvironmentResult | null {
  const specs = conds.map(parseEnvironmentCondition).filter((s): s is EnvironmentConditionSpec => !!s);
  if (specs.length === 0) return null;
  const out: HypothesisEnvironmentResult = { ruled_out: null, passed: 0, failed: 0, no_data: [], checks: [] };
  for (const spec of specs) {
    const c = evaluateEnvironmentCondition(spec, env, cropAgeDays);
    out.checks.push({ field: spec.field, role: c.effective_role, status: c.status, detail: c.detail, source_id: spec.source_id });
    if (c.status === 'NO_DATA') { out.no_data.push(spec.field); continue; }
    if (c.effective_role === 'rule_out' && c.status === 'FAIL') {
      if (!out.ruled_out) out.ruled_out = `ENV_RULED_OUT(${c.detail};source=${spec.source_id})`;
      continue;
    }
    // A rule_out row that holds is supporting evidence, the same as a rank row that holds.
    if (c.status === 'PASS') out.passed++; else out.failed++;
  }
  return out;
}

/** True when any condition of these causes is in the structured form (so the land read is needed). */
export function hasStructuredEnvironmentRows(
  conds: ReadonlyArray<{ condition_type?: string | null; operator?: string | null; value_json?: unknown }>,
): boolean {
  return conds.some((c) => parseEnvironmentCondition(c) !== null);
}

// Note: docs/changelog.
export function environmentHistoryDays(
  conds: ReadonlyArray<{ condition_type?: string | null; operator?: string | null; value_json?: unknown }>,
  cropAgeDays: number | null,
): number {
  const needsLife = conds.some((c) => parseEnvironmentCondition(c)?.since_sowing === true);
  if (!needsLife || !(typeof cropAgeDays === 'number' && Number.isFinite(cropAgeDays) && cropAgeDays >= 0)) return 60;
  return Math.max(60, Math.floor(cropAgeDays) + 1);
}
