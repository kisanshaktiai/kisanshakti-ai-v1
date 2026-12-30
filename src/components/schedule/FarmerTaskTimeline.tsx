import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { AlertCircle, BookOpen, Bug, Camera, Check, ChevronDown, ChevronsDown, ChevronsUp, Clock, Droplets, Leaf, Loader2, Package, Pencil, Scissors, ShieldAlert, Volume2, VolumeX, Zap } from 'lucide-react';
import { differenceInDays, format, isPast, isToday, isTomorrow } from 'date-fns';
import { useReducedMotion } from 'framer-motion';
import { TaskCompletionSection } from './TaskCompletionSection';
import { VideoHelpButton } from './VideoHelpButton';
import ProductRecommendationCard from './ProductRecommendationCard';
import TaskEditDialog from './TaskEditDialog';
import { cn } from '@/lib/utils';
import { buildScheduleTaskPresentation } from '@/lib/scheduleTaskPresentation';
import { useTextToSpeech } from '@/hooks/useTextToSpeech';
import { cloudProvider } from '@/services/tts/providers/cloudProvider';
import { toast } from 'sonner';
import { useLanguageStore } from '@/stores/languageStore';
import { useTranslation } from 'react-i18next';
import StagePhaseBadge from './StagePhaseBadge';
import type { StagePhase } from '@/hooks/useLandStage';
import { resolveTaskTypeConfig } from '@/lib/taskTypeIcons';

interface Task {
  id: string; task_date: string; task_type: string; task_name: string;
  task_description?: string; status: string; priority: string; weather_dependent: boolean;
  climate_adjusted?: boolean; instructions?: string[]; detailed_steps?: string[]; precautions?: string[];
  resources?: Record<string, any>; completed_at?: string; stage_uuid?: string | null; language?: string;
  product_recommendations?: Array<{ product_name: string; brand?: string; dose_per_acre?: string; price_estimate?: number; product_type?: string; active_ingredient?: string; application_method?: string }>;
}

interface Props {
  layout?: 'basic' | 'stage';
  tasks: Task[]; onTaskClick?: (task: Task) => void; onTaskComplete?: () => void;
  onTaskUpdate?: (taskId: string, updates: Partial<Task>) => void; onTakePhoto?: (task: Task) => void;
  onEditTask?: (task: Task) => void; stagePhaseOfTask?: (task: { stage_uuid?: string | null }) => StagePhase;
  /** A task the page was opened for: its card is opened and scrolled into view once. */
  focusTaskId?: string | null;
}

// Measures the fixed/sticky bars stacked over the top and bottom of the viewport (app header,
// then the page's own sticky header under it; the floating bottom nav) so an opened card or its
// "mark done" section is scrolled into the free gap of the one page scroll, not under a bar.
function measureObstructions(): { top: number; bottom: number } {
  if (typeof document === 'undefined') return { top: 0, bottom: 0 };
  const x = Math.round(window.innerWidth / 2);
  const coveredBy = (y: number) => {
    let rect: DOMRect | null = null;
    for (const el of document.elementsFromPoint(x, y)) {
      for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
        const pos = getComputedStyle(n).position;
        if (pos === 'fixed' || pos === 'sticky') { rect = n.getBoundingClientRect(); break; }
      }
      if (rect) break;
    }
    return rect;
  };
  let top = 0;
  for (let i = 0; i < 4; i += 1) {
    const rect = coveredBy(top + 2);
    if (!rect || rect.top > top + 2 || rect.bottom <= top + 2) break;
    top = Math.min(rect.bottom, window.innerHeight / 2);
  }
  let bottom = 0;
  // A floating bottom bar sits a little above the screen edge, so look a few points up.
  for (const gap of [2, 14, 26, 38]) {
    const rect = coveredBy(window.innerHeight - gap);
    if (rect) { bottom = Math.min(window.innerHeight - rect.top, window.innerHeight / 3); break; }
  }
  return { top, bottom };
}

const typeConfig = {
  irrigation: { icon: Droplets }, fertilizer: { icon: Leaf }, nutrition: { icon: Leaf },
  pesticide: { icon: Bug }, pest_management: { icon: Bug }, disease_management: { icon: Bug },
  weeding: { icon: Scissors }, weed_management: { icon: Scissors }, harvest: { icon: Package },
  other: { icon: AlertCircle },
};

