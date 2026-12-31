import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, HandCoins, NotebookPen, Pencil } from 'lucide-react';
import '@/living/living.css';
import { Input } from '@/components/ui/input';
import { BigNumber, Field, INPUT_CLASS, PrimaryAction, ProviderPage, Question, SaveError, TileGrid } from '@/components/provider/ProviderUi';
import { PersonFields } from '@/components/provider/PersonFields';
import { PromiseDay } from '@/components/provider/PromiseDay';
import { useCreditBook } from '@/hooks/useCredit';
import { useProviderWorkspace } from '@/hooks/useProviderWorkspace';
import { creditService } from '@/services/creditService';
import { cleanMobile, jobAmount, personIsWhole, type PersonDraft } from '@/lib/creditText';
import { amountText, dayValue } from '@/lib/farmServicesText';
import { paymentIcon } from '@/lib/providerIcons';
import { PROVIDER_ROUTES } from '@/lib/providerRoutes';
import { catalogueLabel, formatDay, formatMoney, numberOrNull, providerErrorMessage, serviceRateText } from '@/lib/providerText';
import { servicePicture, THING_PICTURE } from '@/lib/servicePictures';
import { cn } from '@/lib/utils';

const OTHER = 'OTHER';
type Paid = 'all' | 'some' | 'none';

/**
 * Writes money down, in one short page. "work": what was done and what it
 * comes to (his own service fills the sum from amount and rate). "payment":
 * money received. "new": a person who is not in the book yet, with his first
 * line. "job": the money of a job finished in the app, paid now, in part, or
 * on credit.
 */
