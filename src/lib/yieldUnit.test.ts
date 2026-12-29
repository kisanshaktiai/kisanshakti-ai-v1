import { describe, it, expect } from 'vitest';
import { yieldUnitOf, yieldFigure, harvestTotals } from './yieldUnit';

describe('yield unit', () => {
  it('takes tonnes only from the crop row', () => {
    expect(yieldUnitOf({ yield_unit: 'tonne' })).toBe('tonne');
    for (const m of [null, undefined, {}, { yield_unit: 'bag' }]) expect(yieldUnitOf(m)).toBe('quintal');
  });
  it('shows 429 quintals as 43 tonnes and keeps a decimal for small yields', () => {
    expect(yieldFigure(429, 'tonne')).toBe('43');
    expect(yieldFigure(429, 'quintal')).toBe('429');
    expect(yieldFigure(6.5, 'quintal')).toBe('6.5');
    expect(yieldFigure(8, 'quintal')).toBe('8');
  });
  it('never adds tonnes to quintals', () => {
    expect(harvestTotals([{ low: 400, high: 500, unit: 'tonne' }, { low: 10, high: 12, unit: 'quintal' }, { low: 5, high: null, unit: 'quintal' }, { low: null, high: null, unit: 'quintal' }]))
      .toEqual([{ unit: 'tonne', low: 40, high: 50 }, { unit: 'quintal', low: 15, high: 12 }]);
    expect(harvestTotals([])).toEqual([]);
  });
});
