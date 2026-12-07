import { describe, expect, it } from 'vitest';
import { buildBusinessReport, type TransactionRow } from './businessReport';
const row: TransactionRow = { id: '1', land_id: 'land-1', schedule_id: null, amount: 100, currency: 'INR', transaction_type: 'expense', category: 'seed', transaction_date: '2026-12-01', entry_source: 'farmer_added' };
describe('recorded business finances', () => {
  it('does not invent financial records', () => expect(buildBusinessReport([]).currencies).toEqual([]));
  it('subtracts recorded expense from income, never estimates', () => {
    const g = buildBusinessReport([row, { ...row, id: '2', transaction_type: 'income', amount: 300 }]).currencies[0];
    expect(g).toMatchObject({ income: 300, expenses: 100, netCashFlow: 200 });
    expect(g.months).toEqual([{ month: '2026-12', income: 300, expenses: 100 }]);
    expect(g.categories).toEqual([{ category: 'seed', amount: 100 }]);
  });
  it('keeps currencies separate', () => {
    const r = buildBusinessReport([row, { ...row, id: '2', currency: 'USD', amount: 20 }]);
    expect(r.currencies.map(g => [g.currency, g.expenses])).toEqual([['INR', 100], ['USD', 20]]);
  });
  it('deduplicates IDs and records unallocated expenses separately', () => {
    const r = buildBusinessReport([row, row, { ...row, id: '2', land_id: null, amount: 50 }]);
    expect(r.currencies[0].expenses).toBe(150);
    expect(r.unallocated).toBe(1);
  });
  it('does not interpret unsupported or malformed values as expense', () => {
    const r = buildBusinessReport([{ ...row, amount: -5 }, { ...row, id: '2', transaction_type: 'estimate' }]);
    expect(r.excluded).toBe(2);
    expect(r.currencies).toEqual([]);
  });
});
