/**
 * Farm Analytics charts. Pictures of the data the analytics API already sends:
 * land area by crop, satellite greenness readings over time, and schedule tasks
 * by state and by week. Only counting, summing and sorting happen here — no
 * agronomic judgement. Colours are theme chart tokens; words come from i18n.
 */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { PieChart, Pie, Cell, ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, ReferenceArea, BarChart, Bar, LabelList } from 'recharts';
import { Leaf, CalendarClock, ArrowUpRight, ArrowDownRight, ArrowRight, Satellite } from 'lucide-react';
import { useCropNames } from '@/hooks/useCropNames';
import { CropImage } from '@/components/crops/CropImage';
import { cn } from '@/lib/utils';
import type { LandAnalytics, TaskRow } from '@/lib/analytics/reportEngine';
import { formatNumber, latnLocale } from '@/lib/analytics/formulas';
import { SectionCard } from './AnalyticsSections';

/** Theme chart colours, one per land or crop, repeated when there are more than five. */
const PALETTE = ['--chart-4', '--chart-1', '--chart-5', '--chart-3', '--chart-2'].map((v) => `hsl(var(${v}))`);
const FALLOW = 'hsl(var(--muted-foreground) / 0.3)';
const colourAt = (i: number) => PALETTE[i % PALETTE.length];
const tabular = { fontVariantNumeric: 'tabular-nums' } as const;

