/**
 * ET0 of a forecast day — Hargreaves (ET0_HARGREAVES, FAO-56 Eq.52; Ra by FAO-56 Eq.21).
 *
 * The same two formulas as supabase/functions/weather/agricultural-calculations.ts
 * (calculateExtraterrestrialRadiation, calculateET0Hargreaves), kept here the way
 * water-events.ts and sci-methods.ts are: the evaluator does not import another
 * function's folder. A forecast day has only Tmax and Tmin, so Hargreaves is the
 * method the weather pipeline itself falls back to.
 *
 * The two coefficients are NOT written here: they come from the approved
 * sci_method_registry row ET0_HARGREAVES. Without that row the answer is null.
 *
 * Pure: no database, no clock.
 *
 * CREATED: 2027-01-02
 */

/** Extraterrestrial radiation Ra (MJ/m²/day) — FAO-56 Eq.21. */
export function extraterrestrialRadiation(latitude: number, dayOfYear: number): number {
  const latRad = latitude * Math.PI / 180;
  const dr = 1 + 0.033 * Math.cos(2 * Math.PI * dayOfYear / 365);
  const delta = 0.409 * Math.sin(2 * Math.PI * dayOfYear / 365 - 1.39);
  const ws = Math.acos(-Math.tan(latRad) * Math.tan(delta));
  const Gsc = 0.0820;
  const Ra = (24 * 60 / Math.PI) * Gsc * dr * (
    ws * Math.sin(latRad) * Math.sin(delta) +
    Math.cos(latRad) * Math.cos(delta) * Math.sin(ws)
  );
  return Math.max(0, Ra);
}

/** Day of the year (1-366) of an ISO date (YYYY-MM-DD). */
export function dayOfYear(isoDate: string): number | null {
  const d = new Date(`${String(isoDate).slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(d.getTime())) return null;
  const start = Date.UTC(d.getUTCFullYear(), 0, 0);
  return Math.floor((d.getTime() - start) / 86400000);
}

/**
 * ET0 (mm/day) of one day from its Tmax and Tmin. `params` is the approved
 * ET0_HARGREAVES row's params ({ k, t_offset }); null or incomplete → null.
 */
export function et0HargreavesForDay(
  tmax: number | null,
  tmin: number | null,
  latitude: number | null,
  isoDate: string,
  // deno-lint-ignore no-explicit-any
  params: Record<string, any> | null,
): number | null {
  const k = Number(params?.k);
  const tOffset = Number(params?.t_offset);
  const doy = dayOfYear(isoDate);
  if (!Number.isFinite(k) || !Number.isFinite(tOffset) || doy === null) return null;
  if (tmax === null || tmin === null || latitude === null) return null;
  if (![tmax, tmin, latitude].every((v) => Number.isFinite(v))) return null;
  const tempMean = (tmax + tmin) / 2;
  const tempRange = Math.max(0, tmax - tmin);
  const raMm = extraterrestrialRadiation(latitude, doy) / 2.45;
  const et0 = k * raMm * Math.sqrt(tempRange) * (tempMean + tOffset);
  return Math.round(Math.max(0, et0) * 10) / 10;
}
