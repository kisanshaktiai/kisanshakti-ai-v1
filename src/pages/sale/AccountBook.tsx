import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bug, ChevronRight, Droplets, FlaskConical, Minus, MoreHorizontal, Pencil, Plus, Sprout, Tractor, Trash2, Undo2, Users, Wallet, Wheat, type LucideIcon } from 'lucide-react';
import '@/living/living.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { BigNumber, Field, INPUT_CLASS, PrimaryAction, ProviderPage, Question, SaveError, TileGrid } from '@/components/provider/ProviderUi';
import { useMyCredit } from '@/hooks/useCredit';
import { useCropNames } from '@/hooks/useCropNames';
import { useGoodsNames } from '@/hooks/useGoodsNames';
import { useLands } from '@/hooks/useLands';
import { useOfflineStatus } from '@/hooks/useOfflineStatus';
import { EXPENSE_KINDS, farmAccountService, INCOME_KINDS, type AccountBook as Book, type AccountEntry, type EntryType, type UnpricedJob } from '@/services/farmAccountService';
import { isSwitchedOff } from '@/services/produceService';
import { dayValue } from '@/lib/farmServicesText';
import { FARM_SERVICES_ROUTES } from '@/lib/farmServicesRoutes';
import { catalogueLabel, formatDay, formatMoney, numberOrNull } from '@/lib/providerText';
import { SALE_ROUTES } from '@/lib/saleRoutes';
import { periodDays, saleErrorMessage, type AccountPeriod } from '@/lib/saleText';
import { THING_PICTURE } from '@/lib/servicePictures';
import { cn } from '@/lib/utils';

const ICON: Record<string, LucideIcon> = {
  fertilizers: FlaskConical, pesticides: Bug, seeds: Sprout, labor: Users, machinery: Tractor, irrigation: Droplets, other: MoreHorizontal, produce_sale: Wheat, other_income: Wallet,
};
const PERIODS: AccountPeriod[] = ['month', 'quarter', 'year'];
const LINES = 10;

interface Draft { id: string; type: EntryType; category: string; amount: string; date: string; landId: string; note: string; job?: UnpricedJob }

/**
 * "My account": money that came in and money that went out, and what is left.
 * Sales, finished services and shop orders are there by themselves; he adds
 * the rest with one big button. The same lines feed the Analytics page.
 */
