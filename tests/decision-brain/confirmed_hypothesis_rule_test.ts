// deno test --allow-read --allow-env --allow-net --no-lock --node-modules-dir=none --no-check confirmed_hypothesis_rule_test.ts
//
// 2026-12-11 — replays live trace_mxhu1hdk_ypx8vz (2026-12-10, brinjal / vegetative / day 33).
// The farmer tapped [broadleaf_weeds_present, weeds_between_rows]; the graph confirmed
// HYP_BRINJAL_WEED_COMPETITION_001 at 0.7; its three mapped rules were then re-checked against
// their own observation lists (management_planning / brinjal_obs_transplanted) and all failed:
// NO_RULE_MATCH, confidence 0, the farmer was asked the same question again.
//
// Rule, stage and hypothesis rows in fixture_confirmed_hypothesis.json are copied from the live
// tables. The suite runs the REAL loader → convertBundledToRule → evaluateConditionsJson →
// evaluateRulesLayered path (rules are injected through the shared rule snapshot).
//
// 2026-12-15 — the 2026-12-11 bypass (a confirmed hypothesis's rules skip their own observation list) is removed:
// every rule must carry one of the farmer's signs. Migration fix5 (rule_signs_for_confirmed_causes) gives
// BRINJAL_WEED_MANUAL_001 and BRINJAL_WEED_MULCH_001 the weed cause's six signs; the fixture carries those post-fix5
// rows. BRINJAL_WEED_INTERCROP_001 keeps only the management_planning placeholder (sowing coriander/marigold at
// transplanting is not a remedy for weeds already in the field), so it no longer matches a weed sign.
import { assertEquals, assert } from './assert.ts';
import { makeMockSupabase } from './mock_supabase.ts';

const FIX = JSON.parse(await Deno.readTextFile(new URL('./fixture_confirmed_hypothesis.json', import.meta.url)));
const BASE = Deno.env.get('BRAIN_SRC') ?? '../../supabase/functions/ai-agriculture-chat';
const repo = await import(`${BASE}/data/rule-repository.ts`);
const skc = await import(`${BASE}/utils/stage-knowledge-cache.ts`);
const lre = await import(`${BASE}/agents/layered-rule-evaluator.ts`);

const { client } = makeMockSupabase(FIX);
await repo.getRuleSnapshot(client);          // the single rule snapshot every loader reads
await skc.loadStageKnowledge(client);        // crop_stage_master → isKnownStage()
(globalThis as any).__stageKnowledgeCacheRef = skc; // same registration as agents/orchestrator.ts:450
const RULES = await lre.getAllRulesWithBundled('brinjal');

const EDGE = FIX.hypothesis_rule_mapping.map((m: any) => m.rule_id);
function state(over: Record<string, unknown> = {}) {
  return {
    crop_type: 'BRINJAL',
    crop_stage: 'vegetative',
    days_since_sowing: 33,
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
const matchedIds = (r: any) => (r.matched_responses ?? []).map((m: any) => m.rule_id).sort();

Deno.test('CH0 fixture loads the three live brinjal weed rules', () => {
  assertEquals(RULES.map((r: any) => r.id).sort(), [...EDGE].sort());
});

Deno.test('CH1 hypothesis NOT marked confirmed: each rule checks its own signs — manual and mulch carry the weed signs, intercrop does not', () => {
  const r = lre.evaluateRulesLayered(RULES, state({ winning_hypothesis_confirmed: false, stage_is_authoritative: false }));
  assertEquals(matchedIds(r), ['BRINJAL_WEED_MANUAL_001', 'BRINJAL_WEED_MULCH_001']);
  assert(r.primary_decision && EDGE.includes(r.primary_decision.rule_id));
});

Deno.test('CH2 confirmed hypothesis at vegetative / day 33: the mapped rule that carries the weed signs and is inside its window answers (hand weeding)', () => {
  const r = lre.evaluateRulesLayered(RULES, state());
  assertEquals(matchedIds(r), ['BRINJAL_WEED_MANUAL_001']);
  assertEquals(r.primary_decision?.rule_id, 'BRINJAL_WEED_MANUAL_001');
});

Deno.test('CH3 the transplanting-only mulch rule (day 0-7) is not served at vegetative / day 33', () => {
  const r = lre.evaluateRulesLayered(RULES, state());
  assert(!matchedIds(r).includes('BRINJAL_WEED_MULCH_001'));
});

Deno.test('CH4 crop-age window still applies to a confirmed rule: flowering / day 60 → manual (7-50) and intercrop are out', () => {
  const r = lre.evaluateRulesLayered(RULES, state({ crop_stage: 'flowering', days_since_sowing: 60 }));
  assertEquals(r.rules_matched, 0);
});

Deno.test('CH5 a rule that is NOT on the confirmed edge keeps its own observation check', () => {
  const r = lre.evaluateRulesLayered(RULES, state({ winning_hypothesis_rule_ids: ['BRINJAL_WEED_MANUAL_001'] }));
  assertEquals(matchedIds(r), ['BRINJAL_WEED_MANUAL_001']);
});

Deno.test('CH6 stage not authoritative (legacy default spelling): stage gate stays open as before, age window still closes mulch', () => {
  const r = lre.evaluateRulesLayered(RULES, state({ stage_is_authoritative: false }));
  assertEquals(matchedIds(r), ['BRINJAL_WEED_MANUAL_001']);
  const noAge = lre.evaluateRulesLayered(RULES, state({ stage_is_authoritative: false, days_since_sowing: undefined }));
  assert(matchedIds(noAge).includes('BRINJAL_WEED_MULCH_001'), 'unknown crop age never blocks');
});

Deno.test('CH7 authoritative vegetative stage with unknown crop age: mulch is stopped by its stage list alone', () => {
  const r = lre.evaluateRulesLayered(RULES, state({ days_since_sowing: undefined }));
  assert(!matchedIds(r).includes('BRINJAL_WEED_MULCH_001'));
});
