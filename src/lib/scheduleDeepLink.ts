/** Links that open the Crop Schedule page on one land, optionally on one task or day. */
export type ScheduleTab = 'today' | 'week' | 'month' | 'all';
const TABS: ScheduleTab[] = ['today', 'week', 'month', 'all'];

export function scheduleLink(landId: string | null | undefined, target: { taskId?: string | null; date?: string | null; view?: ScheduleTab } = {}): string {
  if (!landId) return '/app/schedule';
  const params = new URLSearchParams({ landId });
  if (target.taskId) params.set('taskId', target.taskId);
  if (target.date) params.set('date', String(target.date).slice(0, 10));
  if (target.view) params.set('view', target.view);
  return `/app/schedule?${params.toString()}`;
}

export const parseScheduleTab = (value: string | null | undefined): ScheduleTab | null =>
  TABS.includes(value as ScheduleTab) ? (value as ScheduleTab) : null;

const dayNumber = (ymd: string) => { const [y, m, d] = ymd.slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d) / 86_400_000; };

/**
 * The narrowest schedule tab that lists a task dated `taskDate` (yyyy-MM-dd), given today's date.
 * Mirrors the tab filters of the schedule view: today, today..+7, today..+30, otherwise all.
 */
export function tabForTaskDate(taskDate: string, today: string): ScheduleTab {
  const diff = dayNumber(taskDate) - dayNumber(today);
  if (!Number.isFinite(diff)) return 'all';
  if (diff === 0) return 'today';
  if (diff > 0 && diff <= 7) return 'week';
  if (diff > 0 && diff <= 30) return 'month';
  return 'all';
}
