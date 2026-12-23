import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';

// A stand-in for the live channel: the test plays the server's messages through `send`.
const h = vi.hoisted(() => ({ send: (_p: unknown) => {} }));
vi.mock('@/integrations/supabase/client', () => {
  const channel = {
    on: (_t: string, _f: unknown, cb: (m: { payload: unknown }) => void) => { h.send = (payload) => cb({ payload }); return channel; },
    subscribe: () => channel,
  };
  return { supabase: { channel: () => channel, removeChannel: () => {} } };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { exists: () => true } }) }));

import { useChatWorkingSteps } from '../useChatWorkingSteps';

const serverTurn = () => {
  h.send({ key: 'land', state: 'start' });
  h.send({ key: 'land', state: 'done', detail: 'Field A' });
  h.send({ key: 'crop', state: 'done' });
  h.send({ key: 'satellite', state: 'done' });
  h.send({ key: 'understand', state: 'start' });
};
const keys = (list: { key: string }[]) => list.map((s) => s.key);

describe('working steps on a follow-up question', () => {
  it('shows what was read once, keeps it in the answer list, and shows it again for another land', () => {
    const { result } = renderHook(() => useChatWorkingSteps());

    act(() => { result.current.begin('land-1'); serverTurn(); });
    expect(keys(result.current.steps)).toEqual(['land', 'crop', 'satellite', 'understand']);
    let stored: { key: string }[] = [];
    act(() => { stored = result.current.end(); });
    expect(keys(stored)).toEqual(['land', 'crop', 'satellite', 'understand']);

    // Same land, next message (for example a picked observation): only the phase is shown.
    act(() => { result.current.begin('land-1'); serverTurn(); });
    expect(keys(result.current.steps)).toEqual(['understand']);
    act(() => { stored = result.current.end(); });
    expect(keys(stored)).toEqual(['land', 'crop', 'satellite', 'understand']);

    // Another land: everything is shown afresh.
    act(() => { result.current.begin('land-2'); serverTurn(); });
    expect(keys(result.current.steps)).toEqual(['land', 'crop', 'satellite', 'understand']);
  });
});
