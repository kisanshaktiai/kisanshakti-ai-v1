import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, LocateFixed, MapPin, Moon, Sun } from 'lucide-react';
import '@/living/living.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LocationPickerSection, type LocationValue } from '@/components/land/LocationPickerSection';
import { INPUT_CLASS, PrimaryAction, ProviderPage, Question, SaveError, TileGrid } from '@/components/provider/ProviderUi';
import { DayBar, TimeRow } from '@/components/provider/TimeRow';
import { useMySale, useSaleCatalogue } from '@/hooks/useProduce';
import { produceService, SaleError } from '@/services/produceService';
import LocationService from '@/services/LocationService';
import { weekdayName, weekdayShort } from '@/lib/providerText';
import { rulesThen, SALE_ROUTES } from '@/lib/saleRoutes';
import { hasAgreed, hoursText, saleErrorMessage } from '@/lib/saleText';
import { cn } from '@/lib/utils';

const SHOWN_ORDER = [1, 2, 3, 4, 5, 6, 0];
const OTHER = 'other';
/** Usual selling hours, offered with one tap; each can be moved afterwards. */
const USUAL = { morning: ['07:00', '10:00'], evening: ['17:00', '20:00'], wholeDay: ['08:00', '18:00'] } as const;
/** A point less sure than this is not worth saving. */
const PIN_METRES = 200;

