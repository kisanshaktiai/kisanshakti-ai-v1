import { useEffect, useMemo, useRef, useState } from 'react';
import { useInView, useReducedMotion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Droplets, Flame, Play, Rotate3d } from 'lucide-react';
import { cn } from '@/lib/utils';
import { stageKey, type FieldSky, type StageStep } from '@/hooks/useFieldSky';
import '@/living/living.css';

/**
 * "How your crop should look now" — the crop of this land as a plant the farmer can turn with a finger.
 *
 * Same sources and the same rules as CropStageFigure (the flat figure on the land page); this is that
 * figure with depth:
 *   - stage, DAS, lane       the phenology engine's stage (lands.stage_uuid) and that crop's own lane in
 *                            crop_stage_master, as useFieldSky already reads them — never a calendar guess
 *   - size                   expected_height_cm of the stage reached; the cm scale beside the plant is drawn
 *                            only when the lane carries heights. A lane without heights is drawn by the
 *                            stage's place in the lane's own order (as StageGrowthTree does) and says so
 *   - leaves                 expected_leaf_count when the stage row has it
 *   - greenness              the stage's expected NDVI band relative to the lane's greenest stage
 *   - shape                  a plant FORM (how a kind of plant is built: one upright stem, a clump of
 *                            shoots, tall canes, a branching bush, leaves from the ground, a vine along
 *                            the ground, a tree on a trunk). The form is read from the crops row
 *                            (metadata.plant_form); a crop without one is drawn in the default form.
 *                            Forms are drawing instructions only; no crop is named in this file
 * It is a drawing of what the stage table expects, not the farmer's field. The note under it says so, and
 * the photo card below it is what turns the estimate into evidence.
 *
 * Built for old phones and for DESIGN.md: one small 2D canvas, no 3D library and nothing downloaded. The
 * plant never moves by itself. It is redrawn only while it is on screen and something changed — a finger
 * turning it, or the stage changing (it grows to the new stage, then stops) — never above 30 frames a
 * second, and with no growing motion when the phone asks for less motion. Colours are the theme tokens.
 */

/** How a kind of plant is built. Shares are of the plant's height; angles in radians. Illustration only. */
interface PlantForm {
  /** shoots rising from the base when fully grown */
  shoots: number;
  /** how far the outer shoots lean outward */
  splay: number;
  /** share of a grown shoot that is bare stem (cane) below the leaves */
  bareStem: number;
  /** leaf length as a share of plant height */
  leafLength: number;
  /** how strongly a leaf bends down along its length */
  droop: number;
  /** leaves on a shoot when the stage row gives no leaf count */
  leaves: number;
  /** leaf width as a share of its length */
  leafWidth: number;
  /** share of a shoot that carries leaves, from its base (default 0.68) */
  leafZone?: number;
  /** share of the plant's height that is one woody trunk before the shoots branch off */
  trunk?: number;
  /** shoots run along the ground instead of rising */
  trail?: boolean;
}
const PLANT_FORMS: Record<string, PlantForm> = {
  upright_single: { shoots: 1, splay: 0, bareStem: 0.1, leafLength: 0.42, droop: 0.75, leaves: 8, leafWidth: 0.11 },
  clump_grass: { shoots: 7, splay: 0.16, bareStem: 0.05, leafLength: 0.55, droop: 0.7, leaves: 5, leafWidth: 0.045 },
  tall_cane: { shoots: 6, splay: 0.1, bareStem: 0.6, leafLength: 0.42, droop: 0.9, leaves: 8, leafWidth: 0.05 },
  bushy_broadleaf: { shoots: 5, splay: 0.3, bareStem: 0.15, leafLength: 0.28, droop: 0.45, leaves: 7, leafWidth: 0.3 },
  rosette: { shoots: 1, splay: 0, bareStem: 0, leafLength: 0.95, droop: 0.35, leaves: 7, leafWidth: 0.08, leafZone: 0.1 },
  trailing_vine: { shoots: 4, splay: 0, bareStem: 0, leafLength: 0.22, droop: 0.5, leaves: 8, leafWidth: 0.7, leafZone: 0.95, trail: true },
  tree: { shoots: 7, splay: 0.6, bareStem: 0, leafLength: 0.2, droop: 0.4, leaves: 9, leafWidth: 0.4, leafZone: 0.95, trunk: 0.4 },
};
/** the forms a crops row may name in metadata.plant_form */
export const PLANT_FORM_KEYS = Object.keys(PLANT_FORMS);
const DEFAULT_FORM = 'upright_single';

