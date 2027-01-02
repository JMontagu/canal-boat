import { describe, expect, it } from 'vitest';
import type { Game } from '../src/core/game';
import { Opening } from '../src/core/opening';
import { BoatView } from '../src/view/boatView';
import { BoatWaterView } from '../src/view/boatWaterView';
import { frame, makeGame } from './helpers';
import { playRoute } from './playRoute';

const STEP = 0.1;

const start = (seed: number) =>
  makeGame(seed, (c) => {
    c.nature.treeDensity = 1;
    c.nature.flowerDensity = 1;
    c.path.enabled = true;
  });

/** What the game holds before anything is dug. */
const state = (game: Game): string => {
  const { site, lockRun } = game;
  const { boat, water, trail } = lockRun;
  return JSON.stringify([
    [game.phase, game.time, game.sealPoint, game.undo(), game.redo()],
    [site.revision, boat.s, boat.moving, boat.alpha, water.state, trail.strength],
  ]);
};

describe('opening AC-13: it leaves no trace in the game', () => {
  for (let seed = 1; seed <= 12; seed++)
    it(`seed ${seed} plays through just as if there had been no opening`, () => {
      const plain = start(seed);
      /** The opening shown with this game, skipped at `skipAt`, in a game that runs as long. */
      const shown = (skipAt: number) => {
        const it = start(seed);
        const { game, cfg } = it;
        const opening = new Opening(cfg, () => ({ entry: -3 }));
        const views = [
          new BoatView(game, cfg, () => opening.boat),
          new BoatWaterView(game, () => opening.boat),
        ];
        let steps = 0;
        for (; !opening.done; steps++) {
          if (opening.time >= skipAt) opening.skip();
          opening.update(STEP);
          game.update(STEP);
          for (const v of views) v.update(frame({ cfg, dt: STEP, time: opening.time }));
        }
        return { ...it, steps };
      };
      const after = [shown(Infinity), shown(3)];
      // A game left alone for as long is in the same state.
      for (const { game, steps } of after) {
        const idle = start(seed).game;
        for (let i = 0; i < steps; i++) idle.update(STEP);
        expect(state(game)).toBe(state(idle));
      }
      const route = playRoute(plain.game, plain.map, seed);
      expect(route.length).toBeGreaterThan(3);
      for (const { game, map } of after) expect(playRoute(game, map, seed)).toEqual(route);
    });
});
