// Note: docs/changelog.
// THE LAND'S OWN ROOM. What the farmer asks about this land is answered from this land's own records: crop, variety, age and stage of the
// running schedule, or "no crop now" with the last season; area, soil, water, greenness; and which crop to take next.
// The AI only reads what is asked. Every sentence is a stored text (system_config land_room_texts) filled with stored values.
import { callAITask } from '../../_shared/aiConfig.ts';
import { aiRegistryClient } from '../utils/db-ssot/ai-registry-client.ts';
import { isSoilTest, pickSoilRow } from '../utils/soil-rows.ts';
import { getConfigJson } from '../utils/db-ssot/system-config-cache.ts';

export interface Season { crop: string; sown: string | null; ended: string | null; harvested: boolean }
export interface LandRecord {
  land_id: string; area: number | null; soil: string | null; water: string | null; irrigated: boolean | null; region: string | null; zone: string | null;
  /** the running schedule; null = no crop in the land */
  crop: { code: string; variety: string | null; sown: string | null; das: number | null; stage: string | null; free_from: string | null; cycle: string | null } | null;
  last: Season | null; label: string | null; soil_test: { date: string | null; ph: number | null; oc: number | null; n: number | null; p: number | null; k: number | null } | null;
  ndvi: { value: number; date: string } | null;
}
export interface Window { crop: string; season: string; regime: string; event: string; from: [number, number]; to: [number, number]; page: string | null; source?: string | null }
export interface Sequence { after: string[]; crop: string; seasons: string[]; regimes: string[]; zones: string[]; region: string | null; source: string; rule_id: string; soil_n_max: number | null }
export interface Option { crop: string; season: string; from: string | null; to: string | null; days: number; listed: boolean; page: string | null; source: string | null; rule_id: string | null }
export interface LandAsk { ask: 'land' | 'next_crop' | 'problem' | 'advice'; facts: string[]; crop: string | null; type: string | null }
export interface Settings { legumes: string[]; groups: Record<string, string>; zone_of_university: Record<string, string>; season_months: Record<string, [number, number]>; soon_days: number; max_options: number; ratoon_until: [number, number]; crop_alias: Record<string, string>; next_crop_types: string[]; max_days: number; source_names: Record<string, string> }
type Texts = Record<string, any>;

export const LAND_FACTS = ['crop', 'variety', 'sowing_date', 'stage', 'area', 'soil', 'water', 'greenness', 'last_crop'] as const;
const low = (v: unknown) => String(v ?? '').trim().toLowerCase();
const DAY = 864e5;
const at = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
const isoOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const todayInIndia = (): string => isoOf(Date.now() + 5.5 * 36e5);
export const settings = (): Settings | null => { const v = getConfigJson<Partial<Settings>>('land_room_settings', {}); return v?.legumes ? v as Settings : null; };
const textsOf = (language: string): { t: Texts; own: boolean } | null => {
  const all = getConfigJson<Record<string, Texts>>('land_room_texts', {}); const lang = low(language).split('-')[0];
  return all?.[lang] ? { t: all[lang], own: true } : all?.en ? { t: all.en, own: false } : null;
};

/** Pure. The window's first and last day on or after `from`: the one that is open then, or the next one. */
export function nextOccurrence(w: Window, from: string): { from: string; to: string } {
  const y = Number(from.slice(0, 4));
  for (let k = y - 1; k <= y + 1; k++) {
    const a = Date.UTC(k, w.from[0] - 1, w.from[1]); const wraps = w.to[0] * 100 + w.to[1] < w.from[0] * 100 + w.from[1];
    const b = Date.UTC(wraps ? k + 1 : k, w.to[0] - 1, w.to[1]);
    if (b >= at(from)) return { from: isoOf(a), to: isoOf(b) };
  }
  return { from, to: from };
}

