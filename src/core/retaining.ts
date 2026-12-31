import type { BuildItem, Planner } from './buildQueue';
import type { Change } from './changes';
import type { Config } from './config';
import { heldAt, type Keep, type PoundShape } from './earthworks';
import type { Heightmap, Pt } from './heightmap';
import type { Rim } from './keepOut';
import { NearestOn } from './nearestOn';
import type { Revised } from './revised';

/** One post of a holding wall: where its two faces stand, its top, and its foot in the ground. */
export interface WallPost {
  /** The face against the earth it holds. */
  earth: Pt;
  /** The open face. */
  outer: Pt;
  top: number;
  foot: number;
}

/** A post of a wall along the canal's works, which the masons raise with canal sample `i`. */
export interface HoldingPost extends WallPost {
  i: number;
}

/** A wall stands this far above the earth it holds, and this far down into the ground. */
const PROUD = 0.12;
const FOOTING = 0.3;

/** Distance of a stone bank's inner face from the canal's centre line. */
export const wallOffset = (canal: Config['canal']): number => canal.width / 2 + 0.2;

/**
 * The walls that hold the slopes of the canal along `samples` off what must stay: one run of posts
 * for each stretch of a rim that a slope would come to.
 */
export function planHoldingWalls(
  hm: Heightmap,
  samples: readonly Pt[],
  s: PoundShape,
  rims: ReadonlyArray<readonly Rim[]>,
  holds: Keep,
): HoldingPost[][] {
  const runs: HoldingPost[][] = [];
  const nearest = new NearestOn(samples);
  for (const rim of rims) {
    let run: HoldingPost[] = [];
    const end = (): void => {
      if (run.length > 1) runs.push(run);
      run = [];
    };
    for (const r of rim) {
      const h = heldAt(hm, samples, r.earth, r.land, s, r.after, nearest);
      // Where two such places meet, the wall runs round the outside of both.
      if (!h || holds(r.earth, h.i, samples[h.i] as Pt)) end();
      else if (h.earth > r.land) {
        const { earth, face: outer } = r;
        run.push({ i: h.i, earth, outer, top: h.earth + PROUD, foot: r.land - FOOTING });
      } else {
        // Beside a cutting it is the land that must be held up, and the wall faces the canal.
        const { earth: outer, face: earth } = r;
        run.push({ i: h.i, earth, outer, top: r.land + PROUD, foot: h.earth - FOOTING });
      }
    }
    end();
  }
  return runs;
}

/**
 * The holding walls beside the canal. Where they stand follows from the canal and the settings, so
 * they come and go with it; all that is kept here is when the masons raise each one.
 */
export class HoldingWalls implements Revised {
  revision = 0;
  /** Walls from this canal sample on wait for the masons. */
  private waiting = Infinity;
  private times: ReadonlyMap<number, number> = new Map();

  constructor(private readonly plan: () => HoldingPost[][]) {}

  /** Every wall, raised or not. */
  get runs(): readonly HoldingPost[][] {
    return this.plan();
  }

  /** Game time the wall by canal sample `i` starts to rise: -Infinity for one long built. */
  startOf(i: number): number {
    return i >= this.waiting ? Infinity : (this.times.get(i) ?? -Infinity);
  }

  /** The crew starts to dig from sample `from`: walls there wait until it is done. */
  await(from: number): void {
    this.set(from, new Map());
  }

  /** The masons raise the walls by these samples, each from its time; all others stand. */
  raise(times: ReadonlyMap<number, number>): void {
    this.set(Infinity, times);
  }

  private set(waiting: number, times: ReadonlyMap<number, number>): void {
    this.waiting = waiting;
    this.times = times;
    this.revision++;
  }
}

/** The masons' holding walls along a dug line. They go and come back with the line's own digging. */
export const wallWorks: Planner = (line) => {
  const { walls } = line.target;
  const at = new Set(walls.runs.flat().map((p) => p.i));
  const items: BuildItem[] = [...at]
    .filter((i) => i >= line.from && i < line.to)
    .sort((a, b) => a - b)
    .map((i) => ({ i, t0: 0 }));
  if (items.length === 0) return null;
  // Redone, they stand at once.
  const stand: Change = { apply: (t) => t.walls.raise(new Map()), revert: () => {} };
  return {
    items,
    place: () => {
      walls.raise(new Map(items.map((it) => [it.i, it.t0])));
      return stand;
    },
  };
};
