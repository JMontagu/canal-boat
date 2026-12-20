import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../src/core/config';
import { FLOWER_COLORS } from '../src/core/nature';
import {
  FEEDER_JOIN,
  generateMap,
  LOCK_LEVEL,
  STUB_SAMPLES,
  VILLAGE_BLEND,
  VILLAGE_FLAT,
} from '../src/core/mapgen';
import { dig, makeGame, straightLine } from './helpers';

describe('generateMap', () => {
  it('is deterministic for a seed', () => {
    const a = generateMap(5, 65);
    const b = generateMap(5, 65);
    expect(Array.from(a.hm.original)).toEqual(Array.from(b.hm.original));
    expect(a.lock.pos).toEqual(b.lock.pos);
  });

  it('differs between seeds', () => {
    const a = generateMap(1, 65);
    const b = generateMap(2, 65);
    expect(Array.from(a.hm.original)).not.toEqual(Array.from(b.hm.original));
  });

  it('puts a flat pad at the lock level under the lock and the dock', () => {
    const m = generateMap(3);
    expect(m.hm.groundAt(m.lock.pos.x, m.lock.pos.z)).toBeCloseTo(LOCK_LEVEL, 3);
    expect(m.hm.groundAt(m.dock.pos.x, m.dock.pos.z)).toBeCloseTo(LOCK_LEVEL, 3);
    for (const s of m.stub) expect(m.hm.groundAt(s.x, s.z)).toBeCloseTo(LOCK_LEVEL, 1);
    expect(m.stub).toHaveLength(STUB_SAMPLES);
  });

  it('keeps the whole map inside the grid and the route inside the map', () => {
    const m = generateMap(4);
    for (const p of m.route) expect(m.hm.inside(p)).toBe(true);
  });

  it('keeps the forgiving route within the slack below the lock level', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      const m = generateMap(seed);
      for (const p of m.route) {
        const slack = LOCK_LEVEL + DEFAULT_CONFIG.canal.depth - m.hm.groundAt(p.x, p.z);
        expect(slack).toBeGreaterThan(0.4);
      }
    }
  });

  it('puts a hill above the lock level on the straight line from A to B', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const m = generateMap(seed);
      expect(m.hm.groundAt(m.hill.x, m.hill.z)).toBeGreaterThan(LOCK_LEVEL + 2);
    }
  });
});

describe('map playability across seeds', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    it(`seed ${seed}: the route fills to the dock and a straight dig stalls`, () => {
      // With the village path on, which never blocks the route (village-path AC-7).
      const good = makeGame(seed, (c) => (c.path.enabled = true));
      expect(good.map.path).not.toBeNull();
      dig(good.game, good.map.route);
      expect(good.game.toggleLock()).toBe('opened');
      expect(good.game.profile()?.connected).toBe(true);
      expect(good.game.water.wetCount).toBe(good.game.profile()?.bed.length);

      const bad = makeGame(seed);
      dig(bad.game, straightLine(bad.game));
      bad.game.toggleLock();
      expect(bad.game.water.wetCount).toBeLessThan(bad.game.path.length);
      const wet = bad.game.water.wetCount;
      expect(wet).toBeGreaterThan(STUB_SAMPLES);
    });
  }
});

describe('feeder canal', () => {
  it('runs from the map edge to the back of the lock, in order toward the lock', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const m = generateMap(seed);
      const edge = m.hm.halfExtent;
      const first = m.feeder[0] as { x: number; z: number };
      expect(Math.max(Math.abs(first.x), Math.abs(first.z))).toBeGreaterThan(edge - 1.5);
      const last = m.feeder[m.feeder.length - 1] as { x: number; z: number };
      expect(Math.hypot(last.x - m.lock.pos.x, last.z - m.lock.pos.z)).toBeCloseTo(FEEDER_JOIN, 1);
      const d = m.feeder.map((p) => Math.hypot(p.x - m.lock.pos.x, p.z - m.lock.pos.z));
      for (let i = 1; i < d.length; i++) expect(d[i] as number).toBeLessThan(d[i - 1] as number);
      for (const p of m.feeder) expect(m.hm.inside(p)).toBe(true);
    }
  });

  it('lies on flat ground at the lock level so the canal is always full', () => {
    const m = generateMap(3);
    for (const p of m.feeder) expect(m.hm.groundAt(p.x, p.z)).toBeCloseTo(LOCK_LEVEL, 2);
    for (const p of m.chamber) expect(m.hm.groundAt(p.x, p.z)).toBeCloseTo(LOCK_LEVEL, 2);
  });

  it('is on the opposite side of the lock from the stub', () => {
    const m = generateMap(2);
    const f = m.feeder[0] as { x: number; z: number };
    const s = m.stub[0] as { x: number; z: number };
    const toF = { x: f.x - m.lock.pos.x, z: f.z - m.lock.pos.z };
    const toS = { x: s.x - m.lock.pos.x, z: s.z - m.lock.pos.z };
    expect(toF.x * toS.x + toF.z * toS.z).toBeLessThan(0);
  });
});

describe('outflow canal', () => {
  it('starts at the dock and runs off the map edge, away from the dock', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const m = generateMap(seed);
      const first = m.outflow[0] as { x: number; z: number };
      expect(first).toEqual(m.dock.pos);
      const last = m.outflow[m.outflow.length - 1] as { x: number; z: number };
      expect(Math.max(Math.abs(last.x), Math.abs(last.z))).toBeGreaterThan(m.hm.halfExtent - 1.5);
      const d = m.outflow.map((p) => Math.hypot(p.x - m.dock.pos.x, p.z - m.dock.pos.z));
      for (let i = 1; i < d.length; i++) expect(d[i] as number).toBeGreaterThan(d[i - 1] as number);
      const dir = { x: last.x - first.x, z: last.z - first.z };
      expect(dir.x * m.dock.dir.x + dir.z * m.dock.dir.z).toBeGreaterThan(0);
      for (const p of m.outflow) expect(m.hm.inside(p)).toBe(true);
    }
  });

  it('lies on flat ground at the lock level', () => {
    const m = generateMap(3);
    for (const p of m.outflow) expect(m.hm.groundAt(p.x, p.z)).toBeCloseTo(LOCK_LEVEL, 2);
  });
});

describe('village', () => {
  const seeds = Array.from({ length: 40 }, (_, i) => i + 1);
  // A coarser grid is enough to check placement, and keeps these checks quick.
  const map = (seed: number) => generateMap(seed, 129);

  it('is the same for a seed and different between seeds', () => {
    const a = generateMap(5, 65).village;
    const b = generateMap(5, 65).village;
    expect(a).toEqual(b);
    expect(generateMap(6, 65).village.houses[0]).not.toEqual(a.houses[0]);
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

describe('woodland and wildflowers', () => {
  const seeds = [1, 2, 3, 4, 5, 6];
  const m129 = (seed: number, opts = {}) => generateMap(seed, 129, opts);
  const slopeOf = (hm: ReturnType<typeof generateMap>['hm'], x: number, z: number): number => {
    const dx = (hm.groundAt(x + 1, z) - hm.groundAt(x - 1, z)) / 2;
    const dz = (hm.groundAt(x, z + 1) - hm.groundAt(x, z - 1)) / 2;
    return Math.hypot(dx, dz);
  };

  it('follows the map seed: the same woods and flowers every time, different between seeds', () => {
    const a = m129(5);
    const b = m129(5);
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
