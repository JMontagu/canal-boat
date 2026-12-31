import { describe, expect, it } from 'vitest';
import { BareGround, bareGround, grows } from '../src/core/bareGround';
import { CLEARABLE_KINDS } from '../src/core/clearables';
import type { Config } from '../src/core/config';
import { onDeck } from '../src/core/footpath';
import { scatterGrass } from '../src/core/grass';
import type { Game } from '../src/core/game';
import type { Pt } from '../src/core/heightmap';
import { finishDig, makeGame, walledGame } from './helpers';

/** A tuft is placed to the nearest grid point, so its edge may be this far off what it keeps off. */
const SLACK = 0.36;

const withNature = (c: Config): void => {
  c.nature.treeDensity = 1;
  c.nature.flowerDensity = 1;
  c.path.enabled = true;
};

/** The tufts growing on the game's site at its time now. */
function growing(game: Game, cfg: Config): Pt[] {
  const { site } = game;
  const bare = bareGround(site, cfg, game.time);
  return scatterGrass(site.hm, site.map.seed, cfg.nature).filter((t) =>
    grows(site.hm, bare, t.x, t.z),
  );
}

/** Dig survey lines along the map's guaranteed route, as the fingerprint does. */
function digRoute(game: Game, route: readonly Pt[], every = 7, upTo = route.length): void {
  for (let i = 5; i < upTo; i += every) {
    if (!game.beginSurvey(game.site.path.end as Pt)) break;
    game.updateSurvey(route[i] as Pt);
    if (!game.approveSurvey()) {
      game.cancelSurvey();
      continue;
    }
    finishDig(game);
  }
}

/** The height map's grid points, by index, where `inside` holds. */
function gridNear(game: Game, inside: (p: Pt) => boolean): number[] {
  const { hm } = game.site;
  const out: number[] = [];
  for (let iz = 0; iz < hm.n; iz++) {
    for (let ix = 0; ix < hm.n; ix++) {
      if (inside({ x: hm.worldOf(ix), z: hm.worldOf(iz) })) out.push(iz * hm.n + ix);
    }
  }
  return out;
}

function distToLine(p: Pt, line: readonly Pt[]): number {
  let best = Infinity;
  for (let i = 1; i < line.length; i++)
    best = Math.min(best, distToSeg(p, line[i - 1] as Pt, line[i] as Pt));
  return line.length === 1 ? Math.hypot(p.x - (line[0] as Pt).x, p.z - (line[0] as Pt).z) : best;
}

function distToSeg(p: Pt, a: Pt, b: Pt): number {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const len2 = abx * abx + abz * abz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / len2));
  return Math.hypot(p.x - (a.x + abx * t), p.z - (a.z + abz * t));
}

/** The middle line of each part of each holding wall, and when that part starts to rise. */
const wallLines = (game: Game): Array<{ a: Pt; b: Pt; t0: number }> =>
  game.site.walls.runs.flatMap((run) => {
    const mid = run.map((p) => ({
      x: (p.earth.x + p.outer.x) / 2,
      z: (p.earth.z + p.outer.z) / 2,
    }));
    return run.slice(1).map((_, k) => ({
      a: mid[k] as Pt,
      b: mid[k + 1] as Pt,
      t0: game.site.walls.startOf((run[k] as { i: number }).i),
    }));
  });

