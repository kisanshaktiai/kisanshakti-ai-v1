import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarOff, ChevronDown, X } from 'lucide-react';
import '@/living/living.css';
import { Button } from '@/components/ui/button';
import { BusyCalendar } from '@/components/provider/BusyCalendar';
import {
  ChoiceChips, Field, Panel, PrimaryAction, ProviderPage, Question, SaveError, StatusBadge,
} from '@/components/provider/ProviderUi';
import { useProviderWorkspace } from '@/hooks/useProviderWorkspace';
import { useProviderRequestsStore } from '@/stores/providerRequestsStore';
import { providerWorkspaceService, type Blackout } from '@/services/providerWorkspaceService';
import { addDays, calendarDays, dayKind, isoDay, tapDay, type DayRange } from '@/lib/busyDays';
import { PROVIDER_ROUTES } from '@/lib/providerRoutes';
import { hapticFeedback } from '@/lib/haptics';
import { formatDay } from '@/lib/providerText';
import { THING_PICTURE } from '@/lib/servicePictures';
import { cn } from '@/lib/utils';

// Reason codes the provider may give. The reason stays with the provider:
// farmers only ever see "busy until <date>".
const REASON_CODES = ['OTHER_WORK', 'MAINTENANCE', 'PERSONAL', 'WEATHER', 'FESTIVAL'];

const startOfDay = (value: string) => new Date(`${value}T00:00:00`);
/** The first instant after the chosen last day. */
const endOfDay = (value: string) => {
  const date = startOfDay(value);
  date.setDate(date.getDate() + 1);
  return date;
};
/** Weeks the calendar opens with, and how many more one tap adds. */
const FIRST_WEEKS = 5;
const MORE_WEEKS = 4;

/** "3 Dec 2026" for one day, "3 Dec 2026 – 6 Dec 2026" for several. */
function periodText(blackout: Blackout): string {
  const from = new Date(blackout.from);
  // The stored end is exclusive; show the last day that is actually blocked.
  const last = new Date(new Date(blackout.to).getTime() - 1);
  const a = formatDay(from);
  const b = formatDay(last);
  return a === b ? a : `${a} – ${b}`;
}

/**
 * Busy days ("I am busy"): a calendar with the provider's booked work, busy
 * days and days off. He taps the first and the last day he cannot come; quick
 * choices cover the common cases. While a period runs, farmers see the
 * provider as busy until the next free working day — never where the provider
 * is or for whom they work.
 */
