/**
 * Farmers sell their own produce to customers near them (migrations
 * 20261231160000 and 20270101090000). Every call is one database function that knows the person
 * from the session token: a farmer sees his own goods and orders, a customer
 * the goods inside his area and his own orders. Name and number come only in
 * an order the farmer said yes to.
 *
 * New goods and new orders carry an id made on the phone, so a tap that is
 * sent twice on a weak network is written once.
 */
import { supabase } from '@/integrations/supabase/client';
import { useProduceStore } from '@/stores/produceStore';

export type ProduceBase = 'KG' | 'PIECE' | 'BUNCH' | 'LITRE';
/** What exactly is sold: one crop can be several goods, and some goods are no crop of the list. */
export interface Goods {
  code: string;
  /** Name by language code; English is always there. */
  names: Record<string, string>;
  /** A picture shipped with the app or a full address; null: the photo of the crop. */
  picture: string | null;
}
export interface SaleGoods extends Goods {
  crop_id: string | null;
  group: string;
  units: string[];
  /** One short line that tells the goods of one crop apart. */
  hints: Record<string, string> | null;
  /** The mandi feed's names for exactly these goods. */
  feed_names: string[];
}
export interface ProduceUnit {
  code: string;
  label_en: string;
  base: ProduceBase;
  /** Kilos, pieces or bunches in one; null when it differs, so the farmer is asked for the kilos. */
  base_per_unit: number | null;
  /** false: offered only for goods that are sold that way (litre, sheaf). Not sent by an older server. */
  common?: boolean;
}
export interface SaleCatalogue {
  currency: string;
  max_kg_per_unit: number;
  horizon_days: number;
  /** How the mandi feed writes "quintal". */
  mandi_quintal_names: string[];
  units: ProduceUnit[];
  crops: { id: string; group: string; units: string[] }[];
  /** Not sent by a server without the goods; then crops are sold as before. */
  goods?: SaleGoods[];
  mine: { crop_id: string; land_id: string; land_name: string | null; harvested: boolean }[];
  places: { land_id: string; land_name: string | null; village: string }[];
}

/** Shown ratings only; an average is null below the minimum count. */
export interface GoodsScore { rating_count: number; rating_average: number | null; farmer_average: number | null; sold: number }
export interface CustomerScore { rating_count: number; rating_average: number | null; bought: number }

interface GoodsBase {
  id: string;
  crop_id: string | null;
  goods?: Goods | null;
  unit_code: string;
  base: ProduceBase;
  base_per_unit: number;
  left: number;
  price: number;
  currency: string;
  sells_loose: boolean;
  ready_on: string;
  pickup: boolean;
  delivery: boolean;
  place: string;
  score: GoodsScore;
}
/** The farmer's own goods. */
export interface MyGoods extends GoodsBase {
  total: number;
  status: 'LIVE' | 'PAUSED';
  /** "Is it still there?" waits for an answer. */
  asks: boolean;
  /** Put on sale before the goods were known: the farmer is asked which of these it is. */
  goods_choices?: Goods[] | null;
  /** Customers can see it now. */
  shown: boolean;
}
/** Goods as a customer sees them. */
export interface NearGoods extends GoodsBase {
  group: string;
  stock_base: number;
  distance_km: number;
  farmer_score: GoodsScore;
}

export interface ProduceOrder {
  id: string;
  item_id: string;
  crop_id: string | null;
  goods?: Goods | null;
  unit_code: string;
  quantity: number;
  base: ProduceBase;
  base_quantity: number;
  unit_price: number;
  amount: number;
  currency: string;
  way: 'PICKUP' | 'DELIVERY';
  needed_on: string;
  status: 'ASKED' | 'ACCEPTED' | 'DONE' | 'DECLINED' | 'CANCELLED';
  /** Nobody answered in time; it can only be put away. */
  expired: boolean;
  created_at: string;
  distance_km: number | null;
  place: string | null;
  farmer_given_at: string | null;
  customer_got_at: string | null;
  customer_not_got_at: string | null;
  farmer_paid_at: string | null;
  customer_paid_at: string | null;
  payment_method: string | null;
  done_at: string | null;
  closed_by: 'FARMER' | 'CUSTOMER' | null;
  name?: string | null;
  mobile?: string | null;
  lat?: number | null;
  lon?: number | null;
  my_stars: number | null;
  my_tags: string[];
  /** The customer's stars for the goods (customer side). */
  my_goods_stars?: number | null;
  got_stars?: number | null;
  got_goods_stars?: number | null;
  got_tags?: string[];
  /** The customer's score (farmer side). */
  score?: CustomerScore;
}

export interface MySale { currency: string; score: GoodsScore; items: MyGoods[]; orders: ProduceOrder[] }
export interface NearList { is_set: boolean; horizon_days?: number; items: NearGoods[];
  /** The customer's own goods, when he is a farmer too: shown, not ordered. */
  mine?: NearGoods[] }

export interface NewGoods {
  id: string; crop_id: string | null; goods_code: string | null; land_id: string | null; village_id: string | null;
  unit_code: string; kg_per_unit: string | null; quantity: string; price: string; sells_loose: boolean;
  ready_on: string; pickup: boolean; delivery: boolean;
}
export interface NewOrder { id: string; item_id: string; quantity: string; loose: boolean; way: 'PICKUP' | 'DELIVERY'; needed_on: string; seen_price: number }

