// deno test --allow-read --allow-env --allow-net --no-lock --node-modules-dir=none --no-check card_stage_scope_test.ts
//
// 2026-12-11 — card selection (decision/hypothesis-clarification-builder.ts) on the live rows of
// trace_mxhu1hdk_ypx8vz (brinjal / vegetative / day 33 / WEED_PROBLEM). Hypothesis, condition,
// observation and stage rows come from fixture_confirmed_hypothesis.json (live copies). The
// intent_observation_mapping seeds and every applies_to_stages value used below are TEST-ONLY
// (the live rows have an empty stage scope); they add no agronomy to the product.
import { assertEquals, assert } from './assert.ts';
import { makeMockSupabase } from './mock_supabase.ts';

const FIX = JSON.parse(await Deno.readTextFile(new URL('./fixture_confirmed_hypothesis.json', import.meta.url)));
const BASE = Deno.env.get('BRAIN_SRC') ?? '../../supabase/functions/ai-agriculture-chat';
const skc = await import(`${BASE}/utils/stage-knowledge-cache.ts`);
const builder = await import(`${BASE}/decision/hypothesis-clarification-builder.ts`);

const CODES = FIX.hypothesis_conditions.map((c: any) => c.condition_key);
function fixture(scope: Record<string, string[]> = {}, stageScopeOn = true) {
  return {
    ...FIX,
    // TEST-ONLY switch row; the live table has no such row, so the scope filter is off in production.
    system_config: stageScopeOn ? [{ config_key: 'clarification_stage_scope', config_value: 1 }] : [],
    intent_observation_mapping: CODES.map((code: string, i: number) => ({
      id: `iom-${i}`, intent_code: 'WEED_PROBLEM', crop_code: 'brinjal', growth_stage: 'all', das_min: null, das_max: null,
      observation_code: code, confidence_rank: i + 1, is_active: true, assertion_strength: 'LITERAL', cultivation_method: null,
    })),
    observation_master: FIX.observation_master.map((o: any) => ({ ...o, applies_to_stages: scope[o.observation_code] ?? o.applies_to_stages })),
  };
}
async function cards(fx: any, stage: string, confirmed: string[] = []) {
  const { client } = makeMockSupabase(fx);
  await skc.loadStageKnowledge(client);
  (globalThis as any).__stageKnowledgeCacheRef = skc; // same registration as agents/orchestrator.ts:450
  const out = await builder.buildHypothesisClarificationOptions({
    supabase: client, intent_code: 'WEED_PROBLEM', crop_code: 'brinjal', crop_stage: stage, DAS: 33,
    language: 'mr', max: 8, confirmed_observations: confirmed, trace_id: `t_${stage}_${confirmed.length}`,
  });
  return out.options.map((o: any) => o.observation_code).sort();
}

Deno.test('CS1 live rows, no stage scope: the three askable weed signs are offered (as in the live log)', async () => {
  assertEquals(await cards(fixture(), 'vegetative'), ['broadleaf_weeds_present', 'weed_density', 'weeds_between_rows']);
});

Deno.test('CS2 a sign scoped to other stages of this crop is not offered at the current stage', async () => {
  const fx = fixture({ weed_density: ['flowering', 'fruiting'] });
  assertEquals(await cards(fx, 'vegetative'), ['broadleaf_weeds_present', 'weeds_between_rows']);
});

Deno.test('CS3 the same sign is offered when the current stage is inside its scope', async () => {
  const fx = fixture({ weed_density: ['flowering', 'fruiting'] });
  assert((await cards(fx, 'flowering')).includes('weed_density'));
});

Deno.test('CS4 a scope that names no stage of this crop never removes the card', async () => {
  const fx = fixture({ weed_density: ['tillering', 'panicle_initiation'] });
  assert((await cards(fx, 'vegetative')).includes('weed_density'));
});

Deno.test('CS6 without the system_config switch the stage scope is not applied (production default)', async () => {
  const fx = fixture({ weed_density: ['flowering', 'fruiting'] }, false);
  assert((await cards(fx, 'vegetative')).includes('weed_density'));
});

Deno.test('CS5 signs the farmer already confirmed are not offered again', async () => {
  assertEquals(
    await cards(fixture(), 'vegetative', ['broadleaf_weeds_present', 'weeds_between_rows']),
    ['weed_density'],
  );
});
