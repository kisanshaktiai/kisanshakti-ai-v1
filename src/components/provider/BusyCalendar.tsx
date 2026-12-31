import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { addDays, type DayKind } from '@/lib/busyDays';
import { formatDay, monthShort, weekdayShort } from '@/lib/providerText';
import { hapticFeedback } from '@/lib/haptics';
import { cn } from '@/lib/utils';

const KIND_CLASS: Record<DayKind, string> = {
  past: 'text-muted-foreground/40',
  busy: 'bg-warning/30 font-bold text-foreground',
  job: 'bg-primary/15 font-bold text-foreground',
  off: 'bg-muted text-muted-foreground',
  free: 'bg-card text-foreground',
};
const LEGEND: { kind: DayKind; className: string }[] = [
  { kind: 'job', className: 'bg-primary' },
  { kind: 'busy', className: 'bg-warning' },
  { kind: 'off', className: 'bg-muted-foreground/50' },
];

interface BusyCalendarProps {
  days: string[];
  today: string;
  kindOf: (day: string) => DayKind;
  from: string;
  to: string;
  onTap: (day: string) => void;
  disabled?: boolean;
}

/** Weeks as rows, Monday first. Booked work, busy days and days off keep their own colour; the chosen days are dark. */
export function BusyCalendar({ days, today, kindOf, from, to, onTap, disabled }: BusyCalendarProps) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-7 gap-1 text-center" aria-hidden="true">
        {[1, 2, 3, 4, 5, 6, 0].map((w) => <span key={w} className="lf-cap font-semibold text-muted-foreground">{weekdayShort(w)}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1" role="group" aria-label={t('provider.daysOff.whenQuestion')}>
        {days.map((day, i) => {
          const kind = kindOf(day);
          const chosen = !!from && day >= from && day <= to;
          const showMonth = day.endsWith('-01') || i === 0;
          return (
            <button
              key={day}
              type="button"
              disabled={disabled || kind === 'past'}
              aria-pressed={chosen}
              aria-label={`${formatDay(day)}${kind === 'past' || kind === 'free' ? '' : `, ${t(`provider.daysOff.legend.${kind}`)}`}`}
              onClick={() => { hapticFeedback('light'); onTap(day); }}
              className={cn(
                'relative flex h-[52px] min-w-0 flex-col items-center justify-center rounded-2xl leading-none active:scale-95',
                chosen ? 'lf-ink font-extrabold' : KIND_CLASS[kind],
                !chosen && day === today && 'ring-2 ring-inset ring-primary',
                chosen && day > from && addDays(day, -1) >= from && 'rounded-s-md',
                chosen && day < to && 'rounded-e-md',
              )}
            >
              <span className="text-lg">{Number(day.slice(8))}</span>
              {showMonth && <span className="pt-0.5 text-xs font-medium">{monthShort(day)}</span>}
              {kind === 'job' && <span className={cn('absolute bottom-1 h-1.5 w-1.5 rounded-full bg-primary', showMonth && 'bottom-auto top-1')} aria-hidden="true" />}
              {chosen && day === from && <Check className="absolute end-0.5 top-0.5 h-3.5 w-3.5 lf-ink-key" strokeWidth={3} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {LEGEND.map(({ kind, className }) => (
          <li key={kind} className="lf-cap inline-flex items-center gap-1.5 text-foreground">
            <span className={cn('h-3 w-3 rounded-full', className)} aria-hidden="true" />{t(`provider.daysOff.legend.${kind}`)}
          </li>
        ))}
      </ul>
    </div>
  );
}