/** Where and when the farmer sells. Saving opens his sale, and customers can book from then on. */
export default function SalePlace() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { mine, error, isOnline, reload } = useMySale();
  const { catalogue, error: placesError, reload: reloadPlaces } = useSaleCatalogue();
  const [form, setForm] = useState<{ land: string | null; spot: string; pin: { lat: number; lon: number } | null; weekdays: number[]; from: string; to: string } | null>(null);
  const [village, setVillage] = useState<LocationValue>({ country: 'India', country_code: 'IN' });
  const [finding, setFinding] = useState(false);
  const [pinFailed, setPinFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const places = catalogue?.places;
  useEffect(() => {
    if (form || !mine || !places) return;
    const s = mine.stall;
    const known = places.find((p) => p.land_id === s?.land_id)?.land_id;
    if (s && !s.land_id && s.village_id) setVillage((v) => ({ ...v, village: s.place, village_id: s.village_id! }));
    setForm({ land: known ?? (s?.village_id ? OTHER : places[0]?.land_id ?? OTHER), spot: s?.spot ?? '', pin: s?.has_pin && s.lat != null && s.lon != null ? { lat: s.lat, lon: s.lon } : null, weekdays: s?.weekdays ?? [0, 1, 2, 3, 4, 5, 6], from: s?.from ?? '', to: s?.to ?? '' });
  }, [form, mine, places]);
  const agreed = hasAgreed(mine?.agreed);
  useEffect(() => { if (mine && !agreed) navigate(rulesThen('FARMER', 'place'), { replace: true }); }, [mine, agreed, navigate]);

  const change = (next: Partial<NonNullable<typeof form>>) => setForm((f) => f && { ...f, ...next });
  const findMe = async () => {
    setFinding(true); setPinFailed(false);
    try {
      const here = await LocationService.getCurrentLocation(true);
      // only the phone's own reading; the service falls back to the profile's village when it has none
      if (here?.source === 'gps' && here.accuracy <= PIN_METRES) change({ pin: { lat: here.lat, lon: here.lon } }); else setPinFailed(true);
    } catch { setPinFailed(true); } finally { setFinding(false); }
  };
  const other = form?.land === OTHER;
  const timeFine = !!form && !!form.from && !!form.to && form.to > form.from;
  const ready = !!form && timeFine && form.weekdays.length > 0 && (other ? !!village.village_id : !!form.land);
  const booked = mine?.orders.filter((o) => o.status === 'ACCEPTED' && !o.farmer_given_at).length ?? 0;
  const usual = form ? (Object.keys(USUAL) as (keyof typeof USUAL)[]).filter((k) => USUAL[k][0] === form.from && USUAL[k][1] === form.to) : [];

  const save = async () => {
    if (!form) return;
    setBusy(true); setSaveError(null);
    try {
      await produceService.saveStall({ land_id: other ? null : form.land, village_id: other ? village.village_id ?? null : null, spot: form.spot, lat: form.pin?.lat ?? null, lon: form.pin?.lon ?? null, weekdays: form.weekdays, from: form.from, to: form.to });
      navigate(SALE_ROUTES.home, { replace: true });
    } catch (e) {
      if (e instanceof SaleError && e.code === 'SALE_TERMS_NEEDED') navigate(rulesThen('FARMER', 'place'));
      else setSaveError(saleErrorMessage(e));
    } finally { setBusy(false); }
  };
  const loadError = (!mine ? error : null) ?? (!catalogue ? placesError : null);

  return (
    <ProviderPage title={t('sale.stall.title')} backTo={SALE_ROUTES.home} pending={!form && !loadError && isOnline} loadError={loadError} onRetry={() => { void reload(); void reloadPlaces(); }} isOnline={isOnline}
      footer={form ? <PrimaryAction icon={Check} busy={busy} disabled={!ready || !isOnline} onClick={save}>{t(mine?.stall?.is_open ? 'sale.save' : 'sale.stall.start')}</PrimaryAction> : undefined}>
      {form && (
        <div className="space-y-5">
          {booked > 0 && <p className="lf-lab rounded-[24px] bg-warning-soft p-3.5 text-foreground">{t('sale.stall.booked', { count: booked })}</p>}

          <section className="space-y-2">
            <Question>{t('sale.stall.where')}</Question>
            {places && places.length > 0 && (
              <TileGrid label={t('sale.stall.where')} selected={form.land ? [form.land] : []} onToggle={(land) => change({ land, pin: land === form.land ? form.pin : null })}
                options={[...places.map((p) => ({ value: p.land_id, label: p.land_name || p.village, detail: p.village })), { value: OTHER, label: t('sale.stall.otherVillage') }]} />
            )}
            {other && <LocationPickerSection value={village} onChange={(v) => { setVillage(v); if (v.village_id !== village.village_id) change({ pin: null }); }} hideHeading />}
            <label htmlFor="spot" className="lf-lab block pt-1 text-foreground">{t('sale.stall.spot')}</label>
            <Input id="spot" value={form.spot} maxLength={80} placeholder={t('sale.stall.spotExample')} onChange={(e) => change({ spot: e.target.value })} className={INPUT_CLASS} disabled={busy} />
            <div className="space-y-2 rounded-[24px] border border-border bg-card p-3.5">
              <p className="lf-cap flex items-start gap-2.5 text-foreground"><MapPin className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />{t(form.pin ? 'sale.stall.pinDone' : 'sale.stall.pinWhy')}</p>
              <Button variant="outline" className="h-12 w-full gap-2 whitespace-normal rounded-full px-3 text-base font-bold leading-tight" disabled={finding || busy} onClick={findMe}>{form.pin ? <Check className="h-5 w-5 shrink-0 text-success" aria-hidden="true" /> : <LocateFixed className="h-5 w-5 shrink-0" aria-hidden="true" />}{t(finding ? 'sale.stall.pinFinding' : form.pin ? 'sale.stall.pinAgain' : 'sale.stall.pin')}</Button>
              {pinFailed && <p className="lf-cap font-bold text-destructive">{t('sale.stall.pinFailed')}</p>}
            </div>
            <p className="lf-cap text-muted-foreground">{t('sale.stall.spotPrivate')}</p>
          </section>

          <section className="space-y-2">
            <Question>{t('sale.stall.days')}</Question>
            <div role="group" aria-label={t('sale.stall.days')} className="grid grid-cols-7 gap-1">
              {SHOWN_ORDER.map((day) => {
                const on = form.weekdays.includes(day);
                return (
                  <button key={day} type="button" aria-pressed={on} aria-label={weekdayName(day)} disabled={busy} onClick={() => change({ weekdays: on ? form.weekdays.filter((d) => d !== day) : [...form.weekdays, day] })}
                    className={cn('flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-2xl border-2 text-xs font-bold active:scale-95 min-[360px]:text-sm', on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground')}>
                    {on ? <Check className="h-5 w-5" aria-hidden="true" /> : <span className="h-5" aria-hidden="true" />}
                    <span className="whitespace-nowrap">{weekdayShort(day)}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-2">
            <Question>{t('sale.stall.time')}</Question>
            <TileGrid label={t('sale.stall.time')} columns={3} selected={usual} onToggle={(k) => { const [from, to] = USUAL[k as keyof typeof USUAL]; change({ from, to }); }} disabled={busy}
              options={(Object.keys(USUAL) as (keyof typeof USUAL)[]).map((k) => ({ value: k, label: t(`sale.stall.usual.${k}`) }))} />
            <div className="space-y-3 rounded-[28px] border border-border bg-card p-4">
              <DayBar start={form.from} end={form.to} />
              <TimeRow id="sale-from" icon={Sun} label={t('sale.stall.from')} value={form.from} onChange={(from) => change({ from })} disabled={busy} />
              <TimeRow id="sale-to" icon={Moon} label={t('sale.stall.to')} value={form.to} onChange={(to) => change({ to })} disabled={busy} />
              {form.from && form.to && (timeFine
                ? <p className="lf-ink lf-head lf-ink-key rounded-full px-4 py-2 text-center" aria-live="polite">{hoursText(form)}</p>
                : <p className="lf-cap text-center font-bold text-destructive">{t('sale.errors.SALE_TIME_INVALID')}</p>)}
            </div>
          </section>
          <SaveError message={saveError} />
        </div>
      )}
    </ProviderPage>
  );
}
