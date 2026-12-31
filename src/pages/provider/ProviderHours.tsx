import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, Minus, Moon, Plus, Sun, Sunrise, type LucideIcon } from 'lucide-react';
import '@/living/living.css';
import { Input } from '@/components/ui/input';
import {
  Panel, PrimaryAction, ProviderPage, Question, SaveError, SwitchRow,
} from '@/components/provider/ProviderUi';
import { useProviderWorkspace } from '@/hooks/useProviderWorkspace';
import { providerWorkspaceService, type WorkingDay } from '@/services/providerWorkspaceService';
import { PROVIDER_ROUTES } from '@/lib/providerRoutes';
import { hapticFeedback } from '@/lib/haptics';
import { clockValue, weekdayName, weekdayShort } from '@/lib/providerText';
import { THING_PICTURE } from '@/lib/servicePictures';
import { cn } from '@/lib/utils';

// 0 = Sunday … 6 = Saturday, as the server counts. Shown Monday first.
const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];
const SHOWN_ORDER = [1, 2, 3, 4, 5, 6, 0];
/** Offered when a day is first switched on and no time is set yet. */
const DEFAULT_START = '08:00';
const DEFAULT_END = '18:00';

/** Seven rows for the form; a day the provider never saved starts as a day off. */
function toForm(saved: WorkingDay[]): WorkingDay[] {
  return WEEKDAYS.map((weekday) => {
    const day = saved.find((d) => d.weekday === weekday);
    return {
      weekday,
      is_working: day?.is_working ?? false,
      start_time: clockValue(day?.start_time),
      end_time: clockValue(day?.end_time),
    };
  });
}

const dayValid = (day: WorkingDay) =>
  !day.is_working || (!!day.start_time && !!day.end_time && day.end_time > day.start_time);

/** True when every working day has the same times (so one pair of times is enough). */
function sameTimes(days: WorkingDay[]): boolean {
  const working = days.filter((d) => d.is_working);
  return working.every((d) => d.start_time === working[0].start_time && d.end_time === working[0].end_time);
}

const minutesOf = (clock: string | null | undefined) => {
  const [h, m] = (clock ?? '').split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
};
const TIME_STEP = 30;
const DAY_MINUTES = 24 * 60;

/** The whole day from midnight to midnight, with the working part in colour. */
function DayBar({ start, end }: { start: string | null; end: string | null }) {
  const { t } = useTranslation();
  const from = minutesOf(start);
  const to = minutesOf(end);
  const ok = from != null && to != null && to > from;
  return (
    <div>
      <div className="flex items-center gap-2">
        <Sunrise className="h-6 w-6 shrink-0 text-warning" aria-hidden="true" />
        <div className="relative h-5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          {ok && <span className="absolute inset-y-0 rounded-full bg-primary" style={{ insetInlineStart: `${(from / DAY_MINUTES) * 100}%`, width: `${((to - from) / DAY_MINUTES) * 100}%` }} />}
          {[6, 12, 18].map((h) => <span key={h} className="absolute inset-y-0 w-px bg-background/70" style={{ insetInlineStart: `${(h / 24) * 100}%` }} />)}
        </div>
        <Moon className="h-5 w-5 shrink-0 text-info" aria-hidden="true" />
      </div>
      {ok && <p className="lf-lab pt-1.5 text-center text-primary">{t('provider.hours.perDay', { count: Math.round(((to - from) / 60) * 10) / 10 })}</p>}
    </div>
  );
}

