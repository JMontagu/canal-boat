import { describe, expect, it } from 'vitest';
import { dist, edgeOf, tightestBend } from '../src/core/geometry';
import { Heightmap, type Pt } from '../src/core/heightmap';
import { LatticeSearch, type LatticeGround } from '../src/core/latticeSearch';

// A flat 40 x 40 map, from -20 to 20 on each axis.
const flat = (): Heightmap => new Heightmap(41, 1);

const ground = (over: Partial<LatticeGround> = {}): LatticeGround => ({
  hm: flat(),
  blocked: () => false,
  weight: () => 1,
  minRadius: 4,
  ...over,
});

const cheapest = (s: LatticeSearch, start = { x: 0, z: 0, h: 0 }): Pt[] => {
  const { arrivals, chain } = s.search(start, { kind: 'edge' }, 0.2);
  const best = [...arrivals.values()].sort((a, b) => a.cost - b.cost)[0];
  if (!best) throw new Error('no arrival');
  return chain(best);
};

describe('lattice search', () => {
  it('heads straight off the map on open ground', () => {
    const { arrivals } = new LatticeSearch(ground()).search(
      { x: 0, z: 0, h: 0 },
      { kind: 'edge' },
      0.2,
    );
    const east = arrivals.get('east');
    expect(east).toBeDefined();
    expect(east?.cost).toBeCloseTo(20, 0);
    expect(edgeOf(east?.at as Pt)).toBe('east');
  });

  it('never touches blocked ground', () => {
    // A wall across the way east, with a gap only at the far north end.
    const wall = (p: Pt): boolean => p.x >= 6 && p.x <= 8 && p.z > -20 && p.z < 12;
    const pts = cheapest(new LatticeSearch(ground({ blocked: wall })), { x: 0, z: 0, h: 0 });
    for (const p of pts) expect(wall({ x: Math.round(p.x), z: Math.round(p.z) })).toBe(false);
  });

  it('keeps to the minimum radius outside the street area', () => {
    const pts = cheapest(new LatticeSearch(ground({ minRadius: 6 })), { x: 0, z: 0, h: 1 });
    expect(tightestBend(pts, 3)).toBeGreaterThan(6 * 0.95);
  });

  it('reaches a ring goal on its circumference', () => {
    const center = { x: 10, z: 0 };
    const { arrivals } = new LatticeSearch(ground()).search(
      { x: -10, z: 0, h: 0 },
      { kind: 'ring', center, radius: 3 },
      0.2,
    );
    expect(arrivals.size).toBeGreaterThan(0);
    for (const a of arrivals.values()) expect(dist(a.at, center)).toBeCloseTo(3, 6);
  });

  it('will not climb steeper than the gradient allowed', () => {
    // A cliff to the east: the cheapest way off goes another way.
    const heights = new Float32Array(41 * 41);
    for (let iz = 0; iz < 41; iz++) for (let ix = 30; ix < 41; ix++) heights[iz * 41 + ix] = 10;
    const hm = new Heightmap(41, 1, heights);
    const { arrivals } = new LatticeSearch(ground({ hm })).search(
      { x: 0, z: 0, h: 0 },
      { kind: 'edge' },
      0.2,
    );
    expect(arrivals.has('east')).toBe(false);
    expect(arrivals.size).toBeGreaterThan(0);
  });
});
