import React from 'react';
import { useTranslation } from 'react-i18next';
import { Sprout, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import { localizeStageLabel } from '@/lib/stageLabel';
import type { LandStageInfo } from '@/hooks/useLandStage';

interface Props {
  stage?: LandStageInfo | null;
  /** True when the land's strongly-observed stage is absent from the task list's stage span. */
  disagreement?: boolean;
  className?: string;
}

/**
 * Reads the stage from the land SSOT only — this component never computes a stage.
 * The stored stage word is only translated for display.
 */
const CurrentStageHeader: React.FC<Props> = ({ stage, disagreement, className }) => {
  const { t, i18n } = useTranslation();
  if (!stage?.stageLabel) return null;
  const label = localizeStageLabel(stage.stageLabel, t, (key) => i18n.exists(key)) ?? stage.stageLabel;

  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex items-center gap-3 rounded-[var(--lf-r)] border border-border bg-card p-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
          <Sprout className="h-5 w-5" aria-hidden />
        </span>
        <p className="lf-lab min-w-0 break-words text-foreground">
          <span className="font-medium text-muted-foreground">{t('schedule.current_stage.label')} </span>
          {label}
        </p>
      </div>

      {disagreement && (
        <div className="flex items-start gap-3 rounded-[var(--lf-r)] border border-info/40 bg-info/5 p-3">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-info" aria-hidden />
          <p className="lf-cap text-foreground">{t('schedule.current_stage.mismatch')}</p>
        </div>
      )}
    </div>
  );
};

export default CurrentStageHeader;
