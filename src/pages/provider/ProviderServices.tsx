import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Pencil, Plus, Wrench } from 'lucide-react';
import '@/living/living.css';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { EmptyState } from '@/components/layout/EmptyState';
import { PrimaryAction, ProviderPage, SaveError } from '@/components/provider/ProviderUi';
import { RemoveServiceButton } from '@/components/provider/RemoveServiceButton';
import { useProviderWorkspace } from '@/hooks/useProviderWorkspace';
import { useServiceIcons } from '@/hooks/useServiceIcons';
import { providerWorkspaceService } from '@/services/providerWorkspaceService';
import { PROVIDER_ROUTES } from '@/lib/providerRoutes';
import { catalogueLabel, serviceRateText } from '@/lib/providerText';
import { servicePicture } from '@/lib/servicePictures';
import { cn } from '@/lib/utils';

/**
 * The services the provider offers, each as a card with the picture of its
 * kind of work and the rate in large type. One switch offers it or rests it
 * (kept, but not offered); "change rate" and "remove" are said in words.
 */
export default function ProviderServices() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { workspace, catalogue, loading, loadError, isOnline, saving, saveError, run, reload } = useProviderWorkspace();
  const iconFor = useServiceIcons();

  const services = workspace?.services ?? [];
  const limitReached = !!workspace && services.length >= workspace.policy.max_services;
  const busy = saving || !isOnline;

  return (
    <ProviderPage
      title={t('provider.services.title')}
      backTo={PROVIDER_ROUTES.business}
      pending={(loading && !workspace) || !catalogue}
      loadError={loadError}
      onRetry={reload}
      isOnline={isOnline}
      footer={workspace && catalogue ? (
        <PrimaryAction onClick={() => navigate(PROVIDER_ROUTES.serviceNew)} disabled={limitReached || !isOnline} icon={Plus}>
          {t('provider.services.add')}
        </PrimaryAction>
      ) : undefined}
    >
      {workspace && catalogue && (
        <div className="space-y-3">
          <SaveError message={saveError} />
          {limitReached && (
            <p className="text-sm text-muted-foreground">
              {t('provider.services.limit', { count: workspace.policy.max_services })}
            </p>
          )}

          {services.length === 0 && (
            <EmptyState
              icon={Wrench}
              title={t('provider.services.emptyTitle')}
              description={t('provider.services.emptyDescription')}
            />
          )}

          {services.map((service) => {
            const category = catalogue.categories.find((c) => c.code === service.category_code);
            const Icon = iconFor(service.category_code, category?.parent_code);
            const picture = servicePicture(service.category_code, category?.parent_code);
            const paused = service.status === 'PAUSED';
            return (
              <article key={service.id} className="overflow-hidden rounded-[30px] border border-border bg-card">
                <div className={cn('flex min-h-[124px] items-center gap-2 ps-4', paused ? 'bg-muted' : 'lf-paint-leaf')}>
                  <div className="min-w-0 flex-1 py-3">
                    <p className="text-xl font-extrabold leading-snug text-foreground break-words">{service.title}</p>
                    <p className="lf-cap text-foreground break-words">{catalogueLabel('category', service.category_code, category?.label_en)}</p>
                    <p className="pt-1 text-xl font-extrabold leading-snug text-primary break-words">{serviceRateText(service, catalogue.pricingUnits)}</p>
                  </div>
                  {picture ? (
                    <img src={picture} alt="" loading="lazy" className={cn('h-[116px] w-[40%] shrink-0 object-contain', paused && 'opacity-50 grayscale')} />
                  ) : (
                    <span className="me-4 grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
                      <Icon className="h-7 w-7" strokeWidth={1.75} aria-hidden="true" />
                    </span>
                  )}
                </div>
                <div className="space-y-2.5 p-3">
                  <label htmlFor={`service-on-${service.id}`} className="flex min-h-[48px] items-center gap-3">
                    <span className="lf-lab min-w-0 flex-1 leading-tight text-foreground">{t(paused ? 'provider.services.isPaused' : 'provider.services.isOn')}</span>
                    <Switch
                      id={`service-on-${service.id}`}
                      checked={!paused}
                      disabled={busy}
                      onCheckedChange={(on) => run(() => providerWorkspaceService.setServiceStatus(service.id, on ? 'ACTIVE' : 'PAUSED'))}
                      aria-label={t(paused ? 'provider.services.resume' : 'provider.services.pause')}
                      className="h-8 w-14 shrink-0 data-[state=unchecked]:bg-muted-foreground [&>span]:h-7 [&>span]:w-7 [&>span]:data-[state=checked]:translate-x-6"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="outline"
                      className="h-12 gap-1.5 whitespace-normal rounded-full px-2 text-base leading-tight font-semibold"
                      onClick={() => navigate(PROVIDER_ROUTES.serviceEdit(service.id))}
                      disabled={!isOnline}
                    >
                      <Pencil className="h-5 w-5 shrink-0" aria-hidden="true" />
                      {t('provider.services.changeRate')}
                    </Button>
                    <RemoveServiceButton
                      title={service.title}
                      disabled={busy}
                      onRemove={() => run(() => providerWorkspaceService.setServiceStatus(service.id, 'REMOVED'))}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </ProviderPage>
  );
}
