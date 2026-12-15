// deno test --allow-read --allow-env --allow-net --no-lock --node-modules-dir=none --no-check whole_crop_gate_test.ts
//
// 2026-12-15 — WHOLE-CROP GATE. The other suites carry a handful of rules copied for one live chat, so they can
// only show that the right rule wins among the right rules; they never show that a wrong rule gets in. This
// suite runs the REAL rule-repository → loader → convertBundledToRule → evaluateConditionsJson →
// evaluateRulesLayered path over the WHOLE live rule base of all 12 crops (fixture_whole_crop_live.json.gz).
//
//   WG1  one confirmed sign: every matched rule carries that sign (same code or an observation_aliases row)
//   WG2  one confirmed sign: the primary answer is a rule that carries that sign
//   WG3  live trace_mxndzi1b_tdq9ls (14 Dec, brinjal Arka Anand, DAT 12, dry field, farmer tapped sudden wilt + a rice
//        card): no waterlogging / gate rule; the answer carries the sudden-wilt sign
//   WG4  a farmer-confirmed cause (all its signs given, rules scoped to its hypothesis_rule_mapping links as the
//        orchestrator does): a linked rule that shares no sign with the cause never answers; answered-with-a-shared-sign
//        never drops below the floor
//
// The loader builds its own supabase-js client for observation_aliases / observation_master; the suite answers
// those two REST reads from the fixture (http://fixture.local), so the alias step runs as in production.
//
// Fixture: read-only export of project qfklkkzxemsbeniyugiz on 2026-12-14 — decision_rules rows that pass the live
// servability + PHI filters (columns the brain reads; action_text / cause cut to 80 characters, not used for
// matching), active hypothesis_master / hypothesis_conditions, hypothesis_rule_mapping, active observation_aliases,
// active observation_master, active intent_observation_mapping, active observation_intent_master, crop_stage_master.
// The 36 rows changed by migration fix5 (rule_signs_for_confirmed_causes, 2026-12-15) carry their post-fix5 signs.
// Gzip-compressed (Deno DecompressionStream, no dependency). Refresh it whenever the rule tables change.
import { assert } from './assert.ts';
import { makeMockSupabase } from './mock_supabase.ts';

const BASE = Deno.env.get('BRAIN_SRC') ?? '../../supabase/functions/ai-agriculture-chat';
const gz = await Deno.readFile(new URL('./fixture_whole_crop_live.json.gz', import.meta.url));
const FX = JSON.parse(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).text());

/** Floor for WG4: causes answered by a linked rule that shares one of their signs (2026-12-15 fixed code + fix5 data;
 *  production code on the same data: 215, with 110 answered by a linked rule that shares no sign). */
const WG4_FLOOR = 256;

const N = (s: unknown) => String(s ?? '').trim().toUpperCase().replace(/[\s-]/g, '_');

// ── serve the loader's own REST reads from the fixture ─────────────────────────────────────────────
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

const repo = await import(`${BASE}/data/rule-repository.ts`);
const skc = await import(`${BASE}/utils/stage-knowledge-cache.ts`);
const lre = await import(`${BASE}/agents/layered-rule-evaluator.ts`);
const { client } = makeMockSupabase(FX);
repo.invalidateRuleSnapshot?.();
await repo.getRuleSnapshot(client);
await skc.loadStageKnowledge(client);
(globalThis as any).__stageKnowledgeCacheRef = skc;

function quiet<T>(fn: () => T): T {
  const l = console.log, w = console.warn, i = console.info, d = console.debug;
  console.log = console.warn = console.info = console.debug = () => {};
  try { return fn(); } finally { console.log = l; console.warn = w; console.info = i; console.debug = d; }
}
async function quietAsync<T>(fn: () => Promise<T>): Promise<T> {
  const l = console.log, w = console.warn;
  console.log = console.warn = () => {};
  try { return await fn(); } finally { console.log = l; console.warn = w; }
}

const aliasNb = new Map<string, Set<string>>();
for (const r of FX.observation_aliases) {
  const a = N(r.alias_code), c = N(r.canonical_code);
  if (!aliasNb.has(a)) aliasNb.set(a, new Set()); aliasNb.get(a)!.add(c);
  if (!aliasNb.has(c)) aliasNb.set(c, new Set()); aliasNb.get(c)!.add(a);
}
const closure = (code: string) => new Set([N(code), ...(aliasNb.get(N(code)) ?? [])]);
const ruleById = new Map<string, any>(FX.decision_rules.map((r: any) => [N(r.rule_id), r]));
function ruleSigns(row: any): string[] {
  const out: string[] = [];
  const walk = (c: any) => {
    if (!c || typeof c !== 'object') return;
    for (const k of ['observations', 'symptom', 'primary_symptom', 'required_symptoms']) {
      const v = c[k]; if (Array.isArray(v)) out.push(...v.map(N)); else if (typeof v === 'string') out.push(N(v));
    }
    for (const k of ['all', 'any']) if (Array.isArray(c[k])) c[k].forEach(walk);
  };
  walk(row?.conditions_json);
  return out;
}
const CROPS: string[] = Array.from(new Set<string>(FX.hypothesis_master.map((h: any) => String(h.crop_code).toLowerCase())))
  .filter((c) => c !== 'all').sort();
const causesOf = (crop: string) => FX.hypothesis_master.filter((h: any) => String(h.crop_code).toLowerCase() === crop);
const signsOf = (hid: string) => FX.hypothesis_conditions
  .filter((c: any) => c.hypothesis_id === hid && c.condition_type === 'OBSERVATION' && !c.is_quarantined).map((c: any) => N(c.condition_key));
const rulesByCrop = new Map<string, any[]>();
for (const crop of CROPS) rulesByCrop.set(crop, await quietAsync(() => lre.getAllRulesWithBundled(crop)));

