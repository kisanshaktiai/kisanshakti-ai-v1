import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ReachEditor } from '@/components/identity/ReachEditor';
import { useAccountStore } from '@/stores/accountStore';
import { useLanguageStore } from '@/stores/languageStore';
import { accountSessionService } from '@/services/accountSessionService';
import { accountErrorMessage } from '@/lib/accountErrors';
import { WORKSPACE_HOME, workspaceRoleOf } from '@/lib/accountRoles';
import { EntryFrame, ENTRY_INPUT, ENTRY_PRIMARY } from '@/living/EntryFrame';

const NAME_MAX = 80; // same bound as the server (updateAccount)

/**
 * Short onboarding for a person who registered without the Farmer role:
 * display name and language, then Reach (base village + radius) of the
 * workspace being opened, then the workspace home. A second workspace sets its
 * own Reach from its Reach card. Reach can be left for later — the home shows it as not set.
 */
export default function AccountOnboarding() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const account = useAccountStore((s) => s.account);
  const { currentLanguage, availableLanguages, setLanguage } = useLanguageStore();

  const role = workspaceRoleOf(account);
  const [step, setStep] = useState<'profile' | 'reach'>(account?.displayName ? 'reach' : 'profile');
  const [name, setName] = useState(account?.displayName ?? '');
  const [language, setLanguageChoice] = useState(account?.languageCode || currentLanguage);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!account || !role || role === 'FARMER') return null; // WorkspaceRoute redirects

  const home = WORKSPACE_HOME[role];
  const trimmed = name.trim();

  const handleProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed) return;
    setSaving(true);
    setError(null);
    try {
      await accountSessionService.updateAccount({ displayName: trimmed, languageCode: language });
      if (language !== currentLanguage) setLanguage(language);
      setStep('reach');
    } catch (err) {
      setError(accountErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <EntryFrame
      title={step === 'profile' ? t('identity.onboarding.profileTitle') : t('identity.onboarding.reachTitle')}
      subtitle={step === 'profile'
        ? t('identity.onboarding.profileDescription')
        : t('identity.onboarding.reachDescription')}
      topEnd={(
        <span className="inline-flex min-h-[32px] items-center rounded-full bg-background px-3 text-sm font-semibold text-primary ring-1 ring-inset ring-border">
          {t('identity.onboarding.step', { current: step === 'profile' ? 1 : 2, total: 2 })}
        </span>
      )}
    >
      {error && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertDescription className="text-base">{error}</AlertDescription>
        </Alert>
      )}

      {step === 'profile' ? (
        <form onSubmit={handleProfile} className="space-y-6">
          <div className="space-y-2">
            <label htmlFor="account-display-name" className="text-base font-semibold text-foreground">
              {t('identity.onboarding.nameLabel')}
            </label>
            <Input
              id="account-display-name"
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, NAME_MAX))}
              maxLength={NAME_MAX}
              autoComplete="name"
              className={ENTRY_INPUT}
              disabled={saving}
              required
            />
            <p className="text-sm text-muted-foreground">{t('identity.onboarding.nameHint')}</p>
          </div>

          <div className="space-y-2">
            <label htmlFor="account-language" className="text-base font-semibold text-foreground">
              {t('identity.onboarding.languageLabel')}
            </label>
            <select
              id="account-language"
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

          <Button type="submit" disabled={!trimmed || saving} className={ENTRY_PRIMARY}>
            {saving && <Loader2 className="w-5 h-5 animate-spin mr-2" aria-hidden="true" />}
            {t('auth.continue')}
          </Button>
        </form>
      ) : (
        <div className="space-y-4">
          <ReachEditor
            role={role}
            submitLabel={t('identity.onboarding.finish')}
            onSaved={() => navigate(home, { replace: true })}
          />
          <Button variant="link" className="w-full h-11 text-base" onClick={() => navigate(home, { replace: true })}>
            {t('identity.onboarding.reachLater')}
          </Button>
        </div>
      )}
    </EntryFrame>
  );
}
