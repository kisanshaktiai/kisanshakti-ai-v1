import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  here: { lat: 16.8, lon: 74.1, accuracy: 20, source: 'gps' }, rpc: vi.fn(), prices: { fetchCrops: async () => [], fetchRankedPrices: async () => ({ data: [] }) }, cropName: (_: unknown, id?: string | null) => id ?? '',
}));
vi.mock('react-i18next', () => { const t = (key: string) => key; const i18n = { language: 'en' }; return { useTranslation: () => ({ t, i18n }) }; });
vi.mock('@/i18n/config', () => ({ default: { t: (key: string, o?: { n?: string; price?: string }) => [key, o?.n, o?.price].filter(Boolean).join(' '), exists: () => true, language: 'en' } }));
vi.mock('@/services/LocationService', () => ({ default: { getCurrentLocation: async () => mocks.here } }));
vi.mock('@/hooks/useOfflineStatus', () => ({ useOfflineStatus: () => true }));
vi.mock('@/hooks/useLands', () => ({ useLands: () => ({ lands: [] }) }));
vi.mock('@/hooks/useCropNames', () => ({ useCropNames: () => mocks.cropName }));
vi.mock('@/lib/cropNames', () => ({ loadCropIndex: async () => ({}), resolveCrop: () => null }));
vi.mock('@/hooks/useMarketPriceIntelligence', () => ({ useMarketPriceIntelligence: () => mocks.prices }));
vi.mock('@/components/crops/CropImage', () => ({ CropImage: () => null }));
vi.mock('@/components/land/LocationPickerSection', () => ({ LocationPickerSection: () => <p>village-picker</p> }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock('@/services/farmServicesService', () => ({ farmServicesService: { ratingTags: async () => [{ code: 'FRESH', label_en: 'Fresh' }] } }));
vi.mock('@/services/creditService', () => ({ creditService: { mine: async () => ({ currency: 'INR', accounts: [] }) } }));

import { SaleTab } from '@/components/sale/SaleTab';
import SellGoods from '@/pages/sale/SellGoods';
import SaleOrder from '@/pages/sale/SaleOrder';
import AccountBook from '@/pages/sale/AccountBook';
import GoodsPage from '@/pages/customer/GoodsPage';
import CustomerOrders from '@/pages/customer/CustomerOrders';
import SalePlace from '@/pages/sale/SalePlace';
import MarketRules from '@/pages/sale/MarketRules';
import OrderProblem from '@/pages/sale/OrderProblem';
import BookingRecord from '@/pages/sale/BookingRecord';
import { useProduceStore } from '@/stores/produceStore';

const score = { rating_count: 0, rating_average: null, farmer_average: null, sold: 0 };
const catalogue = {
  currency: 'INR', max_kg_per_unit: 200, horizon_days: 60, mandi_quintal_names: ['qtl'], mine: [],
  units: [{ code: 'KG', label_en: 'Kilo', base: 'KG', base_per_unit: 1 }, { code: 'CRATE', label_en: 'Crate', base: 'KG', base_per_unit: null }, { code: 'DOZEN', label_en: 'Dozen', base: 'PIECE', base_per_unit: 12 }],
  crops: [{ id: 'tomato', group: 'vegetables', units: ['KG', 'CRATE'] }], places: [{ land_id: 'l-1', land_name: 'Field', village: 'V' }],
};
const goods = { id: 'g-1', crop_id: 'tomato', group: 'vegetables', unit_code: 'CRATE', base: 'KG', base_per_unit: 20, left: 8, total: 10, stock_base: 160, price: 360, currency: 'INR', sells_loose: true, ready_on: '2020-01-01', pickup: true, delivery: false, place: 'V', distance_km: 6, status: 'LIVE', asks: false, shown: true, score, farmer_score: score };
const order = { id: 'o-1', item_id: 'g-1', crop_id: 'tomato', unit_code: 'CRATE', quantity: 2, base: 'KG', base_quantity: 40, unit_price: 360, amount: 720, currency: 'INR', way: 'PICKUP', needed_on: '2027-01-02', status: 'ASKED', expired: false, created_at: '2026-12-31T00:00:00Z', distance_km: 6, place: 'V', farmer_given_at: null, customer_got_at: null, customer_not_got_at: null, farmer_paid_at: null, customer_paid_at: null, payment_method: null, done_at: null, closed_by: null, my_stars: null, my_tags: [], my_goods_stars: null };
const book = { currency: 'INR', from: '2026-04-01', to: '2026-12-31', income: 720, expense: 2000, kinds: [{ type: 'expense', category: 'machinery', amount: 2000 }], lands: [], unpriced: [], to_come: 0, entries: [{ id: 'e-1', type: 'income', category: 'produce_sale', amount: 720, date: '2026-12-31', land_id: null, crop_name: 'tomato', note: null, payment_method: null, entry_source: 'harvest_sale', source_kind: 'PRODUCE_ORDER', service_code: null, service_family: null }] };

let answers: Record<string, unknown>;
const calls = (name: string) => mocks.rpc.mock.calls.filter(([n]) => n === name).map(([, a]) => a);
const show = async (path: string) => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/market" element={<SaleTab />} />
        <Route path="/app/market/sell" element={<SellGoods />} />
        <Route path="/app/market/sell/order/:orderId" element={<SaleOrder />} />
        <Route path="/app/account-book" element={<AccountBook />} />
        <Route path="/app/market/sell/order/:orderId/record" element={<BookingRecord role="FARMER" />} />
        <Route path="/customer/orders/:orderId/record" element={<BookingRecord role="CUSTOMER" />} />
        <Route path="/app/market/place" element={<SalePlace />} />
        <Route path="/app/market/rules" element={<MarketRules role="FARMER" />} />
        <Route path="/app/market/sell/order/:orderId/problem" element={<OrderProblem role="FARMER" />} />
        <Route path="/customer/rules" element={<MarketRules role="CUSTOMER" />} />
        <Route path="/customer/orders/:orderId/problem" element={<OrderProblem role="CUSTOMER" />} />
        <Route path="/customer/goods/:itemId" element={<GoodsPage />} />
        <Route path="/customer/orders" element={<CustomerOrders />} />
      </Routes>
    </MemoryRouter>,
  );
  await act(async () => { await Promise.resolve(); });
};
const button = (text: string) => screen.getByText(text).closest('button') as HTMLButtonElement;
const type = (id: string, value: string) => fireEvent.change(document.getElementById(id) as HTMLInputElement, { target: { value } });

