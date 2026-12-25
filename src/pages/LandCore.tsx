import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronRight, CloudRain, Droplets, Moon, Pencil, Satellite, Sprout, Sun, TriangleAlert, Volume2, VolumeX, Wind } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useLands } from '@/hooks/useLands';
import { useWeather } from '@/hooks/useWeather';
import { useFieldSky, stageKey } from '@/hooks/useFieldSky';
import { useSpeech } from '@/hooks/useSpeech';
import { useAuthStore } from '@/stores/authStore';
import { loadSoilState, resolveSoilSources } from '@/services/soil/soilReport';
import { bestReadings } from '@/lib/soilBestReadings';
import { soilVerdictLines } from '@/components/soil/SoilVerdictCard';
import { LandBar, type BarLand } from '@/living/LandBar';
import { useChosenLand } from '@/living/useChosenLand';
import { sunProgress } from '@/living/fieldGeometry';
import { SunDisc } from '@/living/SunDisc';
import { cloudCover } from '@/living/sunLook';
import '@/living/living.css';

type CoreLand = BarLand & { is_active?: boolean | null };
type Tone = 'ok' | 'warn' | 'do' | 'idle';
const TONE: Record<Tone, string> = { ok: 'bg-success/15 text-success', warn: 'bg-warning/15 text-warning', do: 'bg-primary text-primary-foreground', idle: 'bg-foreground/5 text-muted-foreground' };

/**
 * Land: the chosen land read top to bottom like a core sample — sky, crop, water, soil.
 *
 * Data (existing paths only):
 *   sky    useWeather                 -> weather_current / forecast
 *   crop   useFieldSky                -> lands stage cache, crop_stage_master, satellite verdict (sky.state)
 *   water  useFieldSky().water        -> weather edge function (land_weather_state.irrigation_needed)
 *   soil   loadSoilState + bestReadings + soilVerdictLines -> saved soil reports, read against the governed bands
 * Each band opens the existing page that holds the full detail.
 *
 * Above the column, one line says the single thing this field needs today, picked from the same readings
 * the bands show and in this order: water, then the crop verdict, then a nutrient the soil report rates low.
 * Beside each band is one small meter drawn only from values already loaded here (wind and humidity, the
 * crop's place in its own lane of stages, the water shortfall in mm, pH on a 4-10 axis, the N-P-K bands).
 * A value that is not there draws nothing.
 */
