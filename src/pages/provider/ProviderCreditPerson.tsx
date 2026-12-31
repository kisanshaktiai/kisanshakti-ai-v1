import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowDownLeft, ArrowUpRight, Check, MessageCircle, Pencil, Phone, Undo2, X } from 'lucide-react';
import '@/living/living.css';
import { Button } from '@/components/ui/button';
import { Panel, PrimaryAction, ProviderPage, SaveError } from '@/components/provider/ProviderUi';
import { CreditLines, NameCircle } from '@/components/provider/CreditParts';
import { PersonFields } from '@/components/provider/PersonFields';
import { PromiseDay } from '@/components/provider/PromiseDay';
import { useOfflineStatus } from '@/hooks/useOfflineStatus';
import { useAccountStore } from '@/stores/accountStore';
import { useCreditStore } from '@/stores/creditStore';
import { useProviderStore } from '@/stores/providerStore';
import { creditService, type CreditEntry, type CreditPersonDetail } from '@/services/creditService';
import { cleanMobile, personIsWhole, type PersonDraft } from '@/lib/creditText';
import { phoneLink } from '@/lib/farmServicesText';
import { sendOnWhatsApp } from '@/lib/publicLink';
import { PROVIDER_ROUTES } from '@/lib/providerRoutes';
import { formatDay, formatMoney, providerErrorMessage } from '@/lib/providerText';
import { PERSON_PICTURE } from '@/lib/servicePictures';
import { cn } from '@/lib/utils';

/**
 * One person in the credit book: what is due, call or send a reminder, the day
 * he promised, what he says he paid, and every line. Two big buttons write a
 * new line. A wrong line is struck out, never erased.
 */
