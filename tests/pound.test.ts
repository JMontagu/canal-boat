import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, type Config } from '../src/core/config';
import { bareGround } from '../src/core/bareGround';
import { bedAt, edgeOf } from '../src/core/earthworks';
import type { Game } from '../src/core/game';
import type { Pt } from '../src/core/heightmap';
import { STUB_SAMPLES } from '../src/core/mapgen';
import { TerrainMesh } from '../src/view/terrainMesh';
import { CanalWater } from '../src/view/waterMesh';
import {
  dig,
  finishDig,
  frame,
  landAhead,
  makeGame,
  settle,
  straightLine,
  surveyDig,
  surveyTo,
  swell,
} from './helpers';
import { trackFar } from '../src/core/towpath';

/** A game with a line dug 30 units ahead over that land. */
function dugOver(height: number, tweak?: (c: Config) => void): ReturnType<typeof makeGame> {
  const g = makeGame(7, tweak);
  landAhead(g.game, swell(height));
  surveyTo(g.game, 30);
  expect(g.game.approveSurvey()).toBe(true);
  finishDig(g.game);
  return g;
}

const bedOf = (game: Game): number[] =>
  game.site.path.samples.map((p) => game.site.hm.surfaceAt(p.x, p.z));

/**
 * The highest ground at a canal's edge beside sample `i`, on one side (+1 left). Ground is blended
 * from the corners of its grid cell, so a bank reaches its height up to a cell's diagonal (0.71)
 * outside the exact edge, where the blend dips under 0.1 below the water.
 */
function edgeHeight(game: Game, samples: readonly Pt[], i: number, side: number): number {
  const { hm } = game.site;
  const edge = edgeOf(DEFAULT_CONFIG.canal);
  const a = samples[Math.max(0, i - 1)] as Pt;
  const b = samples[Math.min(samples.length - 1, i + 1)] as Pt;
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const n = { x: (-(b.z - a.z) / len) * side, z: ((b.x - a.x) / len) * side };
  const p = samples[i] as Pt;
  const rim = hm.worldOf(hm.n - 1);
  let best = -Infinity;
  for (let d = edge; d <= edge + hm.spacing * Math.SQRT2 + 1e-9; d += 0.05) {
    const [x, z] = [p.x + n.x * d, p.z + n.z * d];
    // The outflow runs off the map, where there is no land beside it.
    if (Math.max(Math.abs(x), Math.abs(z)) > rim) return Infinity;
    best = Math.max(best, hm.surfaceAt(x, z));
  }
  return best;
}

describe('pounds: the water', () => {
  for (const [name, height] of [
    ['an embankment', -1.2],
    ['a cutting', 1.2],
    ['a climb', 4],
  ] as const) {
    it(`pounds AC-1: is level while filling, full and draining, over ${name}`, () => {
      const { game, cfg } = dugOver(height);
      const view = new CanalWater(game, cfg);
      game.toggleLock();
      let last = Infinity;
      const check = (): number => {
        view.update(frame({ cfg }));
        for (const y of view.surfaceY) expect(y).toBe(view.surfaceY[0]);
        return view.surfaceY[0] as number;
      };
      for (let i = 0; i < 20; i++) {
        game.update(0.1);
        expect(check()).toBeCloseTo(game.site.map.H + 0.02);
      }
      settle(game);
      expect(check()).toBeCloseTo(game.site.map.H + 0.02);
      game.toggleLock();
      for (let i = 0; i < 30; i++) {
        game.update(0.1);
        const y = check();
        expect(y).toBeLessThan(last);
        last = y;
      }
    });
  }

  it('pounds AC-6: runs on through a cutting, and AC-4: along an embankment', () => {
    for (const height of [1.4, -1.4]) {
      const { game } = dugOver(height);
      game.toggleLock();
      expect(game.lockRun.profile()?.wetCount).toBe(game.site.path.length);
    }
  });
});