export default function LandCore() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || 'en';
  const navigate = useNavigate();
  const session = useAuthStore((s) => s.session);
  const { lands: rawLands, isLoading: landsLoading } = useLands();
  const lands = rawLands as CoreLand[];
  const { land, choose } = useChosenLand(lands);
  const { currentWeather, forecast, hourlyForecast } = useWeather(undefined, land?.id);
  const sky = useFieldSky(land?.id ?? null);
  const { speak, stop, isSpeaking } = useSpeech();

  const soil = useQuery({
    queryKey: ['land-soil-summary', land?.id, session?.farmerId, session?.tenantId],
    enabled: !!land?.id && !!session?.farmerId && !!session?.tenantId,
    queryFn: () => loadSoilState(land!.id, session!.farmerId!, session!.tenantId!),
    retry: 1, staleTime: 60_000,
  });
  const readings = bestReadings(resolveSoilSources(soil.data), soil.data?.ratings);
  const anySoil = [readings.ph, readings.oc, readings.n, readings.p, readings.k].some((x) => x.reading.value !== null);
  const soilLines = anySoil ? soilVerdictLines({ ph: readings.ph.reading, oc: readings.oc.reading, n: readings.n.reading, p: readings.p.reading, k: readings.k.reading }, t, lang) : [];

  const rainChance = (() => {
    const next6 = (hourlyForecast ?? []).slice(0, 6) as Array<{ pop?: number }>;
    if (next6.length) return Math.round(Math.max(...next6.map((h) => Number(h?.pop ?? 0))) * 100);
    const pop = (forecast as Array<{ pop?: number }> | undefined)?.[0]?.pop;
    return pop != null ? Math.round(Number(pop) * 100) : null;
  })();

  const landName = land?.name || t('home.unnamed_land');
  const stageName = sky.stage.stageName ? t(stageKey(sky.stage.stageName), sky.stage.stageName) : null;
  const ladder = sky.stage.ladder;
  const stageAt = sky.cropActive ? sky.stage.index : null;
  const irrigation = sky.cropActive ? sky.water.irrigationNeeded : null;

  // The sky band shows the sun as it looks now (colour for the hour, cloud across it), the moon after dark, the plain sun icon when the sun times are unknown.
  const sunAt = sunProgress(Date.now(), currentWeather?.sunrise, currentWeather?.sunset);
  const skyNight = sunAt == null && currentWeather?.sunrise != null && currentWeather?.sunset != null;
  const skyGraphic = sunAt != null
    ? <svg viewBox="0 0 60 60" width={56} height={56} aria-hidden><SunDisc x={30} y={30} r={13} progress={sunAt} cover={cloudCover(currentWeather?.clouds, /rain|drizzle|thunder/i.test(String(currentWeather?.main ?? '')))} /></svg>
    : skyNight
      ? <Moon size={30} aria-hidden className="text-muted-foreground" style={{ fill: 'hsl(var(--card))' }} />
      : <Sun size={34} aria-hidden className="text-accent" style={{ fill: 'hsl(var(--accent))' }} />;
  const skyText = currentWeather?.temp != null ? `${Math.round(Number(currentWeather.temp))}°` : '–';
  const cropHead = !sky.cropActive ? t('living.brief.no_crop') : stageName ? t('sky.state.stage_line', { das: sky.stage.das ?? '–', stage: stageName }) : sky.stage.das != null ? t('living.scene.day', { day: sky.stage.das }) : t('living.land.stage_unknown');
  const cropLine = sky.loading ? null : t(`sky.state.${sky.state}`, { land: landName });
  const cropTone: Tone = sky.state === 'as_expected' || sky.state === 'above_band' ? 'ok' : sky.state === 'slower' || sky.state === 'something_wrong' ? 'warn' : 'idle';
  const waterHead = irrigation == null ? t('living.land.water_unknown') : t(irrigation ? 'living.scene.water_low' : 'living.scene.water_ok');
  // Sky: wind (m/s in the weather row, shown in km/h as the Weather page does) and humidity, when the row has them
  const windKmh = currentWeather?.wind_speed != null ? Math.round(Number(currentWeather.wind_speed) * 3.6) : null;
  const humidity = currentWeather?.humidity != null ? Math.round(Number(currentWeather.humidity)) : null;
  const skyChips: Array<{ icon: LucideIcon; text: string }> = [];
  if (windKmh != null && Number.isFinite(windKmh)) skyChips.push({ icon: Wind, text: `${t('weather.stats.wind')} ${windKmh} ${t('weather.units.kmh')}` });
  if (humidity != null && Number.isFinite(humidity)) skyChips.push({ icon: Droplets, text: `${t('weather.stats.humidity')} ${humidity}%` });

  // Crop: how far the reached stage sits along the crop's own lane, by the lane's own day windows; by stage order when the lane has no days
  const seasonShare = (() => {
    if (stageAt == null || !ladder.length) return null;
    const lastDay = Math.max(0, ...ladder.map((x) => x.dasMax ?? 0));
    if (lastDay > 0 && sky.stage.das != null) return Math.min(1, Math.max(0, sky.stage.das / lastDay));
    return ladder.length > 1 ? stageAt / (ladder.length - 1) : null;
  })();

  // Water: the shortfall the weather function worked out, shown only when there is one
  const deficitMm = sky.cropActive && sky.water.waterDeficitMm != null && sky.water.waterDeficitMm > 0 ? sky.water.waterDeficitMm : null;

  // Soil: pH as a place on a 4-10 axis, and each of N, P, K in the band its report gives it
  const phValue = readings.ph.reading.value;
  const phShare = phValue == null ? null : Math.min(1, Math.max(0, (phValue - 4) / 6));
  const npk = ([['n', readings.n.reading], ['p', readings.p.reading], ['k', readings.k.reading]] as const).filter(([, r]) => r.value !== null);
  const lowNames = npk.filter(([, r]) => r.band === 'low').map(([key]) => t(`soil.nutrientName.${key}`));

  // The one thing for today, from the readings above
  const today: { tone: Tone; icon: LucideIcon; text: string; open: () => void } = irrigation === true
    ? { tone: 'do', icon: Droplets, text: t('living.brief.water_needed'), open: () => navigate(`/app/lands/${land?.id}/ndvi`) }
    : sky.cropActive && cropTone === 'warn' && cropLine
      ? { tone: 'warn', icon: TriangleAlert, text: cropLine, open: () => navigate(`/app/lands/${land?.id}`) }
      : lowNames.length
        ? { tone: 'warn', icon: TriangleAlert, text: t('soil.say.npk_low', { list: lowNames.join(', '), count: lowNames.length }), open: () => navigate(`/app/lands/${land?.id}/soil`) }
        : { tone: 'idle', icon: sky.cropActive ? Check : Sprout, text: t(sky.cropActive ? 'living.brief.all_clear' : 'living.brief.no_crop'), open: () => navigate(`/app/lands/${land?.id}`) };
  const TodayIcon = today.icon;

  const soilHead = soil.isPending ? t('living.brief.loading') : soil.isError ? t('soil.loadError') : soilLines[0] ?? t('soil.summaryEmpty');

  const spoken = [today.text, `${t('home.weather')}: ${skyText}`, cropHead, cropLine, waterHead, ...soilLines].filter(Boolean).join('. ');

  if (!land) {
    return (
      <div className="lf-home">
        <LandBar lands={lands} land={null} onChoose={choose} />
        <div style={{ padding: '12px var(--lf-gut)' }}>
          <p className="lf-head rounded-[var(--lf-r)] bg-foreground/5" style={{ padding: 'clamp(12px, 3.6vw, 18px)' }}>{t(landsLoading ? 'living.brief.loading' : 'living.brief.no_land')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="lf-home">
      <LandBar lands={lands} land={land} onChoose={choose} />

      {!sky.loading && (
        <div style={{ padding: '6px var(--lf-gut) 0' }}>
          <button type="button" data-guide="land-today" onClick={today.open}
            className={`flex w-full items-center gap-3 rounded-[var(--lf-r)] text-start ${today.tone === 'do' ? 'bg-primary text-primary-foreground' : today.tone === 'warn' ? 'border border-warning/60 bg-warning/15 text-foreground' : 'border border-border bg-card text-foreground'}`}
            style={{ padding: '8px 12px', minHeight: 'var(--lf-tap)' }}>
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${today.tone === 'do' ? 'bg-primary-foreground/20' : today.tone === 'warn' ? 'bg-warning/25' : 'bg-primary/10 text-primary'}`}><TodayIcon size={20} aria-hidden /></span>
            <span className="min-w-0 flex-1">
              <span className={`lf-cap lf-hide-short block ${today.tone === 'do' ? 'text-primary-foreground/85' : 'text-muted-foreground'}`}>{t('living.land.today')}</span>
              <span className="lf-lab block font-bold" style={{ overflowWrap: 'anywhere', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{today.text}</span>
            </span>
            <ChevronRight size={20} aria-hidden className="shrink-0" />
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col" style={{ padding: '8px var(--lf-gut) 0' }}>
        <Band guide="land-sky" first flex={1.1} bg="hsl(var(--info) / 0.14)" onOpen={() => navigate('/app/weather')} label={t('living.land.sky')}
          graphic={skyGraphic}
          head={skyText} pill={rainChance != null ? { tone: 'idle', icon: CloudRain, text: t('living.scene.rain', { percent: rainChance }) } : null} pillBesideHead
          meter={skyChips.length ? (
            <span className="lf-hide-short mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
              {skyChips.map((c) => { const I = c.icon; return <span key={c.text} className="lf-cap inline-flex items-center gap-1 text-muted-foreground"><I size={14} aria-hidden className="shrink-0" />{c.text}</span>; })}
            </span>
          ) : null} />

        <Band guide="land-crop" flex={2} bg="hsl(var(--primary) / 0.08)" onOpen={() => navigate(`/app/lands/${land.id}`)} label={t('living.land.crop')}
          graphic={(
            <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMax meet" className="absolute inset-0 h-full w-full" aria-hidden>
              {(() => {
                const count = Math.min(6, Math.max(3, ladder.length || 3));
                const at = stageAt == null || ladder.length < 2 ? -1 : Math.round((stageAt / (ladder.length - 1)) * (count - 1));
                return Array.from({ length: count }, (_, i) => {
                  const x = 12 + (i * 76) / (count - 1);
                  const h = 18 + (i / (count - 1)) * 58;
                  const stroke = i <= at ? 'hsl(var(--primary))' : 'hsl(var(--foreground) / 0.2)';
                  return (
                    <g key={i} fill="none" stroke={stroke} strokeWidth={i === at ? 4.5 : 3} strokeLinecap="round">
                      <path d={`M${x} 96 V${96 - h} M${x} ${96 - h * 0.55} q-7 -3 -8 -11 M${x} ${96 - h * 0.75} q7 -3 8 -11`} />
                      {i === at && <circle cx={x} cy={96 - h - 7} r="4" fill="hsl(var(--accent))" stroke="hsl(var(--primary))" strokeWidth="2" />}
                    </g>
                  );
                });
              })()}
            </svg>
          )}
          head={cropHead} line={sky.cropActive && cropLine !== today.text ? cropLine : null}
          meter={seasonShare != null ? (
            <span className="relative my-1.5 block h-2 rounded-full bg-border" aria-hidden>
              <span className="absolute inset-y-0 start-0 rounded-full bg-primary" style={{ width: `${seasonShare * 100}%` }} />
              <span className="absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border-[3px] border-primary bg-card" style={{ insetInlineStart: `calc(${seasonShare * 100}% - 8px)` }} />
            </span>
          ) : null}
          pill={sky.cropActive && sky.stage.next?.name ? { tone: cropTone === 'warn' ? 'warn' : 'idle', icon: ChevronRight, text: t('living.land.next_stage', { stage: t(stageKey(sky.stage.next.name), sky.stage.next.name) }) } : null} />

        <Band guide="land-water" flex={1} bg="hsl(var(--tertiary, var(--secondary)) / 0.45)" onOpen={() => navigate(`/app/lands/${land.id}/ndvi`)} label={t('living.land.water')}
          graphic={(
            <svg viewBox="0 0 100 60" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
              {/* roots reach down from the crop band; the dashed line is where the water should stand for the crop, the blue is where it stands */}
              {sky.cropActive && (
                <g fill="none" stroke="hsl(var(--foreground) / 0.35)" strokeWidth="1.4" vectorEffect="non-scaling-stroke">
                  <path d="M20 0v22M20 10l-7 9M20 13l7 9M45 0v30M45 12l-8 11M45 17l8 10M70 0v24M70 10l-7 9M70 14l7 9M90 0v18" />
                </g>
              )}
              {irrigation != null && (
                <>
                  <rect x="0" y={irrigation ? 47 : 22} width="100" height={irrigation ? 13 : 38} fill="hsl(var(--info) / 0.75)" />
                  <line x1="4" x2="96" y1="26" y2="26" stroke="hsl(var(--primary))" strokeWidth="2" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />
                </>
              )}
            </svg>
          )}
          head={waterHead} pill={deficitMm != null ? { tone: 'warn', icon: Droplets, text: t('weather.farming.deficit_mm', { value: deficitMm.toFixed(1) }) } : null} />

        <Band guide="land-soil" last flex={1.4} bg="hsl(var(--tertiary, var(--secondary)) / 0.7)" onOpen={() => navigate(`/app/lands/${land.id}/soil`)} label={t('living.land.soil')}
          graphic={(
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
              <rect x="0" y="45" width="100" height="55" fill="hsl(var(--foreground) / 0.16)" />
              <g fill="hsl(var(--foreground) / 0.28)"><circle cx="22" cy="20" r="4" /><circle cx="62" cy="30" r="3" /><circle cx="84" cy="14" r="5" /><circle cx="36" cy="64" r="5" /><circle cx="76" cy="78" r="4" /><circle cx="16" cy="86" r="3" /></g>
            </svg>
          )}
          head={phValue != null && !soil.isPending && !soil.isError ? `pH ${new Intl.NumberFormat(lang, { maximumFractionDigits: 1, numberingSystem: 'latn' }).format(phValue)}` : soilHead} line={soilLines[1] ?? null}
          meter={phShare != null || npk.length ? (
            <span className="mt-1 block" aria-hidden>
              {phShare != null && (
                <>
                  <span className="relative block h-2 rounded-full" style={{ background: 'linear-gradient(90deg, hsl(var(--warning)), hsl(var(--success)) 50%, hsl(var(--info)))' }}>
                    <span className="absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border-[3px] border-foreground bg-card" style={{ left: `calc(${phShare * 100}% - 8px)` }} />
                  </span>
                  <span className="lf-cap lf-hide-short mt-0.5 flex justify-between tabular-nums text-muted-foreground"><span>4</span><span>7</span><span>10</span></span>
                </>
              )}
              {npk.length > 0 && (
                <span className="mt-1 grid grid-cols-3 gap-1.5">
                  {npk.map(([key, r]) => (
                    <span key={key} className="min-w-0">
                      <span className="block h-1.5 rounded-full bg-border">
                        {r.band && <span className={`block h-full rounded-full ${r.band === 'low' ? 'bg-warning' : 'bg-primary'}`} style={{ width: r.band === 'low' ? '33%' : r.band === 'medium' ? '66%' : '100%' }} />}
                      </span>
                      <span className={`lf-cap block truncate leading-tight ${r.band === 'low' ? 'font-bold text-foreground' : 'text-muted-foreground'}`}>{t(`soil.nutrientName.${key}`)}</span>
                      {r.band && <span className={`lf-cap lf-hide-short block truncate leading-tight ${r.band === 'low' ? 'font-bold text-foreground' : 'text-muted-foreground'}`}>{t(`soil.${r.band}`)}</span>}
                    </span>
                  ))}
                </span>
              )}
            </span>
          ) : null}
          pill={!soil.isPending && !soil.isError && !anySoil ? { tone: 'do', icon: ChevronRight, text: t('lands.details.add_soil_test') } : null} />
      </div>

      <div className="flex items-center gap-2" data-guide="land-actions" style={{ padding: '12px var(--lf-gut) var(--lf-dock-pad)' }}>
        <button type="button" onClick={() => navigate('/app/lands')} className="flex min-w-0 flex-1 items-center justify-center gap-1 rounded-full bg-primary font-bold text-primary-foreground" style={{ minHeight: 'var(--lf-tap)', fontSize: 'var(--lf-fs-lab)' }}>
          <span className="truncate">{t('living.land.all_lands')}</span><ChevronRight size={18} aria-hidden />
        </button>
        <button type="button" className="lf-round bg-primary/10 text-primary" aria-label={t('living.land.satellite')} onClick={() => navigate(`/app/lands/${land.id}/ndvi`)}><Satellite size={22} aria-hidden /></button>
        <button type="button" className="lf-round bg-primary/10 text-primary" aria-label={t('living.land.edit')} onClick={() => navigate(`/app/lands/${land.id}/edit`)}><Pencil size={22} aria-hidden /></button>
        <button type="button" className="lf-round bg-primary/10 text-primary" aria-pressed={isSpeaking} aria-label={t(isSpeaking ? 'living.stop' : 'living.listen')} onClick={() => (isSpeaking ? stop() : void speak(spoken, lang))}>
          {isSpeaking ? <VolumeX size={22} aria-hidden /> : <Volume2 size={22} aria-hidden />}
        </button>
      </div>
    </div>
  );
}

interface BandProps {
  flex: number; bg: string; label: string; head: string; line?: string | null; graphic: ReactNode;
  pill?: { tone: Tone; icon: LucideIcon; text: string } | null; onOpen: () => void; first?: boolean; last?: boolean;
  /** a small drawing of the band's own value, under the reading */
  meter?: ReactNode;
  /** short head (a number): the pill sits on the head's row instead of under it */
  pillBesideHead?: boolean;
  /** word the helper robot points at */
  guide?: string;
}

/** One layer of the core: a slice of the column on the left, its plain-word reading on the right. The whole row opens the detail page. */
function Band({ flex, bg, label, head, line, graphic, pill, onOpen, first, last, guide, meter, pillBesideHead }: BandProps) {
  const edge = '2px solid hsl(var(--foreground) / 0.75)';
  const PillIcon = pill?.icon;
  return (
    <button type="button" data-guide={guide} onClick={onOpen} className="flex w-full items-stretch text-start" style={{ flex: `${flex} 0 auto`, minHeight: 'calc(var(--lf-tap) + 20px)', gap: 'clamp(10px, 3.4vw, 16px)' }}>
      <span className="relative grid shrink-0 place-items-center overflow-hidden" style={{ width: '30%', background: bg, borderLeft: edge, borderRight: edge, borderTop: first ? edge : undefined, borderBottom: last ? edge : undefined, borderRadius: first ? '28px 28px 0 0' : last ? '0 0 28px 28px' : undefined }}>
        {graphic}
      </span>
      <span className="flex min-w-0 flex-1 flex-col justify-center py-1.5" style={{ borderTop: first ? undefined : '1.5px dashed hsl(var(--border))' }}>
        <span className="lf-cap text-muted-foreground">{label}</span>
        {pillBesideHead && pill && PillIcon ? (
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="lf-head" style={{ overflowWrap: 'anywhere' }}>{head}</span>
            <span className={`lf-pill lf-pill-sm ${TONE[pill.tone]}`}><PillIcon size={14} aria-hidden className="shrink-0" /><span className="truncate">{pill.text}</span></span>
          </span>
        ) : <span className="lf-head" style={{ overflowWrap: 'anywhere' }}>{head}</span>}
        {meter}
        {line && <span className="lf-lab lf-hide-short font-normal text-muted-foreground" style={{ display: '-webkit-box', WebkitLineClamp: meter ? 1 : 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{line}</span>}
        {!pillBesideHead && pill && PillIcon && <span className={`lf-pill lf-pill-sm mt-1 self-start ${TONE[pill.tone]}`} style={{ maxWidth: '100%' }}><PillIcon size={14} aria-hidden className="shrink-0" /><span className="truncate">{pill.text}</span></span>}
      </span>
    </button>
  );
}
