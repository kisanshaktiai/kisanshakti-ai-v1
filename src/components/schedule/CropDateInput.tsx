import { useVarietyMethodSuitability, type VarietyMethodConsent } from '@/hooks/useVarietyMethodSuitability';
import { VarietyMethodConsentDialog } from '@/components/schedule/VarietyMethodConsentDialog';
import { groupPlantingChoices, methodSuitabilityFor, type PlantingChoice } from '@/lib/schedule/cultivationMethod';
import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { VarietySelector } from '@/components/crops/VarietySelector';
import { useCropVarieties } from '@/hooks/useCropVarieties';
import { useCropCultivationMethods, useCropsWithCalendar } from '@/hooks/useCropCultivationMethods';
import { DayStepper, OnlyWay, PictureCards, Pills, Question, Result, type PictureOption } from './planting/PlantingParts';
import { pictureOf } from './planting/PlantingPicture';
import { PlantingLayoutQuestions, WaterSystemQuestion } from './planting/PlantingLayoutQuestions';
import { usePlantingLayouts } from '@/hooks/usePlantingLayouts';
import { NO_GOAL, answerOf, goalRequest, type YieldGoalAnswer } from '@/lib/schedule/yieldGoal';
import { useYieldGoals } from '@/hooks/useYieldGoals';
import { YieldGoalQuestion } from './planting/YieldGoalQuestion';
import { chosenLayout, layoutsFor, mainCropAcres, rowKeyOf, type LayoutAnswer, type PlantingAnswers, type PlantingUnit, type SeedlingSource } from '@/lib/schedule/plantingLayout';
import { DateField } from '@/living/DateField';
import { ChevronLeft, Sparkles, AlertTriangle, Wheat, Sprout } from 'lucide-react';

/** Localizes a raw land attribute value through the shared lands.wizard.* keys. */
const localizeLandValue = (
  t: (key: string, opts?: Record<string, unknown>) => string,
  group: 'soil_types' | 'water_sources' | 'irrigation_types',
  raw?: string | null,
): string => {
  if (!raw) return '';
  const slug = String(raw).trim().toLowerCase().replace(/[\s-]+/g, '_');
  return t(`lands.wizard.${group}.${slug}`, { defaultValue: raw });
};
import { format, differenceInDays, startOfDay, subDays, addDays } from 'date-fns';
import { formatFarmerDate } from '@/lib/dateFormat';
import { useLanguageStore } from '@/stores/languageStore';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { CentralizedCropSelector } from '@/components/crops/CentralizedCropSelector';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { CropImage } from '@/components/crops/CropImage';
import { FarmingMode, FARMING_OPTIONS } from './FarmingTypeDialog';
import BackdatedConsentDialog from './BackdatedConsentDialog';
import MultiIntercropSelector, { IntercropData } from './MultiIntercropSelector';

/** The three input policies as pictures. The words say only what the schedule does with each (baseline-generator, farming policy). */
const FARMING_PICTURES: Record<FarmingMode, PictureOption['kind']> = { organic_only: 'organic', organic_fertilizer: 'both', fertilizer_pesticide: 'chemical' };
/** Days back a date may lie at least; a crop with a longer calendar may lie further back (its own last day). */
const MIN_DAYS_BACK = 180;
const Q = { way: 'planting-way', source: 'planting-source', place: 'planting-place', date: 'planting-date', age: 'planting-age', water: 'planting-water', rows: 'planting-rows', gap: 'planting-gap', farming: 'planting-farming', goal: 'planting-goal' } as const;

interface CropDateInputProps {
  land: {
    id: string;
    name: string;
    area_acres: number;
    area_guntas?: number;
    village?: string;
    district?: string;
    state?: string;
    soil_type?: string;
    water_source?: string;
    /** the crop before, for a crop that grows again from the last harvest */
    previous_crop?: string | null; previous_crop_id?: string | null; last_crop?: string | null; last_harvest_date?: string | null;
  };
  onSubmit: (
    cropName: string, 
    cropVariety: string, 
    sowingDate: Date, 
    isReadyMadePlant: boolean, 
    farmingType: FarmingMode, 
    nurseryDays: number, 
    localizedCropName: string,
    intercrops?: IntercropData[],
    backdatedConsent?: boolean,
    /** Actual transplanting date (null when not transplanted yet / not applicable). */
    transplantDate?: Date | null,
    cropCycle?: string | null,
    cultivationMethod?: string | null,
    varietyMethodConsent?: VarietyMethodConsent | null,
    /** Row gap and plant gap, and a changed water system; null for a crop that is not asked. */
    planting?: PlantingAnswers | null
  ) => void;

  onBack: () => void;
  loading?: boolean;
  initialDraft?: { id: string; crop_name: string; crop_inputs: Record<string, unknown> } | null;
}

