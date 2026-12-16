// deno test --allow-read --allow-env --allow-net --no-lock --node-modules-dir=none --no-check card_crop_gate_test.ts
//
// 2026-12-16 — CARD CROP GATE. Runs the REAL card path (runtime/observation-selector-contract.ts
// attemptDbClarificationRescue: hypothesis graph first, then the router and intent-group fallbacks) over the
// live card tables of all 12 crops (fixture_cards_live.json.gz) and checks every card a farmer would see.
//   own   = the sign is an OBSERVATION condition of an active cause of the field's crop
//   other = the sign belongs only to causes of other crops
//   dead  = the sign belongs to no active cause
//
//   CC1  each crop at one stage, every symptom question type the crop can get (observation_intent_master
//        .applicable_crops): no 'other' and no 'dead' card; own-card turns never drop below the floor
//   CC2  wheat / tillering / YELLOWING: live code showed four rice cards (blast, false smut, bakanae); every card
//        must now be a wheat cause sign
//   CC3  router fallback: candidate codes from another crop or from no cause are not rendered
//   CC4  crop unknown: the intent-group fallback still offers cards (behaviour unchanged)
//
// Fixture: read-only export of project qfklkkzxemsbeniyugiz on 2026-12-16 — every row of hypothesis_master,
// hypothesis_conditions, observation_master, observation_intent_master, intent_observation_mapping,
// observation_aliases, crop_stage_master, crop_stage_graph, crop_stage_knowledge, system_config, decision_rules
// (stage/age columns), hypothesis_rule_mapping; observation_translations in en and mr. Columns limited to what the
// card path reads. Refresh it whenever those tables change.
import { assert, assertEquals } from './assert.ts';
import { makeMockSupabase } from './mock_supabase.ts';

const BASE = Deno.env.get('BRAIN_SRC') ?? '../../supabase/functions/ai-agriculture-chat';
const gz = await Deno.readFile(new URL('./fixture_cards_live.json.gz', import.meta.url));
const FX = JSON.parse(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).text());

/** CC1 floor: of the 590 turns, those that show at least one own-crop card (2026-12-16 fixed code: 378; live code
 *  v171 on the same data: 295, with 611 cards of another crop or of no cause). */
const CC1_OWN_FLOOR = 378;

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

const { client } = makeMockSupabase(FX);
const skc = await import(`${BASE}/utils/stage-knowledge-cache.ts`);
const sc = await import(`${BASE}/utils/db-ssot/system-config-cache.ts`);
const osc = await import(`${BASE}/runtime/observation-selector-contract.ts`);

const SAVED = [console.log, console.warn, console.info, console.debug, console.error] as const;
const mute = () => { console.log = console.warn = console.info = console.debug = console.error = () => {}; };
const unmute = () => { [console.log, console.warn, console.info, console.debug, console.error] = SAVED as any; };
mute();
await skc.loadStageKnowledge(client);
(globalThis as any).__stageKnowledgeCacheRef = skc; // same registration as agents/orchestrator.ts
await sc.preloadSystemConfig(client);
unmute();

// ── sign → crops of the active causes that list it (independent of the code under test) ──────────
const low = (s: unknown) => String(s ?? '').trim().toLowerCase();
const OBS_KEYS = ['code', 'codes', 'observation', 'observations', 'observation_code', 'observation_codes', 'reported_code', 'reported_codes', 'symptom', 'symptoms'];
function condCodes(c: any): string[] {
  const out: string[] = [];
  const push = (v: any) => { if (v == null || typeof v === 'boolean' || typeof v === 'number') return; const s = String(v).trim(); if (s && !['true', 'false'].includes(low(s))) out.push(low(s)); };
  const walk = (v: any, hint?: string) => {
    if (v == null || typeof v === 'boolean' || typeof v === 'number') return;
    if (typeof v === 'string') { if (!hint || OBS_KEYS.includes(low(hint))) push(v); return; }
    if (Array.isArray(v)) { for (const x of v) typeof x === 'string' ? push(x) : walk(x, hint); return; }
    if (typeof v === 'object') for (const [k, ch] of Object.entries(v)) walk(ch, OBS_KEYS.includes(low(k)) ? k : undefined);
  };
  walk(c.value_json);
  if (out.length === 0 && c.condition_key && c.condition_key !== 'reported_codes') push(c.condition_key);
  return out;
}
const HYP_CROP = new Map<string, string>(FX.hypothesis_master.filter((h: any) => h.is_active).map((h: any) => [h.hypothesis_id, low(h.crop_group)]));
const ALIAS = new Map<string, Set<string>>();
for (const a of FX.observation_aliases) {
  if (a.active === false) continue;
  const x = low(a.alias_code), y = low(a.canonical_code);
  for (const [p, q] of [[x, y], [y, x]]) { if (!ALIAS.has(p)) ALIAS.set(p, new Set()); ALIAS.get(p)!.add(q); }
}
const SIGN_CROPS = new Map<string, Set<string>>();
for (const c of FX.hypothesis_conditions) {
  if (c.condition_type !== 'OBSERVATION' || c.is_quarantined) continue;
  const crop = HYP_CROP.get(c.hypothesis_id); if (!crop) continue;
  for (const k of condCodes(c)) { if (!SIGN_CROPS.has(k)) SIGN_CROPS.set(k, new Set()); SIGN_CROPS.get(k)!.add(crop); }
}
function classify(code: string, crop: string): 'own' | 'other' | 'dead' {
  const k = low(code); const crops = new Set<string>();
  for (const x of [k, ...(ALIAS.get(k) ?? [])]) for (const c of SIGN_CROPS.get(x) ?? []) crops.add(c);
  return crops.has(crop) ? 'own' : crops.size > 0 ? 'other' : 'dead';
}

