// deno test --allow-read --allow-env --allow-net --no-lock --node-modules-dir=none --no-check open_operations_test.ts
//
// 2026-12-12 — OPEN OPERATIONS and STAGE POINTERS.
// An operation (sowing, transplanting, harvest ...) is not a biological stage. A rule whose stage list
// names an operation matches only while that operation's window is open on the land; a rule that names
// a biological stage matches on the biological stage as before. An 'alias' row counts as the stage its
// crop_stage_master.canonical_stage_id points to. Everything new is off unless
// system_config.stage_operation_policy.enabled is true.
// Stage rows and rules in fixture_open_operations.json are copied from the live tables (see its _note).
// The policy row, and the open-operation lists handed to the evaluator, are TEST-ONLY inputs: on the
// server the lists come from public.resolve_open_operations_for_land.
import { assertEquals, assert } from './assert.ts';
import { makeMockSupabase } from './mock_supabase.ts';

const FIX = JSON.parse(await Deno.readTextFile(new URL('./fixture_open_operations.json', import.meta.url)));
const FIX_ON = { ...FIX, system_config: [{ config_key: 'stage_operation_policy', config_value: { enabled: true, event_only_operations: ['post_harvest'] } }] };
const BASE = Deno.env.get('BRAIN_SRC') ?? '../../supabase/functions/ai-agriculture-chat';
const repo = await import(`${BASE}/data/rule-repository.ts`);
const skcOff = await import(`${BASE}/utils/stage-knowledge-cache.ts`);
const skcOn = await import(`${BASE}/utils/stage-knowledge-cache.ts?case=policy_on`);
const shim = await import(`${BASE}/runtime/stage-family-shim.ts`);
const lre = await import(`${BASE}/agents/layered-rule-evaluator.ts`);
const recon = await import(`${BASE}/runtime/phenology-reconciler.ts`);

await repo.getRuleSnapshot(makeMockSupabase(FIX).client);
await skcOff.loadStageKnowledge(makeMockSupabase(FIX).client);
await skcOn.loadStageKnowledge(makeMockSupabase(FIX_ON).client);
const use = (m: unknown) => { (globalThis as any).__stageKnowledgeCacheRef = m; };
use(skcOff);
const WHEAT = await lre.getAllRulesWithBundled('wheat');
const CANE = await lre.getAllRulesWithBundled('sugarcane');
const hit = (rules: any[], id: string, s: any): boolean => rules.find((r) => r.id === id).when.custom(s);

const obs = (l: string[]) => ({ visual_symptoms: l, confirmed_observations: l, known_observations: l });
const wheat = (o: Record<string, unknown>) => ({
  crop_type: 'WHEAT', crop_stage: 'germination', days_since_sowing: 5, stage_is_authoritative: true,
  cultivation_method: 'direct_seeded', ...obs(['GRAIN_HARDENING_QUERY', 'MANAGEMENT_PLANNING']), ...o,
} as any);
const cane = (o: Record<string, unknown>) => ({
  crop_type: 'SUGARCANE', crop_stage: 'maturity', days_since_sowing: 350, stage_is_authoritative: true,
  cultivation_method: 'sett_planted', region_code: 'IN-TN',
  ...obs(['PRE_HARVEST_WINDOW', 'RATOON_MANAGEMENT', 'POST_HARVEST', 'STUBBLE_CONDITION']), ...o,
} as any);
const SEED = 'WHEAT_PLANT_SEED_RATE_ZONEWISE_ICAR_001';   // stage list: [sowing]
const HARV = 'WHEAT_HARVEST_TIMING_001';                  // stage list: [harvest]
const ROT = 'WHEAT_MGMT_ROTATION_001';                    // stage list: [maturity], day 130-150
const PREH = 'SUGARCANE_PREHARVEST_MATURITY_SURVEY_TN_001'; // stage list: [pre_harvest]
const POSTH = 'SC_RATOON_SOIL_RESET_001';                 // stage list: [post_harvest]