export default function AccountBook() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const cropName = useCropNames();
  const soldName = useGoodsNames();
  const isOnline = useOfflineStatus();
  const { lands } = useLands();
  const { due, currency: creditCurrency } = useMyCredit();
  const [period, setPeriod] = useState<AccountPeriod>('year');
  const [book, setBook] = useState<Book | null>(null);
  const [off, setOff] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [takenOut, setTakenOut] = useState<string | null>(null);
  const [shown, setShown] = useState(LINES);
  const request = useRef(0);

  const load = useCallback(async () => {
    const mine = ++request.current;
    setError(null);
    const { from, to } = periodDays(period, dayValue(0));
    try {
      const next = await farmAccountService.book(from, to);
      if (mine === request.current) setBook(next);
    } catch (e) {
      if (mine !== request.current) return;
      if (isSwitchedOff(e)) setOff(true); else setError(saleErrorMessage(e));
    }
  }, [period]);
  useEffect(() => { if (isOnline) void load(); }, [isOnline, load]);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true); setSaveError(null);
    try { await action(); await load(); return true; } catch (e) { setSaveError(saleErrorMessage(e)); return false; } finally { setBusy(false); }
  };
  const currency = book?.currency ?? 'INR';
  const money = (n: number) => formatMoney(Number(n), currency);
  const kind = (code: string) => t(`sale.account.kind.${code}`, { defaultValue: t('sale.account.kind.other') });
  const landName = (id: string | null) => (lands as { id: string; name?: string | null }[] | undefined)?.find((l) => l.id === id)?.name ?? null;
  const start = (d: Partial<Draft>) => { setSaveError(null); setDraft({ id: crypto.randomUUID(), type: 'expense', category: '', amount: '', date: dayValue(0), landId: '', note: '', ...d }); document.querySelector('main')?.scrollTo({ top: 0 }); };

  const lineTitle = (e: AccountEntry) => e.source_kind === 'SERVICE_REQUEST' && (e.service_code || e.service_family) ? catalogueLabel('category', e.service_code ?? e.service_family)
    : e.goods ? soldName({ goods: e.goods }) : e.type === 'income' && e.crop_name ? cropName(e.crop_name) : e.note || kind(e.category);
  const lineSub = (e: AccountEntry) => [formatDay(e.date), e.source_kind ? t(`sale.account.from.${e.source_kind}`) : kind(e.category), landName(e.land_id)].filter(Boolean).join(' · ');

  // ---------------------------------------------------------------- writing a line
  if (draft) {
    const typed = numberOrNull(draft.amount);
    const kinds = draft.type === 'expense' ? EXPENSE_KINDS : INCOME_KINDS;
    const change = (d: Partial<Draft>) => setDraft({ ...draft, ...d });
    const save = async () => {
      if (await run(() => farmAccountService.save({
        id: draft.id, amount: draft.amount, date: draft.date, ...(draft.job ? { request_id: draft.job.request_id } : { type: draft.type, category: draft.category, land_id: draft.landId || null, note: draft.note }),
      }))) setDraft(null);
    };
    return (
      <ProviderPage title={t(draft.job ? 'sale.account.jobPrice' : draft.type === 'expense' ? 'sale.account.addExpense' : 'sale.account.addIncome')} onBack={() => setDraft(null)} isOnline={isOnline}
        footer={<PrimaryAction busy={busy} disabled={!isOnline || !typed || typed <= 0 || !draft.date || (!draft.job && !draft.category)} onClick={save}>{t('sale.save')}</PrimaryAction>}>
        <div className="space-y-4">
          {draft.job ? (
            <p className="lf-head text-foreground">{catalogueLabel('category', draft.job.category_code ?? draft.job.family_code)}{draft.job.provider ? ` · ${draft.job.provider}` : ''}</p>
          ) : (
            <section className="space-y-2">
              <Question>{t(draft.type === 'expense' ? 'sale.account.onWhat' : 'sale.account.fromWhat')}</Question>
              <TileGrid label={t('sale.account.onWhat')} columns={draft.type === 'expense' ? 3 : 2} selected={[draft.category]} onToggle={(category) => change({ category })} options={kinds.map((k) => ({ value: k, label: kind(k), icon: ICON[k] }))} disabled={busy} />
            </section>
          )}
          <BigNumber id="amount" label={t('sale.account.howMuch')} value={draft.amount} onChange={(amount) => change({ amount })} step={100} disabled={busy} />
          <Field label={t('sale.account.when')} htmlFor="entry-day"><Input id="entry-day" type="date" value={draft.date} max={dayValue(0)} onChange={(e) => change({ date: e.target.value })} className={INPUT_CLASS} disabled={busy} /></Field>
          {!draft.job && !!lands?.length && (
            <section className="space-y-2">
              <Question hint={t('sale.account.landHint')}>{t('sale.account.whichLand')}</Question>
              <TileGrid label={t('sale.account.whichLand')} selected={[draft.landId]} onToggle={(landId) => change({ landId: draft.landId === landId ? '' : landId })} options={(lands as { id: string; name?: string | null }[]).map((l) => ({ value: l.id, label: l.name || t('home.unnamed_land') }))} disabled={busy} />
            </section>
          )}
          {!draft.job && <Field label={t('sale.account.note')} htmlFor="entry-note"><Input id="entry-note" value={draft.note} maxLength={120} onChange={(e) => change({ note: e.target.value })} className={INPUT_CLASS} disabled={busy} /></Field>}
          <SaveError message={saveError} />
        </div>
      </ProviderPage>
    );
  }

  // ---------------------------------------------------------------- the book
  const left = book ? Number(book.income) - Number(book.expense) : 0;
  const most = Math.max(1, ...(book?.kinds ?? []).filter((k) => k.type === 'expense').map((k) => Number(k.amount)));
  const landRows = (book?.lands ?? []).filter((l) => l.land_id);
  return (
    <ProviderPage title={t('sale.account.title')} backTo={SALE_ROUTES.home} pending={!book && !error && !off && isOnline} loadError={!book ? error : null} onRetry={load} isOnline={isOnline}>
      {off && <p className="lf-lab py-8 text-center text-foreground">{t('sale.account.notStarted')}</p>}
      {book && !off && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-1 rounded-[var(--lf-r)] border border-border bg-muted p-1" role="group" aria-label={t('sale.account.period')}>
            {PERIODS.map((p) => <button key={p} type="button" aria-pressed={period === p} onClick={() => { setPeriod(p); setShown(LINES); }} className={cn('lf-cap min-h-[48px] rounded-2xl px-1 font-bold leading-tight', period === p ? 'bg-primary text-primary-foreground' : 'text-foreground')}>{t(`sale.account.periods.${p}`)}</button>)}
          </div>

          <section className="lf-ink overflow-hidden rounded-[30px] p-4">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <p className="lf-cap lf-ink-soft">{t(left >= 0 ? 'sale.account.left' : 'sale.account.short')}</p>
                <p className={cn('lf-big tabular-nums', left >= 0 && 'lf-ink-key')} style={{ fontSize: 'clamp(30px, 10vw, 44px)' }}>{money(Math.abs(left))}</p>
              </div>
              <img src={THING_PICTURE.ledger} alt="" className="h-[84px] w-[32%] shrink-0 object-contain" />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {([['income', book.income, Plus], ['expense', book.expense, Minus]] as const).map(([key, value, Icon]) => (
                <div key={key} className="min-w-0 rounded-[20px] bg-background/10 px-3 py-2.5">
                  <p className="lf-cap lf-ink-soft flex items-center gap-1"><Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{t(`sale.account.${key}`)}</p>
                  <p className="lf-head tabular-nums break-words">{money(value)}</p>
                </div>
              ))}
            </div>
            <p className="lf-cap lf-ink-soft pt-2.5">{t('sale.account.onlyWritten')}</p>
          </section>

          <div className="grid grid-cols-2 gap-2">
            <Button className="h-14 gap-1.5 whitespace-normal rounded-full px-2 text-base font-bold leading-tight" disabled={!isOnline} onClick={() => start({ type: 'expense' })}><Minus className="h-5 w-5 shrink-0" aria-hidden="true" />{t('sale.account.addExpense')}</Button>
            <Button variant="outline" className="h-14 gap-1.5 whitespace-normal rounded-full px-2 text-base font-bold leading-tight" disabled={!isOnline} onClick={() => start({ type: 'income' })}><Plus className="h-5 w-5 shrink-0" aria-hidden="true" />{t('sale.account.addIncome')}</Button>
          </div>
          <SaveError message={saveError} />
          {takenOut && <Button variant="outline" className="h-12 w-full gap-2 rounded-full text-base font-bold" disabled={busy} onClick={async () => { if (await run(() => farmAccountService.takeOut(takenOut, false))) setTakenOut(null); }}><Undo2 className="h-5 w-5" aria-hidden="true" />{t('sale.account.putBack')}</Button>}

          {(Number(book.to_come) > 0 || due > 0) && (
            <div className={cn('grid gap-2', Number(book.to_come) > 0 && due > 0 && 'grid-cols-2')}>
              {Number(book.to_come) > 0 && <button type="button" onClick={() => navigate(SALE_ROUTES.home)} className="lf-paint lf-paint-leaf min-w-0 p-3 text-start"><span className="lf-cap block text-foreground">{t('sale.account.toCome')}</span><span className="lf-head block tabular-nums text-foreground">{money(book.to_come)}</span></button>}
              {due > 0 && <button type="button" onClick={() => navigate(FARM_SERVICES_ROUTES.credit)} className="lf-paint lf-paint-sun min-w-0 p-3 text-start"><span className="lf-cap block text-foreground">{t('sale.account.toPay')}</span><span className="lf-head block tabular-nums text-foreground">{formatMoney(due, creditCurrency)}</span></button>}
            </div>
          )}

          {book.unpriced.length > 0 && (
            <section className="space-y-2">
              <Question>{t('sale.account.unpriced')}</Question>
              {book.unpriced.map((j) => (
                <button key={j.request_id} type="button" disabled={!isOnline} onClick={() => start({ job: j, date: j.date })} className="flex w-full items-center gap-3 rounded-[24px] border border-warning bg-card p-3 text-start">
                  <span className="min-w-0 flex-1"><span className="lf-head block leading-tight text-foreground break-words">{catalogueLabel('category', j.category_code ?? j.family_code)}</span><span className="lf-cap block text-muted-foreground">{formatDay(j.date)}{j.provider ? ` · ${j.provider}` : ''}</span></span>
                  <span className="lf-lab flex shrink-0 items-center text-primary">{t('sale.account.writePrice')}<ChevronRight className="h-5 w-5" aria-hidden="true" /></span>
                </button>
              ))}
            </section>
          )}

          {Number(book.expense) > 0 && (
            <section className="space-y-2.5 rounded-[26px] border border-border bg-card p-3.5">
              <h2 className="lf-head text-foreground">{t('sale.account.where')}</h2>
              {book.kinds.filter((k) => k.type === 'expense').map((k) => {
                const Icon = ICON[k.category] ?? MoreHorizontal;
                return (
                  <div key={k.category} className="flex items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="lf-lab flex justify-between gap-2 text-foreground"><span className="min-w-0 break-words">{kind(k.category)}</span><span className="shrink-0 tabular-nums">{money(k.amount)}</span></p>
                      <span className="mt-1 block h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true"><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(3, (Number(k.amount) / most) * 100)}%` }} /></span>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {landRows.length > 0 && (
            <section className="space-y-2 rounded-[26px] border border-border bg-card p-3.5">
              <h2 className="lf-head text-foreground">{t('sale.account.byLand')}</h2>
              {landRows.map((l) => (
                <div key={l.land_id} className="border-t border-border pt-2 first-of-type:border-0">
                  <p className="lf-lab flex justify-between gap-2 text-foreground"><span className="min-w-0 break-words">{l.name || t('home.unnamed_land')}</span><span className="shrink-0 tabular-nums">{money(Number(l.income) - Number(l.expense))}</span></p>
                  <p className="lf-cap text-muted-foreground">{t('sale.account.income')} {money(l.income)} · {t('sale.account.expense')} {money(l.expense)}</p>
                </div>
              ))}
            </section>
          )}

          <section className="space-y-2">
            <Question>{t('sale.account.lines')}</Question>
            {book.entries.length === 0 && <p className="lf-lab py-3 text-center text-foreground">{t('sale.account.empty')}</p>}
            <ul className="space-y-2">
              {book.entries.slice(0, shown).map((e) => {
                const Icon = ICON[e.category] ?? MoreHorizontal;
                const isIn = e.type === 'income';
                return (
                  <li key={e.id} className="rounded-[24px] border border-border bg-card">
                    <button type="button" aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? null : e.id)} className="flex w-full items-center gap-3 p-3 text-start">
                      <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-2xl', isIn ? 'bg-success-soft text-success' : 'bg-muted text-foreground')}><Icon className="h-5 w-5" aria-hidden="true" /></span>
                      <span className="min-w-0 flex-1"><span className="lf-lab block leading-tight text-foreground break-words">{lineTitle(e)}</span><span className="lf-cap block leading-snug text-muted-foreground">{lineSub(e)}</span></span>
                      <span className={cn('lf-head shrink-0 tabular-nums', isIn ? 'text-success' : 'text-foreground')}>{isIn ? '+' : '−'}{money(e.amount)}</span>
                    </button>
                    {open === e.id && (
                      <div className="flex gap-2 px-3 pb-3">
                        {e.source_kind !== 'PRODUCE_ORDER' && <Button variant="outline" className="h-12 flex-1 gap-1.5 rounded-full text-base font-bold" disabled={busy || !isOnline} onClick={() => start({ id: e.id, type: e.type, category: e.category, amount: String(Number(e.amount)), date: e.date, landId: e.land_id ?? '', note: e.note ?? '' })}><Pencil className="h-4 w-4" aria-hidden="true" />{t('sale.account.change')}</Button>}
                        <Button variant="outline" className="h-12 flex-1 gap-1.5 rounded-full text-base font-bold" disabled={busy || !isOnline} onClick={async () => { if (await run(() => farmAccountService.takeOut(e.id, true))) { setTakenOut(e.id); setOpen(null); } }}><Trash2 className="h-4 w-4" aria-hidden="true" />{t('sale.account.takeOut')}</Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {book.entries.length > shown && <Button variant="ghost" className="h-12 w-full rounded-full text-base font-bold" onClick={() => setShown((n) => n + LINES)}>{t('sale.more')}</Button>}
          </section>
          <p className="lf-cap px-2 text-center text-muted-foreground">{t('sale.account.private')}</p>
        </div>
      )}
    </ProviderPage>
  );
}
