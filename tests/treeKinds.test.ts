import { describe, expect, it } from 'vitest';
import { generateMap } from '../src/core/mapgen';
import { treeKinds, type TreeKind } from '../src/core/treeKinds';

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
});