export const SALE_CODES = [
  'NOT_AUTHENTICATED', 'CUSTOMER_ROLE_NOT_ACTIVE', 'SALE_DISABLED', 'SALE_INPUT_INVALID', 'SALE_CROP_NOT_ALLOWED', 'SALE_UNIT_INVALID', 'SALE_WEIGHT_INVALID',
  'SALE_QUANTITY_INVALID', 'SALE_PRICE_INVALID', 'SALE_PRICE_CHANGED', 'SALE_DATE_INVALID', 'SALE_PLACE_NEEDED', 'SALE_AREA_NEEDED', 'SALE_LIMIT_REACHED',
  'SALE_ITEM_NOT_FOUND', 'SALE_ORDER_NOT_FOUND', 'SALE_ORDER_CLOSED', 'SALE_ORDER_RUNNING', 'SALE_STOCK_SHORT', 'SALE_RATING_CLOSED', 'RATING_INVALID', 'RATING_TAG_UNKNOWN',
  'ACCOUNT_DISABLED', 'ACCOUNT_INPUT_INVALID', 'ACCOUNT_AMOUNT_INVALID', 'ACCOUNT_DATE_INVALID', 'ACCOUNT_LIMIT_REACHED', 'ACCOUNT_ENTRY_NOT_FOUND', 'ACCOUNT_ENTRY_LOCKED',
] as const;
/** SALE_NOT_READY: this server does not have the sale (yet). */
export type SaleErrorCode = (typeof SALE_CODES)[number] | 'SALE_NOT_READY' | 'SALE_UNAVAILABLE';

export class SaleError extends Error {
  code: SaleErrorCode;
  constructor(code: SaleErrorCode) {
    super(code);
    this.code = code;
  }
}
/** The server has no such feature, or it is switched off: the screens show what they showed before. */
export const isSwitchedOff = (error: unknown) => ['SALE_NOT_READY', 'SALE_DISABLED', 'ACCOUNT_DISABLED'].includes((error as Partial<SaleError> | null)?.code ?? '');

function toError(error: unknown): SaleError {
  const { message, code } = (error ?? {}) as { message?: unknown; code?: unknown };
  if (code === 'PGRST202') return new SaleError('SALE_NOT_READY');
  const text = typeof message === 'string' ? message : '';
  return new SaleError(SALE_CODES.find((c) => text.includes(c)) ?? 'SALE_UNAVAILABLE');
}

type Rpc = (name: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
/** One database function; shared with the account book (farmAccountService). */
export async function callSale<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  // The functions are newer than the generated types file; same pattern as creditService.
  const { data, error } = await (supabase as unknown as { rpc: Rpc }).rpc(name, args);
  if (error || data == null) throw toError(error);
  return data as T;
}

async function sale(name: string, args?: Record<string, unknown>): Promise<MySale> {
  try {
    const mine = await callSale<MySale>(name, args);
    useProduceStore.setState({ mine, available: true });
    return mine;
  } catch (e) {
    if (isSwitchedOff(e)) useProduceStore.setState({ available: false });
    throw e;
  }
}
async function orders(name: string, args?: Record<string, unknown>): Promise<ProduceOrder[]> {
  const result = await callSale<{ orders: ProduceOrder[] }>(name, args);
  useProduceStore.setState({ bought: result.orders, available: true });
  return result.orders;
}

export type FarmerStep = 'YES' | 'NO' | 'GIVEN' | 'PAID' | 'CANCEL' | 'RATE';
export type CustomerStep = 'GOT' | 'NOT_GOT' | 'PAID' | 'CANCEL' | 'RATE';
export type GoodsChange = 'STILL_HERE' | 'STOCK' | 'PRICE' | 'PAUSE' | 'RESUME' | 'END' | 'GOODS';

export const produceService = {
  // the farmer
  catalogue: () => callSale<SaleCatalogue>('produce_catalogue'),
  mine: () => sale('produce_my_sale'),
  add: (goods: NewGoods) => sale('produce_item_add', { p: goods }),
  change: (itemId: string, change: GoodsChange, value?: string) => sale('produce_item_change', { p_item_id: itemId, p_change: change, p_value: value ?? null }),
  farmerStep: (orderId: string, step: FarmerStep, p: Record<string, unknown> = {}) => sale('produce_order_farmer', { p_order_id: orderId, p_step: step, p }),

  // the customer
  async near(): Promise<NearList> {
    try {
      const near = await callSale<NearList>('produce_near');
      useProduceStore.setState({ near, available: true });
      return near;
    } catch (e) {
      if (isSwitchedOff(e)) useProduceStore.setState({ available: false });
      throw e;
    }
  },
  bought: () => orders('produce_my_orders'),
  order: (order: NewOrder) => orders('produce_order_create', { p: order }),
  customerStep: (orderId: string, step: CustomerStep, p: Record<string, unknown> = {}) => orders('produce_order_customer', { p_order_id: orderId, p_step: step, p }),
};
