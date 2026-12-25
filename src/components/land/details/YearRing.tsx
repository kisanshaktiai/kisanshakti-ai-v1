import { useTranslation } from 'react-i18next';
import { Plus, Wheat } from 'lucide-react';
import { plantGlyph } from '@/living/FieldScene';
import type { FieldYear } from '@/lib/fieldYear';

const W = 360, H = 316, CX = 180, CY = 158, R = 112, BAND = 27, LABELS = 149;
const point = (deg: number, r: number) => { const a = ((deg - 90) * Math.PI) / 180; return { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a) }; };
const arc = (from: number, to: number) => {
  const end = Math.min(to, from + 359.9), a = point(from, R), b = point(end, R);
  return `M${a.x.toFixed(1)} ${a.y.toFixed(1)}A${R} ${R} 0 ${end - from > 180 ? 1 : 0} 1 ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
};
const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(2)}%`;
/** the crop before has a harvest date but no sowing date here, so its band fades out instead of claiming a start */
const FADE = [0.95, 0.62, 0.34, 0.14];

/**
 * The field's year as a circle of twelve months: the crop before, the present crop from sowing to today, and what is left
 * until harvest. The words are HTML over the drawing, so they keep a readable size on a narrow phone.
 */
export function YearRing({ year, crop, day, stage, plantForm, grown, onAddCrop, summary }: {
  year: FieldYear; crop: string | null; day: string | null; stage: string | null;
  plantForm?: string | null; /** 0..1 along the crop's stages */ grown: number | null;
  onAddCrop?: () => void; summary: string;
}) {
  const { t, i18n } = useTranslation();
  const month = (iso: string) => { try { return new Intl.DateTimeFormat(i18n.language, { month: 'short', timeZone: 'UTC' }).format(new Date(iso)); } catch { return iso.slice(5, 7); } };
  const now = point(year.todayAt, R);
  const due = year.crop?.due != null && !year.crop.late ? point(year.crop.due, R) : null;
  const plant = crop ? plantGlyph(plantForm, 0, 0, 30 + (grown ?? 0.3) * 18) : null;
  const small = plantGlyph(plantForm, 0, 0, 15);
  const current = Math.floor(year.todayAt / 30);

  return (
    <div className="relative mx-auto w-full" style={{ maxWidth: 420, aspectRatio: `${W} / ${H}` }} role="img" aria-label={summary} data-guide="land-year">
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" aria-hidden>
        <circle cx={CX} cy={CY} r={R} fill="none" stroke="hsl(var(--border))" strokeWidth={BAND} opacity="0.75" />
        {year.previousEnd != null && FADE.map((o, i) => {
          const to = year.previousEnd! - i * 15, from = Math.max(0, to - 15);
          return to > 0 && <path key={i} d={arc(from, to)} fill="none" stroke="hsl(var(--tertiary, var(--secondary)))" strokeWidth={BAND} opacity={o} />;
        })}
        {year.crop && <>
          {year.crop.due != null && year.crop.due > year.crop.to && <path d={arc(year.crop.to, year.crop.due)} fill="none" stroke="hsl(var(--primary) / 0.28)" strokeWidth={BAND} />}
          <path d={arc(year.crop.from, year.crop.to)} fill="none" stroke="hsl(var(--primary))" strokeWidth={BAND} />
        </>}
        {year.months.map((m, i) => { const a = point(i * 30, R - BAND / 2), b = point(i * 30, R + BAND / 2); return <path key={m} d={`M${a.x} ${a.y}L${b.x} ${b.y}`} stroke="hsl(var(--background))" strokeWidth="2" />; })}
        {due && (
          <g transform={`translate(${due.x} ${due.y})`}>
            <circle r="16" fill="hsl(var(--card))" stroke="hsl(var(--tertiary, var(--secondary)))" strokeWidth="3.5" />
            {/* the same harvest mark as in the diary below */}
            <Wheat x={-10} y={-10} width={20} height={20} color="hsl(var(--foreground))" />
          </g>
        )}
        <g transform={`translate(${now.x} ${now.y})`}>
          <circle r="20" fill="hsl(var(--card))" stroke="hsl(var(--primary))" strokeWidth="5" />
          {crop ? <g transform="translate(0 9)" fill="none" stroke="hsl(var(--primary))" strokeWidth={small.width} strokeLinecap="round"><path d={small.d} />{small.dots.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="hsl(var(--primary))" stroke="none" />)}</g>
            : <circle r="6" fill="hsl(var(--primary))" />}
        </g>
        {plant && (
          <g transform={`translate(${CX} ${CY - 6}) scale(1.25)`}>
            <path d="M-34 0H34" stroke="hsl(var(--tertiary, var(--secondary)))" strokeWidth="4" strokeLinecap="round" />
            {[-20, 0, 20].map((x) => <g key={x} transform={`translate(${x} 0) scale(${x ? 0.78 : 1})`} fill="none" stroke="hsl(var(--primary))" strokeWidth={plant.width} strokeLinecap="round"><path d={plant.d} />{plant.dots.map(([a, b, r], i) => <circle key={i} cx={a} cy={b} r={r} fill="hsl(var(--primary))" stroke="none" />)}</g>)}
          </g>
        )}
      </svg>
      {year.months.map((m, i) => { const p = point(i * 30 + 15, LABELS); return (
        <span key={m} className={`absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-[12px] leading-none ${i === current ? 'font-bold text-foreground' : 'font-medium text-muted-foreground'}`} style={{ left: pct(p.x, W), top: pct(p.y, H) }}>{month(m)}</span>); })}
      <div className="absolute left-1/2 -translate-x-1/2 text-center" style={{ top: crop ? pct(CY + 4, H) : undefined, bottom: crop ? undefined : '50%', transform: crop ? undefined : 'translate(-50%, 50%)', width: '46%' }}>
        {crop ? <>
          <p className="lf-head leading-tight text-foreground" style={{ overflowWrap: 'anywhere' }}>{crop}</p>
          {day && <p className="lf-cap leading-snug text-muted-foreground">{day}</p>}
          {stage && <p className="lf-cap font-bold leading-snug text-primary">{stage}</p>}
        </> : <>
          <p className="lf-lab font-bold text-foreground">{t('lands.page.no_crop')}</p>
          {onAddCrop && <button type="button" onClick={onAddCrop} className="mx-auto mt-2 flex items-center justify-center gap-1.5 rounded-full bg-primary px-4 lf-fs-cap font-bold text-primary-foreground" style={{ minHeight: 46 }}><Plus size={18} aria-hidden />{t('lands.page.add_crop')}</button>}
        </>}
      </div>
    </div>
  );
}