describe('nature-and-clearing AC-14: where grass never grows', () => {
  for (let seed = 1; seed <= 12; seed++) {
    it(`seed ${seed}: no tuft on the path, its scars, the canal, walls, bridges, the lock, dock or buildings`, () => {
      const { game, cfg, map } = makeGame(seed, withNature);
      digRoute(game, map.route);
      game.update(5); // everything the masons began has risen
      const { site } = game;
      const tufts = growing(game, cfg);
      expect(tufts.length).toBeGreaterThan(1000);
      const half = cfg.canal.width / 2;
      const canal = [site.path.samples, map.feeder, map.outflow, map.chamber];
      const scars = site.footpath.stretches.filter((s) => s.kind === 'old').map((s) => s.points);
      for (const t of tufts) {
        for (const line of canal)
          if (line.length) expect(distToLine(t, line)).toBeGreaterThan(half);
        expect(distToLine(t, site.footpath.points)).toBeGreaterThan(cfg.path.width / 2 - SLACK);
        for (const scar of scars)
          expect(distToLine(t, scar)).toBeGreaterThan(cfg.path.width / 2 - SLACK);
        for (const b of site.footpath.bridges) expect(onDeck(t, b, -SLACK)).toBe(false);
        for (const { a, b } of wallLines(game)) expect(distToSeg(t, a, b)).toBeGreaterThan(0.1);
        expect(Math.hypot(t.x - map.lock.pos.x, t.z - map.lock.pos.z)).toBeGreaterThan(4);
        expect(Math.hypot(t.x - map.dock.pos.x, t.z - map.dock.pos.z)).toBeGreaterThan(6);
        for (const h of map.village.houses) {
          expect(Math.hypot(t.x - h.x, t.z - h.z)).toBeGreaterThan(h.radius - SLACK);
        }
      }
    }, 60_000);
  }

  it('grows over a re-route’s old line when the scar strength is 0', () => {
    const { game, cfg, map } = makeGame(7, withNature);
    digRoute(game, map.route);
    game.update(5);
    const old = game.site.footpath.stretches.filter((s) => s.kind === 'old');
    expect(old.length).toBeGreaterThan(0);
    const onScar = (tufts: Pt[]): number =>
      tufts.filter((t) =>
        old.some((s) => distToLine(t, s.points.slice(1, -1)) < cfg.path.width / 2 - 0.3),
      ).length;
    expect(onScar(growing(game, cfg))).toBe(0);
    cfg.path.scarStrength = 0;
    expect(onScar(growing(game, cfg))).toBeGreaterThan(0);
  }, 60_000);
});

