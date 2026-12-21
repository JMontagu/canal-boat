import { carveSample, type CanalPath, type Pile } from './canal';
import { cutCells, dugSamples, spoilPiles, type Change } from './changes';
import type { Config } from './config';
import type { Heightmap, Pt } from './heightmap';
import { SAMPLE_SPACING } from './mapgen';
import { canDig } from './routePlanner';
import { PILE_EVERY, placeSpoil, type SpoilMap } from './spoil';
import type { RevisedList } from './revised';

/** The parts of the game the crew digs into: the ground, the canal and the spoil heaps. */
export interface CrewSite {
  readonly hm: Heightmap;
  readonly path: CanalPath;
  readonly piles: RevisedList<Pile>;
  readonly map: SpoilMap;
}

export interface CrewEvents {
  onDig?: (p: Pt) => void;
  onPile?: (pile: Pile) => void;
}

/**
 * The crew digging one approved survey line: a sample at a time at the dig speed, carving the
 * ground, adding to the canal and throwing up spoil. It keeps what it changed, so the line can be
 * recorded as one undo step.
 */
export class DigCrew {
  /** Index of the next point to dig. */
  private nextIndex = 0;
  /** Distance the crew can still dig this frame, carried between frames. */
  private budget = 0;
  /** Each carved cell's height before the crew touched it. */
  private readonly cells = new Map<number, number>();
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
    carveSample(site.hm, c, cfg.canal, (idx, before) => {
      if (!this.cells.has(idx)) this.cells.set(idx, before);
    });
    site.path.push(c);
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

  /** What the crew did, as changes: the ground cut away, the samples added and the spoil. */
  changes(): Change[] {
    const cells = Int32Array.from(this.cells.keys());
    const before = new Float32Array(cells.length);
    const after = new Float32Array(cells.length);
    cells.forEach((idx, i) => {
      before[i] = this.cells.get(idx) as number;
      after[i] = this.site.hm.surface[idx] as number;
    });
    return [cutCells(cells, before, after), dugSamples(this.samples), spoilPiles(this.piles)];
  }
}
