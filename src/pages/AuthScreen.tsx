import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { authErrorMessage } from '@/lib/authErrors';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase, updateSupabaseHeaders } from '@/integrations/supabase/client';
import { farmerAuthService } from '@/services/farmerAuthService';
import { useTenant } from '@/contexts/TenantContext';
import { useAuthFlowStore } from '@/stores/authFlowStore';
import { useAuthStore } from '@/stores/authStore';
import { Loader2, Phone, ChevronRight } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useOfflineStatus } from '@/hooks/useOfflineStatus';
import { offlineAuthService } from '@/services/offlineAuthService';
import { EntryFrame, ENTRY_INPUT, ENTRY_PRIMARY } from '@/living/EntryFrame';

export default function AuthScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { tenant, isLoading: tenantLoading } = useTenant();
  const { setStep } = useAuthFlowStore();
  const { createSession } = useAuthStore();
  const [mobile, setMobile] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'check' | 'register'>('check');
  const [isReady, setIsReady] = useState(false);
  const isOnline = useOfflineStatus();

  useEffect(() => {
    setStep('mobile');
  }, [setStep]);

  // SECURITY: Blocking guard - wait for tenant before showing form
  useEffect(() => {
    if (!tenantLoading && tenant?.id) {
      console.log('✅ [Security] Tenant confirmed for auth screen:', tenant.id);
      setIsReady(true);
    }
    
    // If tenant loading failed, redirect to splash
    if (!tenantLoading && !tenant) {
      console.warn('⚠️ [Security] No tenant loaded, redirecting to splash');
      navigate('/');
    }
  }, [tenant, tenantLoading, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!mobile || mobile.length < 10) {
      setError(t('auth.invalidMobile') || 'Please enter a valid 10-digit mobile number');
      return;
    }

    // CRITICAL SECURITY CHECK: Ensure tenant is loaded
    if (!tenant?.id) {
      console.error('🚨 [Security] Auth attempted without tenant context');
      setError(t('auth.tenantNotLoaded') || 'System is initializing. Please wait...');
      setTimeout(() => navigate('/'), 1500);
      return;
    }

    console.log('🔐 [Security] Auth request for tenant:', tenant.id);

    setIsLoading(true);
    setError(null);

    try {
      // Ensure mobile is clean and properly formatted
      const cleanMobile = mobile.trim().replace(/\D/g, '');
      
      // Debug logging
      console.log('Searching for farmer with:', {
        mobile_number: cleanMobile,
        mobile_type: typeof cleanMobile,
        mobile_length: cleanMobile.length,
        tenant_id: tenant.id,
        tenant_name: tenant.name
      });

      // Server-side existence probe (no identifiers returned).
      updateSupabaseHeaders(undefined, tenant.id);

      const lookup = await farmerAuthService.lookup(cleanMobile, tenant.id);

      if (lookup.exists && !lookup.requiresPinSetup) {
        localStorage.setItem('authMobile', cleanMobile);
        localStorage.setItem('tenantId', tenant.id);
        localStorage.removeItem('farmerId');
        localStorage.removeItem('isNewRegistration');
        localStorage.removeItem('requiresCurrentPin');
        setStep('pin');
        navigate('/pin');
      } else if (lookup.exists) {
        // Account exists without a PIN — first-time PIN setup.
        localStorage.setItem('authMobile', cleanMobile);
        localStorage.setItem('tenantId', tenant.id);
        localStorage.removeItem('isNewRegistration');
        localStorage.removeItem('requiresCurrentPin');
        setStep('setpin');
        navigate('/set-pin');
      } else if (mode === 'register') {
        // The farmer row is created server-side together with the PIN.
        localStorage.setItem('registerMobile', cleanMobile);
        localStorage.setItem('tenantId', tenant.id);
        localStorage.setItem('isNewRegistration', 'true');
        localStorage.removeItem('requiresCurrentPin');
        localStorage.removeItem('registerRoles');
        setStep('setpin');
        // Multi-role identity (flag on for the tenant): ask how the person will
        // use the app before the PIN. Flag off: straight to the PIN as before.
        navigate(lookup.multiRole ? '/choose-roles' : '/set-pin');
      } else {
        setMode('register');
        setError(t('auth.accountNotFound') || 'No account found with this number. Click Continue to register.');
      }
    } catch (err: any) {
      console.error('Error in auth:', err);
      setError(authErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  // Show loading state while tenant is loading
  if (tenantLoading) {
    return (
      <div className="min-h-mobile-screen bg-background flex items-center justify-center p-4">
        <div className="flex items-center gap-3" role="status">
          <Loader2 className="w-5 h-5 animate-spin text-primary" aria-hidden="true" />
          <span className="text-base text-muted-foreground">{t('toast.loading')}</span>
        </div>
      </div>
    );
  }

  return (
    <EntryFrame
      icon={Phone}
      title={mode === 'register' ? t('auth.register') : t('auth.welcome')}
      subtitle={mode === 'register' ? t('auth.registerDescription') : t('auth.enterPhoneDescription')}
      onBack={() => navigate('/language-selection')}
      backLabel={t('auth.back')}
      footer={mode === 'check' ? (
        <p className="text-center text-base text-muted-foreground">
          {t('auth.noAccountYet')}{' '}
          <Button
            variant="link"
            onClick={() => setMode('register')}
            className="h-11 px-2 text-base font-semibold text-primary"
          >
            {t('auth.registerNow')}
          </Button>
        </p>
      ) : undefined}
    >
      {error && (
        <Alert variant={mode === 'register' ? 'default' : 'destructive'} className="rounded-2xl">
          <AlertDescription className="text-base">{error}</AlertDescription>
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="space-y-2">
          <label htmlFor="auth-mobile" className="text-base font-semibold text-foreground">
            {t('auth.mobileNumber')}
          </label>
          <div className="relative">
            <span className="absolute start-5 top-1/2 -translate-y-1/2 text-muted-foreground font-bold text-lg z-10">
              +91
            </span>
            <Input
              id="auth-mobile"
              type="tel"
              inputMode="numeric"
              placeholder="9876543210"
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
              className={`ps-16 ${ENTRY_INPUT}`}
              maxLength={10}
              required
              disabled={isLoading}
              autoFocus
            />
          </div>
          <p className="text-sm text-muted-foreground">
            {t('auth.mobileHint')}
          </p>
        </div>

        <Button
          type="submit"
          className={ENTRY_PRIMARY}
          disabled={isLoading || mobile.length < 10}
        >
          {isLoading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin mr-2" aria-hidden="true" />
              {mode === 'register' ? t('auth.registering') : t('auth.checking')}
            </>
          ) : (
            <>
              {t('auth.continue')}
              <ChevronRight className="w-5 h-5 ml-2 rtl:rotate-180" aria-hidden="true" />
            </>
          )}
        </Button>
      </form>
    </EntryFrame>
  );
}
