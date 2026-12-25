import { describe, expect, it } from 'vitest';
import type { FieldSky } from '@/hooks/useFieldSky';
import { greenChange, skyVerdict, waterVerdict, weakSide } from '../skyVerdict';
import { quarterOf, toScreen, viewFor, type LngLat } from '../fieldView';
import { greenOf, paintGreen, readingOfColour } from '@/lib/greenPicture';
import { ndviToColor } from '@/lib/ndviScience';

const sky = (o: Record<string, unknown> = {}): FieldSky => ({
  cropActive: true, state: 'as_expected', latest: {}, sky: { evidence: 'high' }, stage: { state: 'within' }, neighbours: { state: 'with' },
  zone: { level: 'none', quarter: null, water: { level: 'none', quarter: null }, quarters: null },
  water: { irrigationNeeded: false, agreeing: 0, surfaceEvidencePx: 0 }, ...o,
} as unknown as FieldSky);
const weak = { level: 'watch', quarter: 'NW', water: { level: 'none', quarter: null }, quarters: null };

describe('what the page says first', () => {
  it('a weak side comes before "all is well", a field that is wrong as a whole comes before a weak side', () => {
    expect(skyVerdict(sky())).toBe('ok');
    expect(skyVerdict(sky({ zone: weak }))).toBe('corner');
    expect(skyVerdict(sky({ zone: weak, state: 'something_wrong', stage: { state: 'below' } }))).toBe('below');
    expect(skyVerdict(sky({ state: 'something_wrong' }))).toBe('behind');
  });
  it('sends nobody to a corner from a reading that is too weak, too old or older than the crop', () => {
    expect(weakSide(sky({ zone: weak, state: 'stage_unverified', sky: { evidence: 'insufficient' } }))).toBeNull();
    expect(weakSide(sky({ zone: weak, state: 'unclear' }))).toBeNull();
    expect(skyVerdict(sky({ zone: weak, state: 'stage_unverified', stage: { state: 'before_sowing' } }))).toBe('before_sowing');
    expect(skyVerdict(sky({ zone: weak, state: 'crop_on_hold', cropActive: false }))).toBe('paused');
  });
  it('says "small field" only when the pipeline gives that reason, never for a big field with an old, ungraded picture', () => {
    const none = { level: 'none', quarter: null, water: { level: 'none', quarter: null }, quarters: null };
    expect(skyVerdict(sky({ state: 'stage_unverified', sky: { evidence: 'insufficient' }, zone: { ...none, reason: 'field_too_small' } }))).toBe('too_small');
    expect(skyVerdict(sky({ state: 'stage_unverified', sky: { evidence: 'unrated' }, zone: { ...none, reason: null } }))).toBe('seen_only');
  });
  it('takes a side that differs only in moisture, and tells one pass from two', () => {
    expect(weakSide(sky({ zone: { ...weak, level: 'none', quarter: null, water: { level: 'check', quarter: 'SE' } } }))).toEqual({ quarter: 'SE', green: false, moist: true, repeated: true });
    expect(weakSide(sky({ zone: weak }))?.repeated).toBe(false);
  });
});

describe('water', () => {
  const w = (irrigationNeeded: boolean | null, agreeing = 0, surfaceEvidencePx = 0) => waterVerdict(sky({ water: { irrigationNeeded, agreeing, surfaceEvidencePx } }));
  it('a missing answer is never "enough water"', () => { expect(w(null)).toBe('not_worked_out'); expect(w(false)).toBe('ok'); });
  it('names the source of the sign', () => { expect(w(true, 1)).toBe('dry'); expect(w(true, 2)).toBe('dry_both'); expect(w(false, 1)).toBe('leaves_drier'); expect(w(false, 0, 3)).toBe('standing'); });
});

describe('before and now', () => {
  const day = (low: number | null, high: number | null) => ({ date: '', ndvi: 0.5, low, high });
  it('is "same" while the two intervals overlap', () => {
    expect(greenChange(day(0.5406, 0.5824), day(0.4516, 0.4746))).toBe('less');
    expect(greenChange(day(0.4516, 0.4746), day(0.46, 0.50))).toBe('same');
    expect(greenChange(day(0.30, 0.34), day(0.40, 0.44))).toBe('more');
    expect(greenChange(day(null, null), day(0.40, 0.44))).toBeNull();
  });
});

describe('the field on the map', () => {
  const ring: LngLat[] = [[74.1674047, 16.87432302], [74.16899101, 16.87430134], [74.16899929, 16.87450952], [74.16741623, 16.87455937]];
  const pad = { top: 52, right: 26, bottom: 36, left: 26 };
  it('fits inside the free room, for a strip and at whole zoom steps too', () => {
    for (const whole of [false, true]) {
      const v = viewFor(ring, 360, 230, pad, whole)!;
      const at = toScreen(v);
      for (const p of ring) { const s = at(p[0], p[1]); expect(s.x).toBeGreaterThanOrEqual(25.9); expect(s.x).toBeLessThanOrEqual(334.1); expect(s.y).toBeGreaterThanOrEqual(51.9); expect(s.y).toBeLessThanOrEqual(194.1); }
      if (whole) expect(Number.isInteger(v.zoom)).toBe(true);
    }
  });
  it('the flag stands in the named corner, inside the field', () => {
    const nw = quarterOf(ring, 'NW')!, se = quarterOf(ring, 'SE')!;
    expect(nw.centre[0]).toBeLessThan(se.centre[0]); expect(nw.centre[1]).toBeGreaterThan(se.centre[1]);
    expect(nw.centre[0]).toBeGreaterThan(74.1674); expect(nw.centre[1]).toBeLessThan(16.8746);
  });
  it('has no view without a boundary', () => { expect(viewFor([], 360, 230, pad)).toBeNull(); });
});

describe('green picture', () => {
  const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
  it('finds back the reading behind the pipeline\'s colour', () => {
    for (const v of [0.05, 0.12, 0.28, 0.32, 0.46, 0.58, 0.71, 0.88]) expect(readingOfColour(rgb(ndviToColor(v)))).toBeCloseTo(v, 1);
  });
  it('more green is always a darker shade, and pixels outside the field stay clear', () => {
    const light = (c: number[]) => c[0] + c[1] + c[2];
    const shades = [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => light(greenOf(v)));
    expect(shades.every((s, i) => i === 0 || s < shades[i - 1])).toBe(true);
    const px = new Uint8ClampedArray([...rgb(ndviToColor(0.3)), 255, 1, 2, 3, 0]);
    paintGreen(px, 'gradient');
    expect(px[3]).toBe(255); expect([...px.slice(4)]).toEqual([1, 2, 3, 0]); expect(px[1]).toBeGreaterThan(px[0]);
  });
});
