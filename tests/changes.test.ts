import { describe, expect, it } from 'vitest';
import { builtWalls, clearedNature, cutCells, dugSamples, spoilPiles } from '../src/core/changes';
import type { WallSeg } from '../src/core/retaining';
import { makeGame } from './helpers';

describe('reversible changes', () => {
  it('cut cells revert to the old ground and apply the new', () => {
    const { game } = makeGame(7);
    const cells = Int32Array.from([100, 101]);
    const before = Float32Array.from([
      game.hm.surface[100] as number,
      game.hm.surface[101] as number,
    ]);
    const after = Float32Array.from([1, 2]);
    const c = cutCells(cells, before, after);
    c.apply(game);
    expect([game.hm.surface[100], game.hm.surface[101]]).toEqual([1, 2]);
    c.revert(game);
    expect(game.hm.surface[100]).toBe(before[0]);
    expect(game.hm.surface[101]).toBe(before[1]);
  });

  it('dug samples and spoil piles come off the end and go back on', () => {
    const { game } = makeGame(7);
    const n = game.path.length;
    const samples = [
      { x: 1, z: 1 },
      { x: 2, z: 2 },
    ];
    const dug = dugSamples(samples);
    dug.apply(game);
    expect(game.path.length).toBe(n + 2);
    dug.revert(game);
    expect(game.path.length).toBe(n);

    const piles = [{ x: 0, z: 0, radius: 1, height: 0.5 }];
    const spoil = spoilPiles(piles);
    spoil.apply(game);
    expect(game.piles).toEqual(piles);
    spoil.revert(game);
    expect(game.piles).toEqual([]);
  });

  it('cleared trees and flowers grow back when reverted', () => {
    const { game } = makeGame(7, (c) => {
      c.nature.treeDensity = 1;
      c.nature.flowerDensity = 1;
    });
    const c = clearedNature({ trees: [0, 3], flowers: [2] });
    c.apply(game);
    expect([
      game.nature.treeState[0],
      game.nature.treeState[3],
      game.nature.flowerState[2],
    ]).toEqual([2, 2, 2]);
    c.revert(game);
    expect([
      game.nature.treeState[0],
      game.nature.treeState[3],
      game.nature.flowerState[2],
    ]).toEqual([0, 0, 0]);
  });

  it('walls come down when reverted, and stand at once at full height when reapplied', () => {
    const { game } = makeGame(7);
    const walls: WallSeg[] = [{ i: 3, side: 1, top: 7, bottom: 5, t0: 12 }];
    game.walls.push(...walls);
    const c = builtWalls(walls);
    c.revert(game);
    expect(game.walls).toEqual([]);
    c.apply(game);
    expect(game.walls).toEqual([{ ...walls[0], t0: -Infinity }]);
  });
});
