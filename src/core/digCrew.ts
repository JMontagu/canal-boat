import type { CanalPath } from './canal';
import { dugSamples, type Change } from './changes';
import type { Config } from './config';
import type { Pt } from './heightmap';
import { SAMPLE_SPACING } from './mapgen';
import type { Pound } from './pound';
import { canDig, type RouteContext } from './routePlanner';

/** The parts of the game the crew digs into: the ground and the canal. */
export interface CrewSite {
  readonly path: CanalPath;
  readonly pound: Pound;
  readonly map: RouteContext['map'];
}

export interface CrewEvents {
  onDig?: (p: Pt) => void;
}

/**
 * The crew digging one approved survey line: a sample at a time at the dig speed, shaping the
 * ground and adding to the canal. It keeps what it changed, so the line can be
 * recorded as one undo step.
 */
export class DigCrew {
  /** Index of the next point to dig. */
  private nextIndex = 0;
  /** Distance the crew can still dig this frame, carried between frames. */
  private budget = 0;
  /** The samples dug, in order. */
  readonly samples: Pt[] = [];

  constructor(
    /** The approved survey line. */
    readonly points: Pt[],
    private readonly site: CrewSite,
    private readonly cfg: Config,
    private readonly events: CrewEvents = {},
  ) {}

  /** Index of the next point to dig. */
  get next(): number {
    return this.nextIndex;
  }

  /**
   * Dig for `dt` seconds. True once the crew is done: the whole line is dug, or the next point
   * cannot be dug.
   */
  work(dt: number): boolean {
    this.budget += this.cfg.canal.digSpeed * dt;
    let ok = true;
    while (ok && this.budget >= SAMPLE_SPACING && this.nextIndex < this.points.length) {
      ok = this.digNext();
      this.budget -= SAMPLE_SPACING;
    }
    return !ok || this.nextIndex >= this.points.length;
  }

  private digNext(): boolean {
    const { site, cfg } = this;
    const c = this.points[this.nextIndex] as Pt;
    if (!canDig({ samples: site.path.samples, map: site.map, cfg }, c)) return false;
    site.pound.dig(c);
    this.samples.push(c);
    this.nextIndex++;
    this.events.onDig?.(c);
    return true;
  }

  /** What the crew did, as changes: the samples dug, with the ground shaped for them. */
  changes(): Change[] {
    return [dugSamples(this.samples)];
  }
}
