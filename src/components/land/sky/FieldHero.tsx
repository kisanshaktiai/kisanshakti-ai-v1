import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Maximize2, Minimize2, MoveHorizontal, Satellite } from 'lucide-react';
import { useGoogleMaps } from '@/contexts/GoogleMapsContext';
import { GoogleMapsScriptProvider } from '@/components/maps/GoogleMapsScriptProvider';
import { LiveFieldMap, hasLiveMap } from '@/components/land/sky/LiveFieldMap';
import { quarterOf, toScreen, viewFor, type FieldView, type LngLat } from '@/components/land/sky/fieldView';
import { FIELD_MAP_DELAY_MS, FIELD_MAP_START } from '@/config/fieldMap';
import { cn } from '@/lib/utils';
import { formatSkyDay, type LayerFrame, type Quarter } from '@/hooks/useFieldSky';

/** a picture ready to lay on the field: its address, its place on the ground and the day it was taken */
export interface FieldPicture { url: string | null; bounds: LayerFrame['bounds']; date: string }

const PAGE_PAD = { top: 52, right: 26, bottom: 36, left: 26 };
const FULL_PAD = { top: 120, right: 40, bottom: 120, left: 40 };

/**
 * The field seen from above, the first thing on the page.
 *
 * What shows, in order: at once, the field's shape with its own satellite colours (our data, no map needed); then, after
 * a short wait, the Google photo comes in underneath on the same spot (see config/fieldMap.ts for the cost rule and the
 * still-photo setting). If the map never comes, the first picture simply stays. The drawing over the photo is one SVG:
 * the satellite colours clipped to the boundary, the boundary, the weak side with a flag, and the sliding line that parts
 * an older picture from the newest one.
 */