describe('pounds: the bed and banks', () => {
  it('pounds AC-2: the bed is the canal’s depth below the water wherever the land is within limits', () => {
    for (const height of [-1.4, 0, 1.4]) {
      const { game, cfg, map } = dugOver(height);
      for (const b of bedOf(game)) expect(b).toBeCloseTo(map.H - cfg.canal.depth, 4);
    }
  });

  it('pounds AC-7: the bed climbs land too high to cut with no step, and the water stops there', () => {
    const { game, cfg, map } = dugOver(4);
    const bed = bedOf(game);
    expect(Math.max(...bed)).toBeGreaterThan(map.H + 1);
    // No steeper than the land itself, whose steepest is 1.5 times 4 over 5 units.
    for (let i = 1; i < bed.length; i++)
      expect(Math.abs((bed[i] as number) - (bed[i - 1] as number))).toBeLessThan(0.75);
    game.toggleLock();
    const wet = game.lockRun.water.wetCount;
    expect(wet).toBeGreaterThan(STUB_SAMPLES);
    expect(wet).toBeLessThan(game.site.path.length);
    expect(map.H - (bed[wet - 1] as number)).toBeGreaterThan(cfg.water.dryThreshold);
    expect(map.H - (bed[wet] as number)).toBeLessThanOrEqual(cfg.water.dryThreshold);
  });

  it('pounds AC-4: embanks low land, level on top, and on level land banks only the towpath', () => {
    const { game, cfg, map } = dugOver(-1.2);
    const i = STUB_SAMPLES + 28;
    const { hm, path } = game.site;
    const p = path.samples[i] as Pt;
    const h = map.lock.dir;
    const at = (d: number): number => hm.surfaceAt(p.x - h.z * d, p.z + h.x * d);
    const edge = edgeOf(cfg.canal);
    // The offside's top is level to its crest; the towpath's, on the other side, at its own height.
    for (const [k, crest, top] of [
      [1, edge + cfg.canal.embankTop, map.H],
      [-1, trackFar(edge, cfg.towpath), map.H + cfg.towpath.height],
    ] as const) {
      expect(at(k * 3.4)).toBeCloseTo(top, 1);
      expect(at(k * (crest + 1))).toBeCloseTo(top - 1 / cfg.canal.embankRun, 1);
      expect(at(k * (crest + (top - map.H + 1.2) * cfg.canal.embankRun + 1))).toBeCloseTo(
        map.H - 1.2,
        3,
      );
    }
    const level = dugOver(0).game.site.hm;
    for (let c = 0; c < level.surface.length; c++) {
      // Past the towpath's track, and its low bank, the land is as it was.
      if ((level.towpath[c] as number) < 1.5) continue;
      expect(level.surface[c] as number).toBeLessThanOrEqual((level.original[c] as number) + 0.31);
    }
    const q = level.surfaceAt(p.x - h.z * 4, p.z + h.x * 4);
    expect(q).toBeCloseTo(map.H, 4);
  });

  for (const seeds of [
    [1, 2, 3],
    [4, 5, 6],
    [7, 8, 9],
    [10, 11, 12],
  ]) {
    it(`pounds AC-3: both edges hold the water on full runs of seeds ${seeds.join(', ')}`, () => {
      for (const seed of seeds) {
        for (const straight of [false, true]) {
          const { game, map } = makeGame(seed);
          dig(game, straight ? straightLine(game) : map.route);
          game.toggleLock();
          const { samples } = game.site.path;
          const { wetCount } = game.lockRun.profile() as { wetCount: number };
          for (const [run, wet] of [
            [samples, Math.min(wetCount, samples.length)],
            [map.outflow, Math.max(0, wetCount - samples.length)],
          ] as const) {
            for (let i = 0; i < wet; i++)
              for (const side of [1, -1])
                expect(
                  edgeHeight(game, run, i, side),
                  `seed ${seed} ${straight ? 'straight' : 'route'} ${run === samples ? 'dug' : 'outflow'} ${i} side ${side}`,
                ).toBeGreaterThan(map.H - 1e-4);
          }
        }
      }
    });
  }
});

