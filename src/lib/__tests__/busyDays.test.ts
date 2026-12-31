import { describe, expect, it } from 'vitest';
import { addDays, calendarDays, dayKind, tapDay } from '@/lib/busyDays';

const hours = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, is_working: weekday !== 0, start_time: '08:00', end_time: '18:00' }));
const busy = [{ id: 'b', from: new Date('2027-01-08T00:00:00').toISOString(), to: new Date('2027-01-10T00:00:00').toISOString(), source: 'MANUAL' as const, reason_code: null }];

describe('busy days calendar', () => {
  it('shows whole weeks from the Monday of this week, over the year end', () => {
    const days = calendarDays('2026-12-30', 2);
    expect(days).toHaveLength(14);
    expect([days[0], days[6], days[13]]).toEqual(['2026-12-28', '2027-01-03', '2027-01-10']);
    // a Sunday belongs to the week that began six days earlier
    expect(calendarDays('2027-01-03', 1)[0]).toBe('2026-12-28');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('knows past, busy, booked, day off and free days', () => {
    const kind = (day: string) => dayKind(day, '2026-12-30', busy, hours, new Set(['2027-01-09']));
    expect(kind('2026-12-29')).toBe('past');
    expect(kind('2027-01-08')).toBe('busy');
    expect(kind('2027-01-09')).toBe('job');
    expect(kind('2027-01-10')).toBe('off');
    expect(kind('2027-01-11')).toBe('free');
    // before the hours are set, no day is called a day off
    expect(dayKind('2027-01-10', '2026-12-30', [], [], new Set())).toBe('free');
  });

  it('first tap is one day, a later tap ends the period, the next tap starts again', () => {
    const one = tapDay(null, '2027-01-05');
    expect([one.from, one.to]).toEqual(['2027-01-05', '2027-01-05']);
    const many = tapDay(one, '2027-01-07');
    expect([many.from, many.to]).toEqual(['2027-01-05', '2027-01-07']);
    expect(tapDay(many, '2027-01-09')).toMatchObject({ from: '2027-01-09', to: '2027-01-09' });
    expect(tapDay(one, '2027-01-02')).toMatchObject({ from: '2027-01-02', to: '2027-01-02' });
  });
});
