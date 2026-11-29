import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { authErrorMessage } from '@/lib/authErrors';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { Loader2, KeyRound } from 'lucide-react';
import {
  EntryFrame, ENTRY_INPUT, ENTRY_PIN_GROUP, ENTRY_PIN_SLOT, ENTRY_PRIMARY, ENTRY_QUIET,
} from '@/living/EntryFrame';

/** Six code boxes that still fit side by side on a 320 px phone. */
const CODE_SLOT = 'h-14 w-[clamp(40px,12vw,48px)] rounded-xl border-2 text-xl first:rounded-xl first:border-2 last:rounded-xl';
import { useTenant } from '@/contexts/TenantContext';
import { farmerAuthService } from '@/services/farmerAuthService';
import { accountSessionService } from '@/services/accountSessionService';
import { offlineAuthService } from '@/services/offlineAuthService';
import { useAuthStore } from '@/stores/authStore';

/**
 * Forgot PIN flow for farmers (custom auth).
 *
 * Step 1 — confirm the mobile number and request a one-time SMS code.
 * Step 2 — enter the code plus a new PIN; the server verifies the code,
 *          rewrites the PIN and issues a fresh session.
 *
 * There is deliberately no path that accepts a mobile number alone, and none
 * that asks for the PIN the farmer just forgot.
 */
