import { describe, expect, it } from 'vitest';
import { providerWeek } from '../providerWeek';
import type { ProviderRequestCard } from '@/services/providerRequestsService';

const job = (over: Partial<ProviderRequestCard>) => ({
  status: 'CONFIRMED', quantity: 2, quantity_unit: 'PER_ACRE', agreed_rate: 1000, agreed_unit: 'PER_ACRE', agreed_date: '2026-12-31', needed_date: '2026-12-31', ...over,
}) as ProviderRequestCard;

describe('the provider\'s week', () => {
  it('adds booked and finished jobs from Monday to Sunday', () => {
    const week = providerWeek([job({})], [job({ status: 'DONE', agreed_date: '2026-12-28', quantity: 1 }), job({ status: 'DONE', agreed_date: '2026-12-27' }), job({ status: 'CANCELLED', agreed_date: '2026-12-29' })], '2026-12-30');
    expect(week?.days[0].date).toBe('2026-12-28');
    expect(week?.days[6].date).toBe('2027-01-03');
    expect(week).toMatchObject({ total: 3000, jobs: 2 });
  });
  it('a job priced in another unit is counted without money', () => {
    expect(providerWeek([job({ agreed_unit: 'PER_HOUR' })], [], '2026-12-30')).toMatchObject({ total: 0, jobs: 1 });
  });
  it('says nothing without work, or when the inbox does not reach back to Monday', () => {
    expect(providerWeek([], [], '2026-12-30')).toBeNull();
    expect(providerWeek([], Array.from({ length: 15 }, () => job({ status: 'DONE', agreed_date: '2026-12-30' })), '2026-12-30')).toBeNull();
  });
});
