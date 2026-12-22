/**
 * PLANT-PART GATE — regression tests
 *
 * CHANGE LOG (newest first):
 *   2026-12-22 UTC — Initial. A card about a plant part is dropped only while that part does not exist on
 *     the crop; anything unknown keeps the card.
 */

import { strictEqual, deepStrictEqual } from 'node:assert/strict';
import {
  plantPartDrop,
  loadPlantPartGate,
  cardPassesPlantPartGate,
  type PlantPartGate,
} from '../../../../supabase/functions/ai-agriculture-chat/decision/plant-part-gate.ts';

// A made-up chain: names and days are test data only.
const row = (growth_stage: string, das_min: number, das_max: number, parts: string[], grace: number | null = null) =>
  ({ growth_stage, das_min, das_max, boundary_grace_days: grace, parts });
const GATE: PlantPartGate = {
  crop: 'testcrop',
  cultivationMethod: 'direct_seeded',
  ungated: new Set(['field', 'soil']),
  rows: [
    row('s1', 0, 10, ['seed', 'leaf']),
    row('s2', 11, 40, ['leaf', 'tiller']),
    row('s3', 41, 60, ['leaf', 'tiller', 'ear']),
    row('s4', 61, 90, ['leaf', 'tiller', 'ear', 'grain']),
    row('s5', 91, 120, []),
  ],
};

Deno.test('gate off (null) keeps every card', () => {
  strictEqual(plantPartDrop(null, 'ear', 's1', 5), null);
});
Deno.test('part present in the current stage keeps the card', () => {
  strictEqual(plantPartDrop(GATE, 'leaf', 's2', 20), null);
});
Deno.test('part absent now and not open on this day drops the card', () => {
  deepStrictEqual(plantPartDrop(GATE, 'ear', 's2', 20), { part: 'ear', present_in: ['s3', 's4'] });
});
Deno.test('part of an earlier stage only is dropped later', () => {
  deepStrictEqual(plantPartDrop(GATE, 'seed', 's3', 50), { part: 'seed', present_in: ['s1'] });
});
Deno.test('sign with no part keeps the card', () => {
  strictEqual(plantPartDrop(GATE, null, 's2', 20), null);
  strictEqual(plantPartDrop(GATE, '', 's2', 20), null);
});
Deno.test('ungated part keeps the card', () => {
  strictEqual(plantPartDrop(GATE, 'field', 's2', 20), null);
  strictEqual(plantPartDrop(GATE, 'Soil', 's2', 20), null);
});
Deno.test('part no stage of the crop lists keeps the card', () => {
  strictEqual(plantPartDrop(GATE, 'boll', 's2', 20), null);
});
Deno.test('unknown or unclassified current stage keeps the card', () => {
  strictEqual(plantPartDrop(GATE, 'ear', null, 20), null);
  strictEqual(plantPartDrop(GATE, 'ear', 'not_a_stage', 20), null);
  strictEqual(plantPartDrop(GATE, 'ear', 's5', 100), null);
});
Deno.test('day inside a stage that lists the part keeps the card even if the stage label lags', () => {
  strictEqual(plantPartDrop(GATE, 'ear', 's2', 41), null);
});
Deno.test('grace days of the current stage keep the card near the boundary', () => {
  const g: PlantPartGate = { ...GATE, rows: GATE.rows.map((r) => (r.growth_stage === 's2' ? { ...r, boundary_grace_days: 3 } : r)) };
  strictEqual(plantPartDrop(g, 'ear', 's2', 38), null);
  deepStrictEqual(plantPartDrop(g, 'ear', 's2', 37), { part: 'ear', present_in: ['s3', 's4'] });
});
Deno.test('day unknown: the current stage window is used', () => {
  deepStrictEqual(plantPartDrop(GATE, 'grain', 's2', null), { part: 'grain', present_in: ['s4'] });
  const overlap: PlantPartGate = { ...GATE, rows: [row('a', 0, 30, ['leaf']), row('b', 25, 60, ['leaf', 'ear'])] };
  strictEqual(plantPartDrop(overlap, 'ear', 'a', null), null);
});
Deno.test('missing day window keeps the card', () => {
  const g: PlantPartGate = { ...GATE, rows: [row('a', 0, 30, ['leaf']), { growth_stage: 'b', das_min: null, das_max: null, boundary_grace_days: null, parts: ['ear'] }] };
  strictEqual(plantPartDrop(g, 'ear', 'a', 10), null);
});
Deno.test('cardPassesPlantPartGate mirrors the decision', () => {
  strictEqual(cardPassesPlantPartGate(GATE, { observation_code: 'x', visible_plant_part: 'ear' }, 's2', 20, 'test'), false);
  strictEqual(cardPassesPlantPartGate(GATE, { observation_code: 'x', visible_plant_part: 'leaf' }, 's2', 20, 'test'), true);
  strictEqual(cardPassesPlantPartGate(null, { observation_code: 'x', visible_plant_part: 'ear' }, 's2', 20, 'test'), true);
});

