import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CloudOff, Footprints, Leaf, PauseCircle, Satellite, Sprout, TrendingDown, TriangleAlert, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatSkyDay, stageKey, type FieldSky, type Quarter } from '@/hooks/useFieldSky';
import { cannotJudge, waterVerdict, weakSide, type SkyVerdict } from '@/components/land/sky/skyVerdict';

/**
 * The cards under the picture on the satellite page. Each one is a drawing a farmer knows (soil, a bund between two
 * crops, the four sides of a field) and a few words. Every state comes from useFieldSky; nothing is worked out here.
 */
const CARD = 'rounded-[var(--lf-r)] border border-border bg-card';
const plant = (x: number, y: number, h: number, s = 1) => `M${x} ${y}q${-1 * s} ${-h * 0.6} ${-5 * s} ${-h}M${x} ${y}V${y - h * 1.15}M${x} ${y}q${1 * s} ${-h * 0.6} ${5 * s} ${-h * 0.9}`;

/* ---------- the verdict ---------- */
const LOOK: Record<SkyVerdict, { icon: LucideIcon; tone: string }> = {
  below: { icon: TriangleAlert, tone: 'bg-destructive text-destructive-foreground' }, behind: { icon: TriangleAlert, tone: 'bg-destructive text-destructive-foreground' },
  slower: { icon: TrendingDown, tone: 'bg-warning text-card' }, corner: { icon: Footprints, tone: 'bg-warning text-card' },
  above: { icon: Leaf, tone: 'bg-info text-info-foreground' }, ok: { icon: Sprout, tone: 'bg-success text-success-foreground' },
  paused: { icon: PauseCircle, tone: 'bg-muted-foreground text-card' }, too_small: { icon: Satellite, tone: 'bg-muted-foreground text-card' }, before_sowing: { icon: Satellite, tone: 'bg-muted-foreground text-card' },
  clouds: { icon: CloudOff, tone: 'bg-muted-foreground text-card' }, no_picture: { icon: Satellite, tone: 'bg-muted-foreground text-card' }, seen_only: { icon: Satellite, tone: 'bg-muted-foreground text-card' },
};

/** The words of the verdict, also used for reading aloud. */
export function useVerdictWords(sky: FieldSky, verdict: SkyVerdict): { title: string; sub: string | null } {
  const { t, i18n } = useTranslation();
  const side = weakSide(sky);
  const corner = side ? t(`sky.corner.${side.quarter}`) : '';
  const stage = sky.stage.stageName ? t(stageKey(sky.stage.stageName), sky.stage.stageName) : null;
  const day = sky.cropActive && sky.stage.das != null ? (stage ? t('sky.state.stage_line', { das: sky.stage.das, stage }) : t('living.scene.day', { day: sky.stage.das })) : null;
  const title = t(`sky.verdict.${verdict}`, { corner });
  if (verdict === 'corner') return { title, sub: t(side!.green ? (side!.moist ? 'sky.verdict.corner_both' : 'sky.verdict.corner_green') : 'sky.verdict.corner_moist') };
  if (verdict === 'below' || verdict === 'behind') return { title, sub: side ? t('sky.verdict.start_corner', { corner }) : t('sky.verdict.walk') };
  if (verdict === 'too_small') return { title, sub: t('sky.verdict.too_small_sub') };
  if (verdict === 'paused') return { title, sub: t(sky.latest ? 'sky.verdict.paused_sub' : 'sky.state.on_hold_detail') };
  if (verdict === 'clouds') return { title, sub: sky.radar ? t('sky.state.radar_note', { date: formatSkyDay(sky.radar.date, i18n.language, 'long') }) : null };
  if (verdict === 'seen_only' && sky.stage.state === 'no_sowing_date') return { title, sub: t('sky.state.need_sowing') };
  if (verdict === 'seen_only' && sky.stage.state === 'not_resolved') return { title, sub: t('sky.season.not_resolved') };
  return { title, sub: day };
}

