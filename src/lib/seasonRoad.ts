import type { StageStep } from '@/hooks/useFieldSky';
import { dayDiff } from '@/lib/stageLane';

/**
 * The season as a road: the greenness each stage should have (crop_stage_master bands, by the day of the season) and the
 * field's own readings since sowing. Only values from the table and the satellite; a crop whose stages have no bands gets
 * no road, only its own line.
 */
export interface RoadPoint { day: number; min: number; max: number }
export interface SeasonRoadData {
  /** last day drawn: the end of the next stage, or of the present one when it is the last */
  endDay: number; today: number;
  road: RoadPoint[];
  seen: Array<{ day: number; date: string; ndvi: number }>;
  /** where each stage starts, for the small plants under the road; `grown` is its place in the lane, 0..1 */
  stages: Array<{ id: string; day: number; grown: number; past: boolean }>;
}

export function buildSeasonRoad(input: {
  lane: StageStep[]; index: number | null; next: StageStep | null; startDate: string | null; transplantAfter: number | null;
  history: Array<{ date: string; ndvi: number }>; today: string;
}): SeasonRoadData | null {
  const { lane, index, startDate } = input;
  if (!startDate) return null;
  const today = dayDiff(input.today, startDate);
  if (today == null || today < 0) return null;
  // windows that count from transplanting are moved onto the same day line as sowing
  const shift = (s: StageStep) => (s.dasReference === 'transplanting' ? input.transplantAfter ?? 0 : 0);
  const from = (s: StageStep) => (s.dasMin == null ? null : s.dasMin + shift(s));
  const to = (s: StageStep) => (s.dasMax == null ? null : s.dasMax + shift(s));

  const cur = index != null ? lane[index] ?? null : null;
  const ends = [input.next && to(input.next), cur && to(cur)].filter((d): d is number => d != null && d > 0);
  const endDay = Math.max(today + 1, ends.length ? Math.max(...ends) : today + 1);

  const banded = lane.filter((s) => s.ndviMin != null && s.ndviMax != null && from(s) != null && to(s) != null && from(s)! < endDay)
    .map((s) => ({ a: Math.max(0, from(s)!), b: Math.min(endDay, to(s)!), min: s.ndviMin!, max: s.ndviMax! })).filter((s) => s.b > s.a)
    .sort((x, y) => x.a + x.b - (y.a + y.b));
  const road: RoadPoint[] = [];
  banded.forEach((s, i) => {
    const mid = (s.a + s.b) / 2;
    if (i === 0) road.push({ day: s.a, min: s.min, max: s.max });
    if (!road.length || mid > road[road.length - 1].day) road.push({ day: mid, min: s.min, max: s.max });
    if (i === banded.length - 1 && s.b > road[road.length - 1].day) road.push({ day: s.b, min: s.min, max: s.max });
  });

  const seen = input.history.map((h) => ({ day: dayDiff(h.date, startDate) ?? -1, date: h.date, ndvi: h.ndvi })).filter((h) => h.day >= 0)
    .sort((a, b) => a.day - b.day);
  const stages = lane.map((s, i) => ({ id: s.id, day: from(s), grown: lane.length > 1 ? i / (lane.length - 1) : 0, past: index != null && i <= index }))
    .filter((s): s is { id: string; day: number; grown: number; past: boolean } => s.day != null && s.day >= 0 && s.day < endDay);
  return { endDay, today, road: road.length > 1 ? road : [], seen, stages };
}
