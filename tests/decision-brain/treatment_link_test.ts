// deno test --allow-read --allow-env --allow-net --no-lock --node-modules-dir=none --no-check treatment_link_test.ts
//
// 2026-12-22 — TREATMENT LINK. Live trace_mxz0geof_u3aj7q (2026-12-22, wheat / crown root initiation / day 22):
// the farmer's sign confirmed nitrogen deficiency, six rules were linked to that cause and none matched, because
// the top-dress rule's own observation list holds only a planning token that no farmer confirms and its
// conditions_json wrote the stage under its alias name. The farmer was asked again what he sees.
//
// A hypothesis_rule_mapping row can now be marked link_role = 'treatment'. For the farmer-confirmed winning
// cause such a rule is not re-checked against its own observation list; stage, crop-age window and every other
// condition still apply. Unmarked links behave exactly as before (the 2026-12-15 rule).
//
// The suite runs the REAL loader → convertBundledToRule → evaluateConditionsJson → evaluateRulesLayered path on
// the fixture of confirmed_hypothesis_rule_test.ts. BRINJAL_WEED_INTERCROP_001 is used only because it is the
// fixture's rule whose observation list holds no farmer sign — the test is about the mechanism, not about
// whether that rule should be marked as a treatment in the live data.
import { assertEquals, assert } from './assert.ts';
import { makeMockSupabase } from './mock_supabase.ts';

const FIX = JSON.parse(await Deno.readTextFile(new URL('./fixture_confirmed_hypothesis.json', import.meta.url)));
const BASE = Deno.env.get('BRAIN_SRC') ?? '../../supabase/functions/ai-agriculture-chat';
const repo = await import(`${BASE}/data/rule-repository.ts`);
const skc = await import(`${BASE}/utils/stage-knowledge-cache.ts`);
const lre = await import(`${BASE}/agents/layered-rule-evaluator.ts`);
const loader = await import(`${BASE}/bundled-rules/loader.ts`);

const { client } = makeMockSupabase(FIX);
await repo.getRuleSnapshot(client);
await skc.loadStageKnowledge(client);
(globalThis as any).__stageKnowledgeCacheRef = skc;
const RULES = await lre.getAllRulesWithBundled('brinjal');
const EDGE = FIX.hypothesis_rule_mapping.map((m: any) => m.rule_id);
const NO_SIGN_RULE = 'BRINJAL_WEED_INTERCROP_001';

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

Deno.test('TL1 no link marked: the rule with no farmer sign of its own does not match (unchanged)', () => {
  const r = lre.evaluateRulesLayered(RULES, state());
  assert(!matchedIds(r).includes(NO_SIGN_RULE));
});

Deno.test('TL2 link marked treatment + cause confirmed: the rule matches without one of the farmer\'s signs', () => {
  const r = lre.evaluateRulesLayered(RULES, state({ winning_hypothesis_treatment_rule_ids: [NO_SIGN_RULE] }));
  assert(matchedIds(r).includes(NO_SIGN_RULE));
});

Deno.test('TL3 link marked treatment but cause NOT confirmed: no pass', () => {
  const r = lre.evaluateRulesLayered(RULES, state({ winning_hypothesis_confirmed: false, winning_hypothesis_treatment_rule_ids: [NO_SIGN_RULE] }));
  assert(!matchedIds(r).includes(NO_SIGN_RULE));
});

Deno.test('TL4 treatment link does not lift the crop-age window (rule window 0-35, day 60)', () => {
  const r = lre.evaluateRulesLayered(RULES, state({ crop_stage: 'flowering', days_since_sowing: 60, winning_hypothesis_treatment_rule_ids: [NO_SIGN_RULE] }));
  assert(!matchedIds(r).includes(NO_SIGN_RULE));
});

Deno.test('TL5 treatment link does not lift the stage gate (rule stages transplanting, vegetative; field at fruiting)', () => {
  const r = lre.evaluateRulesLayered(RULES, state({ crop_stage: 'fruiting', days_since_sowing: 30, winning_hypothesis_treatment_rule_ids: [NO_SIGN_RULE] }));
  assert(!matchedIds(r).includes(NO_SIGN_RULE));
});

Deno.test('TL6 a rule id that is not on the winning cause\'s edge gets no pass', () => {
  const r = lre.evaluateRulesLayered(RULES, state({ winning_hypothesis_rule_ids: EDGE.filter((x: string) => x !== NO_SIGN_RULE), winning_hypothesis_treatment_rule_ids: [NO_SIGN_RULE] }));
  assert(!matchedIds(r).includes(NO_SIGN_RULE));
});

// ── loader level: evaluateConditionsJson ─────────────────────────────────────────────────────────
const input = (over: Record<string, unknown> = {}) => ({
  crop_code: 'brinjal', crop_stage: 'vegetative', visual_symptoms: ['WEEDS_BETWEEN_ROWS'], observations: ['WEEDS_BETWEEN_ROWS'], ...over,
} as any);

Deno.test('TL7 loader: observation list — failed without the link, passed with it; other required conditions still decide', () => {
  const cond = { crop_code: 'brinjal', observations: ['management_planning'] };
  assertEquals(loader.evaluateConditionsJson(cond, input()), false);
  assertEquals(loader.evaluateConditionsJson(cond, input({ cause_treatment_link: true })), true);
  assertEquals(loader.evaluateConditionsJson({ ...cond, crop_code: 'othercrop' }, input({ cause_treatment_link: true })), false);
});

Deno.test('TL8 loader: a stage written in conditions_json matches the field stage only by equal name or a crop_stage_master / graph equivalence', () => {
  const prev = (globalThis as any).__stageKnowledgeCacheRef;
  try {
    (globalThis as any).__stageKnowledgeCacheRef = {
      ...prev,
      stagesEquivalentFromDB: (crop: string, a: string, b: string) =>
        crop === 'brinjal' && [a, b].sort().join('|') === 'stage_a|stage_a_alias',
    };
    const cond = { crop_code: 'brinjal', stage: 'stage_a_alias', observations: ['weeds_between_rows'] };
    assertEquals(loader.evaluateConditionsJson(cond, input({ crop_stage: 'stage_a', stage_known: true })), true);
    assertEquals(loader.evaluateConditionsJson(cond, input({ crop_stage: 'stage_b', stage_known: true })), false);
    assertEquals(loader.evaluateConditionsJson({ ...cond, stage: 'stage_b' }, input({ crop_stage: 'stage_b', stage_known: true })), true);
  } finally {
    (globalThis as any).__stageKnowledgeCacheRef = prev;
  }
});