export function VerdictRow({ verdict, title, sub }: { verdict: SkyVerdict; title: string; sub: string | null }) {
  const { icon: Icon, tone } = LOOK[verdict];
  return (
    <div className="flex items-center gap-3" data-guide="sky-verdict">
      <span className={cn('grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full', tone)}><Icon size={27} strokeWidth={2.3} aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className="lf-head block text-foreground" style={{ overflowWrap: 'anywhere' }}>{title}</span>
        {sub && <span className="lf-cap block text-muted-foreground">{sub}</span>}
      </span>
    </div>
  );
}

/* ---------- water ---------- */
export function useWaterWords(sky: FieldSky): { title: string; sub: string | null } {
  const { t } = useTranslation();
  const v = waterVerdict(sky);
  return { title: t(`sky.wet.${v}`), sub: v === 'dry_both' || v === 'leaves_drier' || v === 'not_worked_out' ? t(`sky.wet.${v}_sub`) : null };
}

export function WaterRow({ sky }: { sky: FieldSky }) {
  const { t, i18n } = useTranslation();
  const v = waterVerdict(sky);
  const words = useWaterWords(sky);
  // the scale is the soil-water balance: with no answer from it, no step is marked, whatever the leaves show
  const at = v === 'dry' || v === 'dry_both' ? 0 : v === 'standing' ? 2 : sky.water.irrigationNeeded === false ? 1 : -1;
  const steps = [{ key: 'dry', bar: 'bg-warning' }, { key: 'ok', bar: 'bg-success' }, { key: 'moist', bar: 'bg-info' }];
  const waterTop = [62, 44, 6][at] ?? 72;
  const as = sky.water.asOf && at >= 0 ? t('sky.wet.as_of', { date: formatSkyDay(sky.water.asOf.slice(0, 10), i18n.language, 'long') }) : null;
  return (
    <section data-guide="sky-water" className={cn('flex items-center gap-3 rounded-[var(--lf-r)] border p-3', at === 0 ? 'border-warning/45 bg-warning/10' : v === 'leaves_drier' ? 'border-warning/45 bg-card' : 'border-border bg-card')}>
      <svg viewBox="0 0 92 76" className="h-[76px] w-[92px] shrink-0 rounded-2xl" aria-hidden>
        <rect width="92" height="76" fill="hsl(var(--tertiary, var(--secondary)) / 0.45)" /><rect y="34" width="92" height="42" fill="hsl(var(--tertiary, var(--secondary)) / 0.55)" />
        {at >= 0 && <rect y={waterTop} width="92" height={76 - waterTop} fill="hsl(var(--info) / 0.72)" />}
        {at === 0 && <g fill="none" stroke="hsl(var(--foreground) / 0.62)" strokeWidth="2.2" strokeLinejoin="round"><path d="M14 0l-4 9 5 8-6 10 4 9M38 0l-4 9 5 8-6 10 4 9M62 0l-4 9 5 8-6 10 4 9M84 0l-4 9 5 8-6 10 4 9" /></g>}
        <g fill="none" stroke="hsl(var(--card) / 0.85)" strokeWidth="1.6" strokeLinecap="round"><path d="M26 0q-3 14-9 22M26 0q1 18 0 30M26 0q4 12 9 19M50 0q-3 14-9 22M50 0q1 18 0 30M50 0q4 12 9 19M73 0q-3 14-9 22M73 0q1 18 0 30M73 0q4 12 9 19" /></g>
      </svg>
      <div className="min-w-0 flex-1">
        <p className="lf-lab font-bold text-foreground" style={{ overflowWrap: 'anywhere' }}>{words.title}</p>
        {at >= 0 && <>
          <div className="mt-2 grid grid-cols-3 gap-1.5" aria-hidden>{steps.map((s, i) => <span key={s.key} className={cn('h-2.5 rounded-full', s.bar, i === at ? 'outline outline-2 outline-offset-2 outline-foreground' : 'opacity-30')} />)}</div>
          <div className="mt-1 grid grid-cols-3 lf-cap text-muted-foreground">{steps.map((s, i) => <span key={s.key} className={cn(i === 1 && 'text-center', i === 2 && 'text-end', i === at && 'font-bold text-foreground')}>{t(`sky.legend.${s.key}`)}</span>)}</div>
        </>}
        {words.sub && <p className="lf-cap text-foreground">{words.sub}</p>}
        {as && <p className="lf-cap text-muted-foreground">{as}</p>}
      </div>
    </section>
  );
}

