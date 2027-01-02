import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, Clock, MapPin, Phone, ShieldCheck } from 'lucide-react';
import '@/living/living.css';
import { Button } from '@/components/ui/button';
import { PrimaryAction, ProviderPage, SaveError, StatusBadge } from '@/components/provider/ProviderUi';
import { GoodsImage } from '@/components/sale/GoodsImage';
import { BothSay, RateForm, RatingsGiven } from '@/components/sale/OrderParts';
import { FirstDeals, ProblemLink } from '@/components/sale/SaleSafety';
import { useGoodsNames } from '@/hooks/useGoodsNames';
import { useBoughtOrders } from '@/hooks/useProduce';
import { produceService, type CustomerStep, type ProduceOrder } from '@/services/produceService';
import { phoneLink } from '@/lib/farmServicesText';
import { formatDay, formatMoney } from '@/lib/providerText';
import { CUSTOMER_ROUTES } from '@/lib/saleRoutes';
import { amountOf, dayText, hoursText, orderPlace, saleErrorMessage, statusKey } from '@/lib/saleText';
import { THING_PICTURE } from '@/lib/servicePictures';

const PAST_STEP = 5;

/** The customer's bookings: token, day, hours and place, whom to call, "I got it", "I paid", and stars for the goods. */
export default function CustomerOrders() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const soldName = useGoodsNames();
  const { orders, error, isOnline, reload } = useBoughtOrders();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [pastShown, setPastShown] = useState(PAST_STEP);

  const step = async (order: ProduceOrder, name: CustomerStep, p?: Record<string, unknown>) => {
    setBusy(true); setActionError(null);
    try { await produceService.customerStep(order.id, name, p); setCancelling(null); } catch (e) { setActionError(saleErrorMessage(e)); } finally { setBusy(false); }
  };
  const off = busy || !isOnline;
  const at = (o: ProduceOrder) => orderPlace(o, 'CUSTOMER');
  const live = (orders ?? []).filter((o) => at(o) !== 'past');
  const past = (orders ?? []).filter((o) => at(o) === 'past');

  const head = (o: ProduceOrder) => (
    <div className="flex items-center gap-3">
      <GoodsImage goods={o.goods} cropId={o.crop_id} className="h-[68px] w-[68px] shrink-0 rounded-2xl bg-card" />
      <div className="min-w-0 flex-1">
        <p className="lf-head leading-tight text-foreground break-words">{soldName(o)}</p>
        <p className="lf-lab text-foreground">{amountOf(o.quantity, o.unit_code)} · {formatMoney(o.amount, o.currency)}</p>
        <p className="lf-cap text-muted-foreground">{formatDay(o.needed_on)}{o.place ? ` · ${o.place}` : ''}</p>
      </div>
    </div>
  );
  const canCancel = (o: ProduceOrder) => o.status === 'ASKED' || (o.status === 'ACCEPTED' && !o.farmer_given_at && !o.customer_got_at && !o.farmer_paid_at && !o.customer_paid_at);

  const card = (o: ProduceOrder) => (
    <li key={o.id} className="space-y-3 rounded-[28px] border border-border bg-card p-3">
      {o.status === 'ACCEPTED' && o.token && !o.customer_got_at && (
        <section className="lf-ink rounded-[24px] p-3.5 text-center">
          <p className="lf-cap lf-ink-soft">{t('sale.booking.yourToken')}</p>
          <p className="lf-ink-key text-[44px] font-extrabold leading-tight tabular-nums">{o.token}</p>
          <p className="lf-head">{dayText(o.needed_on).name} · {dayText(o.needed_on).date}</p>
        </section>
      )}
      {head(o)}
      {o.status === 'ACCEPTED' && o.sale && !o.customer_got_at && (
        <ul className="lf-lab space-y-2 rounded-[20px] bg-muted/60 p-3 text-foreground">
          <li className="flex items-start gap-2.5"><Clock className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />{hoursText(o.sale)}</li>
          {o.way === 'PICKUP' && <li className="flex items-start gap-2.5"><MapPin className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />{[o.place, o.sale.spot].filter(Boolean).join(' · ')}</li>}
          {o.sale.changed && <li className="rounded-2xl bg-warning-soft p-2.5">{t('sale.booking.changed')}</li>}
        </ul>
      )}
      {o.status === 'ASKED' && <p className="lf-lab rounded-[20px] bg-muted/60 p-3 text-foreground">{t('sale.customer.waitsFarmer')}</p>}
      {o.mobile && (
        <div className="flex gap-2">
          <a href={phoneLink(o.mobile)} className="flex min-h-[52px] min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-3 text-base font-bold leading-tight text-primary-foreground"><Phone className="h-5 w-5 shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">{o.name || t('provider.requests.call')}</span></a>
          {o.lat != null && o.lon != null && (
            <a href={`https://www.google.com/maps/dir/?api=1&destination=${o.lat},${o.lon}`} target="_blank" rel="noopener noreferrer" className="flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-border px-4 text-base font-bold text-foreground"><MapPin className="h-5 w-5 shrink-0" aria-hidden="true" />{t('sale.customer.route')}</a>
          )}
        </div>
      )}
      {!o.customer_got_at && <FirstDeals order={o} me="CUSTOMER" />}
      {(o.status === 'ACCEPTED' || o.status === 'DONE') && <BothSay order={o} me="CUSTOMER" />}
      {o.status === 'ACCEPTED' && !o.customer_got_at && (
        <div className="space-y-2">
          <PrimaryAction icon={Check} busy={busy} disabled={off} onClick={() => step(o, 'GOT')}>{t('sale.customer.got')}</PrimaryAction>
          {o.farmer_given_at && <Button variant="outline" className="h-12 w-full rounded-full text-base font-bold" disabled={off} onClick={() => step(o, 'NOT_GOT')}>{t('sale.customer.notGot')}</Button>}
        </div>
      )}
      {o.status === 'ACCEPTED' && o.customer_got_at && !o.customer_paid_at && <PrimaryAction icon={Check} busy={busy} disabled={off} onClick={() => step(o, 'PAID')}>{t('sale.customer.paid', { amount: formatMoney(o.amount, o.currency) })}</PrimaryAction>}
      {o.my_goods_stars == null && (o.status === 'DONE' || (o.customer_got_at && o.customer_paid_at)) && <RateForm side="CUSTOMER" busy={off} onSend={(p) => step(o, 'RATE', p)} />}
      <RatingsGiven order={o} side="CUSTOMER" />
      {canCancel(o) && (cancelling === o.id ? (
        <div className="space-y-2">
          <p className="lf-lab text-center text-foreground">{t('sale.order.cancelQuestion')}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" className="h-12 rounded-full text-base font-bold" disabled={busy} onClick={() => setCancelling(null)}>{t('sale.goBack')}</Button>
            <Button className="h-12 whitespace-normal rounded-full px-2 text-base font-bold leading-tight" disabled={off} onClick={() => step(o, 'CANCEL')}>{t('sale.order.cancel')}</Button>
          </div>
        </div>
      ) : <Button variant="ghost" className="h-12 w-full rounded-full text-base font-bold" disabled={off} onClick={() => setCancelling(o.id)}>{t('sale.order.cancel')}</Button>)}
      <ProblemLink order={o} me="CUSTOMER" />
    </li>
  );

  return (
    <ProviderPage title={t('sale.customer.ordersTitle')} pending={!orders && !error && isOnline} loadError={!orders ? error : null} onRetry={reload} isOnline={isOnline}>
      {orders && (
        <div className="space-y-4">
          <SaveError message={actionError} />
          {orders.length === 0 && (
            <div className="space-y-3 py-6 text-center">
              <img src={THING_PICTURE.basket} alt="" className="mx-auto h-36 w-auto object-contain" />
              <p className="lf-head text-foreground">{t('sale.customer.noOrders')}</p>
              <Button className="h-12 rounded-full px-6 text-base font-bold" onClick={() => navigate(CUSTOMER_ROUTES.home)}>{t('sale.customer.see')}</Button>
            </div>
          )}
          <ul className="space-y-3">{live.map(card)}</ul>
          {past.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="lf-head text-foreground">{t('sale.customer.past')}</h2>
              <ul className="space-y-2">
                {past.slice(0, pastShown).map((o) => (
                  <li key={o.id} className="space-y-2 rounded-[24px] border border-border bg-card p-3">
                    {head(o)}
                    <StatusBadge tone={o.status === 'DONE' ? 'good' : 'off'}>{t(statusKey(o))}</StatusBadge>
                    {o.status === 'DONE' && <RatingsGiven order={o} side="CUSTOMER" />}
                    <ProblemLink order={o} me="CUSTOMER" />
                  </li>
                ))}
              </ul>
              {past.length > pastShown && <Button variant="ghost" className="h-12 w-full rounded-full text-base font-bold" onClick={() => setPastShown((n) => n + PAST_STEP)}>{t('sale.more')}</Button>}
            </section>
          )}
          <Button variant="ghost" className="h-12 w-full gap-2 rounded-full text-base font-bold" onClick={() => navigate(CUSTOMER_ROUTES.rules)}><ShieldCheck className="h-5 w-5" aria-hidden="true" />{t('sale.rules.link')}</Button>
        </div>
      )}
    </ProviderPage>
  );
}