export function FieldHero({ ring, picture, older, weak, unsure, onOpenChange }: {
  ring: LngLat[] | null; picture: FieldPicture | null;
  /** set = compare: this picture left of the line, `picture` right of it */
  older: FieldPicture | null;
  weak: Quarter | null;
  /** the pipeline could not read this field well: the colours are kept, under a hatch */
  unsure: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const uid = useId().replace(/:/g, '');
  const { apiKey } = useGoogleMaps();
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [full, setFull] = useState(false);
  const [live, setLive] = useState(() => FIELD_MAP_START === 'live' && hasLiveMap());
  const [map, setMap] = useState<'waiting' | 'shown' | 'failed'>('waiting');
  const [mapView, setMapView] = useState<FieldView | null>(null);
  const [split, setSplit] = useState(0.5);

  useLayoutEffect(() => {
    const el = boxRef.current; if (!el) return;
    const read = () => { const w = Math.round(el.clientWidth), h = Math.round(el.clientHeight); if (w && h) setSize((s) => (s && s.w === w && s.h === h ? s : { w, h })); };
    read();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(read) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);

  // the live map is made a moment after the page: a farmer who only passes through costs no load
  useEffect(() => {
    if (live || FIELD_MAP_START !== 'live') return;
    const id = window.setTimeout(() => { if (navigator.onLine !== false) setLive(true); }, FIELD_MAP_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [live]);

  const still = !live && FIELD_MAP_START === 'on_tap';
  const home = useMemo(() => (ring && size ? viewFor(ring, size.w, size.h, full ? FULL_PAD : PAGE_PAD, still) : null), [ring, size, full, still]);
  // the drawing follows the map once the map is on screen, so the two can never drift apart
  useEffect(() => { setMapView(null); }, [home]);
  const view = map === 'shown' && mapView ? mapView : home;

  const setOpen = useCallback((open: boolean) => { setFull(open); if (open && navigator.onLine !== false) setLive(true); onOpenChange?.(open); }, [onOpenChange]);
  useEffect(() => {
    if (!full) return;
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', esc);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', esc); };
  }, [full, setOpen]);

  const photo = still && apiKey && home && home.w <= 640 && home.h <= 640 ? `https://maps.googleapis.com/maps/api/staticmap?center=${home.lat.toFixed(6)},${home.lng.toFixed(6)}&zoom=${home.zoom}&size=${home.w}x${home.h}&scale=2&maptype=satellite&key=${apiKey}` : null;

  const shapes = useMemo(() => {
    if (!view || !ring) return null;
    const at = toScreen(view);
    const pts = (r: LngLat[]) => r.map((p) => { const s = at(p[0], p[1]); return `${s.x.toFixed(1)},${s.y.toFixed(1)}`; }).join(' ');
    const box = (b: LayerFrame['bounds']) => { if (!b) return null; const a = at(b.west, b.north), z = at(b.east, b.south); return { x: a.x, y: a.y, width: z.x - a.x, height: z.y - a.y }; };
    const q = weak ? quarterOf(ring, weak) : null;
    return { field: pts(ring), now: box(picture?.bounds ?? null), then: box(older?.bounds ?? null), weak: q ? pts(q.ring) : null, flag: q ? at(q.centre[0], q.centre[1]) : null };
  }, [view, ring, weak, picture?.bounds, older?.bounds]);

  const lineX = view ? split * view.w : 0;
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture?.(e.pointerId);
    else if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) return;
    const r = e.currentTarget.getBoundingClientRect();
    setSplit(Math.min(0.96, Math.max(0.04, (e.clientX - r.left) / r.width)));
  };
  const nudge = (e: KeyboardEvent) => { const d = e.key === 'ArrowLeft' ? -0.05 : e.key === 'ArrowRight' ? 0.05 : 0; if (d) { e.preventDefault(); setSplit((s) => Math.min(0.96, Math.max(0.04, s + d))); } };

  const age = (iso: string) => {
    const days = Math.max(0, Math.round((new Date(new Date().toISOString().slice(0, 10)).getTime() - new Date(iso.slice(0, 10)).getTime()) / 86400000));
    try { return new Intl.RelativeTimeFormat(`${i18n.language}-u-nu-latn`, { numeric: 'auto' }).format(-days, 'day'); } catch { return t('sky.map.days_ago', { days }); }
  };
  const chip = 'pointer-events-none absolute z-[4] inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 lf-cap font-bold text-foreground shadow-sm';
  const top = full ? 'calc(var(--safe-top) + 12px)' : '12px';

  return (
    <div ref={boxRef} data-guide="sky-picture" role="group" aria-label={t('sky.title')}
      className={cn('overflow-hidden', full ? 'fixed inset-0 z-[60]' : 'relative w-full')}
      style={{ height: full ? undefined : 'clamp(196px, 64vw, 300px)', background: 'linear-gradient(hsl(var(--foreground) / 0.26), hsl(var(--foreground) / 0.36)), hsl(var(--tertiary, var(--secondary)))' }}>
      {photo && <img src={photo} alt="" className="absolute inset-0 h-full w-full" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
      {live && home && map !== 'failed' && (
        <div className="absolute inset-0 transition-opacity duration-300" style={{ opacity: map === 'shown' ? 1 : 0 }}>
          <GoogleMapsScriptProvider loadingComponent={<span />} errorComponent={<span />}>
            <LiveFieldMap view={home} free={full && !older} onView={setMapView} onReady={(ok) => setMap(ok ? 'shown' : 'failed')} />
          </GoogleMapsScriptProvider>
        </div>
      )}

      {view && shapes && (
        <svg width={view.w} height={view.h} viewBox={`0 0 ${view.w} ${view.h}`} className="pointer-events-none absolute inset-0 z-[2]" aria-hidden>
          <defs>
            <clipPath id={`f${uid}`}><polygon points={shapes.field} /></clipPath>
            <clipPath id={`l${uid}`}><rect x="0" y="0" width={lineX} height={view.h} /></clipPath>
            <clipPath id={`r${uid}`}><rect x={lineX} y="0" width={Math.max(0, view.w - lineX)} height={view.h} /></clipPath>
            <pattern id={`h${uid}`} width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="10" fill="hsl(var(--card) / 0.6)" /></pattern>
          </defs>
          <g clipPath={`url(#f${uid})`}>
            {!picture?.url && <polygon points={shapes.field} fill="hsl(var(--card) / 0.35)" />}
            {picture?.url && shapes.now && <g clipPath={older ? `url(#r${uid})` : undefined}><image href={picture.url} {...shapes.now} preserveAspectRatio="none" opacity={unsure ? 0.6 : 0.9} /></g>}
            {older?.url && shapes.then && <g clipPath={`url(#l${uid})`}><image href={older.url} {...shapes.then} preserveAspectRatio="none" opacity={0.9} /></g>}
            {unsure && <polygon points={shapes.field} fill={`url(#h${uid})`} />}
          </g>
          {/* white on purpose: the boundary has to stand out against the photo, whatever the tenant's colours are */}
          <polygon points={shapes.field} fill="none" stroke="#fff" strokeWidth="3" strokeLinejoin="round" />
          {!older && shapes.weak && shapes.flag && (
            <g>
              <polygon points={shapes.weak} fill="hsl(var(--warning) / 0.12)" stroke="hsl(var(--warning))" strokeWidth="3" strokeDasharray="7 5" strokeLinejoin="round" />
              <g transform={`translate(${shapes.flag.x} ${shapes.flag.y})`}>
                <circle r="6" fill="#fff" stroke="hsl(var(--destructive))" strokeWidth="2.5" />
                <path d="M0 -4V-42" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" />
                <path d="M2 -42L32 -31L2 -20z" fill="hsl(var(--destructive))" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
              </g>
            </g>
          )}
        </svg>
      )}

      {older ? (
        <div role="slider" tabIndex={0} aria-label={t('sky.mode.compare')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(split * 100)}
          onPointerDown={drag} onPointerMove={drag} onKeyDown={nudge}
          className="absolute inset-0 z-[3] cursor-ew-resize focus-visible:outline-none" style={{ touchAction: 'pan-y' }}>
          <span className="absolute inset-y-0 w-1 -translate-x-1/2 bg-card shadow" style={{ left: `${split * 100}%` }} />
          <span className="absolute grid -translate-x-1/2 place-items-center rounded-full bg-card text-primary shadow-md" style={{ left: `${split * 100}%`, bottom: 30, width: 'var(--lf-tap)', height: 'var(--lf-tap)' }}><MoveHorizontal size={22} /></span>
        </div>
      ) : !full && (
        // the whole picture opens full screen; the last strip is left alone so Google's own links stay reachable
        <button type="button" onClick={() => setOpen(true)} aria-label={t('sky.map.fill_screen')} className="absolute inset-x-0 top-0 z-[3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring" style={{ bottom: 24 }} />
      )}

      {older ? (<>
        <span className={chip} style={{ top, insetInlineStart: 12 }}>{formatSkyDay(older.date, i18n.language, 'long')}</span>
        {picture && <span className={cn(chip, 'bg-primary text-primary-foreground')} style={{ top, insetInlineEnd: 12 }}>{formatSkyDay(picture.date, i18n.language, 'long')}</span>}
      </>) : (<>
        {picture && <span className={chip} style={{ top, insetInlineStart: 12, maxWidth: 'calc(100% - 116px)' }}><Satellite size={15} aria-hidden className="shrink-0 text-primary" /><span className="truncate">{formatSkyDay(picture.date, i18n.language, 'long')} · {age(picture.date)}</span></span>}
        <span className={chip} style={full ? { top: 'calc(var(--safe-top) + 74px)', insetInlineEnd: 12 } : { top, insetInlineEnd: 12 }}>{t('sky.map.north')} ↑</span>
      </>)}

      {full
        ? <button type="button" onClick={() => setOpen(false)} aria-label={t('sky.map.exit_fullscreen')} className="lf-round z-[5] bg-card text-foreground shadow" style={{ position: 'absolute', top, insetInlineEnd: 12 }}><Minimize2 size={22} aria-hidden /></button>
        : !older && <span aria-hidden className="pointer-events-none absolute z-[4] grid h-9 w-9 place-items-center rounded-full bg-card text-foreground shadow-sm" style={{ insetInlineEnd: 12, bottom: 32 }}><Maximize2 size={17} /></span>}
    </div>
  );
}