beforeEach(() => {
  cleanup(); mocks.rpc.mockReset(); useProduceStore.setState({ available: null, mine: null, near: null, bought: null });
  answers = { produce_catalogue: catalogue, produce_my_sale: { currency: 'INR', score, items: [goods], orders: [order] }, produce_near: { is_set: true, horizon_days: 60, items: [goods] }, produce_my_orders: { orders: [] }, farm_account_book: book, farm_account_save: true, farm_account_take_out: true };
  mocks.rpc.mockImplementation(async (name: string) => {
    const a = answers[name] ?? (name.startsWith('produce_order') && name !== 'produce_order_farmer' ? { orders: [] } : answers.produce_my_sale);
    return a instanceof Error || (a as { code?: string })?.code ? { data: null, error: a } : { data: a, error: null };
  });
});

describe('farmer puts goods on sale', () => {
  it('asks the kilos of a crate and sends the measure, never a price per kilo of its own', async () => {
    await show('/app/market/sell');
    await waitFor(() => screen.getByText('sale.group.vegetables')); fireEvent.click(button('sale.group.vegetables')); fireEvent.click(button('tomato'));
    fireEvent.click(button('sale.unit.CRATE'));
    type('quantity', '10'); expect(button('provider.common.next').disabled).toBe(true);
    type('kilos', '20'); fireEvent.click(button('provider.common.next'));
    expect(button('provider.common.next').disabled).toBe(true);
    type('price', '360'); expect(screen.getByText('sale.priceOf ₹18')).toBeTruthy(); fireEvent.click(button('provider.common.next'));
    await act(async () => { fireEvent.click(button('sale.home.add')); });
    expect(calls('produce_item_add')[0].p).toMatchObject({ crop_id: 'tomato', unit_code: 'CRATE', kg_per_unit: '20', quantity: '10', price: '360', land_id: 'l-1', pickup: true, delivery: false, sells_loose: false });
  });
  it('asks the village when no land of his has one', async () => {
    answers.produce_catalogue = { ...catalogue, places: [] };
    await show('/app/market/sell'); await waitFor(() => screen.getByText('sale.group.vegetables')); fireEvent.click(button('sale.group.vegetables')); fireEvent.click(button('tomato')); fireEvent.click(button('sale.unit.KG'));
    type('quantity', '5'); fireEvent.click(button('provider.common.next')); type('price', '20'); fireEvent.click(button('provider.common.next'));
    expect(screen.getByText('village-picker')).toBeTruthy(); expect(button('sale.home.add').disabled).toBe(true);
  });
  it('says plainly that selling has not started on a server without it', async () => {
    answers.produce_my_sale = { code: 'PGRST202', message: 'x' };
    await show('/app/market'); await waitFor(() => screen.getByText('sale.home.notStarted')); expect(screen.queryByText('sale.home.add')).toBeNull();
  });
});

