import { useTranslation } from 'react-i18next';
import { CalendarCheck, Inbox, type LucideIcon } from 'lucide-react';
import { PageShell } from '@/components/layout/PageShell';
import { EmptyState } from '@/components/layout/EmptyState';
import { ReachCard } from '@/components/identity/ReachCard';
import { ROLE_ICONS } from '@/components/identity/RoleOptionList';
import { useAccountStore } from '@/stores/accountStore';
import type { AccountRole } from '@/lib/accountRoles';
import CustomerHome from '@/pages/identity/CustomerHome';

type WorkspaceRole = Exclude<AccountRole, 'FARMER'>;

// What each home will hold once the later tasks add content. Until then every
// section is an empty state; no sample card is ever shown.
const EMPTY_SECTIONS: { key: string; icon: LucideIcon }[] = [
  { key: 'requests', icon: Inbox },
  { key: 'jobs', icon: CalendarCheck },
];

/**
 * Home of the Customer workspace (CustomerHome), and the home shell of the
 * Provider workspace while its flag is off: the role and greeting in large
 * type, a coloured card that says what this workspace is for, the Reach card,
 * and empty states for the content the later tasks bring.
 */
export default function WorkspaceHome({ role }: { role: WorkspaceRole }) {
  return role === 'CUSTOMER' ? <CustomerHome /> : <ProviderShell role={role} />;
}

function ProviderShell({ role }: { role: 'SERVICE_PROVIDER' }) {
  const { t } = useTranslation();
  const account = useAccountStore((s) => s.account);
  const RoleIcon = ROLE_ICONS[role];

  return (
    <PageShell variant="gradient-soft">
      <div className="space-y-1">
        <p className="text-sm font-medium text-muted-foreground">{t(`identity.roles.${role}.name`)}</p>
        <h1 className="text-2xl font-bold leading-tight text-foreground break-words">
          {t('identity.home.greeting', { name: account?.displayName ?? '' })}
        </h1>
      </div>

      <div className="lf-sky-band flex items-center gap-4 rounded-3xl border border-border p-5 text-foreground">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[32%] bg-background text-primary ring-1 ring-inset ring-border">
          <RoleIcon className="h-8 w-8" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-xl font-bold leading-tight">{t(`identity.roles.${role}.name`)}</p>
          <p className="text-sm text-muted-foreground mt-1">{t(`identity.roles.${role}.description`)}</p>
        </div>
      </div>

      <ReachCard role={role} />

      {EMPTY_SECTIONS.map(({ key, icon }) => (
        <EmptyState
          key={key}
          icon={icon}
          title={t(`identity.home.${role}.${key}Title`)}
          description={t(`identity.home.${role}.${key}Description`)}
        />
      ))}
    </PageShell>
  );
}
