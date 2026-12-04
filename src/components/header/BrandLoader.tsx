import { Leaf } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTenant } from '@/contexts/TenantContext';

/**
 * The loading state between pages: a small pill with the tenant's logo and name.
 * Inner pages carry no brand bar, so this is where the tenant's brand shows while a
 * page opens. Colours come from the theme tokens; the ring stops for reduced motion.
 */
export function BrandLoader() {
  const { tenant, branding } = useTenant();
  const { t } = useTranslation();
  const logoUrl = branding?.logo_url;
  const companyName = branding?.company_name || tenant?.name || t('app.name');

  return (
    <div role="status" aria-live="polite" className="flex min-h-[60vh] w-full items-center justify-center bg-background">
      <div className="inline-flex max-w-[80%] items-center gap-2.5 rounded-full border border-border bg-card py-1.5 pl-1.5 pr-4">
        <span className="relative grid h-9 w-9 shrink-0 place-items-center">
          <span className="absolute inset-0 rounded-full border-2 border-primary/20 border-t-primary animate-spin motion-reduce:animate-none" aria-hidden="true" />
          {logoUrl ? (
            <img
              src={logoUrl}
              alt=""
              className="h-6 w-6 rounded-full object-contain"
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
          ) : (
            <Leaf className="h-5 w-5 text-primary" aria-hidden="true" />
          )}
        </span>
        <span className="lf-lab min-w-0 truncate text-foreground">{companyName}</span>
        <span className="sr-only">{t('common.loading')}</span>
      </div>
    </div>
  );
}
