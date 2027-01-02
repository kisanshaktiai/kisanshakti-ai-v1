import { useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CalendarDays, Clock, MapPin, Package } from 'lucide-react';
import '@/living/living.css';
import { BigNumber, PrimaryAction, ProviderPage, Question, SaveError, TileGrid } from '@/components/provider/ProviderUi';
import { GoodsImage } from '@/components/sale/GoodsImage';
import { ScoreMark } from '@/components/sale/OrderParts';
import { useGoodsNames } from '@/hooks/useGoodsNames';
import { useNearGoods } from '@/hooks/useProduce';
import { produceService, SaleError } from '@/services/produceService';
import { dayValue, distanceText } from '@/lib/farmServicesText';
import { formatDay, formatMoney, numberOrNull } from '@/lib/providerText';
import { CUSTOMER_ROUTES, rulesThen } from '@/lib/saleRoutes';
import { amountOf, basePrice, bookingDays, dayText, hasAgreed, hoursText, inBase, priceOf, saleErrorMessage, shownPrice, unitName, unitPicture, weekdaysText } from '@/lib/saleText';
import { THING_PICTURE } from '@/lib/servicePictures';

/** One farmer's goods: when he sells, how much, which day, and the booking, which is fixed at once. */
export default function GoodsPage() {
  const { t } = useTranslation();
  const { itemId } = useParams();
  const navigate = useNavigate();
  const soldName = useGoodsNames();
  const { near, error, isOnline, reload } = useNearGoods();
  const id = useRef(crypto.randomUUID());
  const own = near?.mine?.find((i) => i.id === itemId) ?? null;
  const goods = own ?? near?.items.find((i) => i.id === itemId) ?? null;
  const [loose, setLoose] = useState(false);
  const [quantity, setQuantity] = useState('1');
  const [way, setWay] = useState<'PICKUP' | 'DELIVERY' | null>(null);
  const [day, setDay] = useState('');
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const main = goods ? shownPrice(goods) : null;
  const each = goods ? basePrice(goods.price, goods.base_per_unit) : null;
  // less than one whole unit is left: only the loose way remains
  const onlyLoose = !!goods && goods.sells_loose && Number(goods.stock_base) < Number(goods.base_per_unit);
  const isLoose = !!goods && goods.sells_loose && (loose || onlyLoose);
  const unit = goods ? (isLoose ? goods.base : goods.unit_code) : 'KG';
  const price = goods ? (isLoose ? each ?? goods.price : Number(goods.price)) : 0;
  const count = numberOrNull(quantity);
  const base = goods && count ? count * (isLoose ? 1 : Number(goods.base_per_unit)) : 0;
  const tooMuch = !!goods && base > Number(goods.stock_base);
  const mayBeHalf = ['KG', 'QUINTAL', 'TONNE', 'GRAM', 'LITRE'].includes(unit);
  const fine = count != null && count > 0 && !tooMuch && (mayBeHalf || Number.isInteger(count));
  const first = goods && goods.ready_on > dayValue(0) ? goods.ready_on : dayValue(0);
  const days = useMemo(() => (goods ? bookingDays(goods, near?.booking_days ?? 14) : []), [goods, near?.booking_days]);
  const neededOn = days.includes(day) ? day : days[0] ?? '';
  const chosenWay = way ?? (goods?.pickup ? 'PICKUP' : 'DELIVERY');

  const send = async () => {
    if (!goods || !count) return;
    if (!hasAgreed(near?.agreed)) { navigate(rulesThen('CUSTOMER', goods.id)); return; }
    setBusy(true); setSaveError(null);
    try {
      await produceService.order({ id: id.current, item_id: goods.id, quantity, loose: isLoose, way: chosenWay, needed_on: neededOn, seen_price: price });
      navigate(CUSTOMER_ROUTES.orders, { replace: true });
    } catch (e) {
      if (e instanceof SaleError && e.code === 'SALE_TERMS_NEEDED') { navigate(rulesThen('CUSTOMER', goods.id)); return; }
      setSaveError(saleErrorMessage(e));
      if (e instanceof SaleError && ['SALE_PRICE_CHANGED', 'SALE_STOCK_SHORT', 'SALE_ITEM_NOT_FOUND'].includes(e.code)) void reload();
    } finally { setBusy(false); }
  };

  return (
    <ProviderPage title={goods ? soldName(goods) : t('sale.customer.title')} backTo={CUSTOMER_ROUTES.home} pending={!near && !error && isOnline} loadError={!near ? error : null} onRetry={reload} isOnline={isOnline}
      footer={goods && !own ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3 px-1" aria-live="polite"><span className="lf-lab text-foreground">{fine ? amountOf(count!, unit) : ''}</span><span className="lf-big tabular-nums text-foreground">{fine ? formatMoney(Math.round(count! * price * 100) / 100, goods.currency) : ''}</span></div>
          <PrimaryAction busy={busy} disabled={!fine || !neededOn || !isOnline} onClick={send}>{t('sale.customer.book')}</PrimaryAction>
        </div>
      ) : undefined}>
      {near && !goods && <p className="lf-lab py-8 text-center text-foreground">{t('sale.errors.SALE_ITEM_NOT_FOUND')}</p>}
      {goods && (
        <div className="space-y-3.5">
          <section className="lf-paint lf-paint-leaf flex justify-center p-2"><GoodsImage goods={goods.goods} cropId={goods.crop_id} alt={soldName(goods)} className={goods.goods?.picture ? 'h-[180px] w-[220px]' : 'h-[180px] w-[180px] mix-blend-multiply'} /></section>
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <p className="lf-big text-primary">{priceOf(main!.price, main!.unit, goods.currency)}</p>
              {main!.perKilo && <p className="lf-lab text-foreground">{priceOf(goods.price, goods.unit_code, goods.currency)} · {amountOf(goods.base_per_unit, goods.base)}</p>}
            </div>
            <img src={unitPicture(goods.unit_code)} alt="" className="h-20 w-24 shrink-0 object-contain" />
          </div>
          <ul className="lf-lab space-y-2 rounded-[24px] border border-border bg-card p-3.5 text-foreground">
            <li className="flex items-start gap-2.5"><MapPin className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />{goods.place} · {distanceText(goods.distance_km)}</li>
            {goods.sale && <li className="flex items-start gap-2.5"><Clock className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" /><span className="min-w-0">{hoursText(goods.sale)}<span className="lf-cap block text-muted-foreground">{weekdaysText(goods.sale.weekdays)}</span></span></li>}
            {(!goods.sale || first > dayValue(0)) && <li className="flex items-start gap-2.5"><CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />{t('sale.customer.readyOn', { date: formatDay(first) })}</li>}
            <li className="flex items-start gap-2.5"><Package className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />{t('sale.customer.left', { amount: onlyLoose ? amountOf(Number(goods.stock_base), goods.base) : amountOf(goods.left, goods.unit_code) })}</li>
            <li className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-2"><span className="flex items-center gap-1.5">{t('sale.rating.goods')}<ScoreMark average={goods.score.rating_average} /></span><span className="flex items-center gap-1.5">{t('sale.rating.farmer')}<ScoreMark average={goods.farmer_score.farmer_average} /></span></li>
          </ul>

          {own && <p className="lf-lab rounded-[24px] bg-warning-soft p-3.5 text-center text-foreground">{t('sale.customer.ownNote')}</p>}

          {!own && goods.sells_loose && !onlyLoose && (
            <section className="space-y-2">
              <Question>{t('sale.customer.howTake')}</Question>
              <TileGrid label={t('sale.customer.howTake')} selected={[isLoose ? 'loose' : 'whole']} onToggle={(v) => { setLoose(v === 'loose'); setQuantity('1'); }}
                options={[{ value: 'whole', label: unitName(goods.unit_code), picture: unitPicture(goods.unit_code) }, { value: 'loose', label: unitName(goods.base), picture: unitPicture(goods.base) }]} />
            </section>
          )}
          {!own && (<>
          <BigNumber id="want" label={t('sale.customer.howMuch')} value={quantity} onChange={setQuantity} min={1} caption={[unitName(unit), base > 0 ? inBase(base, goods.base, unit) : ''].filter(Boolean).join(' · ')} disabled={busy} />
          {tooMuch && <p className="lf-cap text-center font-bold text-destructive">{t('sale.errors.SALE_STOCK_SHORT')}</p>}
          <section className="space-y-2">
            <Question>{t('sale.customer.whichDay')}</Question>
            {days.length > 0
              ? <TileGrid label={t('sale.customer.whichDay')} columns={3} selected={[neededOn]} onToggle={setDay} disabled={busy} options={days.map((d) => { const { name, date } = dayText(d); return { value: d, label: name, detail: date }; })} />
              : <p className="lf-lab rounded-[24px] bg-warning-soft p-3.5 text-foreground">{t('sale.customer.noDay')}</p>}
          </section>
          {goods.pickup && goods.delivery && (
            <section className="space-y-2">
              <Question>{t('sale.customer.how')}</Question>
              <TileGrid label={t('sale.customer.how')} selected={[chosenWay]} onToggle={(v) => setWay(v as 'PICKUP' | 'DELIVERY')}
                options={[{ value: 'PICKUP', label: t('sale.customer.way.PICKUP'), picture: THING_PICTURE.basket }, { value: 'DELIVERY', label: t('sale.customer.way.DELIVERY'), picture: THING_PICTURE.pickup }]} />
            </section>
          )}
          {!(goods.pickup && goods.delivery) && <p className="lf-lab text-center text-foreground">{t(`sale.customer.way.${chosenWay}`)}</p>}
          <SaveError message={saveError} />
          <p className="lf-cap px-2 text-center text-muted-foreground">{t('sale.customer.bookHint')} {t('sale.customer.payHint')}</p>
          </>)}
        </div>
      )}
    </ProviderPage>
  );
}
