import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Camera, Pencil, Trash2, Volume2, VolumeX } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuthStore } from '@/stores/authStore';
import { landsApi } from '@/services/landsApi';
import { supabase } from '@/integrations/supabase/client';
import { LandDetailsSkeleton } from '@/components/skeletons';
import { SprayWindowStrip } from '@/components/farm-intelligence/SprayWindowStrip';
import { RiskEpisodeChips } from '@/components/farm-intelligence/RiskEpisodeChips';
import { useLandEnvState } from '@/hooks/useFarmIntelligence';
import { IrrigationSystemCard } from '@/components/land/IrrigationSystemCard';
import { YearRing } from '@/components/land/details/YearRing';
import { TodayJob } from '@/components/land/details/TodayJob';
import { FieldTiles } from '@/components/land/details/FieldTiles';
import { FieldDiary } from '@/components/land/details/FieldDiary';
import { FieldIdentity } from '@/components/land/details/FieldIdentity';
import { LandPick } from '@/components/land/sky/LandPick';
import { useVerdictWords } from '@/components/land/sky/SkyCards';
import { skyVerdict, startedBy } from '@/components/land/sky/skyVerdict';
import { CropPhotoCapture } from '@/components/Photo/CropPhotoCapture';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useCropNames } from '@/hooks/useCropNames';
import { useLands } from '@/hooks/useLands';
import { useLocalizedPlace } from '@/hooks/useLocalizedPlace';
import { useSpeech } from '@/hooks/useSpeech';
import { formatSkyDay, stageKey, useFieldSky } from '@/hooks/useFieldSky';
import { resolveCrop } from '@/lib/cropNames';
import { buildDiary, buildFieldYear, harvestDateOf, jobOf, previousCropOf, type DiaryItem, type TaskLite } from '@/lib/fieldYear';
import { BackButton } from '@/living/BackButton';
import type { BarLand } from '@/living/LandBar';
import { indiaDay } from '@/living/dayArc';
import { ringFromBoundary } from '@/living/fieldGeometry';
import { rememberChosenLand } from '@/living/useChosenLand';
import { useTodayTasks } from '@/living/useTodayTasks';
import '@/living/living.css';

interface Land {
  id: string; name: string; area_acres: number; area_guntas?: number;
  village?: string; taluka?: string; district?: string; state?: string;
  current_crop?: string; current_crop_id?: string | null;
  previous_crop?: string | null; previous_crop_id?: string | null; last_crop?: string | null; last_harvest_date?: string | null;
  soil_type?: string; water_source?: string; irrigation_type?: string | null;
  survey_number?: string; ownership_type?: string; boundary_polygon_old?: unknown; created_at: string;
}
/** verdicts about the crop itself; anything else is told in the diary only as "the satellite saw the field" */
const CROP_VERDICTS = ['below', 'behind', 'slower', 'corner', 'above', 'ok'];

/**
 * One field: its year, today's job, its water, soil and satellite view, its diary and its facts.
 *
 * Data (existing paths only):
 *   land row        landsApi.fetchLandById   -> lands-api (facts, crop before, last harvest)
 *   crop, stage     useFieldSky              -> active schedule, phenology stage, satellite, water
 *   work            useTodayTasks            -> schedules-api (crop_schedules, schedule_tasks)
 *   photos          crop_photo_diagnosis     -> dates of the photo checks of this land
 *   spray hours,
 *   weather risks   useLandEnvState          -> env-intelligence
 * The diary is built from these; the farmer types nothing. A part whose data is not there is not drawn.
 */
