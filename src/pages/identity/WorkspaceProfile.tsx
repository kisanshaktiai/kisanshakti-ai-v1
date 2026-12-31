import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Languages, Loader2, LogOut, Pencil, Phone } from 'lucide-react';
import '@/living/living.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { PageShell } from '@/components/layout/PageShell';
import { ReachCard } from '@/components/identity/ReachCard';
import { useAccountStore } from '@/stores/accountStore';
import { useLanguageStore } from '@/stores/languageStore';
import { useOfflineStatus } from '@/hooks/useOfflineStatus';
import { accountSessionService } from '@/services/accountSessionService';
import { isMultiRoleEnabled } from '@/services/farmerAuthService';
import { accountErrorMessage } from '@/lib/accountErrors';
import { ROUTE_ROLES, WORKSPACE_HOME } from '@/lib/accountRoles';
import { PERSON_PICTURE } from '@/lib/servicePictures';

const NAME_MAX = 80; // same bound as the server (updateAccount)

/**
 * Profile tab of the Provider and Customer workspaces: the person's picture for
 * this workspace, display name, masked mobile number and language (name and
 * language editable), the area, the way to the Roles page, and logout.
 */
export default function WorkspaceProfile() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // One page for both workspaces; the address says which one is open.
  const role = useLocation().pathname.startsWith(WORKSPACE_HOME.CUSTOMER) ? 'CUSTOMER' : 'SERVICE_PROVIDER';
  const isOnline = useOfflineStatus();
  const account = useAccountStore((s) => s.account);
  const { currentLanguage, availableLanguages, setLanguage } = useLanguageStore();

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [language, setLanguageChoice] = useState(currentLanguage);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const languageName =
    availableLanguages.find((l) => l.code === currentLanguage)?.nativeName ?? currentLanguage;

  const openEditor = () => {
    setName(account?.displayName ?? '');
    setLanguageChoice(currentLanguage);
    setError(null);
    setEditing(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setSaving(true);
    setError(null);
    try {
      await accountSessionService.updateAccount({ displayName: trimmed, languageCode: language });
      if (language !== currentLanguage) setLanguage(language);
      setEditing(false);
    } catch (err) {
      setError(accountErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    await accountSessionService.logout();
    navigate('/auth', { replace: true });
  };

  return (
    <PageShell variant="gradient-soft">
      <h1 className="text-xl font-bold leading-snug text-foreground">{t('nav.profile')}</h1>

      <section className="overflow-hidden rounded-[30px] border border-border bg-card">
        <div className="lf-paint-sky flex items-center gap-4 p-4">
          <img src={PERSON_PICTURE[role]} alt="" className="h-24 w-24 shrink-0 rounded-full bg-card object-cover ring-4 ring-card" />
          <div className="min-w-0 flex-1">
            <p className="lf-cap font-bold text-info">{t(`identity.roles.${role}.name`)}</p>
            <p className="lf-big text-foreground">{account?.displayName ?? ''}</p>
          </div>
        </div>
        <dl className="divide-y divide-border px-4">
          {[
            { icon: Phone, label: t('identity.profile.mobile'), value: account?.mobileMasked ?? '' },
            { icon: Languages, label: t('identity.profile.language'), value: languageName },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex min-h-[56px] items-center gap-3 py-2">
              <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <dt className="lf-cap flex-1 text-muted-foreground">{label}</dt>
              <dd className="text-end text-base font-bold text-foreground break-words">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="p-3 pt-1">
          <Button className="h-12 w-full rounded-full text-base font-bold" onClick={openEditor} disabled={!isOnline}>
            <Pencil className="mr-2 h-4 w-4" aria-hidden="true" />
            {t('identity.profile.edit')}
          </Button>
        </div>
      </section>

      <ReachCard role={role} />

      {isMultiRoleEnabled() && (
        <button
          type="button"
          onClick={() => navigate(ROUTE_ROLES)}
          className="flex min-h-[72px] w-full items-center gap-3 rounded-[26px] border border-border bg-card p-3 text-start active:scale-[0.99]"
        >
          <span className="flex shrink-0 -space-x-3 rtl:space-x-reverse" aria-hidden="true">
            {(['FARMER', 'SERVICE_PROVIDER', 'CUSTOMER'] as const).map((r) => (
              <img key={r} src={PERSON_PICTURE[r]} alt="" className="h-11 w-11 rounded-full bg-primary/10 object-cover ring-2 ring-card" />
            ))}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-bold leading-tight text-foreground">{t('identity.rolesPage.title')}</span>
            <span className="lf-cap block text-muted-foreground">{t('identity.profile.rolesHint')}</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground rtl:rotate-180" aria-hidden="true" />
        </button>
      )}

      <Button variant="outline" className="w-full h-12 rounded-full border-2 text-base font-semibold" onClick={handleLogout} disabled={loggingOut}>
        {loggingOut ? (
          <Loader2 className="w-4 h-4 animate-spin mr-2" aria-hidden="true" />
        ) : (
          <LogOut className="w-4 h-4 mr-2" aria-hidden="true" />
        )}
        {t('auth.logout')}
      </Button>

      <Sheet open={editing} onOpenChange={setEditing}>
        <SheetContent side="bottom" className="rounded-t-3xl pb-safe max-h-[92vh] overflow-y-auto">
          <SheetHeader className="text-left mb-4">
            <SheetTitle>{t('identity.profile.edit')}</SheetTitle>
          </SheetHeader>
          <form onSubmit={handleSave} className="space-y-5">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-2">
              <label htmlFor="profile-display-name" className="text-sm font-semibold text-foreground">
                {t('identity.onboarding.nameLabel')}
              </label>
              <Input
                id="profile-display-name"
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, NAME_MAX))}
                maxLength={NAME_MAX}
                autoComplete="name"
                className="h-14 text-lg rounded-2xl border-2"
                disabled={saving}
                required
              />
              <p className="text-xs text-muted-foreground">{t('identity.onboarding.profileDescription')}</p>
            </div>
            <div className="space-y-2">
              <label htmlFor="profile-language" className="text-sm font-semibold text-foreground">
                {t('identity.onboarding.languageLabel')}
              </label>
              <select
                id="profile-language"
                value={language}
                onChange={(e) => setLanguageChoice(e.target.value)}
                disabled={saving}
                className="w-full h-14 rounded-2xl border-2 border-input bg-background px-4 text-lg text-foreground"
              >
                {availableLanguages.map((lang) => (
                  <option key={lang.code} value={lang.code}>{lang.nativeName}</option>
                ))}
              </select>
            </div>
            <Button type="submit" disabled={!name.trim() || saving} className="w-full h-14 rounded-full text-lg font-semibold shadow-none">
              {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" aria-hidden="true" />}
              {t('identity.profile.save')}
            </Button>
          </form>
        </SheetContent>
      </Sheet>
    </PageShell>
  );
}
