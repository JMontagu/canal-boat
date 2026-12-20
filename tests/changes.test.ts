import { describe, expect, it } from 'vitest';
import {
  allOf,
  builtBridges,
  builtWalls,
  clearedNature,
  cutCells,
  dugSamples,
  reroutedPath,
  spoilPiles,
} from '../src/core/changes';
import type { PathBridge } from '../src/core/footpath';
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

  it('a re-routed path goes back to its old line and forward to its new one (village-path AC-11)', () => {
    const { game } = makeGame(7);
    const before = [{ x: 0, z: 0 }];
    const after = [{ x: 1, z: 1 }];
    game.footpath.points = after;
    const c = reroutedPath(before, after);
    const v = game.footpath.version;
    c.revert(game);
    expect(game.footpath.points).toEqual(before);
    c.apply(game);
    expect(game.footpath.points).toEqual(after);
    expect(game.footpath.version).toBe(v + 2);
  });

  it('bridges come down, and go back up standing at once (village-path AC-11)', () => {
    const { game } = makeGame(7);
    const b: PathBridge = {
      i: 3,
      at: { x: 0, z: 0 },
      dir: { x: 1, z: 0 },
      halfSpan: 5.4,
      width: 3.2,
      level: 0,
      t0: 12,
    };
    game.footpath.bridges.push(b);
    const c = builtBridges([b]);
    c.revert(game);
    expect(game.footpath.bridges).toEqual([]);
    c.apply(game);
    expect(game.footpath.bridges).toEqual([{ ...b, t0: -Infinity }]);
  });

  it('several changes as one apply in order and revert last first', () => {
    const { game } = makeGame(7);
    const order: string[] = [];
    const tag = (n: string) => ({
      apply: () => order.push(`+${n}`),
      revert: () => order.push(`-${n}`),
    });
    const c = allOf([tag('a'), tag('b')]);
    c.apply(game);
    c.revert(game);
    expect(order).toEqual(['+a', '+b', '-b', '-a']);
  });
});
