/**
 * generator/sowing-window.ts
 * Pure classification of a crop's sowing date against the published sowing windows
 * (crop_sowing_window). No DB, no Deno: unit-testable anywhere.
 *
 * CHANGE LOG
 * 2026-12-20 — FIRST VERSION. A state recommendation changes with the sowing time: a late-sown
 * crop has its own dose and seed rate, and a crop sown after the last window is outside the
 * recommendation altogether. The generator did not know where a sowing date falls.
 *  - The date is compared, by month and day, with the approved windows of the crop for the
 *    cultivation method, the land's state (a national row is used only when the state has none)
 *    and the land's water regime (a row written for "any" regime fits every land).
 *  - A transplanted crop is classed on its transplanting date when it is known and the crop has
 *    transplanting windows; otherwise on its sowing date.
 *  - Inside a window: the season and the class of that window are returned.
 *  - Outside every window: the date is not inside any class. How many days it lies after the
 *    nearest window end and before the nearest window start is reported.
 *  - Sown AFTER the last published window (nearer to a window that has ended than to one that is
 *    still to open): the crop is managed as late sown. effectiveClass is "late" and
 *    beyondLastWindow is true, so the schedule can say that the sowing is outside the
 *    recommendation. Sown BEFORE a window opens: no class is inferred.
 *  - Outside every window, the season returned is that of the NEARER window (the one that ended
 *    fewer days ago, or the one that opens in fewer days). A crop with several planting seasons
 *    planted a few days before a season opens belongs to that season, not to the one before it.
 *  - Windows that contain the date but disagree on season or class: nothing is assigned.
 * Nothing here is crop-specific.
 */

export interface SowingWindowRow {
  id?: string | null;
  cultivation_method?: string | null;
  region_code?: string | null;
  /** The agricultural university that published the window; null when written for the whole region. */
  university_code?: string | null;
  season?: string | null;
  window_class?: string | null;
  water_regime?: string | null;
  window_event?: string | null;
  start_month?: number | null;
  start_day?: number | null;
  end_month?: number | null;
  end_day?: number | null;
}

export interface SowingWindowContext {
  regionCode: string | null;
  /** The agricultural university responsible for the land's district, or null when not known. */
  universityCode?: string | null;
  /** The schedule's cultivation method and its stage-clock method. */
  methodCodes: string[];
  /** "irrigated" | "rainfed" | null (not known). */
  waterRegime: string | null;
  /** ISO date (YYYY-MM-DD) of sowing; for a nursery crop, of nursery sowing. */
  sowingDate: string | null;
  /** ISO date of transplanting, when known. */
  transplantDate: string | null;
}

export type SowingWindowStatus = "inside" | "outside" | "ambiguous" | "no_window_data" | "no_date";

export interface SowingWindowResult {
  status: SowingWindowStatus;
  season: string | null;
  /** "early" | "timely" | "late" — only when the date lies inside a window. */
  windowClass: string | null;
  /** The class the crop is managed under: windowClass, or "late" when sown after the last window. */
  effectiveClass: string | null;
  /** True when the crop was sown after the last published window ended. */
  beyondLastWindow: boolean;
  /** The event the date was compared on ("sowing", "transplanting", ...). */
  event: string | null;
  row: SowingWindowRow | null;
  /** Outside only: the nearest window that ended before the date, and by how many days. */
  after: { season: string | null; windowClass: string | null; days: number } | null;
  /** Outside only: the nearest window that starts after the date, and in how many days. */
  before: { season: string | null; windowClass: string | null; days: number } | null;
  gaps: string[];
}

import { universityTier } from "../db/university-scope.ts";

const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
const DAY_MS = 86_400_000;

function parseIsoDate(value: string | null): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? ""));
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(d.getTime()) ? null : d;
}

function validRow(r: SowingWindowRow): boolean {
  return [r.start_month, r.start_day, r.end_month, r.end_day].every((v) => Number.isInteger(Number(v)) && Number(v) > 0);
}

/** Month-day as one comparable number; a window may run across the new year. */
const md = (month: number, day: number) => month * 100 + day;
function contains(r: SowingWindowRow, date: Date): boolean {
  const x = md(date.getUTCMonth() + 1, date.getUTCDate());
  const start = md(Number(r.start_month), Number(r.start_day));
  const end = md(Number(r.end_month), Number(r.end_day));
  return start <= end ? x >= start && x <= end : x >= start || x <= end;
}

/** Days from the latest occurrence of month/day on or before `date` to `date`. */
function daysSince(month: number, day: number, date: Date): number {
  let at = Date.UTC(date.getUTCFullYear(), month - 1, day);
  if (at > date.getTime()) at = Date.UTC(date.getUTCFullYear() - 1, month - 1, day);
  return Math.round((date.getTime() - at) / DAY_MS);
}
/** Days from `date` to the next occurrence of month/day on or after it. */
function daysUntil(month: number, day: number, date: Date): number {
  let at = Date.UTC(date.getUTCFullYear(), month - 1, day);
  if (at < date.getTime()) at = Date.UTC(date.getUTCFullYear() + 1, month - 1, day);
  return Math.round((at - date.getTime()) / DAY_MS);
}

