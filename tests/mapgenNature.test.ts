import { describe, expect, it } from 'vitest';
import { FLOWER_COLORS } from '../src/core/nature';
import { generateMap, LOCK_LEVEL } from '../src/core/mapgen';
import { sharedMap } from './helpers';

describe('woodland and wildflowers', () => {
  const seeds = [1, 2, 3, 4, 5, 6];
  const m129 = (seed: number, opts = {}) => sharedMap(seed, 129, opts);
  const slopeOf = (hm: ReturnType<typeof generateMap>['hm'], x: number, z: number): number => {
    const dx = (hm.groundAt(x + 1, z) - hm.groundAt(x - 1, z)) / 2;
    const dz = (hm.groundAt(x, z + 1) - hm.groundAt(x, z - 1)) / 2;
    return Math.hypot(dx, dz);
  };

  it('follows the map seed: the same woods and flowers every time, different between seeds', () => {
    const a = generateMap(5, 129);
    const b = generateMap(5, 129);
    expect(a.trees).toEqual(b.trees);
    expect(a.flowers).toEqual(b.flowers);
    expect(m129(6).trees).not.toEqual(a.trees);
    expect(m129(6).flowers).not.toEqual(a.flowers);
  });

  it('starts with the village trees, drawn the way the village draws them, then the woodland', () => {
    const m = m129(3);
    m.village.trees.forEach((t, i) => {
      expect(m.trees[i]).toEqual({ x: t.x, z: t.z, seed: i * 17 + 5 });
    });
    expect(m.trees.length).toBeGreaterThan(m.village.trees.length + 100);
  });

  it('is thick on steep slopes and sparse, but not absent, on flat ground', () => {
    let flatTrees = 0;
    for (const seed of seeds) {
      const m = m129(seed);
      const hm = m.hm;
      const woods = m.trees.slice(m.village.trees.length);
      const count = [0, 0, 0, 0];
      const area = [0, 0, 0, 0];
      const bin = (s: number): number => (s < 0.05 ? 0 : s < 0.15 ? 1 : s < 0.3 ? 2 : 3);
      for (let x = -60; x < 60; x += 2)
        for (let z = -60; z < 60; z += 2) area[bin(slopeOf(hm, x, z))]! += 4;
      for (const t of woods) count[bin(slopeOf(hm, t.x, t.z))]!++;
      const density = count.map((c, i) => c / Math.max(1, area[i] as number));
      expect(density[3] as number).toBeGreaterThan((density[0] as number) * 8);
      expect(density[2] as number).toBeGreaterThan(density[1] as number);
      expect(density[1] as number).toBeGreaterThan(density[0] as number);
      flatTrees += count[0] as number;
    }
    expect(flatTrees).toBeGreaterThan(5);
  });

  it('is thicker up on the hills than down on the level', () => {
    for (const seed of seeds) {
      const m = m129(seed);
      const hm = m.hm;
      const woods = m.trees.slice(m.village.trees.length);
      let high = 0;
      let highArea = 0;
      let low = 0;
      let lowArea = 0;
      for (let x = -60; x < 60; x += 2) {
        for (let z = -60; z < 60; z += 2) {
          if (hm.groundAt(x, z) - LOCK_LEVEL > 3) highArea += 4;
          else if (Math.abs(hm.groundAt(x, z) - LOCK_LEVEL) < 1) lowArea += 4;
        }
      }
      for (const t of woods) {
        const h = hm.groundAt(t.x, t.z) - LOCK_LEVEL;
        if (h > 3) high++;
        else if (Math.abs(h) < 1) low++;
      }
      expect(high / highArea).toBeGreaterThan((low / lowArea) * 2);
    }
  });

  it('keeps off the lock, the dock, both supply canals, the village clearing and the edge', () => {
    for (const seed of seeds) {
      const m = m129(seed);
      const edge = m.hm.halfExtent;
      for (const t of m.trees.slice(m.village.trees.length)) {
        expect(Math.hypot(t.x - m.lock.pos.x, t.z - m.lock.pos.z)).toBeGreaterThan(14);
        expect(Math.hypot(t.x - m.dock.pos.x, t.z - m.dock.pos.z)).toBeGreaterThan(14);
        for (const f of [...m.feeder, ...m.outflow]) {
          expect(Math.hypot(t.x - f.x, t.z - f.z)).toBeGreaterThan(8.5);
        }
        expect(Math.hypot(t.x - m.village.center.x, t.z - m.village.center.z)).toBeGreaterThan(
          m.village.flatRadius + 2,
        );
        expect(Math.abs(t.x)).toBeLessThan(edge - 1.5);
        expect(Math.abs(t.z)).toBeLessThan(edge - 1.5);
      }
    }
  });

  it('scales with the density setting, and none at all leaves only the village trees', () => {
    const none = m129(4, { treeDensity: 0 });
    expect(none.trees).toHaveLength(none.village.trees.length);
    const half = m129(4, { treeDensity: 0.5 }).trees.length;
    const one = m129(4, { treeDensity: 1 }).trees.length;
    const two = m129(4, { treeDensity: 2 }).trees.length;
    expect(half).toBeLessThan(one);
    expect(two).toBeGreaterThan(one);
  });

  it('grows wildflowers in small patches on gentle ground, away from the canals and the village', () => {
    for (const seed of seeds) {
      const m = m129(seed);
      const patches = new Map<number, typeof m.flowers>();
      for (const f of m.flowers) patches.set(f.patch, [...(patches.get(f.patch) ?? []), f]);
      expect(patches.size).toBeGreaterThan(25);
      expect(patches.size).toBeLessThanOrEqual(40);
      for (const [, list] of patches) {
        expect(list.length).toBeGreaterThanOrEqual(7);
        expect(list.length).toBeLessThanOrEqual(15);
        const cx = list.reduce((t, f) => t + f.x, 0) / list.length;
        const cz = list.reduce((t, f) => t + f.z, 0) / list.length;
        for (const f of list) expect(Math.hypot(f.x - cx, f.z - cz)).toBeLessThan(3.6);
        expect(slopeOf(m.hm, cx, cz)).toBeLessThan(0.3);
      }
      for (const f of m.flowers) {
        expect(slopeOf(m.hm, f.x, f.z)).toBeLessThan(0.6);
        expect(f.color).toBeGreaterThanOrEqual(0);
        expect(f.color).toBeLessThan(FLOWER_COLORS.length);
        expect(Math.hypot(f.x - m.village.center.x, f.z - m.village.center.z)).toBeGreaterThan(
          m.village.flatRadius,
        );
        for (const c of [...m.feeder, ...m.outflow]) {
          expect(Math.hypot(f.x - c.x, f.z - c.z)).toBeGreaterThan(5);
        }
        expect(Math.hypot(f.x - m.lock.pos.x, f.z - m.lock.pos.z)).toBeGreaterThan(10);
      }
    }
  });

  it('mixes colours in the patches, and grows none when the density is zero', () => {
    const m = m129(2);
    expect(new Set(m.flowers.map((f) => f.color)).size).toBeGreaterThan(3);
    expect(m129(2, { flowerDensity: 0 }).flowers).toHaveLength(0);
    expect(m129(2, { flowerDensity: 2 }).flowers.length).toBeGreaterThan(m.flowers.length);
  });
});
