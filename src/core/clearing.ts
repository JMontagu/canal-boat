import { byKind, type ByKind, type ClearableKind } from './clearables';
import type { Config } from './config';
import type { Pt } from './heightmap';
import { cutDown, type CutDown, type Footprint } from './footprint';
import { clearDelay, type Flower, type TreeSpec } from './nature';
import type { Revised } from './revised';

/** Trees and flowers cleared for one canal line, by index. */
export interface Cleared {
  trees: number[];
  flowers: number[];
}

/** A clearing under way: what is being cleared, when the last of it is gone, and where to look. */
export interface Clearing {
  cleared: Cleared;
  endTime: number;
  focus: Pt;
}

/**
 * The trees and flowers on the map, and how far each is from being cleared. A state of 0 is
 * standing, 1 being cleared, 2 gone. The views read the arrays each frame.
 */
export class NatureState implements Revised {
  /** Goes up every time trees or flowers start being cleared, are gone or grow back. */
  revision = 0;
  readonly treeState: Uint8Array;
  /** The time each tree's clearing began, and the way it falls, away from the works. */
  readonly treeT0: Float64Array;
  readonly treeFall: Array<[number, number]>;
  readonly flowerState: Uint8Array;
  readonly flowerT0: Float64Array;

  constructor(
    readonly trees: readonly TreeSpec[],
    readonly flowers: readonly Flower[],
    private readonly cfg: Config,
  ) {
    this.treeState = new Uint8Array(trees.length);
    this.treeT0 = new Float64Array(trees.length);
    this.treeFall = trees.map(() => [0, 1] as [number, number]);
    this.flowerState = new Uint8Array(flowers.length);
    this.flowerT0 = new Float64Array(flowers.length);
  }

  /** The nature settings, which the views read to time the clearing. */
  get settings(): Config['nature'] {
    return this.cfg.nature;
  }

  /**
   * Each kind of thing clearing takes away: its items, how near the works one must stand to be
   * in the way, and its states (0 standing, 1 being cleared, 2 gone).
   */
  private kind(kind: ClearableKind): {
    items: ReadonlyArray<{ x: number; z: number }>;
    margin: number;
    state: Uint8Array;
  } {
    const { nature } = this.cfg;
    switch (kind) {
      case 'trees':
        return { items: this.trees, margin: nature.treeClear, state: this.treeState };
      case 'flowers':
        return { items: this.flowers, margin: nature.flowerClear, state: this.flowerState };
    }
  }

  /**
   * What stands in the way of works with this footprint, by kind: each item within its kind's
   * margin of it. Changes nothing, so the survey can ask while the player aims.
   */
  inTheWay(footprint: Footprint): ByKind<CutDown[]> {
    return byKind((k) => {
      const { items, margin, state } = this.kind(k);
      return cutDown(footprint, items, margin, (i) => state[i] !== 0);
    });
  }

  /**
   * Start clearing the trees and flowers in the way of works with this footprint, all at about
   * the same moment: trees are chopped down, flowers wilt and vanish. Ones already being cleared
   * or gone are left alone. Null when nothing is in the way.
   */
  start(footprint: Footprint, time: number): Clearing | null {
    const { nature } = this.cfg;
    const { trees, flowers } = this.inTheWay(footprint);
    if (trees.length === 0 && flowers.length === 0) return null;
    const chop = Math.max(0.1, nature.chopTime);
    const wilt = Math.max(0.1, nature.wiltTime);
    const cleared: Cleared = { trees: [], flowers: [] };
    let end = time;
    for (const { index, nearest } of trees) {
      const t = this.trees[index] as TreeSpec;
      const t0 = time + clearDelay(t.seed, 0.7);
      this.treeState[index] = 1;
      this.treeT0[index] = t0;
      // The tree falls away from the works.
      const dx = t.x - nearest.x;
      const dz = t.z - nearest.z;
      const len = Math.hypot(dx, dz);
      const ang = (t.seed % 628) / 100;
      this.treeFall[index] = len > 1e-6 ? [dx / len, dz / len] : [Math.cos(ang), Math.sin(ang)];
      cleared.trees.push(index);
      end = Math.max(end, t0 + chop);
    }
    for (const { index } of flowers) {
      const f = this.flowers[index] as Flower;
      const t0 = time + clearDelay(f.seed, 0.7);
      this.flowerState[index] = 1;
      this.flowerT0[index] = t0;
      cleared.flowers.push(index);
      end = Math.max(end, t0 + wilt);
    }
    this.revision++;
    const first = trees[0] ? this.trees[trees[0].index] : undefined;
    const firstFlower = flowers[0] ? this.flowers[flowers[0].index] : undefined;
    const focus = (first ?? firstFlower) as Pt;
    return { cleared, endTime: end, focus: { x: focus.x, z: focus.z } };
  }

  /** The cleared trees and flowers are gone. */
  remove(cleared: Cleared): void {
    for (const i of cleared.trees) this.treeState[i] = 2;
    for (const i of cleared.flowers) this.flowerState[i] = 2;
    this.revision++;
  }

  /** The cleared trees and flowers grow back, standing. */
  regrow(cleared: Cleared): void {
    for (const i of cleared.trees) this.treeState[i] = 0;
    for (const i of cleared.flowers) this.flowerState[i] = 0;
    this.revision++;
  }

  /** How many trees are standing, not being cleared and not gone. */
  get standingTrees(): number {
    return countZero(this.treeState);
  }

  /** How many flowers are standing, not being cleared and not gone. */
  get standingFlowers(): number {
    return countZero(this.flowerState);
  }
}

function countZero(a: Uint8Array): number {
  let n = 0;
  for (const v of a) if (v === 0) n++;
  return n;
}
