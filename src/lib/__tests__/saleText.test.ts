import { describe, expect, it } from 'vitest';
import { basePrice, mandiRates, orderPlace, periodDays, shownPrice } from '@/lib/saleText';
import type { MarketPrice } from '@/hooks/useMarketPriceIntelligence';
import type { ProduceOrder } from '@/services/produceService';

const rate = (market_location: string, modal_price: number, unit: string, price_date = '2026-12-30') => ({ id: market_location + price_date, crop_name: 'x', market_location, modal_price, price_per_unit: modal_price, unit, price_date, district: '', state: '' }) as MarketPrice;
const order = (x: Partial<ProduceOrder>) => ({ status: 'ASKED', expired: false, my_stars: null, my_goods_stars: null, ...x }) as ProduceOrder;

describe('produce sale: price and measure', () => {
  it('works out the price of one kilo from a crate, sack or quintal', () => {
    expect(basePrice(360, 20)).toBe(18);
    expect(basePrice(4500, 100)).toBe(45);
    expect(basePrice(100, 30)).toBe(3.33);
  });
  it('says nothing more when the measure is the kilo itself, or the price would round to nothing', () => {
    expect(basePrice(18, 1)).toBeNull();
    expect(basePrice(0.1, 100)).toBeNull();
  });
  it('shows weighed goods per kilo, and dozens as the farmer sells them', () => {
    expect(shownPrice({ price: 360, base: 'KG', base_per_unit: 20, unit_code: 'CRATE' })).toEqual({ price: 18, unit: 'KG', perKilo: true });
    expect(shownPrice({ price: 50, base: 'PIECE', base_per_unit: 12, unit_code: 'DOZEN' })).toEqual({ price: 50, unit: 'DOZEN', perKilo: false });
  });
});

describe('mandi rates beside the farmer\'s price', () => {
  it('takes only rates per quintal, nearest markets first, each market\'s newest day', () => {
    const list = [rate('A', 2000, 'qtl', '2026-12-29'), rate('A', 2100, 'qtl'), rate('B', 8, 'piece'), rate('C', 900, 'qtl'), rate('D', 1200, 'qtl'), rate('E', 1500, 'qtl')];
    expect(mandiRates(list, ['qtl'])).toEqual([{ market: 'A', price: 21, date: '2026-12-30' }, { market: 'C', price: 9, date: '2026-12-30' }, { market: 'D', price: 12, date: '2026-12-30' }]);
  });
  it('compares nothing when the feed names no quintal', () => expect(mandiRates([rate('A', 2000, 'x')], ['qtl'])).toEqual([]));
});

describe('orders and periods', () => {
  it('puts an order where it belongs for each side', () => {
    expect(orderPlace(order({}), 'FARMER')).toBe('ask');
    expect(orderPlace(order({ expired: true }), 'FARMER')).toBe('past');
    expect(orderPlace(order({ status: 'ACCEPTED' }), 'CUSTOMER')).toBe('open');
    expect(orderPlace(order({ status: 'DONE', my_stars: 5 }), 'FARMER')).toBe('past');
    expect(orderPlace(order({ status: 'DONE', my_stars: 5 }), 'CUSTOMER')).toBe('rate');
  });
  it('counts the farm year from April, and three months across new year', () => {
    expect(periodDays('year', '2026-12-31').from).toBe('2026-04-01');
    expect(periodDays('year', '2027-02-10').from).toBe('2026-04-01');
    expect(periodDays('quarter', '2027-01-10').from).toBe('2026-11-01');
    expect(periodDays('quarter', '2026-12-31').from).toBe('2026-10-01');
    expect(periodDays('month', '2026-12-31')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });
});