/** One time, moved by half an hour with big buttons; a tap on the time itself opens the phone's own clock. */
function TimeRow({ id, icon: Icon, label, value, onChange, disabled }: {
  id: string; icon: LucideIcon; label: string; value: string; onChange: (value: string) => void; disabled?: boolean;
}) {
  const { t } = useTranslation();
  const now = minutesOf(value);
  const move = (by: number) => {
    hapticFeedback('light');
    const next = Math.min(DAY_MINUTES - 1, Math.max(0, (now ?? minutesOf(DEFAULT_START)!) + by));
    onChange(`${String(Math.floor(next / 60)).padStart(2, '0')}:${String(next % 60).padStart(2, '0')}`);
  };
  const button = 'grid h-12 w-12 shrink-0 place-items-center rounded-full active:scale-95 disabled:opacity-40';
  return (
    <div>
      <label htmlFor={id} className="lf-lab flex items-center gap-2 text-foreground"><Icon className="h-5 w-5 text-muted-foreground" aria-hidden="true" />{label}</label>
      <div className="mt-1 flex items-center gap-2">
        <button type="button" className={cn(button, 'bg-muted text-foreground')} disabled={disabled} onClick={() => move(-TIME_STEP)} aria-label={`${label}: ${t('provider.common.less')}`}><Minus className="h-6 w-6" aria-hidden="true" /></button>
        <Input
          id={id} type="time" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}
          style={{ fontSize: 'clamp(20px, 6.4vw, 26px)' }}
          className="h-14 min-w-0 flex-1 justify-center rounded-2xl border-0 bg-muted/50 px-1 text-center font-extrabold [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-date-and-time-value]:text-center"
        />
        <button type="button" className={cn(button, 'bg-primary text-primary-foreground')} disabled={disabled} onClick={() => move(TIME_STEP)} aria-label={`${label}: ${t('provider.common.more')}`}><Plus className="h-6 w-6" aria-hidden="true" /></button>
      </div>
    </div>
  );
}

/**
 * Working hours: tap the days worked, then set the times once for all of them
 * (or day by day). The server uses them, with the busy days, to tell farmers
 * whether the provider is free.
 */
