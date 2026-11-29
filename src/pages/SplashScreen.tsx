import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTenant } from '@/contexts/TenantContext';
import { useAuthStore } from '@/stores/authStore';
import { useAuthFlowStore } from '@/stores/authFlowStore';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from 'react-i18next';
import { versionService } from '@/services/versionService';
import { ENTRY_PRIMARY } from '@/living/EntryFrame';
import '@/living/living.css';

export default function SplashScreen() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { tenant, branding, isLoading, error } = useTenant();
  const { checkAuth, isAuthenticated } = useAuthStore();
  const { markSplashCompleted, hasSelectedLanguage } = useAuthFlowStore();
  const [isReady, setIsReady] = useState(false);
  const [startX, setStartX] = useState(0);
  const [appVersion, setAppVersion] = useState<string>('');

  useEffect(() => {
    console.log('🚀 [SplashScreen] Tenant data:', { 
      hasTenant: !!tenant, 
      hasBranding: !!branding,
      isLoading,
      isOnline: navigator.onLine,
      logoUrl: branding?.logo_url,
      companyName: branding?.company_name
    });

    const initializeApp = async () => {
      const isOnline = navigator.onLine;
      
      // OFFLINE-FIRST: If offline, don't wait for tenant to load from network
      // Use cached data and proceed faster
      if (!isOnline) {
        console.log('📴 [SplashScreen] Device is OFFLINE - using cached data');
        
        // Check auth immediately
        await checkAuth();
        
        // Use cached version or fallback
        setAppVersion(versionService.getCurrentVersion());
        
        // Ready faster for offline
        setTimeout(() => {
          setIsReady(true);
        }, 400);
        return;
      }
      
      // PRODUCTION FIX: Fast startup - don't block on tenant loading if we have any data
      const cachedTenantRaw = localStorage.getItem('tenant_config_cache');
      const hasCachedTenant = !!cachedTenantRaw;
      
      // If tenant is loading but we have cache, proceed immediately
      if (isLoading && !tenant && hasCachedTenant) {
        console.log('🚀 [SplashScreen] Using cached data for fast startup');
        await checkAuth();
        setAppVersion(versionService.getCurrentVersion());
        setTimeout(() => setIsReady(true), 200); // Super fast with cache
        return;
      }
      
      // ONLINE: Wait for tenant only if no cache exists (first-time user)
      if (isLoading && !tenant && !hasCachedTenant) {
        console.log('⏳ [SplashScreen] First-time user, waiting for tenant...');
        return;
      }

      // Check if we're in development mode
      const isDevelopment = window.location.hostname.includes('localhost') || 
                           window.location.hostname.includes('lovable.app') ||
                           window.location.hostname.includes('lovableproject.com');

      // In development, ignore tenant errors and continue
      if (error && isDevelopment) {
        console.warn('⚠️ [SplashScreen] Tenant error in development mode, continuing anyway:', error);
      } else if (error && !isDevelopment) {
        console.error('❌ [SplashScreen] Tenant error in production:', error);
        setIsReady(true);
        return;
      }

      console.log('✅ [SplashScreen] Tenant loaded, checking auth...');
      await checkAuth();
      
      // PERFORMANCE FIX: Use local version immediately, fetch from DB in background (non-blocking)
      setAppVersion(versionService.getCurrentVersion());
      
      // Quick ready state - don't wait for version API
      setTimeout(() => {
        setIsReady(true);
      }, 400); // Reduced from 800ms
      
      // Fetch version from database in background (non-blocking)
      versionService.fetchVersionFromDatabase().then(versionData => {
        if (versionData) {
          setAppVersion(versionData.version);
          
          // Check for force update (handle in background)
          if (versionData.forceUpdate) {
            console.log('[SplashScreen] Force update required, updating app...');
            versionService.forceUpdate();
          }
        }
      }).catch(err => {
        console.error('[SplashScreen] Error fetching version:', err);
      });
    };

    initializeApp();
  }, [tenant, isLoading, checkAuth, error, branding]);

  const handleContinue = () => {
    markSplashCompleted();
    
    // Skip language selection if language is already stored
    const storedLanguage = localStorage.getItem('language-storage');
    
    // Check if user is fully authenticated (session exists and PIN is verified)
    if (isAuthenticated) {
      navigate('/app');
    } else if (storedLanguage || hasSelectedLanguage) {
      navigate('/auth');
    } else {
      navigate('/language-selection');
    }
  };

  // Handle swipe gesture
  const handleTouchStart = (e: React.TouchEvent) => {
    setStartX(e.touches[0].clientX);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const endX = e.changedTouches[0].clientX;
    const diffX = startX - endX;
    
    // If swipe left is detected (more than 50px)
    if (diffX > 50 && isReady) {
      handleContinue();
    }
  };

  // CRITICAL FIX: Never return null - always show some UI
  // Previously this returned null which caused a white screen if tenant loading failed
  // Now we proceed with fallback values and show the splash screen regardless

  // Get branding from TenantProvider - colors are already applied to DOM via CSS variables
  const logoUrl = branding?.logo_url;
  const companyName = branding?.company_name || tenant?.name || 'KisanShakti';
  const tagline = (branding?.tagline && branding.tagline.trim()) || t('app.tagline');
  
  // Use tenant background color if available, otherwise use CSS variable
  const backgroundColor = branding?.background_color 
    ? (branding.background_color.startsWith('#') 
        ? branding.background_color 
        : `hsl(${branding.background_color})`)
    : undefined;
  
  return (
    <div
      className="min-h-mobile-screen flex flex-col text-foreground"
      style={{
        backgroundColor: backgroundColor || undefined,
        background: !backgroundColor ? 'hsl(var(--background))' : undefined
      }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Sky band with the tenant's mark — still, no glow, no blur */}
      <div
        className="lf-sky-band flex flex-1 flex-col items-center justify-center px-[var(--lf-gut)] pb-8 text-center"
        style={{ paddingTop: 'calc(var(--safe-top) + 2rem)' }}
      >
        <div className="grid h-24 w-24 place-items-center overflow-hidden rounded-[28%] bg-card p-1 ring-1 ring-inset ring-border">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={companyName}
              className="w-full h-full object-contain"
            />
          ) : (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="w-full h-full p-2"
              aria-hidden="true"
            >
              <path
                d="M12 2L2 7v10c0 5.5 3.8 10.7 10 12 6.2-1.3 10-6.5 10-12V7l-10-5z"
                fill="hsl(var(--primary))"
                opacity="0.1"
              />
              <path
                d="M12 2L2 7v10c0 5.5 3.8 10.7 10 12 6.2-1.3 10-6.5 10-12V7l-10-5z"
                stroke="hsl(var(--primary))"
                strokeWidth="2"
                fill="none"
              />
              <path
                d="M8 12l3 3 5-6"
                stroke="hsl(var(--primary))"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </div>

        <h1 className="mt-6 text-3xl font-bold tracking-tight text-foreground">
          {companyName}
        </h1>
        <p className="mt-2 max-w-xs text-base font-medium text-muted-foreground">
          {tagline}
        </p>
      </div>

      {/* Loading or Ready State */}
      <div
        className="px-[var(--lf-gut)] pt-6"
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 1rem)' }}
      >
        <div className="mx-auto w-full max-w-md space-y-3">
          {error ? (
            <div className="rounded-2xl border border-warning/40 bg-warning/10 px-4 py-3 text-center text-base text-foreground" role="alert">
              {error.message || t('chat.errorOccurred')}
            </div>
          ) : !isReady ? (
            <div className="flex min-h-[56px] items-center justify-center gap-3 text-muted-foreground" role="status">
              <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" aria-hidden="true" />
              <span className="font-medium text-base">
                {t('common.loading', 'Initializing...')}
              </span>
            </div>
          ) : (
            <>
              <Button onClick={handleContinue} className={ENTRY_PRIMARY}>
                {t('common.getStarted', 'Get Started')}
                <ArrowRight className="w-5 h-5 ml-2 rtl:rotate-180" aria-hidden="true" />
              </Button>
              <p className="text-center text-sm font-medium text-muted-foreground">
                {t('common.swipeLeft', 'Swipe left to continue')}
              </p>
            </>
          )}

          {appVersion && (
            <p className="text-center text-xs font-medium tracking-wider text-muted-foreground">
              v{appVersion}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}