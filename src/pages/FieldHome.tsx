import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowRight, CalendarCheck, CloudRain, Droplet, MessageCircleQuestion, Plus, ScanSearch, Tractor, Volume2, VolumeX, Satellite } from 'lucide-react';
import { useLands } from '@/hooks/useLands';
import { useFeatures } from '@/hooks/useFeatures';
import { useWeather } from '@/hooks/useWeather';
import { useFieldSky } from '@/hooks/useFieldSky';
import { useProactiveAlerts, isLiveAlert } from '@/hooks/useProactiveAlerts';
import { alertSourceText, useTranslatedTexts, FARM_ADVICE_TEXT } from '@/hooks/useAlertText';
import { useCropNames } from '@/hooks/useCropNames';
import { useSpeech } from '@/hooks/useSpeech';
import { useMinuteTick } from '@/hooks/useMinuteTick';
import { FieldScene, type FieldPin } from '@/living/FieldScene';
import { BLOCK_MIN_DEPTH, normaliseRing, pictureOnBlock, ringFromBoundary, sunProgress } from '@/living/fieldGeometry';
import { NDVI_GRADIENT_CSS } from '@/lib/ndviScience';
import { useSignedSatelliteImage } from '@/hooks/useSignedSatelliteImage';
import { useAuthStore } from '@/stores/authStore';
import { useTenant } from '@/contexts/TenantContext';
import { chooseBrief, topAlert, type BriefTone } from '@/living/fieldBrief';
import { fieldLook } from '@/living/fieldLook';
import { resolveCrop } from '@/lib/cropNames';
import { useTodayTasks } from '@/living/useTodayTasks';
import { LandBar } from '@/living/LandBar';
import { useChosenLand } from '@/living/useChosenLand';
import { useFarmServicesFlag } from '@/hooks/useFarmServicesFlag';
import { useFarmServicesStore } from '@/stores/farmServicesStore';
import { FarmServicesHomeBlock } from '@/components/home/FarmServicesHomeBlock';
import { FARM_SERVICES_ROUTES } from '@/lib/farmServicesRoutes';
import { cloudCover } from '@/living/sunLook';
import '@/living/living.css';

interface HomeLand {
  id: string; name?: string | null; is_active?: boolean | null; boundary_polygon_old?: unknown;
  current_crop?: string | null; current_crop_id?: string | null;
}

const TONE_CLASS: Record<BriefTone, string> = {
  do: 'bg-primary text-primary-foreground', warn: 'bg-warning/15 text-warning', stop: 'bg-destructive/10 text-destructive',
  ok: 'bg-success/15 text-success', idle: 'bg-foreground/5 text-muted-foreground',
};

/**
 * Field home: the selected land drawn from its own boundary, with the sky,
 * crop stage and water state the app already holds, and one sentence.
 *
 * Data (all through hooks that already exist):
 *   lands                     useLands        -> lands-api edge function (lands row, boundary_polygon_old)
 *   temperature, rain, sun    useWeather      -> weather_current / forecast
 *   stage, crop on field,
 *   irrigation flag           useFieldSky     -> lands stage cache, crop_stage_master, weather edge function (land_weather_state)
 *   alerts                    useProactiveAlerts -> proactive_alerts
 *   today's tasks             useTodayTasks   -> schedules-api (crop_schedules, schedule_tasks)
 */
