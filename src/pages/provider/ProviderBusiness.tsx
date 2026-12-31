import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, ChevronRight } from 'lucide-react';
import '@/living/living.css';
import { ProviderPage } from '@/components/provider/ProviderUi';
import { useCreditBook } from '@/hooks/useCredit';
import { useProviderWorkspace } from '@/hooks/useProviderWorkspace';
import { PROVIDER_ROUTES } from '@/lib/providerRoutes';
import { catalogueLabel, formatMoney } from '@/lib/providerText';
import { equipmentPicture, nurseryKindPicture, providerTypePicture, servicePicture, THING_PICTURE } from '@/lib/servicePictures';
import { cn } from '@/lib/utils';

interface Section {
  key: 'services' | 'credit' | 'hours' | 'daysOff' | 'equipment' | 'nursery';
  picture: string;
  path: string;
  summary: string;
  /** Marked on the tile while the part still needs filling. */
  todo?: boolean;
  wash: string;
}

/**
 * "My business" tab: who the provider is on top, then one picture tile per
 * part of the business with a one-line summary, marked while something is
 * still missing. The tiles show the provider's own first service, machine and
 * plant. Every part except the business details opens only after they exist,
 * because the server keeps the rest under them.
 */
export default function ProviderBusiness() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { workspace, catalogue, loading, loadError, isOnline, reload } = useProviderWorkspace();

  const profile = workspace?.profile ?? null;
  const { book, available: hasBook } = useCreditBook(!!profile);
  const workingDays = workspace?.working_hours.filter((d) => d.is_working).length ?? 0;
  const count = (n: number) => t('provider.business.count', { count: n });
  const service = workspace?.services.find((s) => s.status === 'ACTIVE') ?? workspace?.services[0];
  const serviceFamily = catalogue?.categories.find((c) => c.code === service?.category_code)?.parent_code;

  const sections: Section[] = workspace
    ? [
        {
          key: 'services', path: PROVIDER_ROUTES.services, wash: 'bg-primary/10',
          picture: servicePicture(service?.category_code, serviceFamily) ?? equipmentPicture(null),
          summary: count(workspace.services.length), todo: workspace.services.length === 0,
        },
        ...(hasBook && book ? [{
          key: 'credit', path: PROVIDER_ROUTES.credit, picture: THING_PICTURE.ledger, wash: 'bg-warning/15',
          summary: t('provider.credit.dueNow', { amount: formatMoney(Number(book.due), book.currency) }),
        } satisfies Section] : []),
        {
          key: 'hours', path: PROVIDER_ROUTES.hours, picture: THING_PICTURE.clock, wash: 'bg-warning/15',
          summary: workingDays > 0 ? t('provider.business.hoursSummary', { count: workingDays }) : t('provider.business.hoursMissing'),
          todo: workingDays === 0,
        },
        { key: 'daysOff', path: PROVIDER_ROUTES.daysOff, picture: THING_PICTURE.calendar, wash: 'bg-info/15', summary: count(workspace.blackouts.length) },
        { key: 'equipment', path: PROVIDER_ROUTES.equipment, picture: equipmentPicture(workspace.equipment[0]?.equipment_type), wash: 'bg-accent/40', summary: count(workspace.equipment.length) },
        { key: 'nursery', path: PROVIDER_ROUTES.nursery, picture: nurseryKindPicture(workspace.nursery_products[0]?.item_kind), wash: 'bg-primary/10', summary: count(workspace.nursery_products.length) },
      ]
    : [];

  return (
    <ProviderPage
      title={t('provider.business.title')}
      pending={loading && !workspace}
      loadError={loadError}
      onRetry={reload}
      isOnline={isOnline}
    >
      {workspace && (
        <>
          <button
            type="button"
            onClick={() => navigate(PROVIDER_ROUTES.profile)}
            className="lf-ink flex w-full items-center gap-2 overflow-hidden rounded-[30px] ps-4 text-left active:scale-[0.99]"
          >
            <span className="min-w-0 flex-1 py-4">
              <span className="lf-cap lf-ink-soft block">{t('provider.business.sections.profile')}</span>
              <span className="lf-big block">{profile?.public_name ?? t('provider.business.profileMissing')}</span>
              {profile && (
                <span className="lf-cap lf-ink-key block font-bold">
                  {catalogueLabel('providerType', profile.provider_type, catalogue?.providerTypes.find((p) => p.code === profile.provider_type)?.label_en)}
                </span>
              )}
              <span className="lf-lab mt-2 inline-flex min-h-[36px] items-center gap-1 rounded-full bg-background/15 px-3.5">
                {t(profile ? 'provider.common.edit' : 'provider.business.fillNow')}
                <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
              </span>
            </span>
            <img src={providerTypePicture(profile?.provider_type)} alt="" className="h-[124px] w-[42%] shrink-0 object-contain" />
          </button>

          {!profile && <p className="lf-lab text-foreground">{t('provider.business.profileFirst')}</p>}

          <div className="lf-ptiles">
            {sections.map(({ key, picture, path, summary, todo, wash }) => (
              <button
                key={key}
                type="button"
                onClick={() => navigate(path)}
                disabled={!profile}
                className={cn('lf-ptile text-foreground disabled:opacity-60', wash, todo && profile && 'ring-2 ring-inset ring-warning')}
              >
                <span className="lf-ptile-name">{t(`provider.business.sections.${key}`)}</span>
                <span className="lf-cap inline-flex items-center gap-1 text-muted-foreground">
                  {!todo && (key === 'services' || key === 'hours') && <Check className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />}
                  <span className={cn(todo && profile && 'font-bold text-foreground')}>{todo && profile ? t('provider.business.todo') : summary}</span>
                </span>
                <img src={picture} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        </>
      )}
    </ProviderPage>
  );
}
