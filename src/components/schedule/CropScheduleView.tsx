import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import ScheduleSummaryBar from './ScheduleSummaryBar';
import { Calendar, RefreshCw, Plus, Sprout, Camera } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { supabase, getSessionToken } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useAuthStore } from '@/stores/authStore';
import { useTextToSpeech } from '@/hooks/useTextToSpeech';
import { cloudProvider } from '@/services/tts/providers/cloudProvider';
import { useTranslation } from 'react-i18next';
import { format, addDays, isToday, isTomorrow, isPast, differenceInDays } from 'date-fns';
import { cn } from '@/lib/utils';
import TaskTimeline from './TaskTimeline';
import TaskActionDialog from './TaskActionDialog';
import { type ClimateState } from './ClimateAlertBanner';
import ScheduleFieldCard from './ScheduleFieldCard';
import CropStageTimeline from './CropStageTimeline';
import type { SavedStage } from '@/lib/scheduleStageTimeline';
import { useLandStage } from '@/hooks/useLandStage';
import { TaskPhotoUploadDialog } from './TaskPhotoUploadDialog';
import { useSchedules } from '@/hooks/useSchedules';
import { localDB } from '@/services/localDB';
import { useCropNames } from '@/hooks/useCropNames';
import { useLandCropIds } from '@/hooks/useLandCropIcons';
import { resolveCrop } from '@/lib/cropNames';
import { tabForTaskDate, type ScheduleTab } from '@/lib/scheduleDeepLink';

interface CropSchedule {
  id: string;
  land_id: string;
  crop_name: string;
  crop_variety?: string;
  sowing_date: string;
  expected_harvest_date?: string;
  is_active: boolean;
  generated_at: string;
  last_weather_update?: string;
  farming_type?: string;
}

interface ScheduleTask {
  id: string;
  schedule_id: string;
  task_date: string;
  task_type: string;
  task_name: string;
  task_description?: string;
  duration_hours?: number;
  priority: string;
  weather_dependent: boolean;
  resources?: any;
  estimated_cost?: number;
  instructions?: string[];
  precautions?: string[];
  ideal_weather?: any;
  weather_risk_level?: string;
  status: string;
  completed_at?: string;
  completion_notes?: string;
  language?: string;
  currency?: string;
  stage_uuid?: string | null;
  stage_key?: string | null;
  stage_name?: string | null;
  stage_order?: number | null;

}

interface CropScheduleViewProps {
  landId: string;
  landName: string;
  currentCrop?: string;
  /** lands.current_crop_id of this land, when the land has one (used only for the crop photo). */
  currentCropId?: string | null;
  onBack?: () => void;
  summaryTarget?: HTMLDivElement | null;
  /** Opened from a link to one task: show the tab that lists it and open its card. */
  focusTaskId?: string | null;
  /** Day of that task (yyyy-MM-dd); used when the task id is no longer in the schedule. */
  focusDate?: string | null;
  /** Tab to open on when the link names no task (e.g. the full timetable). */
  initialView?: ScheduleTab | null;
}

