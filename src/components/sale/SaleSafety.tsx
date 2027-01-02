import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Ban, Clock3, Flag, Handshake, Lock, QrCode, Sun, Users, Wallet, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { MarketRole, ProduceOrder } from '@/services/produceService';
import { formatDay } from '@/lib/providerText';
import { CUSTOMER_ROUTES, SALE_ROUTES } from '@/lib/saleRoutes';
import { cn } from '@/lib/utils';

/** One short line with its picture sign, and a smaller line under it. */
export function SignRow({ icon: Icon, text, sub, tone = 'text-primary' }: { icon: LucideIcon; text: string; sub?: string; tone?: string }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <Icon className={cn('h-6 w-6 shrink-0', tone)} aria-hidden="true" />
      <span className="min-w-0"><span className="lf-lab block leading-snug text-foreground">{text}</span>{sub && <span className="lf-cap block leading-snug text-muted-foreground">{sub}</span>}</span>
    </li>
  );
}
const SIGN = 'text-warning-foreground';

/** The first deals of two people: meet, no money before, by day. Gone once they know each other. */
export function FirstDeals({ order, me }: { order: ProduceOrder; me: MarketRole }) {
  const { t } = useTranslation();
  if (!order.deal) return null;
  return (
    <section className="rounded-[24px] bg-warning-soft px-3.5 py-2.5">
      <h2 className="lf-lab flex items-center gap-2 pt-1 text-foreground"><Handshake className={cn('h-6 w-6 shrink-0', SIGN)} aria-hidden="true" />{t('sale.safe.first', { n: order.deal, total: order.first_deals })}</h2>
      <ul className="divide-y divide-border">
        <SignRow icon={Users} tone={SIGN} text={t('sale.safe.meet')} />
        <SignRow icon={Ban} tone={SIGN} text={t(`sale.safe.noAdvance.${me}`)} sub={t(`sale.safe.noAdvanceSub.${me}`)} />
        <SignRow icon={Sun} tone={SIGN} text={t('sale.safe.daylight')} />
      </ul>
    </section>
  );
}

/** Before the farmer says "the money came": his own account counts, not a picture; no scanning, no PIN. */
export function MoneySafety() {
  const { t } = useTranslation();
  return (
    <ul className="divide-y divide-border rounded-[20px] bg-card/80 px-3.5">
      <SignRow icon={Wallet} tone={SIGN} text={t('sale.safe.account')} sub={t('sale.safe.accountSub')} />
      <SignRow icon={QrCode} tone={SIGN} text={t('sale.safe.qr')} />
      <SignRow icon={Lock} tone={SIGN} text={t('sale.safe.pin')} sub={t('sale.safe.pinSub')} />
    </ul>
  );
}

/** What was reported, with the answer once it is there, and the way to report a problem. */
export function ProblemLink({ order, me }: { order: ProduceOrder; me: MarketRole }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  if (!order.can_report) return null;
  return (
    <div className="space-y-2">
      {(order.reports ?? []).map((r) => (
        <div key={r.reason} className="flex items-start gap-3 rounded-[20px] bg-muted/60 p-3">
          <Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0"><p className="lf-lab leading-snug text-foreground">{t(`sale.problem.reason.${r.reason}`)}</p><p className="lf-cap text-muted-foreground">{r.answer || t('sale.problem.waits', { date: formatDay(r.created_at) })}</p></div>
        </div>
      ))}
      <Button variant="ghost" className="h-12 w-full gap-2 rounded-full text-base font-bold" onClick={() => navigate(me === 'FARMER' ? SALE_ROUTES.problem(order.id) : CUSTOMER_ROUTES.problem(order.id))}><Flag className="h-5 w-5" aria-hidden="true" />{t('sale.problem.link')}</Button>
    </div>
  );
}
