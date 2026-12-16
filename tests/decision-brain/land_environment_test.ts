// deno test --allow-read --allow-env --allow-net --no-lock --node-modules-dir=none --no-check land_environment_test.ts
//
// 2026-12-16 — LAND WEATHER / SOIL GATE (decision brain item 3). Checks decision/land-environment.ts and its wiring in
// the cause graph (decision/hypothesis-graph-evaluator.ts) and the card builder
// (decision/hypothesis-clarification-builder.ts).
//
//   LE1  only the structured value_json form is read; every live WEATHER / SOIL row shape stays ignored
//   LE2  weather window: min / max / mean / sum / count_days over the last N days; too few days or stale data = NO_DATA
//   LE3  soil: no source counts as measured by default (soil only ranks); with system_config
//        environment_soil_measured_sources a measured row can rule out and is preferred over a modelled one
//   LE4  every live WEATHER / SOIL row of the 99 is ignored (no row is in the structured form yet)
//   ENV1 cards: a cause whose rule_out row fails with complete land weather is not offered; other cards stay
//   ENV2 cards: missing weather never blocks — the same cards as with no land at all
//   ENV3 cards: modelled soil never removes a cause; measured soil does
//   ENV4 cards: a rank row that holds moves the cause's own card up by the configured weight (default 0.05)
//   ENV5 graph: the evaluator marks the cause ENV_RULED_OUT and keeps its environment checks on the candidate
//
// The thresholds below are TEST DATA ONLY (no agronomy): they exercise the mechanism. Real rows come from published
// sources and reach the database only through a reviewed migration.
import { assert, assertEquals } from './assert.ts';
import { makeMockSupabase } from './mock_supabase.ts';

const BASE = Deno.env.get('BRAIN_SRC') ?? '../../supabase/functions/ai-agriculture-chat';
const gz = await Deno.readFile(new URL('./fixture_cards_live.json.gz', import.meta.url));
const FX = JSON.parse(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).text());

