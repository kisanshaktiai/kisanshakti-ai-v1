/** Leaving the Farmer side stops farmer requests; saves already sent and shared services are unaffected. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { farmerScopedFetch } from './farmerScopedFetch';
import { useAccountStore } from '@/stores/accountStore';

const url = (path: string) => `https://project.supabase.co/functions/v1/${path}`;
const post = (action?: string) => ({ method: 'POST', body: JSON.stringify(action ? { action } : {}) });

function setWorkspace(activeRole: 'FARMER' | 'CUSTOMER', workspaceSwitching = false) {
  useAccountStore.setState({ workspaceSwitching, account: { activeRole } as never });
}

describe('farmer requests after leaving the Farmer side', () => {
  let signal: AbortSignal | null | undefined;
  let finish: (response: Response) => void;
  const network = vi.fn((_input: unknown, init?: RequestInit) => {
    signal = init?.signal;
    return new Promise<Response>((resolve, reject) => {
      finish = resolve;
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    });
  });

  beforeEach(() => { vi.stubGlobal('fetch', network); network.mockClear(); setWorkspace('FARMER'); });
  afterEach(() => { vi.unstubAllGlobals(); useAccountStore.getState().clear(); });

  it.each([
    ['schedules', url('schedules-api'), { method: 'GET' }],
    ['field conditions', url('env-intelligence/lands/1/state'), { method: 'GET' }],
    ['planting lookup', url('ai-smart-schedule'), post('planting_layout_options')],
    ['profile read', url('farmer-auth'), post('getFarmerProfile')],
  ])('cancels a pending %s read when the person switches', async (_name, target, init) => {
    const pending = farmerScopedFetch(target, init);
    useAccountStore.setState({ workspaceSwitching: true });
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('cancels a pending read on sign-out', async () => {
    const pending = farmerScopedFetch(url('schedules-api/tasks'), { method: 'GET' });
    window.dispatchEvent(new Event('ks:auth-logout'));
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('sends nothing new from another workspace', async () => {
    setWorkspace('CUSTOMER');
    await expect(farmerScopedFetch(url('ai-agriculture-chat'), post())).rejects.toMatchObject({ name: 'AbortError' });
    await expect(farmerScopedFetch(url('tenant-config'), post('getSubscriptionOverview'))).rejects.toMatchObject({ name: 'AbortError' });
    expect(network).not.toHaveBeenCalled();
  });

  it('lets a save already sent finish', async () => {
    const pending = farmerScopedFetch(url('ai-smart-schedule'), post());
    useAccountStore.setState({ workspaceSwitching: true });
    finish(new Response('{}'));
    await expect(pending).resolves.toBeInstanceOf(Response);
    expect(signal).toBeUndefined();
  });

  it.each([
    [url('farmer-auth'), post('switchRole')],
    [url('tenant-config?domain=x'), { method: 'GET' }],
    [url('weather'), post('current')],
  ])('leaves shared requests alone: %s', async (target, init) => {
    setWorkspace('CUSTOMER');
    const pending = farmerScopedFetch(target, init);
    finish(new Response('{}'));
    await expect(pending).resolves.toBeInstanceOf(Response);
  });
});
