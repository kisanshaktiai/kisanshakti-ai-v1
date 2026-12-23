import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import type { WorkingStep } from '@/hooks/useChatWorkingSteps';

// The card only needs the words for each step; the keys themselves are enough to follow the order.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { exists: (k: string) => !k.includes('unknown') } }),
}));

import { ChatWorkingCard } from '../ChatWorkingSteps';

const burst: WorkingStep[] = [
  { key: 'land', state: 'done', detail: 'Field A' },
  { key: 'crop', state: 'done' },
  { key: 'unknown_step', state: 'done' },
  { key: 'satellite', state: 'done' },
  { key: 'understand', state: 'start' },
];

describe('ChatWorkingCard', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('shows the old single line when no step has come', () => {
    render(<ChatWorkingCard steps={[]} fallback="thinking line" />);
    expect(screen.getByText('thinking line')).toBeTruthy();
  });

  it('turns a burst of finished steps into ticks one by one, then stays on the step in hand', () => {
    render(<ChatWorkingCard steps={burst} fallback="thinking line" />);
    act(() => { vi.advanceTimersByTime(1); });
    expect(screen.queryByText('chat.working.done.land')).toBeTruthy();
    expect(screen.queryByText('chat.working.done.crop')).toBeNull();
    expect(screen.queryByText('chat.working.doing.crop')).toBeTruthy();

    act(() => { vi.advanceTimersByTime(700); });
    expect(screen.queryByText('chat.working.done.crop')).toBeTruthy();
    act(() => { vi.advanceTimersByTime(700); });
    expect(screen.queryByText('chat.working.done.satellite')).toBeTruthy();

    // All ticks are up: the line in hand is the running step, never the old thinking line.
    expect(screen.queryByText('chat.working.doing.understand')).toBeTruthy();
    expect(screen.queryByText('thinking line')).toBeNull();
    expect(screen.queryByText(/unknown_step/)).toBeNull();
    act(() => { vi.advanceTimersByTime(20000); });
    expect(screen.queryByText('chat.working.doing.understand')).toBeTruthy();
  });
});
