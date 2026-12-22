/**
 * Where the pins on the home field stand, so that no label covers another pin's label or icon.
 * Pure geometry in scene units (fieldGeometry's SCENE_W x SCENE_H); FieldScene draws the result.
 */
import { SCENE_W, type Pt, type Slab } from './fieldGeometry';
import type { FieldPin } from './FieldScene';

/**
 * Room a pin takes in scene units: its label and its round icon. Labels are measured as on the narrowest phone the
 * home is drawn for (320 px), where a scene unit is smallest, so a box is never smaller than the label really is.
 */
type Box = { x0: number; x1: number; y0: number; y1: number };
const PX = SCENE_W / 320;
const LABEL_LIFT = 34;
/** Where a label may stand across its icon, as a share of its own width: centred, half off to the right or left, then wholly beside it. */
const LABEL_SLIDE = [0, 0.46, -0.46, 0.96, -0.96];
export const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
export function pinBoxes(label: string, a: Pt, stem: number, slide = 0): [Box, Box] {
  const w = (28 + [...label].length * 7.5) * PX;          // pill padding + text
  const cx = a.x + slide * w;
  const btnTop = a.y - stem - 30 - 22 * PX;               // the tap area is centred on that point
  const label_: Box = { x0: cx - w / 2, x1: cx + w / 2, y0: btnTop - 21 * PX, y1: btnTop + 9 * PX };
  const icon: Box = { x0: a.x - 21, x1: a.x + 21, y0: a.y - stem - 40, y1: a.y - stem + 2 };
  return [label_, icon];
}

/**
 * Where each pin stands and how tall its stem is. A pin with a quarter stands in that quarter; the others take the
 * middle places in order, those furthest from a quarter pin first. No label may cover another pin's label or icon:
 * a label that would, slides to one side of its icon, and if that is not enough its pin stands on a taller stem
 * (one label height higher at a time), never above the picture's top or past its sides.
 */
export function placePins(pins: FieldPin[], slab: Slab, y0: number): Array<{ pin: FieldPin; a: Pt; stem: number; slide: number }> {
  const taken = pins.filter((pin) => pin.at).map((pin) => slab.quarters[pin.at!].anchor);
  const near = (a: Pt) => (taken.length ? Math.min(...taken.map((q) => Math.hypot(q.x - a.x, q.y - a.y))) : 0);
  const free = taken.length ? [...slab.anchors].sort((a1, a2) => near(a2) - near(a1)) : slab.anchors;
  let nextAnchor = 0;
  const first = pins.flatMap((pin, i) => {
    if (pin.at) return [{ pin, a: slab.quarters[pin.at].anchor, stem: 22 }];
    if (nextAnchor >= free.length) return [];
    return [{ pin, a: free[nextAnchor++], stem: i === 0 ? 34 : 26 }];
  });
  // One pass places the pins in the given order; if a pin found no clear place, the reverse order is tried too and the
  // pass with fewer covered labels is kept (two marked quarters can stand close together on a narrow field).
  const pass = (order: typeof first) => {
    const boxes: Box[] = [];
    let covered = 0;
    const out = order.map((p) => {
      let pick: { stem: number; slide: number } | null = null;
      let least = { stem: p.stem, slide: 0, area: Infinity };
      search: for (let k = 0; k <= 5; k++) {
        const stem = p.stem + k * LABEL_LIFT;
        for (const slide of LABEL_SLIDE) {
          const mine = pinBoxes(p.pin.label, p.a, stem, slide);
          if (mine[0].y0 < y0 || mine[0].x0 < 0 || mine[0].x1 > SCENE_W) continue;
          const area = mine.reduce((sum, b) => sum + boxes.reduce((t, o) => t + shared(b, o), 0), 0);
          if (area === 0) { pick = { stem, slide }; break search; }
          if (area < least.area) least = { stem, slide, area };
        }
      }
      // no clear place: the place where the least of another pin is covered
      if (!pick) { covered++; pick = { stem: least.stem, slide: least.slide }; }
      boxes.push(...pinBoxes(p.pin.label, p.a, pick.stem, pick.slide));
      return { ...p, ...pick };
    });
    return { out, covered };
  };
  const ahead = pass(first);
  if (!ahead.covered) return ahead.out;
  const back = pass([...first].reverse());
  return (back.covered < ahead.covered ? back.out.reverse() : ahead.out);
}
