import { describe, expect, it } from 'vitest';
import { bareGround, grows } from '../src/core/bareGround';
import { CLEARABLE_KINDS } from '../src/core/clearables';
import type { Config } from '../src/core/config';
import { onDeck } from '../src/core/footpath';
import { scatterGrass } from '../src/core/grass';
import type { Game } from '../src/core/game';
import type { Pt } from '../src/core/heightmap';
import { wallOffset } from '../src/core/retaining';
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

/** Where the wall between canal samples `i` and `i + 1` stands, on its side. */
function wallLine(game: Game, cfg: Config, i: number, side: 1 | -1): [Pt, Pt] {
  const s = game.site.path.samples;
  const at = (k: number): Pt => {
    const a = s[Math.max(0, k - 1)] as Pt;
    const b = s[Math.min(s.length - 1, k + 1)] as Pt;
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const o = wallOffset(cfg.canal) * side;
    const p = s[k] as Pt;
    return { x: p.x - ((b.z - a.z) / len) * o, z: p.z + ((b.x - a.x) / len) * o };
  };
  return [at(i), at(Math.min(i + 1, s.length - 1))];
}

describe('nature-and-clearing AC-14: where grass never grows', () => {
  for (let seed = 1; seed <= 12; seed++) {
    it(`seed ${seed}: no tuft on the path, its scars, the canal, spoil, walls, bridges, the lock, dock or buildings`, () => {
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
        for (const p of site.piles)
          expect(Math.hypot(t.x - p.x, t.z - p.z)).toBeGreaterThan(p.radius - SLACK);
        for (const b of site.footpath.bridges) expect(onDeck(t, b, -SLACK)).toBe(false);
        for (const w of site.walls) {
          const [a, b] = wallLine(game, cfg, w.i, w.side);
          expect(distToSeg(t, a, b)).toBeGreaterThan(0.1);
        }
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

  it('goes under a retaining wall when it starts to rise, not before', () => {
    const { game, cfg: dug } = walledGame();
    const { site } = game;
    // A wall stands on the cut's bank, which is already bare from the digging. With the canal
    // widened live, the walls stand further out, on undug ground, where only the wall takes the
    // grass, once it starts to rise.
    const cfg = { ...dug, canal: { ...dug.canal, width: dug.canal.width + 3 } };
    const under = (i: number, side: 1 | -1): number[] => {
      const [a, b] = wallLine(game, cfg, i, side);
      return gridNear(game, (p) => distToSeg(p, a, b) <= 0.3);
    };
    const wall = site.walls.items.find((w) => {
      const before = bareGround(site, cfg, w.t0 - 0.01);
      return under(w.i, w.side).some((k) => before[k] === 0);
    });
    expect(wall).toBeDefined();
    if (!wall) return;
    const cells = under(wall.i, wall.side);
    const after = bareGround(site, cfg, wall.t0 + 0.01);
    expect(cells.every((k) => after[k] === 1)).toBe(true);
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
    const fresh = site.footpath.stretches.find((s) => s.kind === 'fresh');
    if (fresh) {
      const line = gridNear(game, (p) => distToLine(p, fresh.points.slice(1, -1)) < 0.3);
      const unlaid = bareGround(site, cfg, fresh.start - 0.01);
      const laid = bareGround(site, cfg, fresh.t0 + 5);
      expect(line.some((k) => unlaid[k] === 0)).toBe(true);
      expect(line.every((k) => laid[k] === 1)).toBe(true);
    }
  }, 60_000);

  it('goes under spoil', () => {
    const { game, cfg, map } = makeGame(7);
    digRoute(game, map.route, 7, 40);
    const pile = game.site.piles.items[0];
    expect(pile).toBeDefined();
    if (!pile) return;
    expect(grows(game.site.hm, bareGround(game.site, cfg, game.time), pile.x, pile.z)).toBe(false);
  });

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
});
