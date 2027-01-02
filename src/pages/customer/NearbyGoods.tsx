import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Clock, Truck } from 'lucide-react';
import '@/living/living.css';
import { PageShell } from '@/components/layout/PageShell';
import { Button } from '@/components/ui/button';
import { ReachCard } from '@/components/identity/ReachCard';
import { GoodsImage } from '@/components/sale/GoodsImage';
import { ScoreMark } from '@/components/sale/OrderParts';
import { useGoodsNames } from '@/hooks/useGoodsNames';
import type { useNearGoods } from '@/hooks/useProduce';
import { useBoughtOrders } from '@/hooks/useProduce';
import { useAccountStore } from '@/stores/accountStore';
import { distanceText } from '@/lib/farmServicesText';
import { CUSTOMER_ROUTES } from '@/lib/saleRoutes';
import { amountOf, bestScore, bookingDays, dayText, hoursText, orderPlace, priceOf, shownPrice } from '@/lib/saleText';
import { THING_PICTURE } from '@/lib/servicePictures';
import { cn } from '@/lib/utils';

const PAGE = 12;

/** Home of the customer: fresh goods of farmers inside his own area, nearest first. */
export function NearbyGoods({ near, error, isOnline, reload }: Pick<ReturnType<typeof useNearGoods>, 'near' | 'error' | 'isOnline' | 'reload'>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const soldName = useGoodsNames();
  const account = useAccountStore((s) => s.account);
  const { orders } = useBoughtOrders();
  const [group, setGroup] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const items = useMemo(() => near?.items ?? [], [near]);
  // his own goods, when he is a farmer too, stand first: he sees what customers see
  const all = useMemo(() => [...(near?.mine ?? []), ...items], [near, items]);
  const own = useMemo(() => new Set((near?.mine ?? []).map((i) => i.id)), [near]);
  const groups = useMemo(() => [...new Map(all.map((i) => [i.group, i]))], [all]);
  const list = group && groups.some(([g]) => g === group) ? all.filter((i) => i.group === group) : all;
  const active = (orders ?? []).filter((o) => orderPlace(o, 'CUSTOMER') !== 'past');

  return (
    <PageShell variant="gradient-soft">
      <section className="lf-paint lf-paint-sun flex items-center gap-1 ps-4">
        <div className="min-w-0 flex-1 py-4">
          <p className="lf-cap text-foreground">{t('identity.home.greeting', { name: account?.displayName ?? '' })}</p>
          <h1 className="lf-big text-foreground">{t('sale.customer.title')}</h1>
          {items.length > 0 && <p className="lf-lab text-foreground">{t('sale.customer.count', { count: items.length })}</p>}
        </div>
        <img src={THING_PICTURE.basket} alt="" className="h-[112px] w-[40%] shrink-0 object-contain" />
      </section>

      {active.length > 0 && (
        <button type="button" onClick={() => navigate(CUSTOMER_ROUTES.orders)} className="lf-ink flex w-full items-center gap-3 rounded-[24px] p-3.5 text-start active:scale-[0.99]">
          <span className="min-w-0 flex-1">
            <span className="lf-head lf-ink-key block leading-tight">{t('sale.customer.yourOrders', { count: active.length })}</span>
            <span className="lf-lab block">{t(`sale.customer.now.${orderPlace(active[0], 'CUSTOMER')}`)} · {soldName(active[0])}</span>
          </span>
          <ChevronRight className="h-6 w-6 shrink-0" aria-hidden="true" />
        </button>
      )}

      {error && (
        <div className="space-y-3 rounded-[24px] border border-border bg-card p-4 text-center">
          <p className="lf-lab text-foreground">{error}</p>
          <Button variant="outline" className="h-12 rounded-full px-6 text-base font-bold" disabled={!isOnline} onClick={reload}>{t('common.try_again')}</Button>
        </div>
      )}
      {!near && !error && isOnline && <div className="grid grid-cols-2 gap-2.5" aria-busy="true">{[0, 1, 2, 3].map((i) => <div key={i} className="h-52 rounded-[26px] border border-border bg-muted/60" />)}</div>}
      {!near?.is_set && <ReachCard role="CUSTOMER" />}

      {groups.length > 1 && (
        <div className="grid grid-cols-4 gap-2" role="group" aria-label={t('sale.customer.kinds')}>
          {[[null, null] as [string | null, null], ...groups].map(([key, first]) => (
            <button key={key ?? 'all'} type="button" aria-pressed={group === key} onClick={() => { setGroup(key); setShown(PAGE); }}
              className={cn('flex min-w-0 flex-col items-center gap-1 rounded-[20px] border bg-card px-1 py-2 text-center active:scale-[0.98]', group === key ? 'border-primary ring-1 ring-inset ring-primary' : 'border-border')}>
              {first ? <GoodsImage goods={first.goods} cropId={first.crop_id} thumbOnly className="h-11 w-11" /> : <img src={THING_PICTURE.basket} alt="" className="h-11 w-full object-contain" />}
              <span className="lf-cap w-full break-words font-bold leading-tight text-foreground">{key ? t(`sale.groupShort.${key}`, { defaultValue: key }) : t('sale.customer.all')}</span>
            </button>
          ))}
        </div>
      )}

      {near?.is_set && items.length === 0 && (
        <div className="space-y-3 text-center">
          <p className="lf-head text-foreground">{t('sale.customer.none')}</p>
          <p className="lf-lab text-muted-foreground">{t('sale.customer.noneHint')}</p>
          <ReachCard role="CUSTOMER" />
        </div>
      )}

      <ul className="grid grid-cols-2 gap-2.5">
        {list.slice(0, shown).map((g) => {
          const main = shownPrice(g);
          const name = soldName(g);
          const next = g.sale && bookingDays(g, near?.booking_days ?? 14, 1)[0];
          return (
            <li key={g.id} className="min-w-0">
              <button type="button" onClick={() => navigate(CUSTOMER_ROUTES.goods(g.id))} className="flex h-full w-full min-w-0 flex-col rounded-[26px] border border-border bg-card p-2.5 text-start active:scale-[0.98]">
                {own.has(g.id) && <span className="lf-cap mb-1 self-start rounded-full bg-warning-soft px-2.5 py-0.5 font-bold text-foreground">{t('sale.customer.own')}</span>}
                <GoodsImage goods={g.goods} cropId={g.crop_id} className={cn('mx-auto h-[104px]', g.goods?.picture ? 'w-full' : 'w-[104px]')} />
                <span className="lf-head block leading-tight text-foreground break-words">{name}</span>
                <span className="lf-head block leading-tight text-primary">{priceOf(main.price, main.unit, g.currency)}</span>
                {main.perKilo && <span className="lf-cap block leading-snug text-muted-foreground">{t('sale.customer.holds', { unit: amountOf(1, g.unit_code), base: amountOf(g.base_per_unit, g.base) })}</span>}
                <span className="lf-cap block leading-snug text-muted-foreground">{distanceText(g.distance_km)} · {g.place}</span>
                {next && <span className="lf-cap flex items-start gap-1 leading-snug text-foreground"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{dayText(next).name}, {hoursText(g.sale!)}</span>}
                <span className="mt-auto flex items-center justify-between gap-1 pt-1"><ScoreMark average={bestScore(g).rating_average} />{g.delivery && <Truck className="h-5 w-5 shrink-0 text-primary" aria-label={t('sale.customer.brings')} />}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {list.length > shown && <Button variant="outline" className="h-12 w-full rounded-full text-base font-bold" onClick={() => setShown((n) => n + PAGE)}>{t('sale.more')}</Button>}
    </PageShell>
  );
}
