import { describe, it, expect, vi, beforeEach } from 'vitest';
import LocationService from '@/services/LocationService';

describe('automatic location reads never raise the system prompt', () => {
  const getCurrentPosition = vi.fn();
  const setPermission = (state: string) =>
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: vi.fn().mockResolvedValue({ state, addEventListener: vi.fn() }) },
    });

  beforeEach(() => {
    getCurrentPosition.mockReset();
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition, watchPosition: vi.fn(), clearWatch: vi.fn() },
    });
    vi.spyOn(LocationService as any, 'getLocationFromUserProfile').mockResolvedValue(null);
  });

  it('does not touch GPS while the farmer has not allowed location', async () => {
    setPermission('prompt');
    await LocationService.getCurrentLocation(true, { allowPrompt: false });
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });

  it('does not touch GPS after the farmer blocked location', async () => {
    setPermission('denied');
    await LocationService.getCurrentLocation(true, { allowPrompt: false });
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });

  it('reads GPS once location is already allowed', async () => {
    setPermission('granted');
    getCurrentPosition.mockImplementation((_ok, fail) => fail({ message: 'test', code: 2 }));
    await LocationService.getCurrentLocation(true, { allowPrompt: false });
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  });
});
