import { describe, expect, it } from 'vitest';
import { fieldLook } from './fieldLook';
import { ndviToColor } from '@/lib/ndviScience';

const quarters = { NE: { ndvi: 0.4, ndmi: null }, NW: { ndvi: 0.7, ndmi: null }, SE: { ndvi: 0.7, ndmi: null }, SW: { ndvi: 0.72, ndmi: null } };
const sky = (over: Record<string, unknown> = {}) => ({
  cropActive: true,
  sky: { state: 'clear', evidence: 'high' },
  // no expected band on purpose: the colour must not depend on a stage verdict
  stage: { ladder: [], index: null, expectedMin: null, expectedMax: null, reading: { value: 0.262, low: null, high: null, date: '2026-12-19' } },
  zone: { level: 'none', quarter: null, pattern: null, reason: null, water: { level: 'none', quarter: null }, quarters: null },
  ...over,
}) as never;

describe('fieldLook', () => {
  it('colours the field with the pipeline NDVI colour of its reading, with or without a stage band', () => {
    expect(fieldLook(sky())?.whole).toBe(ndviToColor(0.262));
    expect(fieldLook(sky({ sky: { state: 'hazy', evidence: 'low' } }))?.whole).toBe(ndviToColor(0.262));
  });
  it('draws nothing without a crop, a fresh pass or a graded reading', () => {
    expect(fieldLook(sky({ cropActive: false }))).toBeNull();
    expect(fieldLook(sky({ sky: { state: 'old', evidence: 'high' } }))).toBeNull();
    expect(fieldLook(sky({ sky: { state: 'clear', evidence: 'insufficient' } }))).toBeNull();
    expect(fieldLook(sky({ sky: { state: 'clear', evidence: 'unrated' } }))).toBeNull();
  });
  it('colours each quarter from its own reading when the pipeline found a real difference', () => {
    const look = fieldLook(sky({ zone: { level: 'watch', quarter: 'NE', pattern: null, reason: null, water: { level: 'none', quarter: null }, quarters } }));
    expect(look?.quarters?.NW).toBe(ndviToColor(0.7));
    expect(look?.quarters?.NE).toBe(ndviToColor(0.4));
  });
  it('keeps one colour when the pipeline found no real difference between the quarters', () => {
    const look = fieldLook(sky({ zone: { level: 'none', quarter: null, pattern: null, reason: 'evidence_below_medium', water: { level: 'none', quarter: null }, quarters } }));
    expect(look?.quarters).toBeNull();
  });
});