/* ---------- my crop beside the neighbours' ---------- */
const HEIGHTS: Record<FieldSky['neighbours']['state'], [number, number]> = { with: [0.78, 0.78], behind: [0.58, 0.86], well_behind: [0.34, 0.92], ahead: [0.92, 0.58], unknown: [0.7, 0.7] };

export function NeighbourTile({ sky, wide }: { sky: FieldSky; wide?: boolean }) {
  const { t } = useTranslation();
  const state = sky.neighbours.state;
  const [mine, around] = HEIGHTS[state];
  const rows = Array.from({ length: 8 }, (_, j) => { const f = (j / 7) ** 1.4; return { y: 52 + f * 88, s: 0.45 + f * 1.25, edge: 7 + f * 20, step: 9 + f * 11 }; });
  const side = (dir: 1 | -1, tall: number) => rows.map((r, j) => (
    <path key={j} strokeWidth={0.9 + r.s} d={Array.from({ length: 9 }, (_, k) => { const x = 90 + dir * (r.edge + k * r.step + (j % 2) * r.step * 0.45); return x > -8 && x < 188 ? plant(x, r.y, 27 * tall * r.s, r.s) : ''; }).join('')} />
  ));
  const scene = (
    <svg viewBox="0 0 180 140" preserveAspectRatio="xMidYMid slice" className={cn('block', wide ? 'h-full min-h-[92px] w-[128px] shrink-0' : 'h-[132px] w-full')} aria-hidden>
      <rect width="180" height="140" fill="hsl(var(--info) / 0.2)" />
      <path d="M0 50Q32 24 72 42T135 36T180 44V56H0z" fill="hsl(var(--primary) / 0.28)" />
      <rect y="50" width="180" height="90" fill="hsl(var(--tertiary, var(--secondary)) / 0.5)" />
      <path d="M87 50L66 140H114L93 50z" fill="hsl(var(--tertiary, var(--secondary)))" /><path d="M89 50L80 140H100L91 50z" fill="hsl(var(--card) / 0.45)" />
      <g fill="none" strokeLinecap="round" stroke="hsl(var(--primary))">{side(-1, mine)}</g>
      <g fill="none" strokeLinecap="round" stroke={state === 'unknown' ? 'hsl(var(--foreground) / 0.25)' : 'hsl(var(--primary) / 0.72)'}>{side(1, around)}</g>
      {/* the farmer on the bund between the two */}
      <g transform="translate(90 118) scale(0.72)">
        <ellipse cx="0" cy="1" rx="15" ry="4" fill="hsl(var(--foreground) / 0.3)" />
        <path d="M-6 0L-5 -30H5L6 0H1.5L0 -20L-1.5 0zM-10 -56Q0 -63 10 -56L8 -27H-8z" fill="#fff" /><path d="M-10 -55L-14 -34M10 -55L17 -40" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
        <g fill="hsl(var(--foreground) / 0.72)"><circle cx="-14" cy="-32" r="2.8" /><circle cx="18" cy="-39" r="2.8" /><circle cx="0" cy="-67" r="7" /></g>
        <path d="M-9 -69Q-9 -80 1 -79Q11 -78 9 -68Q0 -73 -9 -69z" fill="hsl(var(--warning))" />
      </g>
    </svg>
  );
  const words = <div className={cn('min-w-0 p-3', wide && 'self-center')}><p className="lf-cap text-muted-foreground">{t('sky.beside.title')}</p><p className="lf-lab font-bold text-foreground" style={{ overflowWrap: 'anywhere' }}>{t(`sky.beside.${state}`)}</p></div>;
  return <section className={cn(CARD, 'min-w-0 overflow-hidden', wide && 'flex items-stretch')}>{scene}{words}</section>;
}

