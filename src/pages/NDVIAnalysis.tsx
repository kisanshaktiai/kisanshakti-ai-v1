import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { Camera, CloudOff, Droplets, Leaf, MoveHorizontal, Volume2, VolumeX, Waves, type LucideIcon } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { landsApi } from '@/services/landsApi';
import { formatSkyDay, useFieldSky, type LayerFrame } from '@/hooks/useFieldSky';
import { useSignedSatelliteImage } from '@/hooks/useSignedSatelliteImage';
import { useSatelliteLayerConfig } from '@/hooks/useSatelliteLayerConfig';
import { useGreenPicture } from '@/lib/greenPicture';
import { dayDiff } from '@/lib/stageLane';
import { GREEN_PICTURE_STOPS, NDVI_COLOR_STOPS, colourRampCss } from '@/lib/ndviScience';
import { FieldHero, type FieldPicture } from '@/components/land/sky/FieldHero';
import { NeighbourTile, SideSureTile, SidesTile, SureBars, VerdictRow, VisitsCard, WaterRow, useVerdictWords, useWaterWords } from '@/components/land/sky/SkyCards';
import { SeasonRoad } from '@/components/land/sky/SeasonRoad';
import { DetailsCard } from '@/components/land/sky/DetailsCard';
import { LandPick } from '@/components/land/sky/LandPick';
import { greenChange, isTooSmall, skyVerdict, weakSide } from '@/components/land/sky/skyVerdict';
import { CropPhotoCapture } from '@/components/Photo/CropPhotoCapture';
import { BackButton } from '@/living/BackButton';
import { ringFromBoundary } from '@/living/fieldGeometry';
import { rememberChosenLand, readChosenLand } from '@/living/useChosenLand';
import '@/living/living.css';
import { useAuthStore } from '@/stores/authStore';
import { useTenant } from '@/contexts/TenantContext';
import { useToast } from '@/hooks/use-toast';
import { useTextToSpeech } from '@/hooks/useTextToSpeech';

interface LandRow { id: string; name: string; area_acres: number; current_crop?: string; current_crop_id?: string | null; stage_uuid?: string | null; boundary_polygon_old?: unknown; last_ndvi_value?: number; last_ndvi_calculation?: string | null }
// Every satellite query the screen is built from (see useFieldSky); the refresh button reloads all of them.
const SKY_QUERY_KEYS = ['ndvi-analysis', 'field-sky-intel', 'field-sky-radar', 'field-sky-schedule', 'land-weather-state'];
type Mode = 'green' | 'moist' | 'standing' | 'compare';
/** the pipeline's layer_code behind each water picture (satellite_layer_config) */
const WATER_LAYER = { moist: 'canopy_moisture_signal', standing: 'surface_water_trace' } as const;
/** how many older days are offered beside the newest one, so the row never needs a sideways scroll */
const OLDER_DAYS = 6;

/** The picture of a pass's greenness: the NDVI picture (one colour scale for every day); the zone picture only for a pass stored without it. */
const greenFrame = (f: LayerFrame | null) => (f ? { path: f.ndviPicture?.path ?? f.path, bounds: f.ndviPicture?.bounds ?? f.bounds, kind: f.ndviPicture || f.kind === 'gradient' ? ('gradient' as const) : ('zones' as const), date: f.date } : null);

/**
 * "My field from the sky", one page: the field from above, what it means in one line, water, the crop beside its
 * neighbours, the four sides, the season and the satellite's visits. Values are read from governed sources (see
 * useFieldSky); this page holds no agronomic thresholds and gives no recommendation — it points to the field and to the
 * phone's camera.
 */