const INTENT = new Map<string, any>(FX.observation_intent_master.map((r: any) => [r.intent_code, r]));
const SYMPTOM_INTENTS = FX.observation_intent_master
  .filter((i: any) => i.is_active !== false && i.routing_target === 'SYMBOLIC_BRAIN' && ['SYMPTOM_DRIVEN', 'AUTO', 'DIFFERENTIAL'].includes(i.clarification_mode))
  .map((i: any) => i.intent_code).sort();
const intentForCrop = (intent: string, crop: string) => {
  const ac = INTENT.get(intent)?.applicable_crops;
  return !Array.isArray(ac) || ac.length === 0 || ac.map(low).includes(crop);
};
const CROPS = Array.from(new Set(HYP_CROP.values())).filter((c) => c && c !== 'all').sort();
function stagesOf(crop: string): Array<[string, number]> {
  const m = new Map<string, number>();
  for (const s of FX.crop_stage_master) if (low(s.crop_code) === crop && s.is_active !== false) {
    const g = low(s.growth_stage); if (!g || m.has(g)) continue;
    const lo = Number(s.das_min ?? 0), hi = Number(s.das_max ?? lo); m.set(g, Math.round((lo + hi) / 2));
  }
  return Array.from(m.entries());
}

async function cards(crop: string | null, stage: string | null, das: number | null, intent: string, extra: Record<string, unknown> = {}) {
  const response: any = { type: 'CLARIFICATION_QUESTION', question: { options: [] }, metadata: {} };
  mute();
  try {
    await osc.attemptDbClarificationRescue(response, {
      supabase: client, cropCode: crop, growthStage: stage, daysSinceSowing: das, intentCode: intent, language: 'en',
      traceId: `cc_${crop}_${stage}_${intent}`, confirmedObservationCodes: [], realObservationCount: 0, ...extra,
    });
  } finally { unmute(); }
  return (response?.question?.options ?? []).filter((o: any) => low(o.observation_key) !== 'photo_upload')
    .map((o: any) => String(o.observation_code ?? o.value));
}

Deno.test('CC1 every crop, every symptom question it can get: no card of another crop and no card that leads to no cause', async () => {
  let turns = 0, ownTurns = 0; const bad: string[] = [];
  for (const crop of CROPS) {
    const stages = stagesOf(crop); const [stage, das] = stages[Math.floor(stages.length / 2)];
    for (const intent of SYMPTOM_INTENTS) {
      if (!intentForCrop(intent, crop)) continue;
      const codes = await cards(crop, stage, das, intent); turns++;
      const cls = codes.map((c) => classify(c, crop));
      if (cls.includes('own')) ownTurns++;
      codes.forEach((c, i) => { if (cls[i] !== 'own') bad.push(`${crop}/${stage}/${intent}: ${c} (${cls[i]})`); });
    }
  }
  console.log(`CC1 turns=${turns} turns_with_own_card=${ownTurns} wrong_cards=${bad.length}`);
  assertEquals(bad.slice(0, 20), []);
  assert(ownTurns >= CC1_OWN_FLOOR, `own-card turns ${ownTurns} < floor ${CC1_OWN_FLOOR}`);
});

Deno.test('CC2 wheat / tillering / YELLOWING: every card is a wheat cause sign (live code showed rice blast cards)', async () => {
  const stage = stagesOf('wheat').find(([s]) => s === 'tillering');
  assert(stage, 'wheat tillering stage in crop_stage_master');
  const codes = await cards('wheat', 'tillering', stage![1], 'YELLOWING');
  assert(codes.length > 0, 'cards are offered');
  assertEquals(codes.filter((c) => classify(c, 'wheat') !== 'own'), []);
});

Deno.test('CC3 router fallback: a candidate code of another crop or of no cause is not rendered', async () => {
  // A crop / stage / question where the hypothesis graph gives no card, so the router candidates are used.
  const crop = 'wheat'; const [stage, das] = stagesOf(crop).find(([s]) => s === 'tillering')!;
  const own = (await cards(crop, stage, das, 'YELLOWING'))[0]; // a wheat card the fallback offers at this stage
  const other = Array.from(SIGN_CROPS.entries()).filter(([, v]) => !v.has(crop)).map(([k]) => k)
    .filter((k) => FX.observation_master.some((o: any) => o.observation_code === k && o.is_active && o.is_farmer_observable))[0];
  const dead = FX.observation_master.map((o: any) => o.observation_code)
    .filter((k: string) => classify(k, crop) === 'dead' && FX.observation_master.some((o: any) => o.observation_code === k && o.is_active && o.is_farmer_observable))[0];
  assert(own && other && dead, 'test codes found in the live tables');
  const ctx = { supabase: client, cropCode: crop, growthStage: stage, daysSinceSowing: das, intentCode: 'NO_SUCH_INTENT',
    language: 'en', traceId: 'cc3', confirmedObservationCodes: [], realObservationCount: 0, observationCandidateCodes: [other, dead, own] };
  mute();
  let out: any[];
  try { out = await osc.loadObservationSelectorOptions(ctx as any); } finally { unmute(); }
  const shown = out!.filter((o: any) => low(o.observation_key) !== 'photo_upload').map((o: any) => o.observation_code);
  assertEquals(shown, [own]);
});

Deno.test('CC4 crop unknown: the intent-group fallback still offers cards (unchanged)', async () => {
  const codes = await cards(null, null, null, 'YELLOWING');
  assert(codes.length > 0, 'cards are offered when the crop is unknown');
});
