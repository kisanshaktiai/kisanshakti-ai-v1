import { describe, expect, it } from 'vitest';
import { parseScheduleTab, scheduleLink, tabForTaskDate } from './scheduleDeepLink';

describe('scheduleLink', () => {
  it('opens the chosen land, and the task and its day when given', () => {
    expect(scheduleLink('land-1')).toBe('/app/schedule?landId=land-1');
    expect(scheduleLink('land-1', { taskId: 't-9', date: '2026-12-10T00:00:00Z' })).toBe('/app/schedule?landId=land-1&taskId=t-9&date=2026-12-10');
    expect(scheduleLink('land-1', { view: 'all' })).toBe('/app/schedule?landId=land-1&view=all');
  });
  it('falls back to the schedule page when no land is chosen', () => {
    expect(scheduleLink(null, { taskId: 't-9' })).toBe('/app/schedule');
  });
});

describe('tabForTaskDate', () => {
  it('picks the narrowest tab that lists the task', () => {
    expect(tabForTaskDate('2026-12-08', '2026-12-08')).toBe('today');
    expect(tabForTaskDate('2026-12-10', '2026-12-08')).toBe('week');
    expect(tabForTaskDate('2026-12-15', '2026-12-08')).toBe('week');
    expect(tabForTaskDate('2026-12-16', '2026-12-08')).toBe('month');
    expect(tabForTaskDate('2027-02-01', '2026-12-08')).toBe('all');
  });
  it('uses the full list for past or unreadable dates', () => {
    expect(tabForTaskDate('2026-12-07', '2026-12-08')).toBe('all');
    expect(tabForTaskDate('', '2026-12-08')).toBe('all');
  });
});

describe('parseScheduleTab', () => {
  it('accepts only known tabs', () => {
    expect(parseScheduleTab('all')).toBe('all');
    expect(parseScheduleTab('year')).toBeNull();
    expect(parseScheduleTab(null)).toBeNull();
  });
});
