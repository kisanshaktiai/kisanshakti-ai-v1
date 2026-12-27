import type { ChosenLayout } from '@/lib/schedule/plantingLayout';

const GREEN = 'hsl(var(--primary))', EARTH = 'hsl(var(--tertiary, var(--secondary)))', INK = 'hsl(var(--foreground))';
const W = 320, H = 132, TOP = 26, LEFT = 62;

/** The field from above, to scale: every row and every plant stands where the farmer's two gaps put it. */
export function LayoutPicture({ layout, feet, label }: { layout: Pick<ChosenLayout, 'rowGapFt' | 'pairGapFt' | 'pitchFt' | 'plantGapFt'>; feet: (n: number) => string; label: string }) {
  const { rowGapFt, pairGapFt, pitchFt, plantGapFt } = layout;
  const repeat = rowGapFt + (pairGapFt ?? 0);
  const widthFt = Math.max(16, repeat * 2.2, pitchFt * 5);
  const scale = (W - LEFT - 12) / widthFt;
  const rows: number[] = [];
  for (let x = 0.6, i = 0; x <= widthFt; x += pairGapFt != null && i % 2 === 1 ? pairGapFt : rowGapFt, i += 1) rows.push(LEFT + x * scale);
  // very close plants would run into one line: at most one mark every 4 units is drawn
  const step = Math.max(pitchFt * scale, 4);
  const plants: number[] = [];
  for (let y = TOP + 10; y <= H - 6; y += step) plants.push(y);
  const size = Math.min(5, Math.max(2, step * 0.36));
  // a sett laid along the row takes length of its own; the gap is measured from its end to the next one
  const settLength = Math.max(0, pitchFt - plantGapFt) * scale;
  const gapFrom = plants[0] + settLength, gapTo = Math.min(plants[1] ?? plants[0] + step, H - 4);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="mt-2 block w-full rounded-[var(--lf-r)] border border-border bg-card">
      {rows.map((x) => <line key={x} x1={x} x2={x} y1={TOP} y2={H - 2} stroke={EARTH} strokeWidth={Math.min(12, rowGapFt * scale * 0.5)} opacity="0.28" />)}
      {rows.map((x) => plants.map((y) => (
        <path key={`${x}-${y}`} d={settLength > 0 ? `M${x} ${y}v${settLength}` : `M${x} ${y + size}V${y - size}M${x} ${y}l${-size} ${-size * 0.8}M${x} ${y}l${size} ${-size * 0.8}`} stroke={GREEN} strokeWidth={settLength > 0 ? 5 : 1.8} strokeLinecap="round" fill="none" />
      )))}
      {rows.length > 1 && <Measure x1={rows[0]} x2={rows[1]} y={13} text={feet(rowGapFt)} />}
      {pairGapFt != null && rows.length > 2 && <Measure x1={rows[1]} x2={rows[2]} y={13} text={feet(pairGapFt)} />}
      <path d={`M${LEFT - 6} ${gapFrom}V${gapTo}M${LEFT - 9} ${gapFrom}h6M${LEFT - 9} ${gapTo}h6`} stroke={INK} strokeWidth="1.4" />
      <text x={LEFT - 12} y={(gapFrom + gapTo) / 2 + 4} textAnchor="end" fontSize="11" fontWeight="700" fill={INK}>{feet(plantGapFt)}</text>
    </svg>
  );
}

const Measure = ({ x1, x2, y, text }: { x1: number; x2: number; y: number; text: string }) => (<>
  <path d={`M${x1} ${y + 5}H${x2}M${x1} ${y + 2}v6M${x2} ${y + 2}v6`} stroke={INK} strokeWidth="1.4" />
  <text x={(x1 + x2) / 2} y={y} textAnchor="middle" fontSize="11" fontWeight="700" fill={INK}>{text}</text>
</>);
