import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import FarmerTaskTimeline from '../FarmerTaskTimeline';

// 2026-11-18: a past card (resources.timeline.state = HISTORICAL_UNCONFIRMED) showed only
// "स्थिती: pending" and no way to mark it done. These tests pin the wiring: the farmer can
// confirm it, with the day he did the work, through the verified completion operation.

const setTaskCompletion = vi.fn();
vi.mock('@/services/schedulesApi', () => ({ schedulesApi: { setTaskCompletion: (...a: unknown[]) => setTaskCompletion(...a) } }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }));
const toastInfo = vi.fn();
const toastError = vi.fn();
vi.mock('sonner', () => ({ toast: { info: (...a: unknown[]) => toastInfo(...a), error: (...a: unknown[]) => toastError(...a), success: vi.fn() } }));
vi.mock('@/stores/languageStore', () => ({ useLanguageStore: () => ({ currentLanguage: 'en' }) }));
vi.mock('@/hooks/useTextToSpeech', () => ({
  useTextToSpeech: () => ({ speak: vi.fn(), stop: vi.fn(), isSpeaking: false, isSupported: true, isVoicesLoaded: true, voiceUnavailable: false, openVoiceInstall: vi.fn(), canInstallVoice: false }),
}));
vi.mock('@/services/tts/providers/cloudProvider', () => ({ cloudProvider: { warmUp: vi.fn() } }));
vi.mock('../VideoHelpButton', () => ({ VideoHelpButton: () => null }));
vi.mock('../TaskEditDialog', () => ({ default: () => null }));
vi.mock('../ProductRecommendationCard', () => ({ default: () => null }));
vi.mock('@/lib/scheduleTaskPresentation', () => ({
  buildScheduleTaskPresentation: (task: { task_name: string }) => ({ what: task.task_name, how: ['step one'], howMuch: [], technicalDetails: [], needsTranslation: false }),
}));

const historical = {
  id: 'task-1', task_date: '2026-05-28', task_type: 'nutrition', task_name: 'Seed treatment',
  status: 'pending', priority: 'high', weather_dependent: false,
  resources: { timeline: { state: 'HISTORICAL_UNCONFIRMED', as_of: '2026-11-15' } },
};

describe('FarmerTaskTimeline — expand all', () => {
  const tasks = [historical, { ...historical, id: 'task-2', task_name: 'Field inspection' }];
  const trigger = (name: string, expanded: boolean) => screen.getByRole('button', {
    name: `${name}. schedule.timeline.${expanded ? 'collapse' : 'expand'}`,
  });
  beforeEach(() => {
    setTaskCompletion.mockReset();
    (document as unknown as { elementsFromPoint: () => Element[] }).elementsFromPoint = () => [];
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('keeps normal individual expansion exclusive', () => {
    render(<FarmerTaskTimeline tasks={tasks} />);
    fireEvent.click(trigger('Seed treatment', false));
    fireEvent.click(trigger('Field inspection', false));
    expect(trigger('Seed treatment', false).getAttribute('aria-expanded')).toBe('false');
    expect(trigger('Field inspection', true).getAttribute('aria-expanded')).toBe('true');
  });

  it.each(['basic', 'stage'] as const)('opens and closes all displayed cards in %s view without saving tasks', (layout) => {
    render(<FarmerTaskTimeline tasks={tasks} layout={layout} />);
    fireEvent.click(screen.getByRole('button', { name: 'schedule.timeline.expand_all' }));
    expect(trigger('Seed treatment', true).getAttribute('aria-expanded')).toBe('true');
    expect(trigger('Field inspection', true).getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'schedule.timeline.collapse_all' }));
    expect(trigger('Seed treatment', false).getAttribute('aria-expanded')).toBe('false');
    expect(trigger('Field inspection', false).getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(trigger('Seed treatment', false));
    fireEvent.click(trigger('Field inspection', false));
    expect(trigger('Seed treatment', false).getAttribute('aria-expanded')).toBe('false');
    expect(setTaskCompletion).not.toHaveBeenCalled();
  });

  it('allows closing one bulk-expanded card without closing its neighbors', () => {
    render(<FarmerTaskTimeline tasks={tasks} />);
    fireEvent.click(screen.getByRole('button', { name: 'schedule.timeline.expand_all' }));
    fireEvent.click(trigger('Seed treatment', true));
    expect(trigger('Field inspection', true).getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'schedule.timeline.expand_all' }));
    expect(trigger('Seed treatment', true).getAttribute('aria-expanded')).toBe('true');
  });

  it('does not expand unseen tasks when the displayed list changes', () => {
    const { rerender } = render(<FarmerTaskTimeline tasks={tasks} />);
    fireEvent.click(screen.getByRole('button', { name: 'schedule.timeline.expand_all' }));
    rerender(<FarmerTaskTimeline tasks={[...tasks, { ...historical, id: 'task-3', task_name: 'New task' }]} />);
    expect(trigger('New task', false).getAttribute('aria-expanded')).toBe('false');
  });

  it('does not add an unnecessary bulk button for one task', () => {
    render(<FarmerTaskTimeline tasks={[historical]} />);
    expect(screen.queryByRole('button', { name: 'schedule.timeline.expand_all' })).toBeNull();
  });
});

