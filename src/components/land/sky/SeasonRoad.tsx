import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { formatSkyDay, stageKey, type FieldSky } from '@/hooks/useFieldSky';
import { buildSeasonRoad } from '@/lib/seasonRoad';
import { isTooSmall } from '@/components/land/sky/skyVerdict';

const W = 340, H = 150, TOP = 14, GROUND = 138;
type P = [number, number];
const curve = (p: P[]) => p.slice(1).reduce((d, [x, y], i) => { const [a, b] = p[i], m = (a + x) / 2; return `${d}C${m.toFixed(1)} ${b.toFixed(1)} ${m.toFixed(1)} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`; }, `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`);
/** a cloudy stretch longer than this stays a gap in the line, so it never looks as if the field was seen */
const GAP_DAYS = 20;

/**
 * The season as a road. The green band is how green each stage should be (the crop's own table), the line is this field
 * since sowing, and the small plants stand where the stages start. Without bands in the table only the field's own line
 * is drawn; without a crop, the plant cover the satellite saw on its last clear days.
 */
export function SeasonRoad({ sky }: { sky: FieldSky }) {
  const { t, i18n } = useTranslation();
  const st = sky.stage;
  const data = useMemo(() => buildSeasonRoad({ lane: st.ladder, index: st.index, next: st.next, startDate: st.sowingDate, transplantAfter: st.transplantAfter, history: sky.history, today: new Date().toISOString().slice(0, 10) }), [st, sky.history]);
  const cover = useMemo(() => {
    if (data) return null;
    const last = [...sky.history].slice(0, 8).reverse();
    if (last.length < 2) return null;
    const ms = (d: string) => new Date(d.slice(0, 10)).getTime(), from = ms(last[0].date);
    return last.map((h) => ({ day: (ms(h.date) - from) / 86400000, date: h.date, ndvi: h.ndvi }));
  }, [data, sky.history]);

  const seen = data?.seen ?? cover ?? [];
  if (!seen.length && !data?.road.length) return null;
  const endDay = data?.endDay ?? Math.max(1, seen[seen.length - 1].day);
  const top = Math.max(0.6, ...seen.map((s) => s.ndvi), ...(data?.road ?? []).map((p) => p.max));
  const X = (d: number) => 14 + (Math.min(d, endDay) / endDay) * (W - 28);
  const Y = (v: number) => GROUND - 6 - (Math.max(0, v) / top) * (GROUND - 6 - TOP);

  const road = data?.road ?? [];
  const up = road.map((p): P => [X(p.day), Y(p.max)]), down = road.map((p): P => [X(p.day), Y(p.min)]).reverse();
  const runs = seen.reduce<Array<typeof seen>>((all, s, i) => { if (i && s.day - seen[i - 1].day <= GAP_DAYS) all[all.length - 1].push(s); else all.push([s]); return all; }, []);
  const last = seen[seen.length - 1] ?? null;
  const dots = seen.length <= 12;
  const faint = isTooSmall(sky);

  // two rows may start on the same day; one plant is enough, and never so many that they touch
  const plants = (data?.stages ?? []).filter((s, i, a) => i === 0 || X(s.day) - X(a[i - 1].day) > 16).slice(0, 12);
  const compared = !faint && road.length > 0 && ['above', 'within', 'below'].includes(st.state);
  const title = t(!data ? 'sky.road.cover' : compared ? `sky.road.${st.state}` : road.length ? 'sky.road.plain' : 'sky.road.own');
  const reference = st.index != null ? st.ladder[st.index]?.dasReference ?? null : null;
  const startKey = reference === 'planting' ? 'planting' : reference === 'ratoon_initiation' ? 'ratoon_initiation' : reference === 'transplanting' && st.transplantAfter == null ? 'transplanting' : 'sowing';
  const todayX = data ? (X(data.today) / W) * 100 : 100;
  const next = data && st.next?.name && st.next.id !== st.ladder[st.index ?? -1]?.id ? t(stageKey(st.next.name), st.next.name) : null;
  // the road's name goes on its widest open part, right of today
  const nameAt = road.length ? road[road.length - 1] : null;

  return (
    <section className="rounded-[var(--lf-r)] border border-border bg-card p-3" data-guide="sky-road">
      <p className="lf-lab font-bold text-foreground">{title}</p>
      <div className="relative mt-1">
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={title}>
          {road.length > 0 && <>
            <path d={`${curve(up)}L${down[0][0].toFixed(1)} ${down[0][1].toFixed(1)}${curve(down).replace(/^M[^C]*/, '')}Z`} fill="hsl(var(--success) / 0.24)" />
            <path d={curve(road.map((p): P => [X(p.day), Y((p.min + p.max) / 2)]))} fill="none" stroke="hsl(var(--card))" strokeWidth="2.5" strokeDasharray="7 7" />
          </>}
          <path d={`M4 ${GROUND}H${W - 4}`} stroke="hsl(var(--tertiary, var(--secondary)))" strokeWidth="5" strokeLinecap="round" />
          {plants.map((p) => { const s = 0.36 + p.grown * 0.9; return (
            <g key={p.id} transform={`translate(${X(p.day)} ${GROUND - 1}) scale(${s})`} fill="none" stroke="hsl(var(--primary))" strokeWidth="2.8" strokeLinecap="round" opacity={p.past ? 1 : 0.35}>
              <path d="M0 0V-24M0 -6Q-9 -9 -11 -18M0 -9Q9 -12 11 -21M0 -14Q-6 -18 -7 -26" />
            </g>); })}
          {data && <path d={`M${X(data.today)} ${H}V${TOP + 24}`} stroke="hsl(var(--foreground))" strokeWidth="1.8" strokeDasharray="3 4" />}
          <g opacity={faint ? 0.45 : 1}>
            {runs.map((r) => r.length > 1 && <path key={r[0].date} d={curve(r.map((s): P => [X(s.day), Y(s.ndvi)]))} fill="none" stroke="hsl(var(--primary))" strokeWidth="4" strokeLinecap="round" />)}
            {seen.map((s) => (s === last || dots) && <circle key={s.date} cx={X(s.day)} cy={Y(s.ndvi)} r={s === last ? 8.5 : 4.5} fill={s === last ? 'hsl(var(--primary))' : 'hsl(var(--card))'} stroke={s === last ? 'hsl(var(--card))' : 'hsl(var(--primary))'} strokeWidth="3" />)}
          </g>
        </svg>
        <div className="relative h-6 lf-cap text-muted-foreground">
          <span className="absolute start-0">{data ? t(`sky.stage.${startKey}`) : formatSkyDay(seen[0].date, i18n.language)}</span>
          {data && todayX > 22 && <span className="absolute -translate-x-1/2 whitespace-nowrap font-bold text-foreground" style={{ left: `${Math.min(todayX, next ? 58 : 92)}%` }}>{t('sky.tab.today')}</span>}
          {!data && last && <span className="absolute end-0">{formatSkyDay(last.date, i18n.language)}</span>}
          {next && todayX <= 60 && <span className="absolute end-0 max-w-[46%] truncate">{t('living.land.next_stage', { stage: next })}</span>}
        </div>
      </div>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 lf-cap text-muted-foreground">
        {seen.length > 0 && <span className="inline-flex items-center gap-1.5"><i className="h-1 w-5 rounded-full bg-primary" />{t('sky.nb.mine')}</span>}
        {nameAt && <span className="inline-flex items-center gap-1.5"><i className="h-3 w-5 rounded bg-success/25" />{t('sky.road.wanted')}</span>}
      </div>
    </section>
  );
}