export default function NDVIAnalysis() {
  const { t, i18n } = useTranslation(); const { id: urlLandId } = useParams<{ id?: string }>();
  const { session } = useAuthStore(); const { tenant } = useTenant(); const { toast } = useToast(); const { speak, isSpeaking, stop } = useTextToSpeech(); const queryClient = useQueryClient();
  const [selectedLandId, setSelectedLandId] = useState<string | null>(urlLandId || null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [mode, setMode] = useState<Mode>('green');
  const [olderDate, setOlderDate] = useState<string | null>(null);
  const [camera, setCamera] = useState(false);

  const tenantId = session?.tenantId ?? tenant?.id;
  const { data: lands = [], isLoading: landsLoading, refetch: refetchLands } = useQuery({ queryKey: ['lands', session?.farmerId, tenantId], queryFn: async () => ((await landsApi.fetchLands()) || []) as LandRow[], enabled: !!session?.farmerId && !!tenantId });
  // Every land has its own context: open on the land the farmer last chose anywhere in the app, and remember a choice made here.
  useEffect(() => { if (!selectedLandId && lands.length) { const chosen = readChosenLand(); setSelectedLandId((lands.find(l => l.id === chosen) ?? lands.find(l => l.last_ndvi_value != null || !!l.last_ndvi_calculation) ?? lands[0]).id); } }, [lands, selectedLandId]);
  useEffect(() => { if (selectedLandId) rememberChosenLand(selectedLandId); }, [selectedLandId]);
  useEffect(() => { setMode('green'); setOlderDate(null); }, [selectedLandId]);
  const land = lands.find(l => l.id === selectedLandId) || null;
  const ring = useMemo(() => ringFromBoundary(land?.boundary_polygon_old), [land]);

  const sky = useFieldSky(selectedLandId, reloadKey);
  const verdict = skyVerdict(sky);
  const words = useVerdictWords(sky, verdict);
  const water = useWaterWords(sky);
  const side = weakSide(sky);
  const unsure = isTooSmall(sky);
  // the flag stands for what the picture shows: in the moisture picture only a side that is less moist
  const flag = !side ? null : mode === 'moist' ? (sky.zone.water.level !== 'none' ? sky.zone.water.quarter : null) : mode === 'standing' ? null : side.quarter;

  // the pictures: the newest day of the chosen kind, and in compare mode an older day of the same crop
  const greens = useMemo(() => sky.layerFrames.vigour.map(greenFrame), [sky.layerFrames.vigour]);
  const olderFrames = useMemo(() => {
    const all = greens.slice(1).filter((f) => f?.kind === 'gradient');
    const own = sky.stage.sowingDate ? all.filter((f) => f!.date.slice(0, 10) >= sky.stage.sowingDate!.slice(0, 10)) : all;
    return (own.length ? own : all).slice(0, OLDER_DAYS);
  }, [greens, sky.stage.sowingDate]);
  const waterFrame = mode === 'moist' ? sky.layerFrames.moisture[0] ?? null : mode === 'standing' ? sky.layerFrames.standing[0] ?? null : null;
  const newest = greens[0] ?? null;
  const older = mode === 'compare' ? olderFrames.find((f) => f!.date === olderDate) ?? olderFrames[olderFrames.length - 1] ?? null : null;
  const sign = [session?.farmerId, tenantId, selectedLandId ?? undefined] as const;
  const nowImg = useSignedSatelliteImage((waterFrame ?? newest)?.path ?? null, ...sign);
  const olderImg = useSignedSatelliteImage(older?.path ?? null, ...sign);
  const nowGreen = useGreenPicture(waterFrame ? null : nowImg.url, newest?.kind ?? 'gradient');
  const olderGreen = useGreenPicture(olderImg.url, 'gradient');
  const shown = waterFrame ?? newest;
  const picture: FieldPicture | null = useMemo(() => (shown ? { url: waterFrame ? nowImg.url : nowGreen.url, bounds: shown.bounds, date: shown.date } : null), [shown, waterFrame, nowImg.url, nowGreen.url]);
  const olderPicture: FieldPicture | null = useMemo(() => (older ? { url: olderGreen.url, bounds: older.bounds, date: older.date } : null), [older, olderGreen.url]);

  const ramps = useSatelliteLayerConfig().data;
  const key = waterFrame
    ? { css: colourRampCss(ramps?.[WATER_LAYER[mode as 'moist' | 'standing']]?.stops ?? []), low: t(mode === 'moist' ? 'sky.legend.dry' : 'sky.legend.none'), high: t(mode === 'moist' ? 'sky.legend.moist' : 'sky.legend.water') }
    : { css: colourRampCss(nowGreen.green ? GREEN_PICTURE_STOPS : NDVI_COLOR_STOPS), low: t('sky.scale.less'), high: t('sky.scale.more') };

  const modes = ([
    { code: 'green', icon: Leaf, label: t('sky.mode.green'), on: true },
    { code: 'moist', icon: Droplets, label: t('sky.mode.moist'), on: sky.layerFrames.moisture.length > 0 },
    { code: 'standing', icon: Waves, label: t('sky.layer.standing'), on: sky.layerFrames.standing.length > 0 },
    { code: 'compare', icon: MoveHorizontal, label: t('sky.mode.compare'), on: olderFrames.length > 0 },
  ] as Array<{ code: Mode; icon: LucideIcon; label: string; on: boolean }>).filter((m) => m.on);

  const compared = (() => {
    if (!older || !newest) return null;
    if (sky.stage.sowingDate && older.date.slice(0, 10) < sky.stage.sowingDate.slice(0, 10)) return t('sky.change.before_sowing');
    const on = (d: string) => sky.history.find((h) => h.date.slice(0, 10) === d.slice(0, 10));
    const change = greenChange(on(older.date), on(newest.date));
    return change ? t(`sky.change.${change}`, { days: dayDiff(newest.date, older.date) ?? 0 }) : null;
  })();

  const onRefresh = async () => { setIsRefreshing(true); setReloadKey(k => k + 1); await Promise.all([refetchLands(), ...SKY_QUERY_KEYS.map(k => queryClient.invalidateQueries({ queryKey: [k] }))]); toast({ title: t('ndvi.refresh.data_refreshed', 'Data refreshed') }); setIsRefreshing(false); };
  const spoken = [words.title, words.sub, sky.cropActive ? water.title : null, sky.cropActive ? water.sub : null, sky.cropActive && !unsure ? `${t('sky.beside.title')}: ${t(`sky.beside.${sky.neighbours.state}`)}` : null].filter(Boolean).join('. ');

  const canPhoto = !!selectedLandId && !!session?.farmerId && !!tenantId;
  const actions = canPhoto && (
    <div className="flex items-center gap-2" data-guide="sky-actions">
      <button type="button" onClick={() => setCamera(true)} className="flex min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-3 lf-lab font-bold text-primary-foreground" style={{ minHeight: 'var(--lf-tap)' }}>
        <Camera size={21} aria-hidden className="shrink-0" /><span className="min-w-0">{t(verdict === 'corner' ? 'sky.ask.corner' : 'sky.ask.cta')}</span>
      </button>
      <button type="button" onClick={() => (isSpeaking ? stop() : speak(spoken))} aria-pressed={isSpeaking} aria-label={t('sky.read_aloud')} className="lf-round bg-primary/10 text-primary">{isSpeaking ? <VolumeX size={22} aria-hidden /> : <Volume2 size={22} aria-hidden />}</button>
    </div>
  );
  // when the farmer has to go and look, the camera comes straight after the reason; otherwise after the season
  const askFirst = ['corner', 'below', 'behind', 'slower', 'too_small'].includes(verdict);
  const crop = sky.cropActive;
  const compareSides = crop && !unsure && sky.stage.state !== 'before_sowing';

  return (
    <div className="min-h-full bg-background">
      <div className="lf-pagebar flex items-center gap-2" style={{ padding: '10px var(--lf-gut)' }}>
        <BackButton fallback="/app" />
        {landsLoading ? <Skeleton className="flex-1 rounded-full" style={{ height: 'var(--lf-tap)' }} /> : <LandPick lands={lands} land={land} onChoose={setSelectedLandId} />}
      </div>

      {sky.loading || landsLoading ? (
        <div aria-busy="true">
          <Skeleton className="w-full rounded-none" style={{ height: 'clamp(196px, 64vw, 300px)' }} />
          <div className="flex flex-col gap-3" style={{ padding: '14px var(--lf-gut)' }}><Skeleton className="h-12 rounded-full" /><Skeleton className="h-14 rounded-[var(--lf-r)]" /><Skeleton className="h-24 rounded-[var(--lf-r)]" /></div>
        </div>
      ) : sky.error ? (
        <div className="flex flex-col items-center gap-3 text-center" style={{ padding: '48px var(--lf-gut)' }}>
          <CloudOff size={34} aria-hidden className="text-destructive" /><p className="lf-lab text-foreground">{t('ndvi.error.load_failed')}</p>
          <button type="button" onClick={onRefresh} className="rounded-full bg-primary px-6 lf-lab font-bold text-primary-foreground" style={{ minHeight: 'var(--lf-tap)' }}>{t('ndvi.error.retry')}</button>
        </div>
      ) : land && (<>
        {ring && <FieldHero key={selectedLandId ?? 'none'} ring={ring} picture={picture} older={olderPicture} weak={flag} unsure={unsure} />}

        <div className="flex flex-col gap-3" style={{ padding: '10px var(--lf-gut) 16px' }}>
          {picture && ring && key.css && (
            <div className="flex items-center gap-2 lf-cap text-muted-foreground"><span>{key.low}</span><span className="h-2.5 min-w-0 flex-1 rounded-full border border-border" style={{ backgroundImage: key.css }} aria-hidden /><span>{key.high}</span></div>
          )}
          {ring && modes.length > 1 && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('sky.title')}>
              {modes.map((m) => { const Icon = m.icon; const on = m.code === mode; return (
                <button key={m.code} type="button" onClick={() => setMode(m.code)} aria-pressed={on}
                  className={`flex min-w-fit flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full border px-2 lf-fs-cap font-bold ${on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground'}`} style={{ minHeight: 46 }}>
                  <Icon size={16} aria-hidden className="shrink-0" />{m.label}
                </button>); })}
            </div>
          )}
          {older && (
            <section className="rounded-[var(--lf-r)] border border-border bg-card p-3">
              {compared && <p className="lf-lab font-bold text-foreground">{compared}</p>}
              <p className="lf-cap text-muted-foreground">{t('sky.change.how')}</p>
              {olderFrames.length > 1 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {olderFrames.map((f) => { const on = f!.date === older.date; return (
                    <button key={f!.date} type="button" aria-pressed={on} onClick={() => setOlderDate(f!.date)} className={`rounded-full border px-3 lf-fs-cap font-bold ${on ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-card text-foreground'}`} style={{ minHeight: 44 }}>{formatSkyDay(f!.date, i18n.language)}</button>); })}
                </div>
              )}
            </section>
          )}

          <VerdictRow verdict={verdict} {...words} />
          {verdict === 'too_small' && (
            <section className="flex items-center gap-3 rounded-[var(--lf-r)] border border-border bg-card p-3"><SureBars level={1} big /><span className="min-w-0"><span className="lf-lab block font-bold text-foreground">{t('sky.sure.weak')}</span><span className="lf-cap block text-muted-foreground">{t('sky.sure.photo_better')}</span></span></section>
          )}
          {verdict === 'too_small' && actions}
          {crop && <WaterRow sky={sky} />}
          {compareSides && (side
            ? <><div className="grid grid-cols-2 gap-2.5"><SidesTile sky={sky} /><SideSureTile repeated={side.repeated} /></div>{askFirst && actions}<NeighbourTile sky={sky} wide /></>
            : <><div className="grid grid-cols-2 gap-2.5"><NeighbourTile sky={sky} /><SidesTile sky={sky} /></div>{askFirst && actions}</>)}
          <SeasonRoad sky={sky} />
          <VisitsCard sky={sky} />
          {!(askFirst && (compareSides || verdict === 'too_small')) && actions}
          <DetailsCard sky={sky} onRefresh={onRefresh} refreshing={isRefreshing} />
        </div>
      </>)}
      {canPhoto && <CropPhotoCapture isOpen={camera} onClose={() => setCamera(false)} purpose="land_card" farmerId={session!.farmerId!} tenantId={tenantId!} landId={selectedLandId!} />}
    </div>
  );
}