/* ---------- the four sides ---------- */
const sidesOf = (sky: FieldSky) => ({
  weak: weakSide(sky)?.quarter ?? null,
  known: sky.zone.quarters != null && !cannotJudge(sky) && sky.stage.state !== 'before_sowing',
});

/**
 * The field in four parts, north on top: a tick, a mark on the weak side, or a dash while the sides are not known.
 * `small` is the drawing for a narrow tile: no compass letters (they would be too small to read), and `say` lets the
 * tile keep the four parts in step with its words: the whole field behind, or nothing to say.
 */
export function SidesDrawing({ sky, className, small, say = 'sides' }: { sky: FieldSky; className?: string; small?: boolean; say?: 'sides' | 'whole' | 'nothing' }) {
  const { t } = useTranslation();
  const sides = sidesOf(sky);
  const weak = sides.weak, known = say === 'whole' || (say === 'sides' && sides.known);
  const at: Record<Quarter, [number, number]> = { NW: [22, 16], NE: [76, 16], SW: [22, 70], SE: [76, 70] };
  const letter = (key: string, x: number, y: number) => <text x={x} y={y} textAnchor="middle" className="fill-foreground text-[13px] font-bold">{t(`sky.map.${key}`)}</text>;
  return (
      <svg viewBox={small ? '20 14 108 108' : '0 0 148 136'} className={className} aria-hidden>
        {(Object.keys(at) as Quarter[]).map((q) => { const [x, y] = at[q]; const bad = say === 'whole' || q === weak; return (
          <g key={q} fill="none" strokeLinecap="round" strokeLinejoin="round">
            <rect x={x} y={y} width="50" height="50" rx="12" fill={!known ? 'hsl(var(--muted))' : bad ? 'hsl(var(--warning))' : 'hsl(var(--success))'} />
            {known && !bad && <path d={`M${x + 16} ${y + 26}l6 6 12-14`} stroke="hsl(var(--success-foreground))" strokeWidth="4" />}
            {known && bad && <path d={`M${x + 25} ${y + 13}v14M${x + 25} ${y + 37}v.1`} stroke="hsl(var(--card))" strokeWidth="5.5" />}
            {!known && <path d={`M${x + 18} ${y + 25}h14`} stroke="hsl(var(--muted-foreground))" strokeWidth="4" />}
          </g>); })}
        {!small && <>{letter('n', 74, 12)}{letter('s', 74, 134)}{letter('w', 9, 73)}{letter('e', 139, 73)}</>}
      </svg>
  );
}

export function SidesTile({ sky }: { sky: FieldSky }) {
  const { t } = useTranslation();
  const { weak, known } = sidesOf(sky);
  return (
    <section className={cn(CARD, 'min-w-0 p-3')}>
      <SidesDrawing sky={sky} className="mx-auto block h-[116px] w-full" />
      <p className="mt-2 lf-cap text-muted-foreground">{t('sky.sides.title')}</p>
      <p className="lf-lab font-bold text-foreground" style={{ overflowWrap: 'anywhere' }}>{t(!known ? 'sky.sides.unknown' : weak ? 'sky.sides.one_weak' : 'sky.sides.same')}</p>
    </section>
  );
}

/* ---------- how sure ---------- */
export function SureBars({ level, big }: { level: number; big?: boolean }) {
  return (
    <span className={cn('inline-flex shrink-0 items-end', big ? 'gap-1.5' : 'gap-[3px]')} aria-hidden>
      {[1, 2, 3, 4].map((i) => <i key={i} className={cn('rounded-[3px]', big ? 'w-3.5' : 'w-[7px]', i <= level ? 'bg-success' : 'bg-border')} style={{ height: (big ? 10 : 6) * (0.8 + i * 0.62) }} />)}
    </span>
  );
}