/** Pure. Crops for this land after `prev`, from `free` on: first what a published rotation names, then other kinds of crop whose sowing time is open or near. */
export function chooseNextCrops(a: { prev: string; free: string; today: string; soil_n: number | null; nursery: ReadonlyMap<string, number>; irrigated: boolean | null; zone: string | null; region: string | null; windows: ReadonlyArray<Window>; sequences: ReadonlyArray<Sequence>; avoid: ReadonlyMap<string, string[]>; s: Settings }): Option[] {
  const { s } = a; const kind = (c: string) => (s.legumes.includes(c) ? 'legume' : s.groups[c] ?? c);
  const fits = (regimes: string[], season: string) => a.irrigated !== false || (season !== 'summer' && (regimes.length === 0 || regimes.includes('rainfed') || regimes.includes('any')));
  const waterOf = (w: Window) => (a.irrigated === true ? w.regime !== 'rainfed' : a.irrigated === false ? w.regime !== 'irrigated' : true);
  const blocked = (c: string) => c === a.prev || (a.avoid.get(c) ?? []).includes(a.prev);
  const slot = (crop: string, season: string): Omit<Option, 'listed' | 'rule_id'> | null => {
    // seedlings must be raised first: a planting time that ends before they are ready is no option any more
    const ready = isoOf(at(a.today) + (a.nursery.get(crop) ?? 0) * DAY);
    const got = a.windows.filter((w) => w.crop === crop && w.season === season && w.event !== 'nursery_sowing' && waterOf(w)).map((w) => ({ w, o: nextOccurrence(w, w.event === 'transplanting' && ready > a.free ? ready : a.free) }))
      .sort((x, y) => x.o.from.localeCompare(y.o.from))[0];
    if (got) return { crop, season, from: got.o.from, to: got.o.to, days: Math.max(0, Math.round((at(got.o.from) - at(a.free)) / DAY)), page: got.w.page, source: got.w.source ?? null };
    const m = s.season_months[season]; if (!m) return null; // no printed days: only the season is named
    const o = nextOccurrence({ crop, season, regime: 'any', event: 'sowing', from: [m[0], 1], to: [m[1], 28], page: null }, a.free);
    return { crop, season, from: null, to: null, days: Math.max(0, Math.round((at(o.from) - at(a.free)) / DAY)), page: null, source: null };
  };
  const listed: Option[] = [];
  for (const q of a.sequences) {
    if (!q.after.includes(a.prev) || blocked(q.crop) || (q.region && q.region !== a.region) || (q.zones.length > 0 && (!a.zone || !q.zones.includes(a.zone)))) continue;
    if (q.soil_n_max !== null && !(a.soil_n !== null && a.soil_n < q.soil_n_max)) continue; // only on a real soil test
    for (const season of q.seasons) {
      if (!fits(q.regimes, season)) continue;
      const o = slot(q.crop, season); if (o && o.days <= s.max_days) listed.push({ ...o, listed: true, source: q.source, rule_id: q.rule_id });
    }
  }
  const other: Option[] = [];
  for (const crop of new Set(a.windows.map((w) => w.crop))) {
    if (blocked(crop) || kind(crop) === kind(a.prev)) continue;
    for (const season of new Set(a.windows.filter((w) => w.crop === crop).map((w) => w.season))) {
      if (!fits([], season)) continue;
      const o = slot(crop, season); if (o?.from && o.days <= s.soon_days) other.push({ ...o, listed: false, rule_id: null });
    }
  }
  // a legume after another kind of crop comes first: it leaves nitrogen for the next one
  const good = (o: Option) => (kind(o.crop) === 'legume' && kind(a.prev) !== 'legume' ? 0 : 1);
  const order = (x: Option, y: Option) => good(x) - good(y) || x.days - y.days || x.crop.localeCompare(y.crop);
  const soon = listed.filter((o) => o.days <= s.soon_days).sort(order), late = listed.filter((o) => o.days > s.soon_days).sort((x, y) => x.days - y.days || order(x, y));
  const out: Option[] = [];
  const add = (l: Option[], n: number) => { for (const o of l) { if (out.length >= s.max_options || n <= 0) break; if (!out.some((p) => p.crop === o.crop)) { out.push(o); n--; } } };
  add(soon, 2); add(other.sort(order), s.max_options - out.length - (late.some((o) => !out.some((p) => p.crop === o.crop)) ? 1 : 0)); add(late, s.max_options);
  return out;
}

