import { dayDiff } from '@/lib/stageLane';

/**
 * One field's year, its work and its diary, for the land page. Pure functions over rows the app already loads: the active
 * schedule and its tasks, the land row, the satellite's newest pass and the photo checks. No agronomy is decided here.
 */
export interface TaskLite { id: string; task_name: string | null; task_type: string | null; status: string | null; task_date: string; priority?: string | null; completed_at?: string | null }

const ymd = (v: string | null | undefined): string | null => (v && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const isHarvest = (t: TaskLite) => t.task_type === 'harvest';

/** When this crop is due to be harvested: the schedule's own date first, else its last harvest task. A date before sowing is not used. */
export function harvestDateOf(expected: string | null | undefined, tasks: TaskLite[], sowing: string | null): string | null {
  const after = (d: string | null) => (d && (!sowing || d > sowing) ? d : null);
  return after(ymd(expected)) ?? after(tasks.filter(isHarvest).map((t) => ymd(t.task_date)).filter((d): d is string => !!d).sort().pop() ?? null);
}

/** The crop before this one. A harvest date after the present crop was sown contradicts it and is left out. */
export function previousCropOf(land: { previous_crop?: string | null; previous_crop_id?: string | null; last_crop?: string | null; last_harvest_date?: string | null }, sowing: string | null, today: string): { name: string | null; cropId: string | null; harvested: string } | null {
  const harvested = ymd(land.last_harvest_date);
  if (!harvested || harvested > today || (sowing && harvested > sowing)) return null;
  return { name: land.previous_crop || land.last_crop || null, cropId: land.previous_crop ? land.previous_crop_id ?? null : null, harvested };
}

export interface FieldYear {
  /** first day of each of the 12 months drawn, clockwise from the top */
  months: string[];
  todayAt: number;
  /** degrees; `due` is where the harvest stands, null when no date is known */
  crop: { from: number; to: number; due: number | null; late: boolean } | null;
  previousEnd: number | null;
}

const monthIndex = (d: string) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1;
const monthStart = (i: number) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`;
const daysIn = (i: number) => new Date(Date.UTC(Math.floor(i / 12), (i % 12) + 1, 0)).getUTCDate();

/**
 * Twelve months as a circle, 30 degrees each. The circle ends with the harvest month when that is less than a year away,
 * otherwise with this month, so today and (when it fits) the crop before are always on it.
 */
export function buildFieldYear(input: { today: string; sowing: string | null; harvest: string | null; previousHarvest: string | null }): FieldYear {
  const { today, sowing, harvest, previousHarvest } = input;
  const now = monthIndex(today);
  const last = harvest && harvest > today && monthIndex(harvest) - now <= 11 ? monthIndex(harvest) : now;
  const first = last - 11;
  const at = (d: string): number => { const m = monthIndex(d); return (m - first) * 30 + ((Number(d.slice(8, 10)) - 1) / daysIn(m)) * 30; };
  const inside = (a: number) => Math.min(360, Math.max(0, a));
  const todayAt = at(today);
  const sown = sowing && sowing <= today ? sowing : null;
  return {
    months: Array.from({ length: 12 }, (_, i) => monthStart(first + i)),
    todayAt,
    crop: sown ? { from: inside(at(sown)), to: todayAt, due: harvest && at(harvest) >= 0 && at(harvest) <= 360 ? at(harvest) : null, late: !!harvest && harvest < today } : null,
    previousEnd: previousHarvest && at(previousHarvest) >= 0 ? at(previousHarvest) : null,
  };
}

const RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
const byImportance = (a: TaskLite, b: TaskLite) => (RANK[String(a.priority ?? '').toLowerCase()] ?? 2) - (RANK[String(b.priority ?? '').toLowerCase()] ?? 2);
/** how far back an unfinished job is still offered as the job to do; older ones stay in the full schedule */
const RECENT_DAYS = 7;

/** The one job to show: due today, else the newest unfinished one of the last week, else nothing; and the next one coming. */
export function jobOf(tasks: TaskLite[], today: string): { job: TaskLite | null; daysLate: number; next: TaskLite | null } {
  const open = tasks.filter((t) => t.status !== 'completed' && ymd(t.task_date)).map((t) => ({ t, late: dayDiff(today, t.task_date) ?? 0 }));
  const due = open.filter((x) => x.late >= 0 && x.late <= RECENT_DAYS).sort((a, b) => a.late - b.late || byImportance(a.t, b.t));
  const next = open.filter((x) => x.late < 0).sort((a, b) => b.late - a.late || byImportance(a.t, b.t));
  return { job: due[0]?.t ?? null, daysLate: due[0]?.late ?? 0, next: next[0]?.t ?? null };
}

export type DiaryKind = 'harvest_due' | 'task_next' | 'now' | 'task_done' | 'photo' | 'satellite' | 'transplanted' | 'sown' | 'harvested' | 'added';
export interface DiaryItem { key: string; kind: DiaryKind; date: string; text?: string | null; taskType?: string | null }

/** The field's story, newest on top: what is coming, today, and what has happened. Only things with a date in the data. */
export function buildDiary(input: {
  today: string; hasCrop: boolean; sowing: string | null; transplant: string | null; harvest: string | null;
  previous: { name: string | null; harvested: string } | null; tasks: TaskLite[]; next: TaskLite | null;
  satellite: string | null; photos: string[]; added: string | null;
}): { ahead: DiaryItem[]; now: DiaryItem; past: DiaryItem[] } {
  const { today, tasks, next } = input;
  const ahead: DiaryItem[] = [];
  if (input.hasCrop && input.harvest && input.harvest > today) ahead.push({ key: 'due', kind: 'harvest_due', date: input.harvest });
  if (next && !isHarvest(next)) ahead.push({ key: next.id, kind: 'task_next', date: next.task_date.slice(0, 10), text: next.task_name, taskType: next.task_type });
  const past: DiaryItem[] = [];
  const add = (key: string, kind: DiaryKind, date: string | null, extra: Partial<DiaryItem> = {}) => { if (date && date <= today) past.push({ key, kind, date, ...extra }); };
  for (const t of tasks) if (t.status === 'completed') add(t.id, 'task_done', ymd(t.completed_at) ?? ymd(t.task_date), { text: t.task_name, taskType: t.task_type });
  for (const d of new Set(input.photos.map(ymd))) add(`photo-${d}`, 'photo', d);
  add('satellite', 'satellite', ymd(input.satellite));
  if (input.hasCrop) { add('transplanted', 'transplanted', ymd(input.transplant)); add('sown', 'sown', ymd(input.sowing)); }
  if (input.previous) add('harvested', 'harvested', input.previous.harvested, { text: input.previous.name });
  add('added', 'added', ymd(input.added));
  past.sort((a, b) => b.date.localeCompare(a.date));
  return { ahead: ahead.sort((a, b) => b.date.localeCompare(a.date)), now: { key: 'now', kind: 'now', date: today }, past };
}
