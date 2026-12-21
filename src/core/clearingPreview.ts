import type { Config } from './config';
import { lineFootprint } from './footprint';
import type { Pt } from './heightmap';
import type { PathWorks } from './pathBridges';
import { lineKey } from './pathPreview';
import type { Site } from './site';

/** What a survey line would cut down, by index. */
export interface Felled {
  trees: ReadonlySet<number>;
  flowers: ReadonlySet<number>;
  /** Goes up whenever either set changes, so a view redraws only then. */
  revision: number;
}

const NONE: ReadonlySet<number> = new Set();

/**
 * The trees and flowers a survey line would cut down if approved now (nature AC-9, AC-10): those
 * in the way of its cut, and of the bridges and re-routed path it would need. It is worked out
 * the way the line's clearing will be, so the survey marks exactly what then falls.
 */
export class ClearingPreview {
  private key = '';
  private works: PathWorks | null = null;
  private felled: Felled = { trees: NONE, flowers: NONE, revision: 0 };

  constructor(
    private readonly site: Site,
    private readonly cfg: Config,
  ) {}

  /** What the line along `points` would fell, with `works` the path works it would need. */
  of(points: readonly Pt[] | null, works: PathWorks | null): Felled {
    const line = points ?? [];
    const key = lineKey(line, this.site.revision);
    if (key === this.key && works === this.works) return this.felled;
    this.key = key;
    this.works = works;
    const footprint = lineFootprint(line, works, this.site.footpath.points, this.cfg);
    const way = this.site.nature.inTheWay(footprint);
    const trees = new Set(way.trees.map((t) => t.index));
    const flowers = new Set(way.flowers.map((f) => f.index));
    if (!sameSet(trees, this.felled.trees) || !sameSet(flowers, this.felled.flowers)) {
      this.felled = { trees, flowers, revision: this.felled.revision + 1 };
    }
    return this.felled;
  }
}

function sameSet(a: ReadonlySet<number>, b: ReadonlySet<number>): boolean {
  if (a.size !== b.size) return false;
  for (const v of a) if (!b.has(v)) return false;
  return true;
}