export default function ProviderDaysOff() {
  const { t } = useTranslation();
  const { workspace, loading, loadError, isOnline, saving, saveError, run, reload } = useProviderWorkspace();
  // Read by the workspace shell every minute; the booked days are marked on the calendar.
  const inbox = useProviderRequestsStore((s) => s.inbox);
  const today = isoDay(new Date());
  const [range, setRange] = useState<DayRange | null>(null);
  const [reason, setReason] = useState('');
  const [weeks, setWeeks] = useState(FIRST_WEEKS);

  const maxDays = workspace?.policy.max_blackout_days ?? 0;
  const span = range ? Math.round((endOfDay(range.to).getTime() - startOfDay(range.from).getTime()) / 86_400_000) : 0;
  const valid = !!range && range.from >= today && span <= maxDays;
  const canAdd = valid && !saving && isOnline;
  const days = useMemo(() => calendarDays(today, weeks), [today, weeks]);
  const jobDays = useMemo(() => new Set((inbox?.jobs ?? []).map((r) => (r.agreed_date ?? r.needed_date).slice(0, 10))), [inbox]);
  const jobInside = range ? [...jobDays].filter((d) => d >= range.from && d <= range.to).sort()[0] : undefined;

  const quick = [
    { key: 'today', from: today, to: today },
    { key: 'tomorrow', from: addDays(today, 1), to: addDays(today, 1) },
    { key: 'threeDays', from: today, to: addDays(today, 2) },
    { key: 'week', from: today, to: addDays(today, 6) },
  ];

  const handleAdd = async () => {
    if (!canAdd || !range) return;
    const ok = await run(() => providerWorkspaceService.addBlackout(startOfDay(range.from), endOfDay(range.to), reason || null));
    if (ok) { setRange(null); setReason(''); }
  };

  const blackouts = workspace?.blackouts ?? [];

  return (
    <ProviderPage
      title={t('provider.daysOff.title')}
      backTo={PROVIDER_ROUTES.business}
      pending={loading && !workspace}
      loadError={loadError}
      onRetry={reload}
      isOnline={isOnline}
      footer={workspace ? (
        <PrimaryAction onClick={handleAdd} disabled={!canAdd} busy={saving} icon={CalendarOff}>
          {range ? t('provider.daysOff.addDays', { count: span }) : t('provider.daysOff.add')}
        </PrimaryAction>
      ) : undefined}
    >
      {workspace && (
        <div className="space-y-4">
          <SaveError message={saveError} />

          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1"><Question hint={t('provider.daysOff.tapHint')}>{t('provider.daysOff.whenQuestion')}</Question></div>
            <img src={THING_PICTURE.calendar} alt="" className="h-[84px] w-[84px] shrink-0 object-contain" />
          </div>

          <div role="group" aria-label={t('provider.daysOff.whenQuestion')} className="grid grid-cols-2 gap-2">
            {quick.map((q) => {
              const isOn = range?.from === q.from && range.to === q.to;
              return (
                <button
                  key={q.key}
                  type="button"
                  aria-pressed={isOn}
                  disabled={saving}
                  onClick={() => { hapticFeedback('light'); setRange({ from: q.from, to: q.to, open: false }); }}
                  className={cn(
                    'lf-lab min-h-[48px] rounded-full border px-3 active:scale-[0.98]',
                    isOn ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground',
                  )}
                >
                  {t(`provider.daysOff.quick.${q.key}`)}
                </button>
              );
            })}
          </div>

          <Panel className="space-y-3 rounded-[28px]">
            <BusyCalendar
              days={days}
              today={today}
              kindOf={(day) => dayKind(day, today, blackouts, workspace.working_hours, jobDays)}
              from={range?.from ?? ''}
              to={range?.to ?? ''}
              onTap={(day) => setRange((current) => tapDay(current, day))}
              disabled={saving}
            />
            {(weeks - 1) * 7 < maxDays && (
              <Button variant="outline" className="h-12 w-full rounded-full text-base font-semibold" onClick={() => setWeeks((n) => n + MORE_WEEKS)}>
                {t('provider.daysOff.moreDays')}
                <ChevronDown className="ml-1.5 h-5 w-5 shrink-0" aria-hidden="true" />
              </Button>
            )}
          </Panel>

          {range && !valid && <p className="lf-lab text-destructive">{t('provider.daysOff.invalid', { count: maxDays })}</p>}
          {range && jobInside && (
            <p className="lf-lab rounded-2xl bg-warning-soft p-3 text-foreground">{t('provider.daysOff.jobInside', { date: formatDay(jobInside) })}</p>
          )}

          {range && (
            <Field label={t('provider.daysOff.reasonLabel')} hint={t('provider.daysOff.reasonHint')}>
              <ChoiceChips
                label={t('provider.daysOff.reasonLabel')}
                options={REASON_CODES.map((code) => ({ value: code, label: t(`provider.daysOff.reasons.${code}`) }))}
                selected={reason ? [reason] : []}
                onToggle={(code) => setReason((r) => (r === code ? '' : code))}
                disabled={saving}
              />
            </Field>
          )}

          {blackouts.length > 0 && <h2 className="text-lg font-bold text-foreground">{t('provider.daysOff.listTitle')}</h2>}
          {blackouts.map((blackout) => (
            <Panel key={blackout.id} className="flex items-center gap-3">
              <div className="flex-1 min-w-0 space-y-1">
                <p className="text-base font-bold leading-tight text-foreground break-words">{periodText(blackout)}</p>
                <StatusBadge tone={blackout.source === 'JOB' ? 'neutral' : 'busy'}>
                  {blackout.source === 'JOB'
                    ? t('provider.daysOff.fromJob')
                    : blackout.reason_code
                      ? t(`provider.daysOff.reasons.${blackout.reason_code}`, { defaultValue: t('provider.daysOff.ownEntry') })
                      : t('provider.daysOff.ownEntry')}
                </StatusBadge>
              </div>
              {blackout.source === 'MANUAL' && (
                <Button
                  variant="outline"
                  className="h-12 shrink-0 rounded-full"
                  disabled={saving || !isOnline}
                  onClick={() => run(() => providerWorkspaceService.cancelBlackout(blackout.id))}
                >
                  <X className="w-4 h-4 mr-1.5" aria-hidden="true" />
                  {t('provider.daysOff.cancel')}
                </Button>
              )}
            </Panel>
          ))}
        </div>
      )}
    </ProviderPage>
  );
}
