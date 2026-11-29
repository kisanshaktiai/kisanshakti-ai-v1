import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { EntryFrame, ENTRY_PRIMARY } from '@/living/EntryFrame';
import { RoleOptionList } from '@/components/identity/RoleOptionList';
import { isMultiRoleEnabled } from '@/services/farmerAuthService';
import { REGISTER_ROLES_KEY } from '@/services/accountSessionService';
import { isFarmerOnly, normaliseRoles, type AccountRole } from '@/lib/accountRoles';

/**
 * Registration step "How will you use the app?" — shown between the mobile
 * number and the PIN, only while the multi-role flag is on for the tenant.
 *
 * Farmer alone → nothing is stored and /set-pin runs today's farmer
 * registration unchanged. Any other choice is handed to /set-pin, which sends
 * it with the same register call.
 */
export default function ChooseRoles() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [selected, setSelected] = useState<AccountRole[]>(() => {
    try { return normaliseRoles(JSON.parse(localStorage.getItem(REGISTER_ROLES_KEY) || '[]')); } catch { return []; }
  });

  const mobile = localStorage.getItem('registerMobile');
  const tenantId = localStorage.getItem('tenantId');
  const isNewRegistration = localStorage.getItem('isNewRegistration') === 'true';

  useEffect(() => {
    if (!mobile || !tenantId || !isNewRegistration) {
      navigate('/auth', { replace: true });
    } else if (!isMultiRoleEnabled()) {
      navigate('/set-pin', { replace: true });
    }
  }, [mobile, tenantId, isNewRegistration, navigate]);

  const toggle = (role: AccountRole) =>
    setSelected((prev) => normaliseRoles(prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]));

  const handleContinue = () => {
    if (selected.length === 0) return;
    if (isFarmerOnly(selected)) localStorage.removeItem(REGISTER_ROLES_KEY);
    else localStorage.setItem(REGISTER_ROLES_KEY, JSON.stringify(selected));
    navigate('/set-pin');
  };

  return (
    <EntryFrame
      title={t('identity.chooseRoles.title')}
      subtitle={t('identity.chooseRoles.description')}
      onBack={() => navigate('/auth')}
      backLabel={t('auth.back')}
      footer={(
        <div className="space-y-2">
          <Button onClick={handleContinue} disabled={selected.length === 0} className={ENTRY_PRIMARY}>
            {t('auth.continue')}
          </Button>
          <p className="text-center text-sm text-muted-foreground">{t('identity.chooseRoles.addLater')}</p>
        </div>
      )}
    >
      <RoleOptionList selected={selected} onToggle={toggle} />
    </EntryFrame>
  );
}
