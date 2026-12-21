import { describe, expect, it } from 'vitest';
import { NatureState } from '../src/core/clearing';
import { DEFAULT_CONFIG, cloneConfig } from '../src/core/config';
import { band } from '../src/core/footprint';
import type { Flower, TreeSpec } from '../src/core/nature';

/** A straight line of points along x, from 0 to 20, at z = 0. */
const LINE = Array.from({ length: 21 }, (_, i) => ({ x: i, z: 0 }));

const cfg = cloneConfig(DEFAULT_CONFIG);
/** How far from the line the canal's banks reach. */
const reach = cfg.canal.width / 2 + cfg.canal.depth * cfg.canal.bankRun;
/** The footprint of a canal dug along the line. */
const CUT = [band(LINE, reach)];

const setup = (trees: TreeSpec[], flowers: Flower[] = []) => ({
  nature: new NatureState(trees, flowers, cfg),
});

const flower = (x: number, z: number, seed = 5): Flower => ({ x, z, seed, color: 0, patch: 0 });

describe('nature state, without a game', () => {
  it('starts nothing when nothing is in the way', () => {
    const { nature } = setup([{ x: 5, z: reach + 3, seed: 1 }], [flower(8, -reach - 3)]);
    expect(nature.start(CUT, 0)).toBeNull();
    expect(nature.standingTrees).toBe(1);
    expect(nature.standingFlowers).toBe(1);
  });

  it('clears what the banks will touch and nothing beyond (survey clearing)', () => {
    const { nature } = setup([
      { x: 5, z: reach + 0.3, seed: 1 },
      { x: 9, z: reach + 1.0, seed: 2 },
    ]);
    const c = nature.start(CUT, 3);
    expect(c?.cleared).toEqual({ trees: [0], flowers: [] });
    expect(Array.from(nature.treeState)).toEqual([1, 0]);
    expect(nature.treeT0[0]).toBeGreaterThanOrEqual(3);
  });

  it('fells each tree away from the line, and ends when the last tree and flower are gone', () => {
    const { nature } = setup(
      [
        { x: 4, z: 1, seed: 11 },
        { x: 12, z: -1, seed: 12 },
      ],
      [flower(16, 0.5, 13)],
    );
    const c = nature.start(CUT, 10);
    expect(c).not.toBeNull();
    expect(nature.treeFall[0]).toEqual([0, 1]);
    expect(nature.treeFall[1]).toEqual([0, -1]);
    const end = Math.max(
      (nature.treeT0[0] as number) + cfg.nature.chopTime,
      (nature.treeT0[1] as number) + cfg.nature.chopTime,
      (nature.flowerT0[0] as number) + cfg.nature.wiltTime,
    );
    expect(c?.endTime).toBeCloseTo(end, 9);
    expect(c?.focus).toEqual({ x: 4, z: 1 });
  });

  it('tells what is in the way without changing anything, and start clears just that (nature AC-9)', () => {
    const { nature } = setup(
      [
        { x: 5, z: 0.5, seed: 1 },
        { x: 9, z: reach + 2, seed: 2 },
      ],
      [flower(6, 0.2)],
    );
    const way = nature.inTheWay(CUT);
    expect(way.trees.map((t) => t.index)).toEqual([0]);
    expect(way.flowers.map((f) => f.index)).toEqual([0]);
    expect(nature.revision).toBe(0);
    expect(nature.standingTrees).toBe(2);
    const c = nature.start(CUT, 0);
    expect(c?.cleared).toEqual({ trees: [0], flowers: [0] });
  });

  it('does not start the same tree twice', () => {
    const { nature } = setup([{ x: 5, z: 0.5, seed: 1 }]);
    expect(nature.start(CUT, 0)).not.toBeNull();
    expect(nature.start(CUT, 1)).toBeNull();
  });

  it('removes what was cleared, and regrows it standing', () => {
    const { nature } = setup([{ x: 5, z: 0.5, seed: 1 }], [flower(6, 0.2)]);
    const c = nature.start(CUT, 0);
    nature.remove((c as NonNullable<typeof c>).cleared);
    expect([nature.treeState[0], nature.flowerState[0]]).toEqual([2, 2]);
    expect(nature.standingTrees + nature.standingFlowers).toBe(0);
    nature.regrow((c as NonNullable<typeof c>).cleared);
    expect([nature.treeState[0], nature.flowerState[0]]).toEqual([0, 0]);
  });
});
