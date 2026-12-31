import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Lock, Search } from 'lucide-react';
import '@/living/living.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CropImage } from '@/components/crops/CropImage';
import { LocationPickerSection, type LocationValue } from '@/components/land/LocationPickerSection';
import { BigNumber, INPUT_CLASS, PrimaryAction, ProviderPage, Question, SaveError, TileGrid } from '@/components/provider/ProviderUi';
import { useCropNames } from '@/hooks/useCropNames';
import { useLands } from '@/hooks/useLands';
import { useMarketPriceIntelligence } from '@/hooks/useMarketPriceIntelligence';
import { useSaleCatalogue } from '@/hooks/useProduce';
import { produceService } from '@/services/produceService';
import { loadCropIndex, resolveCrop } from '@/lib/cropNames';
import { dayValue } from '@/lib/farmServicesText';
import { formatDay, formatMoney, numberOrNull } from '@/lib/providerText';
import { SALE_ROUTES } from '@/lib/saleRoutes';
import { amountOf, basePrice, inBase, mandiRates, priceOf, saleErrorMessage, unitName, unitPicture, type MandiRate } from '@/lib/saleText';
import { THING_PICTURE } from '@/lib/servicePictures';
import { cn } from '@/lib/utils';

const STEPS = 4;
/** Crops shown of a group before "more". */
const GROUP_SHOWN = 6;

/** Nearest mandis' wholesale rate per kilo for this crop; empty when the feed has no sure match. */
function useMandiRates(cropId: string | null, quintalNames: string[] | undefined) {
  const { fetchCrops, fetchRankedPrices } = useMarketPriceIntelligence();
  const { lands } = useLands();
  const land = (lands as { center_lat?: number | null; center_lon?: number | null; district?: string | null }[] | undefined)?.find((l) => l.center_lat != null && l.center_lon != null);
  const lat = land?.center_lat ?? undefined, lon = land?.center_lon ?? undefined, district = land?.district ?? undefined;
  const [rates, setRates] = useState<MandiRate[]>([]);
  useEffect(() => {
    let live = true;
    setRates([]);
    if (!cropId || !quintalNames?.length) return;
    (async () => {
      const [names] = await Promise.all([fetchCrops() as Promise<string[]>, loadCropIndex()]);
      // two names for one crop (paddy and rice) are two different goods, so then no rate is compared
      const same = (names ?? []).filter((n) => resolveCrop(n)?.id === cropId);
      if (!live || same.length !== 1) return;
      const { data } = await fetchRankedPrices({ crop: same[0], lat, lon, district, limit: 60 });
      if (live) setRates(mandiRates(data ?? [], quintalNames));
    })().catch(() => { /* the price can be set without it */ });
    return () => { live = false; };
  }, [cropId, quintalNames, lat, lon, district, fetchCrops, fetchRankedPrices]);
  return rates;
}

/**
 * Puts goods on sale in four steps, one question at a time: what, how much
 * (in the farmer's own measure), the price beside the mandi's, when and how.
 * A crate, sack or box has no fixed weight, so he is asked how many kilos it
 * holds; the price per kilo is worked out and shown at once.
 */
