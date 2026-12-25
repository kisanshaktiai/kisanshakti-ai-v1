import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Droplets, FileText, MapPin, Mountain, UserRound, Waves, type LucideIcon } from 'lucide-react';
import type { FieldSky } from '@/hooks/useFieldSky';
import { useSignedSatelliteImage } from '@/hooks/useSignedSatelliteImage';
import { useGreenPicture } from '@/lib/greenPicture';
import { landAttributeLabel } from '@/lib/landLabels';
import { toScreen, viewFor, type LngLat } from '@/components/land/sky/fieldView';

/** What the field is: its true shape in its newest satellite colours, its size, and the facts the farmer filled in. No Google map is loaded for it. */
export function FieldIdentity({ land, ring, sky, place, farmerId, tenantId, onEdit }: {
  land: { id: string; name: string; area_acres: number; area_guntas?: number | null; survey_number?: string | null; ownership_type?: string | null; soil_type?: string | null; water_source?: string | null; irrigation_type?: string | null };
  ring: LngLat[] | null; sky: FieldSky; place: string | null; farmerId?: string; tenantId?: string; onEdit: () => void;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const uid = useId().replace(/:/g, '');
  const box = useRef<HTMLButtonElement | null>(null);
  const [w, setW] = useState(0);
  const H = 128;
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const read = () => setW(Math.round(el.clientWidth)); read();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(read) : null; ro?.observe(el);
    return () => ro?.disconnect();
  }, []);
  const frame = sky.layerFrames.vigour[0] ?? null;
  const img = useSignedSatelliteImage(frame?.ndviPicture?.path ?? null, farmerId, tenantId, land.id);
  const green = useGreenPicture(img.url, 'gradient');
  const bounds = frame?.ndviPicture?.bounds ?? null;
  const drawn = useMemo(() => {
    const v = ring && w ? viewFor(ring, w, H, { top: 18, bottom: 18, left: 18, right: 18 }) : null;
    if (!v || !ring) return null;
    const at = toScreen(v), a = bounds && at(bounds.west, bounds.north), z = bounds && at(bounds.east, bounds.south);
    return { points: ring.map((p) => { const s = at(p[0], p[1]); return `${s.x.toFixed(1)},${s.y.toFixed(1)}`; }).join(' '), pic: a && z ? { x: a.x, y: a.y, width: z.x - a.x, height: z.y - a.y } : null };
  }, [ring, w, bounds]);
  const num = (v: number) => new Intl.NumberFormat(`${i18n.language || 'en'}-IN-u-nu-latn`, { maximumFractionDigits: 2 }).format(v);

  const facts: Array<{ icon: LucideIcon; label: string; value: string | null }> = [
    { icon: FileText, label: t('lands.page.info.survey'), value: land.survey_number || null },
    { icon: UserRound, label: t('lands.page.info.owner'), value: landAttributeLabel(t, 'ownership_type', land.ownership_type) || null },
    { icon: Mountain, label: t('lands.page.info.soil'), value: landAttributeLabel(t, 'soil_type', land.soil_type) || null },
    { icon: Waves, label: t('lands.page.info.water_from'), value: landAttributeLabel(t, 'water_source', land.water_source) || null },
    { icon: Droplets, label: t('lands.page.info.water_how'), value: landAttributeLabel(t, 'irrigation_type', land.irrigation_type) || null },
    { icon: MapPin, label: t('lands.page.info.place'), value: place },
  ];
  return (
    <section data-guide="land-info" className="overflow-hidden rounded-[var(--lf-r)] border border-border bg-card">
      {ring && (
        <button ref={box} type="button" onClick={() => navigate(`/app/lands/${land.id}/ndvi`)} aria-label={t('living.land.satellite')} className="block w-full"
          style={{ height: H, background: 'linear-gradient(hsl(var(--foreground) / 0.26), hsl(var(--foreground) / 0.36)), hsl(var(--tertiary, var(--secondary)))' }}>
          {drawn && (
            <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} className="block" aria-hidden>
              <clipPath id={`d${uid}`}><polygon points={drawn.points} /></clipPath>
              {green.url && drawn.pic ? <g clipPath={`url(#d${uid})`}><image href={green.url} {...drawn.pic} preserveAspectRatio="none" /></g> : <polygon points={drawn.points} fill="hsl(var(--card) / 0.35)" />}
              {/* white on purpose: the boundary has to stand out whatever the tenant's colours are */}
              <polygon points={drawn.points} fill="none" stroke="#fff" strokeWidth="3" strokeLinejoin="round" />
            </svg>
          )}
        </button>
      )}
      <div className="p-3">
        <p className="flex flex-wrap items-baseline gap-x-2"><span className="lf-stat text-foreground" style={{ fontSize: 'calc(var(--lf-fs-head) * 1.35)' }}>{num(Number(land.area_acres))}</span><span className="lf-lab font-bold text-foreground">{t('lands.map.area.acres')}</span>{land.area_guntas ? <span className="lf-cap text-muted-foreground">{num(Number(land.area_guntas))} {t('lands.map.area.guntha')}</span> : null}</p>
        <dl className="mt-3 grid grid-cols-2 gap-x-2 gap-y-3">
          {facts.map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex min-w-0 items-center gap-2">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"><Icon size={19} aria-hidden /></span>
              <div className="min-w-0"><dt className="text-[12px] leading-snug text-muted-foreground">{label}</dt><dd className="lf-fs-cap font-bold leading-snug text-foreground" style={{ overflowWrap: 'anywhere' }}>{value ?? <button type="button" onClick={onEdit} className="font-bold text-primary underline underline-offset-4">{t('lands.page.info.fill')}</button>}</dd></div>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
