import { describe, expect, it } from 'vitest';
import { normaliseRing, pictureOnBlock, project } from './fieldGeometry';

describe('pictureOnBlock', () => {
  it('puts the picture corners where the same map points fall on the block', () => {
    const ring: Array<[number, number]> = [[74.21, 16.83], [74.212, 16.83], [74.212, 16.828], [74.21, 16.828]];
    // a picture stretched over exactly the ring's box: its top-left is the ring's north-west corner
    const m = pictureOnBlock(ring, { west: 74.21, east: 74.212, south: 16.828, north: 16.83 }).match(/-?[\d.]+/g)!.map(Number);
    const [nw, ne, , sw] = normaliseRing(ring).map((p) => project(p));
    expect(m[4]).toBeCloseTo(nw.x, 1); expect(m[5]).toBeCloseTo(nw.y, 1);
    expect(m[4] + m[0]).toBeCloseTo(ne.x, 1); expect(m[5] + m[1]).toBeCloseTo(ne.y, 1);
    expect(m[4] + m[2]).toBeCloseTo(sw.x, 1); expect(m[5] + m[3]).toBeCloseTo(sw.y, 1);
  });
});
