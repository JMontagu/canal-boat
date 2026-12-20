import { describe, expect, it } from 'vitest';
import { generateMap, LOCK_LEVEL, VILLAGE_BLEND, VILLAGE_FLAT } from '../src/core/mapgen';
import { sharedMap } from './helpers';

describe('village', () => {
  const seeds = Array.from({ length: 40 }, (_, i) => i + 1);
  // A coarser grid is enough to check placement, and keeps these checks quick.
  const map = (seed: number) => sharedMap(seed, 129);

  it('is the same for a seed and different between seeds', () => {
    const a = generateMap(5, 65).village;
    const b = generateMap(5, 65).village;
    expect(a).toEqual(b);
    expect(sharedMap(6, 65).village.houses[0]).not.toEqual(a.houses[0]);
  });

  it('has an inn, a church, three cottages and four houses around a green with a well', () => {
    const v = map(3).village;
    const count = (k: string): number => v.houses.filter((h) => h.kind === k).length;
    expect(count('inn')).toBe(1);
    expect(count('church')).toBe(1);
    expect(count('cottage')).toBe(3);
    expect(count('house')).toBe(4);
    expect(v.well).toEqual(v.center);
    expect(v.green).toBeGreaterThan(2);
    expect(v.trees.length).toBeGreaterThan(8);
    for (const h of v.houses) {
      expect(Math.hypot(h.x - v.center.x, h.z - v.center.z)).toBeGreaterThan(v.green + 2);
    }
  });

  it('stands on dead flat ground at the lock level, on every seed', () => {
    for (const seed of seeds) {
      const m = map(seed);
      const v = m.village;
      for (const h of v.houses) {
        const c = Math.cos(h.yaw);
        const s = Math.sin(h.yaw);
        for (const [lx, lz] of [
          [0, 0],
          [h.w / 2, h.d / 2],
          [-h.w / 2, h.d / 2],
          [h.w / 2, -h.d / 2],
          [-h.w / 2, -h.d / 2],
        ] as Array<[number, number]>) {
          const x = h.x + lx * c + lz * s;
          const z = h.z - lx * s + lz * c;
          expect(Math.abs(m.hm.groundAt(x, z) - LOCK_LEVEL), `seed ${seed}`).toBeLessThan(0.01);
        }
      }
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        for (const r of [3, 8, v.flatRadius - 0.5]) {
          const g = m.hm.groundAt(v.center.x + Math.cos(a) * r, v.center.z + Math.sin(a) * r);
          expect(Math.abs(g - LOCK_LEVEL)).toBeLessThan(0.01);
        }
      }
    }
  });

  it('keeps the village inside the map and clear of the lock, dock and both supply canals', () => {
    for (const seed of seeds) {
      const m = map(seed);
      const v = m.village;
      const edge = m.hm.halfExtent;
      for (const h of v.houses) {
        expect(Math.abs(h.x) + h.radius).toBeLessThan(edge - 4);
        expect(Math.abs(h.z) + h.radius).toBeLessThan(edge - 4);
        expect(Math.hypot(h.x - m.lock.pos.x, h.z - m.lock.pos.z)).toBeGreaterThan(h.radius + 12);
        expect(Math.hypot(h.x - m.dock.pos.x, h.z - m.dock.pos.z)).toBeGreaterThan(h.radius + 6);
        for (const f of [...m.feeder, ...m.outflow]) {
          expect(Math.hypot(h.x - f.x, h.z - f.z)).toBeGreaterThan(h.radius + 8);
        }
      }
    }
  });

  it('never gets near the guaranteed route to the dock, so it cannot block the canal', () => {
    for (const seed of seeds) {
      const m = map(seed);
      for (const h of m.village.houses) {
        for (const p of [...m.route, ...m.stub]) {
          expect(Math.hypot(h.x - p.x, h.z - p.z), `seed ${seed}`).toBeGreaterThan(h.radius + 14);
        }
      }
    }
  });

  it('leaves the straight line from the lock to the dock, and the hill, untouched', () => {
    for (const seed of seeds) {
      const m = map(seed);
      const a = m.lock.pos;
      const b = m.dock.pos;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const lineDist = (x: number, z: number): number => {
        const t = Math.max(
          0,
          Math.min(1, ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / (len * len)),
        );
        return Math.hypot(x - (a.x + (b.x - a.x) * t), z - (a.z + (b.z - a.z) * t));
      };
      // The clearing and its blend back into the hills stay off the line, so it is unchanged.
      expect(lineDist(m.village.center.x, m.village.center.z)).toBeGreaterThan(
        VILLAGE_FLAT + VILLAGE_BLEND,
      );
      for (const h of m.village.houses) expect(lineDist(h.x, h.z)).toBeGreaterThan(h.radius + 8);
      expect(m.hm.groundAt(m.hill.x, m.hill.z)).toBeGreaterThan(LOCK_LEVEL + 2);
    }
  });

  it('puts every front door toward the green and keeps buildings from overlapping', () => {
    const corners = (
      h: (typeof generateMap extends (...a: never[]) => infer R
        ? R
        : never)['village']['houses'][number],
    ): Array<[number, number]> => {
      const c = Math.cos(h.yaw);
      const s = Math.sin(h.yaw);
      return (
        [
          [h.w / 2, h.d / 2],
          [-h.w / 2, h.d / 2],
          [-h.w / 2, -h.d / 2],
          [h.w / 2, -h.d / 2],
        ] as Array<[number, number]>
      ).map(([lx, lz]) => [h.x + lx * c + lz * s, h.z - lx * s + lz * c]);
    };
    // Separating axis test for two rectangles, with a small margin between them.
    const overlap = (
      a: Array<[number, number]>,
      b: Array<[number, number]>,
      margin: number,
    ): boolean => {
      for (const rect of [a, b]) {
        for (let i = 0; i < 4; i++) {
          const p = rect[i] as [number, number];
          const q = rect[(i + 1) % 4] as [number, number];
          const ax = -(q[1] - p[1]);
          const az = q[0] - p[0];
          const len = Math.hypot(ax, az);
          const proj = (r: Array<[number, number]>): [number, number] => {
            const v = r.map(([x, z]) => (x * ax + z * az) / len);
            return [Math.min(...v), Math.max(...v)];
          };
          const [a0, a1] = proj(a);
          const [b0, b1] = proj(b);
          if (a1 + margin < b0 || b1 + margin < a0) return false;
        }
      }
      return true;
    };
    for (const seed of seeds) {
      const v = map(seed).village;
      for (const h of v.houses) {
        const front = { x: Math.sin(h.yaw), z: Math.cos(h.yaw) };
        expect((v.center.x - h.x) * front.x + (v.center.z - h.z) * front.z).toBeGreaterThan(0);
      }
      for (let i = 0; i < v.houses.length; i++) {
        for (let j = i + 1; j < v.houses.length; j++) {
          const a = v.houses[i] as (typeof v.houses)[number];
          const b = v.houses[j] as (typeof v.houses)[number];
          expect(
            overlap(corners(a), corners(b), 0.4),
            `seed ${seed}: ${a.kind} and ${b.kind}`,
          ).toBe(false);
        }
      }
    }
  });
});