export default function FieldHome() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || 'en';
  const navigate = useNavigate();
  const cropNameOf = useCropNames();
  const { session } = useAuthStore();
  const { tenant } = useTenant();
  const now = useMinuteTick();

  const { lands: rawLands, isLoading: landsLoading, isError: landsError } = useLands();
  const lands = rawLands as HomeLand[];
  const { land, choose } = useChosenLand(lands);

  const { currentWeather, forecast, hourlyForecast, loading: weatherLoading } = useWeather(undefined, land?.id);
  const sky = useFieldSky(land?.id ?? null);
  const { alerts: allAlerts, loading: alertsLoading } = useProactiveAlerts({ skipRealtime: true });
  const { tasks, isLoading: tasksLoading, isError: tasksError } = useTodayTasks(land?.id);
  const { speak, stop, isSpeaking, isLoading: speechLoading } = useSpeech();

  const alerts = useMemo(() => allAlerts.filter((a) => a.land_id === land?.id && isLiveAlert(a)), [allAlerts, land?.id]);
  const lead = topAlert(alerts);
  const leadSource = lead ? alertSourceText(lead, 'title', lang) : null;
  const { tr } = useTranslatedTexts(leadSource?.needsTranslation ? [leadSource.text] : [], lang, FARM_ADVICE_TEXT);

  const ring = useMemo(() => {
    const raw = ringFromBoundary(land?.boundary_polygon_old);
    return raw ? normaliseRing(raw, BLOCK_MIN_DEPTH) : null;
  }, [land?.boundary_polygon_old]);

  const stageProgress = sky.cropActive && sky.stage.index != null && sky.stage.ladder.length > 1
    ? sky.stage.index / (sky.stage.ladder.length - 1)
    : null;
  const irrigationNeeded = sky.cropActive ? sky.water.irrigationNeeded : null;

  // Rain chance: the same rule the old home used (highest chance in the next 6 hours, else today's).
  const rainChance = (() => {
    const next6 = (hourlyForecast ?? []).slice(0, 6) as Array<{ pop?: number }>;
    if (next6.length) return Math.round(Math.max(...next6.map((h) => Number(h?.pop ?? 0))) * 100);
    const pop = (forecast as Array<{ pop?: number }> | undefined)?.[0]?.pop;
    return pop != null ? Math.round(Number(pop) * 100) : null;
  })();
  const sunAt = sunProgress(now.getTime(), currentWeather?.sunrise, currentWeather?.sunset);
  // Night is said only when the sun times are known and now is outside them.
  const night = sunAt == null && currentWeather?.sunrise != null && currentWeather?.sunset != null;
  // Before mid-morning the sun is drawn on the left, where the temperature normally sits; the reading moves right until it has passed.
  const readingRight = sunAt != null && sunAt < 0.42;
  const weatherMain = String(currentWeather?.main ?? '');
  const raining = /rain|drizzle|thunder/i.test(weatherMain);
  const cloudy = raining || Number(currentWeather?.clouds ?? 0) >= 40;

  const brief = chooseBrief({
    hasLand: !!land,
    loading: landsLoading || alertsLoading || tasksLoading || sky.loading,
    failed: landsError || tasksError || !!sky.error,
    alerts, tasks, cropActive: sky.cropActive, irrigationNeeded,
  });
  const briefText = (() => {
    if (brief.kind === 'alert') return leadSource ? (leadSource.needsTranslation ? tr(leadSource.text) : leadSource.text) : '';
    if (brief.kind === 'task') return brief.more > 0 ? t('living.brief.task_today_more', { task: brief.taskName, count: brief.more }) : t('living.brief.task_today', { task: brief.taskName });
    return t(`living.brief.${brief.key}`);
  })();

  // Places the satellite pipeline says to look at stand on that quarter of the field and open the satellite page.
  const located: FieldPin[] = [];
  if (sky.cropActive && sky.zone.level !== 'none' && sky.zone.quarter) located.push({ key: 'zone', icon: ScanSearch, tone: sky.zone.level === 'check' ? 'stop' : 'warn', label: t('living.scene.check_here'), at: sky.zone.quarter, onSelect: () => navigate(land ? `/app/lands/${land.id}/ndvi` : '/app/ndvi') });
  if (sky.cropActive && sky.zone.water.level !== 'none' && sky.zone.water.quarter && sky.zone.water.quarter !== sky.zone.quarter) located.push({ key: 'zone-water', icon: Droplet, tone: 'warn', label: t('living.scene.dry_here'), at: sky.zone.water.quarter, onSelect: () => navigate(land ? `/app/lands/${land.id}/ndvi` : '/app/ndvi') });
  // Today's tasks and the alerts have no place in the field. They stand on it only when the satellite marks no place:
  // a marked place owns the field (so nothing seems to point at the wrong spot), and the counts move to the card below.
  const counts: FieldPin[] = [];
  if (tasks.length) counts.push({ key: 'tasks', icon: CalendarCheck, tone: 'do', label: t('living.pins.tasks', { count: tasks.length }), onSelect: () => navigate('/app/schedule') });
  if (alerts.length) counts.push({ key: 'alerts', icon: AlertTriangle, tone: brief.kind === 'alert' && brief.tone === 'stop' ? 'stop' : 'warn', label: t('living.pins.alerts', { count: alerts.length }), onSelect: () => navigate('/app/proactive-alerts') });
  const countsInCard = located.length > 0;
  const pins: FieldPin[] = countsInCard ? located : counts;
  // The block's colours from the newest clear satellite reading, and the plant drawn the way this crop is built.
  const look = useMemo(() => fieldLook(sky), [sky]);
  // Where inside the field: the satellite's own NDVI picture of the newest pass (ndvi_data.image_url), in the pipeline's
  // NDVI colours, laid on the block. Only on a fresh reading the pipeline graded (low, medium or high), and only for the pass the
  // verdict itself was read from. Without it the block keeps the single colour from `look`.
  const passFrame = look ? (sky.layerFrames.vigour[0] ?? null) : null;
  const passPicture = passFrame?.ndviPicture?.bounds && String(passFrame.date).slice(0, 10) === String(sky.stage.reading?.date ?? '').slice(0, 10) ? passFrame.ndviPicture : null;
  const passImage = useSignedSatelliteImage(passPicture?.path ?? null, session?.farmerId, session?.tenantId ?? tenant?.id, land?.id);
  const picture = useMemo(() => {
    const raw = ringFromBoundary(land?.boundary_polygon_old);
    return raw && passPicture?.bounds && passImage.url ? { url: passImage.url, transform: pictureOnBlock(raw, passPicture.bounds, BLOCK_MIN_DEPTH) } : null;
  }, [land?.boundary_polygon_old, passPicture, passImage.url]);
  // The key to the field's colours sits in its own strip under the field, not as a pin, so it never covers a pin.
  // It names the colour scale whenever the block is coloured, adds "approximate" on a reading the pipeline graded low,
  // and on a field too small for the satellite says that instead. It opens the satellite page.
  const evidence = String(sky.sky.evidence ?? '').toLowerCase();
  const tooSmall = sky.cropActive && sky.state === 'stage_unverified' && evidence === 'insufficient';
  const satellitePage = land ? `/app/lands/${land.id}/ndvi` : '/app/ndvi';
  const plantForm = (resolveCrop(land?.current_crop, land?.current_crop_id)?.metadata as { plant_form?: string } | null | undefined)?.plant_form ?? null;

  const farmServicesOn = useFarmServicesFlag();
  const { features } = useFeatures();
  // Ask about this field: opens the chat on the chosen land. With `question`, that question is sent on arrival.
  const askAboutLand = (question?: string) => {
    const chat = features.find((f) => f.path === '/app/chat');
    if (chat && (chat.locked || !chat.enabled)) { navigate('/app/subscription'); return; }
    const query = new URLSearchParams();
    if (land) query.set('landId', land.id);
    if (question) query.set('voiceAsk', question);
    navigate(`/app/chat${query.toString() ? `?${query.toString()}` : ''}`);
  };
  // the ready question that fits what the field shows now: only the water question, and only when the field is short of water
  const starter = land && sky.cropActive && irrigationNeeded === true ? t('chat.landStarters.water') : null;
  const offersWaiting = useFarmServicesStore((st) => st.nearby?.requests?.offers_waiting ?? 0);

  const cropLabel = land?.current_crop ? cropNameOf(land.current_crop, land.current_crop_id) : null;
  const landLabel = land ? [land.name || t('home.unnamed_land'), cropLabel].filter(Boolean).join(' · ') : t('living.brief.no_land');
  const briefAction = brief.kind === 'alert' ? '/app/proactive-alerts' : brief.kind === 'task' ? '/app/schedule' : brief.kind === 'key' && brief.key === 'no_land' ? '/app/lands/add' : null;

  return (
    <>
    <div className="lf-home">
      <LandBar lands={lands} land={land} onChoose={choose} />

      <div className={`lf-scene ${night ? 'lf-scene-night' : ''} ${look || tooSmall ? 'lf-scene-keyed' : ''}`} data-guide="field">
        <button type="button" className="lf-now" data-tour="weather" data-guide="weather" style={readingRight ? { insetInlineStart: 'auto', left: 'auto', right: 'var(--lf-gut)', textAlign: 'right' } : undefined} onClick={() => navigate('/app/weather')} aria-label={t('home.weather')}>
          {currentWeather?.temp != null
            ? <div className="lf-stat">{Math.round(Number(currentWeather.temp))}°</div>
            : <div className="lf-stat text-muted-foreground">{weatherLoading ? '…' : '–'}</div>}
          {rainChance != null && (
            <div className="lf-lab lf-hide-short flex items-center gap-1 text-info"><CloudRain size={16} aria-hidden />{t('living.scene.rain', { percent: rainChance })}</div>
          )}
        </button>
        <FieldScene
          ring={ring}
          stageProgress={stageProgress}
          irrigationNeeded={irrigationNeeded}
          sun={sunAt}
          night={night}
          cloudy={cloudy}
          cloudCover={cloudCover(currentWeather?.clouds, raining)}
          mirrorSky={readingRight}
          raining={raining}
          pins={pins}
          stageLabel={sky.cropActive && sky.stage.das != null ? t('living.scene.day', { day: sky.stage.das }) : null}
          waterLabel={irrigationNeeded == null ? null : t(irrigationNeeded ? 'living.scene.water_low' : 'living.scene.water_ok')}
          ariaLabel={t('living.scene.label', { land: landLabel })}
          plantForm={sky.cropActive ? plantForm : null}
          look={look}
          picture={picture}
          keyed={!!look || tooSmall}
          onFieldSelect={land ? () => navigate(land ? `/app/lands/${land.id}/ndvi` : '/app/ndvi') : undefined}
          fieldSelectLabel={t('living.scene.open_satellite')}
        />
        {(look || tooSmall) && (
          <button type="button" className="lf-scene-key" onClick={() => navigate(satellitePage)}>
            {look ? (
              <>
                <span className="lf-pill lf-pill-sm border border-border bg-card text-foreground" style={{ minWidth: 0 }}>
                  <span aria-hidden className="lf-key-bar" style={{ background: NDVI_GRADIENT_CSS }} />
                  <span className="truncate">{t('living.scene.ndvi_scale')}</span>
                </span>
                {evidence === 'low' && <span className="lf-pill lf-pill-sm shrink-0 border border-border bg-card text-muted-foreground">{t('living.scene.approx')}</span>}
              </>
            ) : (
              <span className="lf-pill lf-pill-sm border border-border bg-card text-foreground" style={{ minWidth: 0 }}>
                <Satellite size={14} aria-hidden className="shrink-0" /><span className="truncate">{t('living.scene.too_small')}</span>
              </span>
            )}
          </button>
        )}
      </div>

      <div className="lf-brief" data-guide="advice">
        {/* the companion line carries the way into the chat for this land and the read-aloud button, so the sentence gets the full width */}
        <div className="flex items-center justify-between gap-2" style={{ marginBottom: 6 }}>
          <div className="lf-who min-w-0" style={{ marginBottom: 0 }}><span className="lf-spark" aria-hidden /><span className="truncate">{t('living.brief.who')}</span></div>
          <div className="flex shrink-0 items-center gap-2">
            {land && (
              <button type="button" onClick={() => askAboutLand()} aria-label={t('living.brief.ask', { land: land.name || t('home.unnamed_land') })}
                className="lf-cap inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 font-bold text-primary">
                <MessageCircleQuestion size={16} aria-hidden />{t('living.brief.ask_short')}
              </button>
            )}
            {briefText && brief.kind !== 'key' && (
              <button type="button" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground" aria-pressed={isSpeaking} aria-label={t(isSpeaking ? 'living.stop' : 'living.listen')} disabled={speechLoading}
                onClick={() => (isSpeaking ? stop() : speak(briefText, lang))}>
                {isSpeaking ? <VolumeX size={20} aria-hidden /> : <Volume2 size={20} aria-hidden />}
              </button>
            )}
          </div>
        </div>
        <p>{briefText}</p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {briefAction && (
            <button type="button" className={`lf-pill ${TONE_CLASS[brief.tone]}`} onClick={() => navigate(briefAction)}>
              {brief.kind === 'key' ? <Plus size={16} aria-hidden /> : <ArrowRight size={16} aria-hidden />}
              {t(brief.kind === 'key' ? 'living.add_land' : 'home.view')}
            </button>
          )}
          {/* today's tasks: here only when a marked place owns the field; otherwise their pin on the field opens the same page */}
          {countsInCard && tasks.length > 0 && brief.kind !== 'task' && (
            <button type="button" className="lf-pill lf-hide-short bg-primary/10 text-primary" onClick={() => navigate('/app/schedule')}>
              <CalendarCheck size={16} aria-hidden />{t('living.pins.tasks', { count: tasks.length })}
            </button>
          )}
          {alerts.length > 0 && brief.kind !== 'alert' && (
            <button type="button" className="lf-pill lf-hide-short bg-warning/15 text-warning" onClick={() => navigate('/app/proactive-alerts')}>
              <AlertTriangle size={16} aria-hidden />{t('living.pins.alerts', { count: alerts.length })}
            </button>
          )}
          {/* The field is dry: the same pill now asks the chat this land's water question (the scene already says the soil is dry). */}
          {starter && brief.kind !== 'key' && (
            <button type="button" className="lf-pill lf-hide-short bg-info/10 text-info" onClick={() => askAboutLand(starter)}>
              <Droplet size={16} aria-hidden />{t('chat.starters.irrigation.query')}
            </button>
          )}
          {/* Work done by others (tractor, labour, spraying, plants): one tap from the first screen, with a count when an answer waits. */}
          {farmServicesOn && (
            <button type="button" className="lf-pill border border-border bg-background text-foreground" onClick={() => navigate(FARM_SERVICES_ROUTES.home)}>
              <Tractor size={16} aria-hidden className="text-primary" />
              {t('farmServices.title')}
              {offersWaiting > 0 && <span className="grid h-5 min-w-[20px] place-items-center rounded-full bg-primary px-1 text-xs font-bold text-primary-foreground">{offersWaiting}</span>}
            </button>
          )}
        </div>
      </div>
    </div>
    {/* Below the first screen: the kinds of work with providers near this farmer, and his requests. */}
    {farmServicesOn && (
      <div style={{ padding: '0 var(--lf-gut) 16px' }}>
        <FarmServicesHomeBlock />
      </div>
    )}
    </>
  );
}
