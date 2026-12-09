import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ token: null as string | null, profile: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ getSessionToken: () => mocks.token }));
vi.mock('@/services/farmerAuthService', () => {
  class FarmerAuthError extends Error { code = 'session_required'; }
  return { farmerAuthService: { getFarmerProfile: mocks.profile }, FarmerAuthError };
});
import LocationService from '@/services/LocationService';
import { FarmerAuthError } from '@/services/farmerAuthService';

describe('profile location session boundary', () => {
  beforeEach(() => { vi.restoreAllMocks(); mocks.token = null; mocks.profile.mockReset(); });

  it('does not request a private profile before sign-in', async () => {
    expect(await LocationService.getLocationFromUserProfile()).toBeNull();
    expect(mocks.profile).not.toHaveBeenCalled();
  });

  it('reads the saved address while the session is present', async () => {
    mocks.token = 'test-session';
    mocks.profile.mockResolvedValue({ profile: { village: 'Test village' } });
    const geocode = vi.spyOn(LocationService, 'geocodeAddress').mockResolvedValue(null);
    await LocationService.getLocationFromUserProfile();
    expect(mocks.profile).toHaveBeenCalledTimes(1);
    expect(geocode).toHaveBeenCalledWith(expect.objectContaining({ village: 'Test village' }));
  });

  it('discards a profile returned after the session changes', async () => {
    mocks.token = 'old-session';
    mocks.profile.mockImplementation(async () => {
      mocks.token = 'new-session';
      return { profile: { village: 'Previous farmer village' } };
    });
    const geocode = vi.spyOn(LocationService, 'geocodeAddress').mockResolvedValue(null);
    expect(await LocationService.getLocationFromUserProfile()).toBeNull();
    expect(geocode).not.toHaveBeenCalled();
  });

  it('treats a refused session as an unavailable location fallback', async () => {
    mocks.token = 'expired-session';
    mocks.profile.mockRejectedValue(new FarmerAuthError('session_required', 'Expired test session'));
    const log = vi.spyOn(console, 'error');
    expect(await LocationService.getLocationFromUserProfile()).toBeNull();
    expect(log).not.toHaveBeenCalled();
  });
});