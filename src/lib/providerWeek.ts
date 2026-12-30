import type { ProviderRequestCard } from '@/services/providerRequestsService';

/**
 * The work of the present week (Monday to Sunday) from the provider's inbox:
 * jobs that are booked and jobs that are done. Money is the agreed rate times
 * the amount, so it is "about": what was really paid is between the two
 * people. A job priced in another unit than its amount counts as a job without
 * money.
 */
export interface ProviderWeek {
  days: { date: string; amount: number }[];
  total: number;
  jobs: number;
}

/** provider_requests_inbox returns at most this many earlier requests. */
const PAST_LIMIT = 15;

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Null when there is no work this week, or when the inbox does not reach back to the week's first day. */
export function providerWeek(jobs: ProviderRequestCard[], past: ProviderRequestCard[], today: string): ProviderWeek | null {
  const first = new Date(`${today}T00:00:00`);
  first.setDate(first.getDate() - ((first.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(first);
    d.setDate(first.getDate() + i);
    return { date: iso(d), amount: 0 };
  });
  const dayOf = (r: ProviderRequestCard) => (r.agreed_date ?? r.needed_date).slice(0, 10);
  if (past.length >= PAST_LIMIT && past.every((r) => dayOf(r) >= days[0].date)) return null;

  let count = 0;
  for (const r of [...jobs, ...past.filter((p) => p.status === 'DONE')]) {
    const day = days.find((d) => d.date === dayOf(r));
    if (!day) continue;
    count += 1;
    if (r.agreed_rate != null && r.agreed_unit === r.quantity_unit) day.amount += Math.round(Number(r.quantity) * Number(r.agreed_rate));
  }
  return count > 0 ? { days, total: days.reduce((sum, d) => sum + d.amount, 0), jobs: count } : null;
}
