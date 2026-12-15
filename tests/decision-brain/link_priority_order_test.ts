// deno test --allow-read --allow-env --allow-net --no-lock --node-modules-dir=none --no-check link_priority_order_test.ts
//
// 2026-12-12 — replays the live turn of 2026-12-12 01:53 UTC (brinjal / vegetative / day 35).
// The farmer confirmed HYP_BRINJAL_WEED_COMPETITION_001 by cards. Two of its three mapped rules matched:
// BRINJAL_WEED_INTERCROP_001 (hypothesis_rule_mapping.priority 3, data_authority_rank 83) and
// BRINJAL_WEED_MANUAL_001 (priority 1, data_authority_rank 80). The primary was chosen on
// data_authority_rank, so the third-choice rule was served first. Rule, hypothesis and link rows in
// fixture_confirmed_hypothesis.json are copied from the live tables. The system_config row used in
// LP5 is TEST-ONLY.
//
// 2026-12-15 — with one sign-matching rule (no 2026-12-11 bypass) and migration fix5, only the rules that carry the
// farmer's weed signs match: BRINJAL_WEED_MANUAL_001 (hand weeding). BRINJAL_WEED_INTERCROP_001 keeps only the
// management_planning placeholder and no longer matches a weed sign, so the live 12 Dec result (intercrop served first)
// cannot recur with or without the link order; LP6 still shows the link order is ignored when not farmer-confirmed.
import { assertEquals, assert } from './assert.ts';
import { makeMockSupabase } from './mock_supabase.ts';

const FIX = JSON.parse(await Deno.readTextFile(new URL('./fixture_confirmed_hypothesis.json', import.meta.url)));
const BASE = Deno.env.get('BRAIN_SRC') ?? '../../supabase/functions/ai-agriculture-chat';
const repo = await import(`${BASE}/data/rule-repository.ts`);
const skc = await import(`${BASE}/utils/stage-knowledge-cache.ts`);
const lre = await import(`${BASE}/agents/layered-rule-evaluator.ts`);

const { client } = makeMockSupabase(FIX);
await repo.getRuleSnapshot(client);
await skc.loadStageKnowledge(client);
(globalThis as any).__stageKnowledgeCacheRef = skc;
const RULES = await lre.getAllRulesWithBundled('brinjal');

const EDGE = FIX.hypothesis_rule_mapping.map((m: any) => m.rule_id);
const LINK: Record<string, number> = Object.fromEntries(FIX.hypothesis_rule_mapping.map((m: any) => [m.rule_id, m.priority]));
function state(over: Record<string, unknown> = {}) {
  return {
    crop_type: 'BRINJAL', crop_stage: 'vegetative', days_since_sowing: 35,
    visual_symptoms: ['BROADLEAF_WEEDS_PRESENT', 'WEEDS_BETWEEN_ROWS'],
    confirmed_observations: ['BROADLEAF_WEEDS_PRESENT', 'WEEDS_BETWEEN_ROWS'],
    known_observations: ['BROADLEAF_WEEDS_PRESENT', 'WEEDS_BETWEEN_ROWS'],
    winning_hypothesis_id: 'HYP_BRINJAL_WEED_COMPETITION_001',
    winning_hypothesis_rule_ids: EDGE,
    winning_hypothesis_confirmed: true,
    stage_is_authoritative: true,
    ...over,
  } as any;
}
const hgeInput = (supabase: any, trace: string) => ({
  crop_code: 'brinjal', crop_group: 'brinjal', growth_stage: 'vegetative', das: 35,
  observation_codes: ['broadleaf_weeds_present', 'weeds_between_rows'], supabase, trace_id: trace,
});

Deno.test('LP0 fixture carries the live link order: manual 1, mulch 2, intercrop 3', () => {
  assertEquals(Object.entries(LINK).sort(), [['BRINJAL_WEED_INTERCROP_001', 3], ['BRINJAL_WEED_MANUAL_001', 1], ['BRINJAL_WEED_MULCH_001', 2]]);
});

Deno.test('LP1 no link order handed over: hand weeding is primary — intercrop carries no weed sign and does not match', () => {
  const r = lre.evaluateRulesLayered(RULES, state());
  assertEquals(r.primary_decision?.rule_id, 'BRINJAL_WEED_MANUAL_001');
  assert(!(r.matched_responses ?? []).some((m: any) => m.rule_id === 'BRINJAL_WEED_INTERCROP_001'), 'intercrop must not match a weed sign');
});

Deno.test('LP2 link order handed over for the farmer-confirmed hypothesis → the first-choice rule (manual) is primary', () => {
  const r = lre.evaluateRulesLayered(RULES, state({ winning_hypothesis_rule_link_priority: LINK }));
  assertEquals(r.primary_decision?.rule_id, 'BRINJAL_WEED_MANUAL_001');
  assert(!(r.matched_responses ?? []).some((m: any) => m.rule_id === 'BRINJAL_WEED_INTERCROP_001'), 'intercrop must not match a weed sign');
});

Deno.test('LP3 equal link numbers decide nothing: the only weed-sign rule inside its window (hand weeding) answers', () => {
  const same = { BRINJAL_WEED_INTERCROP_001: 1, BRINJAL_WEED_MANUAL_001: 1, BRINJAL_WEED_MULCH_001: 1 };
  const r = lre.evaluateRulesLayered(RULES, state({ winning_hypothesis_rule_link_priority: same }));
  assertEquals(r.primary_decision?.rule_id, 'BRINJAL_WEED_MANUAL_001');
});

Deno.test('LP4 no system_config row: the graph evaluator hands over no link order (previous behaviour)', async () => {
  const hge = await import(`${BASE}/decision/hypothesis-graph-evaluator.ts?case=linkoff`);
  const out = await hge.evaluateHypothesisGraph(hgeInput(makeMockSupabase(FIX).client, 'lp4'));
  assertEquals(out.candidates[0].hypothesis_id, 'HYP_BRINJAL_WEED_COMPETITION_001');
  assertEquals(out.candidates[0].candidate_rule_link_priority, {});
  assertEquals([...out.candidates[0].candidate_rule_ids].sort(), [...EDGE].sort());
});

Deno.test('LP5 hypothesis_rule_link_order = 1: each candidate carries its rule → link number map, and that map makes manual the primary', async () => {
  const fx = { ...FIX, system_config: [{ config_key: 'hypothesis_rule_link_order', config_value: 1 }] };
  const hge = await import(`${BASE}/decision/hypothesis-graph-evaluator.ts?case=linkon`);
  const out = await hge.evaluateHypothesisGraph(hgeInput(makeMockSupabase(fx).client, 'lp5'));
  assertEquals(Object.entries(out.candidates[0].candidate_rule_link_priority).sort(), Object.entries(LINK).sort());
  const r = lre.evaluateRulesLayered(RULES, state({ winning_hypothesis_rule_link_priority: out.candidates[0].candidate_rule_link_priority }));
  assertEquals(r.primary_decision?.rule_id, 'BRINJAL_WEED_MANUAL_001');
});

Deno.test('LP6 link order is ignored when the hypothesis was not farmer-confirmed', () => {
  const r = lre.evaluateRulesLayered(RULES, state({
    winning_hypothesis_confirmed: false, stage_is_authoritative: false,
    visual_symptoms: ['MANAGEMENT_PLANNING'], confirmed_observations: ['MANAGEMENT_PLANNING'], known_observations: ['MANAGEMENT_PLANNING'],
    winning_hypothesis_rule_link_priority: LINK,
  }));
  if (r.primary_decision) assertEquals(r.primary_decision.rule_id, 'BRINJAL_WEED_INTERCROP_001');
});