/** UI timings and sizes only — nothing agronomic. */
const REPLAY_MS = 2600;
/** share of the remaining change drawn per frame while the plant grows to a new stage */
const GROW_EASE = 0.22;
const CANVAS_H = 300;
const FRAME_MS = 1000 / 30;
const GOLDEN_ANGLE = 2.39996;
/** the person drawn beside the plant so the cm scale can be read at a glance */
const SCALE_PERSON_CM = 170;

interface Shape { height: number; leaves: number; green: number; grown: number }

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const seeded = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

interface CropStage3DProps { sky: FieldSky; plantForm?: string | null; cropName?: string; landName?: string; className?: string }

/**
 * Nothing is shown until the engine has resolved a stage. The drawing itself lives in CropStage3DView so
 * that its canvas is on the page from its very first render: the on-screen check (useInView) looks at the
 * canvas only once, when the view mounts, so a view that mounted before its canvas existed never drew.
 */
export function CropStage3D(props: CropStage3DProps) {
  if (props.sky.stage.index == null) return null;
  return <CropStage3DView {...props} />;
}

function CropStage3DView({ sky, plantForm, cropName, landName, className }: CropStage3DProps) {
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const st = sky.stage;
  const lane = st.ladder;
  const engineIdx = st.index;
  const form = PLANT_FORMS[plantForm ?? ''] ?? PLANT_FORMS[DEFAULT_FORM];

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inView = useInView(wrapRef, { amount: 0.2 });
  const [shownIdx, setShownIdx] = useState<number | null>(engineIdx);
  const [replaying, setReplaying] = useState(false);
  const wake = useRef<() => void>(() => {});

  useEffect(() => { setShownIdx(engineIdx); }, [engineIdx]);

  // what the lane says about each stage, with the last value the table gave carried forward
  const geo = useMemo(() => {
    const hasHeights = lane.some((s) => s.heightCm != null && s.heightCm > 0);
    const maxH = Math.max(1, ...lane.map((s) => s.heightCm ?? 0));
    const mid = (s: StageStep) => (s.ndviMin != null && s.ndviMax != null ? (s.ndviMin + s.ndviMax) / 2 : null);
    const maxG = Math.max(0, ...lane.map((s) => mid(s) ?? 0));
    const shapes: Shape[] = lane.map((_, i) => {
      let h: number | null = null, l: number | null = null, g: number | null = null;
      for (let k = i; k >= 0 && (h == null || l == null || g == null); k--) { h ??= lane[k].heightCm; l ??= lane[k].leaves; g ??= mid(lane[k]); }
      // no heights in this lane: the plant is sized by the stage's place in the lane's own order
      const grown = hasHeights ? clamp((h ?? 0) / maxH, 0.04, 1) : clamp((i + 1) / Math.max(1, lane.length), 0.04, 1);
      return { height: hasHeights ? Math.max(1, h ?? 1) : grown * 100, leaves: l ?? Math.max(1, Math.round(form.leaves * grown)), green: g != null && maxG > 0 ? g / maxG : 1, grown };
    });
    return { hasHeights, maxH, shapes };
  }, [lane, form]);

  const target = shownIdx != null ? geo.shapes[shownIdx] ?? null : null;
  const targetRef = useRef<Shape | null>(target);
  targetRef.current = target;
  useEffect(() => { wake.current(); }, [target, form]);

  // the season replay: the lane's stages in order, up to the engine's stage
  useEffect(() => {
    if (!replaying || engineIdx == null) return;
    if (reduce || engineIdx === 0) { setShownIdx(engineIdx); setReplaying(false); return; }
    setShownIdx(0);
    const stepMs = REPLAY_MS / engineIdx;
    let k = 0;
    const id = window.setInterval(() => {
      k += 1; setShownIdx(k);
      if (k >= engineIdx) { window.clearInterval(id); setReplaying(false); }
    }, stepMs);
    return () => window.clearInterval(id);
  }, [replaying, engineIdx, reduce]);

  // the drawing loop
  useEffect(() => {
    const canvas = canvasRef.current, wrap = wrapRef.current;
    if (!canvas || !wrap || !inView) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const css = getComputedStyle(document.documentElement);
    const token = (name: string, alpha = 1) => `hsl(${css.getPropertyValue(name).trim()} / ${alpha})`;
    const wrapStyle = getComputedStyle(wrap);
    const font = `${wrapStyle.fontSize} ${wrapStyle.fontFamily}`;
    const hasHeights = geo.hasHeights;
    // the upright cm scale is drawn only for a plant that stands up and whose lane carries heights
    const showScale = hasHeights && !form.trail;

    let width = wrap.clientWidth;
    const size = () => {
      width = wrap.clientWidth;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(CANVAS_H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();

    const cur: Shape = { height: 1, leaves: 1, green: 1, grown: 0.04 };
    let turn = 0.6, last = 0, raf = 0, quiet = 0, running = false;
    let drag: { x: number; turn: number } | null = null;

    const draw = () => {
      const to = targetRef.current;
      if (!to) return;
      const ease = reduce ? 1 : GROW_EASE;
      cur.height += (to.height - cur.height) * ease; cur.leaves += (to.leaves - cur.leaves) * ease;
      cur.green += (to.green - cur.green) * ease; cur.grown += (to.grown - cur.grown) * ease;

      const W = width, H = CANVAS_H, groundY = H - 40, cx = W / 2 + (showScale ? 6 : 0);
      // the view always fits the plant; with a height scale it grows from knee-high to the full crop
      const viewCm = showScale ? Math.max(cur.height * 1.25, 60) : 125;
      // without the scale the plant is drawn to fit the view, by how far grown it is
      const plantH = showScale || !hasHeights ? cur.height : cur.grown * 100;
      const s = (H - 76) / viewCm;
      const cosT = Math.cos(turn), sinT = Math.sin(turn);
      const project = (x: number, y: number, z: number): [number, number, number] => {
        const depth = -x * sinT + z * cosT;
        return [cx + (x * cosT + z * sinT) * s, groundY - y * s - depth * s * 0.24, depth];
      };
      ctx.clearRect(0, 0, W, H);

      // the bed and the row the crop stands on
      // Before the page is laid out the box has no width; a radius below zero makes the canvas throw.
      const bedR = Math.max(0, Math.min(150, W / 2 - 24));
      ctx.fillStyle = token('--muted'); ctx.beginPath(); ctx.ellipse(cx, groundY, bedR, bedR * 0.24, 0, 0, Math.PI * 2); ctx.fill();
      const r0 = (bedR - 12) / s, a = project(-r0, 0, 0), b = project(r0, 0, 0);
      ctx.strokeStyle = token('--border'); ctx.lineWidth = 14; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();

      if (showScale) {
        // a person for scale, and the cm scale with the height this stage expects
        const personH = SCALE_PERSON_CM * s, px = W - 28;
        // the person is drawn only when all of him fits; beside a small plant the scale alone is clearer
        if (personH <= groundY - 8) {
          ctx.fillStyle = token('--foreground', 0.1);
          ctx.beginPath(); ctx.arc(px, groundY - personH + 11 * s, 11 * s, 0, Math.PI * 2); ctx.fill();
          ctx.fillRect(px - 17 * s, groundY - personH + 25 * s, 34 * s, personH - 25 * s);
        }
        const step = [10, 20, 25, 50, 100].find((v) => v >= viewCm / 5) ?? 100;
        ctx.strokeStyle = token('--muted-foreground', 0.7); ctx.fillStyle = token('--muted-foreground'); ctx.lineWidth = 1.5; ctx.lineCap = 'butt';
        ctx.font = font; ctx.textAlign = 'left';
        ctx.beginPath(); ctx.moveTo(30, groundY); ctx.lineTo(30, groundY - viewCm * 0.96 * s); ctx.stroke();
        for (let y = 0; y <= viewCm * 0.96; y += step) {
          ctx.beginPath(); ctx.moveTo(24, groundY - y * s); ctx.lineTo(36, groundY - y * s); ctx.stroke();
          if (y > 0) ctx.fillText(String(y), 2, groundY - y * s + 4);
        }
        ctx.strokeStyle = token('--primary', 0.6); ctx.setLineDash([5, 5]); ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(36, groundY - cur.height * s); ctx.lineTo(W - 52, groundY - cur.height * s); ctx.stroke(); ctx.setLineDash([]);
      }

      // the plant: shoots and leaves, placed in depth and painted back to front
      const items: Array<{ depth: number; paint: () => void }> = [];
      const shoots = clamp(1 + (form.shoots - 1) * clamp(cur.grown * 1.6, 0, 1), 1, form.shoots);
      const bare = form.bareStem * clamp((cur.grown - 0.3) / 0.7, 0, 1);
      const paintGreen = (shade: number, path: () => void, stroke?: number) => {
        // greenness: the success token laid over the warning token, as the flat figure does; far parts a little darker
        const fills: Array<[string, number]> = [[token('--warning'), 1], [token('--success'), clamp(cur.green, 0, 1)], [token('--foreground'), shade]];
        for (const [colour, alpha] of fills) {
          if (alpha <= 0) continue;
          ctx.globalAlpha = alpha; path();
          if (stroke) { ctx.strokeStyle = colour; ctx.lineWidth = stroke; ctx.stroke(); } else { ctx.fillStyle = colour; ctx.fill(); }
        }
        ctx.globalAlpha = 1;
      };
      const shade = (d: number) => clamp(0.1 + d / (viewCm * 1.6), 0, 0.3);
      const trunkH = plantH * (form.trunk ?? 0);
      const zone = form.leafZone ?? 0.68;
      if (trunkH > 0) {
        // one woody trunk; the shoots branch from its top
        const foot = project(0, 0, 0), crown = project(0, trunkH, 0);
        items.push({ depth: 0, paint: () => {
          ctx.lineCap = 'round'; ctx.lineWidth = clamp(plantH * s * 0.05, 4, 14);
          ctx.beginPath(); ctx.moveTo(foot[0], foot[1]); ctx.lineTo(crown[0], crown[1]);
          ctx.strokeStyle = token('--warning'); ctx.stroke();
          ctx.strokeStyle = token('--foreground', 0.4); ctx.stroke();
        } });
      }
      for (let i = 0; i < form.shoots; i++) {
        const present = clamp(shoots - i, 0, 1);
        if (present <= 0) continue;
        const angle = i * GOLDEN_ANGLE;
        const spread = i && trunkH === 0 ? (8 + seeded(i) * 14) * (0.4 + cur.grown * 0.6) * (showScale ? 1 : 0.6) : 0;
        const bx = Math.cos(angle) * spread, bz = Math.sin(angle) * spread;
        // h is the length of this shoot; a shoot rises (leaning outward), or runs along the ground
        const h = (plantH - trunkH) * (0.8 + 0.2 * seeded(i + 20)) * present;
        const ax = form.trail ? Math.cos(angle) * 0.75 : i ? Math.cos(angle) * form.splay : 0;
        const az = form.trail ? Math.sin(angle) * 0.75 : i ? Math.sin(angle) * form.splay : 0;
        const ay = form.trail ? 0.08 : 1;
        const at = (y: number) => project(bx + ax * y, trunkH + ay * y, bz + az * y);
        const base = at(0), top = at(h * zone), bareTop = at(h * bare);

        items.push({ depth: base[2], paint: () => {
          ctx.lineCap = 'round';
          paintGreen(shade(base[2]) + 0.08, () => { ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(top[0], top[1]); }, clamp(h * s * 0.022, 2, 5));
          if (bare > 0.08) {
            // bare stem with its joints
            const w = clamp(h * s * 0.03, 3, 9);
            ctx.strokeStyle = token('--warning'); ctx.lineWidth = w;
            ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(bareTop[0], bareTop[1]); ctx.stroke();
            ctx.strokeStyle = token('--success', 0.45 * clamp(cur.green, 0, 1)); ctx.stroke();
            ctx.fillStyle = token('--foreground', 0.35);
            const joint = Math.max(8, (h * bare) / 12);
            for (let y = joint; y < h * bare; y += joint) { const q = at(y); ctx.fillRect(q[0] - w / 2, q[1] - 0.8, w, 1.6); }
          }
        } });

        const leafCount = clamp(cur.leaves, 1, 14);
        for (let j = 0; j < 14; j++) {
          const leafPresent = clamp(leafCount - j, 0, 1);
          if (leafPresent <= 0) continue;
          const up = leafCount > 1 ? clamp(j / (leafCount - 1), 0, 1) : 1;
          const low = bare > 0.1 ? h * bare * 0.85 : h * 0.06;
          const y0 = low + (h * zone - low) * up;
          const len = (h * form.leafLength + (showScale ? 8 : 6)) * leafPresent * (0.75 + 0.25 * seeded(i * 13 + j));
          const dir = angle + j * GOLDEN_ANGLE;
          const droop = form.droop * (0.6 + 0.65 * (1 - up)), rise = 1.2 - 0.3 * (1 - up);
          const pts: Array<[number, number, number]> = [];
          let depth = 0;
          for (let u = 0; u <= 6; u++) {
            const v = u / 6, out = len * 0.8 * v, y = Math.max(0.5, trunkH + ay * y0 + len * (rise * v - droop * v * v));
            const p = project(bx + ax * y0 + Math.cos(dir) * out, y, bz + az * y0 + Math.sin(dir) * out);
            pts.push(p); depth += p[2] / 7;
          }
          items.push({ depth: depth + 0.01, paint: () => {
            const half = clamp(len * s * form.leafWidth, 2.5, 22);
            const left: Array<[number, number]> = [], right: Array<[number, number]> = [];
            for (let u = 0; u <= 6; u++) {
              const p0 = pts[Math.max(0, u - 1)], p1 = pts[Math.min(6, u + 1)];
              const tx = p1[0] - p0[0], ty = p1[1] - p0[1], n = Math.hypot(tx, ty) || 1;
              const w = half * Math.pow(Math.sin(Math.PI * (0.08 + 0.92 * u / 6)), 0.8);
              left.push([pts[u][0] - (ty / n) * w, pts[u][1] + (tx / n) * w]);
              right.push([pts[u][0] + (ty / n) * w, pts[u][1] - (tx / n) * w]);
            }
            paintGreen(shade(depth), () => {
              ctx.beginPath(); ctx.moveTo(left[0][0], left[0][1]);
              for (let u = 1; u <= 6; u++) ctx.lineTo(left[u][0], left[u][1]);
              for (let u = 6; u >= 0; u--) ctx.lineTo(right[u][0], right[u][1]);
              ctx.closePath();
            });
            ctx.strokeStyle = token('--background', 0.3); ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
            for (let u = 1; u <= 6; u++) ctx.lineTo(pts[u][0], pts[u][1]);
            ctx.stroke();
          } });
        }
      }
      items.sort((m, n) => n.depth - m.depth);
      for (const item of items) item.paint();
    };

    const settled = () => {
      const to = targetRef.current;
      return !!to && Math.abs(to.height - cur.height) < 0.3 && Math.abs(to.leaves - cur.leaves) < 0.05 && Math.abs(to.green - cur.green) < 0.01;
    };
    const frame = (now: number) => {
      raf = 0;
      if (!running) return;
      if (now - last >= FRAME_MS) {
        draw();
        last = now;
        // nothing changing any more: stop until the stage changes or a finger turns the plant
        quiet = !drag && settled() ? quiet + 1 : 0;
        if (quiet > 3) { running = false; return; }
      }
      raf = requestAnimationFrame(frame);
    };
    const start = () => { quiet = 0; if (running || document.hidden) return; running = true; raf = requestAnimationFrame(frame); };
    wake.current = start;

    const onDown = (e: PointerEvent) => { drag = { x: e.clientX, turn }; start(); };
    const onMove = (e: PointerEvent) => { if (drag) { turn = drag.turn + (e.clientX - drag.x) * 0.012; start(); } };
    const onUp = () => { drag = null; };
    const onVisible = () => { if (document.hidden) { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; } else start(); };
    // resizing a canvas wipes it, so it is redrawn in the same step and never shows blank
    const resize = new ResizeObserver(() => { size(); draw(); start(); });
    resize.observe(wrap);
    canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointerleave', onUp); canvas.addEventListener('pointercancel', onUp);
    document.addEventListener('visibilitychange', onVisible);
    start();
    return () => {
      running = false; if (raf) cancelAnimationFrame(raf);
      wake.current = () => {};
      resize.disconnect();
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointerleave', onUp); canvas.removeEventListener('pointercancel', onUp);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [inView, geo, form, reduce]);

  if (engineIdx == null || shownIdx == null) return null;
  const current = lane[engineIdx];
  const shown = lane[shownIdx] ?? current;
  const das = st.das;
  const label = (s: StageStep | null) => (s?.name ? t(stageKey(s.name), s.name) : null);
  const daysLeft = das != null && current.dasMax != null && current.dasMax >= das ? current.dasMax - das : null;
  const next = st.next;

  const facts: Array<{ key: string; text: string; tone: 'info' | 'warning' | 'plain'; icon?: typeof Droplets }> = [];
  if (current.heightCm != null) facts.push({ key: 'height', text: t('sky.season.figure_height', 'about {{cm}} cm tall', { cm: Math.round(current.heightCm) }), tone: 'plain' });
  if (current.leaves != null) facts.push({ key: 'leaves', text: t('sky.season.figure_leaves', 'about {{n}} leaves', { n: Math.round(current.leaves) }), tone: 'plain' });
  if (daysLeft != null) facts.push({ key: 'left', text: t('sky.season.figure_days_left', '{{days}} more days in this stage', { days: daysLeft }), tone: 'plain' });
  if (next && label(next) && next.dasMin != null) facts.push({ key: 'next', text: t('sky.season.figure_next', 'Next: {{stage}} from day {{das}}', { stage: label(next), das: next.dasMin }), tone: 'plain' });
  if (current.moistureCritical) facts.push({ key: 'water', text: t('sky.season.figure_water_critical', 'Water matters most at this stage'), tone: 'info', icon: Droplets });
  if (current.heatCritical) facts.push({ key: 'heat', text: t('sky.season.figure_heat_critical', 'Heat can harm the crop at this stage'), tone: 'warning', icon: Flame });

  return (
    <div className={cn('rounded-xl border border-border bg-card p-4', className)}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="lf-cap text-muted-foreground">{t('cropGrowth.stage3d.title', 'How your crop should look now')}</p>
          {(landName || cropName) && <p className="lf-cap font-bold truncate">{[landName, cropName].filter(Boolean).join(' · ')}</p>}
          <p className="lf-head mt-0.5">{label(shown)}</p>
          {das != null && (
            <p className="lf-cap text-muted-foreground tabular-nums">{t(`sky.season.figure_day_${current.dasReference ?? 'sowing'}`, t('sky.season.figure_day', 'Day {{das}} since sowing', { das }), { das })}</p>
          )}
        </div>
        {engineIdx > 0 && !reduce && (
          <button type="button" onClick={() => setReplaying(true)} disabled={replaying}
            aria-label={t('cropGrowth.stage3d.play', 'Play the season so far')} title={t('cropGrowth.stage3d.play', 'Play the season so far')}
            className="lf-round shrink-0 border border-primary text-primary bg-card disabled:opacity-40 transition-opacity">
            <Play className="h-4 w-4" />
          </button>
        )}
      </div>

      <div ref={wrapRef} className="lf-cap mt-1 -mx-2">
        <canvas ref={canvasRef} role="img" style={{ height: CANVAS_H, touchAction: 'pan-y' }} className="block w-full cursor-grab active:cursor-grabbing"
          aria-label={t('cropGrowth.stage3d.canvas_label', '{{crop}} at the {{stage}} stage, drawn from the crop stage table', { crop: cropName ?? '', stage: label(shown) ?? '' })} />
      </div>
      <p className="lf-cap flex items-center justify-center gap-1.5 text-muted-foreground">
        <Rotate3d className="h-4 w-4 shrink-0" />{t('cropGrowth.stage3d.turn_hint', 'Slide your finger to turn the plant')}
      </p>

      {facts.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {facts.map((f) => { const Icon = f.icon; return (
            <li key={f.key} className={cn('lf-cap inline-flex items-center gap-1 rounded-full border px-2.5 py-1',
              f.tone === 'info' ? 'bg-info/10 border-info/40 text-foreground' : f.tone === 'warning' ? 'bg-warning/10 border-warning/40 text-foreground' : 'bg-muted/40 border-border/40 text-foreground')}>
              {Icon && <Icon className={cn('h-3.5 w-3.5', f.tone === 'info' ? 'text-info' : 'text-warning')} />}{f.text}
            </li>); })}
        </ul>
      )}

      {!geo.hasHeights && (
        <p className="lf-cap text-muted-foreground mt-3">{t('cropGrowth.stage3d.no_height', 'The expected height for this crop is not in the stage table yet, so the plant is drawn without a height scale.')}</p>
      )}
      <p className="lf-cap text-muted-foreground mt-2">{t('sky.season.figure_note', 'Illustration from the crop\'s stage table — not a photo of your field.')}</p>
    </div>
  );
}
