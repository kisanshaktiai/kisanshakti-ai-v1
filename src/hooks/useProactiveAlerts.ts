import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuthStore } from '@/stores/authStore';
import { useAccountStore } from '@/stores/accountStore';
import { toast } from '@/hooks/use-toast';
import { shareAlertAction } from '@/components/alerts/ShareAlertAction';
import { useTranslation } from 'react-i18next';
import { localDB } from '@/services/localDB';
import { landsApi } from '@/services/landsApi';
import { alertSourceText } from '@/hooks/useAlertText';
import { whatsAppLink } from '@/lib/publicLink';

export interface ResolvedLand {
  id: string;
  name: string;
  area_acres: number | null;
  current_crop: string | null;
}

export interface ProactiveAlert {
  id: string;
  land_id: string | null;
  alert_category: string;
  priority: string;
  title_mr: string | null;
  title_hi: string | null;
  title_en: string;
  message_mr: string | null;
  message_hi: string | null;
  message_en: string;
  action_text_mr: string | null;
  action_text_hi: string | null;
  action_text_en: string | null;
  risk_score: number;
  status: string;
  created_at: string;
  expires_at?: string | null;
  rule_id: string | null;
  trigger_data: Record<string, any>;
  decision_reasoning: string | null;
  land_name?: string | null;
  land?: ResolvedLand | null;
}

const LIVE_STATUSES = ['PENDING', 'DELIVERED', 'SEEN'];

/** Live = an open status and not past its expiry (the evaluator also expires rows server-side). */
export function isLiveAlert(a: Pick<ProactiveAlert, 'status' | 'expires_at'>, now = Date.now()): boolean {
  if (!LIVE_STATUSES.includes(a.status)) return false;
  return !a.expires_at || new Date(a.expires_at).getTime() > now;
}

// Track active realtime instances to warn on duplicates
let realtimeInstanceCount = 0;

