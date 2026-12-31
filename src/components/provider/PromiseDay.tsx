import { useTranslation } from 'react-i18next';
import { CalendarClock } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { INPUT_CLASS } from '@/components/provider/ProviderUi';
import { dayValue } from '@/lib/farmServicesText';
import { cn } from '@/lib/utils';

const QUICK_DAYS = [7, 15, 30, 90];

/** "When will he pay?": quick choices and any other day. A second tap on the chosen one takes it away. */
export function PromiseDay({ value, onChange, disabled }: { value: string; onChange: (day: string) => void; disabled?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2.5">
      <p className="flex items-center gap-2 text-base font-bold text-foreground"><CalendarClock className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />{t('provider.credit.promiseQuestion')}</p>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('provider.credit.promiseQuestion')}>
        {QUICK_DAYS.map((n) => {
          const day = dayValue(n);
          const isOn = value === day;
          return (
            <button key={n} type="button" aria-pressed={isOn} disabled={disabled} onClick={() => onChange(isOn ? '' : day)} className={cn('lf-lab min-h-[48px] rounded-full border px-2', isOn ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground')}>
              {t(`provider.credit.promise.${n}`)}
            </button>
          );
        })}
      </div>
      <Input type="date" aria-label={t('provider.credit.promiseOther')} value={value} min={dayValue(0)} onChange={(e) => onChange(e.target.value)} className={INPUT_CLASS} disabled={disabled} />
    </div>
  );
}
