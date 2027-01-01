import { useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import '@/living/living.css';
import { useTranslation } from 'react-i18next';
import { Briefcase, Home, IdCard, Inbox, ShoppingBasket, User } from 'lucide-react';
import { LanguageSelector } from '@/components/LanguageSelector';
import { SpeakPageButton } from '@/components/header/SpeakPageButton';
import { ScrollContext } from '@/components/layout/ScrollContext';
import { WorkspaceSwitcher } from '@/components/identity/WorkspaceSwitcher';
import { RolePicture } from '@/components/identity/RoleOptionList';
import { ReachHeaderButton } from '@/components/identity/ReachCard';
import { useAccountReach } from '@/hooks/useAccountReach';
import { useProviderFlag } from '@/hooks/useProviderFlag';
import { useProviderRequestsInbox } from '@/hooks/useProviderRequestsInbox';
import { useAccountStore } from '@/stores/accountStore';
import { useProduceStore } from '@/stores/produceStore';
import { WORKSPACE_HOME, activeRolesOf, type AccountRole } from '@/lib/accountRoles';

interface WorkspaceLayoutProps {
  role: Exclude<AccountRole, 'FARMER'>;
}

/**
 * Shell of the Provider and Customer workspaces: header with the round picture of the workspace (a tap on it changes workspace, for people with several roles), the
 * base village with radius as a button, the read-aloud button and the language, one scroll container, and a bottom navigation with Home and
 * Profile — plus "Requests" (with the number of new ones), "My card" and "My business"
 * in the Provider workspace while the provider_workspace flag is on, and "Orders" in the Customer workspace. Built beside AppLayout with the same layout utilities; it mounts no
 * farmer provider, so no farmer data is requested from these workspaces.
 */
export function WorkspaceLayout({ role }: WorkspaceLayoutProps) {
  const { t } = useTranslation();
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const account = useAccountStore((s) => s.account);
  const hasSeveralRoles = activeRolesOf(account).length > 1;
  const home = WORKSPACE_HOME[role];

  // One refresh of this workspace's Reach; the header button and the home
  // card both read it from the store.
  useAccountReach(role);
  // Asks the server whether the Provider Workspace is switched on (false for the Customer workspace).
  const providerWorkspaceOn = useProviderFlag(role);
  // Requests from farmers, read every minute; the number of new ones marks the navigation.
  const { inbox } = useProviderRequestsInbox(providerWorkspaceOn);
  const newRequests = providerWorkspaceOn ? inbox?.new.length ?? 0 : 0;

  // The customer's orders have a place once the server has the produce sale.
  const saleOn = useProduceStore((s) => s.available) === true && role === 'CUSTOMER';

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, left: 0 });
  }, [location.pathname]);

  const navItems = [
    { path: home, icon: Home, labelKey: 'nav.home', end: true, count: 0 },
    ...(providerWorkspaceOn
      ? [
          { path: `${home}/requests`, icon: Inbox, labelKey: 'provider.nav.requests', end: false, count: newRequests },
          { path: `${home}/card`, icon: IdCard, labelKey: 'provider.nav.card', end: false, count: 0 },
          { path: `${home}/business`, icon: Briefcase, labelKey: 'provider.nav.business', end: false, count: 0 },
        ]
      : []),
    ...(saleOn ? [{ path: `${home}/orders`, icon: ShoppingBasket, labelKey: 'sale.customer.nav', end: false, count: 0 }] : []),
    { path: `${home}/profile`, icon: User, labelKey: 'nav.profile', end: false, count: 0 },
  ];

  // Five places on a 320 px phone: the words use the room between them, so none is cut.
  const crowded = navItems.length > 4;

  return (
    <ScrollContext.Provider value={mainRef}>
      <div className="flex flex-col h-mobile-screen bg-background">
        {/* Height and top padding follow the notch, as in the farmer layout, so the page never slides under the header. */}
        <header
          className="fixed top-0 left-0 right-0 z-40 flex items-center gap-1.5 border-b border-border bg-background px-3"
          style={{ height: 'var(--app-header-h)', paddingTop: 'var(--safe-top)' }}
        >
          <div className="flex-1 min-w-0">
            {hasSeveralRoles ? (
              <WorkspaceSwitcher variant="header" />
            ) : (
              <span
                role="img"
                aria-label={t(`identity.roles.${role}.name`)}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-primary/30 bg-card"
              >
                <RolePicture role={role} />
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <ReachHeaderButton role={role} />
            <SpeakPageButton />
            <LanguageSelector />
          </div>
        </header>

        <main
          ref={mainRef}
          className="lf-pb-dock mobile-scroll-container"
          style={{ paddingTop: 'var(--app-header-h)' }}
        >
          <Outlet />
        </main>

        {/* The same ink bar as the farmer app's dock, without the voice button: this shell mounts no farmer feature. */}
        <nav className="lf-dock">
          <div className="lf-dock-bar">
            {navItems.map(({ path, icon: Icon, labelKey, end, count }) => (
              <NavLink key={path} to={path} end={end} className="lf-dock-item" style={crowded ? { fontSize: 'clamp(12px, 3.2vw, 14px)', padding: 0 } : undefined}>
                <span className="relative" style={{ overflow: 'visible' }}>
                  <Icon className="h-[22px] w-[22px]" aria-hidden="true" />
                  {count > 0 && (
                    <span
                      className="absolute -right-3 -top-2 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-destructive px-1 lf-fs-cap font-bold text-destructive-foreground"
                      aria-label={t('provider.requests.newCount', { count })}
                    >
                      {count}
                    </span>
                  )}
                </span>
                <span>{t(labelKey)}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </ScrollContext.Provider>
  );
}