function oneSign(crop: string, sign: string) {
  return quiet(() => lre.evaluateRulesLayered(rulesByCrop.get(crop)!, {
    crop_type: crop.toUpperCase(), crop_stage: '', visual_symptoms: [sign], confirmed_observations: [sign], known_observations: [sign],
  } as any, {})) as any;
}

Deno.test('WG1 every crop: a confirmed sign matches only rules that carry that sign', () => {
  const bad: string[] = [];
  for (const crop of CROPS) {
    for (const sign of new Set<string>(causesOf(crop).flatMap((h: any) => signsOf(h.hypothesis_id)))) {
      const cl = closure(sign);
      for (const m of oneSign(crop, sign).matched_responses ?? []) {
        const rs = ruleSigns(ruleById.get(N(m.rule_id)));
        if (rs.length && !rs.some((s) => cl.has(s))) bad.push(`${crop}:${sign} -> ${m.rule_id}`);
      }
    }
  }
  assert(bad.length === 0, `${bad.length} false matches, e.g. ${bad.slice(0, 5).join(' | ')}`);
});

Deno.test('WG2 every crop: the primary answer to one sign is a rule that carries that sign', () => {
  const bad: string[] = [];
  for (const crop of CROPS) {
    for (const sign of new Set<string>(causesOf(crop).flatMap((h: any) => signsOf(h.hypothesis_id)))) {
      const pd = oneSign(crop, sign).primary_decision?.rule_id;
      if (!pd) continue; // no rule for this sign: the honest "understood, no rule" reply
      if (!ruleSigns(ruleById.get(N(pd))).some((s) => closure(sign).has(s))) bad.push(`${crop}:${sign} -> ${pd}`);
    }
  }
  assert(bad.length === 0, `${bad.length} primaries not about the farmer's sign, e.g. ${bad.slice(0, 5).join(' | ')}`);
});

Deno.test('WG3 live 14 Dec brinjal wilt on a dry field: no waterlogging or gate rule answers', () => {
  const hid = 'HYP_BRINJAL_BACTERIAL_WILT_001';
  const links = FX.hypothesis_rule_mapping.filter((m: any) => m.hypothesis_id === hid).map((m: any) => m.rule_id);
  const taps = ['BRINJAL_OBS_SUDDEN_WILT', 'BAKANAE_TALL_SLENDER'];
  const r: any = quiet(() => lre.evaluateRulesLayered(rulesByCrop.get('brinjal')!, {
    crop_type: 'BRINJAL', crop_stage: 'vegetative', cultivation_method: 'transplanted', days_since_sowing: 37,
    days_after_transplant: 12, day_reference_system: 'DAT', visual_symptoms: taps, confirmed_observations: taps,
    known_observations: taps, winning_hypothesis_id: hid, winning_hypothesis_rule_ids: links,
    winning_hypothesis_confirmed: true, stage_is_authoritative: true,
  } as any, { prescriptionGateOverride: true }));
  const matched = (r.matched_responses ?? []).map((m: any) => m.rule_id);
  for (const off of ['BRINJAL_IRR_WATERLOG_DRAIN_001', 'BRINJAL_IRR_RAISED_BED_001', 'BRINJAL_GATE_DATA_AUTHORITY', 'BRINJAL_GATE_EXPERT_OVERRIDE']) {
    assert(!matched.includes(off), `${off} must not match (matched: ${matched.join(',')})`);
  }
  const pd = r.primary_decision?.rule_id;
  assert(!!pd, 'a bacterial-wilt rule that carries the sudden-wilt sign must answer');
  assert(ruleSigns(ruleById.get(N(pd))).includes('BRINJAL_OBS_SUDDEN_WILT'), `primary ${pd} must carry the sudden-wilt sign`);
});

Deno.test('WG4 every confirmed cause: a linked rule with no shared sign never answers; coherent answers stay at the floor', () => {
  const wrong: string[] = [];
  let coherent = 0;
  for (const crop of CROPS) {
    for (const h of causesOf(crop)) {
      const signs = signsOf(h.hypothesis_id);
      if (!signs.length) continue;
      const links = FX.hypothesis_rule_mapping.filter((m: any) => m.hypothesis_id === h.hypothesis_id).map((m: any) => N(m.rule_id));
      // Same scope as the orchestrator's OPTION_GRAPH_SCOPE: the confirmed cause's linked rules, or the crop's rules
      // when none of them is loaded (GRAPH_RULE_SCOPE_EMPTY keeps the crop scope).
      const all = rulesByCrop.get(crop)!;
      const scoped = all.filter((x: any) => links.includes(N(x?.id ?? x?.rule_id ?? '')));
      const r: any = quiet(() => lre.evaluateRulesLayered(scoped.length ? scoped : all, {
        crop_type: crop.toUpperCase(), crop_stage: '', visual_symptoms: signs, confirmed_observations: signs, known_observations: signs,
        winning_hypothesis_id: h.hypothesis_id, winning_hypothesis_rule_ids: links, winning_hypothesis_confirmed: true,
      } as any, {}));
      const pd = r.primary_decision?.rule_id;
      if (!pd || !links.includes(N(pd))) continue;
      const cl = new Set(signs.flatMap((s: string) => [...closure(s)]));
      if (ruleSigns(ruleById.get(N(pd))).some((s) => cl.has(s))) coherent++;
      else wrong.push(`${h.hypothesis_id} -> ${pd}`);
    }
  }
  assert(wrong.length === 0, `${wrong.length} confirmed causes answered by a linked rule with no shared sign, e.g. ${wrong.slice(0, 5).join(' | ')}`);
  assert(coherent >= WG4_FLOOR, `coherent answers ${coherent} fell below the floor ${WG4_FLOOR}`);
});
