import { supabase } from '@/integrations/supabase/client';
import { useProviderRequestsStore } from '@/stores/providerRequestsStore';
import type { RequestPlant } from '@/services/farmServicesService';

/**
 * Requests from farmers, on the provider's side. Every call is one database
 * function that knows the provider from the session token and answers with
 * the whole inbox, which is kept in providerRequestsStore.
 *
 * Until a request is booked with this provider the card carries the work, the
 * amount, the day and the distance in whole kilometres only; the farmer's
 * name, number, village and land place arrive with the booking.
 */

export const PROVIDER_REQUEST_CODES = [
  'NOT_AUTHENTICATED', 'PROVIDER_ROLE_NOT_ACTIVE', 'REQUEST_NOT_AVAILABLE', 'REQUEST_INPUT_INVALID',
  'REQUEST_DATE_INVALID', 'REQUEST_OFFERS_FULL', 'OFFER_RATE_REQUIRED', 'NURSERY_STOCK_SHORT', 'JOB_NOT_STARTED',
  'RATING_INVALID', 'RATING_TAG_UNKNOWN', 'DONE_WAITS_OTHER_SIDE',
] as const;
export type ProviderRequestErrorCode = (typeof PROVIDER_REQUEST_CODES)[number] | 'UNAVAILABLE';

export class ProviderRequestError extends Error {
  code: ProviderRequestErrorCode;
  constructor(code: ProviderRequestErrorCode) {
    super(code);
    this.code = code;
  }
}

export interface ProviderRequestCard {
  id: string;
  kind: 'SERVICE' | 'NURSERY';
  family_code: string;
  category_code: string | null;
  status: 'OPEN' | 'CONFIRMED' | 'DONE' | 'CANCELLED' | 'DECLINED';
  /** Sent to this provider alone (true) or to every provider of the work near the land. */
  is_direct: boolean;
  quantity: number;
  quantity_unit: string;
  needed_date: string;
  /** The rate the farmer saw when he asked this provider; null for a request to everyone. */
  quoted_rate: number | null;
  currency: string;
  distance_km: number | null;
  my_service: { id: string; title: string; base_rate: number | null; pricing_unit: string } | null;
  plant: RequestPlant | null;
  my_offer: { rate: number | null; pricing_unit: string | null; offer_date: string; status: string } | null;
  agreed_rate: number | null;
  agreed_unit: string | null;
  agreed_date: string | null;
  /**
   * When each side said the work is done; the job is DONE only when both did
   * (migration 20261231090000). Undefined on a server without that rule, where
   * the provider's word alone still finishes the job.
   */
  provider_done_at?: string | null;
  farmer_done_at?: string | null;
  /** The farmer's last answer that the work is not finished yet. */
  farmer_not_done_at?: string | null;
  /** This provider said "done" days ago and the farmer never answered. */
  can_close_alone?: boolean;
  cancelled_by: 'FARMER' | 'PROVIDER' | null;
  /** The farmer's stars for this job; null until the blind rule shows them. */
  farmer_rating: number | null;
  farmer_rating_tags?: string[] | null;
  /** This provider's own stars and words for the farmer on this job. */
  my_rating?: number | null;
  my_rating_tags?: string[] | null;
  /** A finished job of this provider that he has not rated yet. */
  rating_due?: boolean;
  /** The farmer as a customer of services: shown ratings only; the average is null below the minimum count. */
  farmer_score?: { rating_count: number; rating_average: number | null; jobs_completed: number } | null;
  created_at: string;
  /** Present only once the request is booked with this provider. */
  farmer: {
    name: string | null; mobile: string | null; land_name: string | null; village: string | null;
    lat: number | null; lon: number | null;
  } | null;
}
export interface ProviderInbox {
  new: ProviderRequestCard[];
  waiting: ProviderRequestCard[];
  jobs: ProviderRequestCard[];
  past: ProviderRequestCard[];
  /** His answers of the last two weeks that the farmer did not take. */
  not_chosen?: ProviderRequestCard[];
}
export type ProviderAnswer =
  | { action: 'ACCEPT' }
  | { action: 'OFFER'; rate: number; offer_date: string }
  | { action: 'REFUSE' };

function toError(error: unknown): ProviderRequestError {
  const message = (error as { message?: unknown } | null)?.message;
  const code = typeof message === 'string'
    ? [...PROVIDER_REQUEST_CODES].sort((a, b) => b.length - a.length).find((c) => message.includes(c))
    : undefined;
  return new ProviderRequestError(code ?? 'UNAVAILABLE');
}

/** Runs one function that answers with the inbox and keeps the store current. */
async function inboxCall(name: string, args?: Record<string, unknown>): Promise<ProviderInbox> {
  // The generated types do not know these functions yet.
  const client = supabase as unknown as {
    rpc: (fn: string, params?: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
  };
  const { data, error } = await client.rpc(name, args);
  if (error || !data) throw toError(error);
  const inbox = data as ProviderInbox;
  useProviderRequestsStore.getState().setInbox(inbox);
  return inbox;
}

export const providerRequestsService = {
  inbox: () => inboxCall('provider_requests_inbox'),
  /** Yes as asked, yes with his own rate or day, or no. */
  respond: (requestId: string, answer: ProviderAnswer) =>
    inboxCall('provider_request_respond', { p_request_id: requestId, p: answer }),
  /** Takes back an answer the farmer has not accepted yet, or cancels a booked job. */
  cancel: (requestId: string) => inboxCall('provider_request_cancel', { p_request_id: requestId }),
  /** His word that the work is done; the farmer's yes finishes the job. */
  done: (requestId: string) => inboxCall('provider_job_done', { p_request_id: requestId }),
  /** Stars and picture words for the farmer of a finished job; given once. */
  rate: (requestId: string, stars: number, tags: string[]) =>
    inboxCall('provider_request_rate', { p_request_id: requestId, p: { stars, tags } }),
};
