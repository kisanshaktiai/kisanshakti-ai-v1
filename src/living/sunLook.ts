/**
 * The sun's own colour for the time of day, kept apart from the tenant theme on purpose:
 * a theme decides the app's colours, but the sun in the sky should look like the real sun
 * (deep orange near sunrise, golden in the morning, pale yellow-white at midday, red-orange near sunset).
 *
 * Colour model: the sun's height above the horizon is taken from its progress between sunrise and sunset
 * (sin of the arc), and the colour is blended between fixed natural-light stops by that height.
 * Near sunset the low stops lean a little redder than near sunrise, as the evening sky usually looks.
 * Cloud cover (0..1) dims the glow and greys the disc toward the white of light through cloud.
 * Display only: nothing here changes any weather value.
 */

type Rgb = [number, number, number];

const hex = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a: Rgb, b: Rgb, k: number): Rgb => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * k)) as Rgb;
const css = (c: Rgb) => `rgb(${c[0]} ${c[1]} ${c[2]})`;

/** height above the horizon (0..1) → disc, rim (edge line, so a pale sun still shows on a white card) and glow */
const STOPS: Array<{ at: number; core: Rgb; rim: Rgb; glow: Rgb }> = [
  { at: 0, core: hex('#ff8a3d'), rim: hex('#d4561c'), glow: hex('#ff6a2a') },
  { at: 0.3, core: hex('#ffad42'), rim: hex('#dc7a1e'), glow: hex('#ff9433') },
  { at: 0.6, core: hex('#ffd761'), rim: hex('#e19f24'), glow: hex('#ffc247') },
  { at: 1, core: hex('#fff4c9'), rim: hex('#e6b22e'), glow: hex('#ffe27d') },
];
/** what the low stops turn toward in the evening */
const EVENING = { core: hex('#ff6a33'), rim: hex('#c2401a'), glow: hex('#f2481f') };
/** light coming through cloud */
const DIFFUSE = hex('#f3f1ea');

export interface SunLook {
  core: string;
  /** lighter centre of the disc, so it reads as a glowing ball rather than a flat dot */
  centre: string;
  rim: string;
  glow: string;
  /** strength of the glow around the disc, 0..1 */
  glowAlpha: number;
  /** opacity of the disc itself */
  discAlpha: number;
  /** 0 none, 1 a cloud across part of the sun, 2 the sun mostly behind cloud */
  cloudLevel: 0 | 1 | 2;
  /** cloud colour: white for light cloud, greyer when the sky is covered */
  cloud: string;
}

/** Cloud cover as 0..1 from the weather's own reading (percent); rain always means cloud over the sun. Unknown stays null. */
export function cloudCover(cloudsPercent: number | null | undefined, raining = false): number | null {
  const v = cloudsPercent == null || !Number.isFinite(Number(cloudsPercent)) ? null : Math.min(1, Math.max(0, Number(cloudsPercent) / 100));
  if (raining) return Math.max(v ?? 0, 0.85);
  return v;
}

/** @param progress 0 at sunrise, 1 at sunset @param cover 0..1, or null when unknown (drawn as clear) */
export function sunLook(progress: number, cover: number | null = null): SunLook {
  const p = Math.min(1, Math.max(0, progress));
  const height = Math.sin(Math.PI * p);
  let i = 0;
  while (i < STOPS.length - 2 && height > STOPS[i + 1].at) i += 1;
  const a = STOPS[i], b = STOPS[i + 1];
  const k = (height - a.at) / (b.at - a.at || 1);
  let core = mix(a.core, b.core, k), rim = mix(a.rim, b.rim, k), glow = mix(a.glow, b.glow, k);
  // Evening: the lower the sun after midday, the redder it turns.
  if (p > 0.5) {
    const red = Math.max(0, 1 - height / 0.45) * 0.75;
    core = mix(core, EVENING.core, red); rim = mix(rim, EVENING.rim, red); glow = mix(glow, EVENING.glow, red);
  }
  const c = cover ?? 0;
  core = mix(core, DIFFUSE, c * 0.55);
  glow = mix(glow, DIFFUSE, c * 0.4);
  const cloudLevel: SunLook['cloudLevel'] = c >= 0.85 ? 2 : c >= 0.4 ? 1 : 0;
  return {
    core: css(core),
    centre: css(mix(core, hex('#ffffff'), 0.55)),
    rim: css(rim),
    glow: css(glow),
    glowAlpha: (0.38 + 0.22 * (1 - height)) * (1 - 0.8 * c),
    discAlpha: cloudLevel === 2 ? 0.7 : 1,
    cloudLevel,
    cloud: css(mix(hex('#fbfcfd'), hex('#c3c9d1'), Math.max(0, (c - 0.4) / 0.6))),
  };
}
