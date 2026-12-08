import LocationService from '@/services/LocationService';
import { useEffect, useState } from 'react';
import { MapPin, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { useReverseGeocoding } from '@/hooks/useReverseGeocoding';

interface LocationDetectorProps {
  onLocationDetected: (state: string, district: string) => void;
}

export function LocationDetector({ onLocationDetected }: LocationDetectorProps) {
  const { reverseGeocode } = useReverseGeocoding();
  const { t } = useTranslation();
  const [status, setStatus] = useState<'idle' | 'detecting' | 'success' | 'denied' | 'error'>('idle');
  const [location, setLocation] = useState<{ state: string; district: string } | null>(null);

  const handleSuccess = async (latitude: number, longitude: number) => {
    const result = await reverseGeocode(latitude, longitude);
    const locationData = {
      latitude,
      longitude,
      state: result.state,
      district: result.district,
      timestamp: Date.now()
    };
    localStorage.setItem('userLocation', JSON.stringify(locationData));
    setLocation({ state: result.state, district: result.district || '' });
    setStatus('success');
    onLocationDetected(result.state, result.district || '');
  };

  const isIosSafari = () => {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const iOS = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
    return iOS && !Capacitor.isNativePlatform();
  };

  const detectLocation = async () => {
    setStatus('detecting');
    const isNative = Capacitor.isNativePlatform();

    // Hard watchdog: iOS Safari sometimes never fires success/error when
    // the prompt is suppressed. Force a state transition after 12s so the
    // UI never gets stuck on "Detecting location...".
    let settled = false;
    const watchdog = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        setStatus('denied');
      }
    }, 12000);

    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(watchdog);
      fn();
    };

    try {
      if (isNative) {
        const perm = await Geolocation.checkPermissions();
        let locPerm = perm.location;
        if (locPerm === 'prompt' || locPerm === 'prompt-with-rationale') {
          const req = await Geolocation.requestPermissions({ permissions: ['location'] });
          locPerm = req.location;
        }
        if (locPerm !== 'granted') {
          settle(() => setStatus('denied'));
          return;
        }
        const pos = await Geolocation.getCurrentPosition({
          enableHighAccuracy: false,
          timeout: 15000,
          maximumAge: 600000,
        });
        settle(() => {});
        await handleSuccess(pos.coords.latitude, pos.coords.longitude);
        return;
      }

      if (!navigator.geolocation) {
        settle(() => setStatus('error'));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          settle(() => {});
          handleSuccess(position.coords.latitude, position.coords.longitude);
        },
        (err) => {
          console.warn('[LocationDetector] geo error', err?.code, err?.message);
          settle(() => setStatus('denied'));
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
      );
    } catch (e) {
      console.warn('[LocationDetector] failed:', e);
      settle(() => setStatus('denied'));
    }
  };

  useEffect(() => {
    const cachedLocation = localStorage.getItem('userLocation');
    if (cachedLocation) {
      try {
        const parsed = JSON.parse(cachedLocation);
        const cacheTime = parsed.timestamp || 0;
        if (Date.now() - cacheTime < 3600000) {
          setLocation({ state: parsed.state || '', district: parsed.district || '' });
          setStatus('success');
          onLocationDetected(parsed.state || '', parsed.district || '');
          return;
        }
      } catch {}
    }

    // iOS Safari/WKWebView blocks non-gesture geolocation prompts and
    // often never fires success/error. Skip auto-detect and let the user
    // tap to grant. On native iOS the Capacitor plugin handles it fine.
    if (isIosSafari()) {
      setStatus('denied');
      return;
    }

    // Auto-detect only when location is already allowed; otherwise the farmer
    // taps "Turn on location" — no system prompt appears on its own.
    let cancelled = false;
    LocationService.hasLocationPermission().then((allowed) => {
      if (cancelled) return;
      if (allowed) detectLocation();
      else setStatus('denied');
    });
    return () => { cancelled = true; };
  }, []);

  if (status === 'detecting') {
    return (
      <div
        className="flex min-h-[36px] items-center gap-2 rounded-full bg-background px-3 text-sm font-medium text-primary ring-1 ring-inset ring-border"
        role="status"
        aria-live="polite"
      >
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        <span>{t('languageSelect.detecting')}</span>
      </div>
    );
  }

  if (status === 'success' && location && location.state !== 'default') {
    return (
      <div
        className="flex min-h-[36px] min-w-0 items-center gap-1.5 rounded-full bg-background px-3 text-sm text-primary ring-1 ring-inset ring-border"
        role="status"
        aria-live="polite"
      >
        <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span className="truncate font-bold">{location.state}</span>
        {location.district && (
          <span className="truncate font-medium text-muted-foreground">• {location.district}</span>
        )}
      </div>
    );
  }

  if (status === 'denied' || status === 'error') {
    return (
      <button
        type="button"
        onClick={detectLocation}
        className="flex min-h-[44px] items-center gap-1.5 rounded-full bg-background px-4 text-sm font-semibold text-foreground ring-1 ring-inset ring-border active:bg-muted"
      >
        <MapPin className="w-4 h-4 shrink-0 text-warning" aria-hidden="true" />
        <span>{t('languageSelect.enableLocation')}</span>
      </button>
    );
  }

  return null;
}
