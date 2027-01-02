import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, ChevronRight, Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { PrimaryAction } from '@/components/provider/ProviderUi';
import { GoodsImage } from '@/components/sale/GoodsImage';
import { useGoodsNames } from '@/hooks/useGoodsNames';
import type { ProduceOrder } from '@/services/produceService';
import { formatMoney } from '@/lib/providerText';
import { SALE_ROUTES } from '@/lib/saleRoutes';
import { amountOf, dayText, orderPlace, statusKey } from '@/lib/saleText';

/** From this many bookings on, looking for a token is quicker than reading the list. */
const FIND_FROM = 2;

interface BookingsProps { orders: ProduceOrder[]; currency: string; busy: boolean; isOnline: boolean; onGiven: (id: string) => void }

/**
 * The farmer's running bookings, day by day in the order of their tokens. The
 * customer says his token; typed here it shows that one booking, also an
 * earlier one.
 */
export function Bookings({ orders, currency, busy, isOnline, onGiven }: BookingsProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const soldName = useGoodsNames();
  const [typed, setTyped] = useState('');
  const running = orders.filter((o) => orderPlace(o, 'FARMER') === 'open').sort((a, b) => a.needed_on.localeCompare(b.needed_on) || (a.token ?? 0) - (b.token ?? 0));
  const days = [...new Set(running.map((o) => o.needed_on))].map((day) => ({ day, list: running.filter((o) => o.needed_on === day) }));
  // a running booking comes before an earlier one: only old tokens were counted for each day
  const found = typed ? running.find((o) => o.token === Number(typed)) ?? orders.find((o) => o.token === Number(typed)) ?? null : null;
  if (running.length === 0) return null;

  const row = (o: ProduceOrder, plain = false) => {
    const isRunning = orderPlace(o, 'FARMER') === 'open';
    return (
      <button type="button" onClick={() => navigate(SALE_ROUTES.order(o.id))} className={`flex w-full items-center gap-3 text-start active:scale-[0.99] ${plain ? 'py-1' : 'rounded-[24px] border border-border bg-card p-3'}`}>
        {o.token && <span aria-label={t('sale.booking.token', { n: o.token })} className="lf-ink lf-ink-key grid min-h-[60px] min-w-[64px] shrink-0 place-items-center rounded-[18px] px-2 text-[26px] font-extrabold leading-none tabular-nums">{o.token}</span>}
        <span className="min-w-0 flex-1">
          {o.name && <span className="lf-head block break-words leading-tight text-foreground">{o.name}</span>}
          <span className="lf-lab block leading-snug text-foreground">{soldName(o)} · {amountOf(o.quantity, o.unit_code)} · {formatMoney(o.amount, o.currency)}</span>
          <span className="lf-cap block text-muted-foreground">{t(!isRunning ? statusKey(o) : o.farmer_given_at ? 'sale.order.moneyWaits' : 'sale.order.giveGoods')}</span>
        </span>
        <GoodsImage goods={o.goods} cropId={o.crop_id} className="h-11 w-11 shrink-0 rounded-xl bg-card" />
        <ChevronRight className="h-5 w-5 shrink-0 text-foreground" aria-hidden="true" />
      </button>
    );
  };

  return (
    <div className="space-y-4">
      {running.length >= FIND_FROM && (
        <div className="relative">
          <Search className="pointer-events-none absolute start-5 top-1/2 h-6 w-6 -translate-y-1/2 text-primary" aria-hidden="true" />
          <Input id="find-token" inputMode="numeric" autoComplete="off" maxLength={7} aria-label={t('sale.booking.find')} placeholder={t('sale.booking.find')} value={typed} onChange={(e) => setTyped(e.target.value.replace(/\D/g, ''))}
            className={`h-16 rounded-full border-2 border-primary bg-card pe-14 ps-14 ${typed ? '!text-[28px] font-extrabold tabular-nums tracking-wide' : '!text-lg'}`} />
          {typed && <button type="button" aria-label={t('sale.booking.findClear')} onClick={() => setTyped('')} className="absolute end-2 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full text-foreground"><X className="h-6 w-6" aria-hidden="true" /></button>}
        </div>
      )}
      {typed ? (found ? (
        <section className="space-y-2.5 rounded-[28px] border-2 border-success bg-card p-3.5" aria-live="polite">
          <h2 className="lf-lab flex items-center gap-2 text-success"><Check className="h-5 w-5" aria-hidden="true" />{t('sale.booking.found')} · {dayText(found.needed_on).name}, {dayText(found.needed_on).date}</h2>
          {row(found, true)}
          {orderPlace(found, 'FARMER') === 'open' && !found.farmer_given_at && <PrimaryAction icon={Check} busy={busy} disabled={busy || !isOnline} onClick={() => onGiven(found.id)}>{t('sale.order.given')}</PrimaryAction>}
        </section>
      ) : <p className="lf-lab rounded-[24px] bg-warning-soft p-3.5 text-center text-foreground" aria-live="polite">{t('sale.booking.notFound', { n: typed })}</p>) : days.map(({ day, list }) => (
        <section key={day} className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 className="lf-head text-foreground">{dayText(day).name} · {dayText(day).date}</h2>
            <p className="lf-lab tabular-nums text-foreground">{t('sale.home.bookings', { count: list.length })} · {formatMoney(list.reduce((sum, o) => sum + Number(o.amount), 0), currency)}</p>
          </div>
          <ul className="space-y-2">{list.map((o) => <li key={o.id}>{row(o)}</li>)}</ul>
        </section>
      ))}
    </div>
  );
}
