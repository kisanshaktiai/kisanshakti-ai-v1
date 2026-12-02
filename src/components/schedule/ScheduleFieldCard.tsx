import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, CalendarDays, ChevronDown, CloudRain, Info, Package, RefreshCw, Sprout, ThermometerSun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { localizeStageLabel } from '@/lib/stageLabel';
import { ClimateTiles, type ClimateState } from './ClimateAlertBanner';
import { climateAlerts } from '@/lib/climateAlerts';
import { TaskStatisticsWidget } from './TaskStatisticsWidget';

interface ScheduleFieldCardProps {
  /** Stage word stored on the land (land SSOT); translated for display only. */
  stageLabel?: string | null;
  /** True when the land's strongly-observed stage is absent from the task list's stage span. */
  stageMismatch?: boolean;
  climate: ClimateState | null;
  done: number;
  total: number;
  scheduleId: string;
  farmingType?: string;
  sowingDate?: string;
  harvestDate?: string;
  variety: string;
  onCropPhoto: () => void;
  onRefresh: () => void;
}

const chip = 'inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 lf-cap font-semibold';

const dateLabel = (value: string | undefined, language: string) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString(`${language || 'en'}-IN-u-nu-latn`, { day: '2-digit', month: 'short', year: 'numeric' });
};

/**
 * The whole field at a glance in one short card, so the task list gets the screen:
 * stage, today's weather and its alerts, and how much work is done. Season details,
 * every weather value and the streak open on tap.
 */
export default function ScheduleFieldCard({
  stageLabel, stageMismatch, climate, done, total, scheduleId, farmingType, sowingDate, harvestDate, variety, onCropPhoto, onRefresh,
}: ScheduleFieldCardProps) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const stage = stageLabel ? localizeStageLabel(stageLabel, t, (key) => i18n.exists(key)) ?? stageLabel : null;
  const alerts = climateAlerts(climate, t);
  const pct = total ? Math.round((done / total) * 100) : 0;
  const farming = farmingType ? ({
    organic_only: t('schedule.farming_type.organic'),
    organic_fertilizer: t('schedule.farming_type.organic_chemical'),
    fertilizer_pesticide: t('schedule.farming_type.chemical'),
  } as Record<string, string>)[farmingType] : undefined;
  const detailsId = `field-details-${scheduleId}`;

  return (
    <section className="overflow-hidden rounded-[var(--lf-r)] border border-border bg-card" aria-label={t('schedule.graphical.title')}>
      <div className="space-y-2 p-3">
        {/* Stage, today's weather and alerts: short chips that wrap, never scroll sideways. */}
        <div className="flex flex-wrap items-center gap-1.5">
          {stage && (
            <span className={cn(chip, 'border-primary/40 bg-primary/10 text-primary')}>
              <Sprout className="h-4 w-4 shrink-0" aria-hidden />
              <span className="min-w-0 break-words">{stage}</span>
            </span>
          )}
          {climate?.temperature_c != null && (
            <span className={cn(chip, 'border-border bg-background text-foreground')}>
              <ThermometerSun className="h-4 w-4 shrink-0 text-warning" aria-hidden />{climate.temperature_c}°C
            </span>
          )}
          {climate?.total_rainfall_mm != null && (
            <span className={cn(chip, 'border-border bg-background text-foreground')}>
              <CloudRain className="h-4 w-4 shrink-0 text-info" aria-hidden />{climate.total_rainfall_mm} mm
            </span>
          )}
          {alerts.map((alert) => (
            <span key={alert.key} className={cn(chip, alert.tone)}>
              {alert.icon}
              <span className="min-w-0 break-words">{alert.text}</span>
            </span>
          ))}
        </div>

        {/* Guardrail stays in sight: the land's stage is outside the stages this task list covers. */}
        {stageMismatch && (
          <p className="flex items-start gap-2 rounded-2xl border border-info/40 bg-info/5 px-3 py-2 lf-cap text-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" aria-hidden />
            {t('schedule.current_stage.mismatch')}
          </p>
        )}

        {/* Work done so far (tap for the details), then crop photo and refresh. */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={detailsId}
            aria-label={`${t('schedule.graphical.completed_count', { completed: done, total })}. ${open ? t('schedule.field.hide_details') : t('schedule.field.show_details')}`}
            onClick={() => setOpen((v) => !v)}
            className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-full border border-border bg-background pl-3 pr-2 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="shrink-0 lf-cap font-semibold text-foreground">{t('schedule.task_statistics.tasks_count', { completed: done, total })}</span>
            <span className="h-1.5 min-w-6 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
              <span className="block h-full rounded-full bg-primary transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${pct}%` }} />
            </span>
            <ChevronDown className={cn('h-5 w-5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none', open && 'rotate-180')} aria-hidden />
          </button>
          <Button size="icon" className="h-11 w-11 shrink-0 rounded-full" aria-label={t('schedule.crop_growth.upload_photo')} title={t('schedule.crop_growth.upload_photo')} onClick={onCropPhoto}>
            <Camera className="size-5" />
          </Button>
          <Button variant="outline" size="icon" className="h-11 w-11 shrink-0 rounded-full border-border" aria-label={t('schedule.refreshSchedule')} title={t('schedule.refreshSchedule')} onClick={onRefresh}>
            <RefreshCw className="size-5" />
          </Button>
        </div>
      </div>

      {open && (
        <div id={detailsId} className="space-y-3 border-t border-border p-3">
          {/* Season: farming type, sowing, harvest and the full variety name. */}
          <div className="space-y-1.5 lf-cap text-muted-foreground">
            {farming && <span className={cn(chip, 'border-primary/40 bg-primary/10 text-primary')}>{farming}</span>}
            <p className="flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4 shrink-0 text-primary" aria-hidden />
              {t('schedule.sowing')} <span className="font-semibold text-foreground">{dateLabel(sowingDate, i18n.language) || t('schedule.schedule_card.tbd')}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <Package className="h-4 w-4 shrink-0 text-warning" aria-hidden />
              {t('schedule.harvest')} <span className="font-semibold text-foreground">{dateLabel(harvestDate, i18n.language) || t('schedule.schedule_card.tbd')}</span>
            </p>
            <p className="break-words">{t('schedule.variety.label')} <span className="font-semibold text-foreground">{variety}</span></p>
          </div>

          <ClimateTiles data={climate} />

          <TaskStatisticsWidget scheduleId={scheduleId} refreshKey={done} embedded />
        </div>
      )}
    </section>
  );
}
