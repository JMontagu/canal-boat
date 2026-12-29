import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../src/core/config';
import { FEEDER_JOIN, generateMap, LOCK_LEVEL, STUB_SAMPLES } from '../src/core/mapgen';
import { dig, makeGame, straightLine, sharedMap } from './helpers';

describe('generateMap', () => {
  it('is deterministic for a seed', () => {
    const a = generateMap(5, 65);
    const b = generateMap(5, 65);
    expect(Array.from(a.hm.original)).toEqual(Array.from(b.hm.original));
    expect(a.lock.pos).toEqual(b.lock.pos);
  });

  it('differs between seeds', () => {
    const a = sharedMap(1, 65);
    const b = sharedMap(2, 65);
    expect(Array.from(a.hm.original)).not.toEqual(Array.from(b.hm.original));
  });

  it('puts a flat pad at the lock level under the lock and the dock', () => {
    const m = sharedMap(3);
    expect(m.hm.groundAt(m.lock.pos.x, m.lock.pos.z)).toBeCloseTo(LOCK_LEVEL, 3);
    expect(m.hm.groundAt(m.dock.pos.x, m.dock.pos.z)).toBeCloseTo(LOCK_LEVEL, 3);
    for (const s of m.stub) expect(m.hm.groundAt(s.x, s.z)).toBeCloseTo(LOCK_LEVEL, 1);
    expect(m.stub).toHaveLength(STUB_SAMPLES);
  });

  it('keeps the whole map inside the grid and the route inside the map', () => {
    const m = sharedMap(4);
    for (const p of m.route) expect(m.hm.inside(p)).toBe(true);
  });

  it('keeps the forgiving route within the slack below the lock level', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      const m = sharedMap(seed);
      for (const p of m.route) {
        const slack = LOCK_LEVEL + DEFAULT_CONFIG.canal.depth - m.hm.groundAt(p.x, p.z);
        expect(slack).toBeGreaterThan(0.4);
      }
    }
  });

  it('puts a hill above the lock level on the straight line from A to B', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const m = sharedMap(seed);
      expect(m.hm.groundAt(m.hill.x, m.hill.z)).toBeGreaterThan(LOCK_LEVEL + 2);
    }
  });
});

it('pounds AC-12: the hill’s crest is too high to cut on every seed the panel offers', () => {
  const { depth, maxCutting } = DEFAULT_CONFIG.canal;
  for (let seed = 1; seed <= 99; seed++) {
    const m = generateMap(seed, 129, {
      treeDensity: 0,
      flowerDensity: 0,
      path: { ...DEFAULT_CONFIG.path, enabled: false },
    });
    const crest = m.hm.groundAt(m.hill.x, m.hill.z) - m.H;
    // Past the limit the bed climbs, and the water stops where the bed meets its level.
    expect(crest, `seed ${seed}`).toBeGreaterThan(maxCutting + depth);
  }
});

describe('map playability across seeds', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    it(`seed ${seed}: the route fills to the dock and a straight dig stalls (pounds AC-12, bridges AC-12)`, () => {
      // With the village path on, which never blocks the route (village-path AC-7).
      const good = makeGame(seed, (c) => (c.path.enabled = true));
      expect(good.map.path).not.toBeNull();
      dig(good.game, good.map.route);
      expect(good.game.toggleLock()).toBe('opened');
      expect(good.game.lockRun.profile()?.connected).toBe(true);
      expect(good.game.lockRun.water.wetCount).toBe(good.game.lockRun.profile()?.bed.length);

      const bad = makeGame(seed);
      dig(bad.game, straightLine(bad.game));
      bad.game.toggleLock();
      expect(bad.game.lockRun.water.wetCount).toBeLessThan(bad.game.site.path.length);
      const wet = bad.game.lockRun.water.wetCount;
      expect(wet).toBeGreaterThan(STUB_SAMPLES);
    });
  }
});

describe('feeder canal', () => {
  it('runs from the map edge to the back of the lock, in order toward the lock', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const m = sharedMap(seed);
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
    const m = sharedMap(3);
    for (const p of m.feeder) expect(m.hm.groundAt(p.x, p.z)).toBeCloseTo(LOCK_LEVEL, 2);
    for (const p of m.chamber) expect(m.hm.groundAt(p.x, p.z)).toBeCloseTo(LOCK_LEVEL, 2);
  });

  it('is on the opposite side of the lock from the stub', () => {
    const m = sharedMap(2);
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
      const m = sharedMap(seed);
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
    const m = sharedMap(3);
    for (const p of m.outflow) expect(m.hm.groundAt(p.x, p.z)).toBeCloseTo(LOCK_LEVEL, 2);
  });
});
