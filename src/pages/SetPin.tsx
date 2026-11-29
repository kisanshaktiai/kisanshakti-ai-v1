import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { authErrorMessage } from '@/lib/authErrors';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAuthStore } from '@/stores/authStore';
import { Loader2, Shield } from 'lucide-react';
import { EntryFrame, ENTRY_PIN_GROUP, ENTRY_PIN_SLOT, ENTRY_PRIMARY } from '@/living/EntryFrame';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { farmerAuthService } from '@/services/farmerAuthService';
import { accountSessionService } from '@/services/accountSessionService';

export default function SetPin() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { setUser, setSession, createSession } = useAuthStore();
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [step, setStep] = useState<'set' | 'confirm'>('set');
  // Required when an existing farmer changes an already-set PIN.
  const [currentPin, setCurrentPin] = useState('');
  const requiresCurrentPin = localStorage.getItem('requiresCurrentPin') === 'true';
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Check if this is a new registration or existing farmer setting PIN
  const isNewRegistration = localStorage.getItem('isNewRegistration') === 'true';
  const registerMobile = localStorage.getItem('registerMobile');
  const mobile = registerMobile || localStorage.getItem('authMobile');
  const farmerId = localStorage.getItem('farmerId');
  const tenantId = localStorage.getItem('tenantId');
  
  // Ensure we have required data
  useEffect(() => {
    if (!mobile || !tenantId) {
      navigate('/auth');
    }
  }, [mobile, tenantId, isNewRegistration, navigate]);

  const handlePinComplete = async () => {
    if (step === 'set') {
      if (requiresCurrentPin && currentPin.length !== 4) {
        setError(t('auth.enterCurrentPin') || 'Enter your current PIN to continue');
        return;
      }
      if (pin.length !== 4) {
        setError(t('auth.pinMustBe4Digits') || 'PIN must be 4 digits');
        return;
      }
      setStep('confirm');
      setError(null);
      return;
    }
    
    // Confirm step - validate PINs match
    if (confirmPin !== pin) {
      setError(t('auth.pinMismatch') || 'PINs do not match. Please try again.');
      setConfirmPin('');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      // Credential writes happen server-side only (farmer-auth edge function).
      // The client no longer inserts farmers or writes pin_hash directly.
      const language = localStorage.getItem('i18nextLng') || 'hi';
      let result;

      if (isNewRegistration) {
        // Multi-role identity: roles chosen on /choose-roles. None stored (flag
        // off, or "Farmer" alone) = the farmer registration call as before.
        const roles = accountSessionService.readRegisterRoles();
        result = await farmerAuthService.register(
          mobile!, tenantId!, pin, language, roles.length ? { roles } : undefined,
        );
      } else {
        // Existing farmer: server requires the current PIN or a live session.
        result = await farmerAuthService.changePin(
          mobile!,
          tenantId!,
          pin,
          currentPin || undefined
        );
      }

      // Multi-role identity: a session that opens in the Provider or Customer
      // workspace leaves here. Null (flag off, or Farmer workspace) = continue.
      const accountDestination = accountSessionService.applyAuthResult(result);
      if (accountDestination) {
        navigate(accountDestination, { replace: true });
        return;
      }

      const farmer = result.farmer;
      const profile = result.profile;
      localStorage.setItem('farmerId', farmer.id);

      // Create authenticated session
      const session = createSession(farmer.id, farmer.tenant_id, farmer.mobile_number);
      
      // Mark session as PIN verified. The session carries the token the server
      // issued: authStore sends session.token with every request (setSession,
      // validateSession), so the placeholder createSession() generates would
      // replace the real one and the server would refuse the farmer's very
      // next call (2026-11-26).
      setSession({
        ...session,
        token: result.session.token,
        isPinVerified: true
      });
      
      // Set user in store with authentication flag
      setUser({
        id: farmer.id,
        phone: farmer.mobile_number,
        name: profile?.display_name || profile?.full_name || farmer.farmer_name || 'Farmer',
        role: 'farmer',
        language: farmer.language_preference || 'hi',
        tenantId: farmer.tenant_id,
        farmerCode: farmer.farmer_code,
        farmerName: farmer.farmer_name,
        fullName: profile?.full_name || '',
        displayName: profile?.display_name || '',
        sessionToken: result.session.token,
        lastLoginAt: new Date().toISOString()
      });
      
      // Clear temp storage
      localStorage.removeItem('authMobile');
      localStorage.removeItem('farmerId');
      localStorage.removeItem('requiresCurrentPin');
      localStorage.removeItem('isNewRegistration');
      localStorage.removeItem('registerMobile');
      localStorage.removeItem('registerRoles');
      
      navigate('/app');
    } catch (err: any) {
      console.error('Error setting PIN:', err);
      const code = err?.code;
      if (code === 'locked_out') {
        const mins = Math.max(1, Math.ceil((Number(err?.retryAfterSeconds) || 300) / 60));
        setError(t('auth.pinLockedMinutes', { count: mins, defaultValue: 'Too many wrong PINs. Try again in {{count}} min.' }));
      } else if (code === 'invalid_credentials') {
        setError(t('auth.wrongPinTryAgain', 'You entered a wrong PIN. Please try again.'));
      } else {
        setError(authErrorMessage(err));
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleBack = () => {
    if (step === 'confirm') {
      setStep('set');
      setConfirmPin('');
      setError(null);
    } else {
      navigate('/auth');
    }
  };

  return (
    <EntryFrame
      icon={Shield}
      title={isNewRegistration
        ? (step === 'set' ? t('auth.createPin') : t('auth.confirmPin'))
        : (step === 'set' ? t('auth.setPin') : t('auth.confirmPin'))}
      subtitle={step === 'set'
        ? t('auth.createPinDescription')
        : t('auth.confirmPinDescription')}
      note={<>{t('auth.mobile')}: +91 {mobile}</>}
      onBack={handleBack}
      backLabel={t('auth.back')}
    >
      {error && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertDescription className="text-base">{error}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-6">
        {/* Current PIN — required to replace an existing PIN */}
        {requiresCurrentPin && step === 'set' && (
          <div className="space-y-2">
            <p className="text-base font-semibold text-foreground">
              {t('auth.currentPin') || 'Current PIN'}
            </p>
            <div className="flex justify-center">
              <InputOTP maxLength={4} value={currentPin} onChange={setCurrentPin} disabled={isLoading}>
                <InputOTPGroup className={ENTRY_PIN_GROUP}>
                  <InputOTPSlot index={0} mask className={ENTRY_PIN_SLOT} />
                  <InputOTPSlot index={1} mask className={ENTRY_PIN_SLOT} />
                  <InputOTPSlot index={2} mask className={ENTRY_PIN_SLOT} />
                  <InputOTPSlot index={3} mask className={ENTRY_PIN_SLOT} />
                </InputOTPGroup>
              </InputOTP>
            </div>
          </div>
        )}

        {/* PIN Input */}
        <div className="space-y-2">
          <p className="text-base font-semibold text-foreground">
            {step === 'set' ? t('auth.enterPin') : t('auth.reEnterPin')}
          </p>
          <div className="flex justify-center">
            <InputOTP
              maxLength={4}
              value={step === 'set' ? pin : confirmPin}
              onChange={(value) => {
                if (step === 'set') {
                  setPin(value);
                } else {
                  setConfirmPin(value);
                }
              }}
              disabled={isLoading}
            >
              <InputOTPGroup className={ENTRY_PIN_GROUP}>
                <InputOTPSlot index={0} mask className={ENTRY_PIN_SLOT} />
                <InputOTPSlot index={1} mask className={ENTRY_PIN_SLOT} />
                <InputOTPSlot index={2} mask className={ENTRY_PIN_SLOT} />
                <InputOTPSlot index={3} mask className={ENTRY_PIN_SLOT} />
              </InputOTPGroup>
            </InputOTP>
          </div>
        </div>

        {/* Action Buttons */}
        {step === 'set' ? (
          <Button
            onClick={handlePinComplete}
            disabled={pin.length !== 4 || isLoading}
            className={ENTRY_PRIMARY}
          >
            {t('auth.continue')}
          </Button>
        ) : (
          <Button
            onClick={handlePinComplete}
            disabled={confirmPin.length !== 4 || isLoading}
            className={ENTRY_PRIMARY}
          >
            {isLoading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin mr-2" aria-hidden="true" />
                {isNewRegistration ? t('auth.registering') : t('auth.settingPin')}
              </>
            ) : (
              isNewRegistration ? t('auth.register') : t('auth.setPin')
            )}
          </Button>
        )}

        {/* Helper Text */}
        <div className="text-center space-y-2">
          <p className="text-sm text-muted-foreground">
            {t('auth.pinHelperText')}
          </p>
          {isNewRegistration && (
            <p className="text-sm text-muted-foreground font-medium">
              {t('auth.registeringFor') || 'Registering for'}: {mobile}
            </p>
          )}
        </div>
      </div>
    </EntryFrame>
  );
}
