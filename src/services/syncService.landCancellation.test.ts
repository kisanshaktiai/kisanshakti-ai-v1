import { describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ remove: vi.fn(), transaction: vi.fn(), getLands: vi.fn(), fetchLands: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => {
  const chain: any = {};
  for (const key of ['select', 'eq', 'order', 'limit', 'in', 'gte']) chain[key] = () => chain;
  chain.then = (ok: any) => Promise.resolve({ data: [], error: null }).then(ok);
  const client = { from: () => chain };
  return { supabase: client, supabaseWithAuth: () => client };
});
vi.mock('@/stores/authStore', () => ({ useAuthStore: { getState: () => ({ user: { id: 'farmer-1', tenantId: 'tenant-1' } }) } }));
vi.mock('./landsApi', () => ({ landsApi: { fetchLands: mocks.fetchLands } }));
vi.mock('./schedulesApi', () => ({ schedulesApi: { fetchSchedules: async () => [], fetchTasks: async () => [] } }));
vi.mock('./farmerAuthService', () => ({ farmerAuthService: { sessionInfo: async () => ({}), getFarmerProfile: async () => ({ farmer: null }) } }));
vi.mock('./localDB', () => ({ localDB: {
  getSyncMetadata: async () => ({}), getLands: mocks.getLands, getAllSchedules: async () => [], getAllAlerts: async () => [],
  bulkSave: vi.fn(), db: { transaction: mocks.transaction },
} }));
vi.mock('./tenantIsolationService', () => ({ tenantIsolationService: {} }));
vi.mock('./networkStatusService', () => ({ networkStatusService: { getStatus: () => true } }));
import { syncService } from './syncService';
describe('cancelled land sync', () => {
  it('does not erase offline lands when the verified land read is cancelled during a switch', async () => {
    mocks.fetchLands.mockRejectedValue(new DOMException('Aborted', 'AbortError'));
    mocks.getLands.mockResolvedValue([{ id: 'saved-land' }]);
    mocks.transaction.mockReturnValue({ objectStore: () => ({ delete: mocks.remove }), done: Promise.resolve() });
    const service = syncService as any;
    vi.spyOn(service, 'downloadSubscriptionData').mockResolvedValue(undefined);
    vi.spyOn(service, 'downloadProactiveAlerts').mockResolvedValue(undefined);
    await service.downloadServerData('tenant-1');
    expect(mocks.fetchLands).toHaveBeenCalled();
    // The final integrity check still reads the saved fields; the failed
    // download must never open the destructive replacement transaction.
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
  });
});
