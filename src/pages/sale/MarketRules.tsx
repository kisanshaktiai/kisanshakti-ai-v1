import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CalendarClock, Check, ChevronDown, Clock, Eye, Handshake, Mail, MapPin, Phone, Scale, ShieldCheck, Sprout, Tag, User, Wallet, type LucideIcon } from 'lucide-react';
import '@/living/living.css';
import { Button } from '@/components/ui/button';
import { PrimaryAction, ProviderPage, SaveError } from '@/components/provider/ProviderUi';
import { SignRow } from '@/components/sale/SaleSafety';
import { useOfflineStatus } from '@/hooks/useOfflineStatus';
import { produceService, SaleError, type MarketRole, type MarketTerms, type TermsBody } from '@/services/produceService';
import { phoneLink } from '@/lib/farmServicesText';
import { formatDay } from '@/lib/providerText';
import { afterRules, CUSTOMER_ROUTES, SALE_ROUTES } from '@/lib/saleRoutes';
import { saleErrorMessage } from '@/lib/saleText';
import { PERSON_PICTURE } from '@/lib/servicePictures';
import { cn } from '@/lib/utils';

/** Picture signs the texts in the database may name; an unknown one shows a tick. */
const SIGNS: Record<string, LucideIcon> = { goods: Sprout, scale: Scale, price: Tag, clock: Clock, spray: CalendarClock, look: Eye, money: Wallet, place: MapPin, name: User, phone: Phone };

const Signs = ({ rules }: { rules: TermsBody['rules'] }) => (
  <ul className="divide-y divide-border rounded-[24px] border border-border bg-card px-3.5">{rules.map((r) => <SignRow key={r.text} icon={SIGNS[r.icon] ?? Check} text={r.text} sub={r.sub} />)}</ul>
);
const Clauses = ({ clauses, numbered }: { clauses: TermsBody['clauses']; numbered?: boolean }) => (
  <ol className="space-y-3 rounded-[24px] border border-border bg-card p-3.5">
    {clauses.map((c, i) => <li key={c.title}><p className="lf-lab text-foreground">{numbered ? `${i + 1}. ` : ''}{c.title}</p><p className="lf-cap text-foreground">{c.text}</p></li>)}
  </ol>
);

/**
 * Rules of the produce sale for a farmer or a customer. First the short rules
 * with the whole agreement, then, on a page of its own, the permission to show
 * name and number after a booking. Both are asked once for each version; later
 * the page shows what was agreed and lets him take the permission back. The
 * texts come from the database in his language, so what he saw can be proved.
 */
