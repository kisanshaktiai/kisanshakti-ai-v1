import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight, FileClock } from 'lucide-react';
import type { MarketRole, ProduceOrder } from '@/services/produceService';
import { CUSTOMER_ROUTES, SALE_ROUTES } from '@/lib/saleRoutes';
import { dayText } from '@/lib/saleText';
import { cn } from '@/lib/utils';

/** The full number of a booking: the farmer's code, and the token that people say. */
export function FullToken({ order, className }: { order: Pick<ProduceOrder, 'booking_no' | 'token'>; className?: string }) {
  if (!order.booking_no) return null;
  const code = order.booking_no.replace(/-\d+$/, '');
  return <span className={cn('whitespace-nowrap tabular-nums tracking-wide', className)}>{code}-<b>{order.token}</b></span>;
}

/** The customer's token: the number he says, large, and the full number for the record under it. */
export function TokenCard({ order }: { order: ProduceOrder }) {
  const { t } = useTranslation();
  const day = dayText(order.needed_on);
  return (
    <section className="lf-ink rounded-[24px] p-4 text-center">
      <p className="lf-cap lf-ink-soft">{t('sale.booking.yourToken')}</p>
      <p className="lf-ink-key py-1 text-[72px] font-extrabold leading-none tabular-nums">{order.token}</p>
      {order.booking_no && <p className="lf-lab lf-ink-soft"><FullToken order={order} /></p>}
      <p className="lf-head pt-2">{day.name} · {day.date}</p>
      <p className="lf-lab mt-2.5 rounded-[18px] bg-background/10 p-2.5">{t('sale.booking.say', { n: order.token })}</p>
    </section>
  );
}

/** The way to everything that happened with a booking. */
export function RecordLink({ order, me }: { order: ProduceOrder; me: MarketRole }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // a server without the record has no full number either
  if (!order.booking_no) return null;
  return (
    <button type="button" onClick={() => navigate(me === 'FARMER' ? SALE_ROUTES.record(order.id) : CUSTOMER_ROUTES.record(order.id))}
      className="flex min-h-[56px] w-full items-center gap-3 rounded-[20px] border border-border bg-card px-3.5 py-2 text-start active:scale-[0.99]">
      <FileClock className="h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
      <span className="min-w-0 flex-1"><span className="lf-lab block text-foreground">{t('sale.record.link')}</span><FullToken order={order} className="lf-cap text-muted-foreground" /></span>
      <ChevronRight className="h-5 w-5 shrink-0 text-foreground" aria-hidden="true" />
    </button>
  );
}