Deno.test('OO1 today (no open operations): wheat day 5 at germination → the sowing rule does not match', () => {
  assertEquals(hit(WHEAT, SEED, wheat({})), false);
});
Deno.test('OO2 wheat day 5, sowing window open → the sowing rule matches', () => {
  assertEquals(hit(WHEAT, SEED, wheat({ open_operations: ['sowing'] })), true);
});
Deno.test('OO3 wheat day 12 at seedling, nothing open → the sowing rule does not match', () => {
  assertEquals(hit(WHEAT, SEED, wheat({ crop_stage: 'seedling', days_since_sowing: 12, open_operations: [] })), false);
});
Deno.test('OO4 wheat day 135 at maturity, harvest not open → maturity rule matches, harvest rule does not', () => {
  const s = wheat({ crop_stage: 'maturity', days_since_sowing: 135, open_operations: [] });
  assertEquals(hit(WHEAT, ROT, s), true);
  assertEquals(hit(WHEAT, HARV, s), false);
});
Deno.test('OO5 wheat day 150 at maturity, harvest open → the maturity rule and the harvest rule both match', () => {
  const s = wheat({ crop_stage: 'maturity', days_since_sowing: 150, open_operations: ['harvest'] });
  assertEquals(hit(WHEAT, ROT, s), true);
  assertEquals(hit(WHEAT, HARV, s), true);
});
Deno.test('OO6 for comparison, the live result today: stage reported as "harvest" → harvest rule matches, maturity rule is lost', () => {
  const s = wheat({ crop_stage: 'harvest', days_since_sowing: 150 });
  assertEquals(hit(WHEAT, HARV, s), true);
  assertEquals(hit(WHEAT, ROT, s), false);
});
Deno.test('OO7 sugarcane day 350 at maturity, pre_harvest open, post_harvest closed → only the pre-harvest rule matches', () => {
  const s = cane({ open_operations: ['pre_harvest'] });
  assertEquals(hit(CANE, PREH, s), true);
  assertEquals(hit(CANE, POSTH, s), false);
});
Deno.test('OO8 sugarcane day 370, no operation open (post_harvest does not open by day) → the post-harvest rule does not match', () => {
  assertEquals(hit(CANE, POSTH, cane({ days_since_sowing: 370, open_operations: [] })), false);
});
Deno.test('OO9 the request-scoped list is used when the state carries none; an empty list closes everything', () => {
  use(skcOn);
  skcOn.enterOpenOperations(['Sowing']);
  assertEquals([...shim.openOperations()], ['sowing']);
  assertEquals(hit(WHEAT, SEED, wheat({})), true);
  skcOn.enterOpenOperations([]);
  assertEquals(hit(WHEAT, SEED, wheat({})), false);
  use(skcOff);
});
Deno.test('OO10 policy off: an alias row is not equivalent to its stage unless crop_stage_graph says so (previous behaviour)', () => {
  use(skcOff);
  assertEquals(skcOff.isStageOperationPolicyEnabled(), false);
  assertEquals(shim.stagesEquivalent('germination', 'seedling', 'sugarcane'), false);
});
Deno.test('OO11 policy on: sugarcane seedling ≡ germination and maturation ≡ maturity through the pointer; an operation is equivalent to nothing', () => {
  use(skcOn);
  assertEquals(skcOn.isStageOperationPolicyEnabled(), true);
  assertEquals(shim.stagesEquivalent('germination', 'seedling', 'sugarcane'), true);
  assertEquals(shim.stagesEquivalent('maturity', 'maturation', 'sugarcane'), true);
  assertEquals(shim.stagesEquivalent('maturity', 'pre_harvest', 'sugarcane'), false);
  assertEquals(shim.stagesEquivalent('germination', 'sowing', 'wheat'), false);
  use(skcOff);
});
const ALIAS_ROW = { // the stage row a ledger can still point to: sugarcane 'maturation' (alias of maturity)
  stage_uuid: 'af6e3c43-73a5-4bc4-a682-8b533a0d2295', stage_code: 'SUGARCANE_MATURATION', growth_stage: 'maturation',
  crop_code: 'SUGARCANE', cultivation_method: 'sett_planted', source: 'das_ledger_provisional', confidence: 0.5,
  evidence_sources: ['ledger_trigger:autonomous_init'], resolver_version: 9,
};
Deno.test('OO12 reconciler, policy off: a stage that sits on an alias row is reported as that row (previous behaviour)', async () => {
  use(skcOff);
  const r = await recon.reconcilePhenology(makeMockSupabase(FIX).client, { landId: 'L1', cropCode: 'sugarcane', das: 362, phenologyRow: ALIAS_ROW });
  assertEquals(r?.winner.growth_stage, 'maturation');
});
Deno.test('OO13 reconciler, policy on: the same stage is reported as the biological stage it points to (maturity)', async () => {
  use(skcOn);
  const r = await recon.reconcilePhenology(makeMockSupabase(FIX_ON).client, { landId: 'L1', cropCode: 'sugarcane', das: 362, phenologyRow: ALIAS_ROW });
  assertEquals(r?.winner.growth_stage, 'maturity');
  assertEquals(r?.winner.stage_uuid, 'fe87b3bb-d29a-49a3-aaff-170f5b748256');
  assert(String(r?.reason).includes('resolved_from:maturation'), 'the original row name is kept in the reason');
  use(skcOff);
});