describe('one crop sold in several forms, and goods that are no crop', () => {
  const g = (code: string, crop_id: string | null, group: string, units: string[], feed: string[] = []) => ({ code, crop_id, group, units, names: { en: code.toLowerCase() }, hints: { en: `hint ${code}` }, feed_names: feed, picture: code.toLowerCase() });
  const many = {
    ...catalogue, mine: [{ crop_id: 'gram', land_id: 'l-1', land_name: 'Field', harvested: false }],
    units: [...catalogue.units, { code: 'PENDI', label_en: 'Sheaf', base: 'BUNCH', base_per_unit: 1, common: false }, { code: 'LITRE', label_en: 'Litre', base: 'LITRE', base_per_unit: 1, common: false }],
    crops: [...catalogue.crops, { id: 'gram', group: 'pulses', units: ['KG'] }, { id: 'cotton', group: 'cash_crops', units: ['KG'] }],
    goods: [g('LEAF', 'gram', 'vegetables', ['KG']), g('PLANT', 'gram', 'vegetables', ['PENDI', 'KG']), g('GRAIN', 'gram', 'pulses', ['KG'], ['feed grain']), g('KAPAS', 'cotton', 'cash_crops', ['KG']), g('MILK', null, 'farm_made', ['LITRE'])],
  };
  beforeEach(() => { answers.produce_catalogue = many; });
  const finish = async (unit: string, quantity: string) => {
    fireEvent.click(button(`sale.unit.${unit}`)); type('quantity', quantity); fireEvent.click(button('provider.common.next')); type('price', '8'); fireEvent.click(button('provider.common.next'));
    await act(async () => { fireEvent.click(button('sale.home.add')); });
    return calls('produce_item_add')[0].p;
  };
  it('asks which form, and sends it with its own measure', async () => {
    await show('/app/market/sell'); await waitFor(() => screen.getByText('gram')); fireEvent.click(button('gram'));
    expect(screen.getByText('sale.what.form')).toBeTruthy(); expect(screen.getByText('hint PLANT')).toBeTruthy(); fireEvent.click(button('plant'));
    expect(screen.queryByText('sale.unit.LITRE')).toBeNull();
    expect(await finish('PENDI', '25')).toMatchObject({ crop_id: 'gram', goods_code: 'PLANT', unit_code: 'PENDI', quantity: '25', land_id: 'l-1' });
  });
  it('does not ask when there is only one form', async () => {
    await show('/app/market/sell'); await waitFor(() => screen.getByText('sale.group.cash_crops')); fireEvent.click(button('sale.group.cash_crops')); fireEvent.click(button('cotton'));
    expect(screen.queryByText('sale.what.form')).toBeNull(); expect(await finish('KG', '5')).toMatchObject({ crop_id: 'cotton', goods_code: 'KAPAS' });
  });
  it('sells half a litre of goods that are no crop', async () => {
    await show('/app/market/sell'); await waitFor(() => screen.getByText('sale.group.farm_made')); fireEvent.click(button('sale.group.farm_made')); fireEvent.click(button('milk'));
    expect(await finish('LITRE', '4.5')).toMatchObject({ crop_id: null, goods_code: 'MILK', quantity: '4.5' });
  });
  it('a search for the crop finds all its forms at once', async () => {
    await show('/app/market/sell'); await waitFor(() => screen.getByText('sale.what.mine'));
    fireEvent.change(screen.getByPlaceholderText('sale.what.search'), { target: { value: 'gram' } }); expect(['leaf', 'plant', 'grain'].every((n) => screen.getByText(n))).toBe(true); expect(screen.queryByText('tomato')).toBeNull();
  });
  it('shows the mandi rate of exactly these goods', async () => {
    const asked: string[] = []; const before = mocks.prices.fetchRankedPrices;
    mocks.prices.fetchRankedPrices = (async ({ crop }: { crop: string }) => { asked.push(crop); return { data: [] }; }) as unknown as typeof before;
    await show('/app/market/sell'); await waitFor(() => screen.getByText('gram')); fireEvent.click(button('gram')); await act(async () => { fireEvent.click(button('leaf')); });
    expect(asked).toEqual([]); fireEvent.click(screen.getAllByRole('button')[0]);
    await act(async () => { fireEvent.click(button('grain')); }); expect(asked).toEqual(['feed grain']); mocks.prices.fetchRankedPrices = before;
  });
  it('asks once which form goods are that were put on sale before', async () => {
    answers.produce_my_sale = { currency: 'INR', score, orders: [], items: [{ ...goods, crop_id: 'gram', goods: null, goods_choices: [{ code: 'LEAF', names: { en: 'leaf' }, picture: 'leaf' }, { code: 'GRAIN', names: { en: 'grain' }, picture: null }] }] };
    await show('/app/market'); await waitFor(() => screen.getByText('sale.goods.which')); await act(async () => { fireEvent.click(button('grain')); });
    expect(calls('produce_item_change')[0]).toEqual({ p_item_id: 'g-1', p_change: 'GOODS', p_value: 'GRAIN' });
  });
});

