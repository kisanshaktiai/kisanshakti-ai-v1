// deno test --allow-read --allow-env --allow-net --no-lock --node-modules-dir=none --no-check hypothesis_confidence_test.ts
//
// 2026-12-11 — confidence of a hypothesis that has NO required sign
// (decision/hypothesis-graph-evaluator.ts). Live rows of HYP_BRINJAL_WEED_COMPETITION_001
// (six optional signs, weight 1 each) from fixture_confirmed_hypothesis.json; the farmer
// confirmed two of them in live trace_mxhu1hdk_ypx8vz and the graph reported 0.7.
// The system_config row used in HC2 is TEST-ONLY; it is a graph-math dial, not agronomy.
import { assertEquals } from './assert.ts';
import { makeMockSupabase } from './mock_supabase.ts';

const FIX = JSON.parse(await Deno.readTextFile(new URL('./fixture_confirmed_hypothesis.json', import.meta.url)));
const BASE = Deno.env.get('BRAIN_SRC') ?? '../../supabase/functions/ai-agriculture-chat';
const input = (supabase: any, trace: string) => ({
  crop_code: 'brinjal', crop_group: 'brinjal', growth_stage: 'vegetative', das: 33,
  observation_codes: ['broadleaf_weeds_present', 'weeds_between_rows'], supabase, trace_id: trace,
});
const round = (n: number) => Math.round(n * 1000) / 1000;

Deno.test('HC1 no system_config row: unchanged behaviour, two of six optional signs → 0.7 (the live value)', async () => {
  const hge = await import(`${BASE}/decision/hypothesis-graph-evaluator.ts?case=default`);
  const out = await hge.evaluateHypothesisGraph(input(makeMockSupabase(FIX).client, 'hc1'));
  assertEquals(out.candidates.map((c: any) => c.hypothesis_id), ['HYP_BRINJAL_WEED_COMPETITION_001']);
  assertEquals(round(out.candidates[0].confidence), 0.7);
});

Deno.test('HC2 hypothesis_no_required_sign_share = 0.5: the same evidence gives 0.6*0.5 + 0.3*(2/6) = 0.4', async () => {
  const fx = { ...FIX, system_config: [{ config_key: 'hypothesis_no_required_sign_share', config_value: 0.5 }] };
  const hge = await import(`${BASE}/decision/hypothesis-graph-evaluator.ts?case=dial`);
  const out = await hge.evaluateHypothesisGraph(input(makeMockSupabase(fx).client, 'hc2'));
  assertEquals(round(out.candidates[0].confidence), 0.4);
});
