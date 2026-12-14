// deno test --allow-read --allow-env --allow-net --no-lock --node-modules-dir=none --no-check no_invented_evidence_test.ts
//
// 2026-12-14 — fix 1, replay of the live turn trace_mxn331us_30cjky (Kodoli Mala, wheat seedling, day 14, 15:12 IST).
// The farmer tapped "premature leaf drying". Both causes it points to were ruled out by the graph; the removed peer
// tier then added 40 signs the farmer never reported, waterlogging came back as "confirmed" and the card said
// "drain the standing water". fixture_wheat_seedling_live.json holds the live database rows (see its _note).
import { assert, assertEquals } from './assert.ts';
import { makeMockSupabase } from './mock_supabase.ts';

const BASE = Deno.env.get('BRAIN_SRC') ?? '../../supabase/functions/ai-agriculture-chat';
const FIX = JSON.parse(await Deno.readTextFile(new URL('./fixture_wheat_seedling_live.json', import.meta.url)));
const ohr = await import(`${BASE}/decision/observation-hypothesis-resolver.ts`);

const LIVE_TURN = {
  observations: ['premature_leaf_drying'],
  crop_context: { crop_code: 'wheat', crop_group: 'wheat', growth_stage: 'seedling', das: 14 },
  predicted_stage_confidence: 0.5,
};
const run = (trace: string, over: Record<string, unknown> = {}) =>
  ohr.resolveHypothesesFromObservations({ supabase: makeMockSupabase(FIX).client, trace_id: trace, ...LIVE_TURN, ...over });

Deno.test('F1-0 fixture: the live rows that made the wrong answer are present', () => {
  const waterlogReq = FIX.hypothesis_conditions.find((c: any) =>
    c.hypothesis_id === 'WH_WATERLOGGING_STRESS' && c.is_required === true && c.condition_type === 'OBSERVATION');
  assertEquals(waterlogReq?.condition_key, 'yellowing_after_waterlogging');
  const peerRow = FIX.intent_observation_mapping.find((r: any) => r.observation_code === 'yellowing_after_waterlogging');
  assert(peerRow, 'a question type maps yellowing_after_waterlogging next to premature_leaf_drying (the old peer source)');
});

Deno.test('F1-1 live turn: no cause survives on the farmer\'s own sign, and none is invented', async () => {
  const r = await run('f1-1');
  assertEquals(r.hypotheses.length, 0);
  assert(!r.hypotheses.some((h: any) => h.hypothesis_id === 'WH_WATERLOGGING_STRESS'), 'waterlogging must not win');
  assert(r.seed_expansion_tier !== 'INTENT_PEERS', `tier=${r.seed_expansion_tier}`);
});

Deno.test('F1-2 only the farmer\'s sign and its own aliases reach the graph', async () => {
  const r = await run('f1-2');
  const allowed = new Set(['premature_leaf_drying',
    ...FIX.observation_aliases.filter((a: any) => a.active !== false)
      .flatMap((a: any) => [String(a.alias_code).toLowerCase(), String(a.canonical_code).toLowerCase()])]);
  const extra = (r.canonical_confirmed as string[]).map((c) => c.toLowerCase()).filter((c) => !allowed.has(c));
  assertEquals(extra.length, 0, `signs the farmer never reported: ${extra.join(',')}`);
});

Deno.test('F1-3 a sign that does support a cause still finds it (yellowing after waterlogging → waterlogging)', async () => {
  const r = await run('f1-3', { observations: ['yellowing_after_waterlogging'] });
  assert(r.hypotheses.some((h: any) => h.hypothesis_id === 'WH_WATERLOGGING_STRESS'),
    JSON.stringify(r.hypotheses.map((h: any) => h.hypothesis_id)));
});

Deno.test('F1-4 option path: with no surviving cause no rule is scored (orchestrator guard in place)', async () => {
  const src = await Deno.readTextFile(new URL(`${BASE}/agents/orchestrator.ts`, import.meta.url));
  const guard = src.indexOf('[OPTION_NO_SURVIVING_CAUSE]');
  const load = src.indexOf('let allRulesForOption = await getAllRulesWithBundled(cropCodeForRules);');
  const score = src.indexOf('const ruleResult = evaluateRulesLayered(allRulesForOption, stateWithQuery as any);');
  assert(load > 0 && guard > load && score > guard, `load=${load} guard=${guard} score=${score}`);
  assert(/optionGraphResolution\.hypotheses\.length === 0 && optionEvidence\.real_symptom_count > 0\) \{[\s\S]{0,400}allRulesForOption = \[\];/
    .test(src), 'guard empties the rule set');
});

Deno.test('F1-5 the rule evaluator with an empty rule set gives no decision (feeds the existing no-decision path)', async () => {
  const lre = await import(`${BASE}/agents/layered-rule-evaluator.ts`);
  const r = lre.evaluateRulesLayered([], {
    crop_type: 'WHEAT', crop_stage: 'seedling', days_since_sowing: 14,
    visual_symptoms: ['PREMATURE_LEAF_DRYING'], confirmed_observations: ['PREMATURE_LEAF_DRYING'],
    known_observations: ['PREMATURE_LEAF_DRYING'], winning_hypothesis_id: null, winning_hypothesis_rule_ids: [],
    winning_hypothesis_confirmed: false, stage_is_authoritative: true,
  } as any);
  assertEquals(r.rules_matched, 0);
  assert(!r.primary_decision?.rule_id, JSON.stringify(r.primary_decision));
});