describe('pounds: deep drops', () => {
  it('pounds AC-5: blocks a line where the land falls below the limit, and it can’t be approved', () => {
    const { game, cfg, map } = makeGame(7);
    landAhead(game, swell(-2.5));
    surveyTo(game, 30);
    const plan = game.survey;
    expect(plan?.status).toBe('blocked');
    const at = plan?.blockedAt as Pt;
    const low = map.H - cfg.canal.maxEmbankment;
    expect(game.site.hm.groundAt(at.x, at.z)).toBeLessThan(low);
    for (const p of plan?.points ?? [])
      expect(game.site.hm.groundAt(p.x, p.z)).toBeGreaterThanOrEqual(low);
    expect(plan?.points.length).toBeGreaterThan(5);
    expect(game.approveSurvey()).toBe(false);
  });

  it('pounds AC-13: a new limit applies to the next line aimed, not to one dug', () => {
    const { game, cfg } = dugOver(-1.2);
    const ground = Float32Array.from(game.site.hm.surface);
    cfg.canal.maxEmbankment = 0.5;
    game.update(0.1);
    expect(game.site.hm.surface).toEqual(ground);
    game.undo();
    surveyTo(game, 30);
    expect(game.survey?.status).toBe('blocked');
  });
});

describe('pounds: undo, redo and live settings', () => {
  it('pounds AC-11: undo restores the land exactly, and redo the same earthworks', () => {
    for (const height of [-1.3, 1.3, 4]) {
      const g = makeGame(7);
      landAhead(g.game, swell(height));
      // Level the ground the stub stands in with the land just set.
      g.game.site.pound.undig(0);
      const before = Float32Array.from(g.game.site.hm.surface);
      surveyTo(g.game, 30);
      g.game.approveSurvey();
      finishDig(g.game);
      const dug = Float32Array.from(g.game.site.hm.surface);
      expect(dug).not.toEqual(before);
      g.game.undo();
      expect(g.game.site.hm.surface).toEqual(before);
      g.game.redo();
      expect(g.game.site.hm.surface).toEqual(dug);
    }
  });

  it('pounds AC-13: a new cutting limit or slope reshapes the canal already dug, undo and all', () => {
    for (const [height, change] of [
      [3, (c: Config) => (c.canal.maxCutting = 4)],
      [-1.2, (c: Config) => (c.canal.embankRun = 3)],
      [-1.2, (c: Config) => (c.canal.embankTop = 2.5)],
      [1.2, (c: Config) => (c.canal.bankRun = 2)],
    ] as Array<[number, (c: Config) => void]>) {
      const { game, cfg } = dugOver(height);
      const old = Float32Array.from(game.site.hm.surface);
      const revision = game.site.revision;
      change(cfg);
      game.update(0.01);
      expect(game.site.hm.surface).not.toEqual(old);
      expect(game.site.revision).toBeGreaterThan(revision);
      // Just as if it had been dug with the new setting.
      const fresh = dugOver(height, change).game.site.hm;
      const end = game.site.path.samples[40] as Pt;
      expect(game.site.hm.surfaceAt(end.x, end.z)).toBeCloseTo(fresh.surfaceAt(end.x, end.z), 5);
      const reshaped = Float32Array.from(game.site.hm.surface);
      game.undo();
      const { hm, path } = game.site;
      const far = path.end as Pt;
      for (let i = 0; i < hm.surface.length; i++) {
        const d = Math.hypot(
          hm.worldOf(i % hm.n) - far.x,
          hm.worldOf(Math.floor(i / hm.n)) - far.z,
        );
        if (d > 8 && d < 25) {
          const x = hm.worldOf(i % hm.n) - far.x;
          const z = hm.worldOf(Math.floor(i / hm.n)) - far.z;
          const ahead = x * game.site.map.lock.dir.x + z * game.site.map.lock.dir.z;
          if (ahead > 8) expect(hm.surface[i]).toBe(hm.original[i]);
        }
      }
      game.redo();
      expect(hm.surface).toEqual(reshaped);
    }
  });

  it('pounds, Tuning: waits until the water has drained', () => {
    const { game, cfg } = dugOver(1.2);
    game.toggleLock();
    game.update(1);
    const ground = Float32Array.from(game.site.hm.surface);
    cfg.canal.maxCutting = 0.2;
    game.update(1);
    expect(game.site.hm.surface).toEqual(ground);
    game.toggleLock();
    for (let i = 0; i < 100; i++) game.update(0.1);
    expect(game.site.hm.surface).not.toEqual(ground);
  });

  it('reads the bed from the land alone', () => {
    const { game, cfg, map } = makeGame(3);
    surveyDig(game, map.route[8] as Pt);
    const s = { level: map.H, canal: cfg.canal };
    for (const p of game.site.path.samples)
      expect(game.site.hm.surfaceAt(p.x, p.z)).toBeCloseTo(
        bedAt(game.site.hm.groundAt(p.x, p.z), s),
        4,
      );
  });
});

