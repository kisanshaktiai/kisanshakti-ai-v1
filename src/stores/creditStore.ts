import { create } from 'zustand';
import type { CreditBook, FarmerCredit } from '@/services/creditService';

/**
 * The credit book as the server returned it last. Kept in memory only (it
 * holds names, numbers and money); cleared on logout.
 */
interface CreditState {
  /** null until the server has answered; false on a server without the credit book. */
  available: boolean | null;
  book: CreditBook | null;
  /** The farmer's side: what providers wrote on his account. */
  mine: FarmerCredit | null;
}

const EMPTY: CreditState = { available: null, book: null, mine: null };

export const useCreditStore = create<CreditState>()(() => EMPTY);

// Same event the account store listens to (see accountStore.ts).
if (typeof window !== 'undefined') {
  window.addEventListener('ks:auth-logout', () => useCreditStore.setState(EMPTY));
}
