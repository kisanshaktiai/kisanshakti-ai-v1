import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Calendar, Plus, RefreshCw } from 'lucide-react';
import { supabase, getSessionToken } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useAuthStore } from '@/stores/authStore';
import { useTenant } from '@/contexts/TenantContext';
import { useLanguageStore } from '@/stores/languageStore';
import { landsApi, type CropBlockLand } from '@/services/landsApi';
import { schedulesApi } from '@/services/schedulesApi';
import LandSelector from '@/components/schedule/LandSelector';
import LandShareStep from '@/components/schedule/LandShareStep';
import { LandBusyGate } from '@/components/schedule/LandBusyGate';
import { PageShell } from '@/components/layout/PageShell';
import { EmptyState } from '@/components/layout/EmptyState';
import type { PlantingAnswers } from '@/lib/schedule/plantingLayout';
import CropDateInput from '@/components/schedule/CropDateInput';
import { VarietyMethodConsentDialog } from '@/components/schedule/VarietyMethodConsentDialog';
import type { VarietyMethodConsent, VarietyMethodSuitability } from '@/hooks/useVarietyMethodSuitability';
import CropScheduleView from '@/components/schedule/CropScheduleView';
import { ScheduleReviewDrafts, type ScheduleReviewDraft } from '@/components/schedule/ScheduleReviewDrafts';
import ScheduleLoadingOverlay from '@/components/schedule/ScheduleLoadingOverlay';
import { format } from 'date-fns';
import { useNotifications } from '@/hooks/useNotifications';
import { beginPwaWork } from '@/utils/pwaActivity';
import { useLocation } from '@/hooks/useLocation';
import { useWeather } from '@/hooks/useWeather';
import { useLands } from '@/hooks/useLands';
import { parseScheduleTab } from '@/lib/scheduleDeepLink';
import '@/living/living.css';

interface Land {
  id: string;
  name: string;
  area_acres: number;
  area_guntas?: number;
  village?: string;
  taluka?: string;
  district?: string;
  state?: string;
  survey_number?: string;
  soil_type?: string;
  water_source?: string;
  irrigation_type?: string;
  current_crop?: string;
  current_crop_id?: string | null;
  stage_uuid?: string | null;
  soil_ph?: number;
  organic_carbon_percent?: number;
  /** Set on a crop block: the plot this land is a part of. */
  parent_land_id?: string | null;
  previous_crop?: string | null;
  previous_crop_id?: string | null;
  last_crop?: string | null;
  last_harvest_date?: string | null;
}

type FlowStep = 'land-selection' | 'crop-input' | 'schedule-view' | 'review-view';

