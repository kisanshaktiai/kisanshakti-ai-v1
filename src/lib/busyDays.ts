import type { Blackout, WorkingDay } from '@/services/providerWorkspaceService';

/** What one day is for the provider: past, busy, booked work, a day he does not work, or free. */
export type DayKind = 'past' | 'busy' | 'job' | 'off' | 'free';

const pad = (n: number) => String(n).padStart(2, '0');
/** The device's own calendar day as "YYYY-MM-DD". */
export const isoDay = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const addDays = (day: string, n: number) => {
  const date = new Date(`${day}T00:00:00`);
  date.setDate(date.getDate() + n);
  return isoDay(date);
};

/** The days of the calendar, whole weeks from the Monday of this week. */
export function calendarDays(today: string, weeks: number): string[] {
  const weekday = new Date(`${today}T00:00:00`).getDay();
  const monday = addDays(today, -((weekday + 6) % 7));
  return Array.from({ length: weeks * 7 }, (_, i) => addDays(monday, i));
}

export function dayKind(day: string, today: string, blackouts: Blackout[], hours: WorkingDay[], jobDays: ReadonlySet<string>): DayKind {
  if (day < today) return 'past';
  // Booked work is shown even inside a busy period: it is the one thing he must not forget.
  if (jobDays.has(day)) return 'job';
  const start = new Date(`${day}T00:00:00`).getTime();
  const end = new Date(`${addDays(day, 1)}T00:00:00`).getTime();
  if (blackouts.some((b) => new Date(b.from).getTime() < end && new Date(b.to).getTime() > start)) return 'busy';
  const rule = hours.find((h) => h.weekday === new Date(start).getDay());
  return hours.length > 0 && !rule?.is_working ? 'off' : 'free';
}

export interface DayRange { from: string; to: string; open: boolean }

/** First tap marks one day; a later day tapped next stretches the period to it; any other tap starts again. */
export function tapDay(range: DayRange | null, day: string): DayRange {
  if (range?.open && day > range.from) return { from: range.from, to: day, open: false };
  return { from: day, to: day, open: true };
}