// ── loader ────────────────────────────────────────────────────────────────
function fakeDb(stages: any[], parts: any[], fail: string | null = null) {
  const calls: string[] = [];
  return {
    calls,
    from(table: string) {
      calls.push(table);
      const res = table === fail ? { data: null, error: { message: 'boom' } } : { data: table === 'crop_stage_master' ? stages : parts, error: null };
      const q: any = { select: () => q, eq: () => q, in: () => q, then: (ok: any) => Promise.resolve(res).then(ok) };
      return q;
    },
  };
}
const STAGES = [
  { id: '1', growth_stage: 'S1', das_min: 0, das_max: 10, boundary_grace_days: null, cultivation_method: 'direct_seeded' },
  { id: '2', growth_stage: 's2', das_min: 11, das_max: 40, boundary_grace_days: 2, cultivation_method: 'direct_seeded' },
];
const PARTS = [{ stage_id: '1', plant_part: 'Leaf' }, { stage_id: '2', plant_part: 'leaf' }, { stage_id: '2', plant_part: 'tiller' }];
const ON = { enabled: true, ungated_parts: ['Field', 'soil'] };

Deno.test('loader: switch off reads nothing', async () => {
  const db = fakeDb(STAGES, PARTS);
  strictEqual(await loadPlantPartGate(db, 'TestCrop', null, 't', { enabled: false }), null);
  strictEqual(await loadPlantPartGate(db, 'TestCrop', null, 't', {}), null);
  strictEqual(db.calls.length, 0);
});
Deno.test('loader: builds the gate, lower-cased, single chain when method unknown', async () => {
  const g = await loadPlantPartGate(fakeDb(STAGES, PARTS), 'TestCrop', null, 't', ON);
  strictEqual(g?.crop, 'testcrop');
  strictEqual(g?.cultivationMethod, 'direct_seeded');
  deepStrictEqual(Array.from(g!.ungated), ['field', 'soil']);
  deepStrictEqual(g!.rows, [
    { growth_stage: 's1', das_min: 0, das_max: 10, boundary_grace_days: null, parts: ['leaf'] },
    { growth_stage: 's2', das_min: 11, das_max: 40, boundary_grace_days: 2, parts: ['leaf', 'tiller'] },
  ]);
});
Deno.test('loader: several chains and no method → not applied; with method → that chain only', async () => {
  const two = [...STAGES, { id: '3', growth_stage: 'n1', das_min: 0, das_max: 20, boundary_grace_days: null, cultivation_method: 'transplanted' }];
  strictEqual(await loadPlantPartGate(fakeDb(two, PARTS), 'testcrop', null, 't', ON), null);
  const g = await loadPlantPartGate(fakeDb(two, PARTS), 'testcrop', 'Direct_Seeded', 't', ON);
  deepStrictEqual(g!.rows.map((r) => r.growth_stage), ['s1', 's2']);
});
Deno.test('loader: no crop, no stage rows, no part rows or an error → not applied', async () => {
  strictEqual(await loadPlantPartGate(fakeDb(STAGES, PARTS), null, null, 't', ON), null);
  strictEqual(await loadPlantPartGate(fakeDb([], PARTS), 'testcrop', null, 't', ON), null);
  strictEqual(await loadPlantPartGate(fakeDb(STAGES, []), 'testcrop', null, 't', ON), null);
  strictEqual(await loadPlantPartGate(fakeDb(STAGES, PARTS, 'crop_stage_master'), 'testcrop', null, 't', ON), null);
  strictEqual(await loadPlantPartGate(fakeDb(STAGES, PARTS, 'crop_stage_plant_part'), 'testcrop', null, 't', ON), null);
});
