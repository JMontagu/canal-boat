import { byKind, type ByKind, CLEARABLE_KINDS } from './clearables';
import type { Config } from './config';
import { lineFootprint } from './footprint';
import type { Pt } from './heightmap';
import type { PathWorks } from './pathBridges';
import { lineKey } from './pathPreview';
import type { Site } from './site';

/** What a survey line would cut down: for each kind, the indices of the items it would clear. */
export interface Felled {
  marked: ByKind<ReadonlySet<number>>;
  /** Goes up whenever any kind's set changes, so a view redraws only then. */
  revision: number;
}

const NONE: ReadonlySet<number> = new Set();

/**
 * What a survey line would cut down if approved now, by kind (nature AC-9, AC-10): those
 * in the way of its cut and its slopes, and of the bridges and re-routed path it would need. It is worked out
 * the way the line's clearing will be, so the survey marks exactly what then falls.
 */
export class ClearingPreview {
  private key = '';
  private works: PathWorks | null = null;
  private felled: Felled = { marked: byKind(() => NONE), revision: 0 };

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
    const footprint = lineFootprint(
      line,
      works,
      this.site.footpath.points,
      this.cfg,
      this.site.pound.reachOf(line, works?.held),
      this.site.hm,
    );
    const way = this.site.nature.inTheWay(footprint);
    const marked = byKind((k) => new Set(way[k].map((c) => c.index)));
    if (CLEARABLE_KINDS.some((k) => !sameSet(marked[k], this.felled.marked[k]))) {
      this.felled = { marked, revision: this.felled.revision + 1 };
    }
    return this.felled;
  }
}

function sameSet(a: ReadonlySet<number>, b: ReadonlySet<number>): boolean {
  if (a.size !== b.size) return false;
  for (const v of a) if (!b.has(v)) return false;
  return true;
}
