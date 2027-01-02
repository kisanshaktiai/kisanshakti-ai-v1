import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ remove: vi.fn(), transaction: vi.fn(), getLands: vi.fn(), fetchLands: vi.fn(), fetchSchedules: vi.fn(async (): Promise<any[]> => []), getSchedules: vi.fn(async (): Promise<any[]> => []) }));
vi.mock('@/integrations/supabase/client', () => {
  const chain: any = {};
  for (const key of ['select', 'eq', 'order', 'limit', 'in', 'gte']) chain[key] = () => chain;
  chain.then = (ok: any) => Promise.resolve({ data: [], error: null }).then(ok);
  const client = { from: () => chain };
  return { supabase: client, supabaseWithAuth: () => client };
});
vi.mock('@/stores/authStore', () => ({ useAuthStore: { getState: () => ({ user: { id: 'farmer-1', tenantId: 'tenant-1' } }) } }));
vi.mock('./landsApi', () => ({ landsApi: { fetchLands: mocks.fetchLands } }));
vi.mock('./schedulesApi', () => ({ schedulesApi: { fetchSchedules: mocks.fetchSchedules, fetchTasks: async () => [] } }));
vi.mock('./farmerAuthService', () => ({ farmerAuthService: { sessionInfo: async () => ({}), getFarmerProfile: async () => ({ farmer: null }) } }));
vi.mock('./localDB', () => ({ localDB: {
  getSyncMetadata: async () => ({}), getLands: mocks.getLands, getAllSchedules: mocks.getSchedules, getAllAlerts: async () => [],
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

describe('schedule sync', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Keep lands out of it: a failed land read opens no transaction.
    mocks.fetchLands.mockRejectedValue(new DOMException('Aborted', 'AbortError'));
    mocks.getLands.mockResolvedValue([]);
    mocks.getSchedules.mockResolvedValue([{ id: 'saved-schedule' }]);
    mocks.transaction.mockReturnValue({ objectStore: () => ({ delete: mocks.remove }), done: Promise.resolve() });
  });
  const download = async () => {
    const service = syncService as any;
    vi.spyOn(service, 'downloadSubscriptionData').mockResolvedValue(undefined);
    vi.spyOn(service, 'downloadProactiveAlerts').mockResolvedValue(undefined);
    await service.downloadServerData('tenant-1');
  };

  it('keeps saved schedules when the read is cancelled during a switch', async () => {
    mocks.fetchSchedules.mockRejectedValue(new DOMException('Aborted', 'AbortError'));
    await download();
    expect(mocks.fetchSchedules).toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it('still removes saved schedules the server no longer has', async () => {
    mocks.fetchSchedules.mockResolvedValue([]);
    await download();
    expect(mocks.remove).toHaveBeenCalledWith('saved-schedule');
  });
});
