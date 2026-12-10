import { useTranslation } from 'react-i18next';
import { Package } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatFarmerDate } from '@/lib/dateFormat';
import { formatMoney } from './shopCart';
import { useShopOrders } from './useShopProducts';

/** The four steps an order moves through, in order. A cancelled order shows its own chip instead. */
const STEPS = ['pending', 'confirmed', 'shipped', 'delivered'] as const;

/** The farmer's orders: number, date, amount, and a four-dot line showing how far the order has got. */
export function ShopOrders({ emptyTitle, emptyBody }: { emptyTitle: string; emptyBody: string }) {
  const { t, i18n } = useTranslation();
  const { data, isLoading, isError, refetch, isFetching } = useShopOrders(true);
  if (isLoading) {
    return <ul className="space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <li key={i} className="h-24 rounded-[var(--lf-r)] border border-border bg-muted/60" />)}</ul>;
  }
  if (isError) {
    return (
      <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
        <span className="grid h-20 w-20 place-items-center rounded-[32%] bg-warning/10 text-warning"><Package className="h-10 w-10" aria-hidden /></span>
        <h2 className="lf-head mt-2">{t('market.shop.orders_failed')}</h2>
        <p className="lf-lab max-w-xs font-normal text-muted-foreground">{t('market.shop.load_failed_hint')}</p>
        <button type="button" onClick={() => refetch()} disabled={isFetching} className="lf-lab mt-3 rounded-full bg-primary px-6 text-primary-foreground disabled:opacity-50" style={{ minHeight: 'var(--lf-tap)' }}>{t('common.try_again')}</button>
      </div>
    );
  }
  if (!data || data.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
        <span className="grid h-20 w-20 place-items-center rounded-[32%] bg-primary/10 text-primary"><Package className="h-10 w-10" aria-hidden /></span>
        <h2 className="lf-head mt-2">{emptyTitle}</h2>
        <p className="lf-lab max-w-xs font-normal text-muted-foreground">{emptyBody}</p>
      </div>
    );
  }
  return (
    <ul className="space-y-2">
      {data.map((o) => {
        const at = STEPS.indexOf(o.order_status as typeof STEPS[number]);
        const cancelled = o.order_status === 'cancelled';
        return (
          <li key={o.id} className="rounded-[var(--lf-r)] border border-border bg-card p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="lf-lab truncate text-foreground" style={{ fontVariantNumeric: 'tabular-nums' }}>{t('market.ui.order_no', { number: o.order_number })}</p>
                <p className="lf-cap text-muted-foreground">{formatFarmerDate(new Date(o.created_at), i18n.language)}</p>
              </div>
              <p className="lf-head shrink-0" style={{ fontVariantNumeric: 'tabular-nums' }}>{formatMoney(Number(o.total_amount), i18n.language)}</p>
            </div>
            {cancelled || at < 0 ? (
              <p className={cn('lf-cap mt-2 inline-block rounded-full border px-2.5 py-0.5 font-semibold', cancelled ? 'border-destructive/40 bg-destructive/5 text-destructive' : 'border-border text-muted-foreground')}>
                {t(`market.shop.status.${o.order_status}`, { defaultValue: o.order_status })}
              </p>
            ) : (
              <div className="mt-3" role="img" aria-label={t(`market.shop.status.${o.order_status}`)}>
                <div className="flex items-center">
                  {STEPS.map((s, i) => (
                    <div key={s} className={cn('flex items-center', i > 0 && 'flex-1')}>
                      {i > 0 && <span className={cn('h-1 flex-1 rounded-full', i <= at ? 'bg-primary' : 'bg-foreground/10')} />}
                      <span className={cn('h-3.5 w-3.5 shrink-0 rounded-full border-2', i <= at ? 'border-primary bg-primary' : 'border-foreground/20 bg-card', i === at && 'ring-4 ring-primary/20')} />
                    </div>
                  ))}
                </div>
                <p className="lf-cap pt-1.5 font-semibold text-primary">{t(`market.shop.status.${o.order_status}`)}</p>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
