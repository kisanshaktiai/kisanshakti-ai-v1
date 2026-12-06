import { describe, expect, it } from 'vitest';
import { indexActiveLandCrops, matchesLandCropFilter } from './landActiveCrops';

const schedule = { id: 'schedule-1', land_id: 'land-1', is_active: true, crop_name: 'Rice' };

describe('schedule-based land crop presence', () => {
  it('classifies a land with retained crop text but no active schedule as no-crop', () => {
    const land = { id: 'land-1', current_crop: 'Rice' };
    const crops = indexActiveLandCrops([{ ...schedule, is_active: false }]);
    expect(matchesLandCropFilter(land.id, 'noCrop', crops)).toBe(true);
    expect(matchesLandCropFilter(land.id, 'withCrop', crops)).toBe(false);
  });
  it('classifies a land with an active schedule as with-crop even without land crop text', () => {
    const crops = indexActiveLandCrops([schedule]);
    expect(matchesLandCropFilter('land-1', 'withCrop', crops)).toBe(true);
    expect(matchesLandCropFilter('land-1', 'noCrop', crops)).toBe(false);
  });
  it('ignores null active flags and keeps all lands in the all filter', () => {
    const crops = indexActiveLandCrops([{ ...schedule, is_active: null }]);
    expect(crops.size).toBe(0);
    expect(matchesLandCropFilter('land-1', 'all', crops)).toBe(true);
  });
  it('uses the newest active schedule crop and counts each land once', () => {
    const crops = indexActiveLandCrops([
      { ...schedule, id: 'new', crop_name: 'Jowar', created_at: '2026-12-06' },
      { ...schedule, id: 'old', created_at: '2026-11-01' },
      { ...schedule, id: 'inactive', crop_name: 'Maize', is_active: false, created_at: '2026-12-07' },
    ]);
    expect(crops.size).toBe(1);
    expect(crops.get('land-1')?.crop_name).toBe('Jowar');
    expect(matchesLandCropFilter('land-2', 'noCrop', crops)).toBe(true);
  });
});