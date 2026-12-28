import { describe, expect, it } from 'vitest';
import { CanalPath } from '../src/core/canal';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { edgeOf } from '../src/core/earthworks';
import type { Game } from '../src/core/game';
import { distToPolyline, distToRect } from '../src/core/geometry';
import { Heightmap, type Pt } from '../src/core/heightmap';
import { KeepOut } from '../src/core/keepOut';
import type { House } from '../src/core/mapgen';
import { Pound } from '../src/core/pound';
import {
  dig,
  finishDig,
  landAhead,
  makeGame,
  raiseWalls,
  straightLine,
  surveyTo,
  swell,
  wallPosts,
} from './helpers';
import { leastReach } from '../src/core/towpath';

/** The grid points for which `on` holds: where each is, and its ground now and at first. */
function* ground(game: Game, on: (p: Pt) => boolean) {
  const { hm } = game.site;
  for (let idx = 0; idx < hm.surface.length; idx++) {
    const p = { x: hm.worldOf(idx % hm.n), z: hm.worldOf(Math.floor(idx / hm.n)) };
    if (on(p)) yield { p, now: hm.surface[idx] as number, was: hm.original[idx] as number };
  }
}

/** A line dug past a house where the land lies `height` from the water. */
function pastHouse(height: number): { game: Game; house: House } {
  const { game } = makeGame(7);
  const house = raiseWalls(game, height);
  surveyTo(game, 26);
  expect(game.approveSurvey()).toBe(true);
  finishDig(game);
  return { game, house };
}

