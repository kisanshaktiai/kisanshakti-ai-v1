import { create } from 'zustand';
import type { MySale, NearList, ProduceOrder } from '@/services/produceService';

/**
 * The produce sale as the server returned it last. Kept in memory only (an
 * accepted order holds a name and a number); cleared on logout.
 */
interface ProduceState {
  /** null until the server has answered; false on a server without the sale. */
  available: boolean | null;
  /** The farmer's goods and his customers' orders. */
  mine: MySale | null;
  /** Goods inside the customer's area. */
  near: NearList | null;
  /** The customer's own orders. */
  bought: ProduceOrder[] | null;
}

const EMPTY: ProduceState = { available: null, mine: null, near: null, bought: null };

export const useProduceStore = create<ProduceState>()(() => EMPTY);

// Same event the account store listens to (see accountStore.ts).
if (typeof window !== 'undefined') {
  window.addEventListener('ks:auth-logout', () => useProduceStore.setState(EMPTY));
}
