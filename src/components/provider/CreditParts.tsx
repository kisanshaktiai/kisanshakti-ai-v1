import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDownLeft, ArrowUpRight, Check, Clock, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { CreditEntry } from '@/services/creditService';
import { firstLetter } from '@/lib/creditText';
import { amountText } from '@/lib/farmServicesText';
import { catalogueLabel, formatDay, formatMoney } from '@/lib/providerText';
import { cn } from '@/lib/utils';

/** The first letter of a name in a round, as in a phone's contact list. */
export function NameCircle({ name, large, className }: { name: string; large?: boolean; className?: string }) {
  return (
    <span className={cn('grid shrink-0 place-items-center rounded-full bg-primary/15 font-extrabold text-primary', large ? 'h-16 w-16 text-2xl' : 'h-12 w-12 text-lg', className)} aria-hidden="true">
      {firstLetter(name)}
    </span>
  );
}

interface CreditLinesProps {
  entries: CreditEntry[];
  currency: string;
  /** Which side is reading: his own words differ ("you paid" / "money received"). */
  side: 'PROVIDER' | 'FARMER';
  /** Buttons under one line, for the side that may do something with it. */
  actions?: (entry: CreditEntry) => React.ReactNode;
}

const FIRST_LINES = 15;

/** The lines of one account, newest first: work in dark with a plus, payments in green with a minus. */
export function CreditLines({ entries, currency, side, actions }: CreditLinesProps) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(FIRST_LINES);
  return (
    <div className="space-y-2">
      <ul className="divide-y divide-border overflow-hidden rounded-[26px] border border-border bg-card">
        {entries.slice(0, shown).map((e) => {
          const isWork = e.kind === 'WORK';
          const off = e.status === 'CANCELLED' || e.status === 'REFUSED';
          const Icon = isWork ? ArrowUpRight : ArrowDownLeft;
          const what = isWork
            ? e.title || (e.category_code ? catalogueLabel('category', e.category_code) : t('provider.credit.line.work'))
            : t(side === 'FARMER' ? 'provider.credit.line.paid' : 'provider.credit.line.received');
          return (
            <li key={e.id} className="p-3">
              <div className="flex items-start gap-3">
                <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-full', off ? 'bg-muted text-muted-foreground' : isWork ? 'bg-warning-soft text-foreground' : 'bg-success-soft text-success')}>
                  <Icon className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className={cn('text-base font-bold leading-tight text-foreground break-words', off && 'text-muted-foreground line-through')}>{what}</p>
                  <p className="lf-cap text-muted-foreground">
                    {[
                      formatDay(e.entry_on),
                      isWork && e.quantity != null && e.quantity_unit ? amountText(Number(e.quantity), e.quantity_unit) : null,
                      e.payment_method ? catalogueLabel('paymentMethod', e.payment_method) : null,
                    ].filter(Boolean).join(' · ')}
                  </p>
                  {e.status === 'WAITING' && <Mark icon={Clock} text={t(side === 'FARMER' ? 'provider.credit.line.waitingFarmer' : 'provider.credit.line.waiting')} />}
                  {e.status === 'CANCELLED' && <Mark icon={X} text={t('provider.credit.line.cancelled')} />}
                  {e.status === 'REFUSED' && <Mark icon={X} text={t(side === 'FARMER' ? 'provider.credit.line.refusedFarmer' : 'provider.credit.line.refused')} />}
                  {e.status === 'ACTIVE' && e.written_by === 'PROVIDER' && e.farmer_answer === 'YES' && <Mark icon={Check} tone="good" text={t(side === 'FARMER' ? 'provider.credit.line.youYes' : 'provider.credit.line.farmerYes')} />}
                  {e.status === 'ACTIVE' && e.farmer_answer === 'NO' && <Mark icon={X} tone="bad" text={t(side === 'FARMER' ? 'provider.credit.line.youNo' : 'provider.credit.line.farmerNo')} />}
                </div>
                <p className={cn('shrink-0 text-lg font-extrabold tabular-nums', off ? 'text-muted-foreground line-through' : e.status === 'WAITING' ? 'text-muted-foreground' : isWork ? 'text-foreground' : 'text-success')}>
                  {isWork ? '+' : '−'}{formatMoney(Number(e.amount), currency)}
                </p>
              </div>
              {actions?.(e)}
            </li>
          );
        })}
      </ul>
      {entries.length > shown && (
        <Button variant="outline" className="h-12 w-full rounded-full text-base font-semibold" onClick={() => setShown((n) => n + FIRST_LINES)}>
          {t('provider.requests.showMore', { count: entries.length - shown })}
        </Button>
      )}
    </div>
  );
}

function Mark({ icon: Icon, text, tone }: { icon: typeof Check; text: string; tone?: 'good' | 'bad' }) {
  return (
    <p className={cn('lf-cap mt-1 flex items-center gap-1.5 font-semibold', tone === 'good' ? 'text-success' : tone === 'bad' ? 'text-destructive' : 'text-foreground')}>
      <Icon className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />{text}
    </p>
  );
}