describe('holding walls', () => {
  for (const [name, height] of [
    ['an embankment', -1.1],
    ['a cutting', 1.4],
  ] as const) {
    it(`pounds AC-8: hold ${name} off a house, and the ground past them is untouched`, () => {
      const { game, house } = pastHouse(height);
      const posts = wallPosts(game);
      expect(posts.length).toBeGreaterThan(5);
      for (const p of posts) {
        expect(distToRect(p.earth, house)).toBeLessThan(1.2);
        expect(distToRect(p.outer, house)).toBeLessThan(1.2);
        // It holds something up, and is founded in the ground on its low side.
        expect(p.top - p.foot).toBeGreaterThan(0.4);
        expect(p.foot).toBeLessThan(
          Math.min(
            game.site.hm.surfaceAt(p.outer.x, p.outer.z),
            game.site.hm.groundAt(p.outer.x, p.outer.z),
          ),
        );
      }
      let checked = 0;
      for (const g of ground(game, (p) => distToRect(p, house) < 1)) {
        expect(g.now).toBe(g.was);
        checked++;
      }
      expect(checked).toBeGreaterThan(50);
      // Behind the house, as seen from the canal, nothing is touched either.
      const line = game.site.path.samples;
      const far = distToPolyline(house, line) + house.d / 2;
      for (const g of ground(
        game,
        (p) => distToRect(p, house) < 3 && distToPolyline(p, line) > far,
      ))
        expect(g.now).toBe(g.was);
    });
  }

  it('pounds AC-8: none stand where no slope would reach anything', () => {
    const { game } = makeGame(7);
    landAhead(game, swell(-1.1));
    surveyTo(game, 26);
    game.approveSurvey();
    finishDig(game);
    expect(wallPosts(game)).toEqual([]);
  });

  for (const seeds of [
    [1, 2, 3, 4],
    [5, 6, 7, 8],
    [9, 10, 11, 12],
  ]) {
    it(`pounds AC-8: full runs of seeds ${seeds.join(', ')} have walls only by what must stay`, () => {
      for (const seed of seeds) {
        for (const straight of [false, true]) {
          const { game, map, cfg } = makeGame(seed);
          dig(game, straight ? straightLine(game) : map.route);
          const canals = [map.feeder, map.chamber, map.outflow, game.site.path.samples];
          for (const p of wallPosts(game)) {
            const least = leastReach(edgeOf(cfg.canal), cfg.towpath);
            const near = Math.min(
              Math.abs(distToPolyline(p.earth, game.site.path.samples) - least),
              ...map.village.houses.map((h) => distToRect(p.earth, h)),
              ...canals.map((c) => distToPolyline(p.earth, c) - edgeOf(cfg.canal)),
            );
            expect(near, `seed ${seed}`).toBeLessThan(1.2);
          }
          for (const h of map.village.houses)
            for (const g of ground(game, (p) => distToRect(p, h) < 1)) expect(g.now).toBe(g.was);
        }
      }
    });
  }

  it('pounds AC-8: slopes keep off the lock, the dock, and the supply and outflow canals', () => {
    const { game, map } = makeGame(7);
    const { pound } = game.site;
    const holds = (p: Pt): boolean =>
      (pound as unknown as { keepOut: KeepOut }).keepOut.holds(p, 100, p);
    for (const p of [map.lock.pos, map.dock.pos, ...map.chamber, ...map.feeder, ...map.outflow])
      expect(holds(p)).toBe(true);
    const mid = map.route[Math.floor(map.route.length / 2)] as Pt;
    expect(holds(mid)).toBe(false);
  });

  it('pounds AC-8: hold a slope off canal already dug', () => {
    // Land rising steeply to +z: the first canal, high up, is dry; the second runs below it.
    const hm = new Heightmap(129, 0.5);
    for (let idx = 0; idx < hm.original.length; idx++)
      hm.original[idx] = 6 + 2.5 + 0.35 * hm.worldOf(Math.floor(idx / hm.n));
    hm.surface.set(hm.original);
    const cfg = cloneConfig(DEFAULT_CONFIG);
    const pound = new Pound(hm, new CanalPath(), 6, cfg, { houses: [], canals: [], discs: [] });
    for (let x = -20; x <= 20; x += 0.5) pound.dig({ x, z: 7.75 });
    for (let x = 20; x >= -20; x -= 0.5) pound.dig({ x, z: 0 });
    const posts = pound.holdingWalls.flat();
    expect(posts.length).toBeGreaterThan(40);
    const edge = edgeOf(cfg.canal);
    for (const p of posts) {
      expect(p.i).toBeGreaterThan(80);
      expect(Math.abs(p.outer.z - 7.75)).toBeLessThan(leastReach(edge, cfg.towpath) + 0.8);
    }
    // The first canal's banks are as they were dug. (Near x = 20 the two count as one stretch, as
    // where a canal turns.)
    const alone = new Heightmap(129, 0.5, Float32Array.from(hm.original));
    const first = new Pound(alone, new CanalPath(), 6, cfg, { houses: [], canals: [], discs: [] });
    for (let x = -20; x <= 20; x += 0.5) first.dig({ x, z: 7.75 });
    for (let x = -15; x <= 10; x += 0.5)
      for (let z = 5; z <= 9; z += 0.5)
        expect(hm.surfaceAt(x, z)).toBeCloseTo(alone.surfaceAt(x, z), 5);
  });

  it('pounds AC-11: go with their line on undo, and redo brings back the same walls and ground', () => {
    for (const height of [-1.1, 1.4]) {
      const { game } = makeGame(7);
      raiseWalls(game, height);
      game.site.pound.undig(0);
      const before = Float32Array.from(game.site.hm.surface);
      surveyTo(game, 26);
      game.approveSurvey();
      finishDig(game);
      const { runs } = game.site.walls;
      const dug = Float32Array.from(game.site.hm.surface);
      game.undo();
      expect(game.site.hm.surface).toEqual(before);
      expect(wallPosts(game)).toEqual([]);
      game.redo();
      expect(game.site.hm.surface).toEqual(dug);
      expect(game.site.walls.runs).toEqual(runs);
      expect(wallPosts(game).every((p) => p.t0 === -Infinity)).toBe(true);
    }
  });

  it('pounds AC-13: a change of settings moves the walls with the slopes', () => {
    const { game } = pastHouse(1.4);
    const top = (): number => Math.max(...wallPosts(game).map((p) => p.top - p.foot));
    const { cfg } = game.site.route;
    const old = top();
    cfg.canal.maxCutting = 0.5;
    game.update(0.01);
    // Cut less deep, there is less to hold.
    expect(top()).toBeLessThan(old - 0.3);
    game.undo();
    expect(wallPosts(game)).toEqual([]);
  });
});
