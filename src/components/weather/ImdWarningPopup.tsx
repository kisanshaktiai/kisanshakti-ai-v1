/**
 * ImdWarningPopup — IMD district weather warning popup (2026-12-19).
 *
 * The weather edge function sends `current_alert`: the IMD district warning in force
 * for the land's district (IMD districtwarning, matched by district name). useWeather
 * keeps it in useWeatherStore.currentAlert. This popup only reads that value: when a
 * red, orange or yellow IMD warning is live, it opens once on this phone, and opens
 * again only when IMD changes the warning (level, hazard or period).
 * Nothing else changes: the weather numbers stay lat/lon based (OpenWeather ->
 * Tomorrow.io); the popup does no fetching and writes nothing to the database.
 * Theme tokens only; all text through i18n (weather.imd_alert.*).
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, CloudSun } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useWeatherStore } from '@/stores/weatherStore';
import {
  displayDistrict, imdAlertKey, imdAlertLevel, imdAlertTypes, isPopupAlert, markImdAlertSeen,
  wasImdAlertSeen, type ImdAlertLevel,
} from '@/lib/imdAlert';

/** Badge colours from the tenant theme: red uses destructive, orange and yellow use warning. */
const LEVEL_BADGE: Record<ImdAlertLevel, string> = {
  red: 'bg-destructive text-destructive-foreground',
  orange: 'bg-warning text-warning-foreground',
  yellow: 'border border-warning bg-warning/15 text-foreground',
};
const LEVEL_PANEL: Record<ImdAlertLevel, string> = {
  red: 'border-destructive/40 bg-destructive/10',
  orange: 'border-warning/40 bg-warning/10',
  yellow: 'border-warning/30 bg-warning/5',
};

/** Date and time in the app language, with 0-9 digits like the rest of the app. */
function formatValidTo(iso: string, language: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(`${(language || 'en').toLowerCase()}-IN`, {
      numberingSystem: 'latn', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

export function ImdWarningPopup({ hidden = false }: { hidden?: boolean }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const currentAlert = useWeatherStore((s) => s.currentAlert);
  const [closedKey, setClosedKey] = useState<string | null>(null);
  // re-check the warning's end time once a minute while the app is open
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const alert = useMemo(() => {
    if (!isPopupAlert(currentAlert, new Date(now))) return null;
    return wasImdAlertSeen(currentAlert) ? null : currentAlert;
  }, [currentAlert, now]);

  const key = alert ? imdAlertKey(alert) : null;
  const level = alert ? imdAlertLevel(alert) : null;
  if (!alert || !level || key === closedKey) return null;

  const close = () => {
    markImdAlertSeen(alert);
    setClosedKey(key);
  };
  const openWeather = () => {
    close();
    navigate('/app/weather');
  };

  const district = displayDistrict(alert.district);
  const hazards = imdAlertTypes(alert).map((type) =>
    t(`weather.imd_alert.types.${type}`, { defaultValue: type.replace(/_/g, ' ').toLowerCase() }));
  const validTo = formatValidTo(alert.valid_to, i18n.language);

  return (
    <Dialog open={!hidden} onOpenChange={(open) => { if (!open) close(); }}>
      <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md rounded-3xl p-5">
        <DialogHeader className="text-left space-y-2">
          <DialogTitle className="flex items-center gap-2 text-lg leading-snug">
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${LEVEL_BADGE[level]}`}>
              <AlertTriangle className="h-5 w-5" />
            </span>
            {t('weather.imd_alert.title', { district })}
          </DialogTitle>
          <DialogDescription asChild className="space-y-3 text-sm text-foreground">
            <div>
              <div className={`space-y-3 rounded-2xl border p-3 ${LEVEL_PANEL[level]}`}>
                <span className={`inline-flex rounded-full px-3 py-1 text-sm font-bold ${LEVEL_BADGE[level]}`}>
                  {t(`weather.imd_alert.level.${level}`)}
                </span>
                <ul className="space-y-1">
                  {hazards.map((hazard) => (
                    <li key={hazard} className="text-base font-semibold leading-snug text-foreground">{hazard}</li>
                  ))}
                </ul>
                <p className="leading-relaxed">{t(`weather.imd_alert.advice.${level}`)}</p>
              </div>
              {validTo && (
                <p className="text-muted-foreground">{t('weather.imd_alert.valid_until', { time: validTo })}</p>
              )}
              <p className="text-xs text-muted-foreground">{t('weather.imd_alert.source')}</p>
            </div>
          </DialogDescription>
        </DialogHeader>
        <div className="mt-1 flex flex-col gap-2">
          <Button className="min-h-[48px] w-full gap-2 rounded-full text-base whitespace-normal" onClick={openWeather}>
            <CloudSun className="h-5 w-5" />
            {t('weather.imd_alert.see_weather')}
          </Button>
          <Button variant="ghost" className="min-h-[44px] w-full rounded-full whitespace-normal text-muted-foreground" onClick={close}>
            {t('weather.imd_alert.ok')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
