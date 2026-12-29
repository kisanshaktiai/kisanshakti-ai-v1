/**
 * Comparing the varieties of one crop with each other.
 *
 * Everything here is arithmetic on the values the catalogue already holds for the crop on screen
 * (master_products.maturity_days_min/max, yield_potential_qtl_per_acre, variety_resistance.resistance_level).
 * No agronomic value is added, and nothing is compared across crops.
 */
import type { CropVariety, YieldByCondition } from '@/hooks/useCropVarieties';

export interface CropRange {
  /** Shortest and longest duration among this crop's varieties; null when fewer than two differ. */
  days: { lo: number; hi: number } | null;
  /** Lowest and highest yield potential among this crop's varieties; null when fewer than two differ. */
  yield: { lo: number; hi: number } | null;
}

export const daysLow = (v: CropVariety): number | null => v.maturity_days_min ?? v.maturity_days_max ?? null;
export const daysHigh = (v: CropVariety): number | null => v.maturity_days_max ?? v.maturity_days_min ?? null;
export const hasNumbers = (v: CropVariety): boolean => daysLow(v) != null || v.yield_potential_qtl_per_acre != null;

function span(values: number[]): { lo: number; hi: number } | null {
  if (values.length < 2) return null;
  const lo = Math.min(...values), hi = Math.max(...values);
  return hi > lo ? { lo, hi } : null;
}

export function cropRange(varieties: CropVariety[]): CropRange {
  const withDays = varieties.filter((v) => daysLow(v) != null);
  const days = withDays.length < 2 ? null : span(withDays.flatMap((v) => [daysLow(v)!, daysHigh(v)!]));
  const yields = varieties.map((v) => v.yield_potential_qtl_per_acre).filter((y): y is number => y != null);
  return { days, yield: span(yields) };
}

/** Where a variety's duration sits between the crop's shortest and longest, as a part of the bar (0–100). */
export function daysBar(v: CropVariety, range: CropRange): { left: number; width: number } | null {
  const lo = daysLow(v), hi = daysHigh(v);
  if (lo == null || hi == null || !range.days) return null;
  const total = range.days.hi - range.days.lo;
  const left = ((lo - range.days.lo) / total) * 100;
  const width = Math.max(10, ((hi - lo) / total) * 100);
  return { left: Math.min(left, 100 - width), width };
}

/** A variety's yield against the crop's highest, as a part of the bar (0–100). */
export function yieldBar(v: CropVariety, range: CropRange): number | null {
  const y = v.yield_potential_qtl_per_acre;
  if (y == null || !range.yield) return null;
  return Math.max(6, Math.min(100, (y / range.yield.hi) * 100));
}

/** The yields printed for each season or water condition; the irrigated and rainfed columns when no list is stored. */
export function yieldConditions(v: CropVariety): YieldByCondition[] {
  if (Array.isArray(v.yield_by_condition) && v.yield_by_condition.length > 0) return v.yield_by_condition;
  const irrigated = v.yield_irrigated_qtl_per_acre, rainfed = v.yield_rainfed_qtl_per_acre;
  if (irrigated == null || rainfed == null || irrigated === rainfed) return [];
  return [{ when: 'irrigated', low: irrigated, high: irrigated }, { when: 'rainfed', low: rainfed, high: rainfed }];
}

/** Lower, middle or upper third of the crop's own range. */
export function standing(value: number | null, range: { lo: number; hi: number } | null): 'low' | 'mid' | 'high' | null {
  if (value == null || !range) return null;
  const at = (value - range.lo) / (range.hi - range.lo);
  return at <= 1 / 3 ? 'low' : at >= 2 / 3 ? 'high' : 'mid';
}

/** The shortest-duration and the highest-yield variety of a list; null when the list cannot be compared. */
export function quickPicks(list: CropVariety[]): { shortest: CropVariety | null; highest: CropVariety | null } {
  const range = cropRange(list);
  const shortest = range.days
    ? list.filter((v) => daysLow(v) != null).reduce((a, b) => (daysLow(b)! < daysLow(a)! ? b : a))
    : null;
  const highest = range.yield
    ? list.filter((v) => v.yield_potential_qtl_per_acre != null).reduce((a, b) => (b.yield_potential_qtl_per_acre! > a.yield_potential_qtl_per_acre! ? b : a))
    : null;
  return { shortest, highest };
}

/** Varieties that have a duration or a yield first, the rest after; the order inside each group is kept. */
export function numbersFirst(list: CropVariety[]): { withNumbers: CropVariety[]; without: CropVariety[] } {
  return { withNumbers: list.filter(hasNumbers), without: list.filter((v) => !hasNumbers(v)) };
}

export type ResistanceGrade = 'HR' | 'R' | 'MR' | 'MS' | 'S';

/** The catalogue's resistance grade in its standard short form; null for "unknown" or anything else. */
export function resistanceGrade(level: string | null | undefined): ResistanceGrade | null {
  const l = String(level || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (l === 'HR' || l === 'HIGHLY_RESISTANT') return 'HR';
  if (l === 'R' || l === 'RESISTANT') return 'R';
  if (l === 'MR' || l === 'MODERATELY_RESISTANT') return 'MR';
  if (l === 'MS' || l === 'MODERATELY_SUSCEPTIBLE') return 'MS';
  if (l === 'S' || l === 'HS' || l === 'SUSCEPTIBLE' || l === 'HIGHLY_SUSCEPTIBLE') return 'S';
  return null;
}
