import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Check, ChevronRight, ImageDown, PencilLine, Power, Send, Star, Store, Tractor, Wallet, type LucideIcon } from 'lucide-react';
import '@/living/living.css';
import { Button } from '@/components/ui/button';
import { Panel, ProviderPage, SaveError } from '@/components/provider/ProviderUi';
import { useProviderWorkspace } from '@/hooks/useProviderWorkspace';
import { useAccountStore } from '@/stores/accountStore';
import { FARM_SERVICES_ROUTES } from '@/lib/farmServicesRoutes';
import { PROVIDER_ROUTES } from '@/lib/providerRoutes';
import { drawProviderCard, shareOrSavePicture } from '@/lib/providerCardImage';
import { serviceRateText } from '@/lib/providerText';
import { publicLink, sendOnWhatsApp } from '@/lib/publicLink';
import { qrMatrix, qrPath } from '@/lib/qr';
import { servicePicture } from '@/lib/servicePictures';
import { cn } from '@/lib/utils';

const NURSERY = 'NURSERY';
/** Services named on the card; more would not be read. */
const ON_CARD = 3;

/**
 * "My card": the provider's visiting card with a code to scan. He sends it on
 * WhatsApp, or saves it as a photo to print for his tractor or shop. A farmer
 * who opens it lands on this kind of work in his own app. Under it, the few
 * things that bring more work, each opening its own page. The card holds only
 * what farmers already see of him: no number, no place on a map.
 */
