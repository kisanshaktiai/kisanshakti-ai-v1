// Note: docs/changelog.
import { getConfigJson } from '../utils/db-ssot/system-config-cache.ts';

export interface FactQuery {
  supabase: any; landId: string | null; cropCode: string; growthStage: string | null; das: number | null;
  cultivationMethod: string | null; cropCycle?: string | null; language: string; traceId: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (iso: unknown): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : '';
};
const num = (v: unknown): number | null => { const n = v === null || v === undefined || v === '' ? NaN : Number(v); return Number.isFinite(n) ? n : null; };
const word = (v: unknown): string => String(v ?? '').replace(/_/g, ' ').trim();
/** Today in India, as YYYY-MM-DD, moved by n days. */
export const indiaDate = (n = 0, now = Date.now()): string => new Date(now + 5.5 * 3600_000 + n * 86_400_000).toISOString().slice(0, 10);

async function rows(p: any): Promise<any[]> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return Array.isArray(data) ? data : data ? [data] : [];
}
async function land(q: FactQuery): Promise<any> {
  if (!q.landId) return null;
  return (await rows(q.supabase.from('lands').select('id, cell_key, state, state_id').eq('id', q.landId).limit(1)))[0] ?? null;
}

const PRICE_MAX_AGE_DAYS = 10;
const PRICE_WINDOW_DAYS = 3;
const PRICE_MARKETS_SHOWN = 5;
async function price(q: FactQuery): Promise<string[]> {
  const codes = getConfigJson<Record<string, string[]>>('market_commodity_codes', {})?.[q.cropCode] ?? [];
  if (codes.length === 0) return [];
  const got = await rows(q.supabase.from('market_prices')
    .select('crop_name, market_location, price_date, min_price, max_price, modal_price, unit, arrival, source')
    .in('commodity_code', codes).gte('price_date', indiaDate(-PRICE_MAX_AGE_DAYS)).order('price_date', { ascending: false }).limit(400));
  const valid = got.filter((r) => (num(r.modal_price) ?? 0) > 0 && r.market_location);
  if (valid.length === 0) return [];
  // not every market reports every day: the newest row of each market in the last days of data
  const latest = String(valid[0].price_date).slice(0, 10);
  const from = new Date(Date.parse(latest) - (PRICE_WINDOW_DAYS - 1) * 86_400_000).toISOString().slice(0, 10);
  const newest = new Map<string, string>();
  for (const r of valid) if (!newest.has(r.market_location)) newest.set(r.market_location, String(r.price_date).slice(0, 10));
  const recent = valid.filter((r) => String(r.price_date).slice(0, 10) >= from && String(r.price_date).slice(0, 10) === newest.get(r.market_location));
  const byMarket = new Map<string, any>();
  for (const r of recent) { const old = byMarket.get(r.market_location); if (!old || (num(r.arrival) ?? 0) > (num(old.arrival) ?? 0)) byMarket.set(r.market_location, r); }
  const list = [...byMarket.values()].sort((a, b) => (num(b.arrival) ?? 0) - (num(a.arrival) ?? 0));
  const modal = list.map((r) => num(r.modal_price)!).sort((a, b) => a - b);
  const unit = word(list[0].unit) || 'quintal';
  return [
    `Mandi price of ${list[0].crop_name} from ${day(from)} to ${day(latest)} (source ${word(list[0].source)}): the usual price in ${list.length} market${list.length > 1 ? 's' : ''} was ₹${modal[0]} to ₹${modal[modal.length - 1]} per ${unit}, the middle one ₹${modal[Math.floor(modal.length / 2)]}.`,
    `Markets with the most arrivals:\n${list.slice(0, PRICE_MARKETS_SHOWN).map((r) => `- ${r.market_location}: ₹${num(r.modal_price)} on ${day(r.price_date)} (from ₹${num(r.min_price)} to ₹${num(r.max_price)})`).join('\n')}`,
  ];
}