export default function Schedule() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, session } = useAuthStore();
  const { tenant } = useTenant();
  const { currentLanguage } = useLanguageStore();
  // Use the unified lands hook with real-time updates
  const { lands: fetchedLands, isLoading: isLoadingLands, refetch: refetchLands } = useLands();
  const [lands, setLands] = useState<Land[]>([]);
  const [selectedLand, setSelectedLand] = useState<Land | null>(null);
  const [flowStep, setFlowStep] = useState<FlowStep>('land-selection');
  const [summaryTarget, setSummaryTarget] = useState<HTMLDivElement | null>(null);
  const [reviewDrafts, setReviewDrafts] = useState<ScheduleReviewDraft[]>([]);
  const [editingReviewDraft, setEditingReviewDraft] = useState<ScheduleReviewDraft | null>(null);
  const [reviewLoadError, setReviewLoadError] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setReviewDrafts([]); setReviewLoadError(false);
    if (!selectedLand || !user?.id) return;
    schedulesApi.fetchReviewDrafts(selectedLand.id).then(drafts => {
      if (cancelled) return;
      setReviewDrafts(drafts);
    }).catch(() => {
      if (!cancelled) setReviewLoadError(true);
    });
    return () => {cancelled = true;};
  }, [selectedLand?.id,user?.id,tenant?.id]);
  const [methodConsentPrompt, setMethodConsentPrompt] = useState<{ evidence: VarietyMethodSuitability[]; varietyName: string; methodLabel: string; retry: () => void } | null>(null);
  const [scheduleData, setScheduleData] = useState<{
    cropName: string;
    cropVariety: string;
    sowingDate: Date;
    isReadyMadePlant?: boolean;
    farmingType?: string;
  } | null>(null);
  const [generating, setGenerating] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  // The retry is scheduled inside a setTimeout closure that captures the render-time state, so the
  // guard would re-read the value from the render that scheduled it — always 0 — and loop for ever.
  // A ref carries the true count across those recursive calls; both are kept in step below.
  const retryCountRef = useRef(0);
  const resetRetries = () => { retryCountRef.current = 0; setRetryCount(0); };
  const bumpRetries = () => { retryCountRef.current += 1; setRetryCount(retryCountRef.current); return retryCountRef.current; };
  const [generatingCropName, setGeneratingCropName] = useState('');
  const [generatingFarmingType, setGeneratingFarmingType] = useState('');
  const { scheduleTaskReminder } = useNotifications();

  // Get device location and weather data for AI schedule generation
  const { location: deviceLocation } = useLocation();
  const weatherLocation = deviceLocation ? { lat: deviceLocation.lat, lon: deviceLocation.lon } : undefined;
  const { currentWeather, forecast } = useWeather(weatherLocation);

  // Sync lands from React Query to local state
  useEffect(() => {
    if (fetchedLands && fetchedLands.length > 0) {
      // Map the API response to our Land interface
      const mappedLands: Land[] = fetchedLands.map(land => ({
        id: land.id || '',
        name: land.name || 'Unnamed Land',
        area_acres: land.area_acres || 0,
        area_guntas: land.area_guntas,
        village: land.village || undefined,
        taluka: land.taluka || undefined,
        district: land.district || undefined,
        state: land.state || undefined,
        survey_number: land.survey_number || undefined,
        soil_type: land.soil_type || undefined,
        water_source: land.water_source || undefined,
        irrigation_type: land.irrigation_type || undefined,
        current_crop: land.current_crop || undefined,
        // Read-only, for the crop photo: the land's crop id and its resolved stage.
        current_crop_id: land.current_crop_id ?? null,
        stage_uuid: land.stage_uuid ?? null,
        soil_ph: (land as any).soil_ph || undefined,
        organic_carbon_percent: (land as any).organic_carbon_percent || undefined,
        parent_land_id: land.parent_land_id ?? null,
        // The crop before, read by the planting step for a crop that grows again from its last harvest.
        previous_crop: land.previous_crop ?? null,
        previous_crop_id: land.previous_crop_id ?? null,
        last_crop: land.last_crop ?? null,
        last_harvest_date: land.last_harvest_date ?? null,
      }));
      setLands(mappedLands);
    }
  }, [fetchedLands]);

  // A new crop first asks how much of the plot it stands on (LandShareStep). 2026-12-28: a crop block picked from the
  // list is asked too, with its own area filled in, so the farmer sees the area every dose is made for and can correct it.
  const [landShareAsked, setLandShareAsked] = useState(true);
  const sharePlot = selectedLand?.parent_land_id ? lands.find(l => l.id === selectedLand.parent_land_id) ?? null : selectedLand;

  const handleLandSelect = (land: Land) => {
    setEditingReviewDraft(null);
    setSelectedLand(land);
    // A block whose plot is not in the list keeps its own area and goes straight to the crop form.
    setLandShareAsked(!!land.parent_land_id && !lands.some(l => l.id === land.parent_land_id));
    setFlowStep('crop-input');
  };

  // The crop is on a part of the plot: the schedule is made for that crop block.
  const handleCropBlockChosen = (block: CropBlockLand) => {
    if (!block.id || !selectedLand) return;
    setSelectedLand({
      ...selectedLand,
      id: block.id,
      name: block.name || selectedLand.name,
      area_acres: block.area_acres || 0,
      area_guntas: block.area_guntas,
      current_crop: undefined,
      current_crop_id: null,
      stage_uuid: null,
      parent_land_id: block.parent_land_id ?? selectedLand.id,
    });
    setLandShareAsked(true);
    refetchLands();
  };

  const handleViewSchedule = (landId: string) => {
    const land = lands.find(l => l.id === landId);
    if (land) {
      setSelectedLand(land);
      setFlowStep('schedule-view');
    }
  };

  // Opened for one land (?landId=, from the Work screen): go straight to that land's schedule,
  // or to its crop form, instead of the list of all lands. Done once, when the lands have arrived.
  const [searchParams] = useSearchParams();
  const openedForLandRef = useRef(false);
  useEffect(() => {
    const landId = searchParams.get('landId');
    if (!landId || openedForLandRef.current || lands.length === 0) return;
    openedForLandRef.current = true;
    // &new=1 (from "Make a schedule" on a land that has none): open that land's crop form,
    // the same step as picking the land from the list.
    const land = lands.find((l) => l.id === landId);
    if (searchParams.get('new') === '1' && land) handleLandSelect(land);
    else handleViewSchedule(landId);
    // Both handlers only read `lands`, which is in the list below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, lands]);

  const handleEditSchedule = (landId: string) => {
    const land = lands.find(l => l.id === landId);
    if (land) {
      setEditingReviewDraft(null);
      setSelectedLand(land);
      setFlowStep('crop-input');
    }
  };

  const handleCropDateSubmit = async (cropName: string, cropVariety: string, sowingDate: Date, isReadyMadePlant: boolean, farmingType: string, nurseryDays: number = 0, localizedCropName: string = '', intercrops?: any[], backdatedConsent?: boolean, transplantDate?: Date | null, cropCycleSelection?: string | null, cultivationMethodSelection?: string | null, varietyMethodConsent?: VarietyMethodConsent | null, planting?: PlantingAnswers | null, reviewDraftId?: string | null) => {
    if (!selectedLand) return;

    console.log('🚀 [Schedule] Starting schedule generation:', { cropName, localizedCropName, farmingType, isReadyMadePlant, nurseryDays, intercrops, backdatedConsent });
    
    const releasePwaWork = beginPwaWork();

    // Set generating state FIRST before anything else
    setGenerating(true);
    setGeneratingCropName(localizedCropName || cropName);
    setGeneratingFarmingType(farmingType);
    setScheduleData({ cropName, cropVariety, sowingDate, isReadyMadePlant, farmingType });
    
    try {

      // Structure weather data for AI with proper error handling (using hooks called at component top level)
      const weatherData = {
        current: currentWeather ? {
          temp: currentWeather.temp,
          feels_like: currentWeather.feels_like,
          humidity: currentWeather.humidity,
          pressure: currentWeather.pressure,
          wind_speed: currentWeather.wind_speed,
          conditions: currentWeather.description,
          main: currentWeather.main,
          clouds: currentWeather.clouds,
          visibility: currentWeather.visibility,
          uv_index: currentWeather.uv_index,
        } : null,
        forecast: forecast && forecast.length > 0 ? forecast.slice(0, 7).map((day, index) => ({
          day: index + 1,
          temp_min: day.temp.min,
          temp_max: day.temp.max,
          humidity: day.humidity,
          rainfall: day.rain || 0,
          pop: day.pop, // Probability of precipitation
          description: day.weather && day.weather[0] ? day.weather[0].description : 'Normal',
        })) : []
      };

      console.log('Fetched real weather data for AI:', weatherData);

      // Call the updated ai-smart-schedule edge function with user's current app language
      // Priority: currentLanguage (from language store/UI) > user.preferredLanguage > 'hi' (default)
      const scheduleLanguage = currentLanguage || user?.preferredLanguage || 'hi';
      console.log('🌐 [Schedule] Generating schedule in language:', scheduleLanguage, {
        currentLanguage,
        userPreferredLanguage: user?.preferredLanguage,
        userLanguage: user?.language
      });
      
      // lands does not carry cultivation_method. This field is chosen by
      // the farmer from the crop-specific reference catalogue at schedule creation.
      const cultivationMethod = cultivationMethodSelection || null;
      if (!cultivationMethod) {
        resetRetries();
        toast({
          title: t('schedule.crop_input.cultivation_method_title', 'Crop establishment method'),
          description: t('schedule.crop_input.cultivation_method_required',
            'Choose how this crop was planted before generating a schedule.'),
          variant: 'destructive',
        });
        return;
      }
      const cropCycle = cropCycleSelection || (selectedLand as unknown as { crop_cycle?: string })?.crop_cycle || null;

      const response = await supabase.functions.invoke('ai-smart-schedule', {
        body: {
          landId: selectedLand.id,
          cropName,
          cropVariety,
          sowingDate: format(sowingDate, 'yyyy-MM-dd'),
          transplantDate: transplantDate ? format(transplantDate, 'yyyy-MM-dd') : null,
          isReadyMadePlant: isReadyMadePlant || false,
          nurseryDays: nurseryDays || 0,
          localizedCropName: localizedCropName || cropName,
          farmingType: farmingType,
          cultivationMethod,
          ...(cropCycle ? { cropCycle } : {}),
          weather: weatherData,
          regenerate: true,
          language: scheduleLanguage,
          country: 'India',
          // NEW: Multi-crop and backdated consent support (array of intercrops)
          intercrops: intercrops || [],
          backdatedConsent: backdatedConsent || false,
          ...(varietyMethodConsent ? { varietyMethodConsent } : {}),
          ...(planting?.plantingLayout ? { plantingLayout: planting.plantingLayout } : {}),
          ...(planting?.yieldGoal ? { yieldGoal: planting.yieldGoal } : {}),
          ...(planting?.seedlingSource ? { seedlingSource: planting.seedlingSource } : {}),
          ...(planting?.irrigationType ? { irrigationType: planting.irrigationType } : {}),
          ...((reviewDraftId || editingReviewDraft?.id) ? { reviewDraftId: reviewDraftId || editingReviewDraft?.id } : {}),
        },
        headers: {
          'x-tenant-id': tenant?.id || user?.tenantId || '',
          'x-farmer-id': user?.id || '',
          'x-session-token': getSessionToken() || '',
        },
      });

      console.log('🔍 [Schedule] Edge function response:', { error: response.error, data: response.data });

      // Handle edge function errors
      if (response.error) {
        const context = (response.error as { context?: Response }).context;
        let errorBody: { code?: string; error?: string; options?: string[]; evidenceRows?: VarietyMethodSuitability[]; varietyName?: string; cultivationMethod?: string } | null = null;

        try {
          errorBody = context ? await context.clone().json() : null;
        } catch {
          errorBody = null;
        }

        if (errorBody?.code === 'LAND_NOT_AVAILABLE') {
          resetRetries();
          toast({
            title: t('schedule.main.land_not_available_title'),
            description: t('schedule.main.land_not_available_description'),
            variant: 'destructive',
          });
          return;
        }

        // Server-side safety net: the variety record marks this method unsuitable and no
        // consent was sent. Show the DB evidence and let the farmer decide.
        if (errorBody?.code === 'VARIETY_METHOD_NOT_SUITABLE' && errorBody.evidenceRows?.length) {
          resetRetries();
          const evidence = errorBody.evidenceRows;
          setMethodConsentPrompt({
            evidence,
            varietyName: errorBody.varietyName || cropVariety,
            methodLabel: errorBody.cultivationMethod || cultivationMethodSelection || '',
            retry: () => handleCropDateSubmit(cropName, cropVariety, sowingDate, isReadyMadePlant, farmingType, nurseryDays, localizedCropName, intercrops, backdatedConsent, transplantDate, cropCycleSelection, cultivationMethodSelection, { accepted: true, evidenceIds: evidence.map((r) => r.id) }, planting),
          });
          setFlowStep('crop-input');
          return;
        }

        if (errorBody?.code && [
          'CULTIVATION_METHOD_REQUIRED','CULTIVATION_METHOD_UNRESOLVED',
          'CROP_CYCLE_REQUIRED','INCOMPLETE_CROP_CYCLE_STAGE_GRAPH',
          'STAGE_COVERAGE_MISSING','VARIETY_METHOD_NOT_SUITABLE',
          'VARIETY_UNRESOLVED','AGRONOMY_REVIEW_REQUIRED','CROP_SCIENTIFIC_RELEASE_BLOCKED',
          'CROP_RELEASE_REGISTRY_UNAVAILABLE','REVIEW_DRAFT_SAVE_FAILED',
          'AGRONOMY_SAFETY_VALIDATION_FAILED','SCHEDULE_VALIDATION_FAILED'
        ].includes(errorBody.code)) {
          resetRetries();
          setFlowStep('crop-input');
          toast({
            title: t('schedule.main.agronomy_input_required', 'Crop details need review'),
            description: errorBody.error || t('schedule.main.generation_failed'),
            variant: 'destructive',
          });
          return;
        }
        console.error('❌ [Schedule] Edge function error:', response.error);
        throw new Error(errorBody?.error || response.error.message || 'Edge function returned an error');
      }

      const { data } = response;

      if (data?.code === 'VARIETY_METHOD_NOT_SUITABLE') {
        resetRetries();
        const evidence: VarietyMethodSuitability[] = data.evidenceRows || (data.evidence ? [data.evidence] : []);
        setFlowStep('crop-input');
        if (evidence.length) {
          setMethodConsentPrompt({
            evidence,
            varietyName: data.varietyName || cropVariety,
            methodLabel: data.cultivationMethod || cultivationMethodSelection || '',
            retry: () => handleCropDateSubmit(cropName, cropVariety, sowingDate, isReadyMadePlant, farmingType, nurseryDays, localizedCropName, intercrops, backdatedConsent, transplantDate, cropCycleSelection, cultivationMethodSelection, { accepted: true, evidenceIds: evidence.map((r) => r.id) }, planting),
          });
        }
        return;
      }

      // A scientifically incomplete crop plan is an expected review outcome.
      // HTTP 200 prevents Supabase FunctionsHttpError from blanking the page.
      // Never retry automatically: without reviewed crop evidence, the result
      // will remain the same, and no active crop schedule was persisted.
      if (data?.code === 'AGRONOMY_REVIEW_REQUIRED') {
        resetRetries();
        if (data.draft?.id) {
          setReviewDrafts(previous => [data.draft, ...previous.filter(d => d.id !== data.draft.id)]);
          setFlowStep('review-view');
          return;
        }
        setFlowStep('crop-input');
        const blockers = Array.isArray(data.blockers) ? data.blockers as string[] : [];
        const reason: Record<string, string> = {
          SEED_RATE_DOCUMENTED_EVIDENCE_MISSING: 'Verified seed rate is missing for the selected variety and planting method.',
          PLANTING_MATERIAL_RATE_SOURCE_MISSING: 'Verified planting-material quantity is missing for this establishment method.',
          PROPAGATION_MATERIAL_UNRESOLVED: 'The crop establishment material needs expert verification.',
          VARIETY_MATURITY_CLOCK_NOT_VERIFIED: 'The variety maturity period or its sowing/transplanting reference is not verified.',
          BIOLOGICAL_HARVEST_PROGRAMME_INCOMPLETE: 'The crop-stage calendar has no complete biological harvest programme.',
          REPEATED_PICKING_PROGRAMME_NOT_VERIFIED: 'This crop needs an expert-verified repeated-picking calendar.',
        };
        toast({
          title: t('schedule.main.agronomy_input_required', 'Crop details need review'),
          description: blockers.map(b => reason[b] || b.replace(/_/g, ' ').toLowerCase()).join(' ') ||
            data.error || 'This crop schedule needs scientific review before activation.',
          variant: 'destructive',
        });
        return;
      }

      // LAND_NOT_AVAILABLE is an expected domain result returned over HTTP 200 so
      // Supabase does not promote it to a FunctionsHttpError/runtime failure.
      if (data?.code === 'LAND_NOT_AVAILABLE') {
        resetRetries();
        toast({
          title: t('schedule.main.land_not_available_title'),
          description: t('schedule.main.land_not_available_description'),
          variant: 'destructive',
        });
        return;
      }

      if (data?.code === 'FARMER_LANGUAGE_PENDING' && data?.retryable) {
        if (retryCountRef.current < 2) {
          const attempt = bumpRetries();
          toast({
            title: t('schedule.main.retrying'),
            description: t('schedule.main.generating_attempt', { count: attempt }),
            className: 'border-info bg-info text-info-foreground',
          });
          // Re-send every field the farmer entered — dropping nurseryDays / intercrops /
          // backdatedConsent / transplantDate would silently build a different schedule.
          setTimeout(() => {
            handleCropDateSubmit(cropName, cropVariety, sowingDate, isReadyMadePlant || false, farmingType, nurseryDays, localizedCropName, intercrops, backdatedConsent, transplantDate, cropCycleSelection, cultivationMethodSelection, varietyMethodConsent, planting);
          }, 3000);
          return;
        }
        resetRetries();
        throw new Error(data.error || t('schedule.main.generation_failed'));
      }
      
      // Check if data contains an error response from the edge function
      if (data?.error) {
        console.error('❌ [Schedule] API error:', data.error, data.details);
        throw new Error(data.error + (data.details ? `: ${data.details}` : ''));
      }
      
      // Missing authoritative crop data cannot be repaired by retrying the LLM.
      if (data?.code && [
        'CULTIVATION_METHOD_REQUIRED','CULTIVATION_METHOD_UNRESOLVED',
        'CROP_CYCLE_REQUIRED','INCOMPLETE_CROP_CYCLE_STAGE_GRAPH',
        'STAGE_COVERAGE_MISSING','VARIETY_UNRESOLVED',
        'AGRONOMY_REVIEW_REQUIRED','CROP_SCIENTIFIC_RELEASE_BLOCKED',
        'CROP_RELEASE_REGISTRY_UNAVAILABLE','REVIEW_DRAFT_SAVE_FAILED',
        'AGRONOMY_SAFETY_VALIDATION_FAILED'
      ].includes(data.code)) {
        resetRetries();
        setFlowStep('crop-input');
        toast({
          title: t('schedule.main.agronomy_input_required', 'Crop details need review'),
          description: data.error || t('schedule.main.generation_failed'),
          variant: 'destructive',
        });
        return;
      }
      // Enhanced error handling with retry logic
      if (!data || !data.success) {
        if (retryCountRef.current < 2) {
          const attempt = bumpRetries();
          toast({
            title: t('schedule.main.retrying'),
            description: t('schedule.main.generating_attempt', { count: attempt }),
            className: 'border-accent bg-accent text-accent-foreground',
          });
          // Retry after 2 seconds, with the farmer's full input.
          setTimeout(() => {
            handleCropDateSubmit(cropName, cropVariety, sowingDate, isReadyMadePlant || false, farmingType, nurseryDays, localizedCropName, intercrops, backdatedConsent, transplantDate, cropCycleSelection, cultivationMethodSelection, varietyMethodConsent, planting);
          }, 2000);
          return;
        }
        resetRetries();
        throw new Error(data?.error || 'Failed to generate schedule after multiple attempts');
      }

      // Reset retry count on success; this specific review draft was resolved
      // by a fully approved, atomically persisted schedule.
      resetRetries();
      setEditingReviewDraft(null);
      setReviewDrafts([]);

      // Farmer-language completion: the schedule is persisted as soon as its agronomy is ready;
      // tasks not yet in the farmer's language are finished by the same function (action=narrate).
      // Fire-and-forget here; the periodic sweep is the safety net. The list refreshes on its own.
      if (data.narrationStatus === 'PENDING' && data.scheduleId) {
        supabase.functions
          .invoke('ai-smart-schedule', {
            body: { action: 'narrate', scheduleId: data.scheduleId },
            headers: {
              'x-tenant-id': tenant?.id || user?.tenantId || '',
              'x-farmer-id': user?.id || '',
              'x-session-token': getSessionToken() || '',
            },
          })
          .then((r) => console.log('🈯 [Schedule] narrate follow-up:', r.error ?? r.data))
          .catch((e) => console.warn('⚠️ [Schedule] narrate follow-up failed (non-fatal):', e));
        toast({
          title: t('schedule.main.generated_success'),
          description: t('schedule.farmer_task.translation_pending'),
          className: 'border-info bg-info text-info-foreground',
        });
      }

      // The transplanting day needs no second call: ai-smart-schedule saves it on the schedule and on the land with the
      // schedule itself. (The app's own role may not run record_transplant; that call only ended in an error message.)

      // Schedule notification for upcoming task (if schedule data contains tasks)
      if (data.schedule && data.schedule.length > 0) {
        const nextTask = data.schedule[0];
        if (nextTask?.date) {
          await scheduleTaskReminder(
            nextTask.id || `task-${Date.now()}`,
            nextTask.task || nextTask.activity || 'Farming Task',
            new Date(nextTask.date)
          );
        }
      }
      
      toast({
        title: t('schedule.main.generated_success'),
        description: t('schedule.main.generated_description', { crop: cropName }),
        className: 'border-success bg-success text-success-foreground',
      });

      // Move directly to schedule view
      setFlowStep('schedule-view');
    } catch (error) {
      console.error('Error generating schedule:', error);
      
      // Show user-friendly error with retry option
      toast({
        title: t('schedule.main.generation_failed'),
        description: error instanceof Error ? error.message : t('schedule.toast.error'),
        variant: 'destructive',
        action: (
          <Button 
            size="sm" 
            variant="outline"
            onClick={() => {
              resetRetries();
              handleCropDateSubmit(cropName, cropVariety, sowingDate, isReadyMadePlant, farmingType, nurseryDays, localizedCropName, intercrops, backdatedConsent, transplantDate, cropCycleSelection, cultivationMethodSelection, varietyMethodConsent, planting);
            }}
          >
            {t('common.try_again')}
          </Button>
        ),
      });
    } finally {
      releasePwaWork();
      setGenerating(false);
    }
  };

  const handleBack = () => {
    if (flowStep === 'crop-input') {
      setFlowStep('land-selection');
      setSelectedLand(null);
      setLandShareAsked(true);
    } else if (flowStep === 'schedule-view' || flowStep === 'review-view') {
      setFlowStep('land-selection');
      setSelectedLand(null);
    }
  };

  if (isLoadingLands) {
    return (
      <PageShell variant="gradient-primary" padding="default" spacing="default">
        <Card className="animate-pulse">
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <Skeleton className="h-6 w-48" />
                <Skeleton className="h-4 w-64" />
              </div>
              <Skeleton className="h-10 w-24 rounded-lg" />
            </div>
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-4 p-4 rounded-xl border border-border/50">
                  <Skeleton className="h-16 w-16 rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-5 w-32" />
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                  <Skeleton className="h-10 w-20 rounded-lg" />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        <div className="flex items-center justify-center gap-2 text-muted-foreground">
          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary" />
          <p className="text-sm font-medium">{t('schedule.loading.syncing')}</p>
        </div>
      </PageShell>
    );
  }

  if (lands.length === 0) {
    return (
      <PageShell variant="gradient-primary">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate('/app')} aria-label={t('common.back')}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-xl font-bold">{t('schedule.title')}</h1>
        </div>
        <EmptyState
          icon={Calendar}
          title={t('schedule.empty.title')}
          description={t('schedule.empty.message')}
          actionLabel={t('schedule.main.add_land')}
          onAction={() => navigate('/app/lands/add')}
        />
      </PageShell>
    );
  }

  const STEPS: FlowStep[] = ['land-selection', 'crop-input', 'schedule-view'];
  const currentStepIndex = flowStep === 'review-view' ? 2 : STEPS.indexOf(flowStep);

  const stickyHeader = (
    <div className={flowStep === 'schedule-view' ? 'py-1.5 pl-1 pr-3' : 'px-3 py-2'}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => flowStep === 'land-selection' ? navigate('/app') : handleBack()}
            aria-label={t('common.back')}
            className="h-12 w-12 rounded-full shrink-0"
          >
            <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
          </Button>
          {/* On the schedule itself the crop row takes the title's place, so there is one header row.
              Until that row is there (loading, no schedule) the slot is empty and the title shows. */}
          {flowStep === 'schedule-view' && <div ref={setSummaryTarget} className="peer min-w-0 flex-1 empty:hidden" />}
          <h1 className={`lf-head min-w-0 flex-1 break-words text-foreground line-clamp-2 ${flowStep === 'schedule-view' ? 'hidden peer-empty:block' : ''}`}>
            {t('schedule.title')}
          </h1>
        </div>

        {flowStep !== 'schedule-view' && <div className="flex items-center gap-2 shrink-0">
          {flowStep === 'land-selection' && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                refetchLands();
                toast({
                  title: t('schedule.main.refreshing'),
                  description: t('schedule.main.syncing_latest'),
                  className: 'border-accent bg-accent text-accent-foreground',
                });
              }}
              aria-label={t('common.refresh')}
              className="h-12 w-12 rounded-full bg-background/50 hover:bg-primary/10"
            >
              <RefreshCw className="h-5 w-5" />
            </Button>
          )}

          {/* Step marks only once a schedule is being made: on the land list they said nothing and squeezed the title */}
          {flowStep !== 'land-selection' && <div className="flex items-center gap-1.5" role="img" aria-label={`${currentStepIndex + 1} / ${STEPS.length}`}>
            {STEPS.map((step, index) => (
              <div
                key={step}
                className={`h-1.5 rounded-full transition-all duration-500 ${
                  index === currentStepIndex
                    ? 'w-6 bg-primary shadow-primary/40'
                    : index < currentStepIndex
                    ? 'w-4 bg-primary/60'
                    : 'w-4 bg-primary/20'
                }`}
              />
            ))}
          </div>}
        </div>}
      </div>
    </div>
  );


  return (
    <PageShell variant="gradient-primary" padding="none" spacing="none" stickyHeader={stickyHeader}>
      <div className="relative">
        {flowStep === 'land-selection' && (
          <div className="animate-fade-in">
            <LandSelector
              lands={lands}
              onSelectLand={handleLandSelect}
              onViewSchedule={handleViewSchedule}
              onEditSchedule={handleEditSchedule}
            />
          </div>
        )}

        {flowStep === 'crop-input' && selectedLand && (
          <LandBusyGate land={selectedLand} onView={handleViewSchedule} onOther={handleBack}>
            <div key={landShareAsked ? 'crop' : 'share'} className="animate-slide-in-right">
              {!landShareAsked && sharePlot ? (
                <LandShareStep
                  land={sharePlot}
                  currentBlock={selectedLand.parent_land_id ? selectedLand : null}
                  onKeepBlock={() => setLandShareAsked(true)}
                  onWholeLand={() => { setSelectedLand(sharePlot); setLandShareAsked(true); }}
                  onBlock={handleCropBlockChosen}
                />
              ) : (
                <CropDateInput
                  land={selectedLand}
                  onSubmit={handleCropDateSubmit}
                  initialDraft={editingReviewDraft}
                  onBack={handleBack}
                  loading={generating}
                />
              )}
            </div>
          </LandBusyGate>
        )}

        {(flowStep === 'crop-input' || flowStep === 'review-view') && selectedLand && <>
          {reviewLoadError && <p role="alert" className="p-4 text-sm text-destructive">{t('schedule.review.load_error')}</p>}
          <ScheduleReviewDrafts drafts={reviewDrafts} busy={generating}
            onEdit={draft => { setLandShareAsked(true); setEditingReviewDraft(draft); setFlowStep('crop-input'); }}
            onRecheck={draft => {
              const i = draft.crop_inputs;
              const sow = typeof i.sowingDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(i.sowingDate)
                ? new Date(`${i.sowingDate}T00:00:00`) : null;
              const policy = typeof i.farmingType === 'string' && ['organic_only','organic_fertilizer','fertilizer_pesticide'].includes(i.farmingType)
                ? i.farmingType : null;
              const method = typeof i.cultivationMethod === 'string' ? i.cultivationMethod : '';
              // Never invent a farming policy, method, or sowing clock on recheck.
              const source = i.seedlingSource === 'bought' || i.seedlingSource === 'own' ? i.seedlingSource : undefined;
              if (!sow || Number.isNaN(sow.getTime()) || !policy || !method || (i.isReadyMadePlant === true && !source)) {
                setLandShareAsked(true);
                setEditingReviewDraft(draft);
                setFlowStep('crop-input');
                return;
              }
              const transplant = typeof i.transplantDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(i.transplantDate)
                ? new Date(`${i.transplantDate}T00:00:00`) : null;
              const storedIntercrops = Array.isArray(i.intercrops) ? i.intercrops : [];
              setEditingReviewDraft(draft);
              handleCropDateSubmit(String(i.cropName || draft.crop_name), String(i.cropVariety || ''), sow,
                i.isReadyMadePlant === true, policy, Number(i.nurseryDays || 0),
                typeof i.localizedCropName === 'string' ? i.localizedCropName : '',
                storedIntercrops, i.backdatedConsent === true, transplant,
                typeof i.cropCycle === 'string' ? i.cropCycle : null,
                method, null,
                i.plantingLayout || i.yieldGoal || source ? { plantingLayout: (i.plantingLayout ?? null) as PlantingAnswers['plantingLayout'], irrigationType: null,
                  ...(i.yieldGoal ? { yieldGoal: i.yieldGoal as PlantingAnswers['yieldGoal'] } : {}), ...(source ? { seedlingSource: source } : {}) } : null, draft.id);
            }} />
        </>}

        <VarietyMethodConsentDialog
          open={!!methodConsentPrompt}
          varietyName={methodConsentPrompt?.varietyName || ''}
          methodLabel={methodConsentPrompt?.methodLabel || ''}
          evidence={methodConsentPrompt?.evidence || []}
          recommendedLabels={[]}
          onCancel={() => setMethodConsentPrompt(null)}
          onAccept={() => { const retry = methodConsentPrompt?.retry; setMethodConsentPrompt(null); retry?.(); }}
        />

        {flowStep === 'schedule-view' && selectedLand && (
          <div className="animate-slide-in-right">
            <CropScheduleView
              summaryTarget={summaryTarget}
              landId={selectedLand.id}
              // A link from the Work screen names one task/day or the full list; it applies to that land only.
              focusTaskId={searchParams.get('landId') === selectedLand.id ? searchParams.get('taskId') : null}
              focusDate={searchParams.get('landId') === selectedLand.id ? searchParams.get('date') : null}
              initialView={searchParams.get('landId') === selectedLand.id ? parseScheduleTab(searchParams.get('view')) : null}
              landName={selectedLand.name}
              currentCrop={scheduleData?.cropName || selectedLand.current_crop || ''}
              currentCropId={selectedLand.current_crop_id ?? null}
              onBack={handleBack}
            />
          </div>
        )}
      </div>

      <ScheduleLoadingOverlay
        isLoading={generating}
        cropName={generatingCropName || scheduleData?.cropName || ''}
        farmingType={generatingFarmingType || scheduleData?.farmingType || 'organic_fertilizer'}
      />
    </PageShell>
  );
}