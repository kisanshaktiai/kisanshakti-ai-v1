import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, ChevronDown, Lock, MapPinOff, Phone, TreePine } from 'lucide-react';
import '@/living/living.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/layout/EmptyState';
import {
  BigNumber, INPUT_CLASS, PrimaryAction, ProviderPage, Question, SaveError, TileGrid,
} from '@/components/provider/ProviderUi';
import { LandSwitch } from '@/components/services/LandSwitch';
import { useLands } from '@/hooks/useLands';
import { readChosenLand } from '@/living/useChosenLand';
import { useOfflineStatus } from '@/hooks/useOfflineStatus';
import { useServiceCatalogue } from '@/hooks/useServiceCatalogue';
import { useServiceIcons } from '@/hooks/useServiceIcons';
import { useFarmServicesStore } from '@/stores/farmServicesStore';
import { farmServicesService, type FarmRequestInput } from '@/services/farmServicesService';
import { nurseryPhotoUrl } from '@/services/nurseryPhotoService';
import { FARM_SERVICES_ROUTES } from '@/lib/farmServicesRoutes';
import { amountText, dayParts, dayValue, estimateWithMinimum, farmServicesErrorMessage, rateText } from '@/lib/farmServicesText';
import { catalogueLabel, formatDay, formatMoney } from '@/lib/providerText';
import { LAND_PICTURE, servicePicture } from '@/lib/servicePictures';
import { hapticFeedback } from '@/lib/haptics';
import { cn } from '@/lib/utils';

/** The land unit a land's own size is kept in. */
const LAND_SIZE_UNIT = 'PER_ACRE';
/** Kinds of work shown before "more": two rows of three pictures. */
const FIRST_WORKS = 6;

type DayChoice = 'today' | 'tomorrow' | 'other';

interface LandOption { id: string; name: string; acres: number; located: boolean; }

/**
 * Ask for work: which land, which day, how much. Every answer starts filled
 * in (the first land, tomorrow, the land's own size), so most farmers only
 * read and press Send. The same three questions serve a provider's service, a
 * request to every provider near the land, and plants from a nursery.
 */
