import { useEffect, useState } from 'react';
import { GREEN_PICTURE_STOPS, NDVI_COLOR_STOPS, ZONE_CLASS_COLOURS } from '@/lib/ndviScience';

/**
 * Repaints the pipeline's field picture in shades of one green, on the phone. Nothing is measured or smoothed: each
 * pixel's reading is found back from the pipeline's own colour and painted with GREEN_PICTURE_STOPS. When the phone
 * cannot read the picture's pixels, the picture stays as the pipeline painted it and the page shows that picture's key.
 */
type Rgb = [number, number, number];
const rgbOf = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const RAMP = NDVI_COLOR_STOPS.map((s) => ({ value: s.value, rgb: rgbOf(s.hex) }));
const GREEN = GREEN_PICTURE_STOPS.map((s) => ({ value: s.value, rgb: rgbOf(s.hex) }));
const ZONES = (['lower', 'normal', 'higher'] as const).map((k, i) => ({ rgb: ZONE_CLASS_COLOURS[k].match(/\d+/g)!.map(Number) as Rgb, value: [0.3, 0.5, 0.68][i] }));
const gap = (a: Rgb, b: Rgb) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** The NDVI a colour of the pipeline's ramp stands for. */
export function readingOfColour(c: Rgb): number {
  let best = RAMP[0].value, bestGap = Infinity;
  for (let i = 0; i < RAMP.length - 1; i++) {
    const a = RAMP[i], b = RAMP[i + 1];
    const d: Rgb = [b.rgb[0] - a.rgb[0], b.rgb[1] - a.rgb[1], b.rgb[2] - a.rgb[2]];
    const t = Math.min(1, Math.max(0, ((c[0] - a.rgb[0]) * d[0] + (c[1] - a.rgb[1]) * d[1] + (c[2] - a.rgb[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)));
    const g = gap(c, [a.rgb[0] + d[0] * t, a.rgb[1] + d[1] * t, a.rgb[2] + d[2] * t]);
    if (g < bestGap) { bestGap = g; best = a.value + (b.value - a.value) * t; }
  }
  return best;
}

export function greenOf(value: number): Rgb {
  const v = Math.min(1, Math.max(0, value));
  const i = Math.max(1, GREEN.findIndex((s) => s.value >= v));
  const a = GREEN[i - 1], b = GREEN[i], t = (v - a.value) / (b.value - a.value);
  return [0, 1, 2].map((k) => Math.round(a.rgb[k] + (b.rgb[k] - a.rgb[k]) * t)) as Rgb;
}

/** Repaints RGBA pixels in place; clear pixels (outside the field) stay clear. */
export function paintGreen(px: Uint8ClampedArray, kind: 'gradient' | 'zones'): void {
  const known = new Map<number, Rgb>();
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue;
    const c: Rgb = [px[i], px[i + 1], px[i + 2]];
    const key = (c[0] << 16) | (c[1] << 8) | c[2];
    let g = known.get(key);
    if (!g) { g = greenOf(kind === 'gradient' ? readingOfColour(c) : ZONES.reduce((a, b) => (gap(c, b.rgb) < gap(c, a.rgb) ? b : a)).value); known.set(key, g); }
    px[i] = g[0]; px[i + 1] = g[1]; px[i + 2] = g[2];
  }
}

const painted = new Map<string, string>();

/** `green` is false when the picture had to stay in the pipeline's own colours. */
export function useGreenPicture(url: string | null, kind: 'gradient' | 'zones'): { url: string | null; green: boolean } {
  const [state, setState] = useState<{ url: string | null; green: boolean }>({ url: null, green: true });
  useEffect(() => {
    if (!url) { setState({ url: null, green: true }); return; }
    const done = painted.get(url);
    if (done) { setState({ url: done, green: true }); return; }
    let live = true;
    setState({ url: null, green: true });
    const pic = new Image();
    pic.crossOrigin = 'anonymous';
    pic.onload = () => {
      if (!live) return;
      try {
        const c = document.createElement('canvas'); c.width = pic.naturalWidth; c.height = pic.naturalHeight;
        const g = c.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(pic, 0, 0);
        const data = g.getImageData(0, 0, c.width, c.height);
        paintGreen(data.data, kind); g.putImageData(data, 0, 0);
        const out = c.toDataURL('image/png');
        painted.set(url, out); setState({ url: out, green: true });
      } catch { setState({ url, green: false }); }
    };
    pic.onerror = () => { if (live) setState({ url, green: false }); };
    pic.src = url;
    return () => { live = false; pic.onload = null; pic.onerror = null; };
  }, [url, kind]);
  return state;
}
