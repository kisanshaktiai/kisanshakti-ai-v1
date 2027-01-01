import i18n from '@/i18n/config';
import type { MarketPrice } from '@/hooks/useMarketPriceIntelligence';
import type { Goods, GoodsScore, NearGoods, ProduceBase, ProduceOrder } from '@/services/produceService';
import { formatMoney, numberLocale } from '@/lib/providerText';
import { plainNumber } from '@/lib/farmServicesText';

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
