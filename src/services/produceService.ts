/**
 * Farmers sell their own produce to customers near them (migrations
 * 20261231160000, 20270101090000 and 20270102090000). Every call is one database function that knows the person
 * from the session token: a farmer sees his own goods and orders, a customer
 * the goods inside his area and his own bookings. Goods are shown while the
 * farmer's sale is open, and a booking is fixed at once. Name and number come
 * only in a fixed booking.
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

/** When a farmer sells; weekday 0 = Sunday, times as "HH:MM". */
export interface SaleHours { weekdays: number[]; from: string; to: string }
/** Where and when the farmer sells, as he sees it himself. */
export interface Stall extends SaleHours {
  is_open: boolean;
  land_id: string | null;
  village_id: string | null;
  place: string;
  /** A landmark in his own words. */
  spot: string | null;
  has_pin: boolean;
  lat: number | null;
  lon: number | null;
  /** His goods are not shown up to this day: too many bookings he could not keep. */
  rest_until: string | null;
}
/** What this person agreed to, for the version in use. */
export interface Agreed { terms: boolean; contact: boolean; terms_at?: string | null; contact_at?: string | null }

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
  /** Not sent by an older server; then every day can be chosen. */
  sale?: SaleHours;
}

export type ReportReason = 'NOT_THERE' | 'GOODS_BAD' | 'LESS_WEIGHT' | 'PRICE_CHANGED' | 'NOT_PAID' | 'ASKED_ADVANCE' | 'NUMBER_MISUSE' | 'BAD_BEHAVIOUR';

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
  /** Why a fixed booking ended without a deal. */
  close_reason?: 'NOT_CAME' | 'FARMER_CANNOT' | 'NO_WORD' | null;
  /** Counts all bookings of this farmer and never starts again; the number people say. */
  token?: number | null;
  /** Farmer code and token, e.g. for a complaint: no other booking has it. */
  booking_no?: string | null;
  /** Hours and landmark of a fixed booking; changed: different from when it was booked. */
  sale?: { from: string; to: string; spot: string | null; changed: boolean } | null;
  /** 1, 2, 3 for the first deals of these two people; null later. */
  deal?: number | null;
  first_deals?: number;
  /** The farmer may say now that the customer did not come. */
  may_miss?: boolean;
  can_report?: boolean;
  /** Problems this person reported on the booking, with the answer once there is one. */
  reports?: { reason: ReportReason; status: 'OPEN' | 'ANSWERED'; answer: string | null; created_at: string }[];
  /** This person stopped dealing with the other one. */
  blocked?: boolean;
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

export interface MySale { currency: string; score: GoodsScore; items: MyGoods[]; orders: ProduceOrder[];
  /** null: no place set yet. Not sent by an older server. */
  stall?: Stall | null; agreed?: Agreed }
export interface NearList { is_set: boolean; horizon_days?: number; booking_days?: number; agreed?: Agreed; items: NearGoods[];
  /** The customer's own goods, when he is a farmer too: shown, not ordered. */
  mine?: NearGoods[] }

export interface NewGoods {
  id: string; crop_id: string | null; goods_code: string | null; land_id: string | null; village_id: string | null;
  unit_code: string; kg_per_unit: string | null; quantity: string; price: string; sells_loose: boolean;
  ready_on: string; pickup: boolean; delivery: boolean;
}
export interface NewStall extends SaleHours { land_id: string | null; village_id: string | null; spot: string; lat: number | null; lon: number | null }

export type MarketRole = 'FARMER' | 'CUSTOMER';
export interface TermsBody {
  lead: string;
  sub: string;
  rules: { icon: string; text: string; sub?: string }[];
  clauses: { title: string; text: string }[];
}
/** The rules with the agreement, and the permission to show name and number, as the database keeps them. */
export interface MarketTerms extends Agreed {
  version: number;
  help_phone: string | null;
  help_email: string | null;
  fraud_phone: string | null;
  rules: { language: string; body: TermsBody };
  permission: { language: string; body: TermsBody };
}
/** One step of a booking as it was written when it happened. */
export interface BookingEvent {
  at: string;
  who: 'CUSTOMER' | 'FARMER' | 'OFFICE' | 'SYSTEM';
  what: string;
  detail: { quantity?: number; unit_code?: string; amount?: number; currency?: string; place?: string | null; weekdays?: number[]; from?: string | null; to?: string | null; payment_method?: string | null; reason?: ReportReason; answer?: string };
}
export interface BookingRecord { id: string; booking_no: string; token: number; status: ProduceOrder['status']; events: BookingEvent[] }
export interface NewOrder { id: string; item_id: string; quantity: string; loose: boolean; way: 'PICKUP' | 'DELIVERY'; needed_on: string; seen_price: number }

