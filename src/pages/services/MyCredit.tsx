import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Phone, X } from 'lucide-react';
import '@/living/living.css';
import { Button } from '@/components/ui/button';
import { BigNumber, PrimaryAction, ProviderPage, SaveError, TileGrid } from '@/components/provider/ProviderUi';
import { CreditLines } from '@/components/provider/CreditParts';
import { useMyCredit } from '@/hooks/useCredit';
import { useServiceCatalogue } from '@/hooks/useServiceCatalogue';
import { useCreditStore } from '@/stores/creditStore';
import { creditService, type FarmerCredit, type FarmerCreditAccount } from '@/services/creditService';
import { FARM_SERVICES_ROUTES } from '@/lib/farmServicesRoutes';
import { phoneLink } from '@/lib/farmServicesText';
import { paymentIcon } from '@/lib/providerIcons';
import { catalogueLabel, formatDay, formatMoney, numberOrNull, providerErrorMessage } from '@/lib/providerText';
import { providerTypePicture, THING_PICTURE } from '@/lib/servicePictures';

/**
 * "My dues": what service providers wrote on this farmer's account. He says
 * "right" or "wrong" to each line and can write "I paid", which counts after
 * the provider's yes. Nobody else sees it.
 */
export default function MyCredit() {
  const { t } = useTranslation();
  const { mine, error, isOnline, reload, due } = useMyCredit();
  const { catalogue } = useServiceCatalogue();
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState<{ person: string; amount: string; method: string } | null>(null);
  const claimId = useRef('');

  const run = async (action: () => Promise<FarmerCredit>) => {
    setBusy(true); setActionError(null);
    try { useCreditStore.setState({ mine: await action() }); return true; } catch (e) { setActionError(providerErrorMessage(e)); return false; } finally { setBusy(false); }
  };
  const currency = mine?.currency ?? 'INR';
  const off = busy || !isOnline;
  const methods = (catalogue?.paymentMethods ?? []).filter((m) => !m.code.startsWith('CREDIT'));

  const card = (a: FarmerCreditAccount) => {
    const balance = Number(a.balance);
    const form = paying?.person === a.person_id ? paying : null;
    const typed = form ? numberOrNull(form.amount) : null;
    return (
      <section key={a.person_id} className="space-y-3" aria-label={a.provider_name}>
        <div className="lf-paint lf-paint-sun">
          <div className="flex items-center gap-2 ps-4">
            <div className="min-w-0 flex-1 py-4">
              <p className="lf-head text-foreground break-words">{a.provider_name}</p>
              <p className="lf-cap text-foreground">{t(balance > 0 ? 'farmServices.credit.youOwe' : balance < 0 ? 'farmServices.credit.youPaidAhead' : 'provider.credit.allClear')}</p>
              <p className="lf-big tabular-nums text-foreground">{formatMoney(Math.abs(balance), currency)}</p>
              {balance > 0 && a.promise_on && <p className="lf-cap font-bold text-foreground">{t('farmServices.credit.payOn', { date: formatDay(a.promise_on) })}</p>}
            </div>
            <img src={providerTypePicture(a.provider_type)} alt="" className="h-[104px] w-[38%] shrink-0 object-contain" />
          </div>
          {balance > 0 && !form && (
            <div className="grid grid-cols-2 gap-2 px-3 pb-3">
              {a.provider_mobile && (
                <a href={phoneLink(a.provider_mobile)} className="flex h-12 items-center justify-center gap-2 rounded-full bg-card text-base font-bold text-foreground"><Phone className="h-5 w-5 shrink-0" aria-hidden="true" />{t('provider.requests.call')}</a>
              )}
              <Button className="h-12 gap-1.5 whitespace-normal rounded-full px-2 text-base leading-tight font-bold" disabled={off} onClick={() => { claimId.current = crypto.randomUUID(); setActionError(null); setPaying({ person: a.person_id, amount: String(balance), method: '' }); }}>{t('farmServices.credit.iPaid')}</Button>
            </div>
          )}
        </div>

        {form && (
          <div className="space-y-3 rounded-[26px] border-2 border-primary bg-card p-3">
            <BigNumber id="paid-amount" label={t('farmServices.credit.howMuch')} value={form.amount} onChange={(amount) => setPaying({ ...form, amount })} step={100} disabled={busy} />
            <TileGrid label={t('provider.credit.howPaid')} columns={3} options={methods.map((m) => ({ value: m.code, label: catalogueLabel('paymentMethod', m.code, m.label_en), icon: paymentIcon(m.code) }))} selected={form.method ? [form.method] : []} onToggle={(method) => setPaying({ ...form, method: form.method === method ? '' : method })} disabled={busy} />
            <p className="lf-cap text-center text-foreground">{t('farmServices.credit.paidHint', { name: a.provider_name })}</p>
            <PrimaryAction busy={busy} disabled={off || typed == null || typed <= 0} icon={Check} onClick={async () => {
              if (await run(() => creditService.paid({ id: claimId.current, person_id: a.person_id, amount: String(typed), payment_method: form.method || null }))) setPaying(null);
            }}>{t('farmServices.credit.sendPaid')}</PrimaryAction>
            <Button variant="ghost" className="h-12 w-full rounded-full text-base font-semibold" disabled={busy} onClick={() => setPaying(null)}>{t('provider.common.cancel')}</Button>
          </div>
        )}

        <CreditLines
          entries={a.entries}
          currency={currency}
          side="FARMER"
          actions={(e) => e.status !== 'ACTIVE' || e.written_by !== 'PROVIDER' || e.farmer_answer === 'YES' ? null : (
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <Button className="h-12 gap-1.5 whitespace-normal rounded-full px-2 text-base leading-tight font-bold" disabled={off} onClick={() => run(() => creditService.answerEntry(e.id, true))}><Check className="h-5 w-5 shrink-0" aria-hidden="true" />{t('farmServices.credit.right')}</Button>
              {e.farmer_answer === null && (
                <Button variant="outline" className="h-12 gap-1.5 whitespace-normal rounded-full px-2 text-base leading-tight font-bold" disabled={off} onClick={() => run(() => creditService.answerEntry(e.id, false))}><X className="h-5 w-5 shrink-0" aria-hidden="true" />{t('farmServices.credit.wrong')}</Button>
              )}
            </div>
          )}
        />
      </section>
    );
  };

  return (
    <ProviderPage title={t('farmServices.credit.title')} backTo={FARM_SERVICES_ROUTES.home} pending={!mine && !error && isOnline} loadError={!mine ? error : null} onRetry={reload} isOnline={isOnline}>
      {mine && (
        <div className="space-y-5">
          <section className="lf-ink flex items-center gap-2 overflow-hidden rounded-[30px] ps-4">
            <div className="min-w-0 flex-1 py-4">
              <p className="lf-cap lf-ink-soft">{t('farmServices.credit.total')}</p>
              <p className="lf-big tabular-nums" style={{ fontSize: 'clamp(30px, 10vw, 44px)' }}>{formatMoney(due, currency)}</p>
            </div>
            <img src={THING_PICTURE.ledger} alt="" className="h-[104px] w-[42%] shrink-0 object-contain" />
          </section>
          <SaveError message={actionError} />
          {mine.accounts.length === 0 && <p className="lf-lab py-4 text-center text-foreground">{t('farmServices.credit.none')}</p>}
          {mine.accounts.map(card)}
          <p className="lf-cap px-2 text-center text-muted-foreground">{t('farmServices.credit.privacy')}</p>
        </div>
      )}
    </ProviderPage>
  );
}
