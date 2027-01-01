import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(), prices: { fetchCrops: async () => [], fetchRankedPrices: async () => ({ data: [] }) }, cropName: (_: unknown, id?: string | null) => id ?? '',
}));
vi.mock('react-i18next', () => { const t = (key: string) => key; const i18n = { language: 'en' }; return { useTranslation: () => ({ t, i18n }) }; });
vi.mock('@/i18n/config', () => ({ default: { t: (key: string, o?: { n?: string; price?: string }) => [key, o?.n, o?.price].filter(Boolean).join(' '), exists: () => true, language: 'en' } }));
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
    await show('/customer/goods/g-1'); await waitFor(() => screen.getByText('sale.customer.ownNote')); expect(screen.getAllByText('green plant').length).toBeGreaterThan(0); expect(screen.queryByText('sale.customer.ask')).toBeNull(); expect(document.getElementById('want')).toBeNull();
  });
  it('orders loose kilos at the price he saw', async () => {
    await show('/customer/goods/g-1'); await waitFor(() => screen.getByText('sale.customer.ask')); fireEvent.click(button('sale.unit.KG')); type('want', '15');
    await act(async () => { fireEvent.click(button('sale.customer.ask')); });
    expect(calls('produce_order_create')[0].p).toMatchObject({ item_id: 'g-1', quantity: '15', loose: true, seen_price: 18, way: 'PICKUP' });
  });
  it('cannot ask for more than is left, or for half a crate', async () => {
    await show('/customer/goods/g-1'); await waitFor(() => screen.getByText('sale.customer.ask'));
    type('want', '9'); expect(button('sale.customer.ask').disabled).toBe(true); type('want', '1.5'); expect(button('sale.customer.ask').disabled).toBe(true); type('want', '8'); expect(button('sale.customer.ask').disabled).toBe(false);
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