export const SALE_CODES = [
  'NOT_AUTHENTICATED', 'CUSTOMER_ROLE_NOT_ACTIVE', 'SALE_DISABLED', 'SALE_INPUT_INVALID', 'SALE_CROP_NOT_ALLOWED', 'SALE_UNIT_INVALID', 'SALE_WEIGHT_INVALID',
  'SALE_QUANTITY_INVALID', 'SALE_PRICE_INVALID', 'SALE_PRICE_CHANGED', 'SALE_DATE_INVALID', 'SALE_PLACE_NEEDED', 'SALE_AREA_NEEDED', 'SALE_LIMIT_REACHED',
  'SALE_TERMS_NEEDED', 'SALE_TERMS_CHANGED', 'SALE_TIME_INVALID', 'SALE_PIN_FAR', 'SALE_MISSED_TOO_OFTEN',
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

export type FarmerStep = 'YES' | 'NO' | 'GIVEN' | 'PAID' | 'CANCEL' | 'NOT_CAME' | 'RATE';
export type CustomerStep = 'GOT' | 'NOT_GOT' | 'PAID' | 'CANCEL' | 'RATE';
export type GoodsChange = 'STILL_HERE' | 'STOCK' | 'PRICE' | 'PAUSE' | 'RESUME' | 'END' | 'GOODS';

export const produceService = {
  // the farmer
  catalogue: () => callSale<SaleCatalogue>('produce_catalogue'),
  mine: () => sale('produce_my_sale'),
  add: (goods: NewGoods) => sale('produce_item_add', { p: goods }),
  change: (itemId: string, change: GoodsChange, value?: string) => sale('produce_item_change', { p_item_id: itemId, p_change: change, p_value: value ?? null }),
  saveStall: (stall: NewStall) => sale('produce_stall_save', { p: stall }),
  openStall: (open: boolean) => sale('produce_stall_open', { p_open: open }),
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

  // both: the rules, a problem, and not dealing with somebody again
  terms: (role: MarketRole, language: string) => callSale<MarketTerms>('produce_terms', { p_role: role, p_language: language }),
  /** Writes what was on the screen: its version and its language. */
  async agree(role: MarketRole, kind: 'TERMS' | 'CONTACT', agreed: boolean, version: number, language: string): Promise<MarketTerms> {
    const terms = await callSale<MarketTerms>('produce_agree', { p_role: role, p_kind: kind, p_agreed: agreed, p_version: version, p_language: language });
    const now: Agreed = { terms: terms.terms, contact: terms.contact };
    useProduceStore.setState((s) => (role === 'FARMER'
      ? { mine: s.mine && { ...s.mine, agreed: now, stall: s.mine.stall && !now.contact ? { ...s.mine.stall, is_open: false } : s.mine.stall } }
      : { near: s.near && { ...s.near, agreed: now } }));
    return terms;
  },
  async report(role: MarketRole, orderId: string, reason: ReportReason, block: boolean): Promise<void> {
    const args = { p_order_id: orderId, p_side: role, p_reason: reason, p_block: block };
    await (role === 'FARMER' ? sale('produce_report', args) : orders('produce_report', args));
  },
  /** Everything that happened with a booking, for one of its two people. */
  async record(role: MarketRole, orderId: string): Promise<BookingRecord> {
    const record = await callSale<BookingRecord>('produce_order_record', { p_order_id: orderId, p_side: role });
    useProduceStore.setState({ available: true });
    return record;
  },
  async block(role: MarketRole, orderId: string, on: boolean): Promise<void> {
    const args = { p_order_id: orderId, p_side: role, p_on: on };
    await (role === 'FARMER' ? sale('produce_block', args) : orders('produce_block', args));
  },
};