export default function FarmerTaskTimeline({ tasks, onTaskComplete, onTaskUpdate, onTakePhoto, stagePhaseOfTask, layout = 'basic', focusTaskId }: Props) {
  const { t } = useTranslation();
  const { currentLanguage } = useLanguageStore();
  const reduceMotion = useReducedMotion();
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(() => layout === 'stage' ? tasks[0]?.id ?? null : null);
  // null keeps the existing one-card behavior; bulk expansion tracks only the displayed task IDs.
  const [bulkExpandedIds, setBulkExpandedIds] = useState<Set<string> | null>(null);
  const allExpanded = tasks.length > 0 && tasks.every((task) => bulkExpandedIds ? bulkExpandedIds.has(task.id) : expandedTaskId === task.id);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [speakingTaskId, setSpeakingTaskId] = useState<string | null>(null);
  // Optional farmer MEASUREMENT; never default to the scheduled water volume.
  const [actualIrrigationLitres, setActualIrrigationLitres] = useState<Record<string, string>>({});
  // The TTS service maps the app language to a device locale itself, so no
  // per-language map is kept here (a map silently sent every unlisted language
  // to en-US, which read Indian-script text with an English voice).
  const { speak, stop, isSpeaking, isSupported, isVoicesLoaded, voiceUnavailable, openVoiceInstall, canInstallVoice } =
    useTextToSpeech({ language: currentLanguage });
  const fmt = (d: Date, opts: Intl.DateTimeFormatOptions) => { try { return new Intl.DateTimeFormat(`${currentLanguage || 'en'}-IN`, { ...opts, numberingSystem: 'latn' }).format(d); } catch { return format(d, 'dd MMM'); } };
  // An opened card grows inside the page's one scroll (no scroll box of its own): its top is
  // brought just under the headers.
  const fitCard = useCallback((taskId: string) => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = document.getElementById(`task-card-${taskId}`);
      if (!el) return;
      el.style.scrollMarginTop = `${measureObstructions().top + 8}px`;
      el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    }));
  }, [reduceMotion]);
  const focusDoneRef = useRef<string | null>(null);
  useEffect(() => {
    if (!focusTaskId || focusDoneRef.current === focusTaskId || !tasks.some((task) => task.id === focusTaskId)) return;
    focusDoneRef.current = focusTaskId;
    setBulkExpandedIds(null);
    setExpandedTaskId(focusTaskId);
    fitCard(focusTaskId);
  }, [focusTaskId, tasks, fitCard]);
  const groupedTasks = useMemo(() => tasks.reduce((acc, task) => { (acc[task.task_date] ||= []).push(task); return acc; }, {} as Record<string, Task[]>), [tasks]);

  // Ask which natural voices exist as soon as the screen opens, so tapping the
  // speaker icon starts speaking instead of waiting for that check.
  useEffect(() => { cloudProvider.warmUp(); }, []);



  const speakTask = (task: Task) => {
    // Only engine support gates playback. The voice inventory is NOT a gate:
    // a handset can speak while reporting no inventory, and gating on it
    // silenced Read Aloud on the schedule screen entirely.
    if (!isSupported) { toast.error(t('schedule.task_card.read_aloud')); return; }
    if (isSpeaking && speakingTaskId === task.id) { stop(); setSpeakingTaskId(null); return; }
    const p = buildScheduleTaskPresentation(task as any, t, currentLanguage);
    speak([p.what, ...p.how, ...p.howMuch].filter(Boolean).join('. '));
    setSpeakingTaskId(task.id);
  };

  // When the handset has no voice for this language, say so and offer the
  // system voice installer instead of failing silently.
  useEffect(() => {
    if (!voiceUnavailable) return;
    setSpeakingTaskId(null);
    toast.error(t('schedule.task_card.voice_not_installed', 'Voice not installed on this device'), {
      action: canInstallVoice
        ? { label: t('schedule.task_card.install_voice', 'Install'), onClick: () => { void openVoiceInstall(); } }
        : undefined,
    });
  }, [voiceUnavailable, canInstallVoice, openVoiceInstall, t]);

  // A past card the farmer has not confirmed: tapping the tick opens the card at the
  // "date you did this work" question instead of recording today's date for old work.
  const openForConfirmation = (taskId: string) => {
    setBulkExpandedIds((ids) => ids ? new Set([...ids, taskId]) : null);
    setExpandedTaskId(taskId);
    fitCard(taskId);
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => {
      const section = document.getElementById(`task-completion-${taskId}`);
      if (!section) return;
      const { top, bottom } = measureObstructions();
      section.style.scrollMarginTop = `${top + 8}px`;
      section.style.scrollMarginBottom = `${bottom + 8}px`;
      section.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
    })));
  };

  // 2026-12-02: a card can be marked done only from its own day (the server enforces the same rule).
  const localToday = format(new Date(), 'yyyy-MM-dd');
  const notDueToast = (date?: string) => {
    const day = date ? fmt(new Date(`${String(date).slice(0, 10)}T12:00:00`), { day: '2-digit', month: 'short' }) : '';
    toast.info(t('schedule.completion.not_due_yet', { date: day }));
  };

  const complete = async (taskId: string, completed: boolean, workDate?: string) => {
    const irrigationTask = tasks.find((task) => task.id === taskId && task.task_type === 'irrigation');
    const rawLitres = actualIrrigationLitres[taskId]?.trim() ?? '';
    const parsedLitres = rawLitres ? Number(rawLitres) : null;
    if (completed && irrigationTask && rawLitres && (parsedLitres === null || !Number.isFinite(parsedLitres) || parsedLitres <= 0)) {
      toast.error(t('schedule.irrigation.invalid_actual_litres', 'Enter a positive measured volume in litres, or leave blank if unknown.'));
      throw new Error('Invalid measured irrigation volume');
    }
    const actualResources = completed && irrigationTask && parsedLitres != null
      ? { volume_litres: parsedLitres } : null;
    // workDate (yyyy-MM-dd) is the day the farmer says he did past work. Only the day is known,
    // so it is sent as that local day at noon; today (or no workDate) is sent as now, because the
    // server refuses a completion time in the future.
    const completedAt = !completed ? undefined
      : workDate && workDate < format(new Date(), 'yyyy-MM-dd') ? new Date(`${workDate}T12:00:00`).toISOString()
      : new Date().toISOString();
    onTaskUpdate?.(taskId, { status: completed ? 'completed' : 'pending', completed_at: completedAt });
    try {
      const { schedulesApi } = await import('@/services/schedulesApi');
      const saved = await schedulesApi.setTaskCompletion(taskId, completed, completedAt, actualResources);
      // Recurring irrigation/scouting cards can remain pending after an event.
      // Always render server-confirmed date/status rather than optimistic "done".
      if (saved) onTaskUpdate?.(taskId, saved);
      if (completed && irrigationTask) setActualIrrigationLitres((prev) => ({ ...prev, [taskId]: '' }));
      onTaskComplete?.();
    } catch (error) {
      onTaskUpdate?.(taskId, { status: completed ? 'pending' : 'completed' });
      // The server refuses work marked before its card's day (TASK_NOT_DUE_YET); say the day, not "sync failed".
      const refused = error as { code?: string; dueDate?: string };
      if (refused?.code === 'TASK_NOT_DUE_YET') notDueToast(refused.dueDate ?? tasks.find((task) => task.id === taskId)?.task_date);
      else toast.error(t('schedule.toast.sync_failed'));
      console.error('Task completion sync failed', error);
      throw error;
    }
  };

  return (
    <section className="space-y-3" aria-label={t('schedule.timeline.current_work')}>
      {tasks.length > 1 && (
        <div className="flex justify-end">
          <Button type="button" variant="outline" className="min-h-11 gap-2 rounded-full px-4"
            aria-expanded={allExpanded}
            onClick={(event) => {
              event.stopPropagation();
              setBulkExpandedIds(allExpanded ? null : new Set(tasks.map((task) => task.id)));
              setExpandedTaskId(null);
            }}>
            {allExpanded ? <ChevronsUp className="size-4" aria-hidden /> : <ChevronsDown className="size-4" aria-hidden />}
            {t(allExpanded ? 'schedule.timeline.collapse_all' : 'schedule.timeline.expand_all')}
          </Button>
        </div>
      )}
      <div className={cn('relative space-y-4', layout === 'basic' && 'pl-8')}>
        {layout === 'basic' && <div className="absolute bottom-2 left-[13px] top-2 w-0.5 rounded-full bg-border" aria-hidden="true" />}
        {Object.entries(groupedTasks).map(([date, dateTasks]) => {
          const d = new Date(date);
          const past = isPast(d) && !isToday(d);
          const days = differenceInDays(d, new Date());
          const dayText = fmt(d, { day: '2-digit', month: 'short' });
          const label = isToday(d) ? t('schedule.timeline.today') : isTomorrow(d) ? t('schedule.timeline.tomorrow') : days > 0 && days <= 7 ? fmt(d, { weekday: 'long' }) : dayText;
          const allDone = dateTasks.every((task) => task.status === 'completed');
          return (
            <section key={date} className="relative">
              {layout === 'basic' && <div className={cn('absolute -left-8 top-0.5 z-10 flex size-7 items-center justify-center rounded-full border-2 border-background',
                allDone ? 'bg-success text-success-foreground' : isToday(d) ? 'bg-primary text-primary-foreground' : past ? 'bg-muted text-muted-foreground' : 'bg-card text-foreground ring-1 ring-border')}>
                {allDone ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : <Clock className="size-3.5" strokeWidth={2.5} aria-hidden />}
              </div>}
              <div className="mb-2 flex min-h-8 items-center gap-2">
                <h4 className="lf-lab text-foreground">{label}</h4>
                {layout === 'basic' && label !== dayText && <span className="lf-cap text-muted-foreground">{dayText}</span>}
              </div>

              <div className="space-y-3">
                {dateTasks.map((task) => {
                  const config = resolveTaskTypeConfig(typeConfig, task.task_type);
                  const Icon = config.icon;
                  const p = buildScheduleTaskPresentation(task as any, t, currentLanguage);
                  const completed = task.status === 'completed';
                  // Dated before the schedule was made and not yet confirmed by the farmer. It is still his
                  // work to confirm: only he knows whether and when it was done.
                  const expired = task.resources?.timeline?.state === 'HISTORICAL_UNCONFIRMED' && !completed;
                  const overdue = past && task.status === 'pending';
                  const notDue = !completed && String(task.task_date).slice(0, 10) > localToday;
                  const expanded = bulkExpandedIds ? bulkExpandedIds.has(task.id) : expandedTaskId === task.id;
                  const precautions = (Array.isArray(task.precautions) ? task.precautions : Array.isArray(task.resources?.precautions) ? task.resources.precautions : []).filter(Boolean);
                  const tone = completed ? 'bg-success/15 text-success' : expired ? 'bg-muted text-muted-foreground' : overdue ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary';
                  const statusChip = completed ? 'border-success/40 bg-success/10 text-success'
                    : expired ? 'border-border bg-muted text-muted-foreground'
                    : overdue ? 'border-destructive/40 bg-destructive/10 text-destructive'
                    : ['high', 'critical'].includes(task.priority) ? 'border-warning/50 bg-warning/15 text-foreground'
                    : 'border-border bg-muted text-muted-foreground';
                  return (
                    <Collapsible key={task.id} open={expanded} onOpenChange={(open) => {
                      if (bulkExpandedIds) {
                        setBulkExpandedIds((ids) => {
                          const next = new Set(ids);
                          if (open) next.add(task.id); else next.delete(task.id);
                          return next;
                        });
                      } else setExpandedTaskId(open ? task.id : null);
                      if (open) fitCard(task.id);
                    }}>
                      <article id={`task-card-${task.id}`}
                        className={cn('relative overflow-hidden rounded-[var(--lf-r)] border bg-card text-card-foreground',
                          completed ? 'border-success/50' : expired ? 'border-dashed border-border' : overdue ? 'border-destructive/50' : expanded ? 'border-primary/60' : 'border-border')}>
                        <CollapsibleTrigger asChild>
                          <Button variant="ghost" className="relative h-auto min-h-20 w-full shrink-0 justify-start rounded-none p-0 text-left font-normal hover:bg-muted/40" aria-label={`${p.what}. ${expanded ? t('schedule.timeline.collapse') : t('schedule.timeline.expand')}`}>
                            <span className="flex min-w-0 flex-1 items-start gap-3 py-3 pl-3 pr-3">
                              <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-2xl', tone)}><Icon className="size-5" aria-hidden /></span>
                              <span className="min-w-0 flex-1 whitespace-normal">
                                {/* Only the title row leaves room for the done tick; the rest of the card uses the full width. */}
                                <span className="flex flex-wrap items-center gap-1.5 pr-12">
                                  <span className="lf-lab text-card-foreground">{p.what}</span>
                                  <StagePhaseBadge phase={stagePhaseOfTask?.(task)} dayIsOver={past} dayIsAhead={String(task.task_date).slice(0, 10) > localToday} />
                                </span>
                                {!expanded && p.how[0] && <span className="mt-1 line-clamp-2 lf-cap text-muted-foreground">{p.how[0]}</span>}
                                <span className="mt-2 flex flex-wrap gap-1.5 pr-7">
                                  <span className={cn('inline-flex items-center rounded-full border px-2.5 py-0.5 lf-cap font-semibold', statusChip)}>
                                    {completed ? t('schedule.timeline.done') : expired ? t('schedule.completion.unconfirmed') : overdue ? t('schedule.task_card.overdue') : t(`schedule.task.${task.priority}`, task.priority)}
                                  </span>
                                  {task.weather_dependent && <span className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 lf-cap font-semibold text-muted-foreground"><Droplets className="size-3.5" aria-hidden />{t('schedule.badges.weather')}</span>}
                                  {task.climate_adjusted && <span className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 lf-cap font-semibold text-muted-foreground"><Zap className="size-3.5" aria-hidden />{t('schedule.badges.ai_adjusted')}</span>}
                                </span>
                              </span>
                              <ChevronDown className={cn('absolute bottom-3 right-4 size-5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none', expanded && 'rotate-180')} aria-hidden />
                            </span>
                          </Button>
                        </CollapsibleTrigger>
                        <button
                          type="button"
                          aria-pressed={completed}
                          aria-disabled={notDue || undefined}
                          aria-label={completed ? t('schedule.completion.unmark', 'Mark as not done') : notDue ? t('schedule.completion.not_due_yet', { date: dayText }) : t('schedule.completion.mark_complete', 'Mark complete')}
                          onClick={(event) => { event.stopPropagation(); if (notDue) { notDueToast(task.task_date); return; } if (expired) { openForConfirmation(task.id); return; } void complete(task.id, !completed).catch(() => undefined); }}
                          className={cn('absolute right-3 top-3 z-10 flex size-11 items-center justify-center rounded-full border-2 transition-colors duration-200 active:scale-95 motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            completed ? 'border-success bg-success text-success-foreground' : notDue ? 'border-dashed border-border bg-muted text-muted-foreground/50' : 'border-border bg-background text-muted-foreground hover:border-primary hover:text-primary')}
                        >
                          <Check className="size-5" strokeWidth={3} aria-hidden />
                        </button>

                        <CollapsibleContent>
                          <div className="space-y-4 border-t border-border p-3" onClick={(event) => event.stopPropagation()}>
                            {p.howMuch.length > 0 && (
                              <section className="grid gap-2 sm:grid-cols-2">
                                {p.howMuch.map((amount, index) => <div key={index} className="rounded-2xl border border-primary/30 bg-primary/5 p-3"><p className="lf-cap font-semibold text-muted-foreground">{t('schedule.farmer_task.how_much')}</p><p className="lf-head mt-0.5 text-foreground">{amount}</p></div>)}
                              </section>
                            )}
                            <section aria-labelledby={`steps-${task.id}`}>
                              <h5 id={`steps-${task.id}`} className="lf-lab mb-2 text-card-foreground">{t('schedule.farmer_task.how')}</h5>
                              {p.how.length > 0
                                ? <ol className="space-y-2">{p.how.map((step, index) => <li key={index} className="flex items-start gap-2.5 rounded-2xl bg-muted/50 px-2.5 py-2.5 text-base leading-relaxed text-foreground"><span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary lf-cap font-bold text-primary-foreground">{index + 1}</span><span className="min-w-0 break-words">{step}</span></li>)}</ol>
                                : <p className="rounded-2xl bg-muted/50 p-3 lf-cap text-foreground">{t('schedule.farmer_task.how_not_available')}</p>}
                            </section>
                            {precautions.length > 0 && <section className="rounded-2xl border border-warning/50 bg-warning/10 p-3"><h5 className="lf-lab mb-1.5 flex items-center gap-2 text-foreground"><ShieldAlert className="size-5 text-warning" aria-hidden />{t('schedule.task_card.precautions')}</h5><ul className="space-y-1.5">{precautions.map((item: string, index: number) => <li key={index} className="lf-cap text-foreground">• {item}</li>)}</ul></section>}
                            {p.needsTranslation && <p className="rounded-2xl border border-warning/50 bg-warning/10 p-3 lf-cap font-semibold text-foreground">{t('schedule.farmer_task.translation_pending')}</p>}
                            {p.technicalDetails.length > 0 && <details className="rounded-2xl border border-border bg-muted/40 px-3 py-1"><summary className="flex min-h-11 cursor-pointer items-center gap-2 lf-cap font-semibold text-foreground"><BookOpen className="size-4" aria-hidden />{t('schedule.farmer_task.technical_details')}</summary><ul className="space-y-2 pb-2">{p.technicalDetails.map((line, index) => <li key={index} className="lf-cap text-foreground">{line}</li>)}</ul></details>}
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                              {onTakePhoto && <Button type="button" variant="outline" className="h-12 gap-2 rounded-full border-border" onClick={() => onTakePhoto(task)}><Camera className="size-4" aria-hidden />{t('schedule.task_card.photo', 'Photo')}</Button>}
                              <Button type="button" variant="outline" className="h-12 gap-2 rounded-full border-border" onClick={() => setEditingTask(task)}><Pencil className="size-4" aria-hidden />{t('schedule.dialog.edit')}</Button>
                              <VideoHelpButton category={task.task_type} taskType={p.what} variant="outline" size="default" className="h-12 rounded-full border-border" />
                              <Button type="button" variant="outline" className="h-12 gap-2 rounded-full border-border" onClick={() => speakTask(task)} disabled={!isSupported || !isVoicesLoaded} aria-label={t('schedule.listen')}>
                                {!isVoicesLoaded ? <Loader2 className="size-4 animate-spin" aria-hidden /> : isSpeaking && speakingTaskId === task.id ? <VolumeX className="size-4" aria-hidden /> : <Volume2 className="size-4" aria-hidden />}{t('schedule.listen')}
                              </Button>
                            </div>
                            {((task.product_recommendations?.length ?? 0) > 0 || Number(task.resources?.labor_cost) > 0) && <ProductRecommendationCard products={task.product_recommendations || []} landAreaAcres={1} laborCost={task.resources?.labor_cost || 0} laborDays={task.resources?.labor_days || 0} laborWorkers={task.resources?.labor_workers || 0} laborDaysPerAcre={task.resources?.labor_days_per_acre || 0} laborDailyWage={task.resources?.labor_daily_wage || 350} laborDescription={task.resources?.labor_description || ''} />}
                            {!expired && task.task_type === 'irrigation' && task.status !== 'completed' && (
                              <div className="space-y-2 rounded-2xl border border-border p-3">
                                <label className="lf-lab block text-foreground" htmlFor={`irrigation-volume-${task.id}`}>
                                  {t('schedule.irrigation.actual_litres_label', 'Actual water applied (litres, optional)')}
                                </label>
                                <input
                                  id={`irrigation-volume-${task.id}`}
                                  type="number" inputMode="decimal" min="0" step="any"
                                  className="h-12 w-full rounded-full border border-input bg-background px-4 text-base text-foreground"
                                  value={actualIrrigationLitres[task.id] ?? ''}
                                  onChange={(event) => setActualIrrigationLitres((prev) => ({ ...prev, [task.id]: event.target.value }))}
                                  placeholder={t('schedule.irrigation.actual_litres_placeholder', 'Leave blank if not measured')}
                                />
                                <p className="lf-cap text-muted-foreground">
                                  {t('schedule.irrigation.actual_litres_hint', 'Only enter water you measured. Planned amounts are not actual measurements.')}
                                </p>
                              </div>
                            )}
                            <TaskCompletionSection taskId={task.id} status={task.status} completedAt={task.completed_at} askWorkDate={expired} plannedDate={task.task_date} notDueText={notDue ? t('schedule.completion.not_due_yet', { date: dayText }) : undefined} onComplete={(id, workDate) => complete(id, true, workDate)} onUnmark={(id) => complete(id, false)} />
                          </div>
                        </CollapsibleContent>
                      </article>
                    </Collapsible>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
      <TaskEditDialog task={editingTask} open={!!editingTask} onOpenChange={(open) => !open && setEditingTask(null)} onSave={() => onTaskComplete?.()} />
    </section>
  );
}