describe('pounds: the canal is always bare earth', () => {
  it('pounds AC-19: over land at any height, bed and banks are soil with no grass, and undo grows it back', () => {
    // At -1 the bed lies just where the land was.
    for (const height of [-1.4, -1, -0.7, -0.3, 0, 1.2, 4]) {
      const { game, cfg } = dugOver(height);
      const { hm, path } = game.site;
      const terrain = new TerrainMesh(hm);
      const channel = terrain.mesh.geometry.getAttribute('aChannel');
      const bare = bareGround(game.site, cfg, game.time);
      const dug = path.samples.slice(STUB_SAMPLES);
      const inCanal: number[] = [];
      for (let idx = 0; idx < hm.surface.length; idx++) {
        const p = { x: hm.worldOf(idx % hm.n), z: hm.worldOf(Math.floor(idx / hm.n)) };
        if (Math.min(...dug.map((q) => Math.hypot(q.x - p.x, q.z - p.z))) <= edgeOf(cfg.canal))
          inCanal.push(idx);
      }
      expect(inCanal.length).toBeGreaterThan(400);
      for (const idx of inCanal) {
        expect(channel.getX(idx)).toBeGreaterThan(0.33);
        expect(bare[idx]).toBe(1);
      }
      game.undo();
      terrain.sync();
      const ahead = inCanal.filter((idx) => hm.channel[idx] === 0);
      expect(ahead.length).toBeGreaterThan(300);
      for (const idx of ahead) expect(channel.getX(idx)).toBe(0);
    }
  });

  // On seed 1 a ramp keeps a little of the shape it had before the canal was dug past it, until the
  // next time the ground is worked out: so it was before any of this, and it is left alone.
  it.each([3, 7, 11])(
    'look-and-feel AC-30: seed %i has the ground it would have if it were worked out afresh',
    (seed) => {
      const { game, cfg, map } = makeGame(seed, (c) => void (c.path.enabled = true));
      const { hm, pound, path } = game.site;
      const ground = () => [hm.surface, hm.channel, hm.towpath].map((a) => Float32Array.from(a));
      const same = (): void => {
        const now = ground();
        // A setting there and back: the ground is worked out from nothing twice.
        const was = cfg.canal.embankTop;
        cfg.canal.embankTop = was + 0.2;
        pound.follow();
        cfg.canal.embankTop = was;
        pound.follow();
        expect(ground()).toEqual(now);
      };
      for (let k = 12; k < map.route.length; k += 24) {
        surveyDig(game, map.route[k] as Pt);
        game.update(5);
        if (k % 48 === 12) same();
      }
      expect(path.length).toBeGreaterThan(40);
      same();
      game.undo();
      same();
    },
  );
});
