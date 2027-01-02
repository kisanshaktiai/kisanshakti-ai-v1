import i18n from '@/i18n/config';
import type { MarketPrice } from '@/hooks/useMarketPriceIntelligence';
import type { Agreed, BookingEvent, Goods, GoodsScore, NearGoods, ProduceBase, ProduceOrder, SaleHours } from '@/services/produceService';
import { formatMoney, numberLocale, weekdayName } from '@/lib/providerText';
import { dayValue, plainNumber } from '@/lib/farmServicesText';

/**
 * Words, amounts and pictures of the produce sale. Every word comes from the
 * "sale" bundle; the measures themselves come from the database.
 */

const UNIT_PICTURES = new Set(['KG', 'CRATE', 'SACK', 'BOX', 'QUINTAL', 'DOZEN', 'PIECE', 'BUNCH', 'PENDI', 'LITRE', 'HUNDRED']);
/** Measures that are the plain measure under another word: nothing is worked out for them. */
const PLAIN = new Set(['PENDI']);
/** The picture of a measure; scales for grams, a loaded tempo for a tonne and for a measure added later. */
export const unitPicture = (code: string) => `/service-pictures/${UNIT_PICTURES.has(code) ? `unit_${code.toLowerCase()}` : code === 'GRAM' ? 'unit_kg' : 'tempo'}.webp`;
/** The goods' own picture, or null when the photo of the crop is used. */
export const goodsPicture = (goods: Goods | null | undefined) => (!goods?.picture ? null : /^https:\/\//.test(goods.picture) ? goods.picture : `/goods-pictures/${goods.picture}.webp`);
/** Goods that can be half a measure: weighed or poured. */
export const canBeHalf = (base: ProduceBase) => base === 'KG' || base === 'LITRE';

export const unitName = (code: string, fallback?: string) => i18n.t(`sale.unit.${code}`, { defaultValue: fallback ?? code });

/** "10 crates", "1 crate". */
export const amountOf = (quantity: number, unit: string) =>
  i18n.t(`sale.amount.${unit}`, { count: Number(quantity), n: plainNumber(Number(quantity)), defaultValue: `${plainNumber(Number(quantity))} ${unitName(unit)}` });

/** "₹360 a crate". */
export const priceOf = (price: number, unit: string, currency: string) => i18n.t('sale.priceOf', { price: formatMoney(Number(price), currency), unit: unitName(unit) });

/** Price of one kilo (or piece) when the measure holds more than one; null when it is that already. */
export function basePrice(price: number, basePerUnit: number): number | null {
  if (!(price > 0) || !(basePerUnit > 1)) return null;
  const value = Math.round((price / basePerUnit) * 100) / 100;
  return value > 0 ? value : null;
}

/** The price a customer compares: per kilo for weighed goods; dozens, pieces and bunches as the farmer sells them. */
export function shownPrice(goods: Pick<NearGoods, 'price' | 'base' | 'base_per_unit' | 'unit_code'>): { price: number; unit: string; perKilo: boolean } {
  const each = goods.base === 'KG' ? basePrice(Number(goods.price), Number(goods.base_per_unit)) : null;
  return each != null ? { price: each, unit: goods.base, perKilo: true } : { price: Number(goods.price), unit: goods.unit_code, perKilo: false };
}

/** "200 kilos · 2 quintals": the same goods in the plain measure, and in quintals once there is one. Empty when nothing new is said. */
export function inBase(baseQuantity: number, base: ProduceBase, unit: string): string {
  const parts: string[] = [];
  if (unit !== base && !PLAIN.has(unit)) parts.push(amountOf(baseQuantity, base));
  if (base === 'KG' && unit !== 'QUINTAL' && unit !== 'TONNE' && baseQuantity >= 100) parts.push(amountOf(baseQuantity / 100, 'QUINTAL'));
  return parts.join(' · ');
}

const dayPart = (hour: number) => (hour < 4 || hour >= 20 ? 'night' : hour < 12 ? 'morning' : hour < 16 ? 'noon' : 'evening');
const clockParts = (clock: string) => {
  const [h, m] = clock.split(':').map(Number);
  return { part: dayPart(h), time: `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}` };
};
/** "7 to 9 in the morning", said the way people say it. */
export function hoursText(hours: Pick<SaleHours, 'from' | 'to'>): string {
  const a = clockParts(hours.from), b = clockParts(hours.to);
  return i18n.t('sale.time.range', { from: i18n.t(`sale.time.from.${a.part}`, { time: a.time }), to: i18n.t(`sale.time.${a.part === b.part ? 'same' : 'from'}.${b.part}`, { time: b.time }) });
}
/** "Every day", or the days he sells, Monday first. */
export const weekdaysText = (weekdays: number[]) =>
  weekdays.length === 7 ? i18n.t('sale.stall.everyDay') : [1, 2, 3, 4, 5, 6, 0].filter((d) => weekdays.includes(d)).map(weekdayName).join(', ');

const localDay = (value: string) => new Date(`${value.slice(0, 10)}T00:00:00`);
/** "Today", "Tomorrow", else the weekday and the date. */
export function dayText(value: string): { name: string; date: string } {
  const date = new Intl.DateTimeFormat(numberLocale(), { day: 'numeric', month: 'short' }).format(localDay(value));
  return { name: value === dayValue(0) ? i18n.t('sale.time.today') : value === dayValue(1) ? i18n.t('sale.time.tomorrow') : weekdayName(localDay(value).getDay()), date };
}
/** "2 Jan, 9:14 in the morning": when something happened, by the clock of this phone. */
export function momentText(at: string): string {
  const when = new Date(at);
  const c = clockParts(`${when.getHours()}:${when.getMinutes()}`);
  return `${new Intl.DateTimeFormat(numberLocale(), { day: 'numeric', month: 'short' }).format(when)}, ${i18n.t(`sale.time.from.${c.part}`, { time: c.time })}`;
}
/** What is still to happen with a running booking. "I did not get it" takes back "given". */
export function stepsToCome(events: Pick<BookingEvent, 'what'>[]): string[] {
  const last = (what: string) => events.map((e) => e.what).lastIndexOf(what);
  return ['GIVEN', 'GOT', 'PAID', 'MONEY'].filter((what) => last(what) < 0 || (what === 'GIVEN' && last('NOT_GOT') > last('GIVEN')));
}
/** The next days on which these goods can be taken: he sells that day and his time is not over. */
export function bookingDays(goods: Pick<NearGoods, 'ready_on' | 'sale'>, ahead: number, limit = 6): string[] {
  const now = new Date();
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const today = dayValue(0);
  const first = goods.ready_on > today ? Math.round((localDay(goods.ready_on).getTime() - localDay(today).getTime()) / 86_400_000) : 0;
  const days: string[] = [];
  for (let i = first; i <= first + ahead && days.length < limit; i += 1) {
    const day = dayValue(i);
    if (goods.sale && (!goods.sale.weekdays.includes(localDay(day).getDay()) || (i === 0 && clock >= goods.sale.to))) continue;
    days.push(day);
  }
  return days;
}

/** The rules and the permission are both agreed. A server without them asks for nothing. */
export const hasAgreed = (agreed: Agreed | undefined) => !agreed || (agreed.terms && agreed.contact);
/** The word for how an order stands; a booking that ended without a deal says why. */
export const statusKey = (o: Pick<ProduceOrder, 'status' | 'expired' | 'close_reason'>) => `sale.status.${o.expired ? 'EXPIRED' : o.close_reason ?? o.status}`;

/** Error text of a sale or account call. */
export function saleErrorMessage(error: unknown): string {
  const code = (error as { code?: string } | null | undefined)?.code ?? '';
  const key = `sale.errors.${code}`;
  return code && i18n.exists(key) ? i18n.t(key) : i18n.t('sale.errors.generic');
}

/** "4.6", or null while there are too few ratings. */
export const scoreText = (average: number | null | undefined) =>
  average == null ? null : new Intl.NumberFormat(numberLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Number(average));

/** The score shown on goods: these goods' own stars, else the farmer's for all his goods. */
export const bestScore = (goods: Pick<NearGoods, 'score' | 'farmer_score'>): GoodsScore => (goods.score.rating_average != null ? goods.score : goods.farmer_score);

export interface MandiRate { market: string; price: number; date: string }
/**
 * The nearest mandis' newest wholesale rate per kilo. Only rates the feed
 * gives per quintal: other units are not the same thing in every market. The
 * list arrives nearest first.
 */
export function mandiRates(prices: MarketPrice[], quintalNames: string[], limit = 3): MandiRate[] {
  const byMarket = new Map<string, MandiRate>();
  for (const p of prices) {
    const price = Number(p.modal_price || p.price_per_unit);
    if (!(price > 0) || !quintalNames.includes((p.unit ?? '').trim())) continue;
    const known = byMarket.get(p.market_location);
    if (!known) {
      if (byMarket.size < limit) byMarket.set(p.market_location, { market: p.market_location, price: Math.round(price) / 100, date: p.price_date });
    } else if (p.price_date > known.date) byMarket.set(p.market_location, { ...known, price: Math.round(price) / 100, date: p.price_date });
  }
  return [...byMarket.values()];
}

export type OrderPlace = 'ask' | 'open' | 'rate' | 'past';
/** Which pile an order belongs to, for the person looking at it. */
export function orderPlace(o: ProduceOrder, side: 'FARMER' | 'CUSTOMER'): OrderPlace {
  if (o.status === 'ASKED' && !o.expired) return 'ask';
  if (o.status === 'ACCEPTED') return 'open';
  if (o.status === 'DONE' && (side === 'FARMER' ? o.my_stars : o.my_goods_stars) == null) return 'rate';
  return 'past';
}

/** The period of the account book: this month, the last three months, or the farm year from April. */
export type AccountPeriod = 'month' | 'quarter' | 'year';
export function periodDays(period: AccountPeriod, today: string): { from: string; to: string } {
  const [y, m] = today.split('-').map(Number);
  const first = (year: number, month: number) => `${year}-${String(month).padStart(2, '0')}-01`;
  if (period === 'month') return { from: first(y, m), to: today };
  if (period === 'quarter') return { from: m > 2 ? first(y, m - 2) : first(y - 1, m + 10), to: today };
  return { from: first(m >= 4 ? y : y - 1, 4), to: today };
}
