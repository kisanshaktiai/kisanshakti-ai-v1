import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, Clock, Phone } from 'lucide-react';
import '@/living/living.css';
import { Button } from '@/components/ui/button';
import { BothSay, RateForm, RatingsGiven, ScoreMark } from '@/components/sale/OrderParts';
import { FullToken, RecordLink } from '@/components/sale/BookingToken';
import { FirstDeals, MoneySafety, ProblemLink } from '@/components/sale/SaleSafety';
import { PrimaryAction, ProviderPage, SaveError, StatusBadge } from '@/components/provider/ProviderUi';
import { useGoodsNames } from '@/hooks/useGoodsNames';
import { useMySale } from '@/hooks/useProduce';
import { produceService, type FarmerStep } from '@/services/produceService';
import { distanceText, phoneLink } from '@/lib/farmServicesText';
import { formatDay, formatMoney } from '@/lib/providerText';
import { SALE_ROUTES } from '@/lib/saleRoutes';
import { amountOf, hoursText, inBase, orderPlace, priceOf, saleErrorMessage, statusKey, unitPicture } from '@/lib/saleText';
import { THING_PICTURE } from '@/lib/servicePictures';

/** One customer's booking in the farmer's hands: goods given, money received, stars, or nobody came. An order from before bookings still asks yes or no. */
export default function SaleOrder() {
  const { t } = useTranslation();
  const { orderId } = useParams();
  const navigate = useNavigate();
  const soldName = useGoodsNames();
  const { mine, error, isOnline, reload } = useMySale();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [asking, setAsking] = useState<'NO' | 'CANCEL' | 'NOT_CAME' | null>(null);

  const order = mine?.orders.find((o) => o.id === orderId) ?? null;
  const step = async (name: FarmerStep, p?: Record<string, unknown>) => {
    setBusy(true); setActionError(null);
    try { await produceService.farmerStep(orderId!, name, p); setAsking(null); return true; } catch (e) { setActionError(saleErrorMessage(e)); return false; } finally { setBusy(false); }
  };
  const off = busy || !isOnline;
  const place = order ? orderPlace(order, 'FARMER') : 'past';
  const means = order ? inBase(Number(order.base_quantity), order.base, order.unit_code) : '';

  const footer = !order ? undefined : place === 'ask' && !asking ? (
    <div className="space-y-2">
      <PrimaryAction icon={Check} busy={busy} disabled={off} onClick={() => step('YES')}>{t('sale.order.yes')}</PrimaryAction>
      <Button variant="outline" className="h-12 w-full rounded-full text-base font-bold" disabled={off} onClick={() => setAsking('NO')}>{t('sale.order.no')}</Button>
    </div>
  ) : undefined;

  return (
    <ProviderPage title={t(place === 'ask' ? 'sale.order.title' : 'sale.order.giveTitle')} backTo={SALE_ROUTES.home} footer={footer} pending={!mine && !error && isOnline} loadError={!mine ? error : null} onRetry={reload} isOnline={isOnline}>
      {mine && !order && <p className="lf-lab py-8 text-center text-foreground">{t('sale.errors.SALE_ORDER_NOT_FOUND')}</p>}
      {order && (
        <div className="space-y-3">
          <section className="lf-paint lf-paint-leaf p-4">
            {order.token && (
              <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="lf-ink lf-head lf-ink-key rounded-full px-4 py-1.5">{t('sale.booking.token', { n: order.token })}</p>
                <FullToken order={order} className="lf-cap text-foreground" />
              </div>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {order.place && <p className="lf-cap text-foreground">{order.place}{order.distance_km ? ` · ${distanceText(order.distance_km)}` : ''}</p>}
              {order.score && <ScoreMark average={order.score.rating_average} />}
            </div>
            <p className="lf-big text-foreground">{amountOf(order.quantity, order.unit_code)}</p>
            <p className="lf-head text-foreground">{soldName(order)}</p>
            {means && <p className="lf-lab text-foreground">{t('sale.means', { text: means })}</p>}
            <img src={unitPicture(order.unit_code)} alt="" className="mx-auto my-2 h-[124px] w-auto object-contain" />
            <div className="lf-ink flex items-center justify-between gap-3 rounded-[24px] px-4 py-3">
              <div><p className="lf-cap lf-ink-soft">{t('sale.order.youGet')}</p><p className="lf-big lf-ink-key tabular-nums">{formatMoney(order.amount, order.currency)}</p></div>
              <p className="lf-cap lf-ink-soft text-end">{priceOf(order.unit_price, order.unit_code, order.currency)}</p>
            </div>
          </section>

          <div className="flex items-center gap-3 rounded-[24px] border border-border bg-card p-3">
            <img src={THING_PICTURE.calendar} alt="" className="h-14 w-14 shrink-0 object-contain" />
            <div className="min-w-0"><p className="lf-head text-foreground">{formatDay(order.needed_on)}</p>{order.sale && <p className="lf-lab flex items-center gap-1.5 text-foreground"><Clock className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{hoursText(order.sale)}</p>}<p className="lf-cap text-muted-foreground">{t(`sale.way.${order.way}`)}</p></div>
          </div>
          <SaveError message={actionError} />

          {place === 'ask' && !asking && <p className="lf-lab rounded-[24px] border border-border bg-card p-3.5 text-foreground">{t('sale.order.yesMeans', { amount: amountOf(order.quantity, order.unit_code) })}</p>}
          {asking && (
            <div className="space-y-2.5 rounded-[24px] border border-border bg-card p-3.5">
              <p className="lf-lab text-center text-foreground">{t(asking === 'NO' ? 'sale.order.noQuestion' : asking === 'NOT_CAME' ? 'sale.order.notCameQuestion' : 'sale.order.cannotQuestion')}</p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" className="h-12 rounded-full text-base font-bold" disabled={busy} onClick={() => setAsking(null)}>{t('sale.goBack')}</Button>
                <Button className="h-12 whitespace-normal rounded-full px-2 text-base font-bold leading-tight" disabled={off} onClick={async () => { if (await step(asking)) navigate(SALE_ROUTES.home); }}>{t(asking === 'NO' ? 'sale.order.no' : asking === 'NOT_CAME' ? 'sale.order.notCameYes' : 'sale.order.cannotYes')}</Button>
              </div>
            </div>
          )}

          {order.mobile && (
            <a href={phoneLink(order.mobile)} className="flex min-h-[56px] items-center gap-3 rounded-[24px] border border-border bg-card p-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"><Phone className="h-5 w-5" aria-hidden="true" /></span>
              <span className="min-w-0"><span className="lf-head block leading-tight text-foreground break-words">{order.name}</span><span className="lf-lab block tabular-nums text-foreground">{order.mobile}</span></span>
            </a>
          )}

          <FirstDeals order={order} me="FARMER" />

          {(place === 'open' || order.status === 'DONE') && (
            <>
              <BothSay order={order} me="FARMER" />
              {order.customer_not_got_at && !order.farmer_given_at && <p className="lf-lab rounded-[24px] bg-warning-soft p-3.5 text-foreground">{t('sale.order.notGotSaid')}</p>}
              {place === 'open' && !order.farmer_given_at && !asking && (
                <>
                  <PrimaryAction icon={Check} busy={busy} disabled={off} onClick={() => step('GIVEN')}>{t('sale.order.given')}</PrimaryAction>
                  {order.may_miss && <Button variant="outline" className="h-12 w-full rounded-full text-base font-bold" disabled={off} onClick={() => setAsking('NOT_CAME')}>{t('sale.order.notCame')}</Button>}
                  {!order.customer_got_at && !order.farmer_paid_at && !order.customer_paid_at && <Button variant="ghost" className="h-12 w-full rounded-full text-base font-bold" disabled={off} onClick={() => setAsking('CANCEL')}>{t('sale.order.cannot')}</Button>}
                </>
              )}
              {(order.farmer_given_at || order.status === 'DONE') && !order.farmer_paid_at && (
                <section className="lf-paint lf-paint-sun p-3.5">
                  <div className="flex items-center gap-2"><h2 className="lf-big min-w-0 flex-1 text-foreground">{t('sale.order.gotMoney', { amount: formatMoney(order.amount, order.currency) })}</h2><img src={THING_PICTURE.money} alt="" className="h-[84px] w-[32%] shrink-0 object-contain" /></div>
                  <div className="mt-3 space-y-2">
                    <MoneySafety />
                    <PrimaryAction busy={busy} disabled={off} onClick={() => step('PAID', { payment_method: 'CASH' })}>{t('sale.order.cash')}</PrimaryAction>
                    <Button variant="outline" className="h-12 w-full rounded-full bg-card text-base font-bold" disabled={off} onClick={() => step('PAID', { payment_method: 'UPI' })}>{t('sale.order.upi')}</Button>
                  </div>
                  <p className="lf-cap pt-2 text-center text-foreground">{t('sale.order.moneyLater')}</p>
                </section>
              )}
              {order.farmer_paid_at && <p className="lf-cap text-center text-muted-foreground">{t('sale.order.inAccount')}</p>}
              {place === 'open' && order.farmer_given_at && order.farmer_paid_at && <p className="lf-lab rounded-[24px] border border-border bg-card p-3.5 text-center text-foreground">{t('sale.order.waitsCustomer')}</p>}
              {order.my_stars == null && order.farmer_given_at && order.farmer_paid_at && <RateForm side="FARMER" busy={off} onSend={(p) => step('RATE', p)} />}
              <RatingsGiven order={order} side="FARMER" />
            </>
          )}
          {place === 'past' && order.status !== 'DONE' && <div className="text-center"><StatusBadge tone="off">{t(statusKey(order))}</StatusBadge></div>}
          <RecordLink order={order} me="FARMER" />
          <ProblemLink order={order} me="FARMER" />
        </div>
      )}
    </ProviderPage>
  );
}