export default function ProviderHours() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { workspace, loading, loadError, isOnline, saving, saveError, run, reload } = useProviderWorkspace();
  const [days, setDays] = useState<WorkingDay[] | null>(null);
  const [perDay, setPerDay] = useState(false);

  useEffect(() => {
    if (!days && workspace) {
      const form = toForm(workspace.working_hours);
      setDays(form);
      setPerDay(!sameTimes(form));
    }
  }, [days, workspace]);

  const update = (weekday: number, change: Partial<WorkingDay>) =>
    setDays((current) => current?.map((d) => (d.weekday === weekday ? { ...d, ...change } : d)) ?? null);

  const working = days?.filter((d) => d.is_working) ?? [];
  const shared = working[0] ?? null;

  const toggleDay = (weekday: number) => {
    hapticFeedback('light');
    setDays((current) => {
      if (!current) return current;
      const day = current.find((d) => d.weekday === weekday)!;
      if (day.is_working) return current.map((d) => (d.weekday === weekday ? { ...d, is_working: false } : d));
      // A day switched on takes the shared times, or the usual day when none is set yet.
      const first = current.find((d) => d.is_working);
      const start = perDay ? '' : first?.start_time || '';
      const end = perDay ? '' : first?.end_time || '';
      return current.map((d) => (d.weekday === weekday ? { ...d, is_working: true, start_time: start, end_time: end } : d));
    });
  };

  const setShared = (change: Partial<WorkingDay>) =>
    setDays((current) => current?.map((d) => (d.is_working ? { ...d, ...change } : d)) ?? null);

  const switchPerDay = (on: boolean) => {
    setPerDay(on);
    if (!on && shared) setShared({ start_time: shared.start_time, end_time: shared.end_time });
  };

  const allValid = !!days && days.every(dayValid);
  const canSave = allValid && !saving && isOnline;

  const handleSave = async () => {
    if (!days || !canSave) return;
    const ok = await run(() => providerWorkspaceService.setWorkingHours(
      days.map((d) => ({
        weekday: d.weekday,
        is_working: d.is_working,
        start_time: d.start_time || null,
        end_time: d.end_time || null,
      })),
    ));
    if (ok) navigate(PROVIDER_ROUTES.business);
  };

  const timePair = (idSuffix: string, day: Pick<WorkingDay, 'start_time' | 'end_time'>, onChange: (change: Partial<WorkingDay>) => void) => (
    <div className="space-y-3">
      <DayBar start={day.start_time} end={day.end_time} />
      <TimeRow id={`hours-start-${idSuffix}`} icon={Sun} label={t('provider.hours.from')} value={day.start_time ?? ''} onChange={(v) => onChange({ start_time: v })} disabled={saving} />
      <TimeRow id={`hours-end-${idSuffix}`} icon={Moon} label={t('provider.hours.to')} value={day.end_time ?? ''} onChange={(v) => onChange({ end_time: v })} disabled={saving} />
    </div>
  );

  return (
    <ProviderPage
      title={t('provider.hours.title')}
      backTo={PROVIDER_ROUTES.business}
      pending={(loading && !workspace) || !days}
      loadError={loadError}
      onRetry={reload}
      isOnline={isOnline}
      footer={days ? <PrimaryAction onClick={handleSave} disabled={!canSave} busy={saving}>{t('provider.common.save')}</PrimaryAction> : undefined}
    >
      {days && (
        <div className="space-y-5">
          <SaveError message={saveError} />

          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1"><Question hint={t('provider.hours.short')}>{t('provider.hours.daysQuestion')}</Question></div>
            <img src={THING_PICTURE.clock} alt="" className="h-[84px] w-[84px] shrink-0 object-contain" />
          </div>
          <div role="group" aria-label={t('provider.hours.daysQuestion')} className="grid grid-cols-7 gap-1">
            {SHOWN_ORDER.map((weekday) => {
              const day = days.find((d) => d.weekday === weekday)!;
              return (
                <button
                  key={weekday}
                  type="button"
                  aria-pressed={day.is_working}
                  aria-label={weekdayName(weekday)}
                  disabled={saving}
                  onClick={() => toggleDay(weekday)}
                  className={cn(
                    'flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-2xl border-2 text-xs font-bold transition-colors active:scale-95 min-[360px]:text-sm',
                    day.is_working ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground',
                  )}
                >
                  {day.is_working ? <Check className="h-5 w-5" aria-hidden="true" /> : <span className="h-5" aria-hidden="true" />}
                  <span className="whitespace-nowrap">{weekdayShort(weekday)}</span>
                </button>
              );
            })}
          </div>
          <p className="lf-lab text-foreground">
            {working.length === 0 ? t('provider.hours.noDays') : t('provider.hours.daysCount', { count: working.length })}
          </p>

          {working.length > 0 && (
            <>
              <Question>{t('provider.hours.timesQuestion')}</Question>
              {!perDay && shared && (
                <Panel className="space-y-3 rounded-[28px] p-4">
                  {timePair('all', shared, setShared)}
                  {!dayValid(shared) && <p className="text-sm text-destructive">{t('provider.hours.invalid')}</p>}
                  {!shared.start_time && !shared.end_time && (
                    <button
                      type="button"
                      onClick={() => setShared({ start_time: DEFAULT_START, end_time: DEFAULT_END })}
                      className="min-h-[44px] text-base font-semibold text-primary"
                    >
                      {t('provider.hours.useUsual', { from: DEFAULT_START, to: DEFAULT_END })}
                    </button>
                  )}
                </Panel>
              )}
              <Panel>
                <SwitchRow
                  id="hours-per-day"
                  label={t('provider.hours.perDayLabel')}
                  hint={t('provider.hours.perDayHint')}
                  checked={perDay}
                  onCheckedChange={switchPerDay}
                  disabled={saving}
                />
              </Panel>
              {perDay && SHOWN_ORDER.map((weekday) => {
                const day = days.find((d) => d.weekday === weekday)!;
                if (!day.is_working) return null;
                return (
                  <Panel key={weekday} className="space-y-3 rounded-[28px] p-4">
                    <p className="text-base font-bold text-foreground">{weekdayName(weekday)}</p>
                    {timePair(String(weekday), day, (change) => update(weekday, change))}
                    {!dayValid(day) && <p className="text-sm text-destructive">{t('provider.hours.invalid')}</p>}
                  </Panel>
                );
              })}
            </>
          )}
        </div>
      )}
    </ProviderPage>
  );
}
