import { describe, expect, it } from 'vitest';
import { fieldLook, ripenessOf, shortfallOf, toneOf } from './fieldLook';

const step = (ndviMin: number | null, ndviMax: number | null) => ({ ndviMin, ndviMax }) as never;
const lane = [step(0.1, 0.2), step(0.4, 0.6), step(0.6, 0.9), step(0.3, 0.5), step(0.15, 0.35)];
const sky = (over: Record<string, unknown> = {}) => ({
  cropActive: true, state: 'as_expected',
  stage: { ladder: lane, index: 2, expectedMin: 0.6, expectedMax: 0.9, reading: { value: 0.7, low: null, high: null, date: '2026-12-14' } },
  zone: { level: 'none', quarter: null, pattern: null, reason: null, water: { level: 'none', quarter: null }, quarters: null },
  ...over,
}) as never;

describe('fieldLook', () => {
  it('is not ripe before or at the greenest stage, and ripens after it by the stage table', () => {
    expect(ripenessOf(lane, 0)).toBe(0);
    expect(ripenessOf(lane, 2)).toBe(0);
    expect(ripenessOf(lane, 3)).toBeCloseTo(1 - 0.4 / 0.75, 5);
    expect(ripenessOf(lane, 4)).toBeGreaterThan(ripenessOf(lane, 3));
    expect(ripenessOf(lane, null)).toBe(0);
  });
  it('has no shortfall at or above the stage minimum, or without a band', () => {
    expect(shortfallOf(0.6, 0.6)).toBe(0);
    expect(shortfallOf(0.8, 0.6)).toBe(0);
    expect(shortfallOf(0.5, null)).toBe(0);
    expect(shortfallOf(0.3, 0.6)).toBe(1);
    expect(shortfallOf(0.45, 0.6)).toBeCloseTo(0.5, 5);
  });
  it('keeps plain crop green for a healthy area and brings in soil colour only for a large shortfall', () => {
    expect(toneOf(0, 0)).toContain('0%');
    expect(toneOf(0, 0.4)).not.toContain('--tertiary');
    expect(toneOf(0, 0.9)).toContain('--tertiary');
  });
  it('draws nothing from the satellite without a fresh graded reading or a crop', () => {
    expect(fieldLook(sky({ state: 'unclear' }))).toBeNull();
    expect(fieldLook(sky({ state: 'stage_unverified' }))).toBeNull();
    expect(fieldLook(sky({ cropActive: false }))).toBeNull();
  });
  it('colours each quarter from its own reading', () => {
    const look = fieldLook(sky({ zone: { level: 'watch', quarter: 'NE', pattern: null, reason: null, water: { level: 'none', quarter: null },
      quarters: { NE: { ndvi: 0.4, ndmi: null }, NW: { ndvi: 0.7, ndmi: null }, SE: { ndvi: 0.7, ndmi: null }, SW: { ndvi: 0.72, ndmi: null } } } }));
    expect(look?.quarters?.NW).toBe(look?.quarters?.SE);
    expect(look?.quarters?.NE).not.toBe(look?.quarters?.NW);
  });
  it('keeps one colour when the pipeline found no real difference between the quarters', () => {
    const look = fieldLook(sky({ zone: { level: 'none', quarter: null, pattern: null, reason: 'evidence_below_medium', water: { level: 'none', quarter: null },
      quarters: { NE: { ndvi: 0.4, ndmi: null }, NW: { ndvi: 0.7, ndmi: null }, SE: { ndvi: 0.7, ndmi: null }, SW: { ndvi: 0.72, ndmi: null } } } }));
    expect(look?.quarters).toBeNull();
    expect(look?.whole).toBeTruthy();
  });
});