describe('farmer answers a customer', () => {
  it('says yes, and never shows a number before that', async () => {
    await show('/app/market/sell/order/o-1'); await waitFor(() => screen.getByText('sale.order.yes'));
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    await act(async () => { fireEvent.click(button('sale.order.yes')); });
    expect(calls('produce_order_farmer')[0]).toMatchObject({ p_order_id: 'o-1', p_step: 'YES' });
  });
  it('asks once more before a no', async () => {
    await show('/app/market/sell/order/o-1'); await waitFor(() => screen.getByText('sale.order.no')); fireEvent.click(button('sale.order.no'));
    expect(calls('produce_order_farmer')).toHaveLength(0); await act(async () => { fireEvent.click(button('sale.order.no')); });
    expect(calls('produce_order_farmer')[0].p_step).toBe('NO');
  });
  it('writes how the money came', async () => {
    answers.produce_my_sale = { currency: 'INR', score, items: [], orders: [{ ...order, status: 'ACCEPTED', farmer_given_at: 'x', mobile: '9000000000', name: 'C' }] };
    await show('/app/market/sell/order/o-1'); await waitFor(() => screen.getByText('sale.order.upi')); await act(async () => { fireEvent.click(button('sale.order.upi')); });
    expect(calls('produce_order_farmer')[0]).toMatchObject({ p_step: 'PAID', p: { payment_method: 'UPI' } });
  });
});

