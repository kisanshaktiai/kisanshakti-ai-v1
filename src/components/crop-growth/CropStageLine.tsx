import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { stageKey, type FieldSky } from '@/hooks/useFieldSky';

/**
 * "Where the crop is now" — the crop's own stages as one line of dots, with the stage the field has reached.
 *
 * Same source as CropStage3D and the land page: the lane of this crop in crop_stage_master and the
 * phenology engine's place on it (useFieldSky). Nothing is worked out here; a lane of any length is drawn
 * (one dot per stage), and only the reached stage is named so the line fits a narrow phone.
 * Renders nothing when the land has no lane or no resolved stage.
 */
export function CropStageLine({ sky, cropName, className }: { sky: FieldSky; cropName?: string; className?: string }) {
  const { t } = useTranslation();
  const ladder = sky.stage.ladder;
  const at = sky.stage.index;
  if (!ladder.length || at == null || !ladder[at]) return null;
  const current = ladder[at];
  // rows the table puts at the same place are one step of the crop's life, so they are one dot
  const lane = ladder.filter((s, i) => i === 0 || s.place == null || s.place !== ladder[i - 1].place);
  const idx = ladder.slice(0, at + 1).filter((s, i) => i === 0 || s.place == null || s.place !== ladder[i - 1].place).length - 1;
  const name = current.name ? t(stageKey(current.name), current.name) : null;
  const das = sky.stage.das;

  return (
    <section className={cn('rounded-[var(--lf-r)] border border-border bg-card p-3', className)} aria-label={t('cropGrowth.stageLine.title')}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="lf-cap text-muted-foreground">{t('cropGrowth.stageLine.title')}</p>
          {name && <p className="lf-head break-words text-foreground">{name}</p>}
        </div>
        <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 lf-cap font-semibold tabular-nums text-primary">
          {t('cropGrowth.stageLine.count', { n: idx + 1, total: lane.length })}
        </span>
      </div>

      <ol className="mt-3 flex items-center" aria-hidden="true">
        {lane.map((step, i) => (
          <li key={step.id} className={cn('flex items-center', i > 0 && 'min-w-0 flex-1')}>
            {i > 0 && <span className={cn('h-1 min-w-1 flex-1 rounded-full', i <= idx ? 'bg-primary' : 'bg-border')} />}
            <span
              className={cn('grid shrink-0 place-items-center rounded-full border-2',
                i === idx ? 'h-6 w-6 border-primary bg-card ring-4 ring-primary/15' : 'h-4 w-4',
                i < idx && 'border-primary bg-primary text-primary-foreground',
                i > idx && 'border-border bg-card')}
            >
              {i < idx && <Check className="h-2.5 w-2.5" strokeWidth={4} />}
              {i === idx && <span className="h-2.5 w-2.5 rounded-full bg-primary" />}
            </span>
          </li>
        ))}
      </ol>

      {(das != null || cropName) && (
        <p className="mt-2.5 lf-cap tabular-nums text-muted-foreground">
          {[cropName, das != null ? t(`sky.season.figure_day_${current.dasReference ?? 'sowing'}`, t('sky.season.figure_day', 'Day {{das}} since sowing', { das }), { das }) : null].filter(Boolean).join(' · ')}
        </p>
      )}
    </section>
  );
}