const FORECAST_DAYS = 5;
async function forecastDays(q: FactQuery): Promise<[string, any][]> {
  const cell = (await land(q))?.cell_key;
  if (!cell) return [];
  const got = await rows(q.supabase.from('weather_forecasts')
    .select('forecast_time, temperature_min_celsius, temperature_max_celsius, rain_probability_percent, rain_amount_mm, wind_speed_kmh, data_source, issued_at')
    .eq('location_key', cell).eq('forecast_type', 'daily').gte('forecast_time', `${indiaDate(-1)}T18:30:00Z`)
    .order('issued_at', { ascending: false }).limit(60));
  const best = new Map<string, any>(); // newest issue of each day; both providers are approved sources
  for (const r of got) {
    if (num(r.temperature_min_celsius) === num(r.temperature_max_celsius)) continue; // a rest of a day, not a full day
    const d = new Date(new Date(r.forecast_time).getTime() + 5.5 * 3600_000).toISOString().slice(0, 10); if (!best.has(d)) best.set(d, r); }
  return [...best.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}
async function forecast(q: FactQuery): Promise<string[]> {
  const days = (await forecastDays(q)).slice(0, FORECAST_DAYS);
  if (days.length === 0) return [];
  const line = ([d, r]: [string, any]) => {
    const p: string[] = [];
    const lo = num(r.temperature_min_celsius), hi = num(r.temperature_max_celsius), rp = num(r.rain_probability_percent), mm = num(r.rain_amount_mm), w = num(r.wind_speed_kmh);
    if (lo !== null && hi !== null) p.push(`${Math.round(lo)} to ${Math.round(hi)} °C`);
    if (rp !== null) p.push(`rain chance ${Math.round(rp)}%`);
    if (mm !== null && mm > 0) p.push(`about ${mm} mm`);
    if (w !== null) p.push(`wind ${Math.round(w)} km/h`);
    return `- ${day(d)}: ${p.join(', ')}`;
  };
  return [`Weather forecast for your field:\n${days.map(line).join('\n')}`];
}

/** Pure. The days on which the forecast allows a spray, by the stored limits for wind and rain. Null limit = no stored limit, so nothing is said. */
export function sprayDays(days: ReadonlyArray<[string, any]>, wind: number | null, rain: number | null): { good: [string, any][]; bad: { date: string; why: string }[] } | null {
  if (wind === null || rain === null) return null;
  const good: [string, any][] = []; const bad: { date: string; why: string }[] = [];
  for (const [d, r] of days) {
    const w = num(r.wind_speed_kmh), p = num(r.rain_probability_percent);
    if (w === null || p === null) continue; // an unknown day is never called suitable
    const why = [w > wind ? `wind ${Math.ceil(w)} km/h` : '', p > rain ? `rain chance ${Math.ceil(p)}%` : ''].filter(Boolean).join(', ');
    if (why) bad.push({ date: d, why }); else good.push([d, r]);
  }
  return good.length + bad.length > 0 ? { good, bad } : null;
}
/** The strictest stored limit of the product kinds named in spray_day_products. */
function strictest(key: string): number | null {
  const limits = getConfigJson<Record<string, number>>(key, {}); const kinds = getConfigJson<string[]>('spray_day_products', Object.keys(limits ?? {}));
  const n = kinds.map((k) => num(limits?.[k])).filter((v): v is number => v !== null);
  return n.length > 0 ? Math.min(...n) : null;
}
async function sprayDay(q: FactQuery): Promise<string[]> {
  const wind = strictest('spray_max_wind_kmh'), rain = strictest('spray_max_rain_probability_pct');
  const got = sprayDays((await forecastDays(q)).slice(0, FORECAST_DAYS + 2), wind, rain);
  if (!got) return [];
  const say = ([d, r]: [string, any]) => `${dayYear(d)} (wind ${Math.round(num(r.wind_speed_kmh)!)} km/h, rain chance ${Math.round(num(r.rain_probability_percent)!)}%)`;
  const limit = `A day is suitable when wind is up to ${wind} km/h and rain chance is up to ${rain}%.`;
  const not = got.bad.length > 0 ? `\nNot suitable: ${got.bad.map((b) => `${day(b.date)} (${b.why})`).join('; ')}.` : '';
  const head = got.good.length === 0 ? 'In the coming days the forecast shows no suitable day to spray this field.'
    : `The first suitable day to spray this field is ${say(got.good[0])}.` + (got.good.length > 1 ? `\nAlso suitable: ${got.good.slice(1, 4).map(([d]) => day(d)).join(', ')}.` : '');
  return [`${head}${not}\n${limit}`, 'Spray only when a pest or disease is really there. Tell me what you see on the crop, and I will tell you whether a spray is needed and which one.'];
}

const TASK_DAYS_AHEAD = 15;
const TASKS_SHOWN = 4;
/** Work in this land's own crop plan: what is late, and what comes next. Only names and dates; a dose is never read from here. */
async function dueTasks(q: FactQuery): Promise<string[]> {
  if (!q.landId) return [];
  const s = (await rows(q.supabase.from('crop_schedules').select('id').eq('land_id', q.landId).eq('is_active', true).limit(1)))[0];
  if (!s) return [];
  const got = await rows(q.supabase.from('schedule_tasks').select('task_name, task_date, status').eq('schedule_id', s.id).in('status', ['pending', 'in_progress'])
    .gte('task_date', indiaDate(-TASK_DAYS_AHEAD)).lte('task_date', indiaDate(TASK_DAYS_AHEAD * 2)).order('task_date', { ascending: true }).limit(40));
  const today = indiaDate(), soon = indiaDate(1); const on = (t: any) => String(t.task_date).slice(0, 10);
  const list = (l: any[]) => l.slice(0, TASKS_SHOWN).map((t) => `- ${day(t.task_date)}: ${t.task_name}`).join('\n');
  const late = got.filter((t) => on(t) < today), now = got.filter((t) => on(t) >= today && on(t) <= soon), next = got.filter((t) => on(t) > soon);
  const out: string[] = [];
  if (now.length > 0) out.push(`Work planned for today and tomorrow in this field:\n${list(now)}`);
  else out.push('No work is planned in the app for this field today or tomorrow.');
  if (late.length > 0) out.push(`Planned earlier and not marked as done. Do it if it is still left:\n${list(late)}`);
  if (next.length > 0) out.push(`Next in the plan:\n${list(next)}`);
  return out;
}

const VARIETIES_SHOWN = 6;
async function variety(q: FactQuery): Promise<string[]> {
  const l = await land(q);
  const st = l?.state_id ? (await rows(q.supabase.from('states').select('*').eq('id', l.state_id).limit(1)))[0] : null;
  const names = [l?.state, st?.name, st?.code].map((s) => String(s ?? '').trim().toLowerCase()).filter(Boolean);
  if (names.length === 0) return [];
  const got = await rows(q.supabase.from('v_crop_varieties')
    .select('name, label_mr, label_hi, maturity_days_min, maturity_days_max, yield_potential_qtl_per_acre, season, recommended_regions, released_by, status, visibility, popularity_score')
    .eq('crop_code', q.cropCode).eq('status', 'active').eq('visibility', 'global').limit(200));
  // yields are stored in quintals; the crop's own row says when farmers count it in tonnes
  const tonnes = (await rows(q.supabase.from('crops').select('metadata').eq('value', q.cropCode).limit(1)))[0]?.metadata?.yield_unit === 'tonne';
  const filled = (v: any) => (num(v.maturity_days_min) ? 1 : 0) + (num(v.yield_potential_qtl_per_acre) ? 1 : 0);
  const mine = got.filter((v) => (Array.isArray(v.recommended_regions) ? v.recommended_regions : []).some((r: unknown) => names.includes(String(r ?? '').trim().toLowerCase())))
    .sort((a, b) => filled(b) - filled(a) || (num(b.popularity_score) ?? 0) - (num(a.popularity_score) ?? 0) || String(a.name).localeCompare(String(b.name)));
  if (mine.length === 0) return [];
  const line = (v: any) => {
    const p: string[] = [];
    if (num(v.maturity_days_min) && num(v.maturity_days_max)) p.push(`${v.maturity_days_min} to ${v.maturity_days_max} days`);
    if (num(v.yield_potential_qtl_per_acre)) p.push(tonnes ? `yield about ${Math.round(num(v.yield_potential_qtl_per_acre)! / 10)} tonnes per acre` : `yield about ${num(v.yield_potential_qtl_per_acre)} quintal per acre`);
    if (v.season) p.push(word(v.season));
    if (v.released_by) p.push(String(v.released_by));
    const lang = q.language.toLowerCase().split('-')[0];
    return `- ${v[`label_${lang}`] || v.name}${p.length ? `: ${p.join(', ')}` : ''}`;
  };
  return [`${word(q.cropCode)} varieties recorded for ${l?.state ?? st?.name}:\n${mine.slice(0, VARIETIES_SHOWN).map(line).join('\n')}`,
    'Yield is what is printed for the variety under good care. It is not a promise for your field.'];
}

interface StageWindow { stage: string; from: string; to: string; side: boolean }
/** The stages of THIS land with their dates: the same calendar that decides the stage (variety, then the state's season, then general). */
async function landCalendar(q: FactQuery): Promise<StageWindow[]> {
  if (!q.landId) return [];
  const s = (await rows(q.supabase.from('crop_schedules').select('sowing_date, transplant_date, cultivation_method, variety_id').eq('land_id', q.landId).eq('is_active', true).limit(1)))[0];
  if (!s?.sowing_date) return [];
  const got = await rows(q.supabase.rpc('crop_stage_windows_for_land', { p_land_id: q.landId, p_crop_code: q.cropCode, p_crop_cycle: q.cropCycle ?? '',
    p_cultivation_method: s.cultivation_method ?? q.cultivationMethod, p_variety_id: s.variety_id ?? null, p_sow_date: s.sowing_date, p_transplant_date: s.transplant_date ?? null }));
  const own = Math.min(...got.map((w) => num(w.method_rank) ?? 0)); // rows of the land's own planting method win over the ones for any method
  return got.filter((w) => w.start_date && (num(w.method_rank) ?? 0) === own)
    .map((w) => ({ stage: String(w.growth_stage).toLowerCase(), from: String(w.start_date).slice(0, 10), to: String(w.end_date).slice(0, 10), side: w.is_concurrent === true }))
    .sort((a, b) => a.from.localeCompare(b.from));
}
const dayYear = (iso: string): string => `${day(iso)} ${iso.slice(0, 4)}`;
const daysTo = (iso: string): number => Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${indiaDate()}T00:00:00Z`)) / 86_400_000);

async function stageRows(q: FactQuery): Promise<any[]> {
  const got = await rows(q.supabase.from('crop_stage_master').select('growth_stage, das_min, das_max, cultivation_method, crop_cycle, is_active, canonical_stage_id').eq('crop_code', q.cropCode).limit(200));
  const m = String(q.cultivationMethod ?? '').toLowerCase();
  return got.filter((s) => s.is_active !== false && !s.canonical_stage_id && s.das_min !== null && s.crop_cycle !== 'ratoon' &&
    (!s.cultivation_method || ['any', 'all', 'universal', m].includes(String(s.cultivation_method).toLowerCase()))).sort((a, b) => a.das_min - b.das_min);
}
async function stage(q: FactQuery): Promise<string[]> {
  if (!q.growthStage) return [];
  const head = `Your ${word(q.cropCode)} is ${q.das !== null ? `${q.das} days old and ` : ''}at the ${word(q.growthStage)} stage.`;
  const calendar = await landCalendar(q);
  if (calendar.length > 0) {
    const then = calendar.find((w) => !w.side && w.from > indiaDate() && w.stage !== String(q.growthStage).toLowerCase());
    return [head + (then ? ` The next stage is ${word(then.stage)}, from about ${dayYear(then.from)}, in about ${daysTo(then.from)} days.` : '')];
  }
  const next = q.das === null ? null : (await stageRows(q)).find((s) => s.das_min > q.das!);
  return [head +
    (next ? ` The next stage is ${word(next.growth_stage)}, from about day ${next.das_min}, in about ${next.das_min - q.das!} days.` : '')];
}
async function harvestDate(q: FactQuery): Promise<string[]> {
  if (!q.landId || q.das === null) return [];
  const s = (await rows(q.supabase.from('crop_schedules').select('expected_harvest_date, sowing_date, is_active').eq('land_id', q.landId).eq('is_active', true).limit(1)))[0];
  const planned = s?.expected_harvest_date ? String(s.expected_harvest_date).slice(0, 10) : null;
  const out: string[] = [];
  const own = (await landCalendar(q)).find((w) => w.stage === 'harvest');
  const h = own ? null : (await stageRows(q)).find((r) => String(r.growth_stage).toLowerCase() === 'harvest');
  if (own && own.from > indiaDate()) out.push(`Your ${word(q.cropCode)} is ${q.das} days old. Harvest time starts from about ${dayYear(own.from)}, so about ${daysTo(own.from)} days are left.`);
  else if (own) out.push(`Your ${word(q.cropCode)} is ${q.das} days old. Its harvest time has started, from about ${dayYear(own.from)}.`);
  else if (h && h.das_min > q.das) out.push(`Your ${word(q.cropCode)} is ${q.das} days old. Harvest stage starts from about day ${h.das_min}, so about ${h.das_min - q.das} days are left.`);
  else if (h) out.push(`Your ${word(q.cropCode)} is ${q.das} days old. Harvest stage starts from about day ${h.das_min}, so it has been reached.`);
  if (planned && planned >= indiaDate() && planned !== own?.from) out.push(`Harvest date planned in the app: ${dayYear(planned)}.`);
  // the weather of these days matters only when the harvest is near
  const near = own?.from ?? planned;
  if (near && daysTo(near) <= FORECAST_DAYS * 2) out.push(...await forecast(q));
  return out;
}

async function fieldView(q: FactQuery): Promise<string[]> {
  if (!q.landId) return [];
  const got = await rows(q.supabase.from('v_ndvi_decision_grade').select('acquisition_date, ndvi_value, recency_rank').eq('land_id', q.landId).order('recency_rank', { ascending: true }).limit(2));
  const [a, b] = got.filter((r) => num(r.ndvi_value) !== null);
  if (!a) return [];
  const f = (r: any) => num(r.ndvi_value)!.toFixed(2);
  return [`Satellite greenness (NDVI) of your field: ${f(a)} on ${day(a.acquisition_date)}` + (b ? `, before that ${f(b)} on ${day(b.acquisition_date)}.` : '.') +
    ' It shows how green the field is. It does not show the cause of a problem.'];
}

/** Pure. One line per product: the longest verified waiting period stored for it. Rows that name several products are left out,
 * because their number belongs to one of them only. */
export function waitingPeriods(rules: ReadonlyArray<any>): { product: string; days: number }[] {
  const by = new Map<string, { product: string; days: number }>();
  for (const r of rules) {
    const product = String(r.active_ingredient ?? '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    const days = num(r.phi_days);
    if (!product || days === null || days <= 0 || /[|/]|\bOR\b|\b(?:pre|post)-em/.test(product)) continue;
    const key = product.toLowerCase().replace(/[^a-z0-9.+]/g, '');
    const old = by.get(key);
    if (!old) by.set(key, { product, days }); else if (days > old.days) old.days = days;
  }
  return [...by.values()].sort((a, b) => a.product.localeCompare(b.product));
}
async function waitingPeriod(q: FactQuery): Promise<string[]> {
  const got = await rows(q.supabase.from('decision_rules').select('active_ingredient, phi_days').eq('is_active', true).eq('is_farmer_servable', true)
    .eq('phi_status', 'PHI_REQUIRED_VERIFIED').in('crop_code', [q.cropCode, q.cropCode.toUpperCase()]).gt('phi_days', 0).limit(300));
  const list = waitingPeriods(got);
  const label = 'the number of waiting days printed on its label for this crop';
  if (list.length === 0) return [`No waiting period is stored for products on ${word(q.cropCode)}. After the last spray, wait for ${label}, and only then harvest.`];
  return [`Days to wait from the last spray to harvest on ${word(q.cropCode)}:\n${list.map((x) => `- ${x.product}: ${x.days} days`).join('\n')}`,
    `Find the product you sprayed. If you used more than one, wait for the longest. If your product is not on this list, wait for ${label}.`];
}

const READERS: Record<string, (q: FactQuery) => Promise<string[]>> = { price, forecast, spray_day: sprayDay, due_tasks: dueTasks, variety, stage, harvest_date: harvestDate, field_view: fieldView, waiting_period: waitingPeriod };

/** The facts set up for this question type. A reader that fails is logged and gives nothing. */
export async function readQuestionFacts(intent: string, q: FactQuery): Promise<{ blocks: string[]; sources: string[]; asked: string[] }> {
  const asked = (getConfigJson<Record<string, string[]>>('question_fact_sources', {})?.[intent] ?? []).filter((k) => READERS[k]);
  const got = await Promise.all(asked.map((k) => READERS[k](q).catch((e) => {
    console.error(`[FIELD_FACT_FAILED] trace=${q.traceId} reader=${k} err=${(e as Error).message}`); return [] as string[];
  })));
  return { blocks: got.flat(), sources: asked.filter((_, i) => got[i].length > 0), asked };
}