const empty = (status: SowingWindowStatus, gaps: string[], event: string | null = null): SowingWindowResult =>
  ({ status, season: null, windowClass: null, effectiveClass: null, beyondLastWindow: false, event, row: null, after: null, before: null, gaps });

export function classifySowingWindow(rows: SowingWindowRow[], ctx: SowingWindowContext): SowingWindowResult {
  const methods = new Set(ctx.methodCodes.map(norm).filter(Boolean));
  const region = norm(ctx.regionCode);
  const regime = norm(ctx.waterRegime);

  let scoped = rows.filter(validRow).filter((r) => methods.has(norm(r.cultivation_method)));
  // The land's own state when it has windows; a national row (no region) only otherwise.
  const stateRows = region ? scoped.filter((r) => norm(r.region_code) === region) : [];
  scoped = stateRows.length ? stateRows : scoped.filter((r) => !norm(r.region_code));
  // A window written for one water regime does not describe a land of the other.
  if (regime) scoped = scoped.filter((r) => !norm(r.water_regime) || norm(r.water_regime) === "any" || norm(r.water_regime) === regime);
  // 2026-12-24: when the land's own agricultural university has windows that fit, the windows of
  // another university of the same state are set aside (one university's set of windows is used
  // whole). Without any of its own, every window of the state is used, as before.
  if (scoped.some((r) => universityTier(r, ctx.universityCode) === "own")) scoped = scoped.filter((r) => universityTier(r, ctx.universityCode) !== "other");
  if (!scoped.length) return empty("no_window_data", ["sowing_window_no_published_window"]);

  // Transplanting date when it is known and the crop has transplanting windows; else the sowing date.
  const transplantRows = scoped.filter((r) => norm(r.window_event) === "transplanting");
  const transplantDate = parseIsoDate(ctx.transplantDate);
  const useTransplant = !!transplantDate && transplantRows.length > 0;
  const eventRows = useTransplant ? transplantRows : scoped.filter((r) => norm(r.window_event) !== "transplanting");
  const date = useTransplant ? transplantDate : parseIsoDate(ctx.sowingDate);
  const event = useTransplant ? "transplanting" : norm(eventRows[0]?.window_event) || null;
  if (!eventRows.length) return empty("no_window_data", ["sowing_window_no_published_window"]);
  if (!date) return empty("no_date", ["sowing_window_date_missing"], event);

  const inside = eventRows.filter((r) => contains(r, date));
  if (inside.length) {
    // A row written for the land's own regime is more specific than an "any" row.
    const specific = regime ? inside.filter((r) => norm(r.water_regime) === regime) : [];
    const pool = specific.length ? specific : inside;
    const key = (r: SowingWindowRow) => `${norm(r.season)}|${norm(r.window_class)}`;
    if (new Set(pool.map(key)).size > 1)
      return empty("ambiguous", [`sowing_window_ambiguous:${[...new Set(pool.map(key))].sort().join(",")}`], event);
    const row = pool[0];
    const cls = norm(row.window_class) || null;
    return { status: "inside", season: norm(row.season) || null, windowClass: cls, effectiveClass: cls, beyondLastWindow: false, event, row, after: null, before: null, gaps: [] };
  }

  const nearestAfter = [...eventRows]
    .map((r) => ({ r, days: daysSince(Number(r.end_month), Number(r.end_day), date) }))
    .sort((a, b) => a.days - b.days)[0];
  const nearestBefore = [...eventRows]
    .map((r) => ({ r, days: daysUntil(Number(r.start_month), Number(r.start_day), date) }))
    .sort((a, b) => a.days - b.days)[0];
  const after = { season: norm(nearestAfter.r.season) || null, windowClass: norm(nearestAfter.r.window_class) || null, days: nearestAfter.days };
  const before = { season: norm(nearestBefore.r.season) || null, windowClass: norm(nearestBefore.r.window_class) || null, days: nearestBefore.days };
  const gaps = [`sowing_date_outside_published_window:${after.days}_days_after_${after.season}_${after.windowClass}:${before.days}_days_before_${before.season}_${before.windowClass}`];
  // Nearer to a window that has ended than to one still to open: sown after the last window.
  const beyondLastWindow = after.days < before.days;
  if (beyondLastWindow) gaps.push(`sowing_after_last_published_window_managed_as_late:${after.days}_days_after_${after.season}_${after.windowClass}`);
  return {
    status: "outside", season: beyondLastWindow ? after.season : before.season, windowClass: null,
    effectiveClass: beyondLastWindow ? "late" : null, beyondLastWindow, event, row: null, after, before, gaps,
  };
}
