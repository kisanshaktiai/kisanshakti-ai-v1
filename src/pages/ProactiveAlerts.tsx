import { useState, useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useProactiveAlerts, ProactiveAlert } from '@/hooks/useProactiveAlerts';
import { Button } from '@/components/ui/button';
import { AlertEvidenceSection } from '@/components/proactive/AlertEvidenceSection';
import { CropImage } from '@/components/crops/CropImage';
import { useCropNames } from '@/hooks/useCropNames';
import { resolveCrop } from '@/lib/cropNames';
import {
  AlertTriangle, Bell, CheckCircle, CloudRain, Bug,
  Droplets, Thermometer, Leaf, Clock, Volume2,
  ChevronRight, ChevronDown, Sprout, Wind, X, MessageCircle,
  ArrowLeft, History, RotateCcw, Share2, Satellite, LayoutGrid,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useEnhancedTTS } from '@/hooks/useEnhancedTTS';
import { supabase, getSessionToken } from '@/integrations/supabase/client';
import { useAuthStore } from '@/stores/authStore';
import { useTenant } from '@/hooks/useTenant';
import { toast } from '@/hooks/use-toast';
import { useAnchorClarification } from '@/hooks/useAnchorClarification';
import { AnchorClarificationCard } from '@/components/land/AnchorClarificationCard';
import { HarvestConfirmDialog } from '@/components/proactive/HarvestConfirmDialog';
import { harvestQuestionOf, localDayIso, type HarvestCard } from '@/lib/harvestCard';
import { useLandNdvi, LandNdviReading } from '@/hooks/useLandNdvi';
import { formatNdviValue, ndviRatio, ndviTone, type NdviTone } from '@/lib/ndviColor';
import { alertSourceText, useTranslatedTexts, FARM_ADVICE_TEXT, type AlertTextField } from '@/hooks/useAlertText';

/** Semantic-token category map (no raw tailwind palette colors). */
type Tone = 'destructive' | 'warning' | 'primary' | 'success' | 'info' | 'muted';
const CATEGORY_TOKEN: Record<string, { icon: React.ElementType; tone: Tone }> = {
  WEATHER_WARNING:   { icon: CloudRain,     tone: 'info' },
  DISEASE_RISK:      { icon: AlertTriangle, tone: 'destructive' },
  PEST_RISK:         { icon: Bug,           tone: 'warning' },
  IRRIGATION:        { icon: Droplets,      tone: 'info' },
  CROP_STRESS:       { icon: Thermometer,   tone: 'warning' },
  FERTILIZER_WINDOW: { icon: Sprout,        tone: 'success' },
  STAGE_ADVISORY:    { icon: Leaf,          tone: 'success' },
  SPRAY_WINDOW:      { icon: Wind,          tone: 'primary' },
  HARVEST_TIMING:    { icon: Sprout,        tone: 'warning' },
  GENERAL:           { icon: Bell,          tone: 'muted' },
};

const toneBg: Record<Tone, string> = {
  destructive: 'bg-destructive/10 text-destructive',
  warning:     'bg-warning/15 text-foreground',
  primary:     'bg-primary/10 text-primary',
  success:     'bg-success/10 text-success',
  info:        'bg-accent/30 text-accent-foreground',
  muted:       'bg-muted text-muted-foreground',
};
const toneRail: Record<Tone, string> = {
  destructive: 'bg-destructive',
  warning:     'bg-warning',
  primary:     'bg-primary',
  success:     'bg-success',
  info:        'bg-accent',
  muted:       'bg-muted-foreground/40',
};

const PRIORITY_TONE: Record<string, Tone> = { CRITICAL: 'destructive', HIGH: 'warning', MEDIUM: 'primary', LOW: 'muted' };

const PRIORITY_DOT: Record<string, string> = {
  CRITICAL: 'bg-destructive',
  HIGH:     'bg-warning',
  MEDIUM:   'bg-primary',
  LOW:      'bg-success',
};

/** Satellite crop-health colour for a land: only a fresh, quality-passed reading
 *  (v_ndvi_decision_grade.is_fresh) colours a card; an old picture stays neutral.
 *  Colours come from ndviTone(), which mixes the theme tokens only. */
