import type { PlantingChoice } from '@/lib/schedule/cultivationMethod';

export type PictureKind = 'seed' | 'seedling' | 'sett' | 'stubble' | 'tuber' | 'cutting' | 'nursery' | 'field' | 'organic' | 'both' | 'chemical';

/** The drawing for a method, from what is put in the ground (cultivation_method_master.propagation_material); no crop is named. */
export function pictureOf(choice: Pick<PlantingChoice, 'material' | 'requiresNursery'>): PictureKind {
  if (choice.requiresNursery) return 'seedling';
  switch (choice.material) {
    case 'sett': return 'sett';
    case 'ratoon_stubble': return 'stubble';
    case 'tuber': case 'bulb': case 'rhizome': return 'tuber';
    case 'cutting': case 'sucker': return 'cutting';
    default: return 'seed';
  }
}

const GREEN = 'hsl(var(--primary))', EARTH = 'hsl(var(--tertiary, var(--secondary)))', LEAF = 'hsl(var(--success))', BLUE = 'hsl(var(--info))', WARM = 'hsl(var(--warning))', POT = 'hsl(var(--muted-foreground))';
const Plant = ({ x, y = 50, h }: { x: number; y?: number; h: number }) => (
  <path d={`M${x} ${y}V${y - h}M${x} ${y - h * 0.45}q${-h * 0.32} -2 ${-h * 0.36} ${-h * 0.32}M${x} ${y - h * 0.6}q${h * 0.32} -2 ${h * 0.36} ${-h * 0.32}`} fill="none" stroke={GREEN} strokeWidth="2.6" strokeLinecap="round" />
);
const Soil = () => <><path d="M4 50H92V66H4Z" fill={EARTH} opacity="0.32" /><path d="M4 50H92" stroke={EARTH} strokeWidth="3" strokeLinecap="round" /></>;
const Bag = ({ x }: { x: number }) => <><path d={`M${x} 20h26l3 38h-32Z`} fill={BLUE} opacity="0.16" /><path d={`M${x} 20h26l3 38h-32ZM${x + 2} 20q11 -9 22 0`} fill="none" stroke={BLUE} strokeWidth="3" strokeLinejoin="round" /><circle cx={x + 13} cy="41" r="5" fill={BLUE} /></>;

const DRAW: Record<PictureKind, JSX.Element> = {
  seed: <><Soil /><path d="M24 44v.1M48 44v.1M72 44v.1" stroke={EARTH} strokeWidth="7" strokeLinecap="round" /><path d="M24 14v18M48 10v22M72 14v18M19 27l5 6 5 -6M43 27l5 6 5 -6M67 27l5 6 5 -6" fill="none" stroke={GREEN} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></>,
  seedling: <><Soil /><path d="M36 40h24l-4 21H40Z" fill={POT} /><Plant x={48} y={40} h={30} /></>,
  sett: <><Soil /><rect x="22" y="53" width="52" height="9" rx="4.5" fill={GREEN} opacity="0.45" /><rect x="22" y="53" width="52" height="9" rx="4.5" fill="none" stroke={GREEN} strokeWidth="1.6" /><path d="M39 53v9M57 53v9" stroke={GREEN} strokeWidth="1.8" /><Plant x={39} y={51} h={18} /><Plant x={57} y={51} h={24} /></>,
  stubble: <><Soil /><path d="M40 50V34M48 50V30M56 50V35" stroke={EARTH} strokeWidth="7" /><Plant x={28} h={24} /><Plant x={69} h={26} /></>,
  tuber: <><Soil /><ellipse cx="48" cy="58" rx="13" ry="7" fill={EARTH} /><Plant x={48} y={51} h={28} /></>,
  cutting: <><Soil /><path d="M48 62V22" stroke={EARTH} strokeWidth="6" strokeLinecap="round" /><Plant x={48} y={30} h={18} /></>,
  nursery: <><path d="M10 44H86L80 60H16Z" fill={POT} /><path d="M29 44l3 16M48 44v16M67 44l-3 16" stroke="hsl(var(--card))" strokeWidth="1.6" opacity="0.6" />{[20, 39, 57, 76].map((x) => <Plant key={x} x={x} y={44} h={15} />)}</>,
  field: <><Soil /><Plant x={22} h={22} /><Plant x={48} h={26} /><Plant x={74} h={22} /></>,
  organic: <path d="M20 48C18 22 44 14 74 14C76 42 58 58 36 52M20 58C28 42 42 32 56 28" fill="none" stroke={LEAF} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />,
  both: <><path d="M8 44C6 27 22 21 38 21C39 38 28 49 16 46M7 52C12 41 20 35 28 32" fill="none" stroke={LEAF} strokeWidth="3.4" strokeLinecap="round" /><Bag x={52} /></>,
  chemical: <><Bag x={12} /><path d="M62 32h20v26H62Z" fill={WARM} opacity="0.16" /><path d="M62 32h20v26H62ZM67 32v-8h10M77 24h6M89 18v.1M89 24v.1M89 30v.1" fill="none" stroke={WARM} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></>,
};

export const PlantingPicture = ({ kind, className }: { kind: PictureKind; className?: string }) => (
  <svg viewBox="0 0 96 68" className={className ?? 'mx-auto block h-[62px] w-full'} aria-hidden>{DRAW[kind]}</svg>
);
