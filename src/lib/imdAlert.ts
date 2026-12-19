/**
 * IMD district warning popup helpers (2026-12-19).
 *
 * The weather edge function returns `current_alert` — the IMD district warning
 * for the land's district — and useWeather keeps it in the weather store. These
 * pure helpers decide whether that warning should pop up and remember, on this
 * phone only, which warnings the farmer has already closed. The database is
 * never written from here.
 */
import type { CurrentWeatherAlert } from '@/stores/weatherStore';

/** IMD warning colours that call for the farmer's attention: 1 red, 2 orange, 3 yellow (4 green = no warning). */
export type ImdAlertLevel = 'red' | 'orange' | 'yellow';

const LEVELS: Record<number, ImdAlertLevel> = { 1: 'red', 2: 'orange', 3: 'yellow' };

/** Warning codes the weather function sends (imd-provider.ts WARNING_CODES), without NO_WARNING. */
export const IMD_WARNING_TYPES = [
  'HEAVY_RAIN', 'VERY_HEAVY_RAIN', 'EXTREMELY_HEAVY_RAIN', 'THUNDERSTORM', 'HAILSTORM',
  'STRONG_WIND', 'DUST_STORM', 'DUST_RAISING_WINDS', 'HEAT_WAVE', 'HOT_DAY', 'WARM_NIGHT',
  'COLD_WAVE', 'COLD_DAY', 'GROUND_FROST', 'FOG', 'HEAVY_SNOW',
] as const;

export function imdAlertLevel(alert: CurrentWeatherAlert): ImdAlertLevel | null {
  return alert.color_code != null ? LEVELS[alert.color_code] ?? null : null;
}

/** The warning types to show; NO_WARNING is never shown. */
export function imdAlertTypes(alert: CurrentWeatherAlert): string[] {
  return (alert.alert_types ?? []).filter((type) => type && type !== 'NO_WARNING');
}

/** Pop up only a live red / orange / yellow IMD warning that names at least one hazard. */
export function isPopupAlert(alert: CurrentWeatherAlert | null, now: Date = new Date()): alert is CurrentWeatherAlert {
  if (!alert || alert.provider !== 'IMD') return false;
  if (!imdAlertLevel(alert) || imdAlertTypes(alert).length === 0) return false;
  const end = Date.parse(alert.valid_to);
  return !Number.isNaN(end) && end > now.getTime();
}

/** One key per distinct warning: a changed level, hazard or period pops up again. */
export function imdAlertKey(alert: CurrentWeatherAlert): string {
  return [
    alert.district.trim().toUpperCase(), alert.valid_from, alert.color_code ?? '',
    [...imdAlertTypes(alert)].sort().join(','),
  ].join('|');
}

const SEEN_KEY = 'ks_imd_alert_seen';

function readSeenMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function wasImdAlertSeen(alert: CurrentWeatherAlert): boolean {
  return imdAlertKey(alert) in readSeenMap();
}

/** Remember that the farmer closed this warning; entries are dropped once their warning has ended. */
export function markImdAlertSeen(alert: CurrentWeatherAlert, now: Date = new Date()): void {
  try {
    const kept: Record<string, string> = {};
    for (const [key, validTo] of Object.entries(readSeenMap())) {
      if (Date.parse(validTo) > now.getTime()) kept[key] = validTo;
    }
    kept[imdAlertKey(alert)] = alert.valid_to;
    localStorage.setItem(SEEN_KEY, JSON.stringify(kept));
  } catch {
    /* storage unavailable: the popup may show again, which is the safe side */
  }
}

/** IMD sends district names in capitals ("KOLHAPUR"); show them as a name ("Kolhapur"). */
export function displayDistrict(name: string): string {
  return name.trim().toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase());
}