export default function ProviderCard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { workspace, catalogue, loading, loadError, isOnline, saving, saveError, reload } = useProviderWorkspace();
  const reach = useAccountStore((s) => s.reach.SERVICE_PROVIDER);
  const [making, setMaking] = useState(false);
  const [pictureError, setPictureError] = useState<string | null>(null);

  const profile = workspace?.profile ?? null;
  const active = useMemo(() => (workspace?.services ?? []).filter((s) => s.status === 'ACTIVE'), [workspace]);
  const first = active[0];
  const family = first
    ? catalogue?.categories.find((c) => c.code === first.category_code)?.parent_code ?? null
    : (workspace?.nursery_products.length ?? 0) > 0 ? NURSERY : null;
  const listed = profile?.listing_status === 'LISTED';
  const link = family ? publicLink(FARM_SERVICES_ROUTES.family(family)) : null;
  const qr = useMemo(() => (link ? qrMatrix(link) : null), [link]);
  const picture = servicePicture(first?.category_code ?? family, family);
  const area = reach?.village_name && reach.radius_km
    ? t('provider.card.area', { place: reach.village_name, km: reach.radius_km }) : null;
  const shown = active.slice(0, ON_CARD).map((s) => ({ id: s.id, title: s.title, rate: serviceRateText(s, catalogue?.pricingUnits ?? []) }));
  const stars = profile?.rating_average != null ? Number(profile.rating_average).toFixed(1) : null;

  const send = () => {
    const work = active.slice(0, ON_CARD).map((s) => s.title).join(', ');
    sendOnWhatsApp(t(link ? 'provider.card.text' : 'provider.card.textNoLink', { name: profile?.public_name ?? '', work, link: link ?? '' }));
  };
  const savePicture = async () => {
    if (making || !profile) return;
    setMaking(true);
    setPictureError(null);
    try {
      const blob = await drawProviderCard({
        name: profile.public_name, area, services: shown, stars: stars ? `★ ${stars}` : null, scan: t('provider.card.scan'), picture, qr,
      });
      if (!blob || !(await shareOrSavePicture(blob, 'my-card.png'))) setPictureError(t('provider.card.pictureFailed'));
    } catch {
      setPictureError(t('provider.card.pictureFailed'));
    } finally {
      setMaking(false);
    }
  };

  const steps: { key: string; icon: LucideIcon; done: boolean; to: string }[] = workspace && profile ? [
    { key: 'accept', icon: Power, done: profile.accepts_requests, to: PROVIDER_ROUTES.home },
    { key: 'rate', icon: Wallet, done: active.length > 0 && active.every((s) => s.base_rate != null), to: PROVIDER_ROUTES.services },
    { key: 'about', icon: PencilLine, done: !!profile.about_text, to: PROVIDER_ROUTES.profile },
    { key: 'equipment', icon: Tractor, done: workspace.equipment.length > 0, to: PROVIDER_ROUTES.equipment },
    { key: 'stars', icon: Star, done: profile.rating_average != null, to: PROVIDER_ROUTES.requests },
  ] : [];

  return (
    <ProviderPage
      title={t('provider.card.title')}
      pending={(loading && !workspace) || !catalogue}
      loadError={loadError}
      onRetry={reload}
      isOnline={isOnline}
    >
      {workspace && catalogue && (
        <div className="space-y-4">
          <SaveError message={saveError ?? pictureError} />
          {!listed || !profile ? (
            <Panel className="space-y-3 p-5 text-center">
              <Store className="mx-auto h-10 w-10 text-primary" strokeWidth={1.5} aria-hidden="true" />
              <p className="lf-head text-foreground">{t('provider.card.notReady')}</p>
              <Button className="h-14 w-full rounded-full text-base font-bold" onClick={() => navigate(PROVIDER_ROUTES.home)}>
                {t('provider.card.finish')}
                <ArrowRight className="ml-1.5 h-5 w-5 shrink-0" aria-hidden="true" />
              </Button>
            </Panel>
          ) : (
            <>
              <article className="overflow-hidden rounded-[30px] bg-primary text-primary-foreground">
                <div className="flex items-start gap-2 px-4 pt-4">
                  <div className="min-w-0 flex-1">
                    <h2 className="lf-big">{profile.public_name}</h2>
                    {area && <p className="lf-cap">{area}</p>}
                  </div>
                  {stars && (
                    <span className="lf-lab inline-flex shrink-0 items-center gap-1 rounded-full bg-accent px-3 py-1 text-accent-foreground">
                      <Star className="h-4 w-4 fill-current" aria-hidden="true" />{stars}
                    </span>
                  )}
                </div>
                {picture && <img src={picture} alt="" className="mx-auto h-[190px] w-[86%] object-contain" />}
                <div className="m-3 flex items-center gap-3 rounded-[24px] bg-card p-3 text-foreground">
                  {qr && (
                    <svg viewBox={`-4 -4 ${qr.length + 8} ${qr.length + 8}`} role="img" aria-label={t('provider.card.scan')} className="h-[116px] w-[116px] shrink-0 rounded-xl bg-white text-black" shapeRendering="crispEdges">
                      <path d={qrPath(qr)} fill="currentColor" />
                    </svg>
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    {shown.map((s) => (
                      <p key={s.id} className="leading-snug">
                        <span className="lf-lab block break-words leading-snug">{s.title}</span>
                        <span className="lf-cap block font-bold leading-snug text-primary">{s.rate}</span>
                      </p>
                    ))}
                    {qr && <p className="lf-cap leading-snug text-muted-foreground">{t('provider.card.scan')}</p>}
                  </div>
                </div>
              </article>
              <div className="space-y-2">
                <Button className="h-14 w-full rounded-full text-base font-bold" onClick={send}>
                  <Send className="mr-1.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  {t('provider.card.send')}
                </Button>
                <Button variant="outline" className="h-12 w-full rounded-full text-base font-semibold" disabled={making} onClick={savePicture}>
                  <ImageDown className="mr-1.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  {t('provider.card.picture')}
                </Button>
                <p className="lf-cap text-center text-muted-foreground">{t('provider.card.printHint')}</p>
              </div>
            </>
          )}

          {steps.length > 0 && (
            <section className="space-y-2">
              <h2 className="lf-head text-foreground">{t('provider.card.moreTitle')}</h2>
              <Panel className="p-0">
                <ul className="divide-y divide-border">
                  {steps.map(({ key, icon: Icon, done, to }) => (
                    <li key={key}>
                      <button type="button" disabled={done || saving} onClick={() => navigate(to)} className="flex min-h-[68px] w-full items-center gap-3 px-3 py-2.5 text-left">
                        <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-2xl', done ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary')}>
                          {done ? <Check className="h-6 w-6" aria-hidden="true" /> : <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
                        </span>
                        <span className={cn('min-w-0 flex-1', done && 'opacity-60')}>
                          <span className="lf-lab block leading-snug text-foreground">{t(`provider.card.step.${key}`)}</span>
                          {!done && <span className="lf-cap block leading-snug text-muted-foreground">{t(`provider.card.stepSub.${key}`)}</span>}
                        </span>
                        {!done && <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
                      </button>
                    </li>
                  ))}
                </ul>
              </Panel>
            </section>
          )}
        </div>
      )}
    </ProviderPage>
  );
}
