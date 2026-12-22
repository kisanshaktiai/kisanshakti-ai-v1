import { describe, expect, it } from 'vitest';
import { AlertTriangle, CalendarCheck, Droplet, ScanSearch } from 'lucide-react';
import { buildSlab, FIELD_QUARTERS, ringFromBoundary, normaliseRing, BLOCK_MIN_DEPTH, type FieldQuarter } from './fieldGeometry';
import { overlaps, pinBoxes, placePins } from './pinPlacement';
import type { FieldPin } from './FieldScene';

const ring = (coords: Array<[number, number]>) => normaliseRing(ringFromBoundary({ type: 'Polygon', coordinates: [coords] })!, BLOCK_MIN_DEPTH);
const SHAPES = {
  square: ring([[74.1, 16.8], [74.1009, 16.8], [74.1009, 16.8009], [74.1, 16.8009], [74.1, 16.8]]),
  strip: ring([[74.1, 16.8], [74.1075, 16.8], [74.1075, 16.80013], [74.1, 16.80013], [74.1, 16.8]]),
  lShape: ring([[74.1, 16.8], [74.1008, 16.8], [74.1008, 16.8004], [74.1004, 16.8004], [74.1004, 16.8009], [74.1, 16.8009], [74.1, 16.8]]),
};
const pinsFor = (zone: FieldQuarter, water: FieldQuarter): FieldPin[] => [
  { key: 'tasks', icon: CalendarCheck, tone: 'do', label: 'कामे 12', onSelect: () => undefined },
  { key: 'alerts', icon: AlertTriangle, tone: 'stop', label: 'सूचना 12', onSelect: () => undefined },
  { key: 'zone', icon: ScanSearch, tone: 'warn', label: 'इथे पहा', at: zone, onSelect: () => undefined },
  { key: 'zone-water', icon: Droplet, tone: 'warn', label: 'इथे ओल कमी', at: water, onSelect: () => undefined },
];

describe('placePins', () => {
  it('never lets a pin label cover another pin: the two count pins, or the marked places of any two quarters', () => {
    for (const [name, r] of Object.entries(SHAPES)) {
      const slab = buildSlab(r, 0.5);
      for (const zone of FIELD_QUARTERS) for (const water of FIELD_QUARTERS) {
        if (zone === water) continue;
        for (const set of [pinsFor(zone, water).slice(0, 2), pinsFor(zone, water).slice(2)]) {
        const shown = placePins(set, slab, 0);
        expect(shown.length).toBe(set.length);
        const boxes = shown.map((p) => pinBoxes(p.pin.label, p.a, p.stem, p.slide));
        boxes.forEach(([label], i) => boxes.forEach((other, j) => {
          if (i !== j) expect(other.some((b) => overlaps(label, b)), `${name} ${zone}/${water}: ${shown[i].pin.key} over ${shown[j].pin.key}`).toBe(false);
        }));
        }
      }
    }
  });
  it('keeps a pin on its usual stem when nothing is in the way', () => {
    const shown = placePins(pinsFor('NE', 'SW').slice(0, 1), buildSlab(SHAPES.square, 0.5), 0);
    expect(shown[0].stem).toBe(34);
  });
});
