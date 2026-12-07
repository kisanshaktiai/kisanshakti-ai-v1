import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, CalendarDays, ChevronDown, CloudRain, Info, Package, RefreshCw, Sprout, ThermometerSun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { localizeStageLabel } from '@/lib/stageLabel';
import { ClimateTiles, type ClimateState } from './ClimateAlertBanner';
import { climateAlerts } from '@/lib/climateAlerts';
import { TaskStatisticsWidget } from './TaskStatisticsWidget';

/** One task on the season line: its day and how it stands (same rules the task list uses). */
export interface SeasonMark { date: string; state: 'done' | 'overdue' | 'pending' | 'idle' }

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
  /** Every task of the schedule, drawn as a tick on the season line. */
  marks?: SeasonMark[];
  onCropPhoto: () => void;
  onRefresh: () => void;
}

const chip = 'inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 lf-cap font-semibold';

const dateLabel = (value: string | undefined, language: string, withYear = true) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString(`${language || 'en'}-IN-u-nu-latn`, withYear ? { day: '2-digit', month: 'short', year: 'numeric' } : { day: '2-digit', month: 'short' });
};

const dayMs = (value?: string) => { const ms = value ? new Date(`${String(value).slice(0, 10)}T12:00:00`).getTime() : NaN; return Number.isFinite(ms) ? ms : null; };
const MARK_FILL: Record<SeasonMark['state'], string> = {
  done: 'hsl(var(--success))', overdue: 'hsl(var(--destructive))', pending: 'hsl(var(--primary))', idle: 'hsl(var(--muted-foreground) / 0.5)',
};
const TRACK_W = 300, TRACK_L = 8, TRACK_R = 292;

/**
 * The season as one line: first day on the left, last day on the right, every task a tick in the
 * colour of its state, and a dot for today. Calendar positions only; no crop rule is applied here.
 */
function SeasonLine({ start, end, marks, label }: { start: number; end: number; marks: SeasonMark[]; label: string }) {
  const span = Math.max(1, end - start);
  const xOf = (ms: number) => TRACK_L + Math.min(1, Math.max(0, (ms - start) / span)) * (TRACK_R - TRACK_L);
  const todayX = xOf(Date.now());
  return (
    <svg viewBox={`0 0 ${TRACK_W} 30`} className="block w-full" role="img" aria-label={label}>
      <path d={`M${TRACK_L} 15 H${TRACK_R}`} stroke="hsl(var(--foreground) / 0.08)" strokeWidth="12" strokeLinecap="round" />
      {todayX > TRACK_L + 1 && <path d={`M${TRACK_L} 15 H${todayX.toFixed(1)}`} stroke="hsl(var(--primary) / 0.28)" strokeWidth="12" strokeLinecap="round" />}
      {marks.map((m, i) => {
        const ms = dayMs(m.date);
        return ms == null ? null : <rect key={i} x={(xOf(ms) - 1.25).toFixed(1)} y="6" width="2.5" height="18" rx="1.25" fill={MARK_FILL[m.state]} />;
      })}
      <circle cx={todayX} cy="15" r="7" fill="hsl(var(--card))" stroke="hsl(var(--primary))" strokeWidth="3.5" />
    </svg>
  );
}

/**
 * The whole field at a glance in one short card, so the task list gets the screen:
 * work done as a ring, the season as a line with every task on it, then stage, today's weather
 * and its alerts. Season details, every weather value and the streak open on tap.
 */
export default function ScheduleFieldCard({
  stageLabel, stageMismatch, climate, done, total, scheduleId, farmingType, sowingDate, harvestDate, variety, marks = [], onCropPhoto, onRefresh,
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
  // The line runs from the sowing day to the harvest day; where one is not stored, from the first to the last task.
  const markDays = marks.map((m) => dayMs(m.date)).filter((v): v is number => v != null);
  const start = dayMs(sowingDate) ?? (markDays.length ? Math.min(...markDays) : null);
  const end = dayMs(harvestDate) ?? (markDays.length ? Math.max(...markDays) : null);
  const hasLine = start != null && end != null && end > start;
  const RING = 2 * Math.PI * 21;
  const hasFieldChips = !!stage || climate?.temperature_c != null || climate?.total_rainfall_mm != null || alerts.length > 0;
  // With no stage or weather to show, the farming type sits beside the buttons instead of an empty row.
  const farmingInRow = !hasFieldChips && !!farming;

  return (
    <section className="overflow-hidden rounded-[var(--lf-r)] border border-border bg-card" aria-label={t('schedule.graphical.title')}>
      <div className="space-y-2 p-3">
        {/* Work done (ring) and the season line; the whole row opens the details. */}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={detailsId}
          aria-label={`${t('schedule.graphical.completed_count', { completed: done, total })}. ${open ? t('schedule.field.hide_details') : t('schedule.field.show_details')}`}
          onClick={() => setOpen((v) => !v)}
          className="flex w-full min-w-0 items-center gap-3 rounded-2xl text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          style={{ minHeight: 'var(--lf-tap)' }}
        >
          <span className="relative grid shrink-0 place-items-center" style={{ width: 56, height: 56 }}>
            <svg viewBox="0 0 52 52" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
              <circle cx="26" cy="26" r="21" fill="none" stroke="hsl(var(--foreground) / 0.08)" strokeWidth="6" />
              {pct > 0 && <circle cx="26" cy="26" r="21" fill="none" stroke="hsl(var(--success))" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${(RING * pct) / 100} ${RING}`} />}
            </svg>
            <span className="lf-cap font-bold text-foreground" style={{ fontVariantNumeric: 'tabular-nums' }}>{pct}%</span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center justify-between gap-2">
              <span className="lf-lab min-w-0 truncate text-foreground">{t('schedule.task_statistics.tasks_count', { completed: done, total })}</span>
              <ChevronDown className={cn('h-5 w-5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none', open && 'rotate-180')} aria-hidden />
            </span>
            {hasLine && (
              <>
                <SeasonLine start={start} end={end} marks={marks} label={t('schedule.graphical.title')} />
                <span className="lf-cap flex items-center justify-between gap-2 text-muted-foreground" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  <span className="flex min-w-0 items-center gap-1"><Sprout className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden /><span className="truncate">{dateLabel(sowingDate, i18n.language, false) ?? ''}</span></span>
                  <span className="flex min-w-0 items-center gap-1"><span className="truncate">{dateLabel(harvestDate, i18n.language, false) ?? ''}</span><Package className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden /></span>
                </span>
              </>
            )}
          </span>
        </button>

        {/* Guardrail stays in sight: the land's stage is outside the stages this task list covers. */}
        {stageMismatch && (
          <p className="flex items-start gap-2 rounded-2xl border border-info/40 bg-info/5 px-3 py-2 lf-cap text-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" aria-hidden />
            {t('schedule.current_stage.mismatch')}
          </p>
        )}

        {/* Stage, today's weather and alerts as short chips that wrap; crop photo and refresh beside them. */}
        <div className="flex items-end gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {farmingInRow && <span className={cn(chip, 'border-primary/40 bg-primary/10 text-primary')}><span className="min-w-0 break-words">{farming}</span></span>}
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
            {farming && !farmingInRow && <span className={cn(chip, 'border-primary/40 bg-primary/10 text-primary')}>{farming}</span>}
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
