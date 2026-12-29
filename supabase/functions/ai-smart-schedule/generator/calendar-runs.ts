// ai-smart-schedule/generator/calendar-runs.ts — parts of a crop stage that fall in given calendar months (pure).
//
// 2026-12-29 — Two things in a source follow the calendar and not the crop's age: the days between two irrigations
// (summer, monsoon, winter) and work tied to an insect's own season (egg cards from July to October). A stage of a
// long crop runs through several of these. One water card stood for eight months and printed three intervals, and the
// farmer had to pick the right one himself. The months come from the database; no crop or season is typed here.
import type { IrrigationSeason } from "../db/rule-schedule-settings.ts";

const DAY = 86_400_000;
export interface DayRun { from: number; to: number }
export interface SeasonRun extends DayRun { season: IrrigationSeason }

const startOf = (sowingDate: string | null | undefined): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(sowingDate ?? ""));
  if (!m) return null;
  const at = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(at) ? null : at;
};

/** Runs of days, inside [from, to] after sowing, whose date falls in one of the months. Runs shorter than minDays are left out. */
export function runsInMonths(sowingDate: string | null | undefined, from: number, to: number, months: readonly number[], minDays = 1): DayRun[] {
  const start = startOf(sowingDate);
  if (start == null || !(to >= from)) return [];
  const wanted = new Set(months), out: DayRun[] = [];
  for (let d = from; d <= to; d++) {
    if (!wanted.has(new Date(start + d * DAY).getUTCMonth() + 1)) continue;
    const last = out[out.length - 1];
    if (last && last.to === d - 1) last.to = d; else out.push({ from: d, to: d });
  }
  return out.filter((r) => r.to - r.from + 1 >= minDays);
}

/**
 * The window cut into its seasons of the year, in order and without gaps. A piece too short to hold one irrigation
 * turn joins the piece before it (or after it, when it is the first). Empty when a day belongs to no season or no
 * date is known: the card then stays as it is.
 */
export function seasonRuns(sowingDate: string | null | undefined, from: number, to: number, seasons: readonly IrrigationSeason[]): SeasonRun[] {
  const start = startOf(sowingDate);
  if (start == null || !(to >= from) || !seasons.length) return [];
  const out: SeasonRun[] = [];
  for (let d = from; d <= to; d++) {
    const month = new Date(start + d * DAY).getUTCMonth() + 1;
    const season = seasons.find((s) => s.months.includes(month));
    if (!season) return [];
    const last = out[out.length - 1];
    if (last && last.season === season) last.to = d; else out.push({ from: d, to: d, season });
  }
  for (let i = 0; out.length > 1 && i < out.length;) {
    if (out[i].to - out[i].from + 1 >= out[i].season.minDays) { i++; continue; }
    if (i > 0) out[i - 1].to = out[i].to; else out[1].from = out[0].from;
    out.splice(i, 1);
    if (i > 0 && i < out.length && out[i].season === out[i - 1].season) { out[i - 1].to = out[i].to; out.splice(i, 1); }
  }
  return out;
}
