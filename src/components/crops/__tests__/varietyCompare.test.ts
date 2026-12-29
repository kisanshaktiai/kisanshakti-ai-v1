import { describe, it, expect } from 'vitest';
import type { CropVariety } from '@/hooks/useCropVarieties';
import { cropRange, daysBar, yieldBar, standing, quickPicks, numbersFirst, resistanceGrade, yieldConditions } from '../varietyCompare';

const v = (id: string, min: number | null, max: number | null, y: number | null) =>
  ({ id, name: id, maturity_days_min: min, maturity_days_max: max, yield_potential_qtl_per_acre: y } as unknown as CropVariety);

describe('variety comparison', () => {
  const list = [v('a', 110, 120, 24), v('b', 95, null, 17), v('c', null, null, null), v('d', null, 140, 12)];

  it('takes the range from this crop only', () => {
    expect(cropRange(list)).toEqual({ days: { lo: 95, hi: 140 }, yield: { lo: 12, hi: 24 } });
  });

  it('gives no range when values do not differ or only one variety has them', () => {
    expect(cropRange([v('a', 100, 100, 20), v('b', 100, 100, 20)])).toEqual({ days: null, yield: null });
    expect(cropRange([v('a', 100, 120, 20), v('c', null, null, null)])).toEqual({ days: null, yield: null });
  });

  it('places the bars inside 0–100', () => {
    const range = cropRange(list);
    for (const item of list) {
      const d = daysBar(item, range);
      if (d) { expect(d.left).toBeGreaterThanOrEqual(0); expect(d.left + d.width).toBeLessThanOrEqual(100.0001); }
      const y = yieldBar(item, range);
      if (y != null) { expect(y).toBeGreaterThan(0); expect(y).toBeLessThanOrEqual(100); }
    }
    expect(yieldBar(list[0], range)).toBe(100);
    expect(daysBar(list[2], range)).toBeNull();
    expect(yieldBar(list[2], range)).toBeNull();
  });

  it('names the third of the range', () => {
    expect(standing(95, { lo: 95, hi: 140 })).toBe('low');
    expect(standing(118, { lo: 95, hi: 140 })).toBe('mid');
    expect(standing(140, { lo: 95, hi: 140 })).toBe('high');
    expect(standing(null, { lo: 95, hi: 140 })).toBeNull();
    expect(standing(100, null)).toBeNull();
  });

  it('finds the shortest and the highest-yield variety', () => {
    const picks = quickPicks(list);
    expect(picks.shortest?.id).toBe('b');
    expect(picks.highest?.id).toBe('a');
    expect(quickPicks([list[2]])).toEqual({ shortest: null, highest: null });
  });

  it('puts varieties with numbers first and keeps the order inside each group', () => {
    const parts = numbersFirst([list[2], list[0], list[3], list[1]]);
    expect(parts.withNumbers.map((x) => x.id)).toEqual(['a', 'd', 'b']);
    expect(parts.without.map((x) => x.id)).toEqual(['c']);
  });

  it('reads the catalogue grades and drops unknown ones', () => {
    expect(['HR', 'R', 'MR', 'MS', 'S', 'HS', 'unknown', '', null].map((g) => resistanceGrade(g)))
      .toEqual(['HR', 'R', 'MR', 'MS', 'S', 'S', null, null, null]);
    expect(resistanceGrade('moderately resistant')).toBe('MR');
  });

  it('lists printed season yields, else irrigated and rainfed when they differ', () => {
    const suru = [{ when: 'suru', low: 429, high: 429 }];
    const row = (x: object) => ({ ...v('x', null, null, 9), ...x }) as CropVariety;
    expect(yieldConditions(row({ yield_by_condition: suru }))).toEqual(suru);
    expect(yieldConditions(row({ yield_irrigated_qtl_per_acre: 9, yield_rainfed_qtl_per_acre: 5 })).map((c) => c.when)).toEqual(['irrigated', 'rainfed']);
    expect(yieldConditions(row({ yield_irrigated_qtl_per_acre: 9, yield_rainfed_qtl_per_acre: null }))).toEqual([]);
  });
});
