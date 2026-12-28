import { describe, expect, it } from 'vitest';
import * as server from '../../supabase/functions/ai-smart-schedule/db/planting-layout';
import { establishmentDescription } from '../../supabase/functions/ai-smart-schedule/generator/establishment-text';
import { reviewDraftPayload } from '../../supabase/functions/ai-smart-schedule/review-drafts';
import * as form from '../../src/lib/schedule/plantingLayout';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const row = (n: number, o: Partial<server.PlantingLayoutRow> = {}): server.PlantingLayoutRow => ({
  id: id(n), crop_code: 'c', cultivation_method: 'raised', region_code: 'IN-XX', university_code: 'UNI_A', planting_unit: 'seedling',
  row_gap_ft: 5, pair_gap_ft: null, plant_pitch_ft: 1.5, plant_gap_ft: 1.5, plants_per_acre_printed: null, irrigation_type: null,
  source_code: 'S', source_locator: 'p1', sort_order: n, ...o });
const method = { code: 'raised', unit: 'seedling' as const };

// [row gap, wide gap of a pair, pitch, count] exactly as MPKV Krishi Darshani 2026 prints them (table 2, pages 87-88).
const PRINTED: Array<[number, number | null, number, number]> = [
  [4, null, 2, 5555], [4.5, null, 2, 4938], [5, null, 2, 4444], [6, null, 2, 3704], [2.5, 5, 2, 5926], [3, 6, 2, 4938],
  [4, null, 1.5, 7407], [4.5, null, 1.5, 6584], [5, null, 1.5, 5925], [6, null, 1.5, 4938], [2.5, 5, 1.5, 7901], [3, 6, 1.5, 6584],
  [4, null, 1, 11111], [4.5, null, 1, 9876], [5, null, 1, 8888], [6, null, 1, 7407], [2.5, 5, 1, 11851], [3, 6, 1, 9876]];

describe('planting layout', () => {
  it('the count rule gives every printed count, in the service and in the form alike', () => {
    for (const [r, w, p, count] of PRINTED) {
      expect(Math.abs(server.plantsPerAcre(r, w, p) - count)).toBeLessThan(1);
      expect(form.plantsPerAcre(r, w, p)).toBe(server.plantsPerAcre(r, w, p));
    }
  });
  it('a picked layout uses the printed count of the table row, never a value of the request', () => {
    const rows = [row(1, { plants_per_acre_printed: 5925 })];
    const request = server.sanitizePlantingLayout({ layoutId: id(1), plants_per_acre: 99999 })!;
    expect(request).toEqual({ layoutId: id(1) });
    expect(server.buildPlantingLayout(request, rows, method, 0.875)).toMatchObject({ chosen_from: 'table', plants_per_acre: 5925, plants_total: 5184 });
  });
  it("the farmer's own 8 x 1 and 7 x 1.5 are counted from his two gaps", () => {
    const make = (r: number, p: number) => server.buildPlantingLayout(server.sanitizePlantingLayout({ rowGapFt: r, plantGapFt: p })!, [], method, 1)!;
    expect(make(8, 1)).toMatchObject({ chosen_from: 'farmer', plants_per_acre: 5556, plants_total: 5556, layout_id: null, source_code: null });
    expect(make(7, 1.5).plants_total).toBe(4233);
    expect(form.chosenLayout({ kind: 'own', rowGap: '8', plantGap: '1' }, [], 'seedling')?.perAcre).toBe(5556);
  });
  it('an unusable or missing answer gives no layout and never an error', () => {
    for (const bad of [null, undefined, 'x', {}, { layoutId: 'x' }, { rowGapFt: 0, plantGapFt: 1 }, { rowGapFt: 150, plantGapFt: 60 }, { rowGapFt: '8', plantGapFt: 1 }, { rowGapFt: 0.001, plantGapFt: 1 }])
      expect(server.sanitizePlantingLayout(bad)).toBeNull();
    expect(server.buildPlantingLayout({ layoutId: id(9) }, [row(1)], method, 1)).toBeNull();
    expect(server.buildPlantingLayout({ layoutId: id(1) }, [row(1)], { code: 'other', unit: 'sett' }, 1)).toBeNull();
    expect(form.parseGap('1,5')).toBe(1.5);
    for (const bad of ['', 'a', '0', '-1', '150']) expect(form.parseGap(bad)).toBeNull();
  });
  it('a land sees layouts of its own state and university only, else of its state', () => {
    const rows = [row(1), row(2, { university_code: 'UNI_B' }), row(3, { region_code: 'IN-YY' }), row(4, { region_code: null, university_code: null })];
    expect(server.layoutsForLand(rows, 'IN-XX', 'UNI_A').map((r) => r.id)).toEqual([id(1), id(4)]);
    expect(server.layoutsForLand(rows.slice(0, 3), 'IN-XX', 'UNI_C').map((r) => r.id)).toEqual([id(1), id(2)]);
    expect(server.layoutsForLand(rows.slice(0, 3), null, null)).toEqual([]);
  });
  it('a layout recommended for one water system shows only with that system', () => {
    const rows = [row(1), row(2, { irrigation_type: 'drip' })] as unknown as form.PlantingLayoutRow[];
    expect(form.layoutsFor(rows, 'raised', 'furrow')).toHaveLength(1);
    expect(form.layoutsFor(rows, 'raised', 'drip')).toHaveLength(2);
  });
  it('the planting card states the count instead of a pending quantity', () => {
    const l = server.buildPlantingLayout({ layoutId: id(1) }, [row(1, { planting_unit: 'two_eye_sett', plant_pitch_ft: 1, plant_gap_ft: 0.5, plants_per_acre_printed: 8888 })], method, 0.875)!;
    const line = server.plantingLayoutLine(l);
    expect(line).toBe('About 7777 two-eye setts are needed for 0.875 acre: rows 5 feet apart, with a gap of 0.5 feet from one to the next.');
    const f = { cropLabel: 'Crop', cropCode: 'c', varietyName: 'V', stageLabel: 'planting', seedKg: null, areaAcres: 0.875 };
    expect(establishmentDescription({ ...f, plantCountLine: line })).toContain('7777');
    expect(establishmentDescription({ ...f, plantCountLine: line })).not.toContain('pending');
    expect(establishmentDescription(f)).toContain('pending');
    expect(establishmentDescription({ ...f, seedKg: 40, plantCountLine: line })).toContain('40 kg');
  });
  it('spacing rules, national and of the state, are left out, and only when the layout is known', () => {
    const rules = [{ rule_id: 'N', condition_code: 'spacing_query', region_code: null }, { rule_id: 'S', condition_code: 'spacing_query', region_code: 'IN-XX' }, { rule_id: 'O', condition_code: 'other', region_code: null }];
    const l = server.buildPlantingLayout({ rowGapFt: 5, plantGapFt: 2 }, [], method, 1);
    expect([...server.spacingRulesAnsweredByLayout(rules, l)]).toEqual(['N', 'S']);
    expect(server.spacingRulesAnsweredByLayout(rules, null).size).toBe(0);
  });
  it('a saved review draft keeps the answer, cleaned', () => {
    const p = reviewDraftPayload({ tenantId: 't', farmerId: 'f', landId: 'l', cropName: 'c', language: 'en', blockers: [], sourceRefs: [], coverage: {}, selections: { plantingLayout: { rowGapFt: 8, plantGapFt: 1, extra: 'x' } } });
    expect(p.crop_inputs.plantingLayout).toEqual({ rowGapFt: 8, plantGapFt: 1 });
  });
});