describe('nature-and-clearing AC-15: the works take the grass as the ground changes', () => {
  it('is not a kind the works clear, and the survey leaves it alone', () => {
    expect(CLEARABLE_KINDS as readonly string[]).not.toContain('grass');
    const { game, cfg, map } = makeGame(7, withNature);
    const before = bareGround(game.site, cfg, game.time);
    game.beginSurvey(game.site.path.end as Pt);
    game.updateSurvey(map.route[30] as Pt);
    expect(bareGround(game.site, cfg, game.time)).toEqual(before);
    game.cancelSurvey();
  });

  it('goes where the crew digs, as the cut reaches it', () => {
    const { game, cfg, map } = makeGame(7);
    const end = map.route[40] as Pt;
    const nearEnd = (tufts: Pt[]): number =>
      tufts.filter((t) => Math.hypot(t.x - end.x, t.z - end.z) < 0.6).length;
    const start = nearEnd(growing(game, cfg));
    expect(start).toBeGreaterThan(0);
    game.beginSurvey(game.site.path.end as Pt);
    game.updateSurvey(end);
    expect(game.approveSurvey()).toBe(true);
    // Part way: some of the line is dug, its far end not yet.
    for (let t = 0; t < 30 && game.site.path.length < 12; t += 0.05) game.update(0.05);
    expect(game.phase).toBe('digging');
    expect(nearEnd(growing(game, cfg))).toBe(start);
    finishDig(game);
    expect(nearEnd(growing(game, cfg))).toBe(0);
  });

  it('goes under a holding wall when it starts to rise, not before', () => {
    const { game, cfg } = walledGame();
    const { site } = game;
    const walls = wallLines(game);
    const under = (w: { a: Pt; b: Pt }): number[] =>
      gridNear(game, (p) => distToSeg(p, w.a, w.b) <= 0.3);
    // Most of a wall stands on ground already bare, by the slope or the house.
    const wall = walls.find((w) => {
      const before = bareGround(site, cfg, w.t0 - 0.01);
      return under(w).some((k) => before[k] === 0);
    });
    expect(wall).toBeDefined();
    if (!wall) return;
    const after = bareGround(site, cfg, wall.t0 + 0.01);
    expect(under(wall).every((k) => after[k] === 1)).toBe(true);
  });

  it('goes under a path bridge as it rises, and off a re-routed stretch as it is laid', () => {
    const { game, cfg, map } = makeGame(7, withNature);
    const { site } = game;
    for (let i = 5; i < map.route.length && site.footpath.bridges.length === 0; i += 7) {
      digRoute(game, map.route.slice(0, i + 1), 7, i + 1);
    }
    const bridge = site.footpath.bridges[0];
    expect(bridge).toBeDefined();
    if (!bridge) return;
    const deck = gridNear(game, (p) => onDeck(p, bridge));
    const before = bareGround(site, cfg, bridge.t0 - 0.01);
    const after = bareGround(site, cfg, bridge.t0 + 0.01);
    expect(deck.some((k) => before[k] === 0)).toBe(true);
    expect(deck.every((k) => after[k] === 1)).toBe(true);
    // A stretch may be laid wholly over ground the canal has already bared: take one that isn't.
    const fresh = site.footpath.stretches.find(
      (s) =>
        s.kind === 'fresh' &&
        gridNear(game, (p) => distToLine(p, s.points.slice(1, -1)) < 0.3).some(
          (k) => bareGround(site, cfg, s.start - 0.01)[k] === 0,
        ),
    );
    expect(fresh).toBeDefined();
    if (fresh) {
      const line = gridNear(game, (p) => distToLine(p, fresh.points.slice(1, -1)) < 0.3);
      const unlaid = bareGround(site, cfg, fresh.start - 0.01);
      const laid = bareGround(site, cfg, fresh.t0 + 5);
      expect(line.some((k) => unlaid[k] === 0)).toBe(true);
      expect(line.every((k) => laid[k] === 1)).toBe(true);
    }
  }, 60_000);

  it('comes back exactly on undo, and goes again on redo', () => {
    const { game, cfg, map } = makeGame(7, withNature);
    digRoute(game, map.route, 7, 20);
    game.update(5);
    const before = bareGround(game.site, cfg, game.time);
    digRoute(game, map.route.slice(0, 60), 30, 60);
    game.update(5);
    const after = bareGround(game.site, cfg, game.time);
    expect(after).not.toEqual(before);
    expect(game.undo()).toBe(true);
    expect(bareGround(game.site, cfg, game.time)).toEqual(before);
    expect(game.redo()).toBe(true);
    game.update(5);
    expect(bareGround(game.site, cfg, game.time)).toEqual(after);
  }, 60_000);

  it.each([3, 7])(
    'look-and-feel AC-25, AC-30: seed %i, followed as it changes, is the same as worked out afresh',
    (seed) => {
      const { game, cfg, map } = makeGame(seed, withNature);
      const { site } = game;
      const ground = new BareGround(site);
      const held = Uint8Array.from(ground.bare);
      let checks = 0;
      const follow = (): void => {
        const changed = ground.update(cfg, game.time);
        for (const i of changed) held[i] = ground.bare[i] as number;
        // What it says has changed is all that has.
        expect(held).toEqual(ground.bare);
        expect(ground.bare).toEqual(bareGround(site, cfg, game.time));
        checks++;
      };
      for (let k = 12; k < map.route.length; k += 24) {
        if (!game.beginSurvey(site.path.end as Pt)) break;
        game.updateSurvey(map.route[k] as Pt);
        if (!game.approveSurvey()) game.cancelSurvey();
        for (let t = 0; t < 400 && game.working; t++) {
          game.update(0.1);
          if (t % 4 === 0) follow();
        }
        follow();
      }
      expect(site.footpath.bridges.length).toBeGreaterThan(0);
      cfg.path.scarStrength = 0;
      follow();
      cfg.path.width += 0.5;
      follow();
      while (game.undo()) follow();
      while (game.redo()) follow();
      expect(checks).toBeGreaterThan(40);
    },
  );
});
