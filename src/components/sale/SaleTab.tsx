import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, ChevronRight, Clock, MapPin, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { BigNumber, SaveError } from '@/components/provider/ProviderUi';
import { GoodsImage } from '@/components/sale/GoodsImage';
import { ScoreMark } from '@/components/sale/OrderParts';
import { useGoodsNames } from '@/hooks/useGoodsNames';
import { useMySale } from '@/hooks/useProduce';
import { produceService, type MyGoods, type ProduceOrder } from '@/services/produceService';
import { formatDay, formatMoney, numberOrNull } from '@/lib/providerText';
import { plainNumber } from '@/lib/farmServicesText';
import { rulesThen, SALE_ROUTES } from '@/lib/saleRoutes';
import { amountOf, basePrice, dayText, hasAgreed, hoursText, orderPlace, priceOf, saleErrorMessage, statusKey, unitName, weekdaysText } from '@/lib/saleText';
import { THING_PICTURE } from '@/lib/servicePictures';

const PAST_STEP = 5;

/**
 * The Sale tab of the Market page: whether his sale is open, where and when;
 * the bookings day by day; the way to put goods on sale, the goods that are on
 * sale, and what was sold. On a
 * server without the sale it says plainly that selling has not started.
 */
export function SaleTab() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const soldName = useGoodsNames();
  const { mine, available, error, isOnline, reload } = useMySale();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ id: string; what: 'STOCK' | 'PRICE'; value: string } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [pastShown, setPastShown] = useState(PAST_STEP);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true); setActionError(null);
    try { await action(); return true; } catch (e) { setActionError(saleErrorMessage(e)); return false; } finally { setBusy(false); }
  };
  const off = busy || !isOnline;

  if (available === false) {
    return (
      <div className="lf-paint lf-paint-sun px-4 pb-4 pt-4 text-center">
        <p className="lf-big text-foreground">{t('sale.home.title')}</p>
        <img src={THING_PICTURE.market} alt="" className="mx-auto block h-auto w-[70%] max-w-[280px]" />
        <p className="lf-lab text-foreground">{t('sale.home.notStarted')}</p>
      </div>
    );
  }
  if (!mine) {
    return error ? (
      <div className="space-y-3 py-8 text-center">
        <p className="lf-lab text-foreground">{error}</p>
        <Button variant="outline" className="h-12 rounded-full px-6 text-base font-bold" disabled={!isOnline} onClick={reload}>{t('common.try_again')}</Button>
      </div>
    ) : <div className="space-y-3" aria-busy="true">{[0, 1].map((i) => <div key={i} className="h-40 rounded-[28px] border border-border bg-muted/60" />)}</div>;
  }

  const of = (place: string) => mine.orders.filter((o) => orderPlace(o, 'FARMER') === place);
  const waiting = of('ask'), rate = of('rate'), past = of('past');
  // the bookings of one day stand together, in the order of their tokens
  const running = of('open').sort((a, b) => a.needed_on.localeCompare(b.needed_on) || (a.token ?? 0) - (b.token ?? 0));
  const days = [...new Set(running.map((o) => o.needed_on))].map((day) => ({ day, list: running.filter((o) => o.needed_on === day) }));
  const { stall } = mine;
  const agreed = hasAgreed(mine.agreed);
  // on a server without places the sale has no door
  const hasDoor = stall !== undefined && (mine.items.length > 0 || !!stall?.is_open);

  const orderRow = (o: ProduceOrder, line: string, strong = false) => (
    <li key={o.id}>
      <button type="button" onClick={() => navigate(SALE_ROUTES.order(o.id))}
        className={`flex w-full items-center gap-3 rounded-[24px] p-3 text-start active:scale-[0.99] ${strong ? 'lf-ink' : 'border border-border bg-card'}`}>
        <GoodsImage goods={o.goods} cropId={o.crop_id} className="h-14 w-14 shrink-0 rounded-2xl bg-card" />
        <span className="min-w-0 flex-1">
          <span className={`lf-head block leading-tight ${strong ? 'lf-ink-key' : 'text-foreground'}`}>{line}</span>
          <span className="lf-lab block leading-snug">{soldName(o)} · {amountOf(o.quantity, o.unit_code)} · {formatMoney(o.amount, o.currency)}</span>
        </span>
        <ChevronRight className="h-6 w-6 shrink-0" aria-hidden="true" />
      </button>
    </li>
  );

  const goodsCard = (g: MyGoods) => {
    const each = basePrice(g.price, g.base_per_unit);
    const name = soldName(g);
    const soldOut = Number(g.left) <= 0;
    const mineEdit = edit?.id === g.id ? edit : null;
    const typed = mineEdit ? numberOrNull(mineEdit.value) : null;
    return (
      <li key={g.id} className={`space-y-3 rounded-[26px] border bg-card p-3 ${g.asks ? 'border-warning' : 'border-border'}`}>
        <div className="flex items-center gap-3">
          <GoodsImage goods={g.goods} cropId={g.crop_id} className="h-[76px] w-[76px] shrink-0 rounded-2xl" />
          <div className="min-w-0 flex-1">
            <p className="lf-head leading-tight text-foreground break-words">{name}</p>
            <p className="lf-head leading-tight text-primary">{priceOf(g.price, g.unit_code, g.currency)}</p>
            {each != null && <p className="lf-cap text-muted-foreground">{t('sale.means', { text: priceOf(each, g.base, g.currency) })}</p>}
            {g.score.rating_count > 0 && <ScoreMark average={g.score.rating_average} />}
          </div>
          <Switch checked={g.status === 'LIVE'} disabled={off} aria-label={t('sale.goods.visible', { name })} onCheckedChange={(on) => run(() => produceService.change(g.id, on ? 'RESUME' : 'PAUSE'))}
            className="h-8 w-14 shrink-0 [&>span]:h-7 [&>span]:w-7 [&>span]:data-[state=checked]:translate-x-6" />
        </div>
        <div>
          <div className="h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden="true"><span className="block h-full rounded-full bg-primary" style={{ width: `${g.total > 0 ? Math.min(100, (Number(g.left) / Number(g.total)) * 100) : 0}%` }} /></div>
          <p className="lf-lab pt-1 text-foreground">{soldOut ? t('sale.goods.soldOut') : t('sale.goods.left', { left: amountOf(g.left, g.unit_code), total: plainNumber(Number(g.total)) })}</p>
          {!soldOut && !g.shown && !g.asks && (stall === undefined || stall?.is_open) && <p className="lf-cap text-muted-foreground">{t('sale.goods.hidden')}</p>}
        </div>

        {(g.goods_choices?.length ?? 0) > 0 && !mineEdit && (
          <div className="space-y-2 rounded-[20px] bg-warning-soft p-3">
            <p className="lf-lab text-foreground">{t('sale.goods.which')}</p>
            <div className="grid grid-cols-2 gap-2">
              {g.goods_choices!.map((c) => (
                <button key={c.code} type="button" disabled={off} onClick={() => run(() => produceService.change(g.id, 'GOODS', c.code))} className="flex min-w-0 flex-col items-center gap-1 rounded-[18px] border border-border bg-card p-2 text-center active:scale-[0.98] disabled:opacity-60">
                  <GoodsImage goods={c} cropId={g.crop_id} className="h-16 w-20" />
                  <span className="lf-cap w-full break-words font-bold leading-tight text-foreground">{soldName({ goods: c, crop_id: g.crop_id })}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {g.asks && !mineEdit && (
          <div className="space-y-2 rounded-[20px] bg-warning-soft p-3">
            <p className="lf-lab text-foreground">{t(g.shown ? 'sale.goods.stillThere' : 'sale.goods.stillThereHidden')}</p>
            <div className="grid grid-cols-2 gap-2">
              <Button className="h-12 gap-1.5 whitespace-normal rounded-full px-2 text-base font-bold leading-tight" disabled={off} onClick={() => run(() => produceService.change(g.id, 'STILL_HERE'))}><Check className="h-5 w-5 shrink-0" aria-hidden="true" />{t('sale.goods.yesThere')}</Button>
              <Button variant="outline" className="h-12 whitespace-normal rounded-full px-2 text-base font-bold leading-tight" disabled={off} onClick={() => run(() => produceService.change(g.id, 'STOCK', '0'))}>{t('sale.goods.finished')}</Button>
            </div>
          </div>
        )}

        {mineEdit ? (
          <div className="space-y-2">
            <BigNumber id={`goods-${g.id}`} label={mineEdit.what === 'STOCK' ? t('sale.goods.howMuchLeft') : t(`sale.priceQ.${g.unit_code}`, { defaultValue: t('sale.priceQ.any', { unit: unitName(g.unit_code) }) })} value={mineEdit.value} onChange={(value) => setEdit({ ...mineEdit, value })}
              step={mineEdit.what === 'PRICE' && g.price >= 100 ? 10 : 1} caption={unitName(g.unit_code)} disabled={busy} />
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" className="h-12 rounded-full text-base font-bold" disabled={busy} onClick={() => setEdit(null)}>{t('provider.common.cancel')}</Button>
              <Button className="h-12 rounded-full text-base font-bold" disabled={off || typed == null || typed < 0 || (mineEdit.what === 'PRICE' && typed <= 0)}
                onClick={async () => { if (await run(() => produceService.change(g.id, mineEdit.what, String(typed)))) setEdit(null); }}>{t('sale.save')}</Button>
            </div>
          </div>
        ) : removing === g.id ? (
          <div className="space-y-2">
            <p className="lf-lab text-center text-foreground">{t('sale.goods.removeQuestion')}</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" className="h-12 rounded-full text-base font-bold" disabled={busy} onClick={() => setRemoving(null)}>{t('sale.no')}</Button>
              <Button className="h-12 rounded-full text-base font-bold" disabled={off} onClick={async () => { await run(() => produceService.change(g.id, 'END')); setRemoving(null); }}>{t('sale.goods.remove')}</Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button variant="outline" className="h-12 min-w-0 flex-1 whitespace-normal rounded-full px-2 text-base font-bold leading-tight" disabled={off} onClick={() => { setActionError(null); setEdit({ id: g.id, what: 'STOCK', value: String(Number(g.left)) }); }}>{t('sale.goods.changeStock')}</Button>
            <Button variant="outline" className="h-12 min-w-0 flex-1 whitespace-normal rounded-full px-2 text-base font-bold leading-tight" disabled={off} onClick={() => { setActionError(null); setEdit({ id: g.id, what: 'PRICE', value: String(Number(g.price)) }); }}>{t('sale.goods.changePrice')}</Button>
            <Button variant="outline" className="h-12 w-12 shrink-0 rounded-full p-0" disabled={off} aria-label={t('sale.goods.removeName', { name })} onClick={() => setRemoving(g.id)}><Trash2 className="h-5 w-5" aria-hidden="true" /></Button>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-4 pb-6">
      {hasDoor && (stall?.is_open ? (
        <section className="space-y-3 rounded-[28px] border-2 border-success bg-card p-3.5">
          <div className="flex items-center gap-3">
            <h2 className="lf-big min-w-0 flex-1 text-foreground">{t('sale.stall.open')}</h2>
            <Switch checked disabled={off} aria-label={t('sale.stall.switch')} onCheckedChange={() => run(() => produceService.openStall(false))} className="h-8 w-14 shrink-0 [&>span]:h-7 [&>span]:w-7 [&>span]:data-[state=checked]:translate-x-6" />
          </div>
          <ul className="lf-lab space-y-2 text-foreground">
            <li className="flex items-start gap-2.5"><MapPin className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />{[stall.place, stall.spot].filter(Boolean).join(' · ')}</li>
            <li className="flex items-start gap-2.5"><Clock className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />{weekdaysText(stall.weekdays)} · {hoursText(stall)}</li>
          </ul>
          {stall.rest_until && <p className="lf-lab rounded-[20px] bg-warning-soft p-3 text-foreground">{t('sale.stall.rest', { date: formatDay(stall.rest_until) })}</p>}
          <Button variant="outline" className="h-12 w-full whitespace-normal rounded-full px-3 text-base font-bold leading-tight" disabled={off} onClick={() => navigate(SALE_ROUTES.place)}>{t('sale.stall.change')}</Button>
        </section>
      ) : (
        <section className="space-y-3 rounded-[28px] bg-warning-soft p-3.5">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1"><h2 className="lf-big text-foreground">{t('sale.stall.closed')}</h2><p className="lf-lab text-foreground">{t('sale.stall.closedSub')}</p></div>
            <img src={THING_PICTURE.clock} alt="" className="h-[84px] w-[28%] shrink-0 object-contain" />
          </div>
          <Button className="h-14 w-full rounded-full text-lg font-bold" disabled={off} onClick={() => (!agreed ? navigate(rulesThen('FARMER', 'place')) : stall ? run(() => produceService.openStall(true)) : navigate(SALE_ROUTES.place))}>{t('sale.stall.start')}</Button>
          {stall && <Button variant="ghost" className="h-12 w-full whitespace-normal rounded-full px-3 text-base font-bold leading-tight" disabled={off} onClick={() => navigate(SALE_ROUTES.place)}>{t('sale.stall.change')}</Button>}
        </section>
      ))}

      {waiting.length + rate.length > 0 && (
        <ul className="space-y-2">
          {waiting.map((o) => orderRow(o, t('sale.order.customerWaits'), true))}
          {rate.map((o) => orderRow(o, t('sale.order.rateCustomer')))}
        </ul>
      )}
      {days.map(({ day, list }) => (
        <section key={day} className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 className="lf-head text-foreground">{dayText(day).name} · {dayText(day).date}</h2>
            <p className="lf-lab tabular-nums text-foreground">{t('sale.home.bookings', { count: list.length })} · {formatMoney(list.reduce((sum, o) => sum + Number(o.amount), 0), mine.currency)}</p>
          </div>
          <ul className="space-y-2">{list.map((o) => orderRow(o, [o.token ? t('sale.booking.token', { n: o.token }) : '', t(o.farmer_given_at ? 'sale.order.moneyWaits' : 'sale.order.giveGoods')].filter(Boolean).join(' · ')))}</ul>
        </section>
      ))}

      <section className="lf-paint lf-paint-sun p-3.5">
        <div className="flex items-center gap-1">
          <div className="min-w-0 flex-1">
            <h2 className="lf-big text-foreground">{t('sale.home.title')}</h2>
            {mine.score.rating_count > 0 && <ScoreMark average={mine.score.rating_average} className="pt-1" />}
          </div>
          <img src={THING_PICTURE.market} alt="" className="h-[108px] w-[42%] shrink-0 object-contain" />
        </div>
        <Button className="mt-3 h-14 w-full rounded-full text-lg font-bold" disabled={!isOnline} onClick={() => navigate(agreed ? SALE_ROUTES.add : rulesThen('FARMER', 'sell'))}><Plus className="mr-1.5 h-6 w-6 shrink-0" aria-hidden="true" />{t('sale.home.add')}</Button>
      </section>

      <SaveError message={actionError} />

      {mine.items.length > 0 ? (
        <section className="space-y-2.5">
          <h2 className="lf-head text-foreground">{t('sale.home.onSale')}</h2>
          <ul className="space-y-2.5">{mine.items.map(goodsCard)}</ul>
        </section>
      ) : (
        <p className="lf-lab px-2 text-center text-foreground">{t('sale.home.none')}</p>
      )}

      <button type="button" onClick={() => navigate(SALE_ROUTES.account)} className="lf-paint lf-paint-leaf flex w-full items-center gap-2 ps-4 text-start active:scale-[0.99]">
        <span className="min-w-0 flex-1 py-4">
          <span className="lf-head block text-foreground">{t('sale.account.title')}</span>
          <span className="lf-cap block text-foreground">{t('sale.account.sub')}</span>
        </span>
        <img src={THING_PICTURE.ledger} alt="" className="h-[88px] w-[34%] shrink-0 object-contain" />
      </button>
      {mine.agreed && <Button variant="ghost" className="h-12 w-full gap-2 rounded-full text-base font-bold" onClick={() => navigate(SALE_ROUTES.rules)}><ShieldCheck className="h-5 w-5" aria-hidden="true" />{t('sale.rules.link')}</Button>}

      {past.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="lf-head text-foreground">{t('sale.home.past')}</h2>
          <ul className="space-y-2">{past.slice(0, pastShown).map((o) => orderRow(o, t(statusKey(o))))}</ul>
          {past.length > pastShown && <Button variant="ghost" className="h-12 w-full rounded-full text-base font-bold" onClick={() => setPastShown((n) => n + PAST_STEP)}>{t('sale.more')}</Button>}
        </section>
      )}
    </div>
  );
}
