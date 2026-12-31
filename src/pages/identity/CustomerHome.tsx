import { useTranslation } from 'react-i18next';
import { MapPin } from 'lucide-react';
import '@/living/living.css';
import { PageShell } from '@/components/layout/PageShell';
import { ReachCard } from '@/components/identity/ReachCard';
import { useAccountStore } from '@/stores/accountStore';
import { THING_PICTURE } from '@/lib/servicePictures';
import { useNearGoods } from '@/hooks/useProduce';
import { NearbyGoods } from '@/pages/customer/NearbyGoods';

const STEPS = [
  { key: 'see', picture: THING_PICTURE.basket },
  { key: 'talk', picture: THING_PICTURE.advice },
  { key: 'take', picture: THING_PICTURE.pickup },
] as const;

/**
 * Home of the Customer workspace: the goods of farmers near him (NearbyGoods).
 */
export default function CustomerHome() {
  const { available, ...goods } = useNearGoods();
  return available === false ? <NotStarted /> : <NearbyGoods {...goods} />;
}

/**
 * On a server without the produce sale the page says plainly that selling has
 * not started under the picture, asks for the area whose
 * produce he wants to see, and shows in three pictures how buying will go. No
 * sample produce is ever shown.
 */
function NotStarted() {
  const { t } = useTranslation();
  const account = useAccountStore((s) => s.account);
  const reach = useAccountStore((s) => s.reach.CUSTOMER) ?? null;
  const isSet = !!reach?.is_set && reach.radius_km != null;

  return (
    <PageShell variant="gradient-soft">
      <div>
        <p className="lf-cap text-muted-foreground">{t('identity.roles.CUSTOMER.name')}</p>
        <h1 className="text-xl font-bold leading-snug text-foreground break-words">
          {t('identity.home.greeting', { name: account?.displayName ?? '' })}
        </h1>
      </div>

      <section className="lf-paint lf-paint-sun">
        <div className="px-4 pt-4">
          <p className="lf-big text-foreground">{t('identity.home.CUSTOMER.heroTitle')}</p>
          <p className="lf-lab text-foreground">{t('identity.home.CUSTOMER.heroText')}</p>
        </div>
        <img src={THING_PICTURE.market} alt="" width={585} height={520} className="mx-auto block h-auto w-[86%] max-w-[340px]" />
        <div className="lf-ink m-3 mt-0 rounded-[24px] p-4">
          <p className="lf-head lf-ink-key">{t('identity.home.CUSTOMER.produceTitle')}</p>
          <p className="lf-lab font-medium">{t('identity.home.CUSTOMER.produceDescription')}</p>
          {isSet && (
            <p className="lf-cap lf-ink-soft flex items-center gap-1.5 pt-1.5">
              <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
              {t('identity.reach.summary', { village: reach!.village_name || t('identity.reach.villageSaved'), km: reach!.radius_km })}
            </p>
          )}
        </div>
      </section>

      <ReachCard role="CUSTOMER" />

      <section aria-labelledby="customer-how">
        <h2 id="customer-how" className="pb-2.5 text-lg font-bold text-foreground">{t('identity.home.CUSTOMER.howTitle')}</h2>
        <ol className="space-y-2.5">
          {STEPS.map(({ key, picture }, i) => (
            <li key={key} className="flex items-center gap-3 rounded-[26px] border border-border bg-card p-3">
              <span className="lf-ink grid h-9 w-9 shrink-0 place-items-center rounded-full text-base font-extrabold">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-bold leading-tight text-foreground">{t(`identity.home.CUSTOMER.steps.${key}.title`)}</span>
                <span className="lf-cap block text-muted-foreground">{t(`identity.home.CUSTOMER.steps.${key}.text`)}</span>
              </span>
              <img src={picture} alt="" loading="lazy" className="h-[72px] w-[88px] shrink-0 object-contain" />
            </li>
          ))}
        </ol>
      </section>
    </PageShell>
  );
}