export default function SellGoods() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const cropName = useCropNames();
  const { catalogue, error, isOnline, reload } = useSaleCatalogue();
  const id = useRef(crypto.randomUUID());
  const [step, setStep] = useState(1);
  const [query, setQuery] = useState('');
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  const [cropId, setCropId] = useState<string | null>(null);
  const [unit, setUnit] = useState<string | null>(null);
  const [allUnits, setAllUnits] = useState(false);
  const [kilos, setKilos] = useState('');
  const [quantity, setQuantity] = useState('');
  const [price, setPrice] = useState('');
  const [readyOn, setReadyOn] = useState(dayValue(0));
  const [otherDay, setOtherDay] = useState(false);
  const [ways, setWays] = useState<string[]>(['PICKUP']);
  const [loose, setLoose] = useState(false);
  const [landId, setLandId] = useState<string | null>(null);
  const [place, setPlace] = useState<LocationValue>({ country: 'India', country_code: 'IN' });
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const crop = catalogue?.crops.find((c) => c.id === cropId) ?? null;
  const unitRow = catalogue?.units.find((u) => u.code === unit) ?? null;
  const asksKilos = !!unitRow && unitRow.base_per_unit == null;
  const kg = numberOrNull(kilos), count = numberOrNull(quantity), rupees = numberOrNull(price);
  const perUnit = unitRow ? unitRow.base_per_unit ?? kg : null;
  const wholeOnly = !!unitRow && unitRow.base !== 'KG';
  const countFine = count != null && count > 0 && (!wholeOnly || Number.isInteger(count * (perUnit ?? 1)));
  const kilosFine = !asksKilos || (kg != null && kg > 0 && kg <= (catalogue?.max_kg_per_unit ?? 0));
  const total = countFine && kilosFine && perUnit ? count! * perUnit : null;
  const each = rupees != null && perUnit ? basePrice(rupees, perUnit) : null;
  const perBase = each ?? rupees;
  const rates = useMandiRates(step >= 2 ? cropId : null, catalogue?.mandi_quintal_names);
  const currency = catalogue?.currency ?? 'INR';
  const name = cropName(null, cropId);

  const groups = useMemo(() => {
    const words = query.trim().toLocaleLowerCase();
    const map = new Map<string, string[]>();
    for (const c of catalogue?.crops ?? []) {
      if (words && !cropName(null, c.id).toLocaleLowerCase().includes(words)) continue;
      map.set(c.group, [...(map.get(c.group) ?? []), c.id]);
    }
    return [...map];
  }, [catalogue, query, cropName]);

  const pickCrop = (next: string, land?: string) => {
    if (next !== cropId) { setUnit(null); setKilos(''); setQuantity(''); setPrice(''); setAllUnits(false); }
    setCropId(next);
    // the field it grew in, when customers can be told its village; else his first place
    const places = catalogue?.places ?? [];
    setLandId(places.find((p) => p.land_id === land)?.land_id ?? places[0]?.land_id ?? null);
    setStep(2);
  };
  const pickUnit = (code: string) => { if (code !== unit) { setUnit(code); setKilos(''); setQuantity(''); setPrice(''); setLoose(false); } };

  const save = async () => {
    if (!crop || !unitRow) return;
    setBusy(true); setSaveError(null);
    try {
      await produceService.add({
        id: id.current, crop_id: crop.id, land_id: landId, village_id: landId ? null : place.village_id ?? null,
        unit_code: unitRow.code, kg_per_unit: asksKilos ? kilos : null, quantity, price, sells_loose: loose,
        ready_on: readyOn, pickup: ways.includes('PICKUP'), delivery: ways.includes('DELIVERY'),
      });
      navigate(SALE_ROUTES.home, { replace: true });
    } catch (e) { setSaveError(saleErrorMessage(e)); } finally { setBusy(false); }
  };

  const back = () => { setSaveError(null); if (step > 1) setStep(step - 1); else navigate(SALE_ROUTES.home); };
  const goTo = (next: number) => { setStep(next); document.querySelector('main')?.scrollTo({ top: 0 }); };
  const footer = step === 2 ? <PrimaryAction disabled={!total} onClick={() => goTo(3)}>{t('provider.common.next')}</PrimaryAction>
    : step === 3 ? <PrimaryAction disabled={!rupees || rupees <= 0} onClick={() => goTo(4)}>{t('provider.common.next')}</PrimaryAction>
    : step === 4 ? <PrimaryAction icon={Check} busy={busy} disabled={!isOnline || ways.length === 0 || !readyOn || !(landId || place.village_id)} onClick={save}>{t('sale.home.add')}</PrimaryAction> : undefined;

  const strip = (picture: React.ReactNode, line: string) => (
    <section className="lf-paint lf-paint-leaf flex items-center gap-2 ps-4">
      <div className="min-w-0 flex-1 py-3"><p className="lf-head text-foreground break-words">{name}</p><p className="lf-lab text-foreground">{line}</p></div>
      <span className="grid h-[88px] w-[34%] shrink-0 place-items-center">{picture}</span>
    </section>
  );
  const cropTile = (c: string) => (
    <button key={c} type="button" onClick={() => pickCrop(c)} className="flex min-w-0 flex-col items-center gap-1 rounded-[20px] border border-border bg-card px-1.5 py-2 text-center active:scale-[0.98]">
      <CropImage cropId={c} cropName={cropName(null, c)} thumbOnly className="h-[68px] w-[68px]" />
      <span className="lf-cap w-full break-words font-bold leading-tight text-foreground">{cropName(null, c)}</span>
    </button>
  );

  const mainUnits = crop?.units ?? [];
  const shownUnits = (catalogue?.units ?? []).filter((u) => allUnits || mainUnits.includes(u.code) || u.code === unit)
    .sort((a, b) => { const at = (c: string) => { const i = mainUnits.indexOf(c); return i < 0 ? 99 : i; }; return at(a.code) - at(b.code); });
  const top = Math.max(perBase ?? 0, ...rates.map((r) => r.price));
  const bars = [...rates.map((r) => ({ label: r.market, price: r.price, mine: false })), ...(perBase ? [{ label: t('sale.price.yours'), price: perBase, mine: true }] : [])].sort((a, b) => b.price - a.price);
  const days = [dayValue(0), dayValue(1)];

  return (
    <ProviderPage title={t(`sale.step.${step}`)} onBack={back} step={{ current: step, total: STEPS }} footer={footer} pending={!catalogue && !error && isOnline} loadError={!catalogue ? error : null} onRetry={reload} isOnline={isOnline}>
      {catalogue && step === 1 && (
        <div className="space-y-4">
          <label className="flex h-14 items-center gap-3 rounded-full border-2 border-input bg-card px-4">
            <Search className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('sale.what.search')} aria-label={t('sale.what.search')} className="min-w-0 flex-1 bg-transparent text-lg text-foreground outline-none placeholder:text-muted-foreground" />
          </label>
          {!query.trim() && catalogue.mine.length > 0 && (
            <section className="space-y-2">
              <Question>{t('sale.what.mine')}</Question>
              <div className="grid grid-cols-2 gap-2.5">
                {catalogue.mine.map((m) => (
                  <button key={m.crop_id} type="button" onClick={() => pickCrop(m.crop_id, m.land_id)} className="lf-paint lf-paint-leaf flex min-h-[132px] min-w-0 flex-col p-3 text-start active:scale-[0.98]">
                    <span className="lf-head leading-tight text-foreground break-words">{cropName(null, m.crop_id)}</span>
                    <span className="lf-cap leading-tight text-foreground">{t(m.harvested ? 'sale.what.harvested' : 'sale.what.growing')}</span>
                    <CropImage cropId={m.crop_id} cropName="" className="ms-auto mt-auto h-16 w-16 rounded-2xl mix-blend-multiply" />
                  </button>
                ))}
              </div>
            </section>
          )}
          {groups.map(([group, crops]) => {
            const open = !!query.trim() || openGroups.includes(group) || crops.length <= GROUP_SHOWN;
            return (
              <section key={group} className="space-y-2">
                <Question>{t(`sale.group.${group}`, { defaultValue: group })}</Question>
                <div className="grid grid-cols-3 gap-2">
                  {(open ? crops : crops.slice(0, GROUP_SHOWN - 1)).map(cropTile)}
                  {!open && (
                    <button type="button" onClick={() => setOpenGroups((g) => [...g, group])} className="lf-lab grid min-h-[112px] place-items-center rounded-[20px] border border-border bg-card px-1 text-primary active:scale-[0.98]">
                      {t('sale.what.more', { count: crops.length - GROUP_SHOWN + 1 })}
                    </button>
                  )}
                </div>
              </section>
            );
          })}
          {groups.length === 0 && <p className="lf-lab py-6 text-center text-foreground">{t('sale.what.none')}</p>}
        </div>
      )}

      {catalogue && crop && step === 2 && (
        <div className="space-y-3.5">
          {strip(<CropImage cropId={crop.id} cropName="" className="h-20 w-20 mix-blend-multiply" />, t('sale.qty.question'))}
          <TileGrid label={t('sale.qty.question')} columns={3} selected={unit ? [unit] : []} onToggle={pickUnit} options={shownUnits.map((u) => ({ value: u.code, label: unitName(u.code, u.label_en), picture: unitPicture(u.code) }))} />
          {!allUnits && <Button variant="ghost" className="h-12 w-full rounded-full text-base font-bold text-primary" onClick={() => setAllUnits(true)}>{t('sale.qty.other')}<ChevronDown className="ml-1.5 h-5 w-5" aria-hidden="true" /></Button>}
          {unitRow && (
            <>
              {asksKilos && <BigNumber id="kilos" label={t(`sale.kilosIn.${unitRow.code}`, { defaultValue: t('sale.kilosIn.any', { unit: unitName(unitRow.code) }) })} value={kilos} onChange={setKilos} caption={unitName('KG')} />}
              {asksKilos && kg != null && !kilosFine && <p className="lf-cap text-center font-bold text-destructive">{t('sale.qty.kilosMax', { max: catalogue.max_kg_per_unit })}</p>}
              <BigNumber id="quantity" label={t('sale.qty.howMany')} value={quantity} onChange={setQuantity} step={unitRow.code === 'KG' ? 5 : 1} caption={unitName(unitRow.code, unitRow.label_en)} />
              {total != null && (
                <section className="lf-ink rounded-[24px] p-3.5 text-center" aria-live="polite">
                  <p className="lf-cap lf-ink-soft">{t('sale.qty.total')}</p>
                  <p className="lf-big lf-ink-key">{amountOf(count!, unitRow.code)}</p>
                  {inBase(total, unitRow.base, unitRow.code) && <p className="lf-lab">{t('sale.means', { text: inBase(total, unitRow.base, unitRow.code) })}</p>}
                </section>
              )}
            </>
          )}
        </div>
      )}

      {catalogue && crop && unitRow && total != null && step === 3 && (
        <div className="space-y-3.5">
          {strip(<img src={unitPicture(unitRow.code)} alt="" className="h-20 w-full object-contain" />, [amountOf(count!, unitRow.code), inBase(total, unitRow.base, unitRow.code)].filter(Boolean).join(' · '))}
          <BigNumber id="price" label={t(`sale.priceQ.${unitRow.code}`, { defaultValue: t('sale.priceQ.any', { unit: unitName(unitRow.code) }) })} value={price} onChange={setPrice} step={(rupees ?? 0) >= 100 ? 10 : 1}
            caption={asksKilos ? t('sale.price.holds', { unit: amountOf(1, unitRow.code), kilos: amountOf(kg!, 'KG') }) : unitName(unitRow.code, unitRow.label_en)} />
          {each != null && <p className="lf-ink lf-head lf-ink-key rounded-full px-4 py-2 text-center" aria-live="polite">{priceOf(each, unitRow.base, currency)}</p>}
          {unitRow.base === 'KG' && rates.length > 0 && (
            <section className="space-y-2 rounded-[26px] border border-border bg-card p-3.5">
              <div><h2 className="lf-head text-foreground">{t('sale.price.mandi')}</h2><p className="lf-cap text-muted-foreground">{t('sale.price.mandiSub', { date: formatDay(rates.reduce((d, r) => (r.date > d ? r.date : d), rates[0].date)) })}</p></div>
              <ul className="space-y-2">
                {bars.map((b) => (
                  <li key={b.label + b.mine} className={cn('grid grid-cols-[minmax(0,34%)_1fr_auto] items-center gap-2', b.mine ? 'font-extrabold' : 'font-semibold')}>
                    <span className="lf-cap leading-tight text-foreground break-words" style={{ fontWeight: 'inherit' }}>{b.label}</span>
                    <span className="block h-5"><span className={cn('block h-full rounded-lg', b.mine ? 'bg-primary' : 'bg-foreground/15')} style={{ width: `${Math.max(6, (b.price / top) * 100)}%` }} /></span>
                    <span className="lf-lab min-w-[3.2rem] text-end tabular-nums text-foreground" style={{ fontWeight: 'inherit' }}>{formatMoney(b.price, currency)}</span>
                  </li>
                ))}
              </ul>
              <p className="lf-cap text-muted-foreground">{t('sale.price.mandiNote')}</p>
            </section>
          )}
          {!!rupees && rupees > 0 && (
            <section className="lf-paint lf-paint-sun flex items-center gap-2 ps-4">
              <div className="min-w-0 flex-1 py-3"><p className="lf-lab text-foreground">{t('sale.price.allSold')}</p><p className="lf-big tabular-nums text-foreground">{formatMoney(Math.round(count! * rupees), currency)}</p></div>
              <img src={THING_PICTURE.money} alt="" className="h-[84px] w-[32%] shrink-0 object-contain" />
            </section>
          )}
        </div>
      )}

      {catalogue && crop && unitRow && step === 4 && (
        <div className="space-y-4">
          {strip(<img src={unitPicture(unitRow.code)} alt="" className="h-20 w-full object-contain" />, `${amountOf(count ?? 0, unitRow.code)} · ${priceOf(rupees ?? 0, unitRow.code, currency)}`)}
          <section className="space-y-2">
            <Question>{t('sale.give.when')}</Question>
            <TileGrid label={t('sale.give.when')} columns={3} selected={[otherDay ? 'other' : readyOn]} onToggle={(v) => { if (v === 'other') setOtherDay(true); else { setOtherDay(false); setReadyOn(v); } }}
              options={[{ value: days[0], label: t('sale.give.today') }, { value: days[1], label: t('sale.give.tomorrow') }, { value: 'other', label: t('sale.give.otherDay') }]} />
            {otherDay && <Input type="date" aria-label={t('sale.give.otherDay')} value={readyOn} min={dayValue(0)} max={dayValue(catalogue.horizon_days)} onChange={(e) => setReadyOn(e.target.value)} className={INPUT_CLASS} />}
          </section>
          <section className="space-y-2">
            <Question>{t('sale.give.how')}</Question>
            <TileGrid label={t('sale.give.how')} selected={ways} onToggle={(v) => setWays((w) => (w.includes(v) ? w.filter((x) => x !== v) : [...w, v]))}
              options={[{ value: 'PICKUP', label: t('sale.way.PICKUP'), picture: THING_PICTURE.basket }, { value: 'DELIVERY', label: t('sale.way.DELIVERY'), picture: THING_PICTURE.pickup }]} />
          </section>
          {each != null && (
            <section className="space-y-2">
              <Question>{t('sale.give.least')}</Question>
              <TileGrid label={t('sale.give.least')} selected={[loose ? 'loose' : 'whole']} onToggle={(v) => setLoose(v === 'loose')}
                options={[{ value: 'whole', label: amountOf(1, unitRow.code), picture: unitPicture(unitRow.code) }, { value: 'loose', label: t(`sale.give.loose.${unitRow.base}`), detail: priceOf(each, unitRow.base, currency), picture: unitPicture(unitRow.base) }]} />
            </section>
          )}
          {catalogue.places.length > 1 && (
            <section className="space-y-2">
              <Question>{t('sale.give.where')}</Question>
              <TileGrid label={t('sale.give.where')} selected={landId ? [landId] : []} onToggle={setLandId} options={catalogue.places.map((p) => ({ value: p.land_id, label: p.land_name || p.village, detail: p.village }))} />
            </section>
          )}
          {catalogue.places.length === 0 && (
            <section className="space-y-2">
              <Question hint={t('sale.give.villageHint')}>{t('sale.give.village')}</Question>
              <LocationPickerSection value={place} onChange={setPlace} hideHeading />
            </section>
          )}
          <p className="lf-ink lf-lab flex items-start gap-3 rounded-[24px] p-3.5"><Lock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />{t('sale.give.private')}</p>
          <SaveError message={saveError} />
        </div>
      )}
    </ProviderPage>
  );
}
