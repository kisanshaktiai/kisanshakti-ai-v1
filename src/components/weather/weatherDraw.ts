/** Small helpers shared by the weather drawings: placing numbers on a picture and naming what the provider sends. */

/** Smooth line through the points (Catmull-Rom turned into cubic curves). */
export function smoothPath(points: Array<[number, number]>): string {
  if (points.length < 2) return '';
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    d += ` C ${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6}, ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6}, ${p2[0]} ${p2[1]}`;
  }
  return d;
}

/** Weather condition in the farmer's language, from the provider's main condition (and the cloud share for clouds). */
export function conditionText(t: (k: string) => string, main: string | undefined, clouds?: number | null, fallback?: string): string {
  const m = String(main ?? '').toLowerCase();
  // Cloud amounts as the weather providers class them: up to half the sky is partly cloudy.
  const key = m === 'clear' ? 'clear'
    : m === 'clouds' ? (clouds != null && clouds <= 50 ? 'partly_cloudy' : 'cloudy')
    : ['rain', 'drizzle', 'thunderstorm', 'snow', 'mist', 'fog', 'haze', 'smoke', 'dust'].includes(m) ? m : null;
  return key ? t(`weather.condition.${key}`) : (fallback ?? '');
}

/** The eight compass points, for where the wind comes from (wind_deg is the direction it blows from). */
export function compassKey(deg: number): string {
  return ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'][Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

/** The part of the day a clock hour belongs to, in the words a farmer uses. A naming convention only. */
export function dayPartKey(hour: number): 'dawn' | 'morning' | 'afternoon' | 'evening' | 'night' {
  if (hour >= 4 && hour < 6) return 'dawn';
  if (hour >= 6 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 16) return 'afternoon';
  if (hour >= 16 && hour < 19) return 'evening';
  return 'night';
}

export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night';
export interface PartHour { dt: number; temp: number; pop?: number; wind_speed: number }
/** The coming hours gathered into the parts of the day, in order from now; dawn counts with the morning. */
export function dayParts(hours: PartHour[]): Array<{ part: DayPart; from: number; len: number; temp: number; rain: number; wind: number }> {
  const groups: Array<{ part: DayPart; from: number; hours: PartHour[] }> = [];
  hours.forEach((h, i) => {
    const k = dayPartKey(new Date(h.dt * 1000).getHours());
    const part: DayPart = k === 'dawn' ? 'morning' : k;
    if (groups.length && groups[groups.length - 1].part === part) groups[groups.length - 1].hours.push(h);
    else groups.push({ part, from: i, hours: [h] });
  });
  return groups.map((g) => ({
    part: g.part, from: g.from, len: g.hours.length,
    temp: Math.round(g.hours.reduce((sum, h) => sum + h.temp, 0) / g.hours.length),
    rain: Math.round(Math.max(...g.hours.map((h) => h.pop || 0)) * 100),
    wind: Math.round(Math.max(...g.hours.map((h) => h.wind_speed)) * 3.6),
  }));
}

/** An arc of a circle as an SVG path; angles in degrees, clockwise from the top. */
export function arcPath(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const pt = (a: number) => [cx + r * Math.sin((a * Math.PI) / 180), cy - r * Math.cos((a * Math.PI) / 180)];
  const [x0, y0] = pt(a0), [x1, y1] = pt(a1);
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}
