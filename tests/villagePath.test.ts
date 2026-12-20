import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, cloneConfig } from '../src/core/config';
import type { Pt } from '../src/core/heightmap';
import { generateMap, type MapData } from '../src/core/mapgen';
import {
  crossingAngle,
  dist,
  distToPolyline,
  distToRect,
  edgeOf,
  radiusThrough,
  selfCrossing,
  tightestBend,
} from '../src/core/geometry';
import {
  checkPath,
  HOUSE_CLEAR,
  inVillage,
  PATH_CROSS_TOLERANCE,
  steepestGrade,
} from '../src/core/villagePath';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const cfg = DEFAULT_CONFIG.path;
const maps = new Map<number, MapData>();
const mapOf = (seed: number): MapData => {
  let m = maps.get(seed);
  if (!m) {
    m = generateMap(seed);
    maps.set(seed, m);
  }
  return m;
};
const pathOf = (seed: number) => {
  const p = mapOf(seed).path;
  if (!p) throw new Error(`seed ${seed} has no village path`);
  return p;
};
const ctxOf = (m: MapData) => ({
  hm: m.hm,
  A: m.lock.pos,
  B: m.dock.pos,
  route: m.route,
  feederLine: [],
  outflowLine: [],
  village: m.village,
});

describe('village path: on a new map', () => {
  it('is the same for a seed and differs between seeds (village-path AC-1)', () => {
    expect(generateMap(3).path).toEqual(pathOf(3));
    expect(pathOf(4).points).not.toEqual(pathOf(3).points);
  });

  it('can be turned off, leaving no path', () => {
    const off = cloneConfig(DEFAULT_CONFIG).path;
    off.enabled = false;
    expect(generateMap(3, undefined, { path: off }).path).toBeNull();
  });

  for (const seed of SEEDS) {
    it(`seed ${seed}: runs edge to a different edge through the village green (AC-2)`, () => {
      const m = mapOf(seed);
      const p = pathOf(seed);
      const half = m.hm.halfExtent;
      const first = p.points[0] as Pt;
      const last = p.points[p.points.length - 1] as Pt;
      // Both ends sit on the map edge, and on different edges.
      expect(Math.max(Math.abs(first.x), Math.abs(first.z))).toBeCloseTo(half, 3);
      expect(Math.max(Math.abs(last.x), Math.abs(last.z))).toBeCloseTo(half, 3);
      expect(edgeOf(first)).toBe(p.startEdge);
      expect(edgeOf(last)).toBe(p.endEdge);
      expect(p.startEdge).not.toBe(p.endEdge);
      // It joins the ring round the green, and every point is on the map.
      const ring = m.village.green + 1.3;
      const nearest = Math.min(...p.points.map((q) => dist(q, m.village.center)));
      expect(nearest).toBeLessThan(ring + 0.1);
      for (const q of p.points) {
        expect(Math.abs(q.x)).toBeLessThanOrEqual(half + 1e-6);
        expect(Math.abs(q.z)).toBeLessThanOrEqual(half + 1e-6);
      }
      // Points are evenly spaced, about a unit apart, with no jumps.
      for (let i = 1; i < p.points.length; i++) {
        expect(dist(p.points[i - 1] as Pt, p.points[i] as Pt)).toBeLessThan(1.31);
      }
    });

    it(`seed ${seed}: follows the contours, never steeper than the maximum gradient (AC-3)`, () => {
      const m = mapOf(seed);
      const p = pathOf(seed);
      // Each stretch keeps within the limit, give or take where it straddles two moves.
      expect(steepestGrade(m.hm, p.points)).toBeLessThanOrEqual(cfg.maxGrade * 1.05);
      // A path that follows the contours climbs much less, in all, than the ground does.
      let climb = 0;
      for (let i = 1; i < p.points.length; i++) {
        const a = p.points[i - 1] as Pt;
        const b = p.points[i] as Pt;
        climb += Math.abs(m.hm.groundAt(b.x, b.z) - m.hm.groundAt(a.x, a.z));
      }
      expect(climb / (p.points.length - 1)).toBeLessThan(cfg.maxGrade * 0.6);
    });

    it(`seed ${seed}: has no sharp corners outside the village street, and no loops (AC-4)`, () => {
      const m = mapOf(seed);
      const p = pathOf(seed);
      const bend = tightestBend(p.points, 3, (q) => inVillage(q, m.village));
      expect(bend).toBeGreaterThanOrEqual(cfg.minRadius * 0.95);
      expect(selfCrossing(p.points)).toBe(false);
    });

    it(`seed ${seed}: crosses the likely canal line square, near the lock and the dock (AC-5)`, () => {
      const m = mapOf(seed);
      const p = pathOf(seed);
      expect(p.crossings).toHaveLength(2);
      const [nearA, nearB] = p.crossings as [{ at: Pt; dir: Pt }, { at: Pt; dir: Pt }];
      // The first crossing is nearer the lock, the second nearer the dock, both on the valley
      // floor by the route.
      expect(dist(nearA.at, m.lock.pos)).toBeLessThan(dist(nearA.at, m.dock.pos));
      expect(dist(nearB.at, m.dock.pos)).toBeLessThan(dist(nearB.at, m.lock.pos));
      for (const c of p.crossings) {
        expect(distToPolyline(c.at, m.route)).toBeLessThan(0.5);
        expect(distToPolyline(c.at, p.points)).toBeLessThan(0.5);
        expect(crossingAngle(p.points, c)).toBeLessThanOrEqual(PATH_CROSS_TOLERANCE);
        expect(Math.abs(m.hm.groundAt(c.at.x, c.at.z) - m.H)).toBeLessThan(0.6);
      }
      // It never crosses the supply or outflow canal.
      for (const q of p.points) {
        for (const f of m.feeder) expect(dist(q, f)).toBeGreaterThan(3);
        for (const f of m.outflow) expect(dist(q, f)).toBeGreaterThan(3);
      }
    });

    it(`seed ${seed}: keeps clear of the lock, the dock, the buildings and every tree (AC-6)`, () => {
      const m = mapOf(seed);
      const p = pathOf(seed);
      for (const q of p.points) {
        expect(dist(q, m.lock.pos)).toBeGreaterThan(5);
        expect(dist(q, m.dock.pos)).toBeGreaterThan(7);
        for (const h of m.village.houses)
          expect(distToRect(q, h)).toBeGreaterThan(HOUSE_CLEAR * 0.99);
      }
      for (const t of m.trees) expect(distToPolyline(t, p.points)).toBeGreaterThan(cfg.width / 2);
      for (const f of m.flowers) expect(distToPolyline(f, p.points)).toBeGreaterThan(cfg.width / 2);
      expect(checkPath(p, ctxOf(m), cfg)).toEqual([]);
    });
  }
});

describe('village path: helpers', () => {
  it('measures the radius of a bend through three points', () => {
    const r = 6;
    const at = (a: number): Pt => ({ x: Math.cos(a) * r, z: Math.sin(a) * r });
    expect(radiusThrough(at(0), at(0.4), at(0.8))).toBeCloseTo(6, 6);
    expect(radiusThrough({ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 2, z: 0 })).toBe(Infinity);
  });

  it('finds where a path crosses itself', () => {
    const z = [
      { x: 0, z: 0 },
      { x: 4, z: 0 },
      { x: 4, z: 4 },
      { x: 2, z: -2 },
    ];
    expect(selfCrossing(z)).toBe(true);
    expect(selfCrossing(z.slice(0, 3))).toBe(false);
  });

  it('measures the distance to a turned building footprint', () => {
    const h = { x: 0, z: 0, yaw: Math.PI / 2, w: 4, d: 2 };
    // Turned a quarter, the 4-wide ridge runs along z.
    expect(distToRect({ x: 0, z: 1.9 }, h)).toBe(0);
    expect(distToRect({ x: 2, z: 0 }, h)).toBeCloseTo(1, 6);
  });
});