// The resolver's alias step builds its own supabase-js client; answer its two REST reads from the fixture.
Deno.env.set('SUPABASE_URL', 'http://fixture.local');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'fixture-key');
const _realFetch = globalThis.fetch;
globalThis.fetch = (async (input: any, init?: any) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  if (url.host !== 'fixture.local') return _realFetch(input, init);
  const table = url.pathname.split('/').pop();
  const rows: any[] = table === 'observation_aliases' ? FX.observation_aliases : table === 'observation_master' ? FX.observation_master : [];
  const off = Number(url.searchParams.get('offset') ?? 0);
  const lim = url.searchParams.get('limit');
  const range = (init?.headers instanceof Headers ? init.headers.get('Range') : init?.headers?.Range) as string | undefined;
  let from = off, to = lim != null ? off + Number(lim) - 1 : rows.length - 1;
  if (range) { const m = range.match(/(\d+)-(\d+)/); if (m) { from = +m[1]; to = +m[2]; } }
  return new Response(JSON.stringify(rows.slice(from, to + 1)), { status: 200, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;

const SAVED = [console.log, console.warn, console.info, console.debug, console.error] as const;
const mute = () => { console.log = console.warn = console.info = console.debug = console.error = () => {}; };
const unmute = () => { [console.log, console.warn, console.info, console.debug, console.error] = SAVED as any; };

const le = await import(`${BASE}/decision/land-environment.ts`);
const skc = await import(`${BASE}/utils/stage-knowledge-cache.ts`);
const sc = await import(`${BASE}/utils/db-ssot/system-config-cache.ts`);
const hcb = await import(`${BASE}/decision/hypothesis-clarification-builder.ts`);
const hge = await import(`${BASE}/decision/hypothesis-graph-evaluator.ts`);

const base = makeMockSupabase(FX).client;
mute();
await skc.loadStageKnowledge(base);
(globalThis as any).__stageKnowledgeCacheRef = skc;
await sc.preloadSystemConfig(base);
unmute();

// LE3 / ENV3 need a measured soil source; the live system_config has none (soil only ranks by default).
const baseWithMeasured = makeMockSupabase({ ...FX, system_config: [...FX.system_config,
  { config_key: 'environment_soil_measured_sources', config_value: { sources: ['manual'] } }] }).client;
const loadMeasured = async (on: boolean) => { mute(); try { await sc.preloadSystemConfig(on ? baseWithMeasured : base, { force: true }); } finally { unmute(); } };

const day = (n: number) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const TODAY = day(0);
const envOf = (rows: Array<[number, Record<string, number | null>]>, soil: any = null) => ({
  land_id: 'x', as_of: TODAY, days: new Map(rows.map(([n, v]) => [day(n), v])), soil,
});
const wx = (field: string, stat: string, window_days: number, operator: string, value: unknown, role: string, extra: any = {}) =>
  ({ condition_type: 'WEATHER', operator, value_json: { field, stat, window_days, value, role, source_id: 'TEST', ...extra } });
const soilRow = (field: string, operator: string, value: unknown, role: string, extra: any = {}) =>
  ({ condition_type: 'SOIL', operator, value_json: { field, stat: 'latest', value, role, source_id: 'TEST', ...extra } });
const last = (n: number, v: Record<string, number | null>) => Array.from({ length: n }, (_, i) => [i, v] as [number, Record<string, number | null>]);

Deno.test('LE1 only the structured form is read', () => {
  for (const r of [
    { condition_type: 'WEATHER', condition_key: 'humidity', operator: 'GT', value_json: 80 },
    { condition_type: 'WEATHER', condition_key: 'temperature', operator: 'EQUALS', value_json: { value: true } },
    { condition_type: 'WEATHER', condition_key: 'temperature', operator: 'LT', value_json: { threshold: 5 } },
    { condition_type: 'SOIL', condition_key: 'soil_nitrogen', operator: 'EQUALS', value_json: 'LOW' },
    { condition_type: 'SOIL', condition_key: 'soil_moisture', operator: 'EQUALS', value_json: { value: 'DRY' } },
    wx('tmin_c', 'min', 7, 'LT', 5, 'rule_out', { source_id: '' }),     // no source
    wx('tmin_c', 'min', 7, 'LT', 5, 'veto'),                            // unknown role
    wx('tmin_c', 'median', 7, 'LT', 5, 'rank'),                         // unknown stat
    wx('tmin_c', 'min', 0, 'LT', 5, 'rank'),                            // no window
    { condition_type: 'OBSERVATION', operator: 'EQUALS', value_json: { field: 'tmin_c', stat: 'min', window_days: 7, value: 5, role: 'rank', source_id: 'T' } },
  ]) assertEquals(le.parseEnvironmentCondition(r as any), null);
  const s = le.parseEnvironmentCondition(wx('tmin_c', 'min', 7, 'LT', 5, 'rule_out') as any);
  assertEquals([s?.kind, s?.field, s?.stat, s?.window_days, s?.operator, s?.role], ['WEATHER', 'tmin_c', 'min', 7, 'LT', 'rule_out']);
});

Deno.test('LE2 weather window statistics, coverage and freshness', () => {
  const spec = (r: any) => le.parseEnvironmentCondition(r)!;
  const warm = envOf(last(10, { tmin_c: 18, tmax_c: 31, rain_mm: 0, rh_pct: 60 }));
  assertEquals(le.evaluateEnvironmentCondition(spec(wx('tmin_c', 'min', 7, 'LT', 5, 'rule_out')), warm).status, 'FAIL');
  assertEquals(le.evaluateEnvironmentCondition(spec(wx('tmax_c', 'max', 7, 'GT', 30, 'rank')), warm).status, 'PASS');
  assertEquals(le.evaluateEnvironmentCondition(spec(wx('rain_mm', 'sum', 7, 'GTE', 1, 'rule_out')), warm).status, 'FAIL');
  assertEquals(le.evaluateEnvironmentCondition(spec(wx('rh_pct', 'mean', 7, 'BETWEEN', 50, 'rank', { value_max: 70 })), warm).status, 'PASS');
  const humid = envOf([...last(4, { rh_pct: 92 }), ...[4, 5, 6].map((n) => [n, { rh_pct: 60 }] as [number, any])]);
  const cd = le.evaluateEnvironmentCondition(spec(wx('rh_pct', 'count_days', 7, 'GTE', 3, 'rank', { day_op: 'GT', day_value: 90 })), humid);
  assertEquals([cd.status, cd.observed], ['PASS', 4]);
  // 3 of 7 days present (< 80 %) → NO_DATA, never a rule-out
  const gap = envOf(last(3, { tmin_c: 18 }));
  assertEquals(le.evaluateEnvironmentCondition(spec(wx('tmin_c', 'min', 7, 'LT', 5, 'rule_out')), gap).status, 'NO_DATA');
  // newest day 5 days old → NO_DATA
  const stale = envOf(Array.from({ length: 10 }, (_, i) => [i + 5, { tmin_c: 18 }] as [number, any]));
  assertEquals(le.evaluateEnvironmentCondition(spec(wx('tmin_c', 'min', 7, 'LT', 5, 'rule_out')), stale).status, 'NO_DATA');
  assertEquals(le.evaluateEnvironmentCondition(spec(wx('tmin_c', 'min', 7, 'LT', 5, 'rule_out')), null).status, 'NO_DATA');
  const res = le.evaluateHypothesisEnvironment([wx('tmin_c', 'min', 7, 'LT', 5, 'rule_out'), wx('tmax_c', 'max', 7, 'GT', 30, 'rank')] as any, warm);
  assert(res?.ruled_out?.startsWith('ENV_RULED_OUT('), 'rule_out fails');
  assertEquals([res?.passed, res?.failed], [1, 0]);
  assertEquals(le.evaluateHypothesisEnvironment([wx('tmin_c', 'min', 7, 'LT', 5, 'rule_out')] as any, gap)?.ruled_out, null);
});

Deno.test('LE3 soil only ranks unless its source is listed as measured; a measured row is preferred', async () => {
  const spec = le.parseEnvironmentCondition(soilRow('soil_ph', 'LT', 5.5, 'rule_out') as any)!;
  const soil = (source: string) => ({ soil_ph: 7.8, soil_n_level: null, soil_p_level: null, soil_k_level: null, soil_moisture_status: null, soil_texture: null, source, measured_on: TODAY });
  await loadMeasured(false);
  const d = le.evaluateEnvironmentCondition(spec, envOf([], soil('manual')));
  assertEquals([d.status, d.effective_role], ['FAIL', 'rank']); // default: nothing is measured
  await loadMeasured(true);
  const g = le.evaluateEnvironmentCondition(spec, envOf([], soil('soilgrid')));
  assertEquals([g.status, g.effective_role], ['FAIL', 'rank']);
  const m = le.evaluateEnvironmentCondition(spec, envOf([], soil('manual')));
  assertEquals([m.status, m.effective_role], ['FAIL', 'rule_out']);
  const old = le.parseEnvironmentCondition(soilRow('soil_ph', 'LT', 5.5, 'rule_out', { window_days: 365 }) as any)!;
  assertEquals(le.evaluateEnvironmentCondition(old, envOf([], { ...soil('manual'), measured_on: day(800) })).status, 'NO_DATA');
  const { client } = makeMockSupabase({ soil_health: [
    { land_id: 'le3', source: 'soilgrid', ph_level: 6.1, updated_at: `${TODAY}T10:00:00Z` },
    { land_id: 'le3', source: 'manual', ph_level: 7.2, test_date: day(30), updated_at: `${day(30)}T10:00:00Z` },
  ], land_gdd_daily: [], land_weather_state: [] });
  const env = await le.loadLandEnvironment(client, 'le3');
  assertEquals([env?.soil?.source, env?.soil?.soil_ph], ['manual', 7.2]);
});

Deno.test('LE4 every live WEATHER / SOIL row stays ignored', () => {
  const live = FX.hypothesis_conditions.filter((c: any) => ['WEATHER', 'SOIL'].includes(String(c.condition_type).toUpperCase()));
  assert(live.length > 0, 'live rows present in the fixture');
  assertEquals(live.filter((c: any) => le.parseEnvironmentCondition(c) !== null).length, 0);
});

// ── card and graph integration on the live card tables ─────────────────────────────────────────────
const low = (s: unknown) => String(s ?? '').trim().toLowerCase();
const HYP_CROP = new Map<string, string>(FX.hypothesis_master.filter((h: any) => h.is_active).map((h: any) => [h.hypothesis_id, low(h.crop_group)]));
const CROPS = Array.from(new Set(HYP_CROP.values())).filter((c) => c && c !== 'all').sort();
const INTENTS = FX.observation_intent_master
  .filter((i: any) => i.is_active !== false && i.routing_target === 'SYMBOLIC_BRAIN' && ['SYMPTOM_DRIVEN', 'AUTO', 'DIFFERENTIAL'].includes(i.clarification_mode))
  .map((i: any) => i.intent_code).sort();
function midStage(crop: string): [string, number] | null {
  const m = new Map<string, number>();
  for (const s of FX.crop_stage_master) if (low(s.crop_code) === crop && s.is_active !== false) {
    const g = low(s.growth_stage); if (!g || m.has(g)) continue;
    const lo = Number(s.das_min ?? 0), hi = Number(s.das_max ?? lo); m.set(g, Math.round((lo + hi) / 2));
  }
  const all = Array.from(m.entries()); return all.length ? all[Math.floor(all.length / 2)] : null;
}
async function build(client: any, crop: string, stage: string, das: number, intent: string, landId: string | null) {
  mute();
  try {
    const r = await hcb.buildHypothesisClarificationOptions({
      supabase: client, intent_code: intent, crop_code: crop, crop_stage: stage, DAS: das, language: 'en', max: 8,
      trace_id: `le_${crop}_${intent}_${landId ?? 'none'}`, ...(landId ? { canonical_context: { land_id: landId } } : {}),
    } as any);
    return (r.options ?? []).filter((o: any) => low(o.observation_key) !== 'photo_upload');
  } finally { unmute(); }
}

// Pick a turn whose cards come from at least two causes, with a card that belongs to one cause only (H).
let PICK: { crop: string; stage: string; das: number; intent: string; H: string; base: any[] } | null = null;
for (const crop of CROPS) {
  const st = midStage(crop); if (!st) continue;
  for (const intent of INTENTS) {
    const opts = await build(base, crop, st[0], st[1], intent, null);
    const solo = opts.find((o: any) => (o.hypothesis_ids ?? []).length === 1);
    if (!solo) continue;
    const H = solo.hypothesis_ids[0];
    if (!opts.some((o: any) => !(o.hypothesis_ids ?? []).includes(H))) continue;
    PICK = { crop, stage: st[0], das: st[1], intent, H, base: opts }; break;
  }
  if (PICK) break;
}

// Test-only rows for H and five test lands.
const dailyGdd = (land: string, n: number, tmin: number) => Array.from({ length: n }, (_, i) => ({ land_id: land, obs_date: day(i), tmax_c: tmin + 12, tmin_c: tmin }));
const FX2 = PICK ? {
  ...FX,
  hypothesis_conditions: [
    ...FX.hypothesis_conditions,
    { id: 'le_w', hypothesis_id: PICK.H, condition_type: 'WEATHER', condition_key: 'le_tmin', operator: 'LT', is_required: false, is_discriminator: false, weight: 0, is_quarantined: false,
      value_json: { field: 'tmin_c', stat: 'min', window_days: 7, value: 5, role: 'rule_out', source_id: 'TEST' } },
    { id: 'le_s', hypothesis_id: PICK.H, condition_type: 'SOIL', condition_key: 'le_ph', operator: 'LT', is_required: false, is_discriminator: false, weight: 0, is_quarantined: false,
      value_json: { field: 'soil_ph', stat: 'latest', value: 5.5, role: 'rule_out', source_id: 'TEST' } },
  ],
  land_gdd_daily: [...dailyGdd('land-warm', 10, 18), ...dailyGdd('land-gap', 3, 18), ...dailyGdd('land-soilgrid', 10, 2), ...dailyGdd('land-manual', 10, 2), ...dailyGdd('land-pass', 10, 2)],
  land_weather_state: [],
  soil_health: [
    { land_id: 'land-soilgrid', source: 'soilgrid', ph_level: 7.8, updated_at: `${TODAY}T00:00:00Z` },
    { land_id: 'land-manual', source: 'manual', ph_level: 7.8, test_date: TODAY, updated_at: `${TODAY}T00:00:00Z` },
  ],
} : null;
const c2 = FX2 ? makeMockSupabase(FX2).client : null;
await loadMeasured(true);
const has = (opts: any[], H: string) => opts.some((o: any) => (o.hypothesis_ids ?? []).includes(H));
const codesOf = (opts: any[]) => opts.map((o: any) => o.observation_code);

Deno.test('ENV1 a cause whose rule_out weather fails is not offered; other cards stay', async () => {
  assert(PICK, 'a multi-cause card turn exists in the live tables');
  console.log(`ENV pick: ${PICK!.crop}/${PICK!.stage}/${PICK!.intent} H=${PICK!.H} cards=${PICK!.base.length}`);
  const opts = await build(c2, PICK!.crop, PICK!.stage, PICK!.das, PICK!.intent, 'land-warm');
  assert(!has(opts, PICK!.H), 'H removed');
  assert(opts.length > 0, 'other causes still offer cards');
});

Deno.test('ENV2 missing weather never blocks: same cards as with no land', async () => {
  const opts = await build(c2, PICK!.crop, PICK!.stage, PICK!.das, PICK!.intent, 'land-gap');
  assertEquals(codesOf(opts), codesOf(PICK!.base));
  const none = await build(c2, PICK!.crop, PICK!.stage, PICK!.das, PICK!.intent, 'land-unknown');
  assertEquals(codesOf(none), codesOf(PICK!.base));
});

Deno.test('ENV3 modelled soil never removes a cause; measured soil does', async () => {
  const g = await build(c2, PICK!.crop, PICK!.stage, PICK!.das, PICK!.intent, 'land-soilgrid');
  assert(has(g, PICK!.H), 'SoilGrids pH does not remove H');
  const m = await build(c2, PICK!.crop, PICK!.stage, PICK!.das, PICK!.intent, 'land-manual');
  assert(!has(m, PICK!.H), 'a measured pH removes H');
});

Deno.test('ENV4 a rank row that holds lifts the cause\'s own card by the configured weight', async () => {
  const solo = (opts: any[]) => opts.find((o: any) => (o.hypothesis_ids ?? []).length === 1 && o.hypothesis_ids[0] === PICK!.H);
  const before = solo(PICK!.base); const after = solo(await build(c2, PICK!.crop, PICK!.stage, PICK!.das, PICK!.intent, 'land-pass'));
  assert(before && after, 'H card present in both');
  assertEquals(Math.round((after.aggregate_score - before.aggregate_score) * 1000) / 1000, 0.05);
});

Deno.test('ENV5 graph evaluator: ENV_RULED_OUT, with the checks on the candidate', async () => {
  const anchors = FX2!.hypothesis_conditions.filter((c: any) => c.hypothesis_id === PICK!.H && c.condition_type === 'OBSERVATION');
  const signs = anchors.flatMap((c: any) => hcb.extractObservationCodes(c)).slice(0, 2);
  assert(signs.length > 0, 'H has observation signs');
  const run = async (land: string) => {
    mute();
    try {
      return await hge.evaluateHypothesisGraph({ supabase: c2, crop_code: PICK!.crop, crop_group: PICK!.crop, growth_stage: PICK!.stage,
        das: PICK!.das, observation_codes: signs, trace_id: `le5_${land}`, canonical_context: { land_id: land } } as any);
    } catch (e) { return { candidates: [], eliminated: [], error: String(e) } as any; } finally { unmute(); }
  };
  const warm = await run('land-warm');
  const elim = (warm.eliminated ?? []).find((c: any) => c.hypothesis_id === PICK!.H);
  assert(!(warm.candidates ?? []).some((c: any) => c.hypothesis_id === PICK!.H), 'H not a surviving candidate');
  assert(elim?.eliminated_reason?.startsWith('ENV_RULED_OUT('), `reason ${elim?.eliminated_reason}`);
  assertEquals(elim?.environment?.checks?.map((c: any) => `${c.field}:${c.status}`), ['tmin_c:FAIL', 'soil_ph:NO_DATA']);
  const gap = await run('land-gap');
  const g = [...(gap.candidates ?? []), ...(gap.eliminated ?? [])].find((c: any) => c.hypothesis_id === PICK!.H);
  assert(!String(g?.eliminated_reason ?? '').startsWith('ENV_RULED_OUT'), 'missing data never rules out');
  assertEquals(g?.environment?.no_data, ['tmin_c', 'soil_ph']);
});
