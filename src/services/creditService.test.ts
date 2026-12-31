import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: mocks.rpc } }));

import { creditService } from '@/services/creditService';
import { useCreditStore } from '@/stores/creditStore';

const book = { currency: 'INR', dial_code: '91', due: 0, due_people: 0, received_month: 0, people: [], unwritten_jobs: [] };

describe('creditService', () => {
  beforeEach(() => { vi.clearAllMocks(); useCreditStore.setState({ available: null, book: null, mine: null }); });

  it('keeps the book and remembers that the server has it', async () => {
    mocks.rpc.mockResolvedValue({ data: book, error: null });
    await creditService.book();
    expect(mocks.rpc).toHaveBeenCalledWith('provider_credit_book', undefined);
    expect(useCreditStore.getState()).toMatchObject({ available: true, book });
  });

  it('is off on a server without the function, and when it is switched off', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });
    await expect(creditService.book()).rejects.toMatchObject({ code: 'CREDIT_NOT_READY' });
    expect(useCreditStore.getState().available).toBe(false);
    useCreditStore.setState({ available: true });
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'CREDIT_DISABLED' } });
    await expect(creditService.book()).rejects.toMatchObject({ code: 'CREDIT_DISABLED' });
    expect(useCreditStore.getState().available).toBe(false);
  });

  it('a weak network does not switch the book off', async () => {
    useCreditStore.setState({ available: true, book });
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'Failed to fetch' } });
    await expect(creditService.book()).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
    expect(useCreditStore.getState()).toMatchObject({ available: true, book });
  });

  it('gives the server\'s own code for a refused write', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'CREDIT_ENTRY_LOCKED' } });
    await expect(creditService.cancel('e-1')).rejects.toMatchObject({ code: 'CREDIT_ENTRY_LOCKED' });
  });

  it('forgets everything at logout', () => {
    useCreditStore.setState({ available: true, book });
    window.dispatchEvent(new Event('ks:auth-logout'));
    expect(useCreditStore.getState()).toMatchObject({ available: null, book: null, mine: null });
  });
});