export function useProactiveAlerts(options?: { skipRealtime?: boolean }) {
  const skipRealtime = options?.skipRealtime ?? false;
  const { user, session } = useAuthStore();
  const activeRole = useAccountStore(state => state.account?.activeRole);
  const workspaceSwitching = useAccountStore(state => state.workspaceSwitching);
  const farmerEnabled = !workspaceSwitching && !!(user?.id && user?.tenantId && session?.token) && (!activeRole || activeRole === 'FARMER');
  const { i18n, t } = useTranslation();
  const lang = i18n.language || 'en';
  const [alerts, setAlerts] = useState<ProactiveAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showHistory, setShowHistory] = useState(false);
  const channelRef = useRef<any>(null);
  const retryTimerRef = useRef<NodeJS.Timeout | null>(null);
  const retryAttemptRef = useRef(0);
  const pollTimerRef = useRef<NodeJS.Timeout | null>(null);

  const fetchAlerts = useCallback(async () => {
    if (!farmerEnabled || !user?.id) return;
    // A role switch can finish while a query is pending. Never continue that
    // farmer request (or publish its results) in a different workspace/session.
    const isCurrent = () => {
      const auth = useAuthStore.getState();
      const { account, workspaceSwitching: switching } = useAccountStore.getState();
      const role = account?.activeRole;
      return auth.user?.id === user.id && auth.user?.tenantId === user.tenantId &&
        auth.session?.token === session?.token && !switching && (!role || role === 'FARMER');
    };

    // Offline fast-path: read from IndexedDB
    if (!navigator.onLine) {
      try {
        const cached = await localDB.getProactiveAlerts(user.id, showHistory);
        if (!isCurrent()) return;
        const mapped = (cached.map(a => ({ ...a, land_name: a.trigger_data?.land_name || null })) as ProactiveAlert[])
          .filter(a => showHistory || isLiveAlert(a));
        setAlerts(mapped);
        setUnreadCount(mapped.filter(a => a.status === 'PENDING' || a.status === 'DELIVERED').length);
      } catch (err) {
        console.warn('[ProactiveAlerts] Offline read failed:', err);
      } finally {
        if (isCurrent()) setLoading(false);
      }
      return;
    }

    try {
      let query = supabase
        .from('proactive_alerts')
        .select('*')
        .eq('farmer_id', user.id)
        .order('created_at', { ascending: false })
        .limit(100);

      // Defensive tenant scoping (in addition to RLS)
      if ((user as any)?.tenantId) {
        query = query.eq('tenant_id', (user as any).tenantId);
      }

      if (!showHistory) {
        query = query.in('status', LIVE_STATUSES)
          .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`);
      }

      const { data, error } = await query;
      if (!isCurrent()) return;

      if (error) {
        console.error('[ProactiveAlerts] Fetch error, falling back to offline cache:', error);
        const cached = await localDB.getProactiveAlerts(user.id, showHistory);
        if (!isCurrent()) return;
        const mapped = (cached.map(a => ({ ...a, land_name: a.trigger_data?.land_name || null })) as ProactiveAlert[])
          .filter(a => showHistory || isLiveAlert(a));
        setAlerts(mapped);
        setUnreadCount(mapped.filter(a => a.status === 'PENDING' || a.status === 'DELIVERED').length);
        setLoading(false);
        return;
      }

      // Resolve land details through the SAME path the rest of the app uses
      // (lands-api edge function), because direct supabase.from('lands') is
      // blocked by RLS for our custom session-token auth.
      const landIds = [...new Set((data || []).map((a: any) => a.land_id).filter(Boolean))];
      let landMap: Record<string, ResolvedLand> = {};

      if (landIds.length > 0) {
        let lands: any[] = [];
        try {
          lands = await landsApi.fetchLands();
        } catch (e) {
          if (!isCurrent()) return;
          console.warn('[ProactiveAlerts] landsApi.fetchLands failed, falling back to localDB:', e);
        }
        if (!isCurrent()) return;
        if (!lands || lands.length === 0) {
          try {
            lands = await localDB.getLandsByFarmer(user.id);
          } catch {}
          if (!isCurrent()) return;
        }

        if (lands && lands.length > 0) {
          landMap = Object.fromEntries(
            lands
              .filter((l: any) => landIds.includes(l.id))
              .map((l: any) => [l.id, {
                id: l.id,
                name: l.name,
                area_acres: l.area_acres ?? null,
                current_crop: l.current_crop ?? null,
              }])
          );
        }

        const unresolved = landIds.filter(id => !landMap[id as string]);
        if (unresolved.length > 0) {
          console.info('[ProactiveAlerts] Lands not in current farmer list:', unresolved.length);
        }
      }

      const mapped = (data || []).map((a: any) => {
        const resolved = a.land_id ? landMap[a.land_id] : null;
        let landName: string | null = resolved?.name ?? null;
        if (!landName && a.trigger_data?.land_name) {
          landName = a.trigger_data.land_name;
        }
        return { ...a, land: resolved ?? null, land_name: landName };
      }) as ProactiveAlert[];

      if (!isCurrent()) return;
      setAlerts(mapped);
      setUnreadCount(mapped.filter(a => a.status === 'PENDING' || a.status === 'DELIVERED').length);

      // Mirror fresh data to IndexedDB for offline use
      if (data && data.length > 0) {
        try {
          await localDB.saveProactiveAlerts(data.map((a: any) => ({ ...a })));
        } catch (e) {
          console.warn('[ProactiveAlerts] Failed to mirror to localDB:', e);
        }
      }
    } catch (err) {
      if (!isCurrent()) return;
      console.error('[ProactiveAlerts] Error:', err);
      // Last-resort offline fallback
      try {
        const cached = await localDB.getProactiveAlerts(user.id, showHistory);
        if (!isCurrent()) return;
        const mapped = (cached.map(a => ({ ...a, land_name: a.trigger_data?.land_name || null })) as ProactiveAlert[])
          .filter(a => showHistory || isLiveAlert(a));
        setAlerts(mapped);
        setUnreadCount(mapped.filter(a => a.status === 'PENDING' || a.status === 'DELIVERED').length);
      } catch {}
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [user?.id, user?.tenantId, session?.token, farmerEnabled, showHistory]);

  // Realtime subscription with retry-on-error and polling fallback
  useEffect(() => {
    if (!farmerEnabled || !user?.id) {
      setAlerts([]);
      setUnreadCount(0);
      setLoading(false);
      return;
    }

    setLoading(true);
    fetchAlerts();

    if (skipRealtime) return;

    realtimeInstanceCount += 1;
    if (realtimeInstanceCount > 1) {
      console.warn(
        `[ProactiveAlerts] ⚠️ Multiple realtime instances detected (${realtimeInstanceCount}). ` +
        `Pass { skipRealtime: true } to all but one.`
      );
    }

    const RETRY_DELAYS = [2000, 5000, 10000];

    const setupChannel = () => {
      const channel = supabase
        .channel(`proactive_alerts:${user.id}:${Date.now()}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'proactive_alerts',
            filter: `farmer_id=eq.${user.id}`,
          },
          (payload) => {
            const auth = useAuthStore.getState();
            const { account, workspaceSwitching: switching } = useAccountStore.getState();
            const role = account?.activeRole;
            if (auth.user?.id !== user.id || auth.user?.tenantId !== user.tenantId ||
              auth.session?.token !== session?.token || switching || (role && role !== 'FARMER')) return;
            const newAlert = payload.new as ProactiveAlert;
            setAlerts(prev => [newAlert, ...prev]);
            setUnreadCount(prev => prev + 1);
            // The evaluator expires the rows this one supersedes; re-read so they leave the screen.
            fetchAlerts();

            // A toast cannot wait for translation: the row's own language, else English.
            const title = alertSourceText(newAlert, 'title', lang).text;
            const message = alertSourceText(newAlert, 'message', lang).text;
            const priorityEmoji: Record<string, string> = { CRITICAL: '🔴', HIGH: '🟠', MEDIUM: '🟡', LOW: '🟢' };
            const emoji = priorityEmoji[newAlert.priority] || '📢';

            // A critical alert carries a "share" button on the toast itself
            // instead of a browser confirm() dialog a second later.
            const landName = newAlert.land_name ? ` (${newAlert.land_name})` : '';
            const waUrl = whatsAppLink(`${title}${landName}\n\n${message}`);
            toast({
              title: `${emoji} ${title}`,
              description: message?.substring(0, 100) || '',
              variant: newAlert.priority === 'CRITICAL' ? 'destructive' : 'default',
              action: newAlert.priority === 'CRITICAL'
                ? shareAlertAction(t('alerts.share', 'Share'), t('alerts.share_critical_confirm', 'Important alert. Share it on WhatsApp?'), waUrl)
                : undefined,
            });
          }
        )
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            retryAttemptRef.current = 0;
            console.log('✅ [ProactiveAlerts] Realtime subscribed');
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            console.warn(`⚠️ [ProactiveAlerts] Channel ${status}, attempt ${retryAttemptRef.current + 1}`);
            // Cleanup and retry
            if (channelRef.current) {
              supabase.removeChannel(channelRef.current);
              channelRef.current = null;
            }
            if (retryAttemptRef.current < RETRY_DELAYS.length) {
              const delay = RETRY_DELAYS[retryAttemptRef.current];
              retryAttemptRef.current += 1;
              retryTimerRef.current = setTimeout(setupChannel, delay);
            } else {
              console.warn('⚠️ [ProactiveAlerts] Realtime exhausted retries — relying on polling');
            }
          }
        });

      channelRef.current = channel;
    };

    setupChannel();

    // Polling safety net every 60s when tab visible
    pollTimerRef.current = setInterval(() => {
      if (!document.hidden && navigator.onLine) {
        fetchAlerts();
      }
    }, 60000);

    return () => {
      realtimeInstanceCount = Math.max(0, realtimeInstanceCount - 1);
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
      retryAttemptRef.current = 0;
    };
  }, [user?.id, user?.tenantId, session?.token, farmerEnabled, fetchAlerts, lang, skipRealtime, t]);

  const markSeen = useCallback(async (alertId: string) => {
    await supabase
      .from('proactive_alerts')
      .update({ status: 'SEEN', seen_at: new Date().toISOString() } as any)
      .eq('id', alertId);

    setAlerts(prev => prev.map(a => a.id === alertId ? { ...a, status: 'SEEN' } : a));
    setUnreadCount(prev => Math.max(0, prev - 1));
  }, []);

  const markActed = useCallback(async (alertId: string) => {
    const now = new Date().toISOString();
    await supabase
      .from('proactive_alerts')
      .update({ status: 'ACTED', acted_at: now } as any)
      .eq('id', alertId);

    const alert = alerts.find(a => a.id === alertId);
    if (alert) {
      const responseTimeMs = Date.now() - new Date(alert.created_at).getTime();
      console.log(`[ProactiveFeedback] ACTED on rule=${alert.rule_id}, responseTime=${Math.round(responseTimeMs / 1000)}s`);
    }

    setAlerts(prev => prev.map(a => a.id === alertId ? { ...a, status: 'ACTED' } : a));
    setUnreadCount(prev => Math.max(0, prev - 1));
  }, [alerts]);

  const dismissAlert = useCallback(async (alertId: string) => {
    await supabase
      .from('proactive_alerts')
      .update({ status: 'DISMISSED' } as any)
      .eq('id', alertId);

    const alert = alerts.find(a => a.id === alertId);
    if (alert) {
      console.log(`[ProactiveFeedback] DISMISSED rule=${alert.rule_id}, category=${alert.alert_category}`);
    }

    setAlerts(prev => prev.map(a => a.id === alertId ? { ...a, status: 'DISMISSED' } : a));
    setUnreadCount(prev => Math.max(0, prev - 1));
  }, [alerts]);

  return {
    alerts,
    loading,
    unreadCount,
    showHistory,
    setShowHistory,
    markSeen,
    markActed,
    dismissAlert,
    refetch: fetchAlerts,
  };
}