export default function ForgotPin() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { tenant } = useTenant();
  const { setUser, setSession, createSession } = useAuthStore();

  const cachedMobile = localStorage.getItem('authMobile') || '';
  const [step, setStep] = useState<'mobile' | 'code'>('mobile');
  const [mobile, setMobile] = useState(cachedMobile);
  const [code, setCode] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const id = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [resendIn]);

  const cleanedMobile = mobile.replace(/\D/g, '');

  const sendCode = async () => {
    setError(null);
    setNotice(null);

    if (cleanedMobile.length !== 10) {
      setError(t('auth.invalidMobile') || 'Please enter a valid 10-digit mobile number');
      return;
    }
    if (!tenant?.id) {
      setError(t('auth.tenantNotLoaded') || 'Application is still loading. Please wait...');
      return;
    }
    if (!navigator.onLine) {
      setError(t('auth.resetNeedsInternet') || 'PIN reset requires an internet connection.');
      return;
    }

    setIsLoading(true);
    try {
      await farmerAuthService.requestPinReset(cleanedMobile, tenant.id);
      localStorage.setItem('authMobile', cleanedMobile);
      localStorage.setItem('tenantId', tenant.id);
      setStep('code');
      setResendIn(60);
      setNotice(t('auth.resetCodeSent') || 'We sent a 6-digit code to your mobile number.');
    } catch (err: any) {
      console.error('[ForgotPin] reset request failed:', err);
      setError(authErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  const submitReset = async () => {
    setError(null);

    if (code.length !== 6) {
      setError(t('auth.enterResetCode') || 'Enter the 6-digit code we sent you.');
      return;
    }
    if (newPin.length !== 4) {
      setError(t('auth.pinMustBe4Digits') || 'PIN must be 4 digits');
      return;
    }
    if (newPin !== confirmPin) {
      setError(t('auth.pinMismatch') || 'PINs do not match. Please try again.');
      setConfirmPin('');
      return;
    }

    setIsLoading(true);
    try {
      const result = await farmerAuthService.verifyPinReset(
        cleanedMobile,
        tenant?.id ?? null,
        code,
        newPin,
      );

      // The old PIN is gone — drop any cached offline credential for it.
      await offlineAuthService.clearCachedAuth();

      // Multi-role identity: a person without the Farmer role lands in their
      // own workspace. Null (flag off, or Farmer workspace) = continue as before.
      const accountDestination = accountSessionService.applyAuthResult(result);
      if (accountDestination) {
        navigate(accountDestination, { replace: true });
        return;
      }

      const farmer = result.farmer;
      const profile = result.profile;
      const session = createSession(farmer.id, farmer.tenant_id, farmer.mobile_number);
      // The server-issued token, not createSession()'s placeholder: authStore
      // sends session.token with every request (2026-11-26, see SetPin).
      setSession({ ...session, token: result.session.token, isPinVerified: true });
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
        lastLoginAt: new Date().toISOString(),
      });

      localStorage.removeItem('requiresCurrentPin');
      localStorage.removeItem('isNewRegistration');
      localStorage.removeItem('registerMobile');

      navigate('/app');
    } catch (err: any) {
      console.error('[ForgotPin] reset failed:', err);
      setError(authErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <EntryFrame
      icon={KeyRound}
      title={t('auth.forgotPin')}
      subtitle={step === 'mobile'
        ? (t('auth.resetEnterMobile') || 'Enter your mobile number and we will send a reset code.')
        : (t('auth.resetEnterCode') || 'Enter the code we sent and choose a new PIN.')}
      onBack={() => (step === 'code' ? setStep('mobile') : navigate('/pin-auth'))}
      backLabel={t('auth.back')}
    >
      {error && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertDescription className="text-base">{error}</AlertDescription>
        </Alert>
      )}
      {!error && notice && (
        <Alert className="rounded-2xl">
          <AlertDescription className="text-base">{notice}</AlertDescription>
        </Alert>
      )}

      {step === 'mobile' ? (
        <div className="space-y-6">
          <div className="space-y-2">
            <label htmlFor="forgot-pin-mobile" className="text-base font-semibold text-foreground">
              {t('auth.mobileNumber')}
            </label>
            <Input
              id="forgot-pin-mobile"
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
              placeholder="9876543210"
              disabled={isLoading}
              className={ENTRY_INPUT}
              autoFocus
            />
            <p className="text-sm text-muted-foreground">
              {t('auth.mobileHint')}
            </p>
          </div>

          <Button
            onClick={sendCode}
            disabled={isLoading || cleanedMobile.length !== 10}
            className={ENTRY_PRIMARY}
          >
            {isLoading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin mr-2" aria-hidden="true" />
                {t('auth.sendingResetCode') || t('auth.checking')}
              </>
            ) : (
              t('auth.sendResetCode') || t('auth.continue')
            )}
          </Button>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="space-y-2">
            <p className="text-base font-semibold text-foreground">
              {t('auth.resetCode') || 'Reset code'}
            </p>
            <div className="flex justify-center">
              <InputOTP maxLength={6} value={code} onChange={setCode} disabled={isLoading}>
                <InputOTPGroup className="gap-1.5">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <InputOTPSlot key={i} index={i} className={CODE_SLOT} />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-base font-semibold text-foreground">
              {t('auth.newPin') || 'New PIN'}
            </p>
            <div className="flex justify-center">
              <InputOTP maxLength={4} value={newPin} onChange={setNewPin} disabled={isLoading}>
                <InputOTPGroup className={ENTRY_PIN_GROUP}>
                  {[0, 1, 2, 3].map((i) => (
                    <InputOTPSlot key={i} index={i} mask className={ENTRY_PIN_SLOT} />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-base font-semibold text-foreground">
              {t('auth.reEnterPin')}
            </p>
            <div className="flex justify-center">
              <InputOTP
                maxLength={4}
                value={confirmPin}
                onChange={setConfirmPin}
                disabled={isLoading}
              >
                <InputOTPGroup className={ENTRY_PIN_GROUP}>
                  {[0, 1, 2, 3].map((i) => (
                    <InputOTPSlot key={i} index={i} mask className={ENTRY_PIN_SLOT} />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </div>
          </div>

          <div className="space-y-3">
            <Button
              onClick={submitReset}
              disabled={isLoading || code.length !== 6 || confirmPin.length !== 4}
              className={ENTRY_PRIMARY}
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin mr-2" aria-hidden="true" />
                  {t('auth.settingPin')}
                </>
              ) : (
                t('auth.resetPin') || t('auth.setPin')
              )}
            </Button>

            <Button
              variant="ghost"
              onClick={sendCode}
              disabled={isLoading || resendIn > 0}
              className={ENTRY_QUIET}
            >
              {resendIn > 0
                ? `${t('auth.resendCodeIn') || 'Resend code in'} ${resendIn}s`
                : (t('auth.resendCode') || 'Resend code')}
            </Button>
          </div>
        </div>
      )}
    </EntryFrame>
  );
}
