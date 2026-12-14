// deno test --allow-read --allow-env --allow-net --no-lock --node-modules-dir=none --no-check crop_stage_names_test.ts
//
// 2026-12-14 — fix 3. A stage keeps the name the crop's own stage chain gives it. fixture_crop_stage_live.json holds
// every active crop_stage_master row and crop_stage_graph edge from the shared database (see its _note).
// Live 14 Dec (trace_mxn323hp_n31tkd): wheat at seedling, day 14, was read as "germination" ("got=germination"), so
// germination-only rules (seed rate, seed treatment, sowing date) were scored for a 14-day-old crop.
import { assert, assertEquals } from './assert.ts';
import { makeMockSupabase } from './mock_supabase.ts';

const BASE = Deno.env.get('BRAIN_SRC') ?? '../../supabase/functions/ai-agriculture-chat';
const FIX = JSON.parse(await Deno.readTextFile(new URL('./fixture_crop_stage_live.json', import.meta.url)));
const skc = await import(`${BASE}/utils/stage-knowledge-cache.ts`);
await skc.loadStageKnowledge(makeMockSupabase(FIX).client);
(globalThis as any).__stageKnowledgeCacheRef = skc;
const sn = await import(`${BASE}/utils/stage-normalizer.ts`);
const ssr = await import(`${BASE}/decision/stage-symbol-resolver.ts`);

const name = (stage: string, crop?: string) => sn.normalizeStageForDB(stage, crop);
const row = (crop: string, stage: string) =>
  FIX.crop_stage_master.find((r: any) => r.crop_code.toLowerCase() === crop && r.growth_stage.toLowerCase() === stage);

Deno.test('F3-0 fixture: wheat has both germination and seedling as stages; sugarcane seedling is an alias row', () => {
  assert(row('wheat', 'germination') && row('wheat', 'seedling'), 'wheat chain');
  assertEquals(row('wheat', 'seedling')?.canonical_stage_id ?? null, null);
  assertEquals(row('sugarcane', 'seedling')?.stage_node_type, 'alias');
});

Deno.test('F3-1 live field: wheat seedling stays seedling (was germination)', () => {
  assertEquals(name('seedling', 'wheat'), 'seedling');
});

Deno.test('F3-2 real stages of other chains keep their names', () => {
  assertEquals(name('vegetative', 'brinjal'), 'vegetative');
  assertEquals(name('vegetative', 'cotton'), 'vegetative');
  assertEquals(name('boll_development', 'cotton'), 'boll_development');
  assertEquals(name('seedling', 'rice'), 'seedling');
  assertEquals(name('emergence', 'maize'), 'emergence');
  assertEquals(name('sprouting', 'potato'), 'sprouting');
});

Deno.test('F3-3 alias rows follow the database pointer (canonical_stage_id)', () => {
  assertEquals(name('seedling', 'sugarcane'), 'germination');
  assertEquals(name('vegetative', 'sugarcane'), 'tillering');
  assertEquals(name('maturation', 'sugarcane'), 'maturity');
  assertEquals(name('cri_stage', 'wheat'), 'cri');
  assertEquals(name('fruit_set', 'tomato'), 'flowering');
});

Deno.test('F3-4 no crop, or a name the crop has no row for: the previous map still applies', () => {
  assertEquals(name('seedling'), 'germination');
  assertEquals(name('reproductive', 'wheat'), 'flowering');
});

Deno.test('F3-5 stage comparison: a seedling field is not a germination field; same names still match', () => {
  assertEquals(ssr.stageCompatibility('seedling', ['germination'], 'wheat').exact, false);
  assertEquals(ssr.stageCompatibility('seedling', ['seedling'], 'wheat').exact, true);
  assertEquals(ssr.stageCompatibility('vegetative', ['vegetative'], 'brinjal').exact, true);
  assertEquals(ssr.stageCompatibility('tillering', ['vegetative'], 'sugarcane').exact, true);
});

Deno.test('F3-6 rule stage query at wheat seedling no longer asks for germination rows', () => {
  const v = sn.getStageQueryVariants('seedling', 'wheat').map((x: string) => x.toLowerCase());
  assert(v.includes('seedling'), JSON.stringify(v));
  assert(!v.includes('germination'), JSON.stringify(v));
});

Deno.test('F3-7 the private stage map in the observation loader is gone (it renamed flowering to grand_growth for every crop)', async () => {
  const src = await Deno.readTextFile(new URL(`${BASE}/agents/canonical-observation-loader.ts`, import.meta.url));
  assert(!src.includes('const STAGE_NORMALIZATION_MAP'), 'private map still present');
  assert(src.includes('normalizeStageForCrop(stage, cropCode)'), 'shared crop-aware normaliser used');
});
