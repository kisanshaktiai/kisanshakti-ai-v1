import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Ban, Banknote, CalendarClock, Check, CheckCheck, Flag, HandCoins, MessageSquareText, Package, PackageX, Ticket, UserX, type LucideIcon } from 'lucide-react';
import '@/living/living.css';
import { ProviderPage } from '@/components/provider/ProviderUi';
import { FullToken } from '@/components/sale/BookingToken';
import { useOfflineStatus } from '@/hooks/useOfflineStatus';
import { produceService, type BookingEvent, type BookingRecord as Booking, type MarketRole } from '@/services/produceService';
import { formatMoney } from '@/lib/providerText';
import { CUSTOMER_ROUTES, SALE_ROUTES } from '@/lib/saleRoutes';
import { amountOf, hoursText, momentText, saleErrorMessage, stepsToCome, weekdaysText } from '@/lib/saleText';
import { cn } from '@/lib/utils';

const ICON: Record<string, LucideIcon> = {
  BOOKED: Ticket, ACCEPTED: Check, PLACE_CHANGED: CalendarClock, GIVEN: Package, GOT: Check, NOT_GOT: PackageX, PAID: Banknote, MONEY: HandCoins, DONE: CheckCheck,
  DECLINED: Ban, CANCELLED: Ban, FARMER_CANNOT: Ban, NO_WORD: Ban, NOT_CAME: UserX, PROBLEM: Flag, ANSWERED: MessageSquareText,
};
/** Steps that ended the booking without a deal, or that need a look. */
const BAD = new Set(['NOT_GOT', 'DECLINED', 'CANCELLED', 'FARMER_CANNOT', 'NO_WORD', 'NOT_CAME', 'PROBLEM']);

/** Everything that happened with one booking: who, what and when. Nobody can change it. */
export default function BookingRecord({ role }: { role: MarketRole }) {
  const { t, i18n } = useTranslation();
  const { orderId = '' } = useParams();
  const isOnline = useOfflineStatus();
  const [record, setRecord] = useState<Booking | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    let live = true;
    setError(null);
    produceService.record(role, orderId).then((r) => { if (live) setRecord(r); }).catch((e) => { if (live) setError(saleErrorMessage(e)); });
    return () => { live = false; };
  }, [role, orderId]);
  useEffect(load, [load]);

  const more = (e: BookingEvent): string => {
    const d = e.detail;
    switch (e.what) {
      case 'BOOKED': return [d.quantity != null && d.unit_code && amountOf(d.quantity, d.unit_code), d.amount != null && d.currency && formatMoney(d.amount, d.currency)].filter(Boolean).join(' · ');
      case 'PLACE_CHANGED': return [d.place, d.weekdays && weekdaysText(d.weekdays), d.from && d.to && hoursText({ from: d.from, to: d.to })].filter(Boolean).join(' · ');
      case 'MONEY': return d.payment_method && i18n.exists(`sale.record.by.${d.payment_method}`) ? t(`sale.record.by.${d.payment_method}`) : '';
      case 'PROBLEM': return d.reason ? t(`sale.problem.reason.${d.reason}`) : '';
      case 'ANSWERED': return d.answer ?? '';
      default: return '';
    }
  };
  const label = (what: string, who: string) => t(what === 'CANCELLED' ? `sale.record.what.CANCELLED_${who}` : `sale.record.what.${what}`, { defaultValue: '' });
  const events = (record?.events ?? []).filter((e) => label(e.what, e.who));
  const ahead = record?.status === 'ACCEPTED' ? stepsToCome(record.events) : [];

  return (
    <ProviderPage title={t('sale.record.link')} backTo={role === 'FARMER' ? SALE_ROUTES.order(orderId) : CUSTOMER_ROUTES.orders} pending={!record && !error && isOnline} loadError={!record ? error : null} onRetry={load} isOnline={isOnline}>
      {record && (
        <div className="space-y-4">
          <section className="lf-ink flex items-center justify-between gap-3 rounded-[24px] px-4 py-3.5">
            <div className="min-w-0"><p className="lf-cap lf-ink-soft">{t('sale.record.fullToken')}</p><p className="lf-head lf-ink-key"><FullToken order={record} /></p></div>
            <Ticket className="lf-ink-key h-8 w-8 shrink-0" aria-hidden="true" />
          </section>
          <ol className="rounded-[28px] border border-border bg-card p-4">
            {[...events.map((e) => ({ key: `${e.at}${e.what}${e.who}`, what: e.what, who: e.who, sub: [momentText(e.at), more(e)].filter(Boolean).join(' · '), done: true })),
              ...ahead.map((what) => ({ key: what, what, who: '', sub: t('sale.both.waits'), done: false }))].map((s, i, all) => {
              const Icon = ICON[s.what] ?? Check;
              return (
                <li key={`${s.key}-${i}`} className="relative flex gap-3 pb-5 last:pb-0">
                  {i < all.length - 1 && <span className="absolute bottom-0 start-[19px] top-10 w-0.5 bg-border" aria-hidden="true" />}
                  <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-full', !s.done ? 'border-2 border-border bg-card text-muted-foreground' : BAD.has(s.what) ? 'bg-warning-soft text-warning-foreground' : 'bg-primary text-primary-foreground')}><Icon className="h-5 w-5" aria-hidden="true" /></span>
                  <span className="min-w-0 pt-0.5"><span className={cn('lf-lab block leading-snug', s.done ? 'text-foreground' : 'text-muted-foreground')}>{label(s.what, s.who)}</span><span className="lf-cap block break-words leading-snug text-muted-foreground">{s.sub}</span></span>
                </li>
              );
            })}
          </ol>
          <p className="lf-cap px-2 text-center text-muted-foreground">{t('sale.record.final')}</p>
        </div>
      )}
    </ProviderPage>
  );
}
