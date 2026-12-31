import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, ChevronRight, Search, UserPlus } from 'lucide-react';
import '@/living/living.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { INPUT_CLASS, PrimaryAction, ProviderPage } from '@/components/provider/ProviderUi';
import { NameCircle } from '@/components/provider/CreditParts';
import { useCreditBook } from '@/hooks/useCredit';
import type { CreditPerson } from '@/services/creditService';
import { isDueToday, jobAmount, matchesPerson } from '@/lib/creditText';
import { dayValue } from '@/lib/farmServicesText';
import { PROVIDER_ROUTES } from '@/lib/providerRoutes';
import { catalogueLabel, formatDay, formatMoney } from '@/lib/providerText';
import { PERSON_PICTURE, servicePicture, THING_PICTURE } from '@/lib/servicePictures';
import { cn } from '@/lib/utils';

type TabKey = 'due' | 'today' | 'clear';
const TABS: TabKey[] = ['due', 'today', 'clear'];
/** From this many people on, a search box is worth its place. */
const SEARCH_FROM = 8;
const FIRST_JOBS = 3;

/**
 * The credit book: how much is due in all, what a farmer says he paid, the
 * finished jobs whose money is not written yet, and every person with his
 * balance. It is the notebook a provider keeps in his pocket, with the sums
 * done for him.
 */
