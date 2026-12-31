import { useCallback, useEffect, useState } from 'react';
import { useOfflineStatus } from '@/hooks/useOfflineStatus';
import { useCreditStore } from '@/stores/creditStore';
import { creditService } from '@/services/creditService';
import { providerErrorMessage } from '@/lib/providerText';

/**
 * The provider's credit book for one screen, read again each time the screen
 * opens. `available` stays false on a server without it, so the screens that
 * only point to the book show nothing.
 */
export function useCreditBook(enabled = true) {
  const book = useCreditStore((s) => s.book);
  const available = useCreditStore((s) => s.available);
  const isOnline = useOfflineStatus();
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try { await creditService.book(); } catch (e) { setError(providerErrorMessage(e)); }
  }, []);
  useEffect(() => { if (enabled && isOnline) void reload(); }, [enabled, isOnline, reload]);

  return { book, available: available === true, error, isOnline, reload };
}

/** What providers wrote on this farmer's account. A server without the book, or an empty account, gives null. */
export function useMyCredit(enabled = true) {
  const mine = useCreditStore((s) => s.mine);
  const isOnline = useOfflineStatus();
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try { useCreditStore.setState({ mine: await creditService.mine() }); } catch (e) { setError(providerErrorMessage(e)); }
  }, []);
  useEffect(() => { if (enabled && isOnline) void reload(); }, [enabled, isOnline, reload]);

  const accounts = mine?.accounts ?? [];
  return {
    mine,
    error,
    isOnline,
    reload,
    accounts: accounts.length,
    currency: mine?.currency ?? 'INR',
    due: accounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance)), 0),
    toCheck: accounts.reduce((sum, a) => sum + a.to_check, 0),
  };
}
