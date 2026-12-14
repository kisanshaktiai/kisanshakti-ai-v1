import type { CSSProperties } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  BellRing, BookOpenText, CalendarCheck2, ChartNoAxesCombined, CloudSun, CreditCard, Landmark, LandPlot,
  MonitorPlay, Satellite, Settings2, Sparkles, Sprout, Store, UserRound, UsersRound,
} from 'lucide-react';

/**
 * How a farmer feature looks in the launcher: one icon and one colour tone per feature, so every
 * tile can be told apart at a glance. Tones are theme tokens (src/index.css), never raw colours,
 * so white-label tenants keep their own primary colour. Red (destructive) is kept for alerts that
 * need action and is not used as a decoration tone.
 */
export type Tone = 'primary' | 'success' | 'info' | 'warning' | 'chart-1' | 'chart-2' | 'chart-3' | 'chart-5' | 'muted';

const LOOK: Record<string, { icon: LucideIcon; tone: Tone }> = {
  '/app/lands': { icon: LandPlot, tone: 'primary' },
  '/app/crop-growth': { icon: Sprout, tone: 'success' },
  '/app/proactive-alerts': { icon: BellRing, tone: 'warning' },
  '/app/schedule': { icon: CalendarCheck2, tone: 'info' },
  '/app/chat': { icon: Sparkles, tone: 'primary' },
  '/app/weather': { icon: CloudSun, tone: 'chart-5' },
  '/app/ndvi': { icon: Satellite, tone: 'chart-2' },
  '/app/analytics': { icon: ChartNoAxesCombined, tone: 'chart-3' },
  '/app/market': { icon: Store, tone: 'warning' },
  '/app/community': { icon: UsersRound, tone: 'chart-3' },
  '/app/schemes': { icon: Landmark, tone: 'chart-1' },
  '/app/videos': { icon: MonitorPlay, tone: 'chart-2' },
  '/app/advisory': { icon: BookOpenText, tone: 'success' },
  '/app/profile': { icon: UserRound, tone: 'muted' },
  '/app/subscription': { icon: CreditCard, tone: 'muted' },
  '/app/notifications/settings': { icon: Settings2, tone: 'muted' },
};

/** The feature's own icon and tone; a feature not listed keeps the icon it was given and the primary tone. */
export function featureLook(path: string, fallback: LucideIcon): { icon: LucideIcon; tone: Tone } {
  return LOOK[path] ?? { icon: fallback, tone: 'primary' };
}

/** The CSS variable a tone reads, for `.lf-ico` (living.css). */
export function toneStyle(tone: Tone): CSSProperties {
  return { ['--tone' as string]: tone === 'muted' ? 'var(--muted-foreground)' : `var(--${tone})` };
}