const fill = (t: string, v: Record<string, unknown>) => t.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
export const dateText = (iso: string, t: Texts, withYear = false) => `${Number(iso.slice(8, 10))} ${t.months[Number(iso.slice(5, 7)) - 1]}${withYear ? ` ${iso.slice(0, 4)}` : ''}`;
const nameIn = (map: any, v: string) => map?.[low(v).replace(/\s+/g, '_')] ?? v.replace(/_/g, ' ');

/** Pure. "No crop now", and what stood there last. */
export function emptyLines(r: LandRecord, t: Texts, crop: (c: string) => string): string[] {
  const out = [t.no_crop];
  if (r.last?.harvested) out.push(fill(r.last.ended ? t.last_harvested : t.last_no_date, { crop: crop(r.last.crop), date: r.last.ended ? dateText(r.last.ended, t, true) : '' }));
  else if (r.last) out.push(fill(t.last_unconfirmed, { crop: crop(r.last.crop) }));
  else if (r.label) out.push(fill(t.last_no_date, { crop: crop(r.label) }));
  else out.push(t.last_none);
  return out;
}

/** Pure. Only what was asked, from the land's record. */
export function landLines(r: LandRecord, facts: ReadonlyArray<string>, t: Texts, crop: (c: string) => string): string[] {
  const out: string[] = []; const asks = (k: string) => facts.includes(k); const c = r.crop;
  if (['crop', 'variety', 'sowing_date', 'stage'].some(asks)) {
    if (!c) out.push(...emptyLines(r, t, crop));
    else {
      out.push(fill(t.crop_now, { crop: crop(c.code) }));
      if (asks('crop') || asks('variety')) out.push(c.variety ? fill(t.variety, { variety: c.variety }) : t.variety_none);
      if ((asks('crop') || asks('sowing_date') || asks('stage')) && c.sown) out.push(fill(t.sown, { date: dateText(c.sown, t, true), days: c.das ?? '' }));
      if ((asks('crop') || asks('stage')) && c.stage) out.push(fill(t.stage, { stage: nameIn(t.stages, c.stage) }));
    }
  }
  if (asks('last_crop') && (c || !['crop', 'variety', 'sowing_date', 'stage'].some(asks))) out.push(...emptyLines(r, t, crop).slice(1));
  if (asks('area')) out.push(r.area ? fill(t.area, { area: r.area }) : t.area_none);
  if (asks('soil')) {
    out.push(r.soil ? fill(t.soil, { soil: nameIn(t.soils, r.soil) }) : t.soil_none);
    const s = r.soil_test; const v = s ? ([['ph', s.ph], ['oc', s.oc], ['n', s.n], ['p', s.p], ['k', s.k]] as const).filter(([, x]) => x !== null).map(([k, x]) => `${t[`test_${k}`]} ${x}`) : [];
    out.push(v.length ? fill(t.soil_test, { date: s!.date ? dateText(s!.date, t, true) : '', values: v.join(', ') }) : t.soil_test_none);
  }
  if (asks('water')) out.push(r.water ? fill(t.water, { water: nameIn(t.waters, r.water) }) : t.water_none);
  if (asks('greenness')) out.push(r.ndvi ? fill(t.greenness, { value: r.ndvi.value.toFixed(2), date: dateText(r.ndvi.date, t, true) }) : t.greenness_none);
  return out;
}