export default function MarketRules({ role }: { role: MarketRole }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const isOnline = useOfflineStatus();
  const language = (i18n.language ?? 'en').split('-')[0];
  const [terms, setTerms] = useState<MarketTerms | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [whole, setWhole] = useState(false);
  const [read, setRead] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const home = role === 'FARMER' ? SALE_ROUTES.home : CUSTOMER_ROUTES.home;
  const then = params.get('then');

  const load = useCallback(async () => {
    setError(null);
    try { setTerms(await produceService.terms(role, language)); } catch (e) { setError(saleErrorMessage(e)); }
  }, [role, language]);
  useEffect(() => { if (isOnline) void load(); }, [isOnline, load]);

  const say = async (kind: 'TERMS' | 'CONTACT', agreed: boolean) => {
    if (!terms) return;
    setBusy(true); setSaveError(null);
    try {
      const next = await produceService.agree(role, kind, agreed, terms.version, (kind === 'TERMS' ? terms.rules : terms.permission).language);
      setTerms(next); setAsking(false); setWhole(false);
      document.querySelector('main')?.scrollTo({ top: 0 });
      if (agreed && next.terms && next.contact) navigate(afterRules(role, then), { replace: true });
    } catch (e) {
      setSaveError(saleErrorMessage(e));
      if (e instanceof SaleError && e.code === 'SALE_TERMS_CHANGED') { setRead(false); void load(); }
    } finally { setBusy(false); }
  };

  const step = !terms ? null : !terms.terms ? 'rules' : !terms.contact ? 'permission' : 'agreed';
  const footer = step === 'rules' ? (
    <div className="space-y-2.5">
      <button type="button" role="checkbox" aria-checked={read} onClick={() => setRead(!read)} className="flex min-h-[48px] w-full items-center gap-3 text-start">
        <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-[8px] border-2 border-primary', read && 'bg-primary text-primary-foreground')}>{read && <Check className="h-5 w-5" aria-hidden="true" />}</span>
        <span className="lf-cap text-foreground">{t('sale.rules.tick')}</span>
      </button>
      <PrimaryAction busy={busy} disabled={!read || !isOnline} onClick={() => say('TERMS', true)}>{t('sale.rules.agree')}</PrimaryAction>
    </div>
  ) : step === 'permission' ? (
    <div className="space-y-2">
      <PrimaryAction busy={busy} disabled={!isOnline} onClick={() => say('CONTACT', true)}>{t('sale.rules.allow')}</PrimaryAction>
      <Button variant="outline" className="h-12 w-full rounded-full text-base font-bold" disabled={busy} onClick={() => navigate(home)}>{t('sale.rules.notNow')}</Button>
    </div>
  ) : undefined;
  const openWhole = <Button variant="ghost" className="h-12 w-full rounded-full text-base font-bold text-primary" aria-expanded={whole} onClick={() => setWhole(!whole)}>{t('sale.rules.whole')}<ChevronDown className={cn('ml-1.5 h-5 w-5', whole && 'rotate-180')} aria-hidden="true" /></Button>;

  return (
    <ProviderPage title={t(step === 'rules' ? `sale.rules.title.${role}` : step === 'permission' ? 'sale.rules.permissionTitle' : 'sale.rules.link')} backTo={home} footer={footer} pending={!terms && !error && isOnline} loadError={!terms ? error : null} onRetry={load} isOnline={isOnline}>
      {terms && step === 'rules' && (
        <div className="space-y-3">
          <section className="lf-paint lf-paint-leaf flex items-center gap-2 ps-4">
            <div className="min-w-0 flex-1 py-3"><p className="lf-head text-foreground">{t(`sale.rules.before.${role}`)}</p><p className="lf-cap text-foreground">{t('sale.rules.once')}</p></div>
            <img src={PERSON_PICTURE[role]} alt="" className="h-[88px] w-[32%] shrink-0 self-end object-contain object-bottom" />
          </section>
          <section className="lf-ink flex items-center gap-3 rounded-[24px] p-3.5">
            <Handshake className="lf-ink-key h-7 w-7 shrink-0" aria-hidden="true" />
            <div className="min-w-0"><p className="lf-head lf-ink-key leading-snug">{terms.rules.body.lead}</p><p className="lf-lab leading-snug">{terms.rules.body.sub}</p></div>
          </section>
          <Signs rules={terms.rules.body.rules} />
          {openWhole}
          {whole && <Clauses clauses={terms.rules.body.clauses} numbered />}
          <SaveError message={saveError} />
        </div>
      )}
      {terms && step === 'permission' && (
        <div className="space-y-3">
          <p className="lf-lab text-foreground">{terms.permission.body.lead}</p>
          <Signs rules={terms.permission.body.rules} />
          <Clauses clauses={terms.permission.body.clauses} />
          <SaveError message={saveError} />
        </div>
      )}
      {terms && step === 'agreed' && (
        <div className="space-y-3">
          <section className="rounded-[24px] bg-success-soft px-3.5">
            <ul className="divide-y divide-border">
              <SignRow icon={Handshake} text={t(`sale.rules.title.${role}`)} sub={terms.terms_at ? t('sale.rules.agreedOn', { date: formatDay(terms.terms_at) }) : undefined} />
              <SignRow icon={ShieldCheck} text={t('sale.rules.permissionTitle')} sub={terms.contact_at ? t('sale.rules.agreedOn', { date: formatDay(terms.contact_at) }) : undefined} />
            </ul>
          </section>
          {(terms.help_phone || terms.help_email) && (
            <section className="space-y-2 rounded-[24px] border border-border bg-card p-3.5">
              <p className="lf-lab text-foreground">{t('sale.rules.help')}</p>
              {terms.help_phone && <a href={phoneLink(terms.help_phone)} className="lf-lab flex min-h-[44px] items-center gap-3 text-primary"><Phone className="h-5 w-5 shrink-0" aria-hidden="true" />{terms.help_phone}</a>}
              {terms.help_email && <a href={`mailto:${terms.help_email}`} className="lf-lab flex min-h-[44px] items-center gap-3 break-all text-primary"><Mail className="h-5 w-5 shrink-0" aria-hidden="true" />{terms.help_email}</a>}
            </section>
          )}
          <Signs rules={terms.rules.body.rules} />
          {openWhole}
          {whole && <Clauses clauses={terms.rules.body.clauses} numbered />}
          <SaveError message={saveError} />
          {asking ? (
            <div className="space-y-2.5 rounded-[24px] border border-border bg-card p-3.5">
              <p className="lf-lab text-center text-foreground">{t(`sale.rules.takeBackQuestion.${role}`)}</p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" className="h-12 rounded-full text-base font-bold" disabled={busy} onClick={() => setAsking(false)}>{t('sale.goBack')}</Button>
                <Button className="h-12 whitespace-normal rounded-full px-2 text-base font-bold leading-tight" disabled={busy || !isOnline} onClick={() => say('CONTACT', false)}>{t('sale.rules.takeBackYes')}</Button>
              </div>
            </div>
          ) : <Button variant="ghost" className="h-12 w-full rounded-full text-base font-bold" onClick={() => setAsking(true)}>{t('sale.rules.takeBack')}</Button>}
        </div>
      )}
    </ProviderPage>
  );
}
