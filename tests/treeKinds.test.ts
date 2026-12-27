import { describe, expect, it } from 'vitest';
import { generateMap } from '../src/core/mapgen';
import { treeKinds, type TreeKind } from '../src/core/treeKinds';
import type { Pt } from '../src/core/heightmap';
import { TreeField } from '../src/view/trees';
import { finishDig, makeGame } from './helpers';

const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);

describe('treeKinds', () => {
  it.each(SEEDS)(
    'look-and-feel AC-18: stands all three kinds where they belong, seed %i',
    (seed) => {
      const map = generateMap(seed);
      const kinds = treeKinds(map.hm, map.trees, seed);
      const heights: Record<TreeKind, number[]> = { oak: [], poplar: [], willow: [] };
      map.trees.forEach((t, i) => heights[kinds[i] as TreeKind].push(map.hm.groundAt(t.x, t.z)));
      const mean = (a: number[]): number => a.reduce((s, v) => s + v, 0) / a.length;
      const { oak, poplar, willow } = heights;
      expect(poplar.length).toBeGreaterThan(0);
      expect(willow.length).toBeGreaterThan(0);
      expect(oak.length).toBeGreaterThan(poplar.length + willow.length);
      expect(mean(poplar)).toBeLessThan(mean(oak));
      expect(mean(willow)).toBeLessThan(mean(oak));
      expect(treeKinds(map.hm, map.trees, seed)).toEqual(kinds);
    },
  );

  it('look-and-feel AC-18: undo regrows the same kind of tree', () => {
    const { game, map } = makeGame(7, (c) => {
      c.nature.treeDensity = 1;
    });
    const before = [...new TreeField(game.site).kinds];
    game.beginSurvey(game.site.path.end as Pt);
    game.updateSurvey(map.route[14] as Pt);
    expect(game.approveSurvey()).toBe(true);
    finishDig(game);
    const felled = [...game.site.nature.treeState].filter((s) => s !== 0).length;
    expect(felled).toBeGreaterThan(0);
    expect(game.undo()).toBe(true);
    expect([...game.site.nature.treeState].every((s) => s === 0)).toBe(true);
    // Worked out afresh, as a new view would, on ground that has been dug and put back.
    expect(new TreeField(game.site).kinds).toEqual(before);
  });
});
