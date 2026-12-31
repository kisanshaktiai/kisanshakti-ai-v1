/**
 * The provider's credit book and the farmer's view of it (migration
 * 20261231150000). Every call is one database function that knows the person
 * from the session token. The provider sees only his own book; a farmer sees
 * only what is written on his own account. Nothing here moves money.
 *
 * A new line carries an id made on the phone, so a tap that is sent twice on a
 * weak network is written once.
 */
import { supabase } from '@/integrations/supabase/client';
import { useCreditStore } from '@/stores/creditStore';

export type CreditKind = 'WORK' | 'PAYMENT';

export interface CreditEntry {
  id: string;
  kind: CreditKind;
  amount: number;
  entry_on: string;
  title: string | null;
  category_code: string | null;
  quantity: number | null;
  quantity_unit: string | null;
  request_id: string | null;
  payment_method: string | null;
  written_by: 'PROVIDER' | 'FARMER';
  /** WAITING: a payment the farmer wrote, not answered yet. Only ACTIVE lines count. */
  status: 'ACTIVE' | 'WAITING' | 'CANCELLED' | 'REFUSED';
  farmer_answer: 'YES' | 'NO' | null;
  created_at: string;
}

export interface CreditPerson {
  id: string;
  name: string;
  village: string | null;
  mobile: string | null;
  /** Joined to a farmer of the app: he sees these lines too. */
  in_app: boolean;
  /** Above zero: he owes. Below zero: he paid ahead. */
  balance: number;
  promise_on: string | null;
  reminded_at: string | null;
  last_on: string | null;
  /** Payments the farmer wrote that wait for the provider's answer. */
  claims: number;
  /** Lines the farmer called wrong. */
  disputed: number;
}
export interface CreditPersonDetail extends CreditPerson {
  entries: CreditEntry[];
}

export interface UnwrittenJob {
  request_id: string;
  kind: 'SERVICE' | 'NURSERY';
  family_code: string;
  category_code: string | null;
  title: string | null;
  quantity: number;
  quantity_unit: string;
  agreed_rate: number | null;
  agreed_unit: string | null;
  agreed_date: string;
  farmer_name: string | null;
}

export interface CreditBook {
  currency: string;
  /** Country code put before a ten-digit number for WhatsApp. */
  dial_code: string | null;
  due: number;
  due_people: number;
  received_month: number;
  people: CreditPerson[];
  /** Finished jobs whose money is not written down yet. */
  unwritten_jobs: UnwrittenJob[];
}

export interface FarmerCreditAccount {
  person_id: string;
  provider_name: string;
  provider_type: string;
  provider_mobile: string | null;
  balance: number;
  promise_on: string | null;
  to_check: number;
  entries: CreditEntry[];
}
export interface FarmerCredit {
  currency: string;
  accounts: FarmerCreditAccount[];
}

export interface CreditEntryInput {
  id: string;
  person_id: string;
  kind: CreditKind;
  amount: string;
  entry_on: string;
  title?: string | null;
  category_code?: string | null;
  quantity?: string | null;
  quantity_unit?: string | null;
  payment_method?: string | null;
}
export interface CreditPersonInput {
  id: string;
  name?: string;
  mobile?: string;
  village?: string;
  promise_on?: string | null;
}
export interface CreditJobInput {
  id: string;
  request_id: string;
  amount: string;
  paid: string;
  payment_method: string | null;
  promise_on: string | null;
  title: string;
}

export const CREDIT_CODES = [
  'NOT_AUTHENTICATED', 'PROVIDER_ROLE_NOT_ACTIVE', 'PROVIDER_PROFILE_MISSING', 'REQUEST_NOT_AVAILABLE', 'FEATURE_DISABLED',
  'CREDIT_DISABLED', 'CREDIT_INPUT_INVALID', 'CREDIT_AMOUNT_INVALID', 'CREDIT_DATE_INVALID', 'CREDIT_NAME_INVALID', 'CREDIT_MOBILE_INVALID',
  'CREDIT_MOBILE_TAKEN', 'CREDIT_LIMIT_REACHED', 'CREDIT_PERSON_NOT_FOUND', 'CREDIT_PERSON_HAS_BALANCE', 'CREDIT_ENTRY_NOT_FOUND',
  'CREDIT_ENTRY_LOCKED', 'CREDIT_JOB_WRITTEN', 'CREDIT_OWN_JOB',
] as const;
/** CREDIT_NOT_READY: this server does not have the credit book (yet). */
export type CreditErrorCode = (typeof CREDIT_CODES)[number] | 'CREDIT_NOT_READY' | 'PROVIDER_UNAVAILABLE';

export class CreditError extends Error {
  code: CreditErrorCode;
  constructor(code: CreditErrorCode) {
    super(code);
    this.code = code;
  }
}

function toError(error: unknown): CreditError {
  const { message, code } = (error ?? {}) as { message?: unknown; code?: unknown };
  if (code === 'PGRST202') return new CreditError('CREDIT_NOT_READY');
  const text = typeof message === 'string' ? message : '';
  const found = [...CREDIT_CODES].sort((a, b) => b.length - a.length).find((c) => text.includes(c));
  return new CreditError(found ?? 'PROVIDER_UNAVAILABLE');
}

type Rpc = (name: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  // The functions are newer than the generated types file; same pattern as providerWorkspaceService.
  const { data, error } = await (supabase as unknown as { rpc: Rpc }).rpc(name, args);
  if (error || !data) throw toError(error);
  return data as T;
}

/** The book, kept for the other screens. A server without it is remembered, so nothing about credit is shown. */
async function readBook(): Promise<CreditBook> {
  try {
    const book = await call<CreditBook>('provider_credit_book');
    useCreditStore.setState({ book, available: true });
    return book;
  } catch (e) {
    const code = (e as CreditError).code;
    if (code === 'CREDIT_NOT_READY' || code === 'CREDIT_DISABLED') useCreditStore.setState({ book: null, available: false });
    throw e;
  }
}

/** A write changes the totals too; they are read again behind the screen. */
async function write<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const result = await call<T>(name, args);
  void readBook().catch(() => { /* the next screen reads it again */ });
  return result;
}

export const creditService = {
  book: readBook,
  person: (personId: string) => call<CreditPersonDetail>('provider_credit_person', { p_person_id: personId }),
  savePerson: (input: CreditPersonInput) => write<CreditPersonDetail>('provider_credit_save_person', { p: input }),
  add: (input: CreditEntryInput) => write<CreditPersonDetail>('provider_credit_add', { p: input }),
  writeJob: (input: CreditJobInput) => write<CreditPersonDetail>('provider_credit_job', { p: input }),
  cancel: (entryId: string) => write<CreditPersonDetail>('provider_credit_cancel', { p_entry_id: entryId }),
  /** His yes or no to a payment the farmer wrote. */
  answerPayment: (entryId: string, received: boolean) =>
    write<CreditPersonDetail>('provider_credit_answer', { p_entry_id: entryId, p_received: received }),
  reminded: (personId: string) => write<CreditPersonDetail>('provider_credit_reminded', { p_person_id: personId }),
  hidePerson: (personId: string) => write<CreditBook>('provider_credit_hide_person', { p_person_id: personId }),

  // the farmer
  mine: () => call<FarmerCredit>('farm_credit_mine'),
  answerEntry: (entryId: string, right: boolean) => call<FarmerCredit>('farm_credit_answer', { p_entry_id: entryId, p_right: right }),
  paid: (input: { id: string; person_id: string; amount: string; payment_method: string | null }) =>
    call<FarmerCredit>('farm_credit_paid', { p: input }),
};