const healthTone = (reading?: LandNdviReading): NdviTone | null =>
  reading?.isFresh ? ndviTone(reading.ndvi) : null;

/** Alerts built by evaluator v128+ carry trigger_data.graph_advice; only their
 *  action text is decision-graph output, so older rows' action text is not shown. */
const hasGraphAdvice = (a: ProactiveAlert) => !!a.trigger_data && 'graph_advice' in a.trigger_data;

/** "3 hours ago" in the app language (Intl), not English for everyone. */
function relativeTime(iso: string, lang: string): string {
  const diffSec = (new Date(iso).getTime() - Date.now()) / 1000;
  const steps: Array<[Intl.RelativeTimeFormatUnit, number]> = [['second', 60], ['minute', 60], ['hour', 24], ['day', 7], ['week', 4.35], ['month', 12], ['year', Infinity]];
  let v = diffSec;
  for (const [unit, size] of steps) {
    if (Math.abs(v) < size) {
      try { return new Intl.RelativeTimeFormat(`${lang}-u-nu-latn`, { numeric: 'auto' }).format(Math.round(v), unit); }
      catch { return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(Math.round(v), unit); }
    }
    v /= size;
  }
  return '';
}

export default function ProactiveAlerts() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { alerts, loading, unreadCount, showHistory, setShowHistory, markSeen, markActed, dismissAlert } =
    useProactiveAlerts({ skipRealtime: true });
  const { speak, isSpeaking, stop } = useEnhancedTTS();
  const cropNameOf = useCropNames();
  const lang = i18n.language || 'en';
  const { user } = useAuthStore();
  const { tenant } = useTenant();
  const [answeringAlertId, setAnsweringAlertId] = useState<string | null>(null);
  // Harvest card opened from the list (the same card the app shows on open)
  const [harvestCard, setHarvestCard] = useState<HarvestCard | null>(null);
  const { clarifications, submitSowingDate } = useAnchorClarification();
  const ambiguousLandIds = useMemo(
    () => new Set(clarifications.map(c => c.land_id)),
    [clarifications],
  );

  // Satellite crop health per land → colours the card (green when NDVI is high, amber/red when low).
  const alertLandIds = useMemo(
    () => alerts.map(a => a.land_id).filter(Boolean) as string[],
    [alerts],
  );
  const ndviByLand = useLandNdvi(alertLandIds);

  // Text in the app language: the row's own column, else English translated once.
  const toTranslate = useMemo(() => alerts.flatMap((a) =>
    (['title', 'message', 'action_text'] as AlertTextField[])
      .filter((f) => f !== 'action_text' || hasGraphAdvice(a))
      .map((f) => alertSourceText(a, f, lang))
      .filter((x) => x.needsTranslation)
      .map((x) => x.text)), [alerts, lang]);
  const { tr } = useTranslatedTexts(toTranslate, lang, FARM_ADVICE_TEXT);
  const textOf = (a: ProactiveAlert, f: AlertTextField) => {
    if (f === 'action_text' && !hasGraphAdvice(a)) return '';
    const src = alertSourceText(a, f, lang);
    return src.needsTranslation ? tr(src.text) : src.text;
  };

  // One-tap germination answer → record_germination via edge function.
  const handleGerminationAnswer = async (alert: ProactiveAlert, confirmed: boolean) => {
    if (!alert.land_id) return;
    setAnsweringAlertId(alert.id);
    try {
      const { data, error } = await supabase.functions.invoke('proactive-question-seed', {
        body: {
          action: 'germination_answer',
          alertId: alert.id,
          landId: alert.land_id,
          confirmed,
          language: lang,
        },
        // 2026-11-20: answers need the verified session (proactive-question-seed)
        headers: { 'x-farmer-id': user?.id || '', 'x-tenant-id': tenant?.id || '', 'x-session-token': getSessionToken() || '' },
      });
      if (error) throw error;
      const msg = (data as any)?.message;
      if (msg) toast({ description: msg });
      markActed(alert.id);
      if ((data as any)?.needs_diagnosis) handleAskAI(alert);
    } catch (e) {
      console.error('[proactive] germination answer failed', e);
    } finally {
      setAnsweringAlertId(null);
    }
  };

  // One-tap "I watered this field" → record_irrigation via the same edge function.
  // The soil-water estimate had no way to hear about watering until now.
  const handleIrrigationAnswer = async (alert: ProactiveAlert) => {
    if (!alert.land_id) return;
    setAnsweringAlertId(alert.id);
    try {
      const { error } = await supabase.functions.invoke('proactive-question-seed', {
        body: { action: 'irrigation_answer', alertId: alert.id, landId: alert.land_id },
        headers: { 'x-farmer-id': user?.id || '', 'x-tenant-id': tenant?.id || '', 'x-session-token': getSessionToken() || '' },
      });
      if (error) throw error;
      toast({ description: t('alerts.water.answered', 'Noted. Your watering will be counted in the next soil-water update.') });
      markActed(alert.id);
    } catch (e) {
      console.error('[proactive] irrigation answer failed', e);
      toast({ description: t('alerts.water.answer_failed', 'Could not save. Please try again.') });
    } finally {
      setAnsweringAlertId(null);
    }
  };

  // URL-synced land filter (instant deep-link from home AlertsSummaryCard)
  const urlLandId = searchParams.get('landId');
  const [selectedLandId, setSelectedLandId] = useState<string | null>(urlLandId);
  // One alert is open at a time; until he picks one, the most urgent (the first) is open.
  const [openAlertId, setOpenAlertId] = useState<string | null | undefined>(undefined);
  useEffect(() => { setSelectedLandId(urlLandId); }, [urlLandId]);

  const setLandFilter = (id: string | null) => {
    setSelectedLandId(id);
    const next = new URLSearchParams(searchParams);
    if (id) next.set('landId', id); else next.delete('landId');
    setSearchParams(next, { replace: true });
  };

  const handleSpeak = (alert: ProactiveAlert) => {
    if (isSpeaking) { stop(); return; }
    const title = textOf(alert, 'title');
    const message = textOf(alert, 'message');
    const action = textOf(alert, 'action_text');
    // The speech engine maps the app language to a device locale itself.
    speak([title, message, action].filter(Boolean).join('. '), lang);
  };

  const handleAskAI = (alert: ProactiveAlert) => {
    const params = new URLSearchParams({ fromAlert: alert.id, seedSession: 'new' });
    if (alert.land_id) params.set('landId', alert.land_id);
    navigate(`/app/chat?${params.toString()}`);
  };

  const handleShare = (alert: ProactiveAlert) => {
    const title = textOf(alert, 'title');
    const message = textOf(alert, 'message');
    const action = textOf(alert, 'action_text');
    const landName = alert.land?.name ? ` (${alert.land.name})` : '';
    const full = `🌾 *KisanShakti AI*${landName}\n\n⚠️ *${title}*\n\n${message}${action ? `\n\n✅ ${action}` : ''}`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(full)}`, '_blank');
  };

  // ---- Aggregations --------------------------------------------------------
  type PriCounts = { CRITICAL: number; HIGH: number; MEDIUM: number; LOW: number };
  type LandBucket = {
    id: string;
    land: ProactiveAlert['land'];
    name: string;
    count: number;
    topPriority: string;
    counts: PriCounts;
  };
  const { landBuckets, hasUnresolved, summary } = useMemo(() => {
    const map = new Map<string, LandBucket>();
    let unresolved = 0;
    const counts: PriCounts = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
    const order = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 } as Record<string, number>;

    alerts.forEach(a => {
      const p = a.priority as keyof PriCounts;
      if (counts[p] !== undefined) counts[p] += 1;
      if (!a.land_id) return;
      if (!a.land) { unresolved++; return; }
      const ex = map.get(a.land_id);
      if (ex) {
        ex.count++;
        if (ex.counts[p] !== undefined) ex.counts[p] += 1;
        if ((order[a.priority] ?? 9) < (order[ex.topPriority] ?? 9)) ex.topPriority = a.priority;
      } else {
        const bucketCounts: PriCounts = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
        if (bucketCounts[p] !== undefined) bucketCounts[p] += 1;
        map.set(a.land_id, {
          id: a.land_id, land: a.land, name: a.land.name,
          count: 1, topPriority: a.priority, counts: bucketCounts,
        });
      }
    });

    return {
      landBuckets: Array.from(map.values()).sort((x, y) => {
        const po = (order[x.topPriority] ?? 9) - (order[y.topPriority] ?? 9);
        return po !== 0 ? po : y.count - x.count;
      }),
      hasUnresolved: unresolved > 0,
      summary: { total: alerts.length, lands: map.size, ...counts, unresolved },
    };
  }, [alerts]);

  // Newest first, like the home card and the offline cache; priority only breaks a tie.
  // (Priority-first put a 3-day-old CRITICAL above an alert raised minutes ago.)
  const sortedAlerts = useMemo(() => {
    const order = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 } as Record<string, number>;
    return [...alerts]
      .filter(a => {
        if (!selectedLandId) return true;
        if (selectedLandId === '__unresolved__') return a.land_id && !a.land;
        return a.land_id === selectedLandId;
      })
      .sort((a, b) => {
        const byTime = new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        if (byTime !== 0) return byTime;
        return (order[a.priority] ?? 2) - (order[b.priority] ?? 2);
      });
  }, [alerts, selectedLandId]);

  // ---- Loading skeleton ----------------------------------------------------
  if (loading) {
    return (
      <div className="min-h-full pb-nav-safe">
        <div className="space-y-3 px-[var(--lf-gut)] pt-3">
          {[1, 2, 3].map(i => (
            <div key={i} className="h-28 animate-pulse rounded-[var(--lf-r)] border border-border bg-card" />
          ))}
        </div>
      </div>
    );
  }

  // ---- Empty state ---------------------------------------------------------
  if (alerts.length === 0 && !showHistory) {
    return (
      <div className="min-h-full pb-nav-safe">
        <Header
          t={t} navigate={navigate}
          showHistory={false} setShowHistory={setShowHistory}
          unreadCount={0}
        />
        <div className="mx-auto flex min-h-[60vh] max-w-sm flex-col items-center justify-center gap-2 p-6 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-3xl bg-success/10 text-success">
            <CheckCircle className="h-8 w-8" aria-hidden />
          </span>
          <h2 className="lf-head text-foreground">{t('proactive.allClear', 'All clear')}</h2>
          <p className="lf-cap text-muted-foreground">
            {t('proactive.noAlerts', 'No active alerts right now. We will notify you the moment something needs attention.')}
          </p>
        </div>
      </div>
    );
  }

  // ---- Main ---------------------------------------------------------------
  return (
    <div className="min-h-full pb-nav-safe">
      <Header
        t={t} navigate={navigate}
        showHistory={showHistory} setShowHistory={setShowHistory}
        unreadCount={unreadCount}
      />

      <div className="space-y-3 px-[var(--lf-gut)] pb-6 pt-3">
        {/* Ambiguous nursery/transplant dates — ask for one date before we reason */}
        {clarifications.map(c => (
          <AnchorClarificationCard key={c.land_id} item={c} onSubmit={submitSowingDate} />
        ))}

        {/* How many alerts by urgency, then one pill per land (they wrap; nothing scrolls sideways) */}
        <ReportSummary summary={summary} />
        {(landBuckets.length > 0 || hasUnresolved) && (
          <div className="flex flex-wrap gap-2" role="group" aria-label={t('alerts.title_all_lands', 'All lands')}>
            <LandPill
              active={!selectedLandId}
              onClick={() => setLandFilter(null)}
              name={t('alerts.title_all_lands', 'All lands')}
              count={alerts.length}
            />
            {landBuckets.map(b => (
              <LandPill
                key={b.id}
                active={selectedLandId === b.id}
                onClick={() => setLandFilter(selectedLandId === b.id ? null : b.id)}
                cropId={resolveCrop(b.land?.current_crop)?.id ?? null}
                name={b.name}
                count={b.count}
                topPriority={b.topPriority}
              />
            ))}
            {hasUnresolved && (
              <LandPill
                active={selectedLandId === '__unresolved__'}
                onClick={() => setLandFilter(selectedLandId === '__unresolved__' ? null : '__unresolved__')}
                name={t('alerts.other_lands', 'Other lands')}
                count={summary.unresolved}
              />
            )}
          </div>
        )}

        {/* History banner */}
        {showHistory && (
          <p className="flex items-center gap-2 rounded-2xl bg-muted/60 px-3 py-2 lf-cap text-muted-foreground">
            <History className="h-4 w-4 shrink-0" aria-hidden />
            {t('alerts.history_banner', 'Showing all alerts, including old ones')}
          </p>
        )}

        {/* Filtered empty */}
        {sortedAlerts.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-[var(--lf-r)] border border-dashed border-border bg-card px-4 py-8 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
              <Bell className="h-6 w-6" aria-hidden />
            </span>
            <p className="lf-lab text-muted-foreground">{t('alerts.no_alerts_for_land', 'No alerts for this land')}</p>
          </div>
        )}

        {/* Alerts */}
        {sortedAlerts.map((alert) => {
          const cat = CATEGORY_TOKEN[alert.alert_category] || CATEGORY_TOKEN.GENERAL;
          const Icon = cat.icon;
          const title = textOf(alert, 'title');
          const message = textOf(alert, 'message');
          const actionText = textOf(alert, 'action_text');
          const isUnread = alert.status === 'PENDING' || alert.status === 'DELIVERED';
          const isHistorical = !['PENDING', 'DELIVERED', 'SEEN'].includes(alert.status);
          const isCritical = alert.priority === 'CRITICAL';
          const reading: LandNdviReading | undefined = alert.land_id ? ndviByLand.get(alert.land_id) : undefined;
          // The chip follows priority (how urgent); the card tint follows the land's satellite
          // crop health (how the crop looks); the icon keeps the category's colour.
          const railTone: Tone = PRIORITY_TONE[alert.priority] ?? 'muted';
          const health = healthTone(reading);
          const landCropId = resolveCrop(alert.land?.current_crop)?.id ?? null;
          const landCrop = alert.land?.current_crop ? cropNameOf(alert.land.current_crop, landCropId) : null;

          const open = (openAlertId === undefined ? sortedAlerts[0]?.id : openAlertId) === alert.id;
          const landName = alert.land_id ? (alert.land?.name || alert.land_name || t('alerts.unknown_land', '(unknown land)')) : null;

          return (
            <article
              key={alert.id}
              style={health ? { backgroundColor: health.surface, borderColor: health.border } : undefined}
              className={cn(
                'relative overflow-hidden rounded-[var(--lf-r)] border border-border bg-card',
                isHistorical && 'opacity-70',
                isCritical && !isHistorical && 'border-destructive/50',
              )}
            >
              {/* Always shown: what, how urgent, when, which land. Tapping opens or closes the rest. */}
              <button
                type="button"
                aria-expanded={open}
                onClick={() => { if (isUnread) markSeen(alert.id); setOpenAlertId(open ? null : alert.id); }}
                className="flex w-full items-start gap-3 p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className={cn('relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl', toneBg[cat.tone])}>
                  <Icon className="h-5 w-5" aria-hidden />
                  {isUnread && <span aria-hidden className={cn('absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-card', toneRail[railTone])} />}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="lf-lab block break-words text-foreground">{title}</span>
                  {/* Meta: priority • time • status */}
                  <span className="mt-1 flex flex-wrap items-center gap-1.5 lf-cap text-muted-foreground">
                    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold', toneBg[railTone])}>
                      <span className={cn('h-1.5 w-1.5 rounded-full', PRIORITY_DOT[alert.priority] || 'bg-muted-foreground')} />
                      {t(`proactive.priority.${alert.priority.toLowerCase()}`, alert.priority)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" aria-hidden />
                      {relativeTime(alert.created_at, lang)}
                    </span>
                    {isHistorical && (
                      <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 font-semibold">
                        {t(`alerts.status.${alert.status.toLowerCase()}`, alert.status)}
                      </span>
                    )}
                  </span>
                  {!open && (
                    <>
                      {landName && (
                        <span className="mt-1 block break-words lf-cap font-semibold text-foreground">
                          {landName}
                          {landCrop && <span className="font-normal text-muted-foreground">{' · '}{landCrop}</span>}
                        </span>
                      )}
                      <span className="mt-0.5 block break-words text-sm text-muted-foreground line-clamp-2">{message}</span>
                    </>
                  )}
                </span>
                <ChevronDown className={cn('mt-1 h-5 w-5 shrink-0 text-muted-foreground', open && 'rotate-180')} aria-hidden />
              </button>

              {open && (
              <div className="px-3 pb-3">
              {/* Which land: crop photo, land name, crop and area, then the satellite reading */}
              {alert.land_id && (
                <div className="flex items-center gap-2.5 rounded-2xl bg-background/70 p-2">
                  {landCropId ? (
                    <CropImage thumbOnly cropId={landCropId} cropName={landCrop || ''} className="h-10 w-10 rounded-xl border border-border text-lg" />
                  ) : (
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-primary/10 text-primary">
                      <Sprout className="h-5 w-5" aria-hidden />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="lf-cap break-words font-semibold text-foreground">
                      {alert.land?.name || alert.land_name || t('alerts.unknown_land', '(unknown land)')}
                      {(landCrop || alert.land?.area_acres) && (
                        <span className="font-normal text-muted-foreground">
                          {' · '}{[landCrop, alert.land?.area_acres ? `${alert.land.area_acres.toFixed(2)} ${t('alerts.acres_short', 'ac')}` : null].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </p>
                    <NdviChip reading={reading} lang={lang} tone={health} />
                  </div>
                </div>
              )}

              <p className="mt-2.5 break-words text-base leading-relaxed text-foreground">{message}</p>

              {/* Action — only when it is decision-graph output (v128+ alerts) */}
              {actionText && (
                <p className="mt-2.5 flex items-start gap-1.5 rounded-2xl bg-primary/10 px-3 py-2 lf-cap font-semibold text-primary">
                  <ChevronRight className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <span className="min-w-0 break-words">{actionText}</span>
                </p>
              )}

              <AlertEvidenceSection triggerData={alert.trigger_data || {}} category={alert.alert_category} />

              {/* One-tap germination question (DB-authored options) */}
              {(alert.trigger_data as any)?.question?.type === 'GERMINATION_CHECK' &&
                alert.status !== 'ACTED' &&
                !(alert.land_id && ambiguousLandIds.has(alert.land_id)) && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {((alert.trigger_data as any).question.options || []).map((opt: any) => (
                      <Button
                        key={opt.key}
                        variant={opt.confirmed ? 'default' : 'outline'}
                        disabled={answeringAlertId === alert.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleGerminationAnswer(alert, opt.confirmed === true);
                        }}
                        className="h-11 rounded-full border-border px-4"
                      >
                        {opt[`label_${lang}`] || opt.label_en || opt.key}
                      </Button>
                    ))}
                  </div>
                )}

              {/* Harvest card: after the harvest date, before the land is freed */}
              {(() => {
                const hq = harvestQuestionOf(alert);
                if (!hq || isHistorical || alert.status === 'ACTED' || !(localDayIso() > hq.harvest_date.slice(0, 10))) return null;
                return (
                  <Button
                    onClick={(e) => {
                      e.stopPropagation();
                      setHarvestCard({ alertId: alert.id, landId: hq.land_id, landName: alert.land?.name || alert.trigger_data?.land_name || null, question: hq });
                    }}
                    className="mt-3 h-12 w-full gap-1.5 rounded-full lf-lab"
                  >
                    <Sprout className="h-5 w-5" aria-hidden />
                    {t('alerts.harvest.update_button', 'Enter the harvest date')}
                  </Button>
                );
              })()}

              {/* One-tap "I watered this field" on a live irrigation alert */}
              {alert.alert_category === 'IRRIGATION' && !isHistorical && alert.land_id && (
                <Button
                  variant="outline"
                  disabled={answeringAlertId === alert.id}
                  onClick={(e) => { e.stopPropagation(); handleIrrigationAnswer(alert); }}
                  className="mt-3 h-auto min-h-12 w-full gap-1.5 whitespace-normal rounded-full border-primary/40 bg-background py-2 text-primary lf-lab"
                >
                  <Droplets className="h-5 w-5 shrink-0" aria-hidden />
                  {t('alerts.water.i_watered', 'I gave this field a full watering')}
                </Button>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
                <ChipButton onClick={(e) => { e.stopPropagation(); handleAskAI(alert); }} icon={<MessageCircle className="h-4 w-4" aria-hidden />}>
                  {t('proactive.askAI', 'Ask AI')}
                </ChipButton>
                <ChipButton onClick={(e) => { e.stopPropagation(); handleShare(alert); }} icon={<Share2 className="h-4 w-4" aria-hidden />}>
                  {t('alerts.share', 'Share')}
                </ChipButton>
                <ChipButton
                  onClick={(e) => { e.stopPropagation(); handleSpeak(alert); }}
                  icon={<Volume2 className={cn('h-4 w-4', isSpeaking && 'text-primary')} aria-hidden />}
                >
                  {t('alerts.speak', 'Read aloud')}
                </ChipButton>
                {!isHistorical && (
                  <div className="ml-auto flex items-center gap-2">
                    <ChipButton
                      onClick={(e) => { e.stopPropagation(); dismissAlert(alert.id); }}
                      icon={<X className="h-4 w-4" aria-hidden />}
                      variant="ghost"
                    >
                      {t('alerts.dismiss', 'Dismiss')}
                    </ChipButton>
                    <ChipButton
                      onClick={(e) => { e.stopPropagation(); markActed(alert.id); }}
                      icon={<CheckCircle className="h-4 w-4" aria-hidden />}
                      variant="primary"
                    >
                      {t('proactive.done', 'Done')}
                    </ChipButton>
                  </div>
                )}
              </div>
              </div>
              )}
            </article>
          );
        })}
      </div>

      <HarvestConfirmDialog
        card={harvestCard}
        open={!!harvestCard}
        onClose={() => setHarvestCard(null)}
        onAnswered={(c) => { markActed(c.alertId); setHarvestCard(null); }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Sub-components                                                            */
/* -------------------------------------------------------------------------- */

/** The land's newest quality-passed satellite reading, with its date and a crop-health meter;
 *  marked old (and left uncoloured) when the DB says it is not fresh. */
function NdviChip({ reading, lang, tone }: {
  reading: LandNdviReading | undefined; lang: string; tone: NdviTone | null;
}) {
  const { t } = useTranslation();
  if (!reading) {
    return (
      <p className="mt-0.5 flex items-center gap-1 lf-cap text-muted-foreground">
        <Satellite className="h-3.5 w-3.5 shrink-0" aria-hidden />{t('alerts.ndvi_none', 'No recent satellite picture')}
      </p>
    );
  }
  const date = new Date(`${reading.date}T00:00:00`).toLocaleDateString(`${lang === 'en' ? 'en-IN' : lang}-u-nu-latn`, { day: 'numeric', month: 'short' });
  const label = t('alerts.ndvi_chip', { value: formatNdviValue(reading.ndvi), date, defaultValue: 'Satellite {{value}} · {{date}}' });
  const pct = Math.max(6, Math.round(ndviRatio(reading.ndvi) * 100));
  return (
    <div className="mt-0.5 space-y-1">
      <p className="flex flex-wrap items-center gap-1 lf-cap text-muted-foreground">
        <Satellite className="h-3.5 w-3.5 shrink-0" style={tone ? { color: tone.color } : undefined} aria-hidden />
        <span className="font-semibold text-foreground">{label}</span>
        {!reading.isFresh && <span className="rounded-full bg-muted px-2">{t('alerts.ndvi_old', 'old picture')}</span>}
      </p>
      {/* Slim crop-health bar on the same red→amber→green scale as the card tint. */}
      <div role="img" aria-label={label} className="h-1.5 w-full max-w-[160px] overflow-hidden rounded-full bg-muted">
        <div className={cn('h-full rounded-full', !tone && 'bg-muted-foreground/40')} style={{ width: `${pct}%`, ...(tone ? { backgroundColor: tone.color } : {}) }} />
      </div>
    </div>
  );
}

function Header({
  t, navigate, showHistory, setShowHistory, unreadCount,
}: any) {
  return (
    <div className="sticky top-0 z-20 border-b border-border bg-background">
      <div className="lf-pagebar flex items-center gap-1 py-1.5 pl-1 pr-3">
        <Button variant="ghost" size="icon" onClick={() => navigate('/app/home')} aria-label={t('common.back')} className="h-12 w-12 shrink-0 rounded-full">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h1 className="flex min-w-0 flex-1 items-center gap-2 lf-lab text-foreground">
          <span className="truncate">{t('proactive.title', 'Proactive Alerts')}</span>
          {unreadCount > 0 && (
            <span className="grid h-6 min-w-6 shrink-0 place-items-center rounded-full bg-destructive px-1.5 lf-cap font-bold text-destructive-foreground">{unreadCount}</span>
          )}
        </h1>
        <Button
          variant={showHistory ? 'default' : 'outline'}
          className="h-11 shrink-0 gap-1.5 rounded-full border-border px-3.5 lf-cap font-semibold"
          onClick={() => setShowHistory(!showHistory)}
        >
          {showHistory ? <RotateCcw className="h-4 w-4" aria-hidden /> : <History className="h-4 w-4" aria-hidden />}
          {showHistory ? t('alerts.current', 'Current') : t('alerts.history', 'History')}
        </Button>
      </div>
    </div>
  );
}

/** Alerts by urgency in one line: total, then a chip per priority that has any. */
function ReportSummary({ summary }: { summary: any }) {
  const { t } = useTranslation();
  const total = summary.total || 0;
  const segments = ([
    { tone: 'destructive' as Tone, value: summary.CRITICAL || 0, key: 'CRITICAL' },
    { tone: 'warning' as Tone,     value: summary.HIGH || 0,     key: 'HIGH' },
    { tone: 'primary' as Tone,     value: summary.MEDIUM || 0,   key: 'MEDIUM' },
    { tone: 'success' as Tone,     value: summary.LOW || 0,      key: 'LOW' },
  ] as { tone: Tone; value: number; key: string }[]).filter(s => s.value > 0);

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[var(--lf-r)] border border-border bg-card px-3 py-2.5">
      <p className="flex items-baseline gap-1.5">
        <span className="lf-head leading-none text-foreground">{total}</span>
        <span className="lf-cap text-muted-foreground">{t('alerts.alerts_count', { count: total, defaultValue: 'alerts' })}</span>
        <span className="lf-cap text-muted-foreground">· {t('alerts.land_count', { count: summary.lands || 0, defaultValue: '{{count}} lands' })}</span>
      </p>
      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        {segments.map(s => (
          <span key={s.key} className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 lf-cap font-semibold', toneBg[s.tone])}>
            <span className={cn('h-1.5 w-1.5 rounded-full', toneRail[s.tone])} />
            {s.value} {t(`proactive.priority.${s.key.toLowerCase()}`, s.key)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** One land in the filter row: crop photo, name and how many alerts it has. */
function LandPill({ active, onClick, cropId, name, count, topPriority }: {
  active: boolean; onClick: () => void; cropId?: string | null; name: string; count: number; topPriority?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'flex min-h-11 max-w-full items-center gap-2 rounded-full border py-1 pl-1.5 pr-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active ? 'border-primary bg-primary/10' : 'border-border bg-card hover:bg-muted/60',
      )}
    >
      {cropId ? (
        <CropImage thumbOnly cropId={cropId} cropName={name} className="h-8 w-8 rounded-full border border-border text-sm" />
      ) : (
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
          <LayoutGrid className="h-4 w-4" aria-hidden />
        </span>
      )}
      <span className="min-w-0 truncate lf-cap font-semibold text-foreground">{name}</span>
      <span className={cn(
        'grid h-6 min-w-6 shrink-0 place-items-center rounded-full px-1.5 lf-cap font-bold',
        count === 0 ? 'bg-muted text-muted-foreground' :
        topPriority === 'CRITICAL' ? 'bg-destructive text-destructive-foreground' :
        topPriority === 'HIGH' ? 'bg-warning text-warning-foreground' :
        'bg-primary text-primary-foreground',
      )}>
        {count}
      </span>
    </button>
  );
}

function ChipButton({
  children, onClick, icon, variant = 'default',
}: {
  children: React.ReactNode;
  onClick: (e: React.MouseEvent) => void;
  icon?: React.ReactNode;
  variant?: 'default' | 'primary' | 'ghost';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 lf-cap font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        variant === 'primary' && 'bg-primary text-primary-foreground hover:bg-primary/90',
        variant === 'default' && 'border border-border bg-background text-foreground hover:bg-muted/60',
        variant === 'ghost' && 'text-muted-foreground hover:bg-muted',
      )}
    >
      {icon}
      {children}
    </button>
  );
}
