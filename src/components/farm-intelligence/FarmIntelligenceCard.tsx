import React, { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Sparkles } from 'lucide-react';
import { useLandEnvState, useLandEnvTimeline } from '@/hooks/useFarmIntelligence';
import { IrrigationGauge } from './IrrigationGauge';
import { SprayWindowStrip } from './SprayWindowStrip';
import { RiskEpisodeChips } from './RiskEpisodeChips';

// The timeline is the only part that needs the chart library; it arrives after the card's own numbers.
const EtoRainMiniTimeline = lazy(() => import('./EtoRainMiniTimeline').then((m) => ({ default: m.EtoRainMiniTimeline })));

/**
 * Farm Intelligence card — additive surface on the Land Detail screen.
 * Renders nothing when the environmental spine has no state for this land.
 */
export function FarmIntelligenceCard({ landId }: { landId: string }) {
  const { t } = useTranslation();
  const { data, isLoading, isError } = useLandEnvState(landId);
  const timeline = useLandEnvTimeline(landId, ['ET0', 'RAIN'], 7, 5);

  if (isLoading) {
    return <div className="h-56 animate-pulse rounded-[var(--lf-r)] bg-muted" />;
  }
  if (isError || !data || (!data.state && data.active_episodes.length === 0)) {
    return null;
  }

  const s = data.state ?? {};

  return (
    <section className="space-y-2.5">
      <div>
        <h2 className="lf-head flex items-center gap-2 text-foreground">
          <Sparkles className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          {t('farmIntel.title')}
        </h2>
        <p className="lf-cap text-muted-foreground">{t('farmIntel.subtitle')}</p>
      </div>
        <IrrigationGauge
          depletionMm={s.root_depletion_mm}
          rawMm={s.raw_mm}
          tawMm={s.taw_mm}
          etcMm={s.etc_mm}
          irrigationNeeded={s.irrigation_needed}
          irrigationUrgency={s.irrigation_urgency}
        />
        <SprayWindowStrip window={s.spray_window} score={s.spray_score} />
        <RiskEpisodeChips landId={landId} episodes={data.active_episodes} />
        <Suspense fallback={null}>
          <EtoRainMiniTimeline series={timeline.data?.series} isLoading={timeline.isLoading} />
        </Suspense>
    </section>
  );
}
