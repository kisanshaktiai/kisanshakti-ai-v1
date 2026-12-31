import { beforeEach, describe, expect, it, vi } from 'vitest';
import { create } from 'zustand';
vi.mock('@/stores/authStore', () => ({ useAuthStore: create(() => ({ user: { id: 'farmer-1', tenantId: 'tenant-1' }, session: { token: 'test-session' } })) }));
vi.mock('./dataIsolationService', async () => {
  const { useAuthStore } = await import('@/stores/authStore');
  const context = () => { const { user, session } = useAuthStore.getState(); return { tenantId: user?.tenantId, farmerId: user?.id, sessionToken: session?.token, isValid: !!user }; };
  return { dataIsolation: { getIsolationContext: context, getIsolationHeaders: () => { const c = context(); return { 'x-tenant-id': c.tenantId, 'x-farmer-id': c.farmerId, 'x-session-token': c.sessionToken }; } } };
});
import { useAuthStore } from '@/stores/authStore';
import { useAccountStore } from '@/stores/accountStore';
import { landsApi } from './landsApi';
beforeEach(() => { useAccountStore.getState().clear(); useAuthStore.setState({ user: { id: 'farmer-1', tenantId: 'tenant-1' } as any, session: { token: 'test-session' } as any }); vi.restoreAllMocks(); });
describe('land request session boundary', () => {
  it('never sends a land request without a session token', async () => {
    useAuthStore.setState({ session: null }); const fetch = vi.spyOn(globalThis, 'fetch');
    await expect(landsApi.fetchLands()).rejects.toThrow('Please log in'); expect(fetch).not.toHaveBeenCalled();
  });
  it('never sends requests from a non-farmer workspace', async () => {
    useAccountStore.setState({ account: { activeRole: 'SERVICE_PROVIDER' } as any }); const fetch = vi.spyOn(globalThis, 'fetch');
    await expect(landsApi.fetchSatellite('land-1')).rejects.toThrow('Farmer workspace'); expect(fetch).not.toHaveBeenCalled();
  });
  it('aborts pending land reads immediately when a role switch begins, without retrying', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation((_url, options) => new Promise((_resolve, reject) => {
      options?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    }));
    const promise = landsApi.fetchLands();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    useAccountStore.setState({ workspaceSwitching: true });
    await expect(promise).rejects.toThrow('Aborted'); expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('retains normal verified farmer reads', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ data: [{ id: 'land-1' }] })));
    await expect(landsApi.fetchLands()).resolves.toEqual([{ id: 'land-1' }]);
  });
});
