import type { CanalPath, Pile } from './canal';
import { dugSamples, spoilPiles, type Change } from './changes';
import type { Config } from './config';
import type { Pt } from './heightmap';
import { SAMPLE_SPACING, type MapData } from './mapgen';
import type { Pound } from './pound';
import { canDig } from './routePlanner';
import { PILE_EVERY, placeSpoil, type SpoilMap } from './spoil';
import type { RevisedList } from './revised';

/** The parts of the game the crew digs into: the ground, the canal and the spoil heaps. */
export interface CrewSite {
  readonly path: CanalPath;
  readonly pound: Pound;
  readonly piles: RevisedList<Pile>;
  readonly map: SpoilMap & Pick<MapData, 'H'>;
}

export interface CrewEvents {
  onDig?: (p: Pt) => void;
  onPile?: (pile: Pile) => void;
}

/**
 * The crew digging one approved survey line: a sample at a time at the dig speed, shaping the
 * ground, adding to the canal and throwing up spoil. It keeps what it changed, so the line can be
 * recorded as one undo step.
 */
export class DigCrew {
  /** Index of the next point to dig. */
  private nextIndex = 0;
  /** Distance the crew can still dig this frame, carried between frames. */
  private budget = 0;
  /** The samples dug and the piles thrown up, in order. */
  readonly samples: Pt[] = [];
  readonly piles: Pile[] = [];
  private sincePile = 0;
  private side: 1 | -1 = 1;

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
    const last = site.path.end as Pt;
    site.pound.dig(c);
    this.samples.push(c);
    this.nextIndex++;
    this.events.onDig?.(c);
    this.sincePile += SAMPLE_SPACING;
    if (this.sincePile >= PILE_EVERY) {
      this.sincePile = 0;
      const { pile, side } = placeSpoil(site.map, cfg.canal, c, last, this.side);
      this.side = side;
      if (pile) {
        site.piles.push(pile);
        this.piles.push(pile);
        this.events.onPile?.(pile);
      }
    }
    return true;
  }

  /** What the crew did, as changes: the samples dug, with the ground shaped for them, and the spoil. */
  changes(): Change[] {
    return [dugSamples(this.samples), spoilPiles(this.piles)];
  }
}
