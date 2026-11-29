import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Loader2, Save, X, MapPin, Info, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/components/ui/use-toast';
import { Progress } from '@/components/ui/progress';
import { useAuthStore } from '@/stores/authStore';
import { useTextToSpeech } from '@/hooks/useTextToSpeech';
import { supabase } from '@/integrations/supabase/client';
import { landsApi } from '@/services/landsApi';
import { useTranslation } from 'react-i18next';
import { normalizeSoilType, soilTypeLabel, SOIL_TYPES } from '@/lib/soilType';
import { beginPwaWork } from '@/utils/pwaActivity';
import '@/living/living.css';

interface LatLng {
  lat: number;
  lng: number;
}

interface EditLandWizardProps {
  landId: string;
  boundary: LatLng[];
  area: {
    sqft: number;
    guntha: number;
    acres: number;
  };
  existingData: any;
  onComplete: () => void;
  onCancel: () => void;
}

export function EditLandWizard({
  landId,
  boundary,
  area,
  existingData,
  onComplete,
  onCancel,
}: EditLandWizardProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuthStore();
  const { speak } = useTextToSpeech();
  const { t } = useTranslation();
  const [currentStep, setCurrentStep] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  // Initialize form data with existing values
  const [formData, setFormData] = useState({
    name: existingData?.name || '',
    survey_no: existingData?.survey_number || '',
    ownership_type: existingData?.ownership_type || 'owned',
    // The land row stores place NAMES (as Add land saves them). The *_id fields
    // only drive the pickers; they are found from the stored names once the
    // lists load, and are never saved.
    state_id: '',
    state: existingData?.state || '',
    district_id: '',
    district: existingData?.district || '',
    taluka_id: '',
    taluka: existingData?.taluka || '',
    village_id: '',
    village: existingData?.village || '',
    soil_type: normalizeSoilType(existingData?.soil_type) || '',
    water_source: existingData?.water_source || '',
    irrigation_type: existingData?.irrigation_type || '',
    cultivation_type: existingData?.cultivation_type || '',
    current_crop: existingData?.current_crop || '',
    crop_season: existingData?.crop_season || '',
    crop_variety: existingData?.crop_variety || '',
    planting_date: existingData?.planting_date || '',
    expected_harvest_date: existingData?.expected_harvest_date || '',
    area_acres: area.acres,
    area_guntha: area.guntha,
    boundary_polygon: boundary,
  });

  // Location data states
  const [states, setStates] = useState<any[]>([]);
  const [districts, setDistricts] = useState<any[]>([]);
  const [talukas, setTalukas] = useState<any[]>([]);
  const [villages, setVillages] = useState<any[]>([]);

  // Load states on mount
  useEffect(() => {
    loadStates();
  }, []);

  // Load districts when state changes
  useEffect(() => {
    if (formData.state_id) {
      loadDistricts(formData.state_id);
    }
  }, [formData.state_id]);

  // Load talukas when district changes
  useEffect(() => {
    if (formData.district_id) {
      loadTalukas(formData.district_id);
    }
  }, [formData.district_id]);

  // Load villages when taluka changes
  useEffect(() => {
    if (formData.taluka_id) {
      loadVillages(formData.taluka_id);
    }
  }, [formData.taluka_id]);

  // Find each picker's id from the name stored on the land, one level at a
  // time as its list arrives. Only fills an id that is still empty, so it
  // never overrides what the farmer picks.
  const sameName = (a?: string | null, b?: string | null) =>
    !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
  useEffect(() => {
    if (formData.state_id || !formData.state) return;
    const match = states.find((x) => sameName(x.name, formData.state));
    if (match) setFormData((prev) => ({ ...prev, state_id: match.id }));
  }, [states, formData.state, formData.state_id]);
  useEffect(() => {
    if (formData.district_id || !formData.district) return;
    const match = districts.find((x) => sameName(x.name, formData.district));
    if (match) setFormData((prev) => ({ ...prev, district_id: match.id }));
  }, [districts, formData.district, formData.district_id]);
  useEffect(() => {
    if (formData.taluka_id || !formData.taluka) return;
    const match = talukas.find((x) => sameName(x.name, formData.taluka));
    if (match) setFormData((prev) => ({ ...prev, taluka_id: match.id }));
  }, [talukas, formData.taluka, formData.taluka_id]);
  useEffect(() => {
    if (formData.village_id || !formData.village) return;
    const match = villages.find((x) => sameName(x.name, formData.village));
    if (match) setFormData((prev) => ({ ...prev, village_id: match.id }));
  }, [villages, formData.village, formData.village_id]);

  // A pick sets the id and the name, and clears everything below it — the
  // same way Add land does.
  const pickPlace = (level: 'state' | 'district' | 'taluka' | 'village', id: string) => {
    const list = { state: states, district: districts, taluka: talukas, village: villages }[level];
    const name = list.find((x) => x.id === id)?.name || '';
    setFormData((prev) => {
      const next = { ...prev, [`${level}_id`]: id, [level]: name };
      if (level === 'state') Object.assign(next, { district_id: '', district: '', taluka_id: '', taluka: '', village_id: '', village: '' });
      if (level === 'state' || level === 'district') Object.assign(next, { taluka_id: '', taluka: '', village_id: '', village: '' });
      if (level !== 'village') Object.assign(next, { village_id: '', village: '' });
      return next;
    });
    if (level === 'state') { setDistricts([]); setTalukas([]); setVillages([]); }
    if (level === 'district') { setTalukas([]); setVillages([]); }
    if (level === 'taluka') setVillages([]);
  };

  const loadStates = async () => {
    const { data } = await supabase
      .from('states')
      .select('*')
      .order('name');
    if (data) setStates(data);
  };

  const loadDistricts = async (stateId: string) => {
    const { data } = await supabase
      .from('districts')
      .select('*')
      .eq('state_id', stateId)
      .order('name');
    if (data) setDistricts(data);
  };

  const loadTalukas = async (districtId: string) => {
    const { data } = await supabase
      .from('talukas')
      .select('*')
      .eq('district_id', districtId)
      .order('name');
    if (data) setTalukas(data);
  };

  const loadVillages = async (talukaId: string) => {
    const { data } = await supabase
      .from('villages')
      .select('*')
      .eq('taluka_id', talukaId)
      .order('name');
    if (data) setVillages(data);
  };

  const handleInputChange = (name: string, value: string) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const playVoiceGuide = (text: string) => {
    speak(text);
  };

  const nextStep = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    }
  };

  const prevStep = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleSave = async () => {
    if (!user?.tenantId || !landId) {
      toast({
        title: t('lands.wizard.toast.error_title'),
        description: t('lands.edit.toast.session_error'),
        variant: 'destructive',
      });
      return;
    }

    const releasePwaWork = beginPwaWork();

    setIsLoading(true);
    try {
      const keptDates: Record<string, unknown> = {};
      for (const field of [
        'cultivation_date', 'planting_date', 'harvest_date', 'last_harvest_date',
        'last_sowing_date', 'expected_harvest_date', 'last_soil_test_date', 'last_ndvi_calculation',
      ]) {
        if (existingData?.[field] != null) keptDates[field] = existingData[field];
      }

      // Use the lands API to update which will inject tenant_id and farmer_id server-side
      await landsApi.updateLand(landId, {
        name: formData.name,
        survey_number: formData.survey_no,
        ownership_type: formData.ownership_type,
        area_acres: area.acres,
        area_guntas: area.guntha,
        soil_type: normalizeSoilType(formData.soil_type),
        water_source: formData.water_source,
        irrigation_type: formData.irrigation_type,
        current_crop: formData.current_crop,
        previous_crop: existingData?.previous_crop,
        // This form has no date inputs. The update endpoint sets any date it is
        // not given to empty, so every date on the land is sent back exactly as
        // it was loaded — an edit here must not change or clear a date.
        ...keptDates,
        state: formData.state,
        district: formData.district,
        taluka: formData.taluka,
        village: formData.village,
        boundary_polygon_old: {
          type: 'Polygon',
          coordinates: [boundary.map(p => [p.lng, p.lat]).concat([[boundary[0].lng, boundary[0].lat]])]
        },
        center_point_old: {
          type: 'Point',
          coordinates: [
            boundary.reduce((sum, p) => sum + p.lng, 0) / boundary.length,
            boundary.reduce((sum, p) => sum + p.lat, 0) / boundary.length
          ]
        },
        boundary_method: 'gps_points',
        gps_accuracy_meters: 10,
        gps_recorded_at: new Date().toISOString()
      });

      toast({
        title: t('lands.wizard.toast.success_title'),
        description: t('lands.edit.toast.success'),
      });

      onComplete();
    } catch (error) {
      console.error('Error updating land:', error);
      toast({
        title: t('lands.wizard.toast.error_title'),
        description: t('lands.edit.toast.error'),
        variant: 'destructive',
      });
    } finally {
      releasePwaWork();
      setIsLoading(false);
    }
  };

  const steps = [
    { title: t('lands.edit.basic_details'), icon: MapPin },
    { title: t('lands.wizard.steps.location'), icon: MapPin },
    { title: t('lands.edit.land_characteristics'), icon: Info },
    { title: t('lands.edit.review'), icon: Save },
  ];

  const soilTypes = SOIL_TYPES;

  // The stored value stays exactly as it is in the database. When it matches a
  // listed choice in another letter case, it takes that choice's place, and when
  // it is not listed at all it is shown first — so the field is never blank and
  // opening this screen never changes what is saved.
  const withStored = (list: string[], stored?: string | null) => {
    if (!stored) return list;
    const at = list.findIndex((v) => v.toLowerCase() === stored.toLowerCase());
    if (at === -1) return [stored, ...list];
    const copy = [...list];
    copy[at] = stored;
    return copy;
  };
  const optionLabel = (group: 'water_sources' | 'irrigation_types', value: string) =>
    t(`lands.wizard.${group}.${value.toLowerCase()}`, { defaultValue: value });

  // Same values Add land saves (lowercase), so both screens write one spelling.
  const waterSources = withStored(
    ['well', 'borewell', 'canal', 'river', 'rain', 'tank'],
    existingData?.water_source,
  );

  const irrigationTypes = withStored(
    ['drip', 'sprinkler', 'flood', 'furrow', 'manual', 'none'],
    existingData?.irrigation_type,
  );

  const commonCrops = withStored([
    'Wheat', 'Rice', 'Cotton', 'Sugarcane', 'Maize',
    'Soybean', 'Groundnut', 'Pulses', 'Vegetables', 'Fruits'
  ], existingData?.current_crop);

  const progressPercentage = ((currentStep + 1) / steps.length) * 100;
  const notSet = t('lands.wizard.review_labels.not_set');
  const voiceGuides = [
    t('lands.wizard.voice_guides.basic_info'),
    t('lands.wizard.voice_guides.location'),
    t('lands.wizard.voice_guides.land_details'),
    t('lands.wizard.voice_guides.review'),
  ];
  const stepHeadings = [
    t('lands.edit.basic_land_info'),
    t('lands.wizard.form.location_details'),
    t('lands.wizard.form.land_characteristics'),
    t('lands.edit.review'),
  ];

  const FIELD = 'h-14 text-lg rounded-2xl border-2 bg-background';
  const LABEL = 'mb-2 block text-base font-semibold text-foreground';

  const select = (
    id: string,
    label: string,
    value: string,
    onChange: (value: string) => void,
    options: { value: string; label: string }[],
    disabled?: boolean,
    storedName?: string,
  ) => (
    <div>
      <Label htmlFor={id} className={LABEL}>{label}</Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={id} className={FIELD}>
          <SelectValue placeholder={storedName || t('lands.wizard.form.select', { field: label })} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value} className="min-h-[44px] text-base">
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  const reviewBlock = (heading: string, rows: [string, string][]) => (
    <section className="rounded-2xl border border-border">
      <h4 className="border-b border-border px-4 py-3 text-base font-semibold text-foreground">{heading}</h4>
      <dl className="divide-y divide-border">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-4 px-4 py-3">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-words text-end text-base font-medium text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background text-foreground">
      {/* Header: solid, clear of the notch */}
      <header
        className="lf-sky-band flex-none px-[var(--lf-gut)] pb-3"
        style={{ paddingTop: 'calc(var(--safe-top) + 0.5rem)' }}
      >
        <div className="mx-auto w-full max-w-md">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onCancel}
              aria-label={t('lands.wizard.buttons.cancel')}
              className="lf-round -ms-2 bg-background text-foreground ring-1 ring-inset ring-border active:bg-muted"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <h1 className="min-w-0 flex-1 truncate text-lg font-bold">
              {t('lands.edit.title', { name: existingData?.name || '' })}
            </h1>
            <button
              type="button"
              onClick={() => playVoiceGuide(voiceGuides[currentStep])}
              aria-label={t('lands.wizard.voice_guide')}
              className="lf-round -me-2 bg-background text-primary ring-1 ring-inset ring-border active:bg-muted"
            >
              <Volume2 className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3 flex items-baseline justify-between gap-3">
            <h2 className="min-w-0 text-xl font-bold leading-snug">{stepHeadings[currentStep]}</h2>
            <span className="shrink-0 text-sm font-semibold text-muted-foreground">
              {currentStep + 1} / {steps.length}
            </span>
          </div>
          <Progress value={progressPercentage} className="mt-2 h-2" />
        </div>
      </header>

      {/* Content */}
      <main className="flex-1 overflow-y-auto px-[var(--lf-gut)] py-6">
        <div className="mx-auto w-full max-w-md space-y-5">
          {currentStep === 0 && (
            <>
              <div>
                <Label htmlFor="name" className={LABEL}>{t('lands.wizard.form.land_name')} *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => handleInputChange('name', e.target.value)}
                  placeholder={t('lands.wizard.form.land_name_placeholder')}
                  className={FIELD}
                  required
                />
              </div>

              <div>
                <Label htmlFor="survey_no" className={LABEL}>{t('lands.wizard.form.survey_number')}</Label>
                <Input
                  id="survey_no"
                  value={formData.survey_no}
                  onChange={(e) => handleInputChange('survey_no', e.target.value)}
                  placeholder={t('lands.wizard.form.survey_number_placeholder')}
                  className={FIELD}
                />
              </div>

              {select(
                'ownership_type',
                t('lands.wizard.form.ownership_type'),
                formData.ownership_type,
                (value) => handleInputChange('ownership_type', value),
                ['owned', 'leased', 'rented', 'shared'].map((value) => ({
                  value, label: t(`lands.wizard.ownership.${value}`),
                })),
              )}

              <div className="rounded-2xl border border-border p-4">
                <p className="text-lg font-semibold text-foreground">{t('lands.edit.area_display', { acres: area.acres.toFixed(2) })}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t('lands.edit.area_detail', { guntha: area.guntha.toFixed(2), sqft: area.sqft.toFixed(0) })}
                </p>
              </div>
            </>
          )}

          {currentStep === 1 && (
            <>
              {select('state', t('lands.wizard.form.state'), formData.state_id,
                (value) => pickPlace('state', value),
                states.map((x) => ({ value: x.id, label: x.name })), false, formData.state)}
              {select('district', t('lands.wizard.form.district'), formData.district_id,
                (value) => pickPlace('district', value),
                districts.map((x) => ({ value: x.id, label: x.name })), !formData.state_id, formData.district)}
              {select('taluka', t('lands.wizard.form.taluka'), formData.taluka_id,
                (value) => pickPlace('taluka', value),
                talukas.map((x) => ({ value: x.id, label: x.name })), !formData.district_id, formData.taluka)}
              {select('village', t('lands.wizard.form.village'), formData.village_id,
                (value) => pickPlace('village', value),
                villages.map((x) => ({ value: x.id, label: x.name })), !formData.taluka_id, formData.village)}
            </>
          )}

          {currentStep === 2 && (
            <>
              {select('soil_type', t('lands.wizard.form.soil_type'), formData.soil_type,
                (value) => handleInputChange('soil_type', value),
                soilTypes.map((x) => ({ value: x.value, label: x.label })))}
              {select('water_source', t('lands.wizard.form.water_source'), formData.water_source,
                (value) => handleInputChange('water_source', value),
                waterSources.map((value) => ({ value, label: optionLabel('water_sources', value) })))}
              {select('irrigation_type', t('lands.wizard.form.irrigation_type'), formData.irrigation_type,
                (value) => handleInputChange('irrigation_type', value),
                irrigationTypes.map((value) => ({ value, label: optionLabel('irrigation_types', value) })))}
              {select('current_crop', t('lands.wizard.form.current_crop'), formData.current_crop,
                (value) => handleInputChange('current_crop', value),
                commonCrops.map((value) => ({ value, label: value })))}
            </>
          )}

          {currentStep === 3 && (
            <>
              {reviewBlock(t('lands.edit.basic_details'), [
                [t('lands.wizard.review_labels.name'), formData.name],
                [t('lands.wizard.review_labels.survey_number'), formData.survey_no || notSet],
                [t('lands.wizard.review_labels.ownership'), t(`lands.wizard.ownership.${formData.ownership_type}`, { defaultValue: formData.ownership_type })],
                [t('lands.wizard.review_labels.area'), t('lands.edit.area_display', { acres: area.acres.toFixed(2) })],
              ])}
              {reviewBlock(t('lands.wizard.review.location'), [
                [t('lands.wizard.review_labels.state'), formData.state || notSet],
                [t('lands.wizard.review_labels.district'), formData.district || notSet],
                [t('lands.wizard.review_labels.taluka'), formData.taluka || notSet],
                [t('lands.wizard.review_labels.village'), formData.village || notSet],
              ])}
              {reviewBlock(t('lands.wizard.review.land_details'), [
                [t('lands.wizard.review_labels.soil_type'), soilTypeLabel(formData.soil_type) || notSet],
                [t('lands.wizard.review_labels.water_source'), formData.water_source ? optionLabel('water_sources', formData.water_source) : notSet],
                [t('lands.wizard.review_labels.irrigation'), formData.irrigation_type ? optionLabel('irrigation_types', formData.irrigation_type) : notSet],
                [t('lands.wizard.review_labels.current_crop'), formData.current_crop || notSet],
              ])}
            </>
          )}
        </div>
      </main>

      {/* Navigation: stays above the home bar */}
      <footer
        className="flex-none border-t border-border bg-background px-[var(--lf-gut)] pt-3"
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 0.75rem)' }}
      >
        <div className="mx-auto flex w-full max-w-md gap-3">
          <Button
            variant="outline"
            onClick={currentStep === 0 ? onCancel : prevStep}
            className="h-14 flex-1 rounded-full border-2 text-base font-semibold"
          >
            <ChevronLeft className="h-5 w-5 mr-1 rtl:rotate-180" aria-hidden="true" />
            {currentStep === 0 ? t('lands.wizard.buttons.cancel') : t('lands.wizard.buttons.previous')}
          </Button>

          {currentStep === steps.length - 1 ? (
            <Button
              onClick={handleSave}
              disabled={isLoading || !formData.name}
              className="h-14 flex-1 rounded-full text-base font-semibold shadow-none"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-5 w-5 mr-2 animate-spin" aria-hidden="true" />
                  {t('lands.wizard.buttons.saving')}
                </>
              ) : (
                <>
                  <Save className="h-5 w-5 mr-2" aria-hidden="true" />
                  {t('lands.wizard.buttons.save_land')}
                </>
              )}
            </Button>
          ) : (
            <Button onClick={nextStep} className="h-14 flex-1 rounded-full text-base font-semibold shadow-none">
              {t('lands.wizard.buttons.next')}
              <ChevronRight className="h-5 w-5 ml-1 rtl:rotate-180" aria-hidden="true" />
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}