/** Pure. The next-crop answer. */
export function nextCropLines(r: LandRecord, prev: string, free: string, options: ReadonlyArray<Option>, ratoon: boolean, today: string, s: Settings, t: Texts, crop: (c: string) => string): string[] {
  const kindLegume = (c: string) => s.legumes.includes(c);
  const head = r.crop ? [fill(!r.crop.free_from ? t.next_after_standing_no_date : r.crop.free_from <= today ? t.next_after_ready : t.next_after_standing, { crop: crop(prev), date: r.crop.free_from ? dateText(r.crop.free_from, t, true) : '' })] : emptyLines(r, t, crop);
  const known = [r.soil ? fill(t.soil, { soil: nameIn(t.soils, r.soil) }) : '', r.water ? fill(t.water, { water: nameIn(t.waters, r.water) }) : ''].filter(Boolean).join(' ');
  const out = [[...head, known, fill(t.today, { date: dateText(today, t, true) })].filter(Boolean).join('\n')];
  if (options.length === 0 && !ratoon) return [...out, t.next_none];
  out.push(fill(t.next_intro, { crop: crop(prev) }));
  let n = 0; const lines: string[] = [];
  if (ratoon) lines.push(`${++n}. ${fill(t.ratoon, { date: dateText(`2000-${String(s.ratoon_until[0]).padStart(2, '0')}-${String(s.ratoon_until[1]).padStart(2, '0')}`, t) })}`);
  for (const o of options) {
    const open = o.from !== null && o.from <= free;
    const when = !o.from ? fill(t.when_season, { season: t.seasons[o.season] ?? o.season }) : fill(open && free <= today ? t.when_open : t.when, { from: dateText(open && !(free <= today) ? free : o.from, t, true), to: dateText(o.to!, t, true) });
    const why = kindLegume(o.crop) && !kindLegume(prev) ? t.why_legume : kindLegume(prev) && !kindLegume(o.crop) ? t.why_after_legume : t.why_other_kind;
    const src = [o.listed ? t.listed : t.not_listed, o.page ? fill(t.source_page, { page: o.page }) : o.source ? fill(t.source, { source: o.source }) : ''].filter(Boolean).join(' ');
    lines.push(`${++n}. ${crop(o.crop)} (${t.seasons[o.season] ?? o.season}): ${when} ${fill(why, { crop: crop(prev) })} ${src}`);
  }
  out.push(lines.join('\n'));
  if (r.irrigated === null) out.push(t.water_unknown);
  return [...out, t.next_close];
}

