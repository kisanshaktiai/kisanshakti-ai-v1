import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Check, ChevronLeft, ChevronRight, Leaf, Sprout, Camera, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { buildStageTimeline, initialTimelineStage, type SavedStage } from '@/lib/scheduleStageTimeline';
import { localizeStageLabel } from '@/lib/stageLabel';
import type { LandStageInfo } from '@/hooks/useLandStage';
import FarmerTaskTimeline from './FarmerTaskTimeline';
import StageGrowthTree from './StageGrowthTree';

type Props = ComponentProps<typeof FarmerTaskTimeline> & {
  savedStages: SavedStage[];
  landStage?: LandStageInfo;
  onCropPhoto?: () => void;
  onRefresh?: () => void;
};

/** Read-only stage navigation: no crop phenology, quantities or dates are inferred here. */
export default function CropStageTimeline({ savedStages, landStage, onCropPhoto, onRefresh, ...taskProps }: Props) {
  const { t, i18n } = useTranslation();
  const reduceMotion = useReducedMotion();
  const stages = useMemo(() => buildStageTimeline(taskProps.tasks, savedStages, landStage?.stageUuid), [taskProps.tasks, savedStages, landStage?.stageUuid]);
  const [selection, setSelection] = useState<string | null>(null);
  const selectedId = selection && stages.some((s) => s.id === selection) ? selection : initialTimelineStage(stages);
  const selected = stages.find((s) => s.id === selectedId);
  const index = stages.findIndex((s) => s.id === selectedId);
  const railRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    railRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [selectedId, reduceMotion]);
  const labelOf = (stage: (typeof stages)[number], position: number) => {
    if (stage.unassigned) return t('schedule.graphical.unassigned');
    return localizeStageLabel(stage.label, t, (key) => i18n.exists(key)) ?? t('schedule.graphical.stage_number', { number: position + 1 });
  };
  const completed = selected?.tasks.filter((task) => task.status === 'completed').length ?? 0;
  const total = selected?.tasks.length ?? 0;

  return (
    <section className="min-w-0 space-y-3" aria-label={t('schedule.graphical.title')}>
      <div className="rounded-[var(--lf-r)] border border-border bg-card p-2.5">
        <div className="flex items-center gap-2">
          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-2xl border border-border bg-primary/5 [&_svg]:h-full [&_svg]:w-full" title={t('schedule.graphical.growth')}>
            <StageGrowthTree progress={stages.length > 1 ? Math.max(0, index) / (stages.length - 1) : 1} />
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="lf-lab truncate text-foreground">{selected ? labelOf(selected, index) : t('schedule.graphical.title')}</h4>
            <p className="lf-cap text-muted-foreground">{t('schedule.graphical.completed_count', { completed, total })}{selected?.current ? ` · ${t('schedule.graphical.current')}` : ''}</p>
          </div>
          {/* Crop photo and refresh show here only when the screen around does not already offer them. */}
          {onCropPhoto && <Button variant="outline" size="icon" className="size-11 shrink-0 rounded-full border-border" title={t('schedule.crop_growth.upload_photo')} aria-label={t('schedule.crop_growth.upload_photo')} onClick={onCropPhoto}><Camera className="size-5" /></Button>}
          {onRefresh && <Button variant="outline" size="icon" className="size-11 shrink-0 rounded-full border-border" title={t('schedule.refreshSchedule')} aria-label={t('schedule.refreshSchedule')} onClick={onRefresh}><RefreshCw className="size-5" /></Button>}
        </div>
        {/* The selected stage's own progress, as a thin bar under its name. */}
        <Progress value={total ? completed / total * 100 : 0} className="mt-2 h-1 bg-muted" aria-label={t('schedule.graphical.completed_count', { completed, total })} />
        <div className="mt-2 flex items-center gap-1.5">
          <Button variant="outline" size="icon" className="size-11 shrink-0 rounded-full border-border" disabled={index <= 0} aria-label={t('schedule.graphical.previous')} onClick={() => setSelection(stages[index - 1]?.id ?? null)}><ChevronLeft className="size-5 rtl:rotate-180" /></Button>
          <div ref={railRef} className="flex min-w-0 flex-1 snap-x gap-1.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label={t('schedule.graphical.title')}>
            {stages.map((stage, position) => {
              const active = selectedId === stage.id;
              const done = stage.tasks.length > 0 && stage.tasks.every((task) => task.status === 'completed');
              return (
                <button key={stage.id} type="button" aria-pressed={active} onClick={(event) => { event.stopPropagation(); setSelection(stage.id); }}
                  className={cn('flex h-11 shrink-0 snap-center items-center gap-1.5 rounded-full border px-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active ? 'border-primary/50 bg-primary/10 text-foreground' : 'border-border bg-background text-muted-foreground hover:bg-muted/60')}>
                  <span className={cn('flex size-6 items-center justify-center rounded-full', stage.current ? 'bg-primary text-primary-foreground' : done ? 'bg-success/20 text-success' : 'bg-muted text-muted-foreground')}>
                    {done ? <Check className="size-3.5" /> : position === 0 ? <Sprout className="size-3.5" /> : <Leaf className="size-3.5" />}
                  </span>
                  <span className="whitespace-nowrap lf-cap font-semibold">{labelOf(stage, position)}</span>
                  {stage.dasFrom != null && stage.dasTo != null && <span className="whitespace-nowrap lf-cap text-muted-foreground">{stage.dasFrom}–{stage.dasTo} {t('schedule.units.day')}</span>}
                </button>
              );
            })}
          </div>
          <Button variant="outline" size="icon" className="size-11 shrink-0 rounded-full border-border" disabled={index >= stages.length - 1} aria-label={t('schedule.graphical.next')} onClick={() => setSelection(stages[index + 1]?.id ?? null)}><ChevronRight className="size-5 rtl:rotate-180" /></Button>
        </div>
      </div>
      {selected ? (total ? <FarmerTaskTimeline key={selected.id} {...taskProps} tasks={selected.tasks} layout="stage" /> : <p className="py-6 text-center lf-cap text-muted-foreground">{t('schedule.graphical.no_tasks')}</p>)
        : <p className="py-6 text-center lf-cap text-muted-foreground">{t('schedule.noTasks')}</p>}
    </section>
  );
}
