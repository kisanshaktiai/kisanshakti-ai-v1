// Note: docs/changelog.
// What this land's own data says about the cause in the answer: age and stage, the weather of the last days, soil water, greenness, and
// whether that weather suits the cause. Sentences are system_config land_evidence_texts, filled with stored values. No AI.
import { getConfigJson } from '../utils/db-ssot/system-config-cache.ts';
import type { HypothesisEnvironmentResult, LandEnvironment } from './land-environment.ts';

const low = (v: unknown) => String(v ?? '').trim().toLowerCase();
const fill = (t: string, v: Record<string, unknown>) => t.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
const DAYS = 7, MIN_DAYS = 5;

export interface WeatherSummary { days: number; tmean: number | null; tmax: number | null; tmin: number | null; rh: number | null; rain: number | null; depletion: number | null }
/** Pure. The last seven days; a value stands only when at least five of them are recorded. */
export function summarizeWeather(env: LandEnvironment | null, maxAgeDays = 2): WeatherSummary | null {
  if (!env) return null;
  const end = Date.parse(`${env.as_of}T00:00:00Z`);
  const dates = Array.from({ length: DAYS }, (_, i) => new Date(end - i * 864e5).toISOString().slice(0, 10));
  // The same freshness bar the graph uses: a record whose newest day is older than this is not told to the farmer as current.
  const newest = dates.find((d) => env.days.has(d));
  if (!newest || Math.round((end - Date.parse(`${newest}T00:00:00Z`)) / 864e5) > maxAgeDays) return null;
  const rows = dates.map((d) => env.days.get(d)).filter(Boolean) as any[];
  const vals = (k: string) => rows.map((r) => r[k]).filter((v) => typeof v === 'number') as number[];
  const stat = (k: string, f: (v: number[]) => number) => { const v = vals(k); return v.length >= MIN_DAYS ? Math.round(f(v) * 10) / 10 : null; };
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  return { days: rows.length, tmean: stat('tmean_c', mean), tmax: stat('tmax_c', (v) => Math.max(...v)), tmin: stat('tmin_c', (v) => Math.min(...v)), rh: stat('rh_pct', mean),
    rain: stat('rain_mm', (v) => v.reduce((a, b) => a + b, 0)), depletion: vals('depletion_ratio')[0] ?? null };
}

export interface LandEvidenceInput { language: string; das: number | null; stage: string | null; env: LandEnvironment | null; fit: HypothesisEnvironmentResult | null; ndvi: { value: number; date: string } | null; cause: string | null }
/** Pure apart from the stored texts. Null when no text is stored or nothing is known. */
export function landEvidenceText(
  a: LandEvidenceInput,
  /** test seam: the two stored settings by their config key; omitted, they are read from system_config. */
  cfg?: { land_evidence_texts?: Record<string, any>; land_room_texts?: Record<string, any> },
): { title: string; text: string } | null {
  const all = cfg?.land_evidence_texts ?? getConfigJson<Record<string, any>>('land_evidence_texts', {});
  const lang = low(a.language).split('-')[0];
  const t = all?.[lang]; if (!t) return null; // no stored sentence in this language: nothing is added
  const names = (cfg?.land_room_texts ?? getConfigJson<Record<string, any>>('land_room_texts', {}))?.[lang] ?? {};
  const out: string[] = []; const stage = a.stage ? names.stages?.[low(a.stage)] ?? low(a.stage).replace(/_/g, ' ') : null;
  if (stage) out.push(fill(a.das !== null ? t.stage : t.stage_only, { days: a.das ?? '', stage }));
  const policy = getConfigJson<{ max_age_days?: number }>('environment_window_policy', { max_age_days: 2 });
  const w = summarizeWeather(a.env, Number.isFinite(Number(policy?.max_age_days)) ? Number(policy.max_age_days) : 2);
  if (w) {
    const p = [w.tmean !== null ? fill(t.tmean, { v: w.tmean }) : '', w.tmax !== null && w.tmin !== null ? fill(t.trange, { min: w.tmin, max: w.tmax }) : '', w.rh !== null ? fill(t.rh, { v: w.rh }) : '', w.rain !== null ? fill(t.rain, { v: w.rain }) : ''].filter(Boolean);
    if (p.length) out.push(fill(t.weather, { days: DAYS, values: p.join(', ') }));
    if (a.fit && a.cause && a.fit.passed + a.fit.failed > 0) out.push(fill(a.fit.failed === 0 ? t.fit : a.fit.passed === 0 ? t.unfit : t.partly, { cause: a.cause }));
    if (w.depletion !== null) out.push(w.depletion >= 1 ? t.dry : t.moist);
  }
  if (a.ndvi) out.push(fill(t.greenness, { value: a.ndvi.value.toFixed(2), date: a.ndvi.date.split('-').reverse().join('-') }));
  return out.length ? { title: t.title, text: out.join('\n') } : null;
}