export default function ProviderCreditPerson() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { personId = '' } = useParams<{ personId: string }>();
  const isOnline = useOfflineStatus();
  const book = useCreditStore((s) => s.book);
  const publicName = useProviderStore((s) => s.workspace?.profile?.public_name);
  const ownName = useAccountStore((s) => s.account?.displayName);
  const myName = publicName ?? ownName ?? '';
  const [person, setPerson] = useState<CreditPersonDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<PersonDraft | null>(null);
  const [promise, setPromise] = useState<string | null>(null);
  const [openLine, setOpenLine] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      // the currency and the country code come with the book
      if (!useCreditStore.getState().book) await creditService.book();
      setPerson(await creditService.person(personId));
    } catch (e) { setLoadError(providerErrorMessage(e)); }
  }, [personId]);
  useEffect(() => { if (isOnline) void load(); }, [isOnline, load]);

  const run = async (action: () => Promise<CreditPersonDetail>) => {
    setBusy(true); setError(null);
    try { setPerson(await action()); return true; } catch (e) { setError(providerErrorMessage(e)); return false; } finally { setBusy(false); }
  };

  const currency = book?.currency ?? 'INR';
  const balance = Number(person?.balance ?? 0);
  const off = busy || !isOnline;

  const remind = () => {
    if (!person) return;
    const text = t(person.promise_on ? 'provider.credit.reminderWithDay' : 'provider.credit.reminder', {
      name: person.name, provider: myName, amount: formatMoney(balance, currency), date: person.promise_on ? formatDay(person.promise_on) : '',
    });
    // without a number or a country code he picks the person in WhatsApp
    sendOnWhatsApp(text, person.mobile && book?.dial_code ? `${book.dial_code}${person.mobile}` : undefined);
    void run(() => creditService.reminded(person.id));
  };

  const claims = person?.entries.filter((e) => e.status === 'WAITING') ?? [];
  const canStrike = (e: CreditEntry) => e.status === 'ACTIVE' && !(e.kind === 'PAYMENT' && (e.written_by === 'FARMER' || e.farmer_answer === 'YES'));

  return (
    <ProviderPage
      title={t('provider.credit.title')}
      backTo={PROVIDER_ROUTES.credit}
      pending={!person && !loadError && isOnline}
      loadError={!person ? loadError : null}
      onRetry={load}
      isOnline={isOnline}
      footer={person && !draft ? (
        <div className="grid grid-cols-2 gap-2">
          <Button className="h-14 gap-1.5 whitespace-normal rounded-full bg-foreground bg-none px-2 text-base leading-tight font-bold text-background hover:bg-foreground/90" disabled={off} onClick={() => navigate(PROVIDER_ROUTES.creditEntry(person.id, 'work'))}>
            <ArrowUpRight className="h-5 w-5 shrink-0" aria-hidden="true" />{t('provider.credit.writeWork')}
          </Button>
          <Button className="h-14 gap-1.5 whitespace-normal rounded-full px-2 text-base leading-tight font-bold" disabled={off} onClick={() => navigate(PROVIDER_ROUTES.creditEntry(person.id, 'payment'))}>
            <ArrowDownLeft className="h-5 w-5 shrink-0" aria-hidden="true" />{t('provider.credit.writePayment')}
          </Button>
        </div>
      ) : undefined}
    >
      {person && (
        <div className="space-y-4">
          <section className={cn('lf-paint', balance > 0 ? 'lf-paint-sun' : 'lf-paint-leaf')}>
            <div className="flex items-center gap-3 p-4 pb-2">
              <NameCircle name={person.name} large className="bg-card" />
              <div className="min-w-0 flex-1">
                <p className="text-xl font-extrabold leading-tight text-foreground break-words">{person.name}</p>
                {person.village && <p className="lf-cap text-foreground">{person.village}</p>}
              </div>
              <button type="button" onClick={() => setDraft(draft ? null : { name: person.name, mobile: person.mobile ?? '', village: person.village ?? '' })} aria-label={t('provider.common.edit')} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-card text-foreground">
                {draft ? <X className="h-5 w-5" aria-hidden="true" /> : <Pencil className="h-5 w-5" aria-hidden="true" />}
              </button>
            </div>
            <div className="px-4 pb-4">
              <p className="lf-cap font-semibold text-foreground">{t(balance > 0 ? 'provider.credit.owes' : balance < 0 ? 'provider.credit.paidAhead' : 'provider.credit.allClear')}</p>
              <p className="font-extrabold leading-tight tabular-nums text-foreground" style={{ fontSize: 'clamp(34px, 12vw, 50px)' }}>{formatMoney(Math.abs(balance), currency)}</p>
              {balance > 0 && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {person.mobile && (
                    <a href={phoneLink(person.mobile)} className="flex h-12 items-center justify-center gap-2 rounded-full bg-card text-base font-bold text-foreground">
                      <Phone className="h-5 w-5 shrink-0" aria-hidden="true" />{t('provider.requests.call')}
                    </a>
                  )}
                  <button type="button" onClick={remind} disabled={off} className={cn('flex h-12 items-center justify-center gap-2 rounded-full bg-card px-2 text-base font-bold text-foreground disabled:opacity-50', !person.mobile && 'col-span-2')}>
                    <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />{t('provider.credit.remind')}
                  </button>
                </div>
              )}
              {balance > 0 && person.reminded_at && <p className="lf-cap pt-2 text-foreground">{t('provider.credit.remindedOn', { date: formatDay(person.reminded_at) })}</p>}
            </div>
          </section>

          <SaveError message={error} />

          {draft && (
            <Panel className="space-y-4 rounded-[26px] p-4">
              <PersonFields value={draft} onChange={setDraft} disabled={busy} />
              <PrimaryAction
                busy={busy}
                disabled={!personIsWhole(draft) || off}
                onClick={async () => {
                  // An app farmer's own number is only shown here; it is saved only when he types another one.
                  const typed = cleanMobile(draft.mobile);
                  const ok = await run(() => creditService.savePerson({ id: person.id, name: draft.name.trim(), village: draft.village.trim(), ...(typed !== (person.mobile ?? '') ? { mobile: typed } : {}) }));
                  if (ok) setDraft(null);
                }}
              >
                {t('provider.common.save')}
              </PrimaryAction>
            </Panel>
          )}

          {claims.map((e) => (
            <section key={e.id} className="space-y-3 rounded-[26px] border-2 border-primary bg-card p-4">
              <div className="flex items-center gap-3">
                <img src={PERSON_PICTURE.FARMER} alt="" className="h-14 w-14 shrink-0 rounded-full bg-primary/10 object-cover" />
                <p className="lf-head min-w-0 flex-1 leading-snug text-foreground">{t('provider.credit.claimAmount', { amount: formatMoney(Number(e.amount), currency), date: formatDay(e.entry_on) })}</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button className="h-12 gap-1.5 whitespace-normal rounded-full px-2 text-base leading-tight font-bold" disabled={off} onClick={() => run(() => creditService.answerPayment(e.id, true))}><Check className="h-5 w-5 shrink-0" aria-hidden="true" />{t('provider.credit.claimYes')}</Button>
                <Button variant="outline" className="h-12 gap-1.5 whitespace-normal rounded-full px-2 text-base leading-tight font-bold" disabled={off} onClick={() => run(() => creditService.answerPayment(e.id, false))}>{t('provider.credit.claimNo')}</Button>
              </div>
            </section>
          ))}

          {balance > 0 && (promise === null ? (
            <button type="button" onClick={() => setPromise(person.promise_on ?? '')} className="flex min-h-[60px] w-full items-center gap-3 rounded-[24px] border border-border bg-card px-4 py-2 text-left">
              <span className="min-w-0 flex-1">
                <span className="lf-cap block text-muted-foreground">{t('provider.credit.promiseQuestion')}</span>
                <span className="block text-base font-bold text-foreground">{person.promise_on ? formatDay(person.promise_on) : t('provider.common.notSet')}</span>
              </span>
              <span className="lf-lab shrink-0 text-primary">{t('provider.common.edit')}</span>
            </button>
          ) : (
            <Panel className="space-y-3 rounded-[26px] p-4">
              <PromiseDay value={promise} onChange={setPromise} disabled={busy} />
              <PrimaryAction busy={busy} disabled={off} onClick={async () => { if (await run(() => creditService.savePerson({ id: person.id, promise_on: promise || null }))) setPromise(null); }}>{t('provider.common.save')}</PrimaryAction>
            </Panel>
          ))}

          {person.entries.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-lg font-bold text-foreground">{t('provider.credit.linesTitle')}</h2>
              <CreditLines
                entries={person.entries}
                currency={currency}
                side="PROVIDER"
                actions={(e) => !canStrike(e) ? null : openLine === e.id ? (
                  <div className="mt-2.5 space-y-2 rounded-2xl bg-muted p-3">
                    <p className="lf-lab text-foreground">{t('provider.credit.strikeQuestion')}</p>
                    <div className="grid grid-cols-2 gap-2">
                      <Button variant="outline" className="h-12 gap-1.5 whitespace-normal rounded-full px-2 text-base leading-tight font-semibold" onClick={() => setOpenLine(null)}>{t('provider.credit.strikeNo')}</Button>
                      <Button className="h-12 gap-1.5 whitespace-normal rounded-full px-2 text-base leading-tight font-bold" disabled={off} onClick={async () => { if (await run(() => creditService.cancel(e.id))) setOpenLine(null); }}>{t('provider.credit.strikeYes')}</Button>
                    </div>
                  </div>
                ) : (
                  <button type="button" onClick={() => setOpenLine(e.id)} className="lf-cap ms-[52px] inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-muted-foreground">
                    <Undo2 className="h-4 w-4" aria-hidden="true" />{t('provider.credit.strike')}
                  </button>
                )}
              />
            </section>
          )}

          <p className="lf-cap px-2 text-center text-muted-foreground">{t(person.in_app ? 'provider.credit.farmerSees' : 'provider.credit.onlyYou')}</p>

          {balance === 0 && claims.length === 0 && (
            <Button
              variant="ghost"
              className="h-12 w-full rounded-full text-base font-semibold text-muted-foreground"
              disabled={off}
              onClick={async () => {
                setBusy(true); setError(null);
                try { await creditService.hidePerson(person.id); navigate(PROVIDER_ROUTES.credit); } catch (e) { setError(providerErrorMessage(e)); } finally { setBusy(false); }
              }}
            >
              {t('provider.credit.hide')}
            </Button>
          )}
        </div>
      )}
    </ProviderPage>
  );
}
