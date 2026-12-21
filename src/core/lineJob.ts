import type { Activity } from './activity';
import { BuildQueue } from './buildQueue';
import { clearedNature, type Change } from './changes';
import type { Cleared } from './clearing';
import { lineFootprint } from './footprint';
import { previewPathWorks } from './pathPreview';
import type { Config } from './config';
import { DigCrew, type CrewEvents } from './digCrew';
import type { Pt } from './heightmap';
import { FLAG_CLEAR_AHEAD } from './routePlanner';
import type { Site } from './site';

/** The stage one approved line is at: being cleared, dug, then built on by the masons. */
export type JobPhase = 'clearing' | 'digging' | 'building';

export interface JobEvents extends CrewEvents {
  /** The line crosses trees or flowers, which are cleared before the digging starts. */
  onClearStart?: (counts: { trees: number; flowers: number }) => void;
  onClearDone?: () => void;
  /** The crew has finished digging and the masons begin their works. */
  onBuildStart?: () => void;
  /** The whole job, digging and the masons' works, is done. */
  onDigDone?: () => void;
}

/**
 * One approved survey line, worked from start to finish: the trees and flowers in its way are
 * cleared, the crew digs it, and the masons build whatever works it needs. It keeps what each
 * stage changed, so the whole line can be recorded as one undo step. As an activity it blocks
 * editing until it is done, and the camera follows the work.
 */
export class LineJob implements Activity {
  readonly blocksEditing = true;
  phase: JobPhase = 'digging';
  readonly crew: DigCrew;
  private cleared: Cleared = { trees: [], flowers: [] };
  private clearing: { endTime: number; focus: Pt } | null = null;
  private readonly masons = new BuildQueue();
  /** The changes the masons' works made. */
  private built: Change[] = [];

  constructor(
    points: Pt[],
    private readonly site: Site,
    private readonly cfg: Config,
    private readonly events: JobEvents,
    time: number,
  ) {
    this.crew = new DigCrew(points, site, cfg, events);
    // Everything in the way of the line's works is cleared first: of its cut, and of any bridges
    // and re-routed path it will need, as the survey showed them. The digging starts when the
    // last tree or flower is gone, or at once.
    const works = previewPathWorks(site, cfg, points);
    const c = site.nature.start(lineFootprint(points, works, site.footpath.points, cfg), time);
    if (!c) return;
    this.cleared = c.cleared;
    this.clearing = { endTime: c.endTime, focus: c.focus };
    this.phase = 'clearing';
    events.onClearStart?.({ trees: c.cleared.trees.length, flowers: c.cleared.flowers.length });
  }

  /** Work for `dt` seconds, up to game time `time`. True once the whole line is done. */
  update(dt: number, time: number): boolean {
    if (!this.step(dt, time)) return false;
    this.events.onDigDone?.();
    return true;
  }

  /** What the camera follows: the work, or the end of the canal as the crew digs it. */
  focus(time: number): Pt | null {
    return this.head(time) ?? this.site.path.end;
  }

  private step(dt: number, time: number): boolean {
    if (this.clearing && time >= this.clearing.endTime) this.finishClearing();
    if (this.phase === 'building' && this.masons.done(time)) {
      this.masons.clear();
      return true;
    }
    // The crew does not start until the trees and flowers in the way have been cleared.
    return this.phase === 'digging' && this.crew.work(dt) && this.finishDigging(time);
  }

  /** Where the work is at `time`: what is being cleared, the wall being built, or null. */
  private head(time: number): Pt | null {
    if (this.phase === 'clearing' && this.clearing) return this.clearing.focus;
    if (this.phase === 'building') {
      const at = this.masons.current(time);
      if (at) return this.site.path.samples[at.i] ?? null;
    }
    return null;
  }

  /**
   * The line's points still to be flagged, from index `from`: all of them while clearing, those
   * ahead of the crew while digging, and none once the masons are at work.
   */
  get flagLine(): { points: Pt[]; from: number } {
    if (this.phase === 'building') return { points: [], from: 0 };
    const from = this.phase === 'digging' ? this.crew.next + FLAG_CLEAR_AHEAD : 0;
    return { points: this.crew.points, from };
  }

  /** The line as one undo step: what the crew did, then what the masons built. Null if no dig. */
  changes(): Change[] | null {
    if (this.crew.samples.length === 0) return null;
    return [...this.crew.changes(), clearedNature(this.cleared), ...this.built];
  }

  private finishClearing(): void {
    this.clearing = null;
    this.site.nature.remove(this.cleared);
    this.phase = 'digging';
    this.events.onClearDone?.();
  }

  /** The crew has finished. True if the line is done; false while the masons build its works. */
  private finishDigging(time: number): boolean {
    const site = this.site;
    const to = site.path.length;
    const from = to - this.crew.samples.length;
    if (this.crew.samples.length === 0) return true;
    const built = this.masons.start(
      site.planners,
      {
        hm: site.hm,
        samples: site.path.samples,
        from,
        to,
        cfg: this.cfg,
        H: site.map.H,
        target: site,
      },
      time,
    );
    if (!built) return true;
    this.built = built;
    this.phase = 'building';
    this.events.onBuildStart?.();
    return false;
  }
}
