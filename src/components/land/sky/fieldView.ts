/**
 * Where the field sits on a north-up map picture. The same Web Mercator arithmetic Google uses, so our own drawing of the
 * field stands on exactly the same spot before and after the live map (or the still photo) comes in under it.
 */
export type LngLat = [number, number];
export interface FieldView { lat: number; lng: number; zoom: number; w: number; h: number }
export interface Pad { top: number; right: number; bottom: number; left: number }

const TILE = 256;
export const MIN_ZOOM = 12;
export const MAX_ZOOM = 21;
const mx = (lng: number) => ((lng + 180) / 360) * TILE;
const my = (lat: number) => { const s = Math.min(0.9999, Math.max(-0.9999, Math.sin((lat * Math.PI) / 180))); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * TILE; };
const lngOf = (x: number) => (x / TILE) * 360 - 180;
const latOf = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / TILE))) * 180) / Math.PI;

/** The view that fits the field inside the frame, clear of `pad`. `whole`: whole zoom steps only (the still photo has no others). */
export function viewFor(ring: LngLat[], w: number, h: number, pad: Pad, whole = false): FieldView | null {
  if (ring.length < 3 || w <= 0 || h <= 0) return null;
  const xs = ring.map((p) => mx(p[0])), ys = ring.map((p) => my(p[1]));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const room = { w: Math.max(40, w - pad.left - pad.right), h: Math.max(40, h - pad.top - pad.bottom) };
  const scale = Math.min(room.w / Math.max(x1 - x0, 1e-9), room.h / Math.max(y1 - y0, 1e-9));
  const fit = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.log2(scale)));
  const zoom = whole ? Math.floor(fit) : fit;
  const k = 2 ** zoom;
  // the field's middle goes to the middle of the free room, not of the frame
  return { lng: lngOf((x0 + x1) / 2 - (pad.left - pad.right) / 2 / k), lat: latOf((y0 + y1) / 2 - (pad.top - pad.bottom) / 2 / k), zoom, w, h };
}

/** Screen place of a point in the view. */
export function toScreen(v: FieldView): (lng: number, lat: number) => { x: number; y: number } {
  const k = 2 ** v.zoom, cx = mx(v.lng), cy = my(v.lat);
  return (lng, lat) => ({ x: (mx(lng) - cx) * k + v.w / 2, y: (my(lat) - cy) * k + v.h / 2 });
}

/** The part of the field in one quarter (split at its middle), clipped to the field, and the point to walk to. */
export function quarterOf(ring: LngLat[], q: 'NE' | 'NW' | 'SE' | 'SW'): { ring: LngLat[]; centre: LngLat } | null {
  const [cx, cy] = centroid(ring);
  let part = ring;
  part = clip(part, (p) => (q[1] === 'E' ? p[0] - cx : cx - p[0]));
  part = clip(part, (p) => (q[0] === 'N' ? p[1] - cy : cy - p[1]));
  return part.length >= 3 ? { ring: part, centre: centroid(part) } : null;
}

function centroid(ring: LngLat[]): LngLat {
  // relative to the first point: plain degrees lose precision on a field a few metres wide
  const [ox, oy] = ring[0];
  let a = 0, x = 0, y = 0;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    const f = (p[0] - ox) * (q[1] - oy) - (q[0] - ox) * (p[1] - oy);
    a += f; x += (p[0] - ox + q[0] - ox) * f; y += (p[1] - oy + q[1] - oy) * f;
  });
  if (!a) return [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
  return [ox + x / (3 * a), oy + y / (3 * a)];
}

function clip(ring: LngLat[], side: (p: LngLat) => number): LngLat[] {
  const out: LngLat[] = [];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], a = side(p), b = side(q);
    if (a >= 0) out.push(p);
    if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const t = a / (a - b); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  });
  return out;
}