describe('customer', () => {
  it('sees his own goods without an order button', async () => {
    answers.produce_near = { is_set: true, horizon_days: 60, items: [], mine: [{ ...goods, goods: { code: 'PLANT', names: { en: 'green plant' }, picture: 'plant' } }] };
    await show('/customer/goods/g-1'); await waitFor(() => screen.getByText('sale.customer.ownNote')); expect(screen.getAllByText('green plant').length).toBeGreaterThan(0); expect(screen.queryByText('sale.customer.book')).toBeNull(); expect(document.getElementById('want')).toBeNull();
  });
  it('orders loose kilos at the price he saw', async () => {
    await show('/customer/goods/g-1'); await waitFor(() => screen.getByText('sale.customer.book')); fireEvent.click(button('sale.unit.KG')); type('want', '15');
    await act(async () => { fireEvent.click(button('sale.customer.book')); });
    expect(calls('produce_order_create')[0].p).toMatchObject({ item_id: 'g-1', quantity: '15', loose: true, seen_price: 18, way: 'PICKUP' });
  });
  it('cannot ask for more than is left, or for half a crate', async () => {
    await show('/customer/goods/g-1'); await waitFor(() => screen.getByText('sale.customer.book'));
    type('want', '9'); expect(button('sale.customer.book').disabled).toBe(true); type('want', '1.5'); expect(button('sale.customer.book').disabled).toBe(true); type('want', '8'); expect(button('sale.customer.book').disabled).toBe(false);
  });
  it('rates the goods and the farmer together, only after he got them', async () => {
    answers.produce_my_orders = { orders: [{ ...order, status: 'DONE', customer_got_at: 'x', customer_paid_at: 'x', farmer_given_at: 'x', farmer_paid_at: 'x' }] };
    await show('/customer/orders'); await waitFor(() => screen.getByText('sale.rating.goodsQuestion'));
    const star = (group: string, n: number) => screen.getByRole('group', { name: group }).querySelectorAll('button')[n - 1];
    fireEvent.click(star('sale.rating.goodsQuestion', 5)); expect(button('sale.rating.send').disabled).toBe(true);
    fireEvent.click(star('sale.rating.farmerQuestion', 4)); await act(async () => { fireEvent.click(button('sale.rating.send')); });
    expect(calls('produce_order_customer')[0]).toMatchObject({ p_order_id: 'o-1', p_step: 'RATE', p: { stars: 5, farmer_stars: 4, tags: [] } });
  });
  it('shows no rating form while the farmer has not answered', async () => {
    answers.produce_my_orders = { orders: [order] }; await show('/customer/orders'); await waitFor(() => screen.getByText('sale.customer.waitsFarmer')); expect(screen.queryByText('sale.rating.goodsQuestion')).toBeNull();
  });
});

