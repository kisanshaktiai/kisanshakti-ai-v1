import type { CreditPerson, UnwrittenJob } from '@/services/creditService';

/** The first letter of a name as people read it, with its vowel sign ("शि", not "श"). */
export function firstLetter(name: string): string {
  const text = name.trim();
  if (!text) return '';
  const Segmenter = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: 'grapheme' }) => { segment: (s: string) => Iterable<{ segment: string }> } }).Segmenter;
  if (Segmenter) for (const part of new Segmenter(undefined, { granularity: 'grapheme' }).segment(text)) return part.segment.toUpperCase();
  return text.match(/^\P{M}\p{M}*/u)?.[0].toUpperCase() ?? text[0];
}

/** What a finished job comes to, when the amount and the agreed rate are in the same unit; else null, and he types it. */
export function jobAmount(job: Pick<UnwrittenJob, 'quantity' | 'quantity_unit' | 'agreed_rate' | 'agreed_unit'>): number | null {
  if (job.agreed_rate == null || job.agreed_unit !== job.quantity_unit) return null;
  const amount = Math.round(Number(job.quantity) * Number(job.agreed_rate));
  return amount > 0 ? amount : null;
}

/** Money is due and the day he promised has come. */
export const isDueToday = (p: Pick<CreditPerson, 'balance' | 'promise_on'>, today: string) =>
  Number(p.balance) > 0 && !!p.promise_on && p.promise_on <= today;

/** Finds a person by name, village or number, the way it was typed. */
export function matchesPerson(p: Pick<CreditPerson, 'name' | 'village' | 'mobile'>, query: string): boolean {
  const words = query.trim().toLocaleLowerCase();
  if (!words) return true;
  const digits = words.replace(/\D/g, '');
  return [p.name, p.village].some((v) => v?.toLocaleLowerCase().includes(words)) || (digits.length >= 3 && !!p.mobile?.includes(digits));
}

/** A person as he is being typed in. */
export interface PersonDraft { name: string; mobile: string; village: string }
/** Ten digits, however the number was typed or pasted. */
export const cleanMobile = (text: string) => text.replace(/\D/g, '').slice(-10);
/** A name, and a number that is either empty or a real mobile number. */
export const personIsWhole = (p: PersonDraft) => !!p.name.trim() && (!p.mobile.trim() || /^[6-9]\d{9}$/.test(cleanMobile(p.mobile)));