export default function ProviderCreditEntry({ mode }: { mode: 'new' | 'work' | 'payment' | 'job' }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { personId = '', requestId = '' } = useParams<{ personId: string; requestId: string }>();
  const { book, error: bookError, isOnline, reload } = useCreditBook();
  const { workspace, catalogue } = useProviderWorkspace();

  // Made once: a second tap after a lost answer sends the same ids, and the server writes them once.
  const ids = useRef({ person: crypto.randomUUID(), entry: crypto.randomUUID() });
  const [who, setWho] = useState<PersonDraft>({ name: '', mobile: '', village: '' });
  const [work, setWork] = useState('');
  const [ownWork, setOwnWork] = useState('');
  const [quantity, setQuantity] = useState('');
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState(dayValue(0));
  const [otherDay, setOtherDay] = useState(false);
  const [method, setMethod] = useState('');
  const [paid, setPaid] = useState<Paid | ''>('');
  const [part, setPart] = useState('');
  const [promise, setPromise] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currency = book?.currency ?? 'INR';
  const person = book?.people.find((p) => p.id === personId);
  const job = mode === 'job' ? book?.unwritten_jobs.find((j) => j.request_id === requestId) : undefined;
  const services = (workspace?.services ?? []).filter((s) => s.status === 'ACTIVE');
  const service = services.find((s) => s.id === work);
  const serviceUnit = catalogue?.pricingUnits.find((u) => u.code === service?.pricing_unit);
  const familyOf = (code: string) => catalogue?.categories.find((c) => c.code === code)?.parent_code;
  const methods = (catalogue?.paymentMethods ?? []).filter((m) => !m.code.startsWith('CREDIT'));
  const isWork = mode !== 'payment';

  // The sum of a finished job is filled once, when the job is read.
  const filled = useRef(false);
  useEffect(() => {
    if (!job || filled.current) return;
    filled.current = true;
    const sum = jobAmount(job);
    if (sum != null) setAmount(String(sum));
  }, [job]);

  const chooseWork = (id: string) => { setWork(id); setQuantity(''); setAmount(''); };
  const changeQuantity = (value: string) => {
    setQuantity(value);
    const n = numberOrNull(value);
    if (n != null && service?.base_rate != null) setAmount(String(Math.max(Math.round(n * Number(service.base_rate)), Number(service.min_charge) || 0)));
  };

  const sum = numberOrNull(amount);
  const partSum = numberOrNull(part);
  const paidNow = paid === 'all' ? sum ?? 0 : paid === 'some' ? partSum ?? 0 : 0;
  const balance = Number(person?.balance ?? 0);
  const after = mode === 'job' ? (sum ?? 0) - paidNow : isWork ? balance + (sum ?? 0) : balance - (sum ?? 0);
  const hasSum = sum != null && sum > 0;
  const ready = hasSum && isOnline && !busy && (
    mode === 'payment' ? !!person
      : mode === 'job' ? !!job && !!paid && (paid !== 'some' || (partSum != null && partSum > 0 && partSum < (sum ?? 0)))
        : (mode === 'new' ? personIsWhole(who) : !!person) && (services.length === 0 || !!work) && (work !== OTHER || !!ownWork.trim())
  );

  const save = async () => {
    if (!ready || sum == null) return;
    setBusy(true); setError(null);
    try {
      if (mode === 'job' && job) {
        const saved = await creditService.writeJob({
          id: ids.current.entry, request_id: job.request_id, amount: String(sum), paid: String(paidNow),
          payment_method: paidNow > 0 ? method || null : null, promise_on: paid === 'all' ? null : promise || null,
          title: job.title || catalogueLabel('category', job.category_code ?? job.family_code),
        });
        navigate(PROVIDER_ROUTES.creditPerson(saved.id), { replace: true });
        return;
      }
      const id = mode === 'new' ? ids.current.person : personId;
      if (mode === 'new') await creditService.savePerson({ id, name: who.name.trim(), mobile: cleanMobile(who.mobile), village: who.village.trim() });
      const n = numberOrNull(quantity);
      await creditService.add({
        id: ids.current.entry, person_id: id, kind: isWork ? 'WORK' : 'PAYMENT', amount: String(sum), entry_on: day,
        ...(isWork ? {
          title: service?.title ?? (ownWork.trim() || null), category_code: service?.category_code ?? null,
          quantity: service && n ? String(n) : null, quantity_unit: service && n ? service.pricing_unit : null,
        } : { payment_method: method || null }),
      });
      if (mode === 'new' && promise) await creditService.savePerson({ id, promise_on: promise });
      navigate(PROVIDER_ROUTES.creditPerson(id), { replace: true });
    } catch (e) {
      setError(providerErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const workTiles = [
    ...services.map((s) => ({ value: s.id, label: s.title, picture: servicePicture(s.category_code, familyOf(s.category_code)) })),
    { value: OTHER, label: t('provider.credit.otherWork'), icon: Pencil },
  ];

  const methodTiles = (
    <>
      <Question>{t('provider.credit.howPaid')}</Question>
      <TileGrid
        label={t('provider.credit.howPaid')}
        columns={3}
        options={methods.map((m) => ({ value: m.code, label: catalogueLabel('paymentMethod', m.code, m.label_en), icon: paymentIcon(m.code) }))}
        selected={method ? [method] : []}
        onToggle={(code) => setMethod((c) => (c === code ? '' : code))}
        disabled={busy}
      />
    </>
  );

  const gone = !!book && ((mode === 'job' && !job && !busy) || ((mode === 'work' || mode === 'payment') && !person));
  const jobPicture = job ? servicePicture(job.category_code ?? job.family_code, job.family_code) : null;
  return (
    <ProviderPage
      title={t(`provider.credit.entry.${mode}`)}
      backTo={personId ? PROVIDER_ROUTES.creditPerson(personId) : PROVIDER_ROUTES.credit}
      pending={(!book && !bookError && isOnline) || !catalogue || !workspace}
      loadError={gone ? t(mode === 'job' ? 'provider.errors.CREDIT_JOB_WRITTEN' : 'provider.errors.CREDIT_PERSON_NOT_FOUND') : !book ? bookError : null}
      onRetry={gone ? undefined : reload}
      isOnline={isOnline}
      footer={book && !gone ? (
        <div className="space-y-2">
          {hasSum && (mode !== 'job' || paid) && (
            <p className="lf-lab flex items-center justify-between gap-3 px-2 text-foreground">
              <span>{t(after < 0 ? 'provider.credit.isAhead' : 'provider.credit.newBalance')}</span>
              <span className="text-xl font-extrabold tabular-nums">{formatMoney(Math.abs(after), currency)}</span>
            </p>
          )}
          <PrimaryAction onClick={save} disabled={!ready} busy={busy} icon={Check}>{t('provider.credit.save')}</PrimaryAction>
        </div>
      ) : undefined}
    >
      {book && workspace && catalogue && !gone && (
        <div className="space-y-5">
          {mode === 'new' && <PersonFields value={who} onChange={setWho} disabled={busy} />}

          {job && (
            <div className="lf-paint lf-paint-leaf flex items-center gap-2 ps-4">
              <div className="min-w-0 flex-1 py-4">
                <p className="lf-big text-foreground">{job.farmer_name || t('provider.requests.farmer')}</p>
                <p className="lf-lab text-foreground">{job.title || catalogueLabel('category', job.category_code ?? job.family_code)}</p>
                <p className="lf-cap text-foreground">{[formatDay(job.agreed_date), amountText(Number(job.quantity), job.quantity_unit)].filter(Boolean).join(' · ')}</p>
              </div>
              {jobPicture && <img src={jobPicture} alt="" className="h-[112px] w-[42%] shrink-0 object-contain" />}
            </div>
          )}

          {(mode === 'new' || mode === 'work') && services.length > 0 && (
            <>
              <Question>{t('provider.credit.whatWork')}</Question>
              <TileGrid label={t('provider.credit.whatWork')} columns={3} options={workTiles} selected={work ? [work] : []} onToggle={chooseWork} disabled={busy} />
            </>
          )}
          {(mode === 'new' || mode === 'work') && (work === OTHER || services.length === 0) && (
            <Field label={t('provider.credit.workName')} htmlFor="credit-work">
              <Input id="credit-work" value={ownWork} maxLength={120} onChange={(e) => setOwnWork(e.target.value)} className={INPUT_CLASS} disabled={busy} />
            </Field>
          )}
          {service && service.base_rate != null && !serviceUnit?.is_negotiable && (
            <BigNumber
              id="credit-quantity"
              label={t('provider.credit.howMuchWork', { rate: serviceRateText(service, catalogue.pricingUnits) })}
              value={quantity}
              onChange={changeQuantity}
              caption={amountText(numberOrNull(quantity) ?? 0, service.pricing_unit)}
              disabled={busy}
            />
          )}

          {mode === 'payment' && person && balance > 0 && (
            <button type="button" aria-pressed={sum === balance} onClick={() => setAmount(String(balance))} className={cn('flex min-h-[64px] w-full items-center gap-3 rounded-[24px] border-2 p-3 text-left', sum === balance ? 'border-primary bg-primary/10' : 'border-border bg-card')}>
              <img src={THING_PICTURE.money} alt="" className="h-12 w-16 shrink-0 object-contain" />
              <span className="min-w-0 flex-1 text-base font-bold text-foreground">{t('provider.credit.paidFull')}</span>
              <span className="shrink-0 text-lg font-extrabold tabular-nums text-foreground">{formatMoney(balance, currency)}</span>
            </button>
          )}

          <BigNumber
            id="credit-amount"
            label={t(mode === 'payment' ? 'provider.credit.amountReceived' : 'provider.credit.amountWork')}
            value={amount}
            onChange={setAmount}
            step={100}
            caption={person ? t('provider.credit.dueNow', { amount: formatMoney(Math.max(0, balance), currency) }) : undefined}
            disabled={busy}
          />

          {mode === 'job' && hasSum && (
            <>
              <Question>{t('provider.credit.paidQuestion')}</Question>
              <TileGrid
                label={t('provider.credit.paidQuestion')}
                columns={3}
                options={[
                  { value: 'all', label: t('provider.credit.paid.all'), icon: Check },
                  { value: 'some', label: t('provider.credit.paid.some'), icon: HandCoins },
                  { value: 'none', label: t('provider.credit.paid.none'), icon: NotebookPen },
                ]}
                selected={paid ? [paid] : []}
                onToggle={(v) => setPaid(v as Paid)}
                disabled={busy}
              />
              {paid === 'some' && <BigNumber id="credit-part" label={t('provider.credit.amountReceived')} value={part} onChange={setPart} step={100} disabled={busy} />}
              {(paid === 'all' || paid === 'some') && methodTiles}
              {(paid === 'some' || paid === 'none') && <PromiseDay value={promise} onChange={setPromise} disabled={busy} />}
            </>
          )}
          {mode === 'payment' && methodTiles}

          {mode !== 'job' && (
            <>
              <Question>{t('provider.credit.whichDay')}</Question>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label={t('provider.credit.whichDay')}>
                {([['today', dayValue(0)], ['yesterday', dayValue(-1)], ['other', '']] as const).map(([key, value]) => {
                  const isOn = key === 'other' ? otherDay : !otherDay && day === value;
                  return (
                    <button key={key} type="button" aria-pressed={isOn} disabled={busy} onClick={() => { setOtherDay(key === 'other'); if (value) setDay(value); }} className={cn('lf-lab min-h-[48px] rounded-full border px-1', isOn ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground')}>
                      {t(`provider.credit.day.${key}`)}
                    </button>
                  );
                })}
              </div>
              {otherDay && <Input type="date" aria-label={t('provider.credit.whichDay')} value={day} max={dayValue(0)} onChange={(e) => { if (e.target.value) setDay(e.target.value); }} className={INPUT_CLASS} disabled={busy} />}
            </>
          )}
          {mode === 'new' && hasSum && <PromiseDay value={promise} onChange={setPromise} disabled={busy} />}
          <SaveError message={error} />
        </div>
      )}
    </ProviderPage>
  );
}