export default function LandDetails() {
  const { id } = useParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const lang = i18n.language || 'en';
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, session } = useAuthStore();
  const cropNameOf = useCropNames();
  const { join: joinPlace } = useLocalizedPlace();
  const { speak, stop, isSpeaking } = useSpeech();

  const [land, setLand] = useState<Land | null>(null);
  const [loading, setLoading] = useState(true);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [camera, setCamera] = useState(false);

  const { lands } = useLands();
  const sky = useFieldSky(id ?? null);
  const { allTasks, schedule, hasSchedule, isLoading: tasksLoading, refetch } = useTodayTasks(id);
  const env = useLandEnvState(id);

  // This page is one land's own context: the same land stays chosen on Field, Day and Land afterwards.
  useEffect(() => { if (id) rememberChosenLand(id); }, [id]);

  const fetchLandDetails = useCallback(async () => {
    if (!id || !user?.id) return;
    try {
      const data = await landsApi.fetchLandById(id);
      if (!data) {
        toast({ title: t('lands.details.error.not_found_title'), description: t('lands.details.error.not_found_message'), variant: 'destructive' });
        navigate('/app/lands');
        return;
      }
      setLand(data as unknown as Land);
    } catch (error) {
      console.error('Error fetching land details:', error);
      toast({ title: t('lands.details.error.not_found_title'), description: t('lands.details.error.fetch_failed'), variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [id, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setLoading(true); setLand(null); void fetchLandDetails(); }, [fetchLandDetails]);
  useEffect(() => {
    if (!id) return;
    const channel = supabase.channel(`land-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lands', filter: `id=eq.${id}` }, () => { void fetchLandDetails(); })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [id, fetchLandDetails]);

  const photos = useQuery({
    queryKey: ['land-photo-days', id],
    enabled: !!id && !!user?.id,
    staleTime: 5 * 60 * 1000,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await supabase.from('crop_photo_diagnosis').select('created_at').eq('land_id', id!).order('created_at', { ascending: false }).limit(20);
      if (error) throw error;
      return (data ?? []).map((r) => indiaDay(new Date(r.created_at as string).getTime()));
    },
  });

  const handleDelete = async () => {
    if (!id) return;
    try {
      await landsApi.deleteLand(id);
      toast({ title: t('lands.details.delete.success_title'), description: t('lands.details.delete.success_message') });
      navigate('/app/lands');
    } catch (error) {
      console.error('Error deleting land:', error);
      toast({ title: t('lands.details.delete.error_title'), description: t('lands.details.delete.error_message'), variant: 'destructive' });
    }
  };

  const today = indiaDay(Date.now());
  const hasCrop = sky.cropActive;
  const sowing = hasCrop ? sky.stage.sowingDate?.slice(0, 10) ?? null : null;
  const tasks = allTasks as TaskLite[];
  const plan = schedule as { expected_harvest_date?: string | null; transplant_date?: string | null; crop_variety?: string | null; crop_name?: string | null } | null;
  const model = useMemo(() => {
    if (!land) return null;
    const harvest = hasCrop ? harvestDateOf(plan?.expected_harvest_date, tasks, sowing) : null;
    const previous = previousCropOf(land, sowing, today);
    const work = jobOf(tasks, today);
    return {
      harvest, previous, work,
      year: buildFieldYear({ today, sowing, harvest, previousHarvest: previous?.harvested ?? null }),
      diary: buildDiary({ today, hasCrop, sowing, transplant: plan?.transplant_date ?? null, harvest, previous, tasks, next: work.next,
        satellite: sky.latest?.date ?? null, photos: photos.data ?? [], added: land.created_at }),
    };
  }, [land, hasCrop, plan?.expected_harvest_date, plan?.transplant_date, tasks, sowing, today, sky.latest?.date, photos.data]);

  const verdict = skyVerdict(sky);
  const verdictWords = useVerdictWords(sky, verdict);
  const ring = useMemo(() => ringFromBoundary(land?.boundary_polygon_old), [land]);

  if (loading) return <LandDetailsSkeleton />;
  if (!land || !model) {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
        <p className="lf-lab font-normal text-muted-foreground">{t('lands.details.not_found')}</p>
        <button type="button" onClick={() => navigate('/app/lands')} className="lf-lab rounded-full bg-primary px-6 text-primary-foreground" style={{ minHeight: 'var(--lf-tap)' }}>{t('lands.details.back_to_lands')}</button>
      </div>
    );
  }

  const long = (d: string) => formatSkyDay(d, lang, 'long') + (d.slice(0, 4) !== today.slice(0, 4) && d < today ? ` ${d.slice(0, 4)}` : '');
  const cropText = land.current_crop || plan?.crop_name || null;
  const crop = hasCrop && cropText ? cropNameOf(cropText, land.current_crop_id) : null;
  // the variety is stored as "<crop> <variety>"; the crop's own name is already on the page
  const variety = hasCrop ? (plan?.crop_variety ?? '').replace(new RegExp(`^${(plan?.crop_name ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+`, 'i'), '') || null : null;
  const before = model.previous?.name ? cropNameOf(model.previous.name, model.previous.cropId) : null;
  const stage = hasCrop && sky.stage.stageName ? t(stageKey(sky.stage.stageName), sky.stage.stageName) : null;
  const day = hasCrop && sky.stage.das != null ? t('lands.page.day', { das: sky.stage.das }) : null;
  const plantForm = (resolveCrop(land.current_crop, land.current_crop_id)?.metadata as { plant_form?: string } | null | undefined)?.plant_form ?? null;
  const grown = sky.stage.index != null && sky.stage.ladder.length > 1 ? sky.stage.index / (sky.stage.ladder.length - 1) : null;
  const harvestLine = !model.harvest ? null : t(model.harvest < today ? 'lands.page.harvest_was' : 'lands.page.harvest_on', { date: long(model.harvest) });
  const beforeLine = model.previous ? t('lands.page.harvested_on', { date: long(model.previous.harvested) }) : null;

  const diaryWords = (i: DiaryItem): { title: string; sub?: string | null } => {
    switch (i.kind) {
      case 'harvest_due': return { title: t('lands.page.diary.harvest_due', { crop }) };
      case 'task_next': case 'task_done': return { title: i.text ?? '' };
      case 'now': return hasCrop ? { title: [crop, stage].filter(Boolean).join(', '), sub: [day, variety].filter(Boolean).join(' · ') } : { title: t('lands.page.no_crop') };
      case 'photo': return { title: t('lands.page.diary.photo') };
      case 'satellite': return CROP_VERDICTS.includes(verdict) ? { title: verdictWords.title, sub: verdict === 'corner' ? verdictWords.sub : null } : { title: t('lands.page.diary.satellite') };
      case 'transplanted': return { title: t('lands.page.diary.transplanted', { crop }) };
      case 'sown': return { title: `${crop} · ${t(`sky.stage.${startedBy(sky)}`)}`, sub: variety };
      case 'harvested': return { title: before ? t('lands.page.diary.harvested', { crop: before }) : t('lands.page.diary.harvested_unknown') };
      default: return { title: t('lands.page.diary.added') };
    }
  };

  const spoken = [land.name, crop, day, stage, harvestLine, model.work.job ? `${model.work.daysLate > 1 ? t('lands.page.job_late', { date: long(model.work.job.task_date.slice(0, 10)) }) : t(model.work.daysLate ? 'lands.page.job_yesterday' : 'lands.page.job_today')}: ${model.work.job.task_name}` : null,
    hasCrop ? verdictWords.title : t('lands.page.no_crop')].filter(Boolean).join('. ');
  const legend = [
    ...(model.previous ? [{ key: 'before', tone: 'bg-[hsl(var(--tertiary,var(--secondary)))]', title: before ?? t('lands.page.crop_before'), line: beforeLine }] : []),
    ...(crop ? [{ key: 'now', tone: 'bg-primary', title: [crop, variety].filter(Boolean).join(' · '), line: harvestLine }] : []),
  ];
  const spray = env.data?.state?.spray_window;
  const canPhoto = !!session?.farmerId && !!session?.tenantId;

  return (
    <div className="min-h-full bg-background">
      <div className="lf-pagebar flex items-center gap-2" style={{ padding: '10px var(--lf-gut)' }}>
        <BackButton fallback="/app/lands" />
        <LandPick lands={(lands as BarLand[]).length ? (lands as BarLand[]) : [land]} land={{ id: land.id, name: land.name }} onChoose={(next) => { if (next !== id) navigate(`/app/lands/${next}`, { replace: true }); }} />
      </div>

      <div className="flex flex-col gap-3" style={{ padding: '0 var(--lf-gut) 16px' }}>
        <YearRing year={model.year} crop={crop} day={day} stage={stage} plantForm={plantForm} grown={grown}
          onAddCrop={() => navigate(`/app/schedule?landId=${land.id}&new=1`)}
          summary={[crop ?? t('lands.page.no_crop'), day, stage, harvestLine, before && `${before} ${beforeLine}`].filter(Boolean).join('. ')} />
        {legend.length > 0 && (
          <ul className={`grid gap-2 ${legend.length > 1 ? 'grid-cols-2' : ''}`}>
            {legend.map((l) => <li key={l.key} className="flex min-w-0 items-start gap-2"><i aria-hidden className={`mt-1 h-3.5 w-3.5 shrink-0 rounded-[5px] ${l.tone}`} /><span className="min-w-0"><span className="lf-fs-cap block font-bold leading-snug text-foreground" style={{ overflowWrap: 'anywhere' }}>{l.title}</span>{l.line && <span className="block text-[12px] leading-snug text-muted-foreground">{l.line}</span>}</span></li>)}
          </ul>
        )}

        {hasSchedule && !tasksLoading && <TodayJob landId={land.id} job={model.work.job} daysLate={model.work.daysLate} next={model.work.next} overdue={model.year.crop?.late ? harvestLine : null} onChanged={refetch} />}
        {!sky.loading && <FieldTiles sky={sky} landId={land.id} />}
        {!!env.data?.active_episodes?.length && <RiskEpisodeChips landId={land.id} episodes={env.data.active_episodes} />}
        {Array.isArray(spray) && spray.length > 0 && <SprayWindowStrip window={spray} score={env.data?.state?.spray_score} />}

        <div className="flex items-center gap-2" data-guide="land-actions">
          {canPhoto && <button type="button" onClick={() => setCamera(true)} className="flex min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-3 lf-lab font-bold text-primary-foreground" style={{ minHeight: 'var(--lf-tap)' }}><Camera size={21} aria-hidden className="shrink-0" />{t('sky.ask.cta')}</button>}
          <button type="button" onClick={() => (isSpeaking ? stop() : void speak(spoken, lang))} aria-pressed={isSpeaking} aria-label={t(isSpeaking ? 'living.stop' : 'living.listen')} className="lf-round bg-primary/10 text-primary">{isSpeaking ? <VolumeX size={22} aria-hidden /> : <Volume2 size={22} aria-hidden />}</button>
        </div>

        <div className="py-2"><FieldDiary diary={model.diary} landId={land.id} words={diaryWords} /></div>

        <FieldIdentity land={land} ring={ring} sky={sky} place={joinPlace({ village: land.village, taluka: land.taluka || undefined, district: land.taluka ? undefined : land.district }, ['village', 'taluka', 'district']) || null}
          farmerId={session?.farmerId} tenantId={session?.tenantId} onEdit={() => navigate(`/app/lands/${land.id}/edit`)} />
        <IrrigationSystemCard landId={land.id} />

        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <button type="button" onClick={() => navigate(`/app/lands/${land.id}/edit`)} className="flex items-center gap-2 lf-lab font-bold text-primary" style={{ minHeight: 'var(--lf-tap)' }}><Pencil size={18} aria-hidden />{t('lands.page.edit')}</button>
          <button type="button" onClick={() => setShowDeleteDialog(true)} className="flex items-center gap-2 lf-cap font-semibold text-muted-foreground" style={{ minHeight: 'var(--lf-tap)' }}><Trash2 size={17} aria-hidden />{t('lands.page.remove')}</button>
        </div>
      </div>

      {canPhoto && <CropPhotoCapture isOpen={camera} onClose={() => { setCamera(false); void photos.refetch(); }} purpose="land_card" farmerId={session!.farmerId!} tenantId={session!.tenantId!} landId={land.id} />}

      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="mb-1 grid h-12 w-12 place-items-center rounded-2xl bg-destructive/10"><AlertTriangle className="h-6 w-6 text-destructive" aria-hidden="true" /></div>
            <AlertDialogTitle>{t('lands.details.delete.dialog_title')}</AlertDialogTitle>
            <AlertDialogDescription className="text-base">{t('lands.details.delete.dialog_description', { name: land.name })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col sm:flex-row gap-2">
            <AlertDialogCancel>{t('lands.details.delete.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive bg-none text-destructive-foreground hover:bg-destructive/90">{t('lands.details.delete.confirm')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