const CropScheduleView: React.FC<CropScheduleViewProps> = ({ landId, landName, currentCrop, currentCropId, onBack, summaryTarget, focusTaskId, focusDate, initialView }) => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuthStore();
  const { t, i18n } = useTranslation();
  // The TTS service maps the app language to a device locale itself. The previous
  // ternary listed only four languages and sent the other ten to en-US, which read
  // Indian-script text with an English voice.
  const { speak, stop, isSpeaking, voiceUnavailable, openVoiceInstall, canInstallVoice } =
    useTextToSpeech({ language: i18n.language });

  // Warm the natural-voice check when the screen opens, so the speaker icon
  // starts speaking immediately.
  useEffect(() => { cloudProvider.warmUp(); }, []);


  
  // Land stage SSOT (lands.stage_uuid) — read-only; tasks never compute their own stage
  const { stage: landStage, phaseOfTask, hasStageDisagreement } = useLandStage(landId);
  // Crop photo and crop name come from the crops master: the schedule's own crop name first,
  // then the land's crop (current_crop_id, else the crop of its resolved stage).
  const cropNameOf = useCropNames();
  const landForCrop = React.useMemo(() => [{ id: landId, current_crop_id: currentCropId ?? null, stage_uuid: landStage?.stageUuid ?? null }], [landId, currentCropId, landStage?.stageUuid]);
  const landCropIds = useLandCropIds(landForCrop);

  // Use React Query hook for schedules - replaces offlineDataService
  const { schedules, isLoading: loadingSchedules, refetch: refetchSchedules, isError, error } = useSchedules(landId);
  
  // Debug log to see what the hook returns
  console.log('🔍 [CropScheduleView] Hook return value:', {
    schedules,
    schedulesLength: schedules?.length,
    loadingSchedules,
    isError,
    error: error?.message,
    landId,
    userReady: !!user?.id,
  });
  
  const [schedule, setSchedule] = useState<CropSchedule | null>(null);
  const [tasks, setTasks] = useState<ScheduleTask[]>([]);
  const [selectedTask, setSelectedTask] = useState<ScheduleTask | null>(null);
  const [viewMode, setViewMode] = useState<ScheduleTab>(initialView ?? 'today');
  const [displayView, setDisplayView] = useState<'basic' | 'graphical'>('basic');
  const [climateData, setClimateData] = useState<ClimateState | null>(null);
  const [speakingTaskId, setSpeakingTaskId] = useState<string | null>(null);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [photoUploadTask, setPhotoUploadTask] = useState<ScheduleTask | null>(null);
  const [showLandPhotoUpload, setShowLandPhotoUpload] = useState(false);

  // Task type icons and colors
  // Update schedule when schedules data changes from React Query
  useEffect(() => {
    console.log('📋 [CropScheduleView] useEffect triggered:', {
      schedulesCount: schedules?.length,
      loadingSchedules,
      isError,
      landId,
      userReady: !!user?.id,
    });
    
    // Wait for user to be ready
    if (!user?.id) {
      console.log('⏳ [CropScheduleView] Waiting for user authentication...');
      return;
    }
    
    if (loadingSchedules) {
      console.log('⏳ [CropScheduleView] Still loading schedules...');
      return;
    }
    
    if (isError) {
      console.error('❌ [CropScheduleView] Error loading schedules:', error);
      return;
    }
    
    if (schedules && schedules.length > 0) {
      console.log('✅ [CropScheduleView] Processing schedules:', schedules.length);
      // Since useSchedules already filters by is_active=true and landId, just use first match
      const activeSchedule = schedules[0];
      
      if (activeSchedule) {
        console.log('✅ [CropScheduleView] Found active schedule:', {
          id: activeSchedule.id,
          crop_name: activeSchedule.crop_name,
          land_id: activeSchedule.land_id,
          is_active: activeSchedule.is_active
        });
        setSchedule(activeSchedule);
        fetchTasks(activeSchedule.id);
      } else {
        console.log('⚠️ [CropScheduleView] No matching schedule found');
        setSchedule(null);
        setTasks([]);
      }
    } else {
      console.log('⚠️ [CropScheduleView] No schedules available - empty array or null');
      setSchedule(null);
      setTasks([]);
    }
  }, [schedules, landId, loadingSchedules, isError, error, user?.id]);

  const fetchTasks = async (scheduleId: string) => {
    try {
      setLoadingTasks(true);
      console.log('🔍 [CropScheduleView] Fetching tasks for schedule:', scheduleId);
      
      // Guard: Ensure user is authenticated
      if (!user?.id || !user?.tenantId) {
        console.warn('⚠️ [CropScheduleView] Cannot fetch tasks: Missing user authentication');
        setLoadingTasks(false);
        return;
      }
      
      // Tasks come through the session-verified schedules-api (direct PostgREST
      // reads of schedule_tasks / crop_schedules are denied for the anon role).
      const { supabaseWithAuth } = await import('@/integrations/supabase/client');
      const { schedulesApi } = await import('@/services/schedulesApi');
      const client = supabaseWithAuth(user.id, user.tenantId);

      let tasksData: any[] | null = null;
      let tasksError: unknown = null;
      try {
        // No limit: a limit switches schedules-api into delta mode (updated_at order).
        tasksData = await schedulesApi.fetchTasks(scheduleId);
      } catch (e) {
        tasksError = e;
      }

      // Same-day tasks follow the generator's agronomic order (sequence_order), never fetch order.
      const seqOf = (t: any) => (Number.isFinite(Number(t?.sequence_order)) && t?.sequence_order != null ? Number(t.sequence_order) : Number.MAX_SAFE_INTEGER);
      const byDate = (a: any, b: any) =>
        String(a.task_date || '').localeCompare(String(b.task_date || '')) || seqOf(a) - seqOf(b);

      if (tasksError) {
        console.warn('⚠️ [CropScheduleView] Failed to fetch tasks online:', tasksError);
        // Fallback to local DB
        const localTasks = await localDB.getTasksBySchedule(scheduleId);
        const mappedTasks = (localTasks || []).map((t: any) => ({
          id: t.id,
          schedule_id: t.schedule_id,
          task_date: t.scheduled_date || t.task_date,
          task_type: t.task_type,
          task_name: t.task_name,
          task_description: t.description || t.task_description,
          priority: t.priority || 'medium',
          status: t.status,
          weather_dependent: t.weather_dependent || false,
          instructions: t.instructions,
          precautions: t.precautions,
          language: t.language,
          currency: t.currency,
          stage_uuid: t.stage_uuid,
          stage_key: t.stage_key,
          stage_name: t.stage_name,
          stage_order: t.stage_order,
          resources: t.resources,
        }));
        console.log(`📦 [CropScheduleView] Loaded ${mappedTasks.length} tasks from localDB`);
        setTasks([...mappedTasks].sort(byDate));
      } else {
        console.log(`✅ [CropScheduleView] Loaded ${tasksData?.length || 0} tasks from API`);
        setTasks([...(tasksData || [])].sort(byDate));
      }

      // schedule_climate_monitoring was retired (0 rows for its entire
      // lifetime, no writer). Climate context now comes from the weather
      // pipeline via land_weather_state, keyed by land_id rather than
      // schedule_id.
      const schedule =
        (schedules as any[] | undefined)?.find((s) => s.id === scheduleId) ??
        (await schedulesApi.fetchScheduleById(scheduleId));

      let climateMonitoring = null;
      if (schedule?.land_id) {
        const { data: landClimate } = await client
          .from('land_weather_state')
          .select(
            'metric_date, temperature_c, humidity_percent, total_rainfall_mm, ' +
            'et0_mm, vpd_kpa, water_deficit_mm, irrigation_needed, ' +
            'irrigation_urgency, disease_risk_level, crop_stress_level, ' +
            'water_balance_status'
          )
          .eq('land_id', schedule.land_id)
          .order('metric_date', { ascending: false })
          .limit(1)
          .maybeSingle();
        climateMonitoring = landClimate;
      }

      setClimateData(climateMonitoring);
    } catch (error) {
      console.error('❌ [CropScheduleView] Error fetching tasks:', error);
      toast({
        title: 'Error',
        description: 'Failed to load schedule tasks',
        variant: 'destructive',
      });
    } finally {
      setLoadingTasks(false);
    }
  };

  // Dynamic Climate Monitoring - Auto-adjust schedule based on weather & NDVI
  // Note: Removed automatic climate monitoring to prevent invalid hook calls
  // Climate monitoring should be triggered manually or via server-side cron jobs
  useEffect(() => {
    if (!schedule?.id) return;
    
    console.log('✅ [CropScheduleView] Active schedule loaded:', schedule.id);
    
    // Climate monitoring has been disabled to prevent invalid hook calls
    // To re-enable, move weather/location logic to component-level hooks
    // or implement as a server-side scheduled task
  }, [schedule?.id, landId, refetchSchedules]);

  // 2026-09-08 — Finish farmer-language translation for a schedule the farmer is looking at.
  // Tasks that could not be translated inside the generation request are stored untranslated and
  // hidden from the card; without this the farmer sees a card with no details until the periodic
  // sweep happens to reach that schedule.
  const narrateAttemptsRef = React.useRef<Record<string, number>>({});
  useEffect(() => {
    const scheduleId = schedule?.id;
    if (!scheduleId || !user?.id || !user?.tenantId) return;
    const pending = tasks.some((t: any) => t?.resources?.needs_translation === true);
    if (!pending) return;
    const attempts = narrateAttemptsRef.current[scheduleId] ?? 0;
    if (attempts >= 3) return;
    narrateAttemptsRef.current[scheduleId] = attempts + 1;
    let cancelled = false;
    (async () => {
      try {
        const { supabase } = await import('@/integrations/supabase/client');
        await supabase.functions.invoke('ai-smart-schedule', {
          body: { action: 'narrate', scheduleId },
          headers: { 'x-tenant-id': user.tenantId as string, 'x-farmer-id': user.id as string, 'x-session-token': getSessionToken() || '', },
        });
        if (!cancelled) await fetchTasks(scheduleId);
      } catch (err) {
        console.warn('⚠️ [CropScheduleView] translation follow-up failed (non-fatal):', err);
      }
    })();
    return () => { cancelled = true; };
  }, [schedule?.id, tasks, user?.id, user?.tenantId]);

  // A link to one task (from the Work screen): once the tasks are here, switch once to the list view
  // and the tab that holds the task, and hand its id to the timeline, which opens and scrolls to it.
  const [focusedTaskId, setFocusedTaskId] = useState<string | null>(null);
  const focusAppliedRef = React.useRef<string | null>(null);
  useEffect(() => {
    const key = `${focusTaskId ?? ''}|${focusDate ?? ''}`;
    if ((!focusTaskId && !focusDate) || tasks.length === 0 || focusAppliedRef.current === key) return;
    focusAppliedRef.current = key;
    const target = tasks.find((task) => task.id === focusTaskId)
      ?? (focusDate ? tasks.find((task) => String(task.task_date).slice(0, 10) === focusDate) : undefined);
    if (!target) return;
    setDisplayView('basic');
    setViewMode(tabForTaskDate(String(target.task_date), format(new Date(), 'yyyy-MM-dd')));
    setFocusedTaskId(target.id);
  }, [focusTaskId, focusDate, tasks]);

  const getFilteredTasks = () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    switch (viewMode) {
      case 'today':
        return tasks.filter(task => isToday(new Date(task.task_date)));
      case 'week':
        const weekEnd = addDays(today, 7);
        return tasks.filter(task => {
          const taskDate = new Date(task.task_date);
          return taskDate >= today && taskDate <= weekEnd;
        });
      case 'month':
        const monthEnd = addDays(today, 30);
        return tasks.filter(task => {
          const taskDate = new Date(task.task_date);
          return taskDate >= today && taskDate <= monthEnd;
        });
      default:
        return tasks;
    }
  };


  const handleTaskUpdate = (taskId: string, updates: Partial<ScheduleTask>) => {
    setTasks(prevTasks => 
      prevTasks.map(task => 
        task.id === taskId 
          ? { ...task, ...updates }
          : task
      )
    );
  };

  const speakTask = (task: ScheduleTask) => {
    // Section labels come from i18n, never hardcoded English, so a Marathi
    // farmer does not hear the word "Instructions" inside a Marathi sentence.
    const parts: string[] = [task.task_name];
    if (task.task_description) parts.push(task.task_description);
    if (task.instructions?.length) {
      parts.push(`${t('schedule.task_card.instructions', 'Instructions')}. ${task.instructions.join('. ')}`);
    }
    if (task.precautions?.length) {
      parts.push(`${t('schedule.task_card.precautions', 'Precautions')}. ${task.precautions.join('. ')}`);
    }
    const text = parts.filter(Boolean).join('. ');

    if (isSpeaking && speakingTaskId === task.id) {
      stop();
      setSpeakingTaskId(null);
    } else {
      speak(text);
      setSpeakingTaskId(task.id);
    }
  };

  // Surface a missing device voice instead of doing nothing when the button is tapped.
  useEffect(() => {
    if (!voiceUnavailable) return;
    setSpeakingTaskId(null);
    toast({
      variant: 'destructive',
      title: t('schedule.task_card.voice_not_installed', 'Voice not installed on this device'),
      description: canInstallVoice
        ? t('schedule.task_card.install_voice_hint', 'Open device settings to install the voice for your language.')
        : undefined,
    });
    if (canInstallVoice) void openVoiceInstall();
  }, [voiceUnavailable, canInstallVoice, openVoiceInstall, t, toast]);

  const loading = loadingSchedules || loadingTasks;

  if (loading) {
    return (
      <div className="min-h-full space-y-3 px-[var(--lf-gut)] pt-3" aria-busy="true">
        <Skeleton className="h-16 w-full rounded-[var(--lf-r)]" />
        <Skeleton className="h-14 w-full rounded-[var(--lf-r)]" />
        <Skeleton className="h-12 w-full rounded-full" />
        {[1, 2, 3].map((i) => <Skeleton key={i} className="h-24 w-full rounded-[var(--lf-r)]" />)}
        <p className="flex items-center justify-center gap-2 py-2 lf-cap text-muted-foreground">
          <RefreshCw className="h-4 w-4 animate-spin" aria-hidden />
          {t('schedule.schedule_view.loading')}
        </p>
      </div>
    );
  }

  if (!schedule) {
    return (
      <div className="min-h-full px-[var(--lf-gut)] pt-3">
        <h2 className="lf-lab text-foreground">{landName}</h2>
        <p className="lf-cap text-muted-foreground">{t('schedule.schedule_view.no_active_schedule')}</p>

        {/* Empty State */}
        <div className="mx-auto flex min-h-[55vh] max-w-sm flex-col items-center justify-center gap-3 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-3xl bg-primary/10 text-primary">
            <Calendar className="h-8 w-8" aria-hidden />
          </span>
          <h3 className="lf-head text-foreground">{t('schedule.schedule_view.no_schedule_available')}</h3>
          <p className="lf-cap text-muted-foreground">{t('schedule.schedule_view.no_schedule_description')}</p>
          <Button onClick={onBack} className="mt-2 h-12 gap-2 rounded-full px-6 lf-lab">
            <Plus className="h-5 w-5" aria-hidden />
            {t('schedule.schedule_view.generate_schedule')}
          </Button>
        </div>
      </div>
    );
  }


  const filteredTasks = getFilteredTasks();
  const isHistoricalUnconfirmed = (task: ScheduleTask) => task.resources?.timeline?.state === 'HISTORICAL_UNCONFIRMED';
  const pendingTasks = filteredTasks.filter(t => t.status === 'pending' && !isHistoricalUnconfirmed(t));
  const completedTasks = filteredTasks.filter(t => t.status === 'completed');
  // A task due today is not overdue: same rule as the timeline cards (past and not today).
  const isOverdueDate = (date: string) => { const d = new Date(date); return isPast(d) && !isToday(d); };
  const upcomingCount = pendingTasks.filter(t => !isOverdueDate(t.task_date)).length;
  const overdueCount = pendingTasks.filter(t => isOverdueDate(t.task_date)).length;
  const scheduleCropRow = resolveCrop(schedule.crop_name) ?? resolveCrop(null, landCropIds[landId]);
  const shownCropName = scheduleCropRow
    ? cropNameOf(schedule.crop_name, scheduleCropRow.id)
    : ((schedule as any).metadata?.translated_crop_name || schedule.crop_name);

  // Find real harvest date from tasks (harvest/harvesting task)
  const harvestTask = tasks.find(t => 
    t.task_type?.toLowerCase().includes('harvest') || 
    t.task_name?.toLowerCase().includes('harvest') ||
    t.task_name?.toLowerCase().includes('कटाई') ||
    t.task_name?.toLowerCase().includes('काढणी')
  );
  const realHarvestDate = harvestTask?.task_date || schedule.expected_harvest_date;
  const varietyName = schedule.crop_variety || t('schedule.schedule_view.standard_variety');

  return (
    <div className="min-h-full">
      {summaryTarget && createPortal(
        <ScheduleSummaryBar
          cropName={shownCropName}
          cropId={scheduleCropRow?.id ?? null}
          landName={landName}
          variety={varietyName}
          actions={(() => {
            // One button switches view; it shows the view it opens (growth view is still β).
            const next = displayView === 'basic' ? 'graphical' : 'basic';
            return (
              <button type="button" onClick={() => setDisplayView(next)} aria-label={t(`schedule.graphical.${next}`)} title={t(`schedule.graphical.${next}`)}
                className="flex h-11 min-w-11 items-center justify-center gap-1 rounded-full border border-border bg-card px-2.5 text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {next === 'basic' ? <Calendar className="size-5" aria-hidden /> : <Sprout className="size-5 text-primary" aria-hidden />}
                {next === 'graphical' && <span className="rounded-full bg-primary/15 px-1 lf-cap font-bold leading-tight text-primary">β</span>}
              </button>
            );
          })()}
        />, summaryTarget
      )}

      <div className="space-y-3 px-[var(--lf-gut)] pb-nav-safe pt-3">
        {/* Stage, weather, alerts and progress in one short card; the rest opens on tap. */}
        <ScheduleFieldCard
          stageLabel={landStage?.stageLabel}
          stageMismatch={hasStageDisagreement(tasks as any[])}
          climate={climateData}
          done={tasks.filter(t => t.status === 'completed').length}
          total={tasks.length}
          scheduleId={schedule.id}
          farmingType={schedule.farming_type}
          sowingDate={schedule.sowing_date}
          harvestDate={realHarvestDate}
          variety={varietyName}
          marks={tasks.map((task) => ({
            date: task.task_date,
            state: task.status === 'completed' ? 'done' : isHistoricalUnconfirmed(task) ? 'idle' : task.status === 'pending' && isOverdueDate(task.task_date) ? 'overdue' : 'pending',
          }))}
          onCropPhoto={() => setShowLandPhotoUpload(true)}
          onRefresh={() => refetchSchedules()}
        />

        {displayView === 'graphical' && (
          <CropStageTimeline key={schedule.id} tasks={tasks}
            savedStages={((schedule as any).generation_params?.variety_profile?.stages ?? []) as SavedStage[]}
            landStage={landStage}
            onTaskComplete={refetchSchedules} onTaskUpdate={handleTaskUpdate}
            onTakePhoto={(task) => setPhotoUploadTask(task as ScheduleTask)} stagePhaseOfTask={phaseOfTask} />
        )}

        {displayView === 'basic' && (
          <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as any)}>
            <TabsList className="grid h-12 w-full grid-cols-4 rounded-full border border-border bg-muted p-1">
              {(['today', 'week', 'month', 'all'] as const).map((mode) => (
                <TabsTrigger key={mode} value={mode} className="h-10 min-w-0 rounded-full px-1 lf-cap font-semibold data-[state=active]:shadow-none data-[state=active]:ring-1 data-[state=active]:ring-border">
                  <span className="truncate">{i18n.t(`schedule.${mode}`)}</span>
                </TabsTrigger>
              ))}
            </TabsList>

            {/* Counts for the chosen tab; the dots are the colours of the ticks on the season line. */}
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 px-1">
              {[
                { v: upcomingCount, l: i18n.t('schedule.upcoming'), c: 'bg-primary' },
                { v: completedTasks.length, l: i18n.t('schedule.complete'), c: 'bg-success' },
                { v: overdueCount, l: i18n.t('schedule.overdue'), c: 'bg-destructive' },
              ].map((s) => (
                <span key={s.l} className={cn('inline-flex items-center gap-1.5 lf-cap', s.v ? 'text-foreground' : 'text-muted-foreground')}>
                  <span aria-hidden className={cn('h-2.5 w-2.5 rounded-full', s.v ? s.c : 'bg-muted-foreground/30')} />
                  <span className="font-bold" style={{ fontVariantNumeric: 'tabular-nums' }}>{s.v}</span>{s.l}
                </span>
              ))}
            </div>

            <TabsContent value={viewMode} className="mt-3">
              {filteredTasks.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-[var(--lf-r)] border border-dashed border-border bg-card px-4 py-8 text-center">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
                    <Calendar className="h-6 w-6" aria-hidden />
                  </span>
                  <p className="lf-lab text-muted-foreground">{i18n.t('schedule.noTasks')}</p>
                </div>
              ) : (
                <TaskTimeline 
                  tasks={filteredTasks} 
                  onTaskClick={(task: any) => setSelectedTask(task as ScheduleTask)}
                  onTaskComplete={refetchSchedules}
                  onTaskUpdate={handleTaskUpdate}
                  onTakePhoto={(task: any) => setPhotoUploadTask(task as ScheduleTask)}
                  stagePhaseOfTask={phaseOfTask}
                  focusTaskId={focusedTaskId}
                />
              )}
            </TabsContent>
          </Tabs>
        )}
      </div>

      {/* Task Details Dialog - Read Only */}
      {selectedTask && (
        <TaskActionDialog
          task={selectedTask}
          isOpen={!!selectedTask}
          onClose={() => setSelectedTask(null)}
          onSpeak={() => speakTask(selectedTask)}
          readOnly={true}
        />
      )}

      {/* Task Photo Upload Dialog */}
      {photoUploadTask && schedule && user && (
        <TaskPhotoUploadDialog
          isOpen={!!photoUploadTask}
          onClose={() => setPhotoUploadTask(null)}
          taskId={photoUploadTask.id}
          taskType={photoUploadTask.task_type}
          taskName={photoUploadTask.task_name}
          scheduleId={schedule.id}
          landId={landId}
          farmerId={user.id}
          tenantId={user.tenantId || ''}
          cropName={schedule.crop_name}
          onUploadComplete={() => {
            setPhotoUploadTask(null);
            refetchSchedules();
          }}
        />
      )}

      {/* Land Photo Upload Dialog (general) */}
      {showLandPhotoUpload && schedule && user && (
        <TaskPhotoUploadDialog
          isOpen={showLandPhotoUpload}
          onClose={() => setShowLandPhotoUpload(false)}
          scheduleId={schedule.id}
          landId={landId}
          farmerId={user.id}
          tenantId={user.tenantId || ''}
          cropName={schedule.crop_name}
          onUploadComplete={() => {
            setShowLandPhotoUpload(false);
            refetchSchedules();
          }}
        />
      )}
    </div>
  );
};

export default CropScheduleView;