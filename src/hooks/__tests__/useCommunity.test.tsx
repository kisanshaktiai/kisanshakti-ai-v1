/** Community: translations are asked for once and only when needed; a refused tap is taken back. */
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ translate: vi.fn(), react: vi.fn(), feed: vi.fn() }));
vi.mock('@/services/communityApi', () => ({ communityApi: api, PAGE_SIZE: 15 }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/stores/authStore', () => ({ useAuthStore: (pick: (s: unknown) => unknown) => pick({ user: { id: 'me' } }) }));
import { useCommunityFeed, usePostActions, useTranslations } from '../useCommunity';

const text = (id: string, language: string, translation: string | null = null) => ({ id, language, translation });

describe('useTranslations', () => {
  beforeEach(() => { api.translate.mockReset(); });

  it('asks only for texts in another language that came without a translation', async () => {
    api.translate.mockResolvedValue({ translations: { a1: 'done' } });
    const items = [text('a1', 'ta'), text('a2', 'mr'), text('a3', 'pa', 'stored')];
    const { result, rerender } = renderHook(({ list }) => useTranslations('post', list, 'mr'), { initialProps: { list: items } });
    expect(result.current.isTranslating(items[0])).toBe(true);
    await waitFor(() => expect(result.current.translationOf(items[0])).toBe('done'));
    expect(result.current.translationOf(items[1])).toBeNull();
    expect(result.current.translationOf(items[2])).toBe('stored');
    rerender({ list: [...items] });
    expect(api.translate).toHaveBeenCalledTimes(1);
    expect(api.translate).toHaveBeenCalledWith([{ what: 'post', id: 'a1' }], 'mr');
  });

  it('shows the original when translation fails, and sends long lists in parts', async () => {
    api.translate.mockRejectedValue(new Error('down'));
    const items = Array.from({ length: 12 }, (_, i) => text(`b${i}`, 'ta'));
    const { result } = renderHook(() => useTranslations('post', items, 'hi'));
    await waitFor(() => expect(result.current.isTranslating(items[11])).toBe(false));
    expect(result.current.translationOf(items[0])).toBeNull();
    expect(api.translate.mock.calls.map(([ids]) => ids.length)).toEqual([10, 2]);
  });
});

describe('reactions', () => {
  it('count at once and are taken back when the server refuses', async () => {
    api.feed.mockResolvedValue([{ id: 'p', tried: 4, my_reactions: [], created_at: '2027-01-01' }]);
    let refuse: (e: Error) => void = () => {};
    api.react.mockReturnValue(new Promise((_r, reject) => { refuse = reject; }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => ({ feed: useCommunityFeed('mr', { scope: 'all' }), act: usePostActions() }), { wrapper });
    const post = () => result.current.feed.data?.pages[0][0];
    await waitFor(() => expect(post()?.tried).toBe(4));
    act(() => result.current.act.react.mutate({ id: 'p', type: 'tried', on: true }));
    await waitFor(() => expect(post()).toMatchObject({ tried: 5, my_reactions: ['tried'] }));
    act(() => refuse(new Error('no')));
    await waitFor(() => expect(post()).toMatchObject({ tried: 4, my_reactions: [] }));
  });
});