const CropDateInput: React.FC<CropDateInputProps> = ({
  land,
  onSubmit,
  onBack,
  loading = false,
  initialDraft = null,
}) => {
  const { toast } = useToast();
  const cropsWithCalendar = useCropsWithCalendar();
  const { t } = useTranslation();
  const { currentLanguage } = useLanguageStore();
  const appLang = currentLanguage || 'en';
  const [cropId, setCropId] = useState('');
  const [cropName, setCropName] = useState('');
  const [localizedCropName, setLocalizedCropName] = useState('');
  const [cropVariety, setCropVariety] = useState('');
  const [selectedFarmingType, setSelectedFarmingType] = useState<FarmingMode | null>(null);
  const [wizardStep, setWizardStep] = useState<'variety' | 'planting' | 'inputs'>('variety');
  const [varietyId, setVarietyId] = useState<string | null>(null);
  const [landVarietyId, setLandVarietyId] = useState<string | null>(null);
  // One question: how is this crop grown (a method inside a crop cycle), from the tables, for every crop.
  const { choices, loading: cultivationLoading, error: cultivationError } = useCropCultivationMethods(cropId || null);
  const [choiceKey, setChoiceKey] = useState<string | null>(null);
  const [nurseryGroup, setNurseryGroup] = useState<boolean | null>(null);
  const choice = choices.find(c => c.key === choiceKey) ?? null;
  const groups = groupPlantingChoices(choices);
  const isReadyMadePlant = choice?.requiresNursery === true;
  // Bought from a nursery, or raised by the farmer: a farmer who buys has no nursery work, and knows only the planting day.
  const [seedlingSource, setSeedlingSource] = useState<SeedlingSource | null>(null);
  const bought = isReadyMadePlant && seedlingSource === 'bought';
  // The farmer gives the one date he knows; the other is worked out.
  //  - seedlings bought: the planting day, past or to come, and their age on that day
  //  - seedlings already in the field: transplanting day, and seedling age -> nursery sowing = transplanting - age
  //  - seedlings still in the nursery: nursery sowing day, and planned age -> transplanting is still ahead
  //  - every other method: the day it was sown, planted, or (regrowth) the last crop was cut
  const [seedlingPlace, setSeedlingPlace] = useState<'field' | 'nursery' | null>(null);
  const [anchorDate, setAnchorDate] = useState<Date | undefined>(undefined);
  const [nurseryDays, setNurseryDays] = useState<number>(0);
  const seedlingsInField = bought || (isReadyMadePlant && seedlingPlace === 'field');
  const transplantDate = seedlingsInField ? anchorDate : undefined;
  const sowingDate = !anchorDate ? undefined
    : seedlingsInField && nurseryDays >= 1 ? startOfDay(subDays(anchorDate, nurseryDays)) : anchorDate;
  const plannedTransplant = isReadyMadePlant && !bought && seedlingPlace === 'nursery' && anchorDate && nurseryDays >= 1
    ? addDays(anchorDate, nurseryDays) : null;
  // Row gap and plant gap: asked only for a crop that has printed layouts, and not for one that regrows (nothing is planted).
  const layoutOptions = usePlantingLayouts(land.id, cropId || null);
  const [layoutAnswer, setLayoutAnswer] = useState<LayoutAnswer | null>(null);
  const [changedWater, setChangedWater] = useState<string | null>(null);
  const waterSystem = changedWater ?? layoutOptions.irrigationType;
  const askLayout = layoutOptions.ask && !!choice && choice.material !== 'ratoon_stubble';
  const layoutRows = layoutsFor(layoutOptions.layouts, choice?.code, waterSystem);
  const ownUnit: PlantingUnit = choice?.material === 'sett' ? 'sett' : isReadyMadePlant ? 'seedling' : 'plant';
  const layout = askLayout ? chosenLayout(layoutAnswer, layoutRows, ownUnit) : null;
  // The yield goals printed for this crop, season and water system. Optional: the usual dose stands until one is chosen.
  const yieldGoals = useYieldGoals({ landId: land.id, cropName, cropVariety, cultivationMethod: choice?.code ?? null, cropCycle: choice?.cycle || null, isReadyMadePlant,
    sowingDate, transplantDate: transplantDate ?? plannedTransplant ?? undefined, irrigationType: waterSystem });
  const [goalAnswer, setGoalAnswer] = useState<YieldGoalAnswer>(NO_GOAL);
  const askGoal = selectedFarmingType !== 'organic_only';
  const yieldGoal = askGoal ? goalRequest(goalAnswer, yieldGoals) : null;
  const clearPlanting = () => { setGoalAnswer(NO_GOAL); setLayoutAnswer(null); setChangedWater(null); setChoiceKey(null); setNurseryGroup(null); setSeedlingSource(null); setSeedlingPlace(null); setAnchorDate(undefined); setNurseryDays(0); setMethodConsent(null); };
  // Variety × method suitability straight from the agronomy DB (no client-side agronomy).
  const suitabilityRows = useVarietyMethodSuitability(varietyId);
  const [methodConsent, setMethodConsent] = useState<VarietyMethodConsent | null>(null);
  const [consentPrompt, setConsentPrompt] = useState<PlantingChoice | null>(null);
  const methodLabelOf = (o: { nameEn: string; nameHi: string | null; nameMr: string | null }) =>
    (appLang.startsWith('mr') ? o.nameMr : appLang.startsWith('hi') ? o.nameHi : null) || o.nameEn;
  const recommendedLabels = choices
    .filter(o => methodSuitabilityFor(o, suitabilityRows).state === 'recommended')
    .map(methodLabelOf);
  // Simple words where the table's own name is a technical one; every other method shows the table's name.
  const wayLabel = (c: PlantingChoice) => t(`schedule.planting.way.${c.code}`, { defaultValue: methodLabelOf(c) });
  const applyChoice = (c: PlantingChoice) => {
    if (c.key !== choiceKey) { setSeedlingSource(null); setSeedlingPlace(null); setAnchorDate(undefined); setLayoutAnswer(null); }
    setChoiceKey(c.key);
    setNurseryGroup(c.requiresNursery);
    setNurseryDays(c.nurseryDays ?? 0);
    setMethodConsent(null);
  };
  const pickChoice = (c: PlantingChoice) => {
    if (methodSuitabilityFor(c, suitabilityRows).state === 'not_recommended') { setConsentPrompt(c); return; }
    applyChoice(c);
  };
  useEffect(() => { setMethodConsent(null); }, [varietyId]);
  // A crop grown in one way is not asked about it. Not when that way is marked not recommended for the variety (that
  // needs the farmer's own tap and consent), and not over a saved draft (it keeps the method it was saved with).
  const onlyChoice = choices.length === 1 ? choices[0] : null;
  const onlyChoiceBlocked = !!onlyChoice && methodSuitabilityFor(onlyChoice, suitabilityRows).state === 'not_recommended';
  useEffect(() => {
    if (initialDraft || !onlyChoice || onlyChoiceBlocked || choiceKey) return;
    applyChoice(onlyChoice);
    // applyChoice is recreated each render; the inputs that decide the pick are listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onlyChoice?.key, onlyChoiceBlocked, choiceKey, initialDraft]);
  const [savedLayoutId, setSavedLayoutId] = useState<string | null>(null);

  const [intercrops, setIntercrops] = useState<IntercropData[]>([]);
  const [showBackdatedConsent, setShowBackdatedConsent] = useState(false);
  const [pendingSubmitData, setPendingSubmitData] = useState<{farmingType: FarmingMode} | null>(null);

  // Restore verified farmer selections; never infer a missing variety, method or
  // farming policy. This review screen has no executable tasks or chemical doses.
  useEffect(() => {
    if (!initialDraft?.id) return;
    const values = initialDraft.crop_inputs;
    const selectedName = typeof values.cropName === 'string' ? values.cropName : initialDraft.crop_name;
    let cancelled = false;
    (async () => {
      const { data: exact, error: cropError } = await supabase.from('crops')
        .select('id,label,value').eq('label', selectedName).eq('is_active', true).maybeSingle();
      if (cropError) throw cropError;
      const { data: byCode, error: codeError } = exact ? {data: exact,error:null} : await supabase.from('crops')
        .select('id,label,value').eq('value', selectedName.toLowerCase().replace(/\s+/g, '_')).eq('is_active', true).maybeSingle();
      if (codeError) throw codeError;
      if (!byCode || cancelled) return;
      setCropId(byCode.id);
      setCropName(byCode.label);
      setLocalizedCropName(typeof values.localizedCropName === 'string' ? values.localizedCropName : byCode.label);
      setCropVariety(typeof values.cropVariety === 'string' ? values.cropVariety : '');
      const parseDay = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
        ? new Date(v + 'T00:00:00') : undefined;
      const sow = parseDay(values.sowingDate), transplant = parseDay(values.transplantDate);
      const valid = (d?: Date) => !!d && !Number.isNaN(d.getTime());
      const raised = values.isReadyMadePlant === true;
      setSeedlingSource(raised && (values.seedlingSource === 'bought' || values.seedlingSource === 'own') ? values.seedlingSource : null);
      setSeedlingPlace(!raised || values.seedlingSource === 'bought' ? null : valid(transplant) ? 'field' : 'nursery');
      setAnchorDate(raised && valid(transplant) ? transplant : valid(sow) ? sow : undefined);
      const savedLayout = values.plantingLayout as { layoutId?: unknown; rowGapFt?: unknown; plantGapFt?: unknown } | undefined;
      setSavedLayoutId(typeof savedLayout?.layoutId === 'string' ? savedLayout.layoutId : null);
      if (typeof savedLayout?.rowGapFt === 'number' && typeof savedLayout.plantGapFt === 'number')
        setLayoutAnswer({ kind: 'own', rowGap: String(savedLayout.rowGapFt), plantGap: String(savedLayout.plantGapFt) });
      setGoalAnswer(answerOf(values.yieldGoal));
      setNurseryDays(typeof values.nurseryDays === 'number' && Number.isFinite(values.nurseryDays) ? values.nurseryDays : 0);
      const mode = FARMING_OPTIONS.find(option => option.mode === values.farmingType)?.mode;
      setSelectedFarmingType(mode ?? null);
      const restoredIntercrops = Array.isArray(values.intercrops)
        ? (values.intercrops as IntercropData[]).filter(ic => typeof ic.cropName === 'string' &&
            Number.isFinite(ic.areaPercent) && ic.areaPercent > 0 && ic.areaPercent <= 100).slice(0, 3)
        : [];
      setIntercrops(restoredIntercrops);
      setWizardStep('variety');
    })().catch(error => console.warn('[CropDateInput] Draft restore failed', error));
    return () => { cancelled = true; };
  }, [initialDraft?.id, land.id]);
  // The saved method is found again among this crop's choices once they arrive; never replaced by another one.
  useEffect(() => {
    if (!initialDraft?.id || !choices.length) return;
    const { cultivationMethod, cropCycle } = initialDraft.crop_inputs;
    const saved = choices.find(c => c.code === cultivationMethod && (typeof cropCycle !== 'string' || !c.cycle || c.cycle === cropCycle));
    if (saved) { setChoiceKey(saved.key); setNurseryGroup(saved.requiresNursery); }
  }, [initialDraft?.id, choices]); // eslint-disable-line react-hooks/exhaustive-deps
  // The saved printed layout, once this crop's layouts arrive.
  useEffect(() => {
    const row = savedLayoutId ? layoutOptions.layouts.find(r => r.id === savedLayoutId) : undefined;
    if (!row) return;
    setLayoutAnswer({ kind: 'row', rowKey: rowKeyOf(row), layoutId: row.id });
    setSavedLayoutId(null);
  }, [savedLayoutId, layoutOptions.layouts]);


  // Calculate total area for display
  const totalIntercropArea = useMemo(() => {
    return intercrops.reduce((sum, ic) => sum + (ic.areaPercent || 0), 0);
  }, [intercrops]);

  // Calculate if date is backdated
  const backdatedInfo = useMemo(() => {
    // the day the farmer himself gave
    const picked = anchorDate;
    if (!picked) return { isBackdated: false, daysAgo: 0 };
    const today = startOfDay(new Date());
    const selectedDate = startOfDay(picked);
    const daysDiff = differenceInDays(today, selectedDate);
    return {
      isBackdated: daysDiff > 0,
      daysAgo: daysDiff,
    };
  }, [anchorDate]);

  // What the date is counted from decides the question (cultivation_method_master.field_clock_reference).
  const clock = !choice ? 'sowing' : isReadyMadePlant ? (!bought && seedlingPlace === 'nursery' ? 'nursery_sowing' : 'transplanting') : choice.clockReference;
  const dateQuestion = bought ? t('schedule.planting.when.bought') : t([`schedule.planting.when.${clock}`, 'schedule.planting.when.sowing']);
  const wayQuestion = t('schedule.planting.way_question', { crop: localizedCropName || cropName });
  const sourceQuestion = t('schedule.planting.source_question');
  const placeQuestion = t('schedule.planting.place_question');
  const ageQuestion = t(bought ? 'schedule.planting.age_bought' : seedlingPlace === 'nursery' ? 'schedule.planting.age_planned' : 'schedule.planting.age_then');
  const farmingQuestion = t('schedule.planting.farming_question');
  // A crop that grows again from the last harvest: that day is already on the land when it was this same crop.
  const regrows = clock === 'ratoon_initiation';
  const sameCropBefore = land.previous_crop_id ? land.previous_crop_id === cropId
    : [land.previous_crop, land.last_crop].some(n => !!n && n.trim().toLowerCase() === cropName.trim().toLowerCase());
  const lastHarvest = regrows && sameCropBefore && land.last_harvest_date && /^\d{4}-\d{2}-\d{2}/.test(land.last_harvest_date)
    ? new Date(`${land.last_harvest_date.slice(0, 10)}T00:00:00`) : null;
  const daysBack = Math.max(MIN_DAYS_BACK, choice?.lastDay ?? 0);
  const dateOutside = (date: Date) => date < startOfDay(subDays(new Date(), daysBack))
    || date > ((seedlingsInField && !bought) || regrows ? new Date() : addDays(new Date(), 365));
  const dayPills = [
    ...(lastHarvest && !dateOutside(lastHarvest) ? [{ key: 'harvest', date: lastHarvest, label: formatFarmerDate(lastHarvest, appLang).replace(/[\s,]*\d{4}.*$/, '') }] : []),
    ...([['today', 0], ['yesterday', 1], ['week_ago', 7]] as const).map(([key, days]) => ({ key, date: startOfDay(subDays(new Date(), days)), label: t(`schedule.crop_input.quick_date.${key}`) })),
  ].slice(0, 3);
  const pickedPill = anchorDate ? dayPills.find(p => p.date.getTime() === startOfDay(anchorDate).getTime())?.key ?? null : null;
  const daysFromToday = anchorDate ? differenceInDays(startOfDay(anchorDate), startOfDay(new Date())) : 0;

  // The first question that is still open, in the order they stand on the page. The footer button names it.
  const openQuestion: { id: string; title: string } | null =
    !choice ? { id: Q.way, title: wayQuestion }
      : isReadyMadePlant && !seedlingSource ? { id: Q.source, title: sourceQuestion }
      : isReadyMadePlant && !bought && !seedlingPlace ? { id: Q.place, title: placeQuestion }
        : !anchorDate ? { id: Q.date, title: dateQuestion }
          : seedlingsInField && nurseryDays < 1 ? { id: Q.age, title: ageQuestion }
            : askLayout && !layout && layoutAnswer?.kind !== 'later' ? (layoutAnswer?.kind === 'row' || layoutAnswer?.kind === 'own'
              ? { id: Q.gap, title: t(layoutAnswer.kind === 'own' ? 'schedule.planting.layout.own_question' : ownUnit === 'sett' ? 'schedule.planting.layout.sett_question' : 'schedule.planting.layout.plant_question') }
              : { id: Q.rows, title: t('schedule.planting.layout.row_question') })
            : wizardStep === 'planting' && isReadyMadePlant ? null
              : !selectedFarmingType ? { id: Q.farming, title: farmingQuestion } : null;

  // ── Variety source: master_products is the variety SSOT (shared, cached hook) ──
  const { varieties, loading: varietiesLoading } = useCropVarieties(cropId || null);

  // Map a draft's variety back to a real catalogue record, never pick a different one.
  useEffect(() => {
    if (!initialDraft?.id) return;
    const requested = String(initialDraft.crop_inputs.cropVariety ?? '').trim();
    const match = varieties.find(v => v.name.toLowerCase() === requested.toLowerCase());
    if (match) setVarietyId(match.id);
  }, [initialDraft?.id, varieties]);


  // Pre-select the land's current variety (SSOT: lands.current_crop_variety_id).
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!cropId || initialDraft?.id) return;
      const { data: landRow } = await supabase
        .from('lands')
        .select('current_crop_variety_id')
        .eq('id', land.id)
        .maybeSingle();
      if (cancelled) return;
      const currentId = landRow?.current_crop_variety_id ?? null;
      setLandVarietyId(currentId);
    };
    load();
    return () => { cancelled = true; };
  }, [cropId, land.id, initialDraft?.id]);
  // The land may still hold the variety of the crop before: it is taken only when it is a variety of this crop, and never
  // over the farmer's own pick.
  useEffect(() => {
    if (landVarietyId && varieties.some(v => v.id === landVarietyId)) setVarietyId(current => current ?? landVarietyId);
  }, [landVarietyId, varieties]);

  // Resolve the selected variety's name once the catalogue arrives
  // (keeps the existing onSubmit(cropVariety) contract).
  useEffect(() => {
    if (!varietyId) return;
    const match = varieties.find((v) => v.id === varietyId);
    if (match) setCropVariety(match.name);
  }, [varietyId, varieties]);

  // Single-variety convenience pre-selection.
  useEffect(() => {
    if (!varietyId && !cropVariety && varieties.length === 1) {
      setVarietyId(varieties[0].id);
      setCropVariety(varieties[0].name);
    }
  }, [varieties, varietyId, cropVariety]);

  const handleSubmit = () => {
    if (openQuestion) {
      document.getElementById(openQuestion.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (selectedFarmingType) handleFarmingTypeSelect(selectedFarmingType);
  };

  const handleFarmingTypeSelect = (farmingType: FarmingMode) => {
    console.log('✅ [CropDateInput] Farming type selected:', farmingType);
    setSelectedFarmingType(farmingType);

    // Check if backdated consent is needed
    if (backdatedInfo.isBackdated && backdatedInfo.daysAgo > 0) {
      setPendingSubmitData({ farmingType });
      setShowBackdatedConsent(true);
    } else {
      // No backdated consent needed, proceed directly
      proceedWithSubmit(farmingType, false);
    }
  };

  const proceedWithSubmit = (farmingType: FarmingMode, backdatedConsent: boolean) => {
    if (sowingDate) {
      const effectiveTransplantDate = transplantDate ?? null;
      console.log('🚀 [CropDateInput] Calling onSubmit with:', {
        cropName,
        farmingType,
        nurseryDays,
        intercrops,
        backdatedConsent,
        transplantDate: effectiveTransplantDate,
      });
      onSubmit(
        cropName, 
        cropVariety, 
        sowingDate, 
        isReadyMadePlant, 
        farmingType, 
        nurseryDays, 
        localizedCropName,
        intercrops,
        backdatedConsent,
        effectiveTransplantDate,
        choice?.cycle || null,
        choice?.code || null,
        methodConsent,
        askLayout || yieldGoal || isReadyMadePlant ? { plantingLayout: layout?.request ?? null, irrigationType: changedWater, ...(yieldGoal ? { yieldGoal } : {}), ...(isReadyMadePlant && seedlingSource ? { seedlingSource } : {}) } : null
      );

    }
  };

  const handleBackdatedConsentConfirm = () => {
    setShowBackdatedConsent(false);
    if (pendingSubmitData) {
      proceedWithSubmit(pendingSubmitData.farmingType, true);
      setPendingSubmitData(null);
    }
  };

  const handleBackdatedConsentCancel = () => {
    setShowBackdatedConsent(false);
    setPendingSubmitData(null);
    // The farmer goes back to give the date again; both dates come from that one answer.
    setAnchorDate(undefined);
    setWizardStep('planting');
  };

  const handleCropSelect = (id: string, name: string, localized: string, _english: string) => {
    setCropId(id);
    setCropName(name);
    setLocalizedCropName(localized || name);

    // Reset intercrops when major crop changes
    setIntercrops([]);

    // Clear stale variety; the VarietySelector re-loads from master_products.
    setVarietyId(null);
    setCropVariety('');
    setWizardStep('variety');
    setLandVarietyId(null);
    clearPlanting();
  };

  const handleChangeCrop = () => {
    setCropId('');
    setCropName('');
    setLocalizedCropName('');
    setVarietyId(null);
    setCropVariety('');
    setIntercrops([]);
    setWizardStep('variety');
    setLandVarietyId(null);
    clearPlanting();
  };

  const STEPS: Array<typeof wizardStep> = isReadyMadePlant ? ['variety', 'planting', 'inputs'] : ['variety', 'planting'];
  // One back button: one step back each time, and out of the form only from the crop list.
  const goBack = () => (wizardStep === 'inputs' ? setWizardStep('planting') : wizardStep === 'planting' ? setWizardStep('variety') : handleChangeCrop());
  // the variety is stored as "<crop> <variety>"; the crop's own name stands above it
  const varietyShort = cropName && cropVariety.toLowerCase().startsWith(`${cropName.toLowerCase()} `) ? cropVariety.slice(cropName.length + 1) : cropVariety;
  const wayOption = (c: PlantingChoice): PictureOption => {
    const state = methodSuitabilityFor(c, suitabilityRows).state;
    return { key: c.key, kind: pictureOf(c), label: wayLabel(c), tone: state === 'recommended' ? 'good' : 'warn',
      note: state === 'recommended' ? t('schedule.method_consent.badge_recommended') : state === 'not_recommended' ? t('schedule.method_consent.badge_not_recommended') : null };
  };
  const pickByKey = (key: string) => { const c = choices.find(x => x.key === key); if (c) pickChoice(c); };
  const inGroup = groups && nurseryGroup !== null ? (nurseryGroup ? groups.nursery : groups.direct) : [];

  const farmingAndIntercrops = (<>
    <Question id={Q.farming} title={farmingQuestion}>
      <PictureCards selected={selectedFarmingType} onSelect={(mode) => setSelectedFarmingType(mode as FarmingMode)}
        options={FARMING_OPTIONS.map(({ mode }) => ({ key: mode, kind: FARMING_PICTURES[mode], label: t(`schedule.planting.farming.${mode}`), note: t(`schedule.planting.farming.${mode}_note`) }))} />
    </Question>
    {/* Intercrops: optional, last */}
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="lf-lab flex items-center gap-1.5 text-foreground"><Wheat className="h-4 w-4 text-primary" aria-hidden />{t('schedule.planting.intercrop')}</h3>
        {intercrops.length > 0 && (
          <span className="lf-cap font-semibold text-success bg-success/10 px-2 py-0.5 rounded-full">
            {t('schedule.crop_input.intercrop_area_chip', { count: intercrops.length, max: 3, percent: totalIntercropArea })}
          </span>
        )}
      </div>
      <MultiIntercropSelector majorCropName={cropName} intercrops={intercrops} onIntercropsChange={setIntercrops} maxIntercrops={3} />
    </div>
  </>);

  return createPortal(
    <div
      // The whole form uses the full screen. It is mounted on <body> at the overlays' own level, so it covers the app
      // header and bottom bar while its sheets, dialogs and calendars (mounted later) still open above it.
      className="fixed inset-0 z-50 bg-background overflow-hidden"
      style={{ paddingTop: 'var(--safe-top)', paddingBottom: 'var(--safe-bottom)' }}
    >
      {/* Full Screen Container */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="h-full flex flex-col"
      >
        {!cropName && (<>
        {/* Compact land strip — one row: back + land identity + real attribute chips.
            Opaque (no backdrop-blur) for mobile FPS. */}
        <div className="px-[var(--lf-gut)] py-2 bg-background border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={onBack}
              className="h-11 w-11 shrink-0 rounded-full border border-border bg-card"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h3 className="lf-lab min-w-0 break-words text-foreground">{land.name}</h3>
                <span className="lf-cap inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2 font-semibold text-primary whitespace-nowrap">
                  <Wheat className="h-3.5 w-3.5" aria-hidden />
                  {land.area_acres}
                  {land.area_guntas ? ` • ${land.area_guntas}g` : ''}
                </span>
              </div>
              {/* Place, soil and water on one wrapping line — DB values only, nothing scrolls sideways. */}
              <p className="lf-cap text-muted-foreground break-words">
                {[
                  [land.village, land.district].filter(Boolean).join(', '),
                  land.soil_type ? localizeLandValue(t, 'soil_types', land.soil_type) : null,
                  land.water_source ? localizeLandValue(t, 'water_sources', land.water_source) : null,
                ].filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>
        </div>
        </>)}

        <AnimatePresence mode="wait">
          {!cropName ? (
            /* ── STEP 1: Full-height crop picker ─────────────────────────── */
            <motion.div
              key="crop-picker"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.18 }}
              className="flex-1 min-h-0 overflow-hidden bg-background"
            >
              <CentralizedCropSelector
                selectedCropId={cropId}
                onSelect={handleCropSelect}
                className="h-full"
                showHeader={false}
                variant="compact"
                showSearch={true}
                readyIds={cropsWithCalendar}
              />
            </motion.div>
          ) : (
            /* ── STEP 2: Crop locked — variety & schedule details get the full screen ── */
            <motion.div
              key="crop-details"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              transition={{ duration: 0.2 }}
              className="flex-1 min-h-0 flex flex-col bg-background"
            >
              {/* One compact selection strip — crop, chosen details and change action. */}
              <div className="px-[var(--lf-gut)] pt-1.5 pb-2 border-b border-border shrink-0">
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="icon" aria-label={t('common.back')} onClick={goBack} className="h-11 w-11 shrink-0 rounded-full border border-border bg-card">
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <CropImage cropId={cropId} cropName={localizedCropName || cropName} className="h-11 w-11 rounded-xl border border-border text-xl" thumbOnly />
                  <div className="flex-1 min-w-0">
                    <p className="lf-lab text-foreground truncate">
                      {localizedCropName || cropName}
                    </p>
                    <p className="lf-cap text-muted-foreground truncate">
                      {[land.name, varietyShort].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleChangeCrop}
                    className="lf-pill h-11 shrink-0 border-border text-primary"
                  >
                    {t('common.change', 'Change')}
                  </Button>
                </div>
                {/* Variety, planting, and for a nursery-raised crop the inputs on their own page. */}
                <div className="mt-2 flex gap-1.5" aria-hidden>
                  {STEPS.map((step, i) => <span key={step} className={cn('h-1 flex-1 rounded-full', i <= STEPS.indexOf(wizardStep) ? 'bg-primary' : 'bg-muted')} />)}
                </div>
              </div>

              {/* Scrollable content — variety first (most critical decision) */}
              <div className="flex-1 min-h-0 overflow-y-auto mobile-scroll-container">
                <div className="px-[var(--lf-gut)] pt-2 pb-5 space-y-5">
                  {wizardStep === 'variety' && (
                  /* Variety — tap-a-card picker from master_products (SSOT), free-text fallback */
                  <div className="space-y-2">

                    {varietiesLoading && varieties.length === 0 ? (
                      <div className="space-y-2">
                        <Label className="lf-lab text-foreground">
                          {t('schedule.crop_input.variety_label')}
                        </Label>
                        <p className="lf-cap text-muted-foreground">
                          {t('schedule.crop_input.variety_loading', 'Loading varieties…')}
                        </p>
                      </div>
                    ) : varieties.length > 0 ? (
                      <VarietySelector
                        cropId={cropId}
                        value={varietyId}
                        onChange={(v) => {
                          setVarietyId(v?.id ?? null);
                          setCropVariety(v?.name ?? '');
                        }}
                        onManualSubmit={(proposedName) => {
                          setVarietyId(null);
                          setCropVariety(proposedName);
                        }}
                        label={t('schedule.crop_input.variety_label')}
                        cropName={cropName}
                        regionState={land.state}
                      />
                    ) : (
                      <>
                        <Label htmlFor="variety" className="lf-lab text-foreground flex items-center gap-1.5">
                          <Sprout className="h-4 w-4 text-primary" />
                          {t('schedule.crop_input.variety_label')}
                        </Label>
                        <div className="rounded-[var(--lf-r)] border border-border bg-card p-3 space-y-2">
                          <p className="lf-cap text-muted-foreground">
                            {t(
                              'schedule.variety.none_for_crop',
                              'No seed varieties are listed for this crop yet. You can type the variety name you sowed.'
                            )}
                          </p>
                          <Input
                            id="variety"
                            placeholder={t('schedule.crop_input.variety_placeholder')}
                            value={cropVariety}
                            onChange={(e) => setCropVariety(e.target.value)}
                            className="h-12 bg-background border-border focus:border-primary rounded-full px-4 text-base"
                          />
                        </div>
                      </>
                    )}

                  </div>

                  )}

                  {wizardStep === 'planting' && (cultivationLoading ? (
                    <p role="status" className="lf-cap py-6 text-center text-muted-foreground">{t('schedule.crop_input.cultivation_loading')}</p>
                  ) : cultivationError ? (
                    <p role="alert" className="lf-lab rounded-[var(--lf-r)] border border-destructive/40 bg-destructive/5 p-3 text-destructive">{t('schedule.crop_input.cultivation_load_failed')}</p>
                  ) : !choices.length ? (
                    <p className="lf-lab rounded-[var(--lf-r)] bg-warning/10 p-3 text-warning">{t('schedule.planting.no_calendar', { crop: localizedCropName || cropName })}</p>
                  ) : (<>
                    {onlyChoice && choice ? <OnlyWay>{wayLabel(onlyChoice)}</OnlyWay> : (
                      <Question id={Q.way} title={wayQuestion}>
                        {groups ? (<>
                          <PictureCards selected={nurseryGroup === null ? null : nurseryGroup ? 'nursery' : 'direct'}
                            options={[{ key: 'nursery', kind: 'field', label: t('schedule.planting.group_nursery'), note: t('schedule.planting.group_nursery_note') }, { key: 'direct', kind: 'seed', label: t('schedule.planting.group_direct'), note: t('schedule.planting.group_direct_note') }]}
                            // the group's main method is taken at once (the table's primary, else its first); the pills below change it
                            onSelect={(k) => { const own = k === 'nursery' ? groups.nursery : groups.direct; if (nurseryGroup !== (k === 'nursery') || !choice) { setNurseryGroup(k === 'nursery'); setChoiceKey(null); pickChoice(own[0]); } }} />
                          {inGroup.length > 1 && <div className="mt-2"><Pills selected={choiceKey} onSelect={pickByKey}
                            options={inGroup.map(c => ({ key: c.key, label: t(`schedule.planting.way_in_group.${c.code}`, { defaultValue: methodLabelOf(c) }) }))} /></div>}
                        </>) : <PictureCards selected={choiceKey} onSelect={pickByKey} options={choices.map(wayOption)} />}
                      </Question>
                    )}

                    {/* A crop planted as seedlings: most farmers buy them. Only one who raises them himself is asked about his nursery. */}
                    {isReadyMadePlant && (
                      <Question id={Q.source} title={sourceQuestion}>
                        <PictureCards selected={seedlingSource} onSelect={(k) => { if (k !== seedlingSource) { setSeedlingSource(k as SeedlingSource); setSeedlingPlace(null); setAnchorDate(undefined); setNurseryDays(choice?.nurseryDays ?? 0); } }}
                          options={[{ key: 'bought', kind: 'seedling', label: t('schedule.planting.source_bought'), note: t('schedule.planting.source_bought_note') }, { key: 'own', kind: 'nursery', label: t('schedule.planting.source_own'), note: t('schedule.planting.source_own_note') }]} />
                      </Question>
                    )}

                    {/* Own nursery: where the seedlings are decides which date the farmer knows. */}
                    {isReadyMadePlant && seedlingSource === 'own' && (
                      <Question id={Q.place} title={placeQuestion}>
                        <PictureCards selected={seedlingPlace} onSelect={(k) => { if (k !== seedlingPlace) { setSeedlingPlace(k as 'field' | 'nursery'); setAnchorDate(undefined); } }}
                          options={[{ key: 'field', kind: 'field', label: t('schedule.planting.place_field') }, { key: 'nursery', kind: 'nursery', label: t('schedule.planting.place_nursery') }]} />
                      </Question>
                    )}

                    {choice && (!isReadyMadePlant || bought || seedlingPlace) && (
                      <Question id={Q.date} title={dateQuestion}>
                        <div className="space-y-2">
                          <Pills options={dayPills} selected={pickedPill} onSelect={(k) => setAnchorDate(dayPills.find(p => p.key === k)?.date)} />
                          <DateField value={anchorDate} onChange={(d) => setAnchorDate(startOfDay(d))} placeholder={t('schedule.crop_input.quick_date.choose_date')} title={dateQuestion} disabled={dateOutside} />
                          {anchorDate && <p className="lf-cap px-1 text-muted-foreground">
                            {daysFromToday === 0 || daysFromToday === -1 ? t(`schedule.crop_input.quick_date.${daysFromToday === 0 ? 'today' : 'yesterday'}`) : t(daysFromToday < 0 ? 'schedule.planting.days_done' : 'schedule.planting.days_ahead', { days: Math.abs(daysFromToday) })}
                            {pickedPill === 'harvest' ? ` · ${t('schedule.planting.from_land_record')}` : ''}
                          </p>}
                        </div>
                      </Question>
                    )}

                    {isReadyMadePlant && (bought || seedlingPlace) && anchorDate && (
                      <Question id={Q.age} title={ageQuestion}>
                        <DayStepper label={ageQuestion} value={nurseryDays} onChange={setNurseryDays} unit={t('schedule.planting.days')} lessLabel={t('schedule.planting.less')} moreLabel={t('schedule.planting.more')} />
                        {(bought || (choice?.nurseryDays != null && nurseryDays === choice.nurseryDays)) && <p className="lf-cap mt-1 text-center text-muted-foreground">{t(bought ? 'schedule.planting.age_ask_nursery' : seedlingsInField ? 'schedule.planting.age_keep' : 'schedule.planting.age_usual')}</p>}
                        {seedlingsInField && !bought && nurseryDays >= 1 && sowingDate && <Result>{t('schedule.planting.seed_was', { date: formatFarmerDate(sowingDate, appLang) })}</Result>}
                        {plannedTransplant && <Result>{t('schedule.planting.transplant_about', { date: formatFarmerDate(plannedTransplant, appLang) })}</Result>}
                        {plannedTransplant && plannedTransplant <= startOfDay(new Date()) && (
                          <p className="lf-cap mt-2 flex items-start gap-1.5 text-warning"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{t('schedule.planting.ready_hint')}</p>
                        )}
                      </Question>
                    )}

                    {askLayout && anchorDate && (<>
                      <WaterSystemQuestion id={Q.water} value={waterSystem} onChange={setChangedWater} />
                      <PlantingLayoutQuestions rowsId={Q.rows} gapId={Q.gap} layouts={layoutRows} ownUnit={ownUnit}
                        answer={layoutAnswer} onAnswer={setLayoutAnswer} acres={mainCropAcres(Number(land.area_acres) || 0, totalIntercropArea)} />
                    </>)}

                    {anchorDate && askGoal && <YieldGoalQuestion id={Q.goal} goals={yieldGoals} answer={goalAnswer} onAnswer={setGoalAnswer} />}

                    {!isReadyMadePlant && choice && farmingAndIntercrops}
                  </>))}

                  {wizardStep === 'inputs' && farmingAndIntercrops}

                </div>
              </div>

              {/* Mobile decision footer — one primary decision per step */}
              <div className="px-[var(--lf-gut)] py-2 border-t border-border bg-background shrink-0">
                {wizardStep === 'variety' ? (
                  <div className="space-y-2">
                    <Button
                      type="button"
                      disabled={loading}
                      onClick={() => setWizardStep('planting')}
                      className="w-full h-14 rounded-full text-base font-bold"
                    >
                      {t('schedule.crop_input.next', 'Next')}
                    </Button>
                    {!cropVariety && (
                      <p className="lf-cap text-center text-muted-foreground">
                        {t('schedule.crop_input.variety_optional_hint', "Don't know the variety? You can continue without it.")}
                      </p>
                    )}
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant={openQuestion ? 'outline' : 'default'}
                    disabled={loading || cultivationLoading || !!cultivationError || !choices.length}
                    onClick={!openQuestion && wizardStep === 'planting' && isReadyMadePlant ? () => setWizardStep('inputs') : handleSubmit}
                    className={cn('h-auto min-h-14 w-full whitespace-normal rounded-full px-5 py-2 text-base font-bold leading-snug', openQuestion && 'border-2 border-dashed border-border bg-card text-foreground')}
                  >
                    {loading ? <><Sparkles className="mr-2 h-5 w-5 animate-spin" />{t('schedule.crop_input.generating')}</>
                      : openQuestion && choices.length ? t('schedule.planting.answer_first', { question: openQuestion.title })
                        : wizardStep === 'planting' && isReadyMadePlant ? t('schedule.crop_input.next')
                          : <>{t('schedule.crop_input.generate_ai_schedule')}<Sparkles className="ml-2 h-5 w-5" /></>}
                  </Button>
                )}

              </div>
            </motion.div>
          )}
        </AnimatePresence>

      </motion.div>

      <VarietyMethodConsentDialog
        open={!!consentPrompt}
        varietyName={cropVariety}
        methodLabel={consentPrompt ? methodLabelOf(consentPrompt) : ''}
        evidence={consentPrompt ? methodSuitabilityFor(consentPrompt, suitabilityRows).unsuitable : []}
        recommendedLabels={recommendedLabels}
        onCancel={() => setConsentPrompt(null)}
        onAccept={() => {
          if (!consentPrompt) return;
          const rows = methodSuitabilityFor(consentPrompt, suitabilityRows).unsuitable;
          applyChoice(consentPrompt);
          setMethodConsent({ accepted: true, evidenceIds: rows.map(r => r.id) });
          setConsentPrompt(null);
        }}
      />

      {/* Backdated Consent Dialog */}
      <BackdatedConsentDialog
        open={showBackdatedConsent}
        onOpenChange={setShowBackdatedConsent}
        onConfirm={handleBackdatedConsentConfirm}
        onCancel={handleBackdatedConsentCancel}
        sowingDate={(bought ? anchorDate : sowingDate) || new Date()}
        daysAgo={backdatedInfo.daysAgo}
        cropName={localizedCropName || cropName}
      />
    </div>,
    document.body
  );
};

export default CropDateInput;