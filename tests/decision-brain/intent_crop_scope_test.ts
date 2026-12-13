// deno test --allow-read --allow-env --allow-net --no-lock --node-modules-dir=none --no-check intent_crop_scope_test.ts
//
// 2026-12-14 — audit 13 Dec, B1. The classifier's crop scope comes from observation_intent_master.applicable_crops
// (null or empty = every crop), not from intent_observation_mapping; the lane scope covers every active intent.
// Rows below copy the live shape of observation_intent_master; applicable_crops is the value the migration sets.
import { assert, assertEquals } from './assert.ts';
import { makeMockSupabase } from './mock_supabase.ts';

const BASE = Deno.env.get('BRAIN_SRC') ?? '../../supabase/functions/ai-agriculture-chat';
const idx = await import(`${BASE}/utils/db-ssot/observation-index.ts`);
const omc = await import(`${BASE}/utils/observation-mapping-cache.ts`);

const intents = [
  { intent_code: 'WEED_PROBLEM', routing_target: null, is_active: true, cultivation_method_applicable: ['any'], applicable_crops: null },
  { intent_code: 'FRUIT_DROP', routing_target: null, is_active: true, cultivation_method_applicable: null, applicable_crops: [] },
  { intent_code: 'COTTON_WILT_QUERY', routing_target: null, is_active: true, cultivation_method_applicable: ['any'], applicable_crops: ['cotton'] },
  { intent_code: 'SUGAR_FACTORY_LOGISTICS', routing_target: null, is_active: true, cultivation_method_applicable: ['any'], applicable_crops: ['sugarcane'] },
  { intent_code: 'TRANSPLANT_SHOCK', routing_target: null, is_active: true, cultivation_method_applicable: ['transplanted'], applicable_crops: ['rice'] },
];
const { client } = makeMockSupabase({
  observation_master: [], observation_aliases: [], observation_translations: [], observation_intent_master: intents,
  intent_observation_mapping: [
    // card rows exist only for brinjal weeds and for cotton wilt on wheat (the crossed live data)
    { intent_code: 'WEED_PROBLEM', crop_code: 'brinjal', observation_code: 'grass_weeds_present', is_active: true },
    { intent_code: 'COTTON_WILT_QUERY', crop_code: 'wheat', observation_code: 'wilting_during_day', is_active: true },
  ],
});
await idx.preloadObservationIndex(client, { force: true });

Deno.test('B1-1 wheat: weeds and fruit drop are offered although wheat has no card rows for them', () => {
  const s = omc.getIntentCodesForCrop('wheat');
  assert(s, 'scope must be computed from the intent index');
  assert(s.has('WEED_PROBLEM') && s.has('FRUIT_DROP'), JSON.stringify([...s]));
});

Deno.test('B1-2 wheat: cotton-only, sugar-factory and rice-only intents are not offered, whatever the card table says', () => {
  const s = omc.getIntentCodesForCrop('wheat')!;
  for (const c of ['COTTON_WILT_QUERY', 'SUGAR_FACTORY_LOGISTICS', 'TRANSPLANT_SHOCK']) assert(!s.has(c), c);
});

Deno.test('B1-3 the named crop gets its own intents', () => {
  assert(omc.getIntentCodesForCrop('cotton')!.has('COTTON_WILT_QUERY'));
  assert(omc.getIntentCodesForCrop('sugarcane')!.has('SUGAR_FACTORY_LOGISTICS'));
  assert(omc.getIntentCodesForCrop('rice')!.has('TRANSPLANT_SHOCK'));
});

Deno.test('B1-4 lane scope covers intents with no card rows (fruit drop on a direct-seeded field)', () => {
  const s = omc.getIntentCodesForLane('direct_seeded');
  assert(s, 'lane scope computed');
  assert(s.has('FRUIT_DROP') && s.has('WEED_PROBLEM'), JSON.stringify([...s]));
  assert(!s.has('TRANSPLANT_SHOCK'), 'transplant-only intent stays out of a direct-seeded lane');
});

Deno.test('B1-5 an empty crop name keeps only the intents defined for every crop', () => {
  const s = omc.getIntentCodesForCrop('')!;
  assertEquals([...s].sort(), ['FRUIT_DROP', 'WEED_PROBLEM']);
});