/** The weak side was seen on one pass or on two in a row: the pipeline's own "watch" and "check". */
export function SideSureTile({ repeated }: { repeated: boolean }) {
  const { t } = useTranslation();
  return (
    <section className={cn(CARD, 'flex min-w-0 flex-col justify-between gap-3 p-3')}>
      <SureBars level={repeated ? 4 : 2} big />
      <div>
        <p className="lf-cap text-muted-foreground">{t('sky.sure.title')}</p>
        <p className="lf-lab font-bold text-foreground">{t(repeated ? 'sky.sure.twice' : 'sky.sure.once')}</p>
        <p className="lf-cap text-muted-foreground">{t(repeated ? 'sky.sure.twice_sub' : 'sky.sure.once_sub')}</p>
      </div>
    </section>
  );
}

/* ---------- the satellite's visits ---------- */
const SURE: Record<string, number> = { high: 4, medium: 3, low: 2 };
export function VisitsCard({ sky, action }: { sky: FieldSky; action?: ReactNode }) {
  const { t, i18n } = useTranslation();
  const grade = String(sky.sky.evidence ?? '').toLowerCase();
  const key = grade in SURE ? grade : 'weak';
  const visits = [...sky.visits].reverse();
  if (!visits.length) return null;
  const ms = (d: string) => new Date(d.slice(0, 10)).getTime();
  const first = ms(visits[0].date), span = Math.max(1, ms(visits[visits.length - 1].date) - first);
  const x = (d: string) => 6 + ((ms(d) - first) / span) * 88;
  const newestClear = sky.visits.find((v) => v.kind === 'clear');
  return (
    <section className={cn(CARD, 'p-3')} aria-label={t('sky.sky.visits')}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="lf-lab font-bold text-foreground">{t('sky.sky.visits')}</p>
        {sky.latest && <span className="inline-flex items-center gap-1.5 lf-cap font-bold text-foreground"><SureBars level={SURE[grade] ?? 1} />{t(`sky.sure.${key}`)}</span>}
      </div>
      <div className="relative mt-1 h-[62px]" aria-hidden>
        <span className="absolute inset-x-0 top-[40px] h-1 rounded-full bg-border" />
        {visits.map((v) => v.kind === 'clear'
          ? <span key={v.date + v.kind} className={cn('absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-primary bg-accent', v === newestClear ? 'h-7 w-7 ring-4 ring-primary/20' : 'h-[18px] w-[18px]')} style={{ left: `${x(v.date)}%`, top: 42 }} />
          : <svg key={v.date + v.kind} viewBox="-10 -8 20 16" className="absolute h-4 w-5 -translate-x-1/2 text-info" style={{ left: `${x(v.date)}%`, top: 6 }}><g fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle r="2" fill="currentColor" /><path d="M-6 -5a8 8 0 0 0 0 10M6 -5a8 8 0 0 1 0 10" /></g></svg>)}
      </div>
      <div className="flex items-center justify-between gap-2 lf-cap text-muted-foreground">
        <span className="whitespace-nowrap">{formatSkyDay(visits[0].date, i18n.language)}</span>
        <span className="flex min-w-0 flex-wrap items-center justify-center gap-x-3">
          <span className="inline-flex items-center gap-1"><i className="h-3 w-3 rounded-full border-2 border-primary bg-accent" />{t('sky.sky.visit_clear')}</span>
          <span className="inline-flex items-center gap-1 text-info"><svg viewBox="-10 -8 20 16" className="h-3.5 w-4" aria-hidden><g fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle r="2" fill="currentColor" /><path d="M-6 -5a8 8 0 0 0 0 10M6 -5a8 8 0 0 1 0 10" /></g></svg>{t('sky.sky.visit_radar')}</span>
        </span>
        <span className="whitespace-nowrap font-bold text-foreground">{formatSkyDay(visits[visits.length - 1].date, i18n.language)}</span>
      </div>
      {action}
    </section>
  );
}