describe('place, time, rules and booking', () => {
  const yes = { terms: true, contact: true }, no = { terms: false, contact: false };
  const stall = { is_open: true, land_id: 'l-1', village_id: null, place: 'V', spot: 'temple', lat: null, lon: null, has_pin: false, weekdays: [1, 3], from: '07:00', to: '10:00', rest_until: null };
  const sale = { weekdays: [0, 1, 2, 3, 4, 5, 6], from: '00:00', to: '23:59' };
  const mine = (more: object) => { answers.produce_my_sale = { currency: 'INR', score, items: [goods], orders: [], agreed: yes, stall, ...more }; };
  const text = { version: 1, terms: false, contact: false, terms_at: null, contact_at: null, help_phone: null, help_email: null, fraud_phone: '1930', rules: { language: 'en', body: { lead: 'only a link', sub: 'between two', rules: [{ icon: 'goods', text: 'rule one' }], clauses: [{ title: 'clause one', text: 'long text' }] } }, permission: { language: 'en', body: { lead: 'show my number', sub: '', rules: [], clauses: [] } } };

  it('a closed sale says so, and sends him to the place first', async () => {
    mine({ stall: null }); await show('/app/market'); await waitFor(() => screen.getByText('sale.stall.closed')); fireEvent.click(button('sale.stall.start')); await waitFor(() => screen.getByText('sale.stall.where'));
  });
  it('a closed sale with a saved place opens with one tap', async () => {
    mine({ stall: { ...stall, is_open: false } }); await show('/app/market'); await waitFor(() => screen.getByText('sale.stall.closed')); await act(async () => { fireEvent.click(button('sale.stall.start')); });
    expect(calls('produce_stall_open')[0]).toEqual({ p_open: true });
  });
  it('an open sale can be closed, and the bookings of a day stand in the order of their tokens', async () => {
    mine({ orders: [{ ...order, id: 'o-2', status: 'ACCEPTED', token: 2 }, { ...order, status: 'ACCEPTED', token: 1 }] }); await show('/app/market'); await waitFor(() => screen.getByText('sale.stall.open'));
    expect(screen.getAllByLabelText(/sale\.booking\.token/).map((e) => e.textContent)).toEqual(['1', '2']); await act(async () => { fireEvent.click(screen.getByRole('switch', { name: 'sale.stall.switch' })); }); expect(calls('produce_stall_open')[0]).toEqual({ p_open: false });
  });
  it('a server without places shows no door at all', async () => {
    await show('/app/market'); await waitFor(() => screen.getByText('sale.home.add')); expect(screen.queryByText('sale.stall.closed')).toBeNull(); expect(screen.queryByText('sale.stall.open')).toBeNull();
  });
  it('saves place, days and hours, with a point only from the phone itself', async () => {
    mine({ stall: null }); await show('/app/market/place'); await waitFor(() => screen.getByText('sale.stall.where')); expect(button('sale.stall.start').disabled).toBe(true);
    fireEvent.click(button('sale.stall.usual.morning')); mocks.here = { ...mocks.here, source: 'default' }; await act(async () => { fireEvent.click(button('sale.stall.pin')); }); expect(screen.getByText('sale.stall.pinFailed')).toBeTruthy();
    mocks.here = { ...mocks.here, source: 'gps' }; await act(async () => { fireEvent.click(button('sale.stall.pin')); }); await act(async () => { fireEvent.click(button('sale.stall.start')); });
    expect(calls('produce_stall_save')[0].p).toMatchObject({ land_id: 'l-1', village_id: null, lat: 16.8, lon: 74.1, from: '07:00', to: '10:00' });
  });
  it('he cannot close before he opens', async () => {
    mine({ stall: { ...stall, from: '10:00', to: '07:00' } }); await show('/app/market/place'); await waitFor(() => screen.getByText('sale.errors.SALE_TIME_INVALID')); expect(button('sale.save').disabled).toBe(true);
  });
  it('a farmer who has not agreed meets the rules before he can add goods', async () => {
    mine({ agreed: no, items: [], stall: null }); answers.produce_terms = text; await show('/app/market'); await waitFor(() => screen.getByText('sale.home.add')); fireEvent.click(button('sale.home.add')); await waitFor(() => screen.getByText('only a link'));
    expect(button('sale.rules.agree').disabled).toBe(true); fireEvent.click(screen.getByRole('checkbox')); answers.produce_agree = { ...text, terms: true, terms_at: '2027-01-01T00:00:00Z' }; await act(async () => { fireEvent.click(button('sale.rules.agree')); });
    expect(calls('produce_agree')[0]).toMatchObject({ p_role: 'FARMER', p_kind: 'TERMS', p_agreed: true, p_version: 1, p_language: 'en' });
    // the permission to show the number is a question of its own
    await waitFor(() => screen.getByText('show my number')); answers.produce_agree = { ...text, terms: true, contact: true }; await act(async () => { fireEvent.click(button('sale.rules.allow')); });
    expect(calls('produce_agree')[1]).toMatchObject({ p_kind: 'CONTACT', p_agreed: true });
  });
  it('a customer who has not agreed meets the rules, and nothing is booked', async () => {
    answers.produce_near = { is_set: true, horizon_days: 60, booking_days: 14, agreed: no, items: [{ ...goods, sale }] }; answers.produce_terms = text; await show('/customer/goods/g-1'); await waitFor(() => screen.getByText('sale.customer.book')); type('want', '1');
    await act(async () => { fireEvent.click(button('sale.customer.book')); }); await waitFor(() => screen.getByText('only a link')); expect(calls('produce_order_create')).toHaveLength(0);
  });
  it('a customer can book only on a day on which the farmer sells', async () => {
    const weekday = (new Date().getDay() + 2) % 7; answers.produce_near = { is_set: true, horizon_days: 60, booking_days: 14, agreed: yes, items: [{ ...goods, sale: { ...sale, weekdays: [weekday] } }] };
    await show('/customer/goods/g-1'); await waitFor(() => screen.getByText('sale.customer.book')); expect(screen.getByRole('group', { name: 'sale.customer.whichDay' }).querySelectorAll('button')).toHaveLength(2); type('want', '1');
    await act(async () => { fireEvent.click(button('sale.customer.book')); }); expect(new Date(`${calls('produce_order_create')[0].p.needed_on}T00:00:00`).getDay()).toBe(weekday);
  });
  it('the customer sees his token, the hours and the place', async () => {
    answers.produce_my_orders = { orders: [{ ...order, status: 'ACCEPTED', token: 7, mobile: '9000000000', name: 'F', sale: { from: '07:00', to: '10:00', spot: 'temple', changed: true }, deal: 1, first_deals: 3, can_report: true }] }; await show('/customer/orders');
    await waitFor(() => screen.getByText('7')); expect(screen.getByText('V · temple')).toBeTruthy(); expect(screen.getByText('sale.booking.changed')).toBeTruthy(); expect(screen.getByText('sale.safe.noAdvance.CUSTOMER')).toBeTruthy();
  });
  it('"did not come" is asked once more', async () => {
    mine({ orders: [{ ...order, status: 'ACCEPTED', may_miss: true }] }); await show('/app/market/sell/order/o-1'); await waitFor(() => screen.getByText('sale.order.notCame')); fireEvent.click(button('sale.order.notCame')); expect(calls('produce_order_farmer')).toHaveLength(0);
    await act(async () => { fireEvent.click(button('sale.order.notCameYes')); }); expect(calls('produce_order_farmer')[0]).toMatchObject({ p_step: 'NOT_CAME' });
  });
  it('a problem is sent with one tap, and the other person can be stopped', async () => {
    mine({ orders: [{ ...order, status: 'ACCEPTED', can_report: true }] }); answers.produce_terms = text; await show('/app/market/sell/order/o-1/problem'); await waitFor(() => screen.getByText('sale.problem.reason.NOT_PAID')); expect(button('sale.problem.send').disabled).toBe(true);
    fireEvent.click(button('sale.problem.reason.NOT_PAID')); fireEvent.click(screen.getByRole('switch')); await act(async () => { fireEvent.click(button('sale.problem.send')); });
    expect(calls('produce_report')[0]).toMatchObject({ p_order_id: 'o-1', p_side: 'FARMER', p_reason: 'NOT_PAID', p_block: true });
  });
});

