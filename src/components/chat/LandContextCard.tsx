/**
 * LandContextCard
 *
 * "Welcome" panel shown at the top of a land-scoped AI Chat conversation.
 * Loads and displays the authoritative context for the selected land — land
 * meta, active crop + variety + sowing date, latest soil health, latest NDVI,
 * and live weather — BEFORE the farmer asks the first question.
 *
 * Data is fetched via `useLandChatContext`, which is also prefetched by the
 * chat interface on land-tab click so this panel paints instantly.
 */

import React from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Cloud,
  Droplets,
  Thermometer,
  Leaf,
  Sprout,
  Wind,
  FlaskConical,
  CalendarDays,
  Wheat,
  Bug,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLandChatContext } from '@/hooks/useLandChatContext';
import { cn } from '@/lib/utils';
import { formatResolvedStage } from '@/lib/cropStage';
import '@/living/living.css';

interface LandContextCardProps {
  land: any;
  onQuickAction?: (action: string) => void;
}

function ndviStatus(score: number | null | undefined, t: (k: string) => string) {
  if (score == null) return { label: t('chat.noData'), color: 'bg-muted' };
  if (score > 0.7) return { label: t('chat.healthy'), color: 'bg-success' };
  if (score > 0.4) return { label: t('chat.moderate'), color: 'bg-warning' };
  return { label: t('chat.needsAttention'), color: 'bg-destructive' };
}

function fmtDate(iso: string | null | undefined) {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

function daysBetween(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((Date.now() - t) / 86_400_000));
}

