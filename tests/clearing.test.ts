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

  it('fells each tree away from the line, and has the digging wait for the last tree only', () => {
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
    );
    expect(c?.waits).toBe(true);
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

  it('does not hold up the digging for flowers alone (nature AC-12)', () => {
    const { nature } = setup([], [flower(6, 0.2), flower(12, -0.5, 9)]);
    const c = nature.start(CUT, 4);
    expect(c?.cleared).toEqual({ trees: [], flowers: [0, 1] });
    expect(c?.waits).toBe(false);
    expect(c?.endTime).toBe(4);
    expect(c?.focus).toEqual({ x: 6, z: 0.2 });
  });

  it('settles only what is being cleared and has run its time', () => {
    const { nature } = setup([{ x: 4, z: 0, seed: 1 }], [flower(6, 0), flower(30, 0, 8)]);
    const c = nature.start(CUT, 0);
    if (!c) throw new Error('nothing cleared');
    const rev = nature.revision;
    nature.settle(0.1, c.cleared);
    expect(nature.revision).toBe(rev);
    const flowerEnd = (nature.flowerT0[0] as number) + cfg.nature.wiltTime;
    nature.settle(flowerEnd, c.cleared);
    expect(nature.flowerState[0]).toBe(2);
    expect(nature.flowerState[1]).toBe(0);
    expect(nature.revision).toBe(rev + 1);
    nature.settle(100, c.cleared);
    expect(nature.treeState[0]).toBe(2);
  });

  it('has what is still being cleared go at once where the crew digs through it (nature AC-12)', () => {
    const { nature } = setup([], [flower(3, 0), flower(15, 0, 9), flower(4, 0.1, 10)]);
    nature.start([band(LINE.slice(0, 18), reach)], 0);
    // Flower 2 was standing, outside the line, so it is not being cleared.
    nature.flowerState[2] = 0;
    const rev = nature.revision;
    nature.dugThrough([band(LINE.slice(0, 6), reach)]);
    expect(Array.from(nature.flowerState)).toEqual([2, 1, 0]);
    expect(nature.revision).toBe(rev + 1);
    nature.dugThrough([band(LINE.slice(0, 6), reach)]);
    expect(nature.revision).toBe(rev + 1);
  });
});