describe('FarmerTaskTimeline — past card the farmer has not confirmed', () => {
  beforeEach(() => {
    setTaskCompletion.mockReset();
    // jsdom has no layout: the card-fit helper and scroll calls need these two browser APIs.
    (document as unknown as { elementsFromPoint: () => Element[] }).elementsFromPoint = () => [];
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('shows the done tick and a translated "not confirmed" badge, never the raw status word', () => {
    render(<FarmerTaskTimeline tasks={[historical]} />);
    expect(screen.getByRole('button', { name: 'schedule.completion.mark_complete' })).toBeTruthy();
    expect(screen.getByText('schedule.completion.unconfirmed')).toBeTruthy();
    expect(screen.queryByText('schedule.completion.status')).toBeNull();
  });

  it('tapping the tick opens the card at the work-date question instead of saving today', () => {
    render(<FarmerTaskTimeline tasks={[historical]} />);
    fireEvent.click(screen.getByRole('button', { name: 'schedule.completion.mark_complete' }));
    expect(setTaskCompletion).not.toHaveBeenCalled();
    const date = screen.getByLabelText('schedule.completion.work_date_label') as HTMLInputElement;
    expect(date.value).toBe('2026-05-28');
  });

  it('marking done sends the chosen past day (local noon), not today', async () => {
    setTaskCompletion.mockResolvedValue({ ...historical, status: 'completed', completed_at: '2026-06-02T06:30:00.000Z' });
    const onTaskUpdate = vi.fn();
    render(<FarmerTaskTimeline tasks={[historical]} onTaskUpdate={onTaskUpdate} />);
    fireEvent.click(screen.getByRole('button', { name: 'schedule.completion.mark_complete' }));
    fireEvent.change(screen.getByLabelText('schedule.completion.work_date_label'), { target: { value: '2026-06-02' } });
    fireEvent.click(screen.getByText('schedule.completion.mark_done'));
    await waitFor(() => expect(setTaskCompletion).toHaveBeenCalledTimes(1));
    const [taskId, completed, completedAt] = setTaskCompletion.mock.calls[0];
    expect(taskId).toBe('task-1');
    expect(completed).toBe(true);
    expect(completedAt).toBe(new Date('2026-06-02T12:00:00').toISOString());
  });

  it('a future day cannot be chosen', () => {
    render(<FarmerTaskTimeline tasks={[historical]} />);
    fireEvent.click(screen.getByRole('button', { name: 'schedule.completion.mark_complete' }));
    const date = screen.getByLabelText('schedule.completion.work_date_label') as HTMLInputElement;
    fireEvent.change(date, { target: { value: '2999-01-01' } });
    expect(date.value).toBe(new Date().toLocaleDateString('en-CA'));
    expect(date.max).toBe(new Date().toLocaleDateString('en-CA'));
  });

  it('a confirmed past card shows as done and can be unmarked', () => {
    render(<FarmerTaskTimeline tasks={[{ ...historical, status: 'completed', completed_at: '2026-06-02T06:30:00.000Z' }]} />);
    expect(screen.getByRole('button', { name: 'schedule.completion.unmark' })).toBeTruthy();
    expect(screen.queryByText('schedule.completion.unconfirmed')).toBeNull();
  });

  it('a current card keeps the one-tap tick that saves now', async () => {
    setTaskCompletion.mockResolvedValue(null);
    const current = { ...historical, id: 'task-2', task_date: new Date().toLocaleDateString('en-CA'), resources: {} };
    render(<FarmerTaskTimeline tasks={[current]} />);
    fireEvent.click(screen.getByRole('button', { name: 'schedule.completion.mark_complete' }));
    await waitFor(() => expect(setTaskCompletion).toHaveBeenCalledTimes(1));
    const completedAt = setTaskCompletion.mock.calls[0][2] as string;
    expect(Math.abs(Date.parse(completedAt) - Date.now())).toBeLessThan(60_000);
  });
});

// 2026-12-02: a card due on a later day was ticked on 2 Dec and saved as done. The tick and the
// "mark done" button now wait for the card's own day; the server refuses it too (TASK_NOT_DUE_YET).
describe('FarmerTaskTimeline — card whose day has not come', () => {
  const dayFromToday = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };
  const future = { ...historical, id: 'task-f', task_date: dayFromToday(7), resources: {} };
  beforeEach(() => {
    setTaskCompletion.mockReset(); toastInfo.mockReset(); toastError.mockReset();
    (document as unknown as { elementsFromPoint: () => Element[] }).elementsFromPoint = () => [];
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('the tick says when it can be done, saves nothing and explains', () => {
    render(<FarmerTaskTimeline tasks={[future]} />);
    const tick = screen.getByRole('button', { name: 'schedule.completion.not_due_yet' });
    expect(tick.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(tick);
    expect(setTaskCompletion).not.toHaveBeenCalled();
    expect(toastInfo).toHaveBeenCalledWith('schedule.completion.not_due_yet');
  });

  it('the open card shows the due-day line instead of the done button', () => {
    render(<FarmerTaskTimeline tasks={[future]} />);
    fireEvent.click(screen.getByText('Seed treatment'));
    expect(screen.queryByText('schedule.completion.mark_done')).toBeNull();
    expect(screen.getAllByText('schedule.completion.not_due_yet').length).toBeGreaterThan(0);
  });

  it("today's card is not blocked", () => {
    render(<FarmerTaskTimeline tasks={[{ ...future, task_date: dayFromToday(0) }]} />);
    expect(screen.getByRole('button', { name: 'schedule.completion.mark_complete' }).getAttribute('aria-disabled')).toBeNull();
  });

  it('a future card that was completed earlier can still be un-marked', () => {
    render(<FarmerTaskTimeline tasks={[{ ...future, status: 'completed', completed_at: new Date().toISOString() }]} />);
    expect(screen.getByRole('button', { name: 'schedule.completion.unmark' })).toBeTruthy();
  });

  it('a server refusal shows the due day, not "sync failed"', async () => {
    setTaskCompletion.mockRejectedValue(Object.assign(new Error('not due'), { code: 'TASK_NOT_DUE_YET', dueDate: dayFromToday(1) }));
    render(<FarmerTaskTimeline tasks={[{ ...future, task_date: dayFromToday(0) }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'schedule.completion.mark_complete' }));
    await waitFor(() => expect(toastInfo).toHaveBeenCalledWith('schedule.completion.not_due_yet'));
    expect(toastError).not.toHaveBeenCalled();
  });
});
