import React from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import type { StagePhase } from '@/hooks/useLandStage';

interface Props {
  phase?: StagePhase;
  /** The day of the card has passed. Such a card never says its stage is still to come. */
  dayIsOver?: boolean;
  /** The day of the card is still to come. Such a card is never marked as work for now, even in the running stage. */
  dayIsAhead?: boolean;
  className?: string;
}

const StagePhaseBadge: React.FC<Props> = ({ phase, dayIsOver, dayIsAhead, className }) => {
  const { t } = useTranslation();
  // The badge speaks of the crop's stage, not of the work: "past" beside a card the farmer has not confirmed read as "done".
  if (!phase || phase === 'unknown' || (dayIsOver && phase !== 'now') || (dayIsAhead && phase !== 'upcoming')) return null;

  const styles: Record<Exclude<StagePhase, 'unknown'>, string> = {
    now: 'border-primary/40 bg-primary/10 text-primary',
    past: 'border-border bg-muted text-muted-foreground',
    upcoming: 'border-info/40 bg-info/10 text-info',
  };

  return (
    <span className={cn('inline-flex items-center rounded-full border px-2.5 py-0.5 lf-cap font-semibold', styles[phase], className)}>
      {t(`schedule.stage_phase.${phase}`)}
    </span>
  );
};

export default StagePhaseBadge;
