import { useId, type ReactNode } from 'react';
import { Check, Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PlantingPicture, type PictureKind } from './PlantingPicture';

/** One question with its answers under it. The id lets the footer button bring the farmer to the first open question. */
export function Question({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section id={id} className="scroll-mt-3"><h3 className="lf-head mb-2 text-foreground">{title}</h3>{children}</section>;
}

export interface PictureOption { key: string; kind: PictureKind; label: string; note?: string | null; tone?: 'muted' | 'good' | 'warn' }

/** Answers as pictures: two or three in a row, more in rows of two. */
export function PictureCards({ options, selected, onSelect }: { options: PictureOption[]; selected: string | null; onSelect: (key: string) => void }) {
  return (
    <div className={cn('grid gap-2', options.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
      {options.map((o) => {
        const active = o.key === selected;
        return (
          <button key={o.key} type="button" aria-pressed={active} onClick={() => onSelect(o.key)}
            className={cn('relative flex min-w-0 flex-col items-center justify-start rounded-[var(--lf-r)] border-2 px-1.5 pb-2.5 pt-2 text-center transition-transform active:scale-[0.98] motion-reduce:transition-none', active ? 'border-primary bg-primary/10' : 'border-border bg-card')}>
            <PlantingPicture kind={o.kind} />
            <span className="lf-cap mt-1 block leading-snug text-foreground" style={{ overflowWrap: 'anywhere', fontWeight: 700 }}>{o.label}</span>
            {o.note && <span className={cn('mt-0.5 block text-[12px] leading-snug', o.tone === 'good' ? 'font-semibold text-success' : o.tone === 'warn' ? 'font-semibold text-warning' : 'text-muted-foreground')}>{o.note}</span>}
            {active && <span className="absolute -right-1 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="h-4 w-4" aria-hidden /></span>}
          </button>
        );
      })}
    </div>
  );
}

/** Short answers as pills: two share the row, more stand three to a row. */
export function Pills({ options, selected, onSelect }: { options: Array<{ key: string; label: string }>; selected: string | null; onSelect: (key: string) => void }) {
  return (
    <div className={cn('grid gap-2', options.length === 2 ? 'grid-cols-2' : 'grid-cols-3')}>
      {options.map((o) => (
        <button key={o.key} type="button" aria-pressed={o.key === selected} onClick={() => onSelect(o.key)}
          className={cn('lf-cap min-h-[46px] min-w-0 rounded-full border-2 px-2 leading-tight transition-colors', o.key === selected ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-card text-foreground')} style={{ fontWeight: 700 }}>{o.label}</button>
      ))}
    </div>
  );
}

/** Days with minus and plus; the number can also be typed. */
export function DayStepper({ label, value, onChange, unit, min = 1, max = 90, lessLabel, moreLabel }: { label: string; value: number; onChange: (v: number) => void; unit: string; min?: number; max?: number; lessLabel: string; moreLabel: string }) {
  const id = useId();
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const round = 'grid h-12 w-12 shrink-0 place-items-center rounded-full border-2 border-border bg-card text-primary disabled:opacity-40';
  return (
    <div className="flex items-center gap-2">
      <button type="button" className={round} aria-label={lessLabel} disabled={value <= min} onClick={() => onChange(clamp(value - 1))}><Minus className="h-6 w-6" aria-hidden /></button>
      <div className="flex min-w-0 flex-1 items-baseline justify-center gap-1.5">
        <input id={id} aria-label={label} type="number" inputMode="numeric" min={min} max={max} value={value || ''} placeholder="–"
          onChange={(e) => { const v = parseInt(e.target.value, 10); onChange(Number.isFinite(v) && v > 0 ? Math.min(max, v) : 0); }}
          className="w-[3.2ch] bg-transparent text-center text-[26px] font-bold leading-none text-foreground outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-ring [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" style={{ fontVariantNumeric: 'tabular-nums' }} />
        <label htmlFor={id} className="lf-cap font-semibold text-muted-foreground">{unit}</label>
      </div>
      <button type="button" className={round} aria-label={moreLabel} disabled={value >= max} onClick={() => onChange(clamp(value + 1))}><Plus className="h-6 w-6" aria-hidden /></button>
    </div>
  );
}

/** Something the app worked out from the answers. */
export const Result = ({ children }: { children: ReactNode }) => <p aria-live="polite" className="lf-cap mt-2 rounded-2xl bg-primary/10 px-3.5 py-2.5 font-semibold text-foreground">{children}</p>;

/** The one way this crop is grown: told, not asked. */
export const OnlyWay = ({ children }: { children: ReactNode }) => (
  <p className="flex items-center gap-2.5 rounded-[var(--lf-r)] border border-border bg-card px-3.5 py-2.5 lf-lab text-foreground"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="h-4 w-4" aria-hidden /></span><span className="min-w-0" style={{ overflowWrap: 'anywhere' }}>{children}</span></p>
);
