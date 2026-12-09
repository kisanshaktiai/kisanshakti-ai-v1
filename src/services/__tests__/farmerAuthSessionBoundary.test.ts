import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ token: null as string | null, invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: mocks.invoke } },
  getSessionToken: () => mocks.token,
  setSessionToken: (token: string | null) => { mocks.token = token; },
}));
vi.mock('@/lib/authErrors', () => ({ authMessageForCode: () => 'Please sign in again.' }));
vi.mock('@/lib/activationState', () => ({ rememberActivation: vi.fn() }));
import { farmerAuthService, nurseryPhotoTransport } from '@/services/farmerAuthService';

describe('private authentication transport session boundary', () => {
  beforeEach(() => { mocks.token = null; mocks.invoke.mockReset(); localStorage.clear(); });

  it.each([
    () => farmerAuthService.sessionInfo(),
    () => farmerAuthService.getFarmerProfile(),
    () => farmerAuthService.updateFarmerProfile({ fullName: 'Test' }),
    () => farmerAuthService.activationStatus(),
    () => farmerAuthService.activate('test-code'),
    () => farmerAuthService.switchRole('FARMER'),
    () => farmerAuthService.addRole('CUSTOMER'),
    () => farmerAuthService.updateAccount({ displayName: 'Test' }),
    () => farmerAuthService.avatarUploadSign(),
    () => farmerAuthService.chatMedia('read', []),
    () => nurseryPhotoTransport.sign('test-product'),
    () => nurseryPhotoTransport.confirm('test-product', 'test-path'),
  ])('refuses a private request locally without a session (%#)', async (request) => {
    await expect(request()).rejects.toMatchObject({ code: 'session_required' });
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it('still verifies a present token on the server and preserves a real 401 refusal', async () => {
    mocks.token = 'invalid-test-session';
    mocks.invoke.mockResolvedValue({ data: null, error: {
      context: { status: 401, json: async () => ({ error: 'session_required' }) },
    } });
    await expect(farmerAuthService.getFarmerProfile()).rejects.toMatchObject({ code: 'session_required' });
    expect(mocks.invoke).toHaveBeenCalledWith(expect.any(String), {
      body: { action: 'getFarmerProfile', sessionToken: 'invalid-test-session' },
    });
  });

  it('keeps public login lookup available without a session', async () => {
    mocks.invoke.mockResolvedValue({ data: { exists: false }, error: null });
    await expect(farmerAuthService.lookup('9000000000')).resolves.toEqual({ exists: false });
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
  });
});