export default function ProviderCredit() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { book, error, isOnline, reload } = useCreditBook();
  const [picked, setPicked] = useState<TabKey>('due');
  const [query, setQuery] = useState('');
  const [allJobs, setAllJobs] = useState(false);

  const today = dayValue(0);
  const people = book?.people ?? [];
  const currency = book?.currency ?? 'INR';
  const groups: Record<TabKey, CreditPerson[]> = {
    due: people.filter((p) => Number(p.balance) > 0),
    today: people.filter((p) => isDueToday(p, today)),
    clear: people.filter((p) => Number(p.balance) <= 0),
  };
  const tab = groups[picked].length > 0 ? picked : TABS.find((k) => groups[k].length > 0) ?? 'due';
  const shown = query.trim() ? people.filter((p) => matchesPerson(p, query)) : groups[tab];
  const claims = people.filter((p) => p.claims > 0);
  const jobs = book?.unwritten_jobs ?? [];

  return (
    <ProviderPage
      title={t('provider.credit.title')}
      backTo={PROVIDER_ROUTES.home}
      pending={!book && !error && isOnline}
      loadError={!book ? error : null}
      onRetry={reload}
      isOnline={isOnline}
      footer={book ? <PrimaryAction onClick={() => navigate(PROVIDER_ROUTES.creditNew)} disabled={!isOnline} icon={UserPlus}>{t('provider.credit.addPerson')}</PrimaryAction> : undefined}
    >
      {book && (
        <div className="space-y-4">
          <section className="lf-ink overflow-hidden rounded-[30px]">
            <div className="flex items-center gap-2 ps-4">
              <div className="min-w-0 flex-1 py-4">
                <p className="lf-cap lf-ink-soft">{t('provider.credit.due')}</p>
                <p className="lf-big break-words tabular-nums" style={{ fontSize: 'clamp(30px, 10vw, 44px)' }}>{formatMoney(Number(book.due), currency)}</p>
                <p className="lf-cap lf-ink-key font-bold">{t('provider.credit.fromPeople', { count: book.due_people })}</p>
              </div>
              <img src={THING_PICTURE.ledger} alt="" className="h-[104px] w-[42%] shrink-0 object-contain" />
            </div>
            <p className="lf-lab flex items-center justify-between gap-3 border-t border-background/20 px-4 py-3">
              <span className="lf-ink-soft">{t('provider.credit.receivedMonth')}</span>
              <span className="text-lg font-extrabold tabular-nums">{formatMoney(Number(book.received_month), currency)}</span>
            </p>
          </section>

          {claims.map((p) => (
            <button key={p.id} type="button" onClick={() => navigate(PROVIDER_ROUTES.creditPerson(p.id))} className="flex w-full items-center gap-3 rounded-[26px] bg-accent p-3.5 text-left text-accent-foreground active:scale-[0.99]">
              <img src={PERSON_PICTURE.FARMER} alt="" className="h-12 w-12 shrink-0 rounded-full bg-card object-cover" />
              <span className="lf-head min-w-0 flex-1 leading-snug">{t('provider.credit.claim', { name: p.name })}</span>
              <span className="lf-ink grid h-11 w-11 shrink-0 place-items-center rounded-full"><ArrowRight className="h-6 w-6 rtl:rotate-180" aria-hidden="true" /></span>
            </button>
          ))}

          {jobs.length > 0 && (
            <section aria-labelledby="credit-jobs" className="space-y-2.5">
              <h2 id="credit-jobs" className="text-lg font-bold leading-snug text-foreground">{t('provider.credit.jobsTitle')}</h2>
              {(allJobs ? jobs : jobs.slice(0, FIRST_JOBS)).map((j) => {
                const picture = servicePicture(j.category_code ?? j.family_code, j.family_code);
                const amount = jobAmount(j);
                return (
                  <button key={j.request_id} type="button" onClick={() => navigate(PROVIDER_ROUTES.creditJob(j.request_id))} className="flex w-full items-center gap-3 rounded-[26px] border-2 border-warning bg-card p-3 text-left active:scale-[0.99]">
                    {picture && <img src={picture} alt="" loading="lazy" className="h-14 w-16 shrink-0 object-contain" />}
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-base font-bold leading-tight text-foreground">{j.farmer_name || t('provider.requests.farmer')}</span>
                      <span className="lf-cap block text-muted-foreground">{[j.title || catalogueLabel('category', j.category_code ?? j.family_code), formatDay(j.agreed_date)].join(' · ')}</span>
                      {amount != null && <span className="block text-base font-extrabold text-foreground">{formatMoney(amount, currency)}</span>}
                    </span>
                    <span className="lf-lab shrink-0 rounded-full bg-primary px-4 py-2.5 text-primary-foreground">{t('provider.credit.write')}</span>
                  </button>
                );
              })}
              {!allJobs && jobs.length > FIRST_JOBS && (
                <Button variant="outline" className="h-12 w-full rounded-full text-base font-semibold" onClick={() => setAllJobs(true)}>{t('provider.requests.showMore', { count: jobs.length - FIRST_JOBS })}</Button>
              )}
            </section>
          )}

          {people.length === 0 ? (
            <section className="lf-paint lf-paint-sun p-4 text-center">
              <img src={THING_PICTURE.money} alt="" className="mx-auto h-[120px] w-auto" />
              <p className="lf-head pt-2 text-foreground">{t('provider.credit.emptyTitle')}</p>
              <p className="lf-lab pt-1 font-medium text-foreground">{t('provider.credit.emptyText')}</p>
            </section>
          ) : (
            <>
              {people.length >= SEARCH_FROM && (
                <div className="relative">
                  <Search className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('provider.credit.search')} aria-label={t('provider.credit.search')} className={cn(INPUT_CLASS, 'rounded-full bg-card ps-12')} />
                </div>
              )}
              {!query.trim() && (
                <div role="tablist" aria-label={t('provider.credit.title')} className="grid grid-cols-3 gap-1.5">
                  {TABS.map((key) => {
                    const isOn = key === tab;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={isOn}
                        disabled={groups[key].length === 0}
                        onClick={() => setPicked(key)}
                        className={cn('flex min-h-[56px] min-w-0 flex-col items-center justify-center rounded-2xl border px-1 py-1 text-center disabled:opacity-50', isOn ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground')}
                      >
                        <span className="text-lg font-bold leading-tight">{groups[key].length}</span>
                        <span className="lf-cap max-w-full break-words font-semibold leading-tight">{t(`provider.credit.tabs.${key}`)}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              {shown.length === 0 && <p className="lf-lab py-3 text-center text-foreground">{t('provider.credit.searchNone')}</p>}
              <ul className="space-y-2">
                {shown.map((p) => {
                  const balance = Number(p.balance);
                  const late = isDueToday(p, today);
                  return (
                    <li key={p.id}>
                      <button type="button" onClick={() => navigate(PROVIDER_ROUTES.creditPerson(p.id))} className="flex w-full items-center gap-3 rounded-[24px] border border-border bg-card p-3 text-left active:scale-[0.99]">
                        <NameCircle name={p.name} />
                        <span className="min-w-0 flex-1">
                          <span className="block break-words text-base font-bold leading-tight text-foreground">{p.name}</span>
                          <span className="lf-cap block text-muted-foreground">{[p.village, p.last_on ? formatDay(p.last_on) : null].filter(Boolean).join(' · ')}</span>
                          {late && <span className="lf-cap block font-bold text-foreground"><span className="me-1.5 inline-block h-2 w-2 rounded-full bg-warning" aria-hidden="true" />{t('provider.credit.promised', { date: formatDay(p.promise_on!) })}</span>}
                          {p.disputed > 0 && <span className="lf-cap block font-bold text-destructive">{t('provider.credit.disputed')}</span>}
                        </span>
                        <span className="shrink-0 text-right">
                          <span className={cn('block text-lg font-extrabold leading-tight tabular-nums', balance > 0 ? 'text-foreground' : 'text-success')}>{formatMoney(Math.abs(balance), currency)}</span>
                          <span className="lf-cap block text-muted-foreground">{t(balance > 0 ? 'provider.credit.isDue' : balance < 0 ? 'provider.credit.isAhead' : 'provider.credit.isClear')}</span>
                        </span>
                        <ChevronRight className="-ms-1.5 h-5 w-5 shrink-0 text-muted-foreground rtl:rotate-180" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          <p className="lf-cap px-2 text-center text-muted-foreground">{t('provider.credit.privacy')}</p>
        </div>
      )}
    </ProviderPage>
  );
}
