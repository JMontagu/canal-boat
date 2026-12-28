import { describe, expect, it } from 'vitest';
import { CanalPath } from '../src/core/canal';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { bedAt, edgeOf } from '../src/core/earthworks';
import { distToRect } from '../src/core/geometry';
import { Heightmap, type Pt } from '../src/core/heightmap';
import type { House } from '../src/core/mapgen';
import { Pound } from '../src/core/pound';
import { hasRoom, LOCK_GROUND } from '../src/core/room';
import { planRoute, type RouteContext } from '../src/core/routePlanner';
import { leastReach } from '../src/core/towpath';
import { finishDig, landAhead, makeGame, swell } from './helpers';

const LEVEL = 6;
const cfg = cloneConfig(DEFAULT_CONFIG);
const EDGE = edgeOf(cfg.canal);
const FAR = { pos: { x: 900, z: 900 }, dir: { x: 1, z: 0 } };

/** A straight run at `z`, heading east (`k` 1) or west (-1), a sample every half unit. */
const run = (z: number, k: 1 | -1, from = -20, to = 20): Pt[] =>
  Array.from({ length: (to - from) * 2 + 1 }, (_, i) => ({ x: k * (from + i / 2), z }));

/** Level land with nothing on it but the canals given. */
function open(samples: Pt[], outflow: Pt[] = []): RouteContext {
  const hm = new Heightmap(129, 0.5);
  hm.original.fill(LEVEL);
  hm.surface.fill(LEVEL);
  const village = { houses: [] as House[] } as RouteContext['map']['village'];
  return {
    samples,
    cfg,
    map: { hm, H: LEVEL, lock: FAR, dock: FAR, feeder: [], outflow, village },
  };
}

/** Is there room to pass the canals of `ctx` in a line along `z`, heading `k`? */
function passes(ctx: RouteContext, z: number, k: 1 | -1): boolean {
  const line = run(z, k, -12, 12);
  return line.slice(1).every((c, i) => hasRoom(ctx, c, line.slice(0, i + 1)));
}

describe('towpath AC-15: the protected width of a canal already there', () => {
  // The first canal heads east, so its towpath is to -z. Which sides face sets the distance.
  for (const [z, k, need, sides] of [
    [1, -1, 5.5, 'bare side to bare side'],
    [1, 1, 7.05, 'the new towpath to the old bare side'],
    [-1, 1, 7.05, 'the new bare side to the old towpath'],
    [-1, -1, 7.7, 'towpath to towpath'],
  ] as const) {
    it(`blocks a line under ${need} off, ${sides}, and passes one just outside`, () => {
      const ctx = open(run(0, 1));
      expect(passes(ctx, z * (need - 0.05), k)).toBe(false);
      expect(passes(ctx, z * (need + 0.05), k)).toBe(true);
    });
  }

  for (const [k, need] of [
    [-1, 5],
    [1, 6.1],
  ] as const) {
    it(`guards the stone-lined canals out to ${need}`, () => {
      const ctx = open(run(20, 1, -20, -18), run(0, 1));
      expect(passes(ctx, need - 0.05, k)).toBe(false);
      expect(passes(ctx, need + 0.05, k)).toBe(true);
    });
  }

  it('stops a line that runs at a canal, short of it', () => {
    const ctx = open(run(0, 1));
    const line = Array.from({ length: 41 }, (_, i) => ({ x: 0, z: 20 - i / 2 }));
    const first = line.findIndex((c, i) => i > 0 && !hasRoom(ctx, c, line.slice(0, i)));
    const z = (line[first] as Pt).z;
    expect(z).toBeGreaterThanOrEqual(5);
    expect(z).toBeLessThanOrEqual(5.5);
  });

  it('never blocks carrying on from the canal end, however hard the turn', () => {
    for (const k of [1, -1]) {
      const r = cfg.canal.minRadius;
      const samples = run(0, 1);
      const step = 0.5 / r;
      // A U-turn and a little more at the least radius, on from the end.
      for (let a = step; a < 1.2 * Math.PI; a += step) {
        const c = { x: 20 + r * Math.sin(a), z: k * r * (1 - Math.cos(a)) };
        expect(hasRoom(open(samples), c), `turn ${k} at ${a}`).toBe(true);
        samples.push(c);
      }
    }
  });

  it('lets a line meet the outflow at the dock, and only there', () => {
    const outflow = run(0, 1, 0, 20);
    const at = (dock: Pt): boolean => {
      const ctx = open([...run(0, 1, -30, -10)], outflow);
      ctx.map.dock = { pos: dock, dir: { x: 1, z: 0 } };
      return hasRoom(ctx, { x: -3, z: 0 }, [{ x: -3.5, z: 0 }]);
    };
    expect(at({ x: 0, z: 0 })).toBe(true);
    expect(at(FAR.pos)).toBe(false);
  });
});

