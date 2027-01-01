import { useCallback, useEffect, useState } from 'react';
import { useOfflineStatus } from '@/hooks/useOfflineStatus';
import { useAccountStore } from '@/stores/accountStore';
import { useProduceStore } from '@/stores/produceStore';
import { isSwitchedOff, produceService, type SaleCatalogue } from '@/services/produceService';
import { saleErrorMessage } from '@/lib/saleText';

/** How often an open list is read again: an answer may have come. */
const REFRESH_MS = 60_000;

/** `about` names what the list depends on; when it changes, the list is read again. */
function useReading(read: () => Promise<unknown>, enabled: boolean, repeat: boolean, about = '') {
  const isOnline = useOfflineStatus();
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try { await read(); setError(null); } catch (e) { setError(isSwitchedOff(e) ? null : saleErrorMessage(e)); }
  }, [read]);
  useEffect(() => {
    if (!enabled || !isOnline) return;
    void reload();
    if (!repeat) return;
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void reload(); }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [enabled, isOnline, reload, repeat, about]);
  return { error, isOnline, reload };
}

/** The farmer's goods and orders. `available` is false on a server without the sale. */
export function useMySale(enabled = true) {
  const mine = useProduceStore((s) => s.mine);
  const available = useProduceStore((s) => s.available);
  return { mine, available, ...useReading(produceService.mine, enabled, true) };
}
/** Goods inside the customer's area; read again when he changes his village or distance. */
export function useNearGoods(enabled = true) {
  const near = useProduceStore((s) => s.near);
  const available = useProduceStore((s) => s.available);
  const area = useAccountStore((s) => (s.reach.CUSTOMER?.is_set ? `${s.reach.CUSTOMER.base_village_id}/${s.reach.CUSTOMER.radius_km}` : ''));
  return { near, available, ...useReading(produceService.near, enabled, false, area) };
}
/** The customer's own orders. */
export function useBoughtOrders(enabled = true) {
  const orders = useProduceStore((s) => s.bought);
  return { orders, ...useReading(produceService.bought, enabled, true) };
}

/** What can be sold, in which measures, and from where. */
export function useSaleCatalogue() {
  const isOnline = useOfflineStatus();
  const [catalogue, setCatalogue] = useState<SaleCatalogue | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    setError(null);
    try { setCatalogue(await produceService.catalogue()); } catch (e) { setError(saleErrorMessage(e)); }
  }, []);
  useEffect(() => { if (isOnline) void reload(); }, [isOnline, reload]);
  return { catalogue, error, isOnline, reload };
}
