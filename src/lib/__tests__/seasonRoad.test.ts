import { describe, expect, it } from 'vitest';
import { buildSeasonRoad } from '../seasonRoad';
import type { StageStep } from '@/hooks/useFieldSky';

const step = (id: string, dasMin: number, dasMax: number, band: [number, number] | null, dasReference = 'sowing'): StageStep =>
  ({ id, code: id, name: id, dasMin, dasMax, heightCm: null, leaves: null, ndviMin: band?.[0] ?? null, ndviMax: band?.[1] ?? null, nodeType: null, moistureCritical: false, heatCritical: false, dasReference, place: null });
const lane = [step('germination', 0, 9, [0.08, 0.18]), step('seedling', 10, 17, [0.15, 0.3]), step('cri', 18, 24, [0.22, 0.4]), step('tillering', 25, 49, [0.35, 0.62]), step('jointing', 50, 69, [0.55, 0.8]), step('booting', 70, 84, [0.65, 0.88])];
const history = [{ date: '2026-12-24', ndvi: 0.393 }, { date: '2026-12-21', ndvi: 0.463 }, { date: '2026-11-29', ndvi: 0.482 }];

describe('buildSeasonRoad', () => {
  const r = buildSeasonRoad({ lane, index: 3, next: lane[4], startDate: '2026-11-30', transplantAfter: null, history, today: '2026-12-25' })!;
  it('runs from sowing to the end of the next stage, in the table\'s own bands', () => {
    expect(r.endDay).toBe(69); expect(r.today).toBe(25);
    expect(r.road[0]).toEqual({ day: 0, min: 0.08, max: 0.18 });
    expect(r.road[r.road.length - 1]).toEqual({ day: 69, min: 0.55, max: 0.8 });
    expect(r.road.every((p, i) => i === 0 || p.day > r.road[i - 1].day)).toBe(true);
  });
  it('shows only this crop\'s readings, oldest first', () => { expect(r.seen.map((s) => s.day)).toEqual([21, 24]); });
  it('marks the stages the crop has reached', () => { expect(r.stages.filter((s) => s.past).map((s) => s.id)).toEqual(['germination', 'seedling', 'cri', 'tillering']); });
  it('gives no road when the table has no bands, and keeps the field\'s own line', () => {
    const bare = buildSeasonRoad({ lane: lane.map((s) => ({ ...s, ndviMin: null, ndviMax: null })), index: 3, next: null, startDate: '2026-11-30', transplantAfter: null, history, today: '2026-12-25' })!;
    expect(bare.road).toEqual([]); expect(bare.seen).toHaveLength(2); expect(bare.endDay).toBe(49);
  });
  it('moves transplanting days onto the sowing day line', () => {
    const t = [step('nursery', 0, 25, null, 'nursery_sowing'), step('vegetative', 7, 34, [0.3, 0.5], 'transplanting')];
    const v = buildSeasonRoad({ lane: t, index: 1, next: null, startDate: '2026-11-07', transplantAfter: 25, history: [], today: '2026-12-25' })!;
    expect(v.endDay).toBe(59); expect(v.road[0].day).toBe(32);
  });
  it('has nothing to draw without a sowing date', () => { expect(buildSeasonRoad({ lane, index: 3, next: null, startDate: null, transplantAfter: null, history, today: '2026-12-25' })).toBeNull(); });
});
