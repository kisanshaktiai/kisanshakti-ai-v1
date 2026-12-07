/** Recorded cash flows only: estimates and harvest outcomes are never ledger entries. */
export interface TransactionRow {
  id: string; land_id: string | null; schedule_id: string | null;
  amount: number; currency: string; transaction_type: string;
  category: string; transaction_date: string; entry_source: string | null;
}
export interface CurrencyReport {
  currency: string; income: number; expenses: number; netCashFlow: number;
  categories: { category: string; amount: number }[];
  months: { month: string; income: number; expenses: number }[];
}
export function buildBusinessReport(rows: TransactionRow[]) {
  const groups = new Map<string, CurrencyReport>();
  const seen = new Set<string>();
  let excluded = 0;
  let unallocated = 0;
  for (const r of rows) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    const amount = Number(r.amount);
    if (!Number.isFinite(amount) || amount < 0 || !/^[A-Z]{3}$/.test(r.currency)
      || !['income', 'expense'].includes(r.transaction_type) || !/^\d{4}-\d{2}-\d{2}$/.test(r.transaction_date)) {
      excluded++; continue;
    }
    if (!r.land_id) unallocated++;
    let group = groups.get(r.currency);
    if (!group) {
      group = { currency: r.currency, income: 0, expenses: 0, netCashFlow: 0, categories: [], months: [] };
      groups.set(r.currency, group);
    }
    const month = r.transaction_date.slice(0, 7);
    let period = group.months.find(m => m.month === month);
    if (!period) { period = { month, income: 0, expenses: 0 }; group.months.push(period); }
    if (r.transaction_type === 'income') { group.income += amount; period.income += amount; }
    else {
      group.expenses += amount; period.expenses += amount;
      const category = group.categories.find(c => c.category === r.category);
      if (category) category.amount += amount; else group.categories.push({ category: r.category, amount });
    }
    group.netCashFlow = group.income - group.expenses;
  }
  for (const g of groups.values()) {
    g.months.sort((a, b) => a.month.localeCompare(b.month));
    g.categories.sort((a, b) => b.amount - a.amount);
  }
  return { currencies: [...groups.values()], excluded, unallocated };
}