/** A house square to the canal's end on the towpath's side, its near wall `face` from the line. */
function besideHouse(face: number) {
  const { game } = makeGame(7);
  const { map, path } = game.site;
  landAhead(game, swell(0));
  const end = path.end as Pt;
  const h = map.lock.dir;
  const lat = face + 1.8;
  const house: House = {
    x: end.x + h.x * 12 + h.z * lat,
    z: end.z + h.z * 12 - h.x * lat,
    yaw: Math.atan2(-h.z, h.x),
    w: 4.6,
    d: 3.6,
    kind: 'house',
    radius: 3.2,
    seed: 5,
  };
  map.village.houses.push(house);
  const target = { x: end.x + h.x * 26, z: end.z + h.z * 26 };
  return { game, house, target, end, h };
}

describe('towpath AC-4: tight places', () => {
  it('narrows past a house, never below the least width, and leaves the house’s ground', () => {
    const { game, house, target, end, h } = besideHouse(5.1);
    game.beginSurvey(game.site.path.end as Pt);
    game.updateSurvey(target);
    expect(game.approveSurvey()).toBe(true);
    finishDig(game);
    const { hm } = game.site;
    let widest = 0;
    for (let i = 0; i < hm.towpath.length; i++) {
      const p = { x: hm.worldOf(i % hm.n), z: hm.worldOf(Math.floor(i / hm.n)) };
      if (distToRect(p, house) < 1) expect(hm.surface[i]).toBe(hm.original[i]);
      const along = (p.x - end.x) * h.x + (p.z - end.z) * h.z;
      const lat = (p.x - end.x) * h.z - (p.z - end.z) * h.x;
      const t = hm.towpath[i] as number;
      if (Math.abs(along - 12) < 1 && lat > 0 && t >= 0 && t <= 1) widest = Math.max(widest, lat);
    }
    // Narrower than its full 4.65 out, and at least the least track's 3.85, to the grid.
    expect(widest).toBeLessThan(4.3);
    expect(widest).toBeGreaterThan(leastReach(EDGE, cfg.towpath) - 0.5);
  });

  it('blocks a line with less room than that, at the pinch, and it can’t be approved', () => {
    const { game, house, target } = besideHouse(4.9);
    const plan = planRoute(game.site.route, target);
    expect(plan.status).toBe('blocked');
    expect(distToRect(plan.blockedAt as Pt, house)).toBeLessThan(5.5);
    game.beginSurvey(game.site.path.end as Pt);
    game.updateSurvey(target);
    expect(game.approveSurvey()).toBe(false);
  });

  it('keeps the least track clear of the lock’s stonework', () => {
    const at = (off: number): boolean => {
      const ctx = open(run(0, 1, -30, -10));
      ctx.map.lock = { pos: { x: 0, z: -off }, dir: { x: 1, z: 0 } };
      return hasRoom(ctx, { x: 0, z: 0 }, [{ x: -0.5, z: 0 }]);
    };
    const least = leastReach(EDGE, cfg.towpath) + LOCK_GROUND;
    expect(at(least - 0.05)).toBe(false);
    expect(at(least + 0.05)).toBe(true);
  });

  it('takes a change of the least width for the next line', () => {
    const { game, target } = besideHouse(4.9);
    game.site.route.cfg.towpath.minWidth = 0.6;
    expect(planRoute(game.site.route, target).status).toBe('ok');
  });
});

describe('towpath AC-16: two stretches as close as is allowed', () => {
  for (const [z, k, sides] of [
    [7.75, -1, 'towpath to towpath'],
    [7.1, 1, 'bare side to the old towpath'],
  ] as const) {
    it(`keeps both channels, holds both waters and keeps the track, ${sides}`, () => {
      const ctx = open([]);
      const { hm } = ctx.map;
      const path = new CanalPath();
      const pound = new Pound(hm, path, LEVEL, cfg, { houses: [], canals: [], discs: [] });
      // The first heads east at 0, its towpath toward -z, where the second is dug.
      for (const p of run(0, 1)) pound.dig(p);
      for (const p of run(-z, k)) pound.dig(p);
      const bed = bedAt(LEVEL, { level: LEVEL, canal: cfg.canal });
      const trackAt = (p: Pt): number =>
        hm.towpath[hm.index(Math.round(hm.gridX(p.x)), Math.round(hm.gridX(p.z)))] as number;
      for (let x = -10; x <= 10; x += 0.5) {
        for (const at of [0, -z]) expect(hm.surfaceAt(x, at)).toBeCloseTo(bed, 5);
        // The land between them stands at the water or above somewhere on each canal's side.
        for (const [from, to] of [
          [0, -z / 2],
          [-z / 2, -z],
        ] as const) {
          let top = -Infinity;
          for (let s = from; s >= to; s -= 0.1) top = Math.max(top, hm.surfaceAt(x, s));
          expect(top).toBeGreaterThanOrEqual(LEVEL - 1e-6);
        }
        // The least track of the older canal, and of the newer where it faces the older.
        const tracks = [-1, ...(k === -1 ? [1] : [])];
        for (const side of tracks) {
          const centre = side === -1 ? 0 : -z;
          for (const lat of [
            EDGE + cfg.towpath.verge + 0.25,
            leastReach(EDGE, cfg.towpath) - 0.25,
          ]) {
            const p = { x, z: centre + side * lat };
            expect(trackAt(p), `track at ${p.x}, ${p.z}`).toBeLessThanOrEqual(1);
            expect(hm.surfaceAt(p.x, p.z)).toBeGreaterThan(LEVEL + 0.1);
          }
        }
      }
    });
  }
});
