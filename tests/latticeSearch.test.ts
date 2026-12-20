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

/** The last point of a line at least 2 units back from its end. */
const backFromEnd = (pts: Pt[]): Pt => {
  const end = pts[pts.length - 1] as Pt;
  for (let i = pts.length - 2; i >= 0; i--) if (dist(pts[i] as Pt, end) >= 2) return pts[i] as Pt;
  return pts[0] as Pt;
};

describe('lattice search onto a line (village-path AC-9)', () => {
  // A line running east along z = 6, one point a unit.
  const line = Array.from({ length: 21 }, (_, i) => ({ x: -10 + i, z: 6 }));
  const goal = { kind: 'line' as const, points: line, reach: 0.75, turn: 0.25 };

  it('joins the line running its way, close to a point of it', () => {
    const s = new LatticeSearch(ground());
    const { arrivals, chain } = s.search({ x: -8, z: 0, h: Math.PI / 4 }, goal, 0.2);
    expect(arrivals.size).toBeGreaterThan(0);
    for (const [key, a] of arrivals) {
      const q = line[Number(key)] as Pt;
      expect(a.at).toEqual(q);
      const pts = chain(a);
      expect(pts.at(-1)).toEqual(q);
      // It comes onto the line heading east, not across it: within the join turn, plus the
      // turn of a last arc over the 2 units measured.
      const before = backFromEnd(pts);
      expect(Math.abs(Math.atan2(q.z - before.z, q.x - before.x))).toBeLessThan(Math.PI / 4);
    }
  });

  it('never joins it heading the other way', () => {
    const back = { ...goal, points: [...line].reverse() };
    const s = new LatticeSearch(ground());
    const { arrivals } = s.search({ x: -8, z: 0, h: Math.PI / 4 }, back, 0.2);
    for (const [key, a] of arrivals) {
      const pts = s.search({ x: -8, z: 0, h: Math.PI / 4 }, back, 0.2).chain(a);
      const q = back.points[Number(key)] as Pt;
      const before = backFromEnd(pts);
      // Heading west at the join.
      expect(Math.cos(Math.atan2(q.z - before.z, q.x - before.x))).toBeLessThan(0);
    }
  });

  it('stops looking once nothing left can come near the cheapest join', () => {
    const s = new LatticeSearch(ground());
    const all = s.search({ x: -8, z: 0, h: 0 }, goal, 0.2).arrivals;
    const few = s.search({ x: -8, z: 0, h: 0 }, { ...goal, slack: 2 }, 0.2).arrivals;
    expect(few.size).toBeGreaterThan(0);
    expect(few.size).toBeLessThan(all.size);
    const best = (m: Map<string, { cost: number }>): number =>
      Math.min(...[...m.values()].map((a) => a.cost));
    expect(best(few)).toBeCloseTo(best(all));
  });

  it('searches only inside its window', () => {
    const asked: Pt[] = [];
    const s = new LatticeSearch(
      ground({
        blocked: (p) => {
          asked.push(p);
          return false;
        },
        window: { min: { x: -10, z: -2 }, max: { x: 10, z: 8 } },
      }),
    );
    expect(asked.every((p) => p.x >= -11 && p.x <= 11 && p.z >= -3 && p.z <= 9)).toBe(true);
    // It can still reach the line, which is inside the window.
    expect(s.search({ x: -8, z: 0, h: Math.PI / 4 }, goal, 0.2).arrivals.size).toBeGreaterThan(0);
    // But not the map edge, which is outside it.
    expect(s.search({ x: 0, z: 0, h: 0 }, { kind: 'edge' }, 0.2).arrivals.size).toBe(0);
  });
});