describe('token and record', () => {
  const day = (k: number) => { const d = new Date(); d.setDate(d.getDate() + k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const b = (id: string, token: number, more: object = {}) => ({ ...order, id, status: 'ACCEPTED', token, booking_no: `KIS000012-${token}`, name: `C${token}`, mobile: '9000000000', needed_on: day(0), ...more });
  const mine = (orders: object[]) => { answers.produce_my_sale = { currency: 'INR', score, items: [goods], orders }; };

  it('typing the token shows that one booking, and "given" is one tap', async () => {
    mine([b('o-2', 57), b('o-1', 55), b('o-3', 58, { needed_on: day(1) })]); await show('/app/market'); await waitFor(() => screen.getByLabelText('sale.booking.find'));
    expect(screen.getAllByLabelText(/sale\.booking\.token/).map((e) => e.textContent)).toEqual(['55', '57', '58']);
    fireEvent.change(screen.getByLabelText('sale.booking.find'), { target: { value: '5a7' } }); await waitFor(() => screen.getByText('C57')); expect(screen.queryByText('C55')).toBeNull();
    await act(async () => { fireEvent.click(button('sale.order.given')); }); expect(calls('produce_order_farmer')[0]).toMatchObject({ p_order_id: 'o-2', p_step: 'GIVEN' });
  });
  it('a token nobody has says so, and an earlier booking is found without "given"', async () => {
    mine([b('o-2', 57), b('o-1', 55), b('o-9', 12, { status: 'DONE', my_stars: 5 })]); await show('/app/market'); await waitFor(() => screen.getByLabelText('sale.booking.find'));
    fireEvent.change(screen.getByLabelText('sale.booking.find'), { target: { value: '99' } }); expect(screen.getByText(/sale\.booking\.notFound/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('sale.booking.find'), { target: { value: '12' } }); expect(screen.getByText('C12')).toBeTruthy(); expect(screen.queryByText('sale.order.given')).toBeNull();
  });
  it('one booking needs no search', async () => { mine([b('o-1', 55)]); await show('/app/market'); await waitFor(() => screen.getByText('C55')); expect(screen.queryByLabelText('sale.booking.find')).toBeNull(); });
  it('the customer sees the large token and the full one', async () => {
    answers.produce_my_orders = { orders: [b('o-1', 57)] }; await show('/customer/orders'); await waitFor(() => screen.getByText('sale.booking.yourToken')); expect(screen.getAllByText((_, e) => e?.tagName === 'SPAN' && e.textContent === 'KIS000012-57').length).toBeGreaterThan(0);
    answers.produce_order_record = { id: 'o-1', booking_no: 'KIS000012-57', token: 57, status: 'ACCEPTED', events: [{ at: '2027-01-02T03:44:00Z', who: 'CUSTOMER', what: 'BOOKED', detail: { quantity: 2, unit_code: 'KG', amount: 120, currency: 'INR' } }, { at: '2027-01-03T02:00:00Z', who: 'FARMER', what: 'GIVEN', detail: {} }, { at: '2027-01-03T02:10:00Z', who: 'CUSTOMER', what: 'NOT_GOT', detail: {} }, { at: '2027-01-03T02:20:00Z', who: 'SYSTEM', what: 'SOMETHING_LATER', detail: {} }] };
    await act(async () => { fireEvent.click(screen.getByText('sale.record.link')); }); await waitFor(() => screen.getByText('sale.record.what.BOOKED')); expect(calls('produce_order_record')[0]).toEqual({ p_order_id: 'o-1', p_side: 'CUSTOMER' });
    // "not received" takes back "given": it is still to come
    expect(screen.getAllByText('sale.record.what.GIVEN')).toHaveLength(2); expect(screen.getByText('sale.record.what.NOT_GOT')).toBeTruthy(); expect(screen.getByText('sale.record.what.MONEY')).toBeTruthy();
  });
  it('the record opened by itself also keeps the bookings tab in the bar', async () => { answers.produce_order_record = { id: 'o-1', booking_no: 'KIS000012-57', token: 57, status: 'DONE', events: [] }; useProduceStore.setState({ available: null }); await show('/customer/orders/o-1/record'); await waitFor(() => expect(useProduceStore.getState().available).toBe(true)); });
  it('without a full number there is no record to open', async () => { answers.produce_my_orders = { orders: [b('o-1', 1, { booking_no: undefined })] }; await show('/customer/orders'); await waitFor(() => screen.getByText('sale.booking.yourToken')); expect(screen.queryByText('sale.record.link')).toBeNull(); });
});

describe('account book', () => {
  it('shows what is short, and a sale line can be taken out but not changed', async () => {
    await show('/app/account-book'); await waitFor(() => screen.getByText('sale.account.short')); expect(screen.getByText('₹1,280')).toBeTruthy();
    fireEvent.click(screen.getByText('+₹720').closest('button')!); expect(screen.queryByText('sale.account.change')).toBeNull();
    await act(async () => { fireEvent.click(button('sale.account.takeOut')); }); expect(calls('farm_account_take_out')[0]).toEqual({ p_entry_id: 'e-1', p_out: true }); await waitFor(() => screen.getByText('sale.account.putBack'));
  });
  it('writes his own expense', async () => {
    await show('/app/account-book'); await waitFor(() => screen.getByText('sale.account.addExpense')); fireEvent.click(button('sale.account.addExpense'));
    fireEvent.click(button('sale.account.kind.labor')); type('amount', '600'); await act(async () => { fireEvent.click(button('sale.save')); });
    expect(calls('farm_account_save')[0].p).toMatchObject({ type: 'expense', category: 'labor', amount: '600' });
  });
});
