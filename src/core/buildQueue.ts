import type { Change, ChangeTarget } from './changes';
import type { Config } from './config';
import type { Heightmap, Pt } from './heightmap';
import { SAMPLE_SPACING } from './mapgen';

/** Something the masons build at one canal sample, which rises from game time `t0`. */
export interface BuildItem {
  /** The canal sample the masons work at. */
  i: number;
  /** Game time it starts to rise. The queue sets it. */
  t0: number;
}

/** How far something the masons raise from `t0` has risen at `time`, 0 to 1, easing to a stop. */
export function risen(t0: number, time: number, rise: number): number {
  const t = Math.min(1, Math.max(0, (time - t0) / Math.max(0.05, rise)));
  return 1 - Math.pow(1 - t, 3);
}

/** The share of its time something the masons began at `t0`, and that `takes` so long, has had. */
export const built = (t0: number, time: number, takes: number): number =>
  Math.min(1, Math.max(0, (time - t0) / Math.max(0.05, takes)));

/** A line the crew has just dug: canal samples [from, to) of `samples`. */
export interface DugLine {
  hm: Heightmap;
  samples: Pt[];
  from: number;
  to: number;
  cfg: Config;
  /** Water level in the lock. */
  H: number;
  /** Where the works put what they build. */
  target: ChangeTarget;
}

/** What one kind of works plans for a dug line. */
export interface Works {
  /** The items to build, in order along the line. Their `t0` is set by the queue. */
  items: BuildItem[];
  /** How long an item takes to go up, in seconds, if not the wall rise time. */
  takes?(item: BuildItem): number;
  /**
   * Put the items in the game, each rising from its `t0`, and return the change that undo and redo
   * use to take them away and bring them back. `start` is when the masons begin the line.
   */
  place(start: number): Change;
}

/** Plans one kind of works (walls, bridges) for a dug line; null when there is nothing to build. */
export type Planner = (line: DugLine) => Works | null;

/**
 * The masons' work after the crew has dug a line. Every planner's items are built in one pass
 * along the line, at the wall speed, each taking the wall rise time to go up unless its works
 * give it a time of its own.
 */
export class BuildQueue {
  private items: BuildItem[] = [];
  private endTime = 0;

  /** True while the masons are at work. */
  get active(): boolean {
    return this.items.length > 0;
  }

  /**
   * Plan every kind of works for a line and start building at `time`. Returns the changes the
   * works made, or null when there is nothing to build.
   */
  start(planners: Planner[], line: DugLine, time: number): Change[] | null {
    const works = planners.map((p) => p(line)).filter((w): w is Works => w !== null);
    // In order along the line; a stable sort keeps each kind's own order at the same sample.
    const items = works.flatMap((w) => w.items).sort((a, b) => a.i - b.i);
    if (items.length === 0) return null;
    const { wallSpeed, wallRise } = line.cfg.canal;
    const step = SAMPLE_SPACING / Math.max(0.1, wallSpeed);
    const first = Math.min(...items.map((it) => it.i));
    for (const it of items) it.t0 = time + (it.i - first) * step;
    this.items = items;
    this.endTime = Math.max(
      ...works.flatMap((w) =>
        w.items.map((it) => it.t0 + Math.max(0.05, w.takes?.(it) ?? wallRise)),
      ),
    );
    return works.map((w) => w.place(time));
  }

  /** True once the last item has risen. */
  done(time: number): boolean {
    return this.active && time >= this.endTime;
  }

  /** Stop: the work is done. */
  clear(): void {
    this.items = [];
  }

  /** The item the masons are at now: the last one started, or the first if none has. */
  current(time: number): BuildItem | undefined {
    let at = this.items[0];
    for (const it of this.items) if (it.t0 <= time) at = it;
    return at;
  }
}
