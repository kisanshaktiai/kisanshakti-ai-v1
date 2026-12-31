import { describe, expect, it } from 'vitest';
import { cleanMobile, firstLetter, isDueToday, jobAmount, matchesPerson, personIsWhole } from '@/lib/creditText';

describe('credit book text', () => {
  it('takes the first letter with its vowel sign, in any script', () => {
    expect(firstLetter('  शिवा')).toBe('शि');
    expect(firstLetter('raju')).toBe('R');
    expect(firstLetter('')).toBe('');
  });

  it('works out a job only when amount and rate are in the same unit', () => {
    expect(jobAmount({ quantity: 1.96, quantity_unit: 'PER_ACRE', agreed_rate: 1800, agreed_unit: 'PER_ACRE' })).toBe(3528);
    expect(jobAmount({ quantity: 2, quantity_unit: 'PER_ACRE', agreed_rate: 500, agreed_unit: 'PER_HOUR' })).toBeNull();
    expect(jobAmount({ quantity: 2, quantity_unit: 'PER_ACRE', agreed_rate: null, agreed_unit: null })).toBeNull();
  });

  it('asks for money only when it is due and the promised day has come', () => {
    expect(isDueToday({ balance: 10, promise_on: '2026-12-31' }, '2026-12-31')).toBe(true);
    expect(isDueToday({ balance: 10, promise_on: '2027-01-01' }, '2026-12-31')).toBe(false);
    expect(isDueToday({ balance: 0, promise_on: '2026-12-01' }, '2026-12-31')).toBe(false);
  });

  it('finds a person by name, village or part of the number', () => {
    const p = { name: 'Raju', village: 'Kodoli', mobile: '9000000030' };
    expect(matchesPerson(p, 'raj')).toBe(true);
    expect(matchesPerson(p, 'kod')).toBe(true);
    expect(matchesPerson(p, '0030')).toBe(true);
    expect(matchesPerson(p, 'zzz')).toBe(false);
  });

  it('accepts a number typed any way, and a person without one', () => {
    expect(cleanMobile('+91 90000-00030')).toBe('9000000030');
    expect(personIsWhole({ name: 'A', mobile: '', village: '' })).toBe(true);
    expect(personIsWhole({ name: 'A', mobile: '12', village: '' })).toBe(false);
    expect(personIsWhole({ name: ' ', mobile: '', village: '' })).toBe(false);
  });
});