export function LandContextCard({ land, onQuickAction }: LandContextCardProps) {
  const { t } = useTranslation();
  const { context, isLoading } = useLandChatContext(land?.id);

  // Prefer freshly-loaded row; fall back to the summary row from the tab strip
  // so we still render something meaningful on the very first paint.
  const l = context.land ?? land;
  const schedule = context.activeCrop;           // crop_schedules SSOT
  const phen = context.phenology;                // resolve_crop_phenology SSOT
  const soil = context.soil;
  const ndvi = context.ndvi;
  const wx = context.weather;

  const ndviScore = ndvi?.ndvi_value ?? ndvi?.mean_ndvi ?? l?.last_ndvi_value ?? null;
  const ndvi_ = ndviStatus(ndviScore, t as any);

  // Crop identity + variety come from crop_schedules (authoritative).
  const cropName = schedule?.crop_name ?? l?.current_crop ?? null;
  const variety = schedule?.crop_variety ?? null;
  const sowingDate = schedule?.sowing_date ?? l?.last_sowing_date ?? l?.planting_date ?? null;
  const expectedHarvest = schedule?.expected_harvest_date ?? l?.expected_harvest_date ?? null;

  // Growth stage + DAS come ONLY from resolve_crop_phenology (variety-aware SSOT).
  // Never derive stage on the client.
  // Honest stage text: boundary framing + "Estimated:" prefix come from the
  // resolver's evidence/source only — never computed on the client.
  const growthStage = formatResolvedStage(phen, t as any);
  const das = phen?.current_das ?? daysBetween(sowingDate);

  const temperature = wx?.temperature_celsius;
  const humidity = wx?.humidity_percent;
  const windKmh = wx?.wind_speed_kmh;
  const rainMm = wx?.rain_24h_mm ?? wx?.rain_1h_mm ?? 0;

  const facts = [
    l?.area_acres != null ? `${l.area_acres} ${t('common.acres')}` : null,
    soil?.soil_type ?? l?.soil_type ?? null,
    l?.district ?? null,
  ].filter(Boolean).join(' • ');

  const hasSoil =
    soil?.ph_level != null ||
    soil?.nitrogen_level ||
    soil?.phosphorus_level ||
    soil?.potassium_level ||
    soil?.soil_moisture_surface_percent != null;

  const starters: { key: 'water' | 'feed' | 'pest'; icon: React.ReactNode }[] = [
    { key: 'water', icon: <Droplets className="h-5 w-5" aria-hidden="true" /> },
    { key: 'feed', icon: <FlaskConical className="h-5 w-5" aria-hidden="true" /> },
    { key: 'pest', icon: <Bug className="h-5 w-5" aria-hidden="true" /> },
  ];

  return (
    <section className="space-y-3" aria-label={t('chat.aboutLand')}>
      {/* What the assistant is looking at */}
      <div className="rounded-2xl border border-border bg-background">
        <div className="flex items-center gap-3 p-4">
          <span className="lf-spark shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="lf-cap font-semibold text-muted-foreground">{t('chat.aboutLand')}</p>
            <h3 className="lf-head break-words text-foreground">{l?.name}</h3>
            {facts && <p className="lf-cap text-muted-foreground">{facts}</p>}
              <span className="lf-pill lf-pill-sm mt-2 border border-border bg-background text-foreground">
                <span className={cn('h-2.5 w-2.5 rounded-full', ndvi_.color)} aria-hidden="true" />
                {ndvi_.label}
                {ndviScore != null && <span className="font-medium text-muted-foreground">{ndviScore.toFixed(2)}</span>}
              </span>
          </div>
        </div>

        {/* Crop */}
        {isLoading && !cropName ? (
          <div className="border-t border-border p-4"><Skeleton className="h-12 w-full rounded-xl" /></div>
        ) : cropName ? (
          <div className="flex items-start gap-3 border-t border-border p-4">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[32%] bg-success/15 text-success">
              <Wheat className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="lf-lab break-words text-foreground">
                {cropName}
                {variety && <span className="font-medium text-muted-foreground"> · {variety}</span>}
              </p>
              <ul className="lf-cap mt-1 space-y-0.5 text-muted-foreground">
                {growthStage && (
                  <li className="flex items-start gap-1.5 font-semibold text-foreground">
                    <Sprout className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>
                      {growthStage}
                      {phen?.phenology_index != null && (
                        <span className="font-medium text-muted-foreground"> · {Math.round(phen.phenology_index * 100)}%</span>
                      )}
                    </span>
                  </li>
                )}
                {sowingDate && (
                  <li className="flex items-start gap-1.5">
                    <CalendarDays className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {t('chat.sown', 'Sown')}: {fmtDate(sowingDate)}
                      {das != null && ` · ${das} ${t('common.daysShort', 'd')}`}
                    </span>
                  </li>
                )}
                {expectedHarvest && (
                  <li className="flex items-start gap-1.5">
                    <CalendarDays className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t('chat.harvest', 'Harvest')}: {fmtDate(expectedHarvest)}</span>
                  </li>
                )}
              </ul>
            </div>
          </div>
        ) : null}

        {/* Weather now */}
        <div className="grid grid-cols-4 divide-x divide-border border-t border-border rtl:divide-x-reverse">
          <MetricTile
            icon={<Thermometer className="h-4 w-4 text-warning" aria-hidden="true" />}
            value={temperature != null ? `${Math.round(temperature)}` : '—'}
            label="°C"
            loading={isLoading && temperature == null}
          />
          <MetricTile
            icon={<Droplets className="h-4 w-4 text-info" aria-hidden="true" />}
            value={humidity != null ? `${Math.round(humidity)}` : '—'}
            label="%"
            loading={isLoading && humidity == null}
          />
          <MetricTile
            icon={<Wind className="h-4 w-4 text-info" aria-hidden="true" />}
            value={windKmh != null ? `${Math.round(windKmh)}` : '—'}
            label="km/h"
            loading={isLoading && windKmh == null}
          />
          <MetricTile
            icon={<Cloud className="h-4 w-4 text-info" aria-hidden="true" />}
            value={`${Number(rainMm ?? 0).toFixed(rainMm && rainMm < 10 ? 1 : 0)}`}
            label="mm"
            loading={isLoading && !wx}
          />
        </div>

        {/* Soil summary */}
        {hasSoil && (
          <div className="lf-cap flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-4 py-3 text-muted-foreground">
            <FlaskConical className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            {soil?.ph_level != null && (
              <span>
                pH <span className="font-semibold text-foreground">{soil.ph_level.toFixed(1)}</span>
              </span>
            )}
            {(soil?.nitrogen_level ||
              soil?.phosphorus_level ||
              soil?.potassium_level) && (
              <span>
                NPK{' '}
                <span className="font-semibold text-foreground">
                  {(soil?.nitrogen_level ?? '-')[0] ?? '-'}·
                  {(soil?.phosphorus_level ?? '-')[0] ?? '-'}·
                  {(soil?.potassium_level ?? '-')[0] ?? '-'}
                </span>
              </span>
            )}
            {soil?.soil_moisture_surface_percent != null && (
              <span>
                {t('chat.moisture', 'Moisture')}{' '}
                <span className="font-semibold text-foreground">
                  {Math.round(soil.soil_moisture_surface_percent)}%
                </span>
              </span>
            )}
            {soil?.agro_climatic_zone && (
              <span className="min-w-0 truncate">{soil.agro_climatic_zone}</span>
            )}
          </div>
        )}
      </div>

      {/* Starter questions about this land — each sends its sentence as the farmer's own message */}
      {onQuickAction && (
        <div className="space-y-2">
          <p className="lf-cap font-semibold text-muted-foreground">{t('chat.landStarters.title')}</p>
          <ul className="divide-y divide-border rounded-2xl border border-border">
            {starters.map(({ key, icon }) => (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => onQuickAction(t(`chat.landStarters.${key}`))}
                  className="flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-start active:bg-muted"
                >
                  <span className="shrink-0 text-primary">{icon}</span>
                  <span className="lf-lab min-w-0 flex-1 font-medium text-foreground">{t(`chat.landStarters.${key}`)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function MetricTile({
  icon,
  value,
  label,
  loading,
}: {
  icon: React.ReactNode;
  value: string;
  label: string;
  loading?: boolean;
}) {
  return (
    <div className="flex flex-col items-center gap-0.5 px-1 py-3">
      {icon}
      {loading ? (
        <Skeleton className="mt-1 h-5 w-8" />
      ) : (
        <span className="lf-head leading-none text-foreground">{value}</span>
      )}
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
    </div>
  );
}
