import { describe, expect, it } from 'vitest';
import { isBeforeCrop, orderLane, stageOnPassDay, type LaneRow } from '../stageLane';

const row = (id: string, min: number, max: number, idx: number | null, band: [number, number] | null = null, ref = 'sowing'): LaneRow =>
  ({ id, das_min: min, das_max: max, phenology_index: idx, das_reference: ref, expected_ndvi_min: band?.[0] ?? null, expected_ndvi_max: band?.[1] ?? null });
const ids = (rows: LaneRow[]) => rows.map((r) => r.id);

// rows as crop_stage_master holds them on 2026-12-25
const wheat = [row('sowing', 0, 7, 0), row('germination', 0, 9, 1, [0.08, 0.18]), row('seedling', 10, 17, 2, [0.15, 0.3]), row('cri', 18, 24, 3, [0.22, 0.4]), row('cri_stage', 18, 25, 3),
  row('tillering', 25, 49, 4, [0.35, 0.62]), row('jointing', 50, 69, 5, [0.55, 0.8]), row('land_preparation', -180, -15, null), row('pre_sowing', -30, 0, null)];
const dates = { sowing: '2026-11-30', transplant: null };

describe('orderLane', () => {
  it('leaves out the rows that end before the crop starts', () => {
    expect(ids(orderLane(wheat, 'tillering'))).toEqual(['sowing', 'germination', 'seedling', 'cri', 'cri_stage', 'tillering', 'jointing']);
  });
  it('keeps the current stage even when it is one of those rows', () => {
    expect(ids(orderLane(wheat, 'pre_sowing'))).toContain('pre_sowing');
    expect(isBeforeCrop(row('x', -15, 0, null))).toBe(true);
  });
  it('puts a real stage without an order number where its days are, not after harvest (soybean and groundnut sowing, ratoon cane)', () => {
    expect(ids(orderLane([row('emergence', 3, 10, 1), row('harvest', 100, 110, 8), row('sowing', 0, 2, null)], 'emergence'))).toEqual(['sowing', 'emergence', 'harvest']);
    const ratoon = [row('initiation', 0, 30, 1, null, 'ratoon_initiation'), row('tillering', 31, 90, 2, null, 'ratoon_initiation'), row('grand_growth', 91, 250, null, null, 'ratoon_initiation'), row('harvest', 330, 365, null, null, 'ratoon_initiation')];
    expect(ids(orderLane(ratoon, 'tillering'))).toEqual(['initiation', 'tillering', 'grand_growth', 'harvest']);
  });
  it('keeps nursery days before field days when a lane counts from both', () => {
    const cane = [row('establishment', 0, 44, null, null, 'transplanting'), row('nursery', 0, 35, null, null, 'nursery_sowing'), row('transplanting', 30, 35, null, null, 'nursery_sowing'), row('tillering', 45, 135, null, null, 'transplanting')];
    expect(ids(orderLane(cane, 'tillering'))).toEqual(['nursery', 'transplanting', 'establishment', 'tillering']);
  });
});

describe('stageOnPassDay', () => {
  const lane = orderLane(wheat, 'tillering');
  const now = lane.find((r) => r.id === 'tillering')!;
  it('compares a picture of day 21 with the stage of day 21, not with the stage of today (day 25)', () => {
    expect(stageOnPassDay(now, lane, '2026-12-21', '2026-12-25', dates)).toMatchObject({ kind: 'earlier', row: { id: 'cri' } });
  });
  it('uses the current stage when the picture is from inside it', () => {
    expect(stageOnPassDay(now, lane, '2026-12-25', '2026-12-26', dates)).toMatchObject({ kind: 'current', row: { id: 'tillering' } });
  });
  it('gives no comparison for a picture taken before sowing', () => {
    expect(stageOnPassDay(now, lane, '2026-11-29', '2026-12-25', dates).kind).toBe('before_crop');
  });
  it('keeps the engine\'s stage when the engine has the crop ahead of the calendar', () => {
    expect(stageOnPassDay(now, lane, '2026-12-20', '2026-12-22', dates)).toMatchObject({ kind: 'current', row: { id: 'tillering' } });
  });
  it('counts a transplanted crop from transplanting (brinjal sown 7 Nov, transplanted 2 Dec)', () => {
    const veg = [row('nursery', 0, 30, 1, null, 'nursery_sowing'), row('establishment', 0, 6, 2, null, 'transplanting'), row('vegetative', 7, 34, 3, null, 'transplanting')];
    const d = { sowing: '2026-11-07', transplant: '2026-12-02' };
    expect(stageOnPassDay(veg[2], veg, '2026-12-24', '2026-12-25', d)).toMatchObject({ kind: 'current', row: { id: 'vegetative' } });
    expect(stageOnPassDay(veg[2], veg, '2026-12-05', '2026-12-25', d)).toMatchObject({ kind: 'earlier', row: { id: 'establishment' } });
    expect(stageOnPassDay(veg[2], veg, '2026-11-20', '2026-12-25', d)).toMatchObject({ kind: 'earlier', row: { id: 'nursery' } });
  });
  it('says nothing when the table has no stage for that day', () => {
    expect(stageOnPassDay(now, [now], '2026-12-10', '2026-12-25', dates)).toEqual({ kind: 'earlier', row: null });
  });
});
