/**
 * The farmer's account book: money in and money out (migration 20261231160000).
 * It is the same table the Analytics page reads. Sales, finished services and
 * delivered shop orders are written by the server; the farmer can correct or
 * take out a line and write his own.
 */
import { callSale, type Goods } from '@/services/produceService';

export type EntryType = 'income' | 'expense';
/** Kinds of expense are the codes of expense_component_master. */
export const EXPENSE_KINDS = ['fertilizers', 'pesticides', 'seeds', 'labor', 'machinery', 'irrigation', 'other'] as const;
export const INCOME_KINDS = ['produce_sale', 'other_income'] as const;

export interface AccountEntry {
  id: string;
  type: EntryType;
  category: string;
  amount: number;
  date: string;
  land_id: string | null;
  crop_name: string | null;
  /** What was sold, for a line written by a sale on the app. */
  goods?: Goods | null;
  note: string | null;
  payment_method: string | null;
  entry_source: string | null;
  /** Where the app took the line from; null when the farmer wrote it. */
  source_kind: 'PRODUCE_ORDER' | 'SERVICE_REQUEST' | 'SHOP_ORDER' | null;
  service_code: string | null;
  service_family: string | null;
}
export interface UnpricedJob { request_id: string; family_code: string; category_code: string | null; date: string; land_id: string | null; provider: string | null }
export interface AccountBook {
  currency: string;
  from: string;
  to: string;
  income: number;
  expense: number;
  kinds: { type: EntryType; category: string; amount: number }[];
  lands: { land_id: string | null; name: string | null; income: number; expense: number }[];
  entries: AccountEntry[];
  /** Finished services whose price the app does not know. */
  unpriced: UnpricedJob[];
  /** Goods given to customers, money not received yet. */
  to_come: number;
}
export interface EntryInput {
  id: string;
  amount: string;
  date: string;
  type?: EntryType;
  category?: string;
  land_id?: string | null;
  note?: string;
  payment_method?: string | null;
  /** Gives a finished service its price. */
  request_id?: string;
}

export const farmAccountService = {
  book: (from: string, to: string) => callSale<AccountBook>('farm_account_book', { p_from: from, p_to: to }),
  save: (entry: EntryInput) => callSale<boolean>('farm_account_save', { p: entry }),
  /** Takes a line out, or puts it back; nothing is deleted. */
  takeOut: (id: string, out: boolean) => callSale<boolean>('farm_account_take_out', { p_entry_id: id, p_out: out }),
};
