import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { create } from 'zustand';

const mocks = vi.hoisted(() => ({ query: vi.fn(), lands: vi.fn(), cache: vi.fn(), save: vi.fn(), channel: vi.fn() }));
vi.mock('@/stores/authStore', () => {
  const store = create(() => ({ user: null as any, session: null as any }));
  return { useAuthStore: store };
});
vi.mock('@/services/landsApi', () => ({ landsApi: { fetchLands: mocks.lands } }));
vi.mock('@/services/localDB', () => ({ localDB: { getProactiveAlerts: mocks.cache, getLandsByFarmer: mocks.cache, saveProactiveAlerts: mocks.save } }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  from: () => {
    const chain: any = {};
    for (const key of ['select', 'eq', 'order', 'limit', 'in', 'or']) chain[key] = () => chain;
    chain.then = (ok: any, fail: any) => mocks.query().then(ok, fail);
    return chain;
  }, channel: mocks.channel, removeChannel: vi.fn(),
} }));
vi.mock('react-i18next', () => {
  const translation = { i18n: { language: 'en' }, t: (key: string) => key };
  return { useTranslation: () => translation };
});
vi.mock('@/components/alerts/ShareAlertAction', () => ({ shareAlertAction: vi.fn() }));
import { useAuthStore } from '@/stores/authStore';
import { useAccountStore } from '@/stores/accountStore';
import { useProactiveAlerts } from '@/hooks/useProactiveAlerts';
const alert = { id: 'alert-1', land_id: 'land-1', status: 'PENDING', trigger_data: {} };
const switchRole = () => useAccountStore.setState({ account: { activeRole: 'CUSTOMER' } as any });
const deferred = <T,>() => { let resolve!: (value: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { promise, resolve }; };
beforeEach(() => {
  vi.clearAllMocks();
  useAccountStore.getState().clear();
  useAuthStore.setState({ user: { id: 'farmer-1', tenantId: 'tenant-1' } as any, session: { token: 'test-session' } as any });
  mocks.query.mockResolvedValue({ data: [alert], error: null });
  mocks.lands.mockResolvedValue([{ id: 'land-1', name: 'My field' }]);
  mocks.cache.mockResolvedValue([]);
});
describe('farmer alert session isolation', () => {
  it('does not read alerts or lands in Customer even if stale farmer state remains', async () => {
    switchRole();
    const r = renderHook(() => useProactiveAlerts());
    await waitFor(() => expect(r.result.current.loading).toBe(false));
    expect(mocks.query).not.toHaveBeenCalled(); expect(mocks.lands).not.toHaveBeenCalled(); expect(mocks.channel).not.toHaveBeenCalled();
  });
  it('does not call land enrichment when an alert query finishes after a workspace switch', async () => {
    const pending = deferred<any>(); mocks.query.mockReturnValue(pending.promise);
    const r = renderHook(() => useProactiveAlerts({ skipRealtime: true }));
    await waitFor(() => expect(mocks.query).toHaveBeenCalled());
    await act(async () => { switchRole(); pending.resolve({ data: [alert], error: null }); });
    expect(mocks.lands).not.toHaveBeenCalled(); expect(mocks.cache).not.toHaveBeenCalled(); expect(r.result.current.alerts).toEqual([]);
  });
  it('discards pending land results and avoids offline mirroring after switching starts', async () => {
    const pending = deferred<any>(); mocks.lands.mockReturnValue(pending.promise);
    const r = renderHook(() => useProactiveAlerts({ skipRealtime: true }));
    await waitFor(() => expect(mocks.lands).toHaveBeenCalled());
    await act(async () => { useAccountStore.setState({ workspaceSwitching: true }); pending.resolve([{ id: 'land-1', name: 'My field' }]); });
    expect(r.result.current.alerts).toEqual([]); expect(mocks.save).not.toHaveBeenCalled();
  });
  it('loads farmer alerts normally and clears them on logout', async () => {
    const r = renderHook(() => useProactiveAlerts({ skipRealtime: true }));
    await waitFor(() => expect(r.result.current.alerts[0]?.land_name).toBe('My field'));
    act(() => useAuthStore.setState({ user: null, session: null }));
    await waitFor(() => expect(r.result.current.alerts).toEqual([]));
    expect(r.result.current.unreadCount).toBe(0);
  });
});