/** Pure. Keeps only what is on the lists; a crop only when he names it. */
export function readLandAsk(raw: any, message: string, crops: ReadonlySet<string>, types: ReadonlySet<string>): LandAsk {
  const flat = (v: unknown) => low(v).normalize('NFC').replace(/[\s,.;:!?।'"-]+/g, ' ').trim(); const w = flat(raw?.crop_words);
  const facts = (Array.isArray(raw?.facts) ? raw.facts : []).map(low).filter((f: string) => (LAND_FACTS as readonly string[]).includes(f));
  const ask = ['land', 'next_crop', 'problem', 'advice'].includes(low(raw?.ask)) ? low(raw.ask) as LandAsk['ask'] : 'problem';
  const type = String(raw?.type ?? '').trim().toUpperCase();
  return { ask: ask === 'land' && facts.length === 0 ? 'advice' : ask, facts, crop: crops.has(low(raw?.crop)) && w && flat(message).includes(w) ? low(raw.crop) : null, type: types.has(type) ? type : null };
}

const SYSTEM =
  'You sort what a farmer asks in the chat room of one of his lands. The message can be in any language or script, with spelling mistakes. Never answer it. ' +
  'Return JSON only: {"ask":"land"|"next_crop"|"problem"|"advice","facts":[],"crop":code or null,"crop_words":"","type":code or null}. ' +
  'land: he asks what is recorded about this land or its crop now. facts lists what he asks: crop (which crop is here), variety (which variety is planted here), sowing_date (when sown, how old), stage, ' +
  'area, soil (soil type, soil test), water (water source), greenness (satellite, NDVI), last_crop (what stood here before). ' +
  'next_crop: which crop to grow in this land next, or crop rotation. ' +
  'problem: something is wrong with a standing crop, or he asks for work on a standing crop: pest, disease, spray, fertiliser, watering, weeds, harvest. ' +
  'advice: every other question: which variety to buy for a crop, how or when to sow a crop he names, seed treatment, price, weather, schemes. ' +
  '"Which variety is planted here" is land; "which variety should I grow" is advice. ' +
  'crop: a crop he names, a code from the list, with his exact words in crop_words. type: for advice, the question type from the list that fits best.';

/** Null when the AI could not read it. */
export async function askOfLand(message: string, crops: ReadonlyMap<string, string[]>, types: ReadonlyArray<string>, traceId: string): Promise<LandAsk | null> {
  const db = aiRegistryClient(); if (!db) return null;
  const r = await callAITask({
    db, task: 'brain.nlu', functionName: 'ai-agriculture-chat',
    messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: `Crops: ${[...crops].map(([c, n]) => `${c} (${n.join(', ')})`).join('; ')}\nQuestion types: ${types.join(', ')}\n\nFarmer's message:\n${message}` }],
    maxOutputTokens: 150, temperature: 0, attemptTimeoutMs: 5000, timeoutMs: 9000, metadata: { caller: 'landRoom' },
  });
  if (!r.ok) { console.warn(`[LAND_ROOM] trace=${traceId} model_failed=${r.errorClass}`); return null; }
  try { return readLandAsk(JSON.parse(r.content.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')), message, new Set(crops.keys()), new Set(types)); }
  catch { console.warn(`[LAND_ROOM] trace=${traceId} answer_not_json`); return null; }
}

/** The stored variety, or null when the field only repeats the crop's own name. */
export const realVariety = (v: unknown, ...crop: unknown[]): string | null => { const s = String(v ?? '').trim(); return s && !crop.some((c) => low(c).replace(/_/g, ' ') === low(s).replace(/_/g, ' ')) ? s : null; };

async function rows(p: any): Promise<any[]> { const { data, error } = await p; if (error) throw new Error(error.message); return data ?? []; }

/** Crop code → its names (English, Marathi, Hindi). */
export async function loadCropNames(supabase: any): Promise<Map<string, string[]>> {
  const got = await rows(supabase.from('crops').select('id, value, label, label_mr, label_hi').eq('is_active', true).limit(500));
  return new Map(got.map((c: any) => [low(c.value), [c.label, c.label_mr, c.label_hi].map((x) => String(x ?? '').trim()).map((x) => x || String(c.label ?? c.value))]));
}

/** The land's own record. `ctx` is the land context of this turn (its stage is the one the brain uses). */
export async function loadLandRecord(supabase: any, ctx: any, landId: string, language: string, canonical: (v: string) => string, s: Settings): Promise<LandRecord> {
  const sched = ctx?.crop_schedule ?? null;
  const [land, seasons, soil, water, region, cropRows, variety] = await Promise.all([
    rows(supabase.from('lands').select('id, area_acres, soil_type, water_source, current_crop').eq('id', landId).limit(1)),
    rows(supabase.from('land_crop_season').select('crop_id, crop_name, sowing_date, ended_on, end_type, harvest_confirmed, status').eq('land_id', landId).eq('status', 'closed').order('sowing_date', { ascending: false }).limit(20)),
    rows(supabase.from('soil_health').select('*').eq('land_id', landId).order('test_date', { ascending: false }).limit(10)),
    rows(supabase.from('water_sources').select('value, is_irrigated').limit(50)),
    rows(supabase.from('v_land_region').select('region_code, university_code').eq('land_id', landId).limit(1)),
    rows(supabase.from('crops').select('id, value').limit(500)),
    sched?.variety_id ? rows(supabase.from('v_crop_varieties').select('*').eq('variety_id', sched.variety_id).limit(1)) : Promise.resolve([]),
  ]);
  const l = land[0] ?? {}; const num = (v: unknown) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const byId = new Map(cropRows.map((c: any) => [c.id, low(c.value)])); const code = (id: unknown, name: unknown) => byId.get(id) ?? (low(canonical(String(name ?? ''))) || null);
  // a cancelled schedule is no season: nothing was harvested there
  const real = seasons.filter((z: any) => z.end_type !== 'cancelled' && code(z.crop_id, z.crop_name));
  const z = real.sort((a: any, b: any) => String(b.ended_on ?? '').localeCompare(String(a.ended_on ?? '')))[0];
  // rows that only fill the table (regional defaults, test data, map estimates) are not a soil test of this land
  const picked = pickSoilRow(soil); const test = isSoilTest(picked) ? picked : null;
  const w = water.find((x: any) => low(x.value) === low(l.water_source)); const lang = low(language).split('-')[0]; const bio = ctx?.biological_state ?? ctx?.phenology ?? null;
  const cropCode = sched ? low(canonical(String(bio?.crop_code ?? sched.crop_name ?? ''))) : null;
  let free: string | null = sched?.expected_harvest_date ? String(sched.expected_harvest_date).slice(0, 10) : null;
  if (cropCode && !free && sched?.sowing_date) {
    const st = await rows(supabase.from('crop_stage_master').select('growth_stage, das_min, das_max, das_reference, cultivation_method, is_active').eq('crop_code', cropCode).eq('growth_stage', 'harvest').limit(20));
    const h = st.find((x: any) => x.is_active !== false && low(x.cultivation_method) === low(sched.cultivation_method) && x.das_min !== null); const start = low(h?.das_reference) === 'transplanting' ? sched.transplant_date : sched.sowing_date;
    if (h && start) free = isoOf(at(String(start)) + Number(h.das_min) * DAY);
  }
  return {
    land_id: landId, area: num(l.area_acres), soil: l.soil_type || null, water: l.water_source || null, irrigated: typeof w?.is_irrigated === 'boolean' ? w.is_irrigated : null,
    region: region[0]?.region_code ? String(region[0].region_code).toUpperCase() : null, zone: s.zone_of_university[String(region[0]?.university_code ?? '')] ?? null,
    crop: cropCode ? { code: cropCode, variety: variety[0]?.[`label_${lang}`] || variety[0]?.name || realVariety(sched.crop_variety, cropCode, sched.crop_name), sown: sched.sowing_date ? String(sched.sowing_date).slice(0, 10) : null,
      das: typeof ctx?.days_since_sowing === 'number' ? ctx.days_since_sowing : null, stage: ctx?.growth_stage ?? null, free_from: free, cycle: ctx?.crop_cycle ?? null } : null,
    last: z ? { crop: code(z.crop_id, z.crop_name)!, sown: z.sowing_date, ended: z.ended_on, harvested: z.harvest_confirmed === true } : null,
    label: low(canonical(String(l.current_crop ?? ''))) || null,
    soil_test: test ? { date: test.test_date ?? null, ph: num(test.ph_level), oc: num(test.organic_carbon), n: num(test.nitrogen_kg_per_ha), p: num(test.phosphorus_kg_per_ha), k: num(test.potassium_kg_per_ha) } : null,
    ndvi: num(ctx?.ndvi?.value) !== null && ctx.ndvi.date ? { value: Number(ctx.ndvi.value), date: String(ctx.ndvi.date).slice(0, 10) } : null,
  };
}

async function loadRotation(supabase: any, region: string | null, s: Settings): Promise<{ windows: Window[]; sequences: Sequence[]; avoid: Map<string, string[]>; nursery: Map<string, number> }> {
  const [win, rules, raised] = await Promise.all([
    region ? rows(supabase.from('crop_sowing_window').select('*').eq('region_code', region).eq('is_active', true).eq('review_status', 'approved').limit(500)) : Promise.resolve([]),
    rows(supabase.from('decision_rules').select('rule_id, conditions_json, scientific_source, region_code, rule_intent').eq('category', 'crop_rotation').eq('is_active', true).eq('is_farmer_servable', true).limit(300)),
    rows(supabase.from('crop_stage_master').select('crop_code, growth_stage, das_max').eq('is_active', true).eq('growth_stage', 'nursery').limit(100)),
  ]);
  const name = (c: unknown) => s.crop_alias[low(c)] ?? low(c); const arr = (v: unknown) => (Array.isArray(v) ? v : v ? [v] : []).map(low);
  const sequences: Sequence[] = []; const avoid = new Map<string, string[]>();
  for (const r of rules) {
    const j = r.conditions_json ?? {}; const after = arr(j.previous_crop).map(name); const region_code = r.region_code ? String(r.region_code).toUpperCase() : null;
    if (after.length === 0) continue;
    if (j.avoid_crop) { if (!region_code || region_code === region) avoid.set(name(j.avoid_crop), [...(avoid.get(name(j.avoid_crop)) ?? []), ...after]); continue; }
    if (j.recommended_crop) sequences.push({ after, crop: name(j.recommended_crop), seasons: arr(j.season), regimes: arr(j.irrigation_type), zones: arr(j.agro_zone), region: region_code, source: String(r.scientific_source ?? '').replace(/\.$/, ''), rule_id: r.rule_id, soil_n_max: Number.isFinite(Number(j.soil_n_max ?? NaN)) ? Number(j.soil_n_max) : null });
  }
  return { windows: win.map((w: any) => ({ crop: low(w.crop_code), season: low(w.season), regime: low(w.water_regime) || 'any', event: low(w.window_event), from: [Number(w.start_month), Number(w.start_day)], to: [Number(w.end_month), Number(w.end_day)],
    page: low(w.source_code).startsWith('mpkv_krishi_darshani') ? /printed pages? (\d+)/.exec(String(w.source_locator ?? ''))?.[1] ?? null : null, source: s.source_names[String(w.source_code)] ?? null })), sequences, avoid, nursery: new Map(raised.map((n: any) => [low(n.crop_code), Number(n.das_max ?? 0)])) };
}

export interface RoomReply { blocks: string[]; own_language: boolean; rule_ids: string[]; kind: string }
/** Null when the texts or settings are not stored, or a read failed: the caller goes on as before. */
export async function answerFromLand(a: { supabase: any; ctx: any; landId: string; language: string; ask: LandAsk; canonical: (v: string) => string; traceId: string }): Promise<RoomReply | null> {
  try {
    const s = settings(), x = textsOf(a.language); if (!s || !x) { console.error(`[LAND_ROOM] trace=${a.traceId} land_room_settings or land_room_texts is missing`); return null; }
    const names = await loadCropNames(a.supabase);
    const byName = new Map([...names].flatMap(([c, n]) => [c, ...n.flatMap((x) => [x, ...x.split('/')])].map((x) => [low(x), c] as [string, string])).reverse());
    const r = await loadLandRecord(a.supabase, a.ctx, a.landId, a.language, (v) => byName.get(low(v)) ?? a.canonical(v), s);
    const lang = low(a.language).split('-')[0]; const crop = (c: string) => (names.get(c)?.[lang === 'mr' ? 1 : lang === 'hi' ? 2 : 0] ?? c.replace(/_/g, ' ')).split('/')[0].trim();
    if (r.label && !names.has(r.label)) r.label = null; // "pulses" and the like name no crop
    const reply = (kind: string, blocks: string[], rule_ids: string[] = []): RoomReply => ({ blocks, own_language: x.own, rule_ids, kind });
    if (a.ask.ask === 'land') return reply('LAND_RECORD', [landLines(r, a.ask.facts, x.t, crop).join('\n')]);
    if (a.ask.ask !== 'next_crop') return r.crop ? null : reply('NO_CROP_IN_LAND', [emptyLines(r, x.t, crop).join('\n'), x.t.no_crop_help]);
    const prev = r.crop?.code ?? r.last?.crop ?? r.label; const today = todayInIndia();
    if (!prev) return reply('NEXT_CROP_NO_HISTORY', [emptyLines(r, x.t, crop).join('\n'), x.t.next_no_history]);
    const free = r.crop?.free_from && r.crop.free_from > today ? r.crop.free_from : today;
    const d = await loadRotation(a.supabase, r.region, s);
    const options = chooseNextCrops({ prev, free, today, soil_n: r.soil_test?.n ?? null, irrigated: r.irrigated, zone: r.zone, region: r.region, ...d, s });
    const md = Number(free.slice(5, 7)) * 100 + Number(free.slice(8, 10)); const until = s.ratoon_until[0] * 100 + s.ratoon_until[1];
    const ratoon = r.crop?.code === 'sugarcane' && low(r.crop.cycle) !== 'ratoon' && r.region === 'IN-MH' && (md >= 901 || md <= until);
    console.log(`[LAND_ROOM] trace=${a.traceId} next_crop prev=${prev} free=${free} irrigated=${r.irrigated} zone=${r.zone} options=[${options.map((o) => `${o.crop}:${o.season}:${o.days}d:${o.listed ? 'listed' : 'time'}`).join(',')}] ratoon=${ratoon}`);
    // he named a crop that is not in this land: first what is known of it for this area, then what fits this land
    const named = a.ask.crop && a.ask.crop !== r.crop?.code ? a.ask.crop : null;
    const listed = named ? options.some((o) => o.crop === named) : false; const note = named && !listed ? x.t.named_crop_no_data : null;
    return reply('NEXT_CROP', [...(note ? [fill(note, { crop: crop(named!) })] : []), ...nextCropLines(r, prev, free, options, ratoon, today, s, x.t, crop)], options.map((o) => o.rule_id).filter((v): v is string => !!v));
  } catch (e) { console.error(`[LAND_ROOM] trace=${a.traceId} failed err=${(e as Error).message}`); return null; }
}