export default function AskForWork() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isOnline = useOfflineStatus();
  const draft = useFarmServicesStore((s) => s.draft);
  const { lands, isLoading } = useLands();
  const { catalogue, error: catalogueError } = useServiceCatalogue();
  const iconFor = useServiceIcons();

  const landOptions: LandOption[] = useMemo(
    () => (lands ?? [])
      .filter((l) => !!l.id)
      .map((l) => ({
        id: String(l.id), name: l.name, acres: Number(l.area_acres) || 0,
        located: l.center_lat != null && l.center_lon != null,
      })),
    [lands],
  );
  const usable = landOptions.filter((l) => l.located);

  const plant = draft?.plant;
  const firstDay = plant?.firstReadyDate && plant.availableNow === 0 && plant.firstReadyDate > dayValue(0)
    ? plant.firstReadyDate : null;

  const [landId, setLandId] = useState('');
  const [category, setCategory] = useState(draft?.service?.categoryCode ?? draft?.categories?.[0]?.code ?? '');
  const [showAllWorks, setShowAllWorks] = useState(false);
  const [day, setDay] = useState<DayChoice>(firstDay ? 'other' : 'tomorrow');
  const [otherDate, setOtherDate] = useState(firstDay ?? dayValue(2));
  const [quantity, setQuantity] = useState('');
  const [touched, setTouched] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unit = draft?.kind === 'NURSERY'
    ? plant?.unit ?? ''
    : draft?.service?.unit ?? draft?.categories?.find((c) => c.code === category)?.unit ?? '';
  const rate = draft?.kind === 'NURSERY' ? plant?.price ?? null : draft?.service?.rate ?? null;
  const currency = plant?.currency ?? draft?.service?.currency ?? 'INR';
  const land = usable.find((l) => l.id === landId);
  const unitRow = catalogue?.pricingUnits.find((u) => u.code === unit);
  const unitName = catalogueLabel('unit', unit, unitRow?.label_en);
  // Square metres in the unit asked and in the unit lands are measured in, from the catalogue.
  const unitSqm = Number(unitRow?.area_sqm) || 0;
  const landSqm = Number(catalogue?.pricingUnits.find((u) => u.code === LAND_SIZE_UNIT)?.area_sqm) || 0;
  const perArea = unitSqm > 0;
  // A rate settled by talking has no amount to ask; the provider answers with his rate.
  const openRate = !!unitRow?.is_negotiable;
  const landAmount = land && perArea && landSqm > 0 && land.acres > 0
    ? Math.round(((land.acres * landSqm) / unitSqm) * 100) / 100
    : null;

  // On a small field one tap changes the amount a little, on a bigger one by half a unit.
  const areaStep = landAmount != null && landAmount < 2 ? 0.1 : 0.5;

  // A located land is chosen for the farmer: the one he is looking at in the app, else the first.
  useEffect(() => {
    if (landId || usable.length === 0) return;
    // start on the land the farmer is already looking at in the app, when it can be used here
    const chosen = readChosenLand();
    setLandId(usable.find((l) => l.id === chosen)?.id ?? usable[0].id);
  }, [landId, usable]);

  // Until the farmer changes it, the amount follows the land (area work) or the smallest order (plants).
  useEffect(() => {
    if (touched || !draft) return;
    if (draft.kind === 'NURSERY') {
      setQuantity(String(Math.max(plant?.minOrder ?? 1, Math.min(100, plant?.availableNow || 100))));
      return;
    }
    setQuantity(landAmount != null ? String(landAmount) : '1');
  }, [touched, draft, plant, landAmount]);

  if (!draft) return <Navigate to={FARM_SERVICES_ROUTES.home} replace />;

  const neededDate = day === 'today' ? dayValue(0) : day === 'tomorrow' ? dayValue(1) : otherDate;
  const amount = openRate ? 1 : Number(quantity);
  const amountValid = openRate || (quantity.trim() !== '' && amount > 0 && (draft.kind !== 'NURSERY' || Number.isInteger(amount)));
  const dateValid = !!neededDate && neededDate >= dayValue(0);
  const canSend = !!landId && !!unit && amountValid && dateValid && (draft.kind === 'NURSERY' || !!category) && !sending && isOnline;
  const cost = amountValid && !openRate ? estimateWithMinimum(amount, unit, rate, unit, draft.service?.minCharge) : null;
  const FamilyIcon = iconFor(category || draft.familyCode, draft.familyCode);
  const backTo = draft.kind === 'NURSERY' && draft.provider
    ? FARM_SERVICES_ROUTES.store(draft.provider.accountId)
    : FARM_SERVICES_ROUTES.family(draft.familyCode);

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    setError(null);
    const input: FarmRequestInput = {
      kind: draft.kind, land_id: landId, needed_date: neededDate, quantity: amount,
      ...(draft.kind === 'NURSERY'
        ? { nursery_product_id: plant?.productId }
        : draft.service
          ? { provider_service_id: draft.service.id }
          : { category_code: category, quantity_unit: unit }),
    };
    try {
      await farmServicesService.createRequest(input);
      useFarmServicesStore.getState().setDraft(null);
      navigate(FARM_SERVICES_ROUTES.requests, { replace: true, state: { sent: true } });
    } catch (e) {
      setError(farmServicesErrorMessage(e));
      setSending(false);
    }
  };

  const picture = servicePicture(category || draft.familyCode, draft.familyCode);
  // The kinds of work to choose from: the first few, with the chosen one always among them.
  const allWorks = draft.categories ?? [];
  const firstWorks = showAllWorks ? allWorks : allWorks.filter((c, i) => i < FIRST_WORKS || c.code === category);
  const days: { value: DayChoice; label: string; date: string }[] = [
    { value: 'today', label: t('farmServices.ask.today'), date: dayValue(0) },
    { value: 'tomorrow', label: t('farmServices.ask.tomorrow'), date: dayValue(1) },
    { value: 'other', label: t('farmServices.ask.otherDay'), date: otherDate },
  ];

  const summaryTitle = draft.kind === 'NURSERY'
    ? [plant?.cropName, plant?.variety].filter(Boolean).join(' · ')
    : draft.service?.title ?? catalogueLabel('category', category);

  return (
    <ProviderPage
      title={t(draft.kind === 'NURSERY' ? 'farmServices.ask.titlePlants' : 'farmServices.ask.title')}
      eyebrow={draft.provider?.name ?? t('farmServices.ask.toEveryone')}
      backTo={backTo}
      pending={!catalogue || (isLoading && landOptions.length === 0)}
      loadError={catalogueError}
      isOnline={isOnline}
      footer={usable.length > 0 ? (
        <PrimaryAction onClick={send} disabled={!canSend} busy={sending} icon={ArrowRight}>
          {t('farmServices.ask.send')}
        </PrimaryAction>
      ) : undefined}
    >
      {usable.length === 0 ? (
        <EmptyState icon={MapPinOff} title={t('farmServices.notLocatedTitle')} description={t('farmServices.notLocatedDescription')} />
      ) : (
        <div className="space-y-5">
          <SaveError message={error} />

          <div className="lf-paint-leaf flex min-h-[96px] items-center gap-3 overflow-hidden rounded-[28px] border border-border px-4 py-2">
            <div className="min-w-0 flex-1">
              <p className="lf-head text-foreground break-words">{summaryTitle}</p>
              <p className="lf-lab text-primary">{rate == null ? (unitName || t('farmServices.rateOnAsk')) : rateText(rate, unit, currency)}</p>
            </div>
            {plant?.photoPath ? (
              <img src={nurseryPhotoUrl(plant.photoPath)} alt="" className="h-20 w-20 shrink-0 rounded-2xl bg-muted object-cover" />
            ) : picture ? (
              <img src={picture} alt="" className="h-[84px] w-[112px] shrink-0 object-contain" />
            ) : (
              <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground">
                {draft.kind === 'NURSERY' ? <TreePine className="h-8 w-8" aria-hidden="true" /> : <FamilyIcon className="h-8 w-8" aria-hidden="true" />}
              </span>
            )}
          </div>

          {!draft.service && draft.kind === 'SERVICE' && (draft.categories?.length ?? 0) > 1 && (
            <>
              <Question>{t('farmServices.ask.whichService')}</Question>
              <TileGrid
                label={t('farmServices.ask.whichService')}
                columns={3}
                options={firstWorks.map((c) => ({ value: c.code, label: catalogueLabel('category', c.code), picture: servicePicture(c.code, draft.familyCode) }))}
                selected={category ? [category] : []}
                onToggle={(code) => setCategory(code)}
                disabled={sending}
              />
              {firstWorks.length < allWorks.length && (
                <Button type="button" variant="outline" className="h-12 w-full rounded-full text-base font-semibold" onClick={() => setShowAllWorks(true)}>
                  {t('farmServices.need.more')}
                  <ChevronDown className="ml-1.5 h-5 w-5 shrink-0" aria-hidden="true" />
                </Button>
              )}
            </>
          )}

          <Question>{t(draft.kind === 'NURSERY' ? 'farmServices.ask.whenPlants' : 'farmServices.ask.when')}</Question>
          <div role="group" aria-label={t('farmServices.ask.when')} className="grid grid-cols-3 gap-2">
            {days.map((d) => {
              const isOn = d.value === day;
              const parts = d.date ? dayParts(d.date) : null;
              return (
                <button
                  key={d.value}
                  type="button"
                  aria-pressed={isOn}
                  disabled={sending}
                  onClick={() => { hapticFeedback('light'); setDay(d.value); }}
                  className={cn(
                    'flex min-h-[112px] min-w-0 flex-col items-center justify-center rounded-[24px] border px-1 py-2 text-center active:scale-[0.98] disabled:opacity-60',
                    isOn ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground',
                  )}
                >
                  <span className="lf-cap max-w-full break-words font-bold leading-tight">{d.label}</span>
                  <span className="text-4xl font-extrabold leading-tight tabular-nums">{parts?.day ?? '–'}</span>
                  <span className="lf-cap max-w-full break-words leading-tight">{parts?.month ?? ''}</span>
                </button>
              );
            })}
          </div>
          {day === 'other' && (
            <Input
              type="date"
              aria-label={t('farmServices.ask.otherDay')}
              min={dayValue(0)}
              value={otherDate}
              onChange={(e) => setOtherDate(e.target.value)}
              className={INPUT_CLASS}
              disabled={sending}
            />
          )}

          <Question>{t('farmServices.ask.whichLand')}</Question>
          <div className="lf-paint lf-paint-sky px-4 pb-1 pt-3">
            <LandSwitch
              lands={usable.map((l) => ({ id: l.id, name: l.name, detail: l.acres > 0 ? amountText(l.acres, LAND_SIZE_UNIT) : undefined }))}
              landId={landId}
              onChoose={setLandId}
              label={t('farmServices.ask.whichLand')}
              disabled={sending}
            />
            <img src={LAND_PICTURE.field} alt="" className="lf-paint-pic mx-auto max-h-[130px] object-contain" />
          </div>

          {!openRate && (
            <>
              <Question>{t(draft.kind === 'NURSERY' ? 'farmServices.ask.howManyPlants' : 'farmServices.ask.howMuch')}</Question>
              <BigNumber
                id="ask-quantity"
                label={unitName || t('farmServices.ask.howMuch')}
                value={quantity}
                onChange={(v) => { setTouched(true); setQuantity(v); }}
                step={draft.kind === 'NURSERY' ? 50 : perArea ? areaStep : 1}
                min={draft.kind === 'NURSERY' ? Math.max(1, plant?.minOrder ?? 1) : perArea ? areaStep : 1}
                caption={draft.kind === 'NURSERY' && plant
                  ? plant.availableNow > 0
                    ? t('farmServices.readyNow', { count: plant.availableNow })
                    : plant.firstReadyDate ? t('farmServices.ask.readyFrom', { date: formatDay(plant.firstReadyDate) }) : undefined
                  : undefined}
                disabled={sending}
              />
              {landAmount != null && landAmount >= 1 && (
                <div className="grid grid-cols-2 gap-2">
                  {[{ key: 'whole', value: landAmount }, { key: 'half', value: Math.round(landAmount * 50) / 100 }].map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      aria-pressed={Number(quantity) === p.value}
                      disabled={sending}
                      onClick={() => { hapticFeedback('light'); setTouched(true); setQuantity(String(p.value)); }}
                      className={cn('lf-lab min-h-[48px] rounded-full border px-3', Number(quantity) === p.value ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-card text-foreground')}
                    >
                      {t(`farmServices.ask.${p.key}`)}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {cost && (
            <div className="space-y-1.5 rounded-[26px] border border-border bg-card px-4 py-3.5">
              <p className="lf-lab flex items-baseline justify-between gap-3 text-foreground">
                <span className="min-w-0 break-words">{amountText(amount, unit)} × {formatMoney(Number(rate), currency)}</span>
                <span className="shrink-0 tabular-nums">{formatMoney(cost.work, currency)}</span>
              </p>
              {cost.minimumUsed && (
                <p className="lf-lab flex items-baseline justify-between gap-3 text-foreground">
                  <span>{t('farmServices.ask.minApplied')}</span>
                  <span className="shrink-0 tabular-nums">{formatMoney(cost.total, currency)}</span>
                </p>
              )}
              <p className="flex items-center justify-between gap-3 border-t border-dashed border-border pt-2">
                <span className="lf-head text-foreground">{t('farmServices.ask.total')}</span>
                <span className="text-3xl font-extrabold leading-tight tabular-nums text-primary">{formatMoney(cost.total, currency)}</span>
              </p>
            </div>
          )}

          {draft.kind === 'SERVICE' && (
            <p className="lf-cap flex items-start gap-2 text-foreground">
              <Phone className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              {t('farmServices.ask.extra')}
            </p>
          )}
          <p className="lf-cap flex items-start gap-2 text-muted-foreground">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {t('farmServices.ask.privacy')}
          </p>
        </div>
      )}
    </ProviderPage>
  );
}
