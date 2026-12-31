import { useState } from 'react';
import { useCropNames } from '@/hooks/useCropNames';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { TrendingUp, TrendingDown, Wallet, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { buildBusinessReport, type TransactionRow } from '@/lib/analytics/businessReport';
import type { CropOutcomeRow } from '@/lib/analytics/analyticsContract';
import { formatMoney, formatNumber, latnLocale } from '@/lib/analytics/formulas';

export function BusinessSummary({ rows, outcomes, since, until, unavailable, outcomesUnavailable = false, landNames = {} }: {
  rows: TransactionRow[]; outcomes: CropOutcomeRow[]; since: string; until: string; unavailable: boolean; outcomesUnavailable?: boolean; landNames?: Record<string, string>;
}) {
  const { t, i18n } = useTranslation();
  const cropNameOf = useCropNames();
  const navigate = useNavigate();
  const [visible, setVisible] = useState(10);
  const locale = latnLocale(i18n.language);
  const report = buildBusinessReport(rows);
  const date = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  const ledger = [...rows].sort((a, b) => b.transaction_date.localeCompare(a.transaction_date));
  const harvests = outcomes.filter(s => s.actual_yield_quintals != null && s.actual_harvest_date);
  return (
    <section className="space-y-3 border-b border-border pb-4">
      <div>
        <h2 className="text-base font-semibold text-foreground">{t('analytics.business.title')}</h2>
        <p className="text-xs text-muted-foreground">{date(since)} – {date(until)}</p>
        <Button variant="outline" className="mt-2 h-12 w-full rounded-full text-base font-bold" onClick={() => navigate('/app/account-book')}><Wallet className="mr-2 h-5 w-5" aria-hidden="true" />{t('sale.account.open')}</Button>
      </div>
      {unavailable ? <p role="status" className="text-sm text-destructive">{t('analytics.business.unavailable')}</p>
        : report.currencies.length === 0 ? <p className="text-sm text-muted-foreground">{t('analytics.business.empty')}</p>
        : report.currencies.map(g => (
          <div key={g.currency} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {([
                ['income', g.income, TrendingUp], ['expenses', g.expenses, TrendingDown], ['cash_flow', g.netCashFlow, Wallet],
              ] as const).map(([key, value, Icon]) => (
                <div key={key} className={key === 'cash_flow' ? 'col-span-2 border-t border-border py-2' : 'py-2'}>
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Icon className="h-4 w-4" />{t(`analytics.business.${key}`)}</p>
                  <p className="break-words text-xl font-semibold text-foreground">{formatMoney(value, locale, g.currency)}</p>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{t('analytics.business.cash_note')}</p>
            <h3 className="text-sm font-semibold">{t('analytics.business.monthly')}</h3>
            <div className="divide-y divide-border">
              {g.months.map(m => (
                <div key={m.month} className="grid grid-cols-3 gap-2 py-2 text-xs">
                  <span>{new Date(`${m.month}-01T12:00:00`).toLocaleDateString(locale, { month: 'short', year: 'numeric' })}</span>
                  <span className="break-words">{t('analytics.business.income')}: {formatMoney(m.income, locale, g.currency)}</span>
                  <span className="break-words">{t('analytics.business.expenses')}: {formatMoney(m.expenses, locale, g.currency)}</span>
                </div>
              ))}
            </div>
            {g.categories.length > 0 && <>
              <h3 className="text-sm font-semibold">{t('analytics.business.categories')}</h3>
              {g.categories.map(c => <div key={c.category} className="flex justify-between gap-2 text-xs">
                <span className="break-words">{t(`analytics.business.category.${c.category}`, { defaultValue: t('analytics.business.other') })}</span>
                <span className="shrink-0">{formatMoney(c.amount, locale, g.currency)}</span>
              </div>)}
            </>}
          </div>
        ))}
      {!unavailable && report.unallocated > 0 && <p className="text-xs text-muted-foreground">{t('analytics.business.unallocated', { count: report.unallocated })}</p>}
      {report.excluded > 0 && <p className="text-xs text-destructive">{t('analytics.business.excluded', { count: report.excluded })}</p>}
      {!unavailable && ledger.length > 0 && <>
        <h3 className="text-sm font-semibold">{t('analytics.business.records')}</h3>
        <ul className="divide-y divide-border">
          {ledger.slice(0, visible).map(r => <li key={r.id} className="flex items-center justify-between gap-2 py-2">
            <div className="min-w-0 text-xs"><p>{date(r.transaction_date)}</p><p className="text-muted-foreground">{r.land_id ? landNames[r.land_id] : t('analytics.all_farm')} · {t(`analytics.business.${r.transaction_type === 'income' ? 'income' : 'expenses'}`)}</p></div>
            <span className="break-words text-sm font-medium">{formatMoney(r.amount, locale, r.currency)}</span>
          </li>)}
        </ul>
        {visible < ledger.length && <Button variant="surface" onClick={() => setVisible(v => v + 10)}><ChevronDown />{t('analytics.business.more')}</Button>}
      </>}
      <div className="border-t border-border pt-3">
        <h3 className="text-sm font-semibold">{t('analytics.business.harvests')}</h3>
        {outcomesUnavailable ? <p className="mt-1 text-xs text-muted-foreground">{t('analytics.business.partial')}</p> : harvests.length === 0 ? <p className="mt-1 text-xs text-muted-foreground">{t('analytics.business.no_harvests')}</p>
          : harvests.map(s => <div key={s.id} className="flex justify-between gap-2 py-2 text-xs"><span className="min-w-0 break-words">{landNames[s.land_id]} · {cropNameOf(s.crop_name, s.crop_id)}<span className="block text-muted-foreground">{s.actual_harvest_date ? date(s.actual_harvest_date) : '—'}</span></span><span>{formatNumber(s.actual_yield_quintals, 1, locale)} {t('analytics.units.quintal')}</span></div>)}
      </div>
    </section>
  );
}
