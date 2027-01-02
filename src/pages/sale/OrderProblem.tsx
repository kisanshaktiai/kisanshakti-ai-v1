import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Ban, Banknote, CircleAlert, Clock3, Frown, PackageX, Phone, PhoneOff, Scale, Tag, UserX, type LucideIcon } from 'lucide-react';
import '@/living/living.css';
import { Button } from '@/components/ui/button';
import { PrimaryAction, ProviderPage, SaveError, SwitchRow, TileGrid } from '@/components/provider/ProviderUi';
import { useBoughtOrders, useMySale } from '@/hooks/useProduce';
import { produceService, type MarketRole, type ReportReason } from '@/services/produceService';
import { phoneLink } from '@/lib/farmServicesText';
import { CUSTOMER_ROUTES, SALE_ROUTES } from '@/lib/saleRoutes';
import { saleErrorMessage } from '@/lib/saleText';

const REASONS: Record<MarketRole, [ReportReason, LucideIcon][]> = {
  FARMER: [['NOT_PAID', Banknote], ['ASKED_ADVANCE', CircleAlert], ['NUMBER_MISUSE', PhoneOff], ['BAD_BEHAVIOUR', Frown]],
  CUSTOMER: [['NOT_THERE', UserX], ['GOODS_BAD', PackageX], ['LESS_WEIGHT', Scale], ['PRICE_CHANGED', Tag], ['ASKED_ADVANCE', CircleAlert], ['NUMBER_MISUSE', PhoneOff], ['BAD_BEHAVIOUR', Frown]],
};
/** Problems in which money may already be gone: the cyber helpline is shown first. */
const MONEY_GONE: ReportReason[] = ['ASKED_ADVANCE'];

/** Something went wrong with a booking: one tap says what, and the other person can be stopped. */
export default function OrderProblem({ role }: { role: MarketRole }) {
  const { t, i18n } = useTranslation();
  const { orderId } = useParams();
  const navigate = useNavigate();
  const sale = useMySale(role === 'FARMER');
  const bought = useBoughtOrders(role === 'CUSTOMER');
  const { error, isOnline, reload } = role === 'FARMER' ? sale : bought;
  const orders = role === 'FARMER' ? sale.mine?.orders ?? null : bought.orders;
  const order = orders?.find((o) => o.id === orderId) ?? null;
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [block, setBlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [fraudPhone, setFraudPhone] = useState<string | null>(null);
  const back = role === 'FARMER' ? SALE_ROUTES.order(orderId ?? '') : CUSTOMER_ROUTES.orders;
  const language = (i18n.language ?? 'en').split('-')[0];

  useEffect(() => {
    let live = true;
    produceService.terms(role, language).then((terms) => { if (live) setFraudPhone(terms.fraud_phone); }).catch(() => { /* the problem can be sent without it */ });
    return () => { live = false; };
  }, [role, language]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true); setSaveError(null);
    try { await action(); navigate(back, { replace: true }); } catch (e) { setSaveError(saleErrorMessage(e)); } finally { setBusy(false); }
  };
  const ready = !!order && !!order.can_report;

  return (
    <ProviderPage title={t('sale.problem.title')} backTo={back} pending={!orders && !error && isOnline} loadError={!orders ? error : null} onRetry={reload} isOnline={isOnline}
      footer={ready ? <PrimaryAction busy={busy} disabled={!reason || !isOnline} onClick={() => run(() => produceService.report(role, order.id, reason!, block && !order.blocked))}>{t('sale.problem.send')}</PrimaryAction> : undefined}>
      {orders && !ready && <p className="lf-lab py-8 text-center text-foreground">{t('sale.errors.SALE_ORDER_NOT_FOUND')}</p>}
      {ready && (
        <div className="space-y-3">
          <TileGrid label={t('sale.problem.title')} selected={reason ? [reason] : []} onToggle={(v) => setReason(v as ReportReason)} disabled={busy} options={REASONS[role].map(([value, icon]) => ({ value, icon, label: t(`sale.problem.reason.${value}`) }))} />
          {fraudPhone && (reason === null || MONEY_GONE.includes(reason)) && (
            <section className="space-y-2 rounded-[24px] bg-destructive-soft p-3.5 text-center">
              <p className="lf-lab text-foreground">{t('sale.problem.moneyGone')}</p>
              <a href={phoneLink(fraudPhone)} className="flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-destructive px-4 text-lg font-bold text-destructive-foreground"><Phone className="h-5 w-5 shrink-0" aria-hidden="true" />{t('sale.problem.call', { phone: fraudPhone })}</a>
              <p className="lf-cap text-foreground">{t('sale.problem.callSub')}</p>
            </section>
          )}
          <p className="lf-lab flex items-start gap-3 rounded-[24px] border border-border bg-card p-3.5 text-foreground"><Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />{t('sale.problem.reply')}</p>
          <div className="rounded-[24px] border border-border bg-card p-3.5">
            {order.blocked ? (
              <div className="space-y-2">
                <p className="lf-lab flex items-start gap-3 text-foreground"><Ban className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />{t('sale.problem.blocked')}</p>
                <Button variant="outline" className="h-12 w-full rounded-full text-base font-bold" disabled={busy || !isOnline} onClick={() => run(() => produceService.block(role, order.id, false))}>{t('sale.problem.unblock')}</Button>
              </div>
            ) : <SwitchRow id="block" label={t('sale.problem.block')} hint={t(`sale.problem.blockHint.${role}`)} checked={block} onCheckedChange={setBlock} disabled={busy} />}
          </div>
          <SaveError message={saveError} />
        </div>
      )}
    </ProviderPage>
  );
}
