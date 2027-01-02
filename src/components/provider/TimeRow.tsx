import { useTranslation } from 'react-i18next';
import { Minus, Moon, Plus, Sunrise, type LucideIcon } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { hapticFeedback } from '@/lib/haptics';
import { cn } from '@/lib/utils';

const minutesOf = (clock: string | null | undefined) => {
  const [h, m] = (clock ?? '').split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
};
const TIME_STEP = 30;
const DAY_MINUTES = 24 * 60;
/** Where the buttons start from while no time is set. */
const FIRST_MINUTES = 8 * 60;

/** The whole day from midnight to midnight, with the working part in colour. */
export function DayBar({ start, end }: { start: string | null; end: string | null }) {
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
export function TimeRow({ id, icon: Icon, label, value, onChange, disabled }: {
  id: string; icon: LucideIcon; label: string; value: string; onChange: (value: string) => void; disabled?: boolean;
}) {
  const { t } = useTranslation();
  const now = minutesOf(value);
  const move = (by: number) => {
    hapticFeedback('light');
    const next = Math.min(DAY_MINUTES - 1, Math.max(0, (now ?? FIRST_MINUTES) + by));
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
