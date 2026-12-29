/**
 * The unit a farmer counts one crop's harvest in.
 *
 * Yields are stored in quintals for every crop. The crop's own row says when farmers count it in tonnes
 * (crops.metadata.yield_unit = 'tonne'); a crop without a unit stays in quintals. No crop name is written here.
 */
export type YieldUnit = 'quintal' | 'tonne';

const QUINTALS_PER_TONNE = 10;

export const yieldUnitOf = (metadata: unknown): YieldUnit =>
  (metadata as { yield_unit?: unknown } | null | undefined)?.yield_unit === 'tonne' ? 'tonne' : 'quintal';

export const inYieldUnit = (quintals: number, unit: YieldUnit): number =>
  unit === 'tonne' ? quintals / QUINTALS_PER_TONNE : quintals;

/** Whole numbers from 20 up; one decimal below that, where half a quintal still tells two varieties apart. */
export function yieldFigure(quintals: number, unit: YieldUnit): string {
  const v = inYieldUnit(quintals, unit);
  return String(v >= 20 ? Math.round(v) : Math.round(v * 10) / 10);
}

export interface HarvestTotal { unit: YieldUnit; low: number | null; high: number | null }

/** Harvest estimates added up per unit, so tonnes of one crop are never added to quintals of another. */
export function harvestTotals(rows: Array<{ low: number | null; high: number | null; unit: YieldUnit }>): HarvestTotal[] {
  const add = (a: number | null, b: number | null) => (b == null ? a : (a ?? 0) + b);
  return (['tonne', 'quintal'] as const).flatMap((unit) => {
    const mine = rows.filter((r) => r.unit === unit && (r.low != null || r.high != null));
    if (mine.length === 0) return [];
    const total = (pick: 'low' | 'high') => {
      const sum = mine.reduce<number | null>((acc, r) => add(acc, r[pick]), null);
      return sum == null ? null : inYieldUnit(sum, unit);
    };
    return [{ unit, low: total('low'), high: total('high') }];
  });
}
