// deno test --allow-read --allow-env --allow-net --no-lock --node-modules-dir=none --no-check audit_2026_12_12_age_clock_test.ts
//
// 2026-12-13 — audit of 2026-12-12, case R6. The land is brinjal transplanted on 2026-12-02: 35 days after sowing,
// 10 days after transplanting, stage resolved on the DAT clock. A farmer-confirmed rule authored for 35-80 days
// (the live BRINJAL_IRR_FLOWERING_CRITICAL_001 window) passed because the window was read on days after sowing.
// TEST-ONLY: BRINJAL_WEED_MANUAL_001 carries that 35-80 window here so the real conversion path is exercised.
import { assert } from './assert.ts';
import { makeMockSupabase } from './mock_supabase.ts';

const BASE = Deno.env.get('BRAIN_SRC') ?? '../../supabase/functions/ai-agriculture-chat';
const FIX = JSON.parse(await Deno.readTextFile(new URL('./fixture_confirmed_hypothesis.json', import.meta.url)));
for (const r of FIX.decision_rules) {
  if (r.rule_id === 'BRINJAL_WEED_MANUAL_001') { r.crop_age_days_min = 35; r.crop_age_days_max = 80; }
}
const repo = await import(`${BASE}/data/rule-repository.ts`);
const skc = await import(`${BASE}/utils/stage-knowledge-cache.ts`);
const lre = await import(`${BASE}/agents/layered-rule-evaluator.ts`);
await repo.getRuleSnapshot(makeMockSupabase(FIX).client);
await skc.loadStageKnowledge(makeMockSupabase(FIX).client);
(globalThis as any).__stageKnowledgeCacheRef = skc;
const RULES = (await lre.getAllRulesWithBundled('brinjal')).filter((r: any) => r.id === 'BRINJAL_WEED_MANUAL_001');

const state = (over: Record<string, unknown> = {}) => ({
  crop_type: 'BRINJAL', crop_stage: 'vegetative',
  days_since_sowing: 35, days_after_transplant: 10, day_reference_system: 'DAT',
  visual_symptoms: ['GRASS_WEEDS_PRESENT'], confirmed_observations: ['GRASS_WEEDS_PRESENT'], known_observations: ['GRASS_WEEDS_PRESENT'],
  winning_hypothesis_id: 'HYP_BRINJAL_WEED_COMPETITION_001', winning_hypothesis_rule_ids: ['BRINJAL_WEED_MANUAL_001'],
  winning_hypothesis_confirmed: true, stage_is_authoritative: true, ...over,
} as any);
const ids = (r: any) => (r.matched_responses ?? []).map((m: any) => m.rule_id);

Deno.test('R6c-0 fixture rule carries the 35-80 window', () => { assert(RULES.length === 1, 'manual rule loaded'); });

Deno.test('R6c-1 transplant lane: 10 days after transplanting is outside 35-80 → not applicable now', () => {
  const r = lre.evaluateRulesLayered(RULES, state());
  assert(!ids(r).includes('BRINJAL_WEED_MANUAL_001'), JSON.stringify(ids(r)));
});

Deno.test('R6c-2 no DAT lane: the window is read on days after sowing (35) as before → applicable', () => {
  const r = lre.evaluateRulesLayered(RULES, state({ day_reference_system: null }));
  assert(ids(r).includes('BRINJAL_WEED_MANUAL_001'), JSON.stringify(ids(r)));
});