// ─── 1. The farm in one picture: area by crop ─────────────────────────────
export function FarmMixCard({ perLand }: { perLand: LandAnalytics[] }) {
  const { t, i18n } = useTranslation();
  const cropNameOf = useCropNames();
  const locale = latnLocale(i18n.language);

  const slices = useMemo(() => {
    const byCrop = new Map<string, { key: string; name: string; cropId: string | null; acres: number; lands: number; fallow: boolean }>();
    for (const a of perLand) {
      const fallow = !a.land.active_schedule_id || !a.land.current_crop;
      const key = fallow ? '__fallow' : (a.land.current_crop_id ?? a.land.current_crop ?? '');
      const row = byCrop.get(key) ?? {
        key, fallow, cropId: fallow ? null : a.land.current_crop_id ?? null, acres: 0, lands: 0,
        name: fallow ? t('analytics.no_crop_short', 'fallow') : cropNameOf(a.land.current_crop, a.land.current_crop_id),
      };
      row.acres += a.land.area_acres ?? 0;
      row.lands += 1;
      byCrop.set(key, row);
    }
    // crops by area, fallow last
    return [...byCrop.values()].sort((x, y) => Number(x.fallow) - Number(y.fallow) || y.acres - x.acres);
  }, [perLand, cropNameOf, t]);

  const total = slices.reduce((s, x) => s + x.acres, 0);
  if (perLand.length === 0 || total <= 0) return null;
  let cropIndex = 0;
  const coloured = slices.map((s) => ({ ...s, fill: s.fallow ? FALLOW : colourAt(cropIndex++) }));
  const sown = slices.filter((s) => !s.fallow).reduce((s, x) => s + x.acres, 0);

  return (
    <section className="rounded-[var(--lf-r)] border border-border bg-card p-4">
      <h2 className="lf-lab text-foreground">{t('analytics.charts.farm_mix', 'Your farm today')}</h2>
      <p className="lf-cap text-muted-foreground" style={tabular}>
        {t('analytics.charts.sown_of_total', '{{sown}} of {{total}} acres under crop', { sown: formatNumber(sown, 1, locale), total: formatNumber(total, 1, locale) })}
      </p>
      <div className="mt-3 flex items-center gap-4">
        <div className="relative h-32 w-32 shrink-0" role="img" aria-label={t('analytics.charts.farm_mix', 'Your farm today')}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={coloured} dataKey="acres" nameKey="name" innerRadius="64%" outerRadius="100%" paddingAngle={coloured.length > 1 ? 2 : 0} stroke="none" isAnimationActive={false}>
                {coloured.map((s) => <Cell key={s.key} fill={s.fill} />)}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
            <div>
              <p className="lf-head leading-none text-foreground" style={tabular}>{formatNumber(total, 1, locale)}</p>
              <p className="lf-cap text-muted-foreground">{t('analytics.units.acre', 'ac')}</p>
            </div>
          </div>
        </div>
        <ul className="min-w-0 flex-1 space-y-2">
          {coloured.map((s) => (
            <li key={s.key} className="flex items-center gap-2">
              <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ background: s.fill }} />
              {s.cropId
                ? <CropImage thumbOnly cropId={s.cropId} cropName={s.name} className="h-7 w-7 shrink-0 rounded-full border border-border text-sm" />
                : null}
              <span className="lf-cap min-w-0 flex-1 truncate font-semibold text-foreground">{s.name}</span>
              <span className="lf-cap shrink-0 text-muted-foreground" style={tabular}>{formatNumber(s.acres, 1, locale)} {t('analytics.units.acre', 'ac')}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ─── 2. Crop greenness from the satellite, over time ──────────────────────
type Direction = 'up' | 'down' | 'same';
const directionOf = (points: { value: number }[]): Direction | null => {
  if (points.length < 2) return null;
  const last = Math.round(points[points.length - 1].value * 100);
  const prev = Math.round(points[points.length - 2].value * 100);
  return last > prev ? 'up' : last < prev ? 'down' : 'same';
};

export function GreennessCard({ perLand, single = false }: { perLand: LandAnalytics[]; single?: boolean }) {
  const { t, i18n } = useTranslation();
  const cropNameOf = useCropNames();
  const locale = latnLocale(i18n.language);
  const shortDate = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short' });

  const series = perLand.filter((a) => a.ndviTrend.length > 0).map((a, i) => ({ a, colour: colourAt(i), dir: directionOf(a.ndviTrend) }));
  const rows = useMemo(() => {
    const byDate = new Map<string, Record<string, number | string>>();
    for (const { a } of series) {
      for (const p of a.ndviTrend) {
        const row = byDate.get(p.date) ?? { date: p.date };
        row[a.land.id] = Number(p.value.toFixed(3));
        byDate.set(p.date, row);
      }
    }
    return [...byDate.values()].sort((x, y) => String(x.date).localeCompare(String(y.date)));
  }, [series]);

  const band = single ? perLand[0]?.farmState?.canopy : null;
  const hasBand = band?.expected_min != null && band?.expected_max != null;
  // fit the scale to the readings (and the normal band) so changes are visible, never beyond 0–1
  const values = series.flatMap(({ a }) => a.ndviTrend.map((p) => p.value)).concat(hasBand ? [band!.expected_min!, band!.expected_max!] : []);
  const domain: [number, number] = values.length
    ? [Math.max(0, Math.floor(Math.min(...values) * 10) / 10 - 0.1), Math.min(1, Math.ceil(Math.max(...values) * 10) / 10 + 0.1)]
    : [0, 1];
  const dirWord: Record<Direction, string> = {
    up: t('analytics.charts.rising', 'rising'), down: t('analytics.charts.falling', 'falling'), same: t('analytics.charts.steady', 'steady'),
  };
  const DirIcon = { up: ArrowUpRight, down: ArrowDownRight, same: ArrowRight };

  return (
    <SectionCard icon={<Satellite className="h-5 w-5" aria-hidden />}
      title={t('analytics.charts.greenness', 'Crop greenness from the satellite')}
      subtitle={t('analytics.charts.greenness_hint', 'Higher line means a greener, thicker crop')}>
      {rows.length < 2 ? (
        <p className="lf-cap text-muted-foreground">{t('analytics.charts.greenness_empty', 'Not enough clear satellite pictures in this period yet. Try a longer period.')}</p>
      ) : (
        <>
          <div className="h-44 w-full" role="img" aria-label={t('analytics.charts.greenness', 'Crop greenness from the satellite')}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rows} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
                {hasBand && <ReferenceArea y1={band!.expected_min!} y2={band!.expected_max!} fill="hsl(var(--primary))" fillOpacity={0.08} stroke="none" />}
                <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} minTickGap={24} />
                <YAxis domain={domain} hide />
                <Tooltip
                  labelFormatter={(d) => shortDate(String(d))}
                  formatter={(v: number, id: string) => [formatNumber(v, 2, locale), perLand.find((a) => a.land.id === id)?.land.name ?? '']}
                  contentStyle={{ borderRadius: 12, border: '1px solid hsl(var(--border))', background: 'hsl(var(--card))', fontSize: 12 }} />
                {series.map(({ a, colour }) => (
                  <Line key={a.land.id} dataKey={a.land.id} stroke={colour} strokeWidth={2.5} dot={{ r: 2.5, fill: colour, strokeWidth: 0 }}
                    connectNulls type="monotone" isAnimationActive={false} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          {hasBand && (
            <p className="lf-cap flex items-center gap-1.5 text-muted-foreground">
              <span aria-hidden className="h-3 w-5 shrink-0 rounded bg-primary/15" />{t('analytics.charts.expected_band', 'Shaded: normal for this crop stage')}
            </p>
          )}
          <ul className="space-y-1.5">
            {series.map(({ a, colour, dir }) => {
              const Icon = dir ? DirIcon[dir] : null;
              return (
                <li key={a.land.id} className="flex items-center gap-2">
                  <span aria-hidden className="h-1 w-5 shrink-0 rounded-full" style={{ background: colour }} />
                  <span className="lf-cap min-w-0 flex-1 truncate text-foreground">
                    <span className="font-semibold">{a.land.name}</span>
                    {a.land.current_crop ? <span className="text-muted-foreground"> · {cropNameOf(a.land.current_crop, a.land.current_crop_id)}</span> : null}
                  </span>
                  {dir && Icon && (
                    <span className={cn('lf-cap inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 font-semibold',
                      dir === 'down' ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary')}>
                      <Icon size={14} aria-hidden />{dirWord[dir]}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </SectionCard>
  );
}

/** A small greenness line for a land card. */
export function GreennessSpark({ points }: { points: { date: string; value: number }[] }) {
  if (points.length < 2) return null;
  return (
    <div className="h-10 w-full" aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 4, right: 2, bottom: 4, left: 2 }}>
          <YAxis domain={[0, 1]} hide />
          <Line dataKey="value" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} type="monotone" isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─── 3. Work: done, late, still to do, and what is coming week by week ────
/** Done / late / still to do as one bar. */
export function WorkBar({ done, late, pending }: { done: number; late: number; pending: number }) {
  const total = done + late + pending;
  if (total === 0) return null;
  const w = (n: number) => `${(n / total) * 100}%`;
  return (
    <span className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
      {done > 0 && <span className="h-full bg-primary" style={{ width: w(done) }} />}
      {late > 0 && <span className="h-full bg-destructive" style={{ width: w(late) }} />}
      {pending > 0 && <span className="h-full bg-muted-foreground/25" style={{ width: w(pending) }} />}
    </span>
  );
}

const startOfWeek = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const WEEKS_AHEAD = 4;

export function WorkCard({ perLand, tasks }: { perLand: LandAnalytics[]; tasks: TaskRow[] }) {
  const { t, i18n } = useTranslation();
  const locale = latnLocale(i18n.language);
  const withTasks = perLand.filter((a) => a.tasks.total > 0);
  const sum = withTasks.reduce((s, a) => ({ done: s.done + a.tasks.completed, late: s.late + a.tasks.delayed, pending: s.pending + a.tasks.pending }), { done: 0, late: 0, pending: 0 });

  const weeks = useMemo(() => {
    const schedules = new Set(perLand.map((a) => a.land.active_schedule_id).filter(Boolean));
    const first = startOfWeek(new Date());
    const out = Array.from({ length: WEEKS_AHEAD }, (_, i) => {
      const start = new Date(first); start.setDate(first.getDate() + i * 7);
      return { start: isoDay(start), label: start.toLocaleDateString(locale, { day: 'numeric', month: 'short' }), count: 0 };
    });
    const end = new Date(first); end.setDate(first.getDate() + WEEKS_AHEAD * 7);
    for (const task of tasks) {
      if (!schedules.has(task.schedule_id) || !task.task_date || task.status === 'completed') continue;
      if (['cancelled', 'canceled', 'skipped', 'superseded'].includes(task.status ?? '')) continue;
      const day = task.task_date.slice(0, 10);
      if (day < out[0].start || day >= isoDay(end)) continue;
      const i = Math.floor((new Date(`${day}T12:00:00`).getTime() - first.getTime()) / (7 * 86400000));
      if (out[i]) out[i].count += 1;
    }
    out[0].label = t('analytics.charts.this_week', 'This week');
    return out;
  }, [perLand, tasks, locale, t]);
  const upcoming = weeks.reduce((s, w) => s + w.count, 0);

  if (withTasks.length === 0) return null;
  const total = sum.done + sum.late + sum.pending;

  return (
    <SectionCard icon={<CalendarClock className="h-5 w-5" aria-hidden />}
      title={t('analytics.charts.work', 'Farm work')}
      subtitle={t('analytics.charts.work_done_of', '{{done}} of {{total}} done', { done: sum.done, total })}>
      <div className="space-y-1.5">
        <WorkBar {...sum} />
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          {([['done', sum.done, 'bg-primary', t('analytics.charts.done', 'Done')], ['late', sum.late, 'bg-destructive', t('analytics.delayed', 'Delayed')], ['pending', sum.pending, 'bg-muted-foreground/25', t('analytics.charts.to_do', 'To do')]] as const)
            .map(([k, n, dot, label]) => (
              <span key={k} className="lf-cap inline-flex items-center gap-1.5 text-muted-foreground" style={tabular}>
                <span aria-hidden className={cn('h-2.5 w-2.5 rounded-full', dot)} />{label} <span className={cn('font-bold', k === 'late' && n > 0 ? 'text-destructive' : 'text-foreground')}>{n}</span>
              </span>
            ))}
        </div>
      </div>

      {withTasks.length > 1 && (
        <ul className="space-y-2.5 border-t border-border pt-3">
          {withTasks.map((a) => (
            <li key={a.land.id} className="space-y-1">
              <p className="lf-cap flex justify-between gap-2">
                <span className="min-w-0 truncate font-semibold text-foreground">{a.land.name}</span>
                <span className="shrink-0 text-muted-foreground" style={tabular}>{a.tasks.completed}/{a.tasks.total}</span>
              </p>
              <WorkBar done={a.tasks.completed} late={a.tasks.delayed} pending={a.tasks.pending} />
            </li>
          ))}
        </ul>
      )}

      <div className="border-t border-border pt-3">
        <p className="lf-cap font-semibold text-foreground">{t('analytics.charts.coming_weeks', 'Work in the coming weeks')}</p>
        {upcoming === 0 ? (
          <p className="lf-cap text-muted-foreground">{t('analytics.charts.nothing_coming', 'No work planned in the next four weeks.')}</p>
        ) : (
          <div className="h-36 w-full" role="img" aria-label={t('analytics.charts.coming_weeks', 'Work in the coming weeks')}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeks} margin={{ top: 18, right: 0, bottom: 0, left: 0 }}>
                <XAxis dataKey="label" interval={0} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} />
                <YAxis hide allowDecimals={false} />
                <Bar dataKey="count" radius={[8, 8, 8, 8]} isAnimationActive={false}>
                  {weeks.map((w, i) => <Cell key={w.start} fill={i === 0 ? 'hsl(var(--primary))' : 'hsl(var(--primary) / 0.45)'} />)}
                  <LabelList dataKey="count" position="top" style={{ fontSize: 12, fontWeight: 700, fill: 'hsl(var(--foreground))' }} formatter={(v: number) => (v > 0 ? v : '')} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </SectionCard>
  );
}

/** One line for the money part when the yield engine has nothing yet, instead of empty tiles. */
export function EstimateNotReady() {
  const { t } = useTranslation();
  return (
    <div className="flex items-start gap-3 rounded-[var(--lf-r)] border border-dashed border-border bg-card p-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"><Leaf className="h-5 w-5" aria-hidden /></span>
      <div className="min-w-0">
        <p className="lf-lab text-foreground">{t('analytics.charts.estimate_title', 'Harvest and income estimate')}</p>
        <p className="lf-cap text-muted-foreground">{t('analytics.economics.not_ready')}</p>
      </div>
    </div>
  );
}
