import { Leaf } from 'lucide-react';
import { useTenant } from '@/contexts/TenantContext';

/**
 * The tenant's mark for the first screens: its logo when it has one, else a
 * leaf and its name. Plain — no bar, no shadow, nothing that moves.
 */
export function AppHeader() {
  const { tenant } = useTenant();
  const name = tenant?.branding?.company_name || tenant?.name || 'KisanShakti';
  const logoUrl = tenant?.branding?.logo_url;

  return (
    <div className="flex min-w-0 items-center gap-2">
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={name}
          className="h-9 w-auto max-w-[9rem] object-contain"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
            e.currentTarget.nextElementSibling?.classList.remove('hidden');
          }}
        />
      ) : null}
      <div className={`flex min-w-0 items-center gap-2 ${logoUrl ? 'hidden' : ''}`}>
        <Leaf className="h-7 w-7 shrink-0 text-primary" aria-hidden="true" />
        <span className="truncate text-lg font-bold text-foreground">{name}</span>
      </div>
    </div>
  );
}
