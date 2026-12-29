/**
 * PROVENANCE: verbatim copy of supabase/functions/weather/water-demand.ts, made 2026-12-28.
 * An Edge Function upload contains only its own folder plus _shared, so the crop
 * schedule cannot import a sibling function's file. The weather function stays the
 * source of truth: change it there and re-copy here.
 */
/**
 * Daily crop water demand from published equations only. Pure functions: no
 * database, no clock, no default agronomy value. Every constant below is a
 * printed FAO-56 equation constant, named with its equation number; every
 * crop value (Kc, p, root depth, crop height) is passed in by the caller from
 * the reference tables.
 *
 * FAO-56 = Allen, Pereira, Raes, Smith (1998), FAO Irrigation and Drainage
 * Paper 56.
 */

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Kc from an institute polynomial of t/T. Coefficients run from the highest power to the constant. */
export function kcFromEquation(coefficients: readonly number[], dayAfterPlanting: number, totalDays: number): number | null {
  if (!coefficients.length || !coefficients.every(finite) || !finite(dayAfterPlanting) || !finite(totalDays) || totalDays <= 0) return null;
  if (dayAfterPlanting < 0 || dayAfterPlanting > totalDays) return null; // outside the period the equation was fitted to
  const x = dayAfterPlanting / totalDays;
  let kc = 0;
  for (const c of coefficients) kc = kc * x + c;
  return kc > 0 ? kc : null; // a fitted curve can dip below zero near planting; that is not a Kc
}

export interface KcPeriod { unit: "week" | "day"; start: number; end: number; kc: number }

/** Kc from an institute table of periods. Week n covers days 7(n-1)+1 to 7n after planting. */
export function kcFromPeriods(periods: readonly KcPeriod[], dayAfterPlanting: number): number | null {
  if (!finite(dayAfterPlanting) || dayAfterPlanting < 0) return null;
  for (const p of periods) {
    const from = p.unit === "week" ? (p.start - 1) * 7 + 1 : p.start;
    const to = p.unit === "week" ? p.end * 7 : p.end;
    if (dayAfterPlanting >= from && dayAfterPlanting <= to) return finite(p.kc) && p.kc > 0 ? p.kc : null;
  }
  return null;
}

export interface KcStages { kcIni: number; kcMid: number; kcEnd: number; lIni: number; lDev: number; lMid: number; lLate: number }

/**
 * FAO-56 Kc curve (Fig. 34, Eq. 66): Kc ini through the initial stage, a
 * straight line up to Kc mid through development, Kc mid through mid-season,
 * a straight line down to Kc end through the late season.
 */
export function kcFromStages(s: KcStages, dayAfterPlanting: number): number | null {
  const v = [s.kcIni, s.kcMid, s.kcEnd, s.lIni, s.lDev, s.lMid, s.lLate];
  if (!v.every(finite) || !finite(dayAfterPlanting) || dayAfterPlanting < 0) return null;
  if (s.lIni <= 0 || s.lDev <= 0 || s.lMid <= 0 || s.lLate <= 0) return null;
  const d = dayAfterPlanting, a = s.lIni, b = a + s.lDev, c = b + s.lMid, e = c + s.lLate;
  if (d <= a) return s.kcIni;
  if (d <= b) return s.kcIni + ((d - a) / s.lDev) * (s.kcMid - s.kcIni);
  if (d <= c) return s.kcMid;
  if (d <= e) return s.kcMid + ((d - c) / s.lLate) * (s.kcEnd - s.kcMid);
  return null; // past the published season length
}

/**
 * FAO-56 Eq. 62: climate adjustment of a TABLE Kc mid (or Kc end when it is
 * 0.45 or more) for wind and minimum humidity that differ from the table's
 * standard climate (u2 = 2 m/s, RHmin = 45%). Valid ranges are those printed
 * with the equation; inputs outside them are held at the range edge.
 * Not for locally measured Kc, which already holds the local climate.
 */
export function kcClimateAdjusted(kcTable: number, u2Ms: number, rhMinPct: number, cropHeightM: number): number {
  const u2 = clamp(u2Ms, 1, 6), rh = clamp(rhMinPct, 20, 80), h = clamp(cropHeightM, 0.1, 10);
  return kcTable + (0.04 * (u2 - 2) - 0.004 * (rh - 45)) * Math.pow(h / 3, 0.3);
}

/**
 * FAO-56 Eq. 98 used for Kc (FAO-56 Ch. 9: "Equations 97 and 98 can be used to
 * determine Kc instead of Kcb. Then, Kc min ... can be set equal to Kc ini").
 * Lowers the Kc of a crop whose ground cover is less than a full canopy; it
 * never raises Kc above the curve value.
 *   Kc = Kc min + (Kc full − Kc min) · min[1, 2·fc, fc_eff^(1/(1+h))]
 */
export function kcForGroundCover(kcFull: number, kcMin: number, groundCover: number, cropHeightM: number, effectiveCover: number = groundCover): number {
  const fc = clamp(groundCover, 0, 1), fce = clamp(effectiveCover, 0.01, 1), h = Math.max(0, cropHeightM);
  if (kcFull <= kcMin) return kcFull;
  return kcMin + (kcFull - kcMin) * Math.min(1, 2 * fc, Math.pow(fce, 1 / (1 + h)));
}

/**
 * FAO-56 Ch. 8: p = p(Table 22) + 0.04·(5 − ETc), held to 0.1–0.8. On a
 * hot day with high ETc the crop tolerates less depletion before stress.
 */
export function depletionFractionForDay(pTable: number, etcMmDay: number): number {
  return clamp(pTable + 0.04 * (5 - etcMmDay), 0.1, 0.8);
}

/**
 * FAO-56 Eq. 84: water stress coefficient. 1 while depletion is within the
 * readily available water; falls linearly to 0 at the wilting point.
 */
export function waterStressKs(depletionMm: number, tawMm: number, p: number): number {
  if (!(tawMm > 0)) return 1;
  const raw = p * tawMm;
  if (depletionMm <= raw) return 1;
  return clamp((tawMm - depletionMm) / ((1 - p) * tawMm), 0, 1);
}

/**
 * FAO-56 Annex 8, Eq. 8-3: effective root depth on a day, growing in a straight
 * line from Zr min at planting to Zr max on the day the maximum depth is
 * reached ("the maximum effective root depth is reached by the beginning of
 * the midseason"). Zr max is the Table 22 value.
 */
export function rootDepthForDay(zrMinM: number, zrMaxM: number, dayAfterPlanting: number, dayOfMaxDepth: number): number | null {
  if (![zrMinM, zrMaxM, dayAfterPlanting, dayOfMaxDepth].every(finite)) return null;
  if (!(zrMaxM > 0) || !(zrMinM > 0) || dayAfterPlanting < 0 || !(dayOfMaxDepth > 0)) return null;
  if (zrMinM >= zrMaxM || dayAfterPlanting >= dayOfMaxDepth) return zrMaxM;
  return zrMinM + (zrMaxM - zrMinM) * (dayAfterPlanting / dayOfMaxDepth);
}
