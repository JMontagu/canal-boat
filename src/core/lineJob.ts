import type { Activity } from './activity';
import { BuildQueue } from './buildQueue';
import { clearedNature, heldPath, type Change } from './changes';
import type { Cleared } from './clearing';
import { band, lineFootprint } from './footprint';
import { previewPathWorks } from './pathPreview';
import type { Config } from './config';
import { DigCrew, type CrewEvents } from './digCrew';
import type { Pt } from './heightmap';
import { FLAG_CLEAR_AHEAD } from './routePlanner';
import type { Site } from './site';

/** The stage one approved line is at: being cleared, dug, then built on by the masons. */
export type JobPhase = 'clearing' | 'digging' | 'building';

export interface JobEvents extends CrewEvents {
  /**
   * The line crosses trees or flowers, which start to be cleared. The digging waits for the
   * trees; flowers wilt as it goes on.
   */
  onClearStart?: (counts: { trees: number; flowers: number }) => void;
  /** Nothing in the way holds up the digging any more: the crew starts. */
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
  /** Stretches of the village path that the line's slopes are held off. */
  private holding: Change | null = null;
  /** The game time before which the crew does not dig. */
  private readonly digFrom: number;

  constructor(
    points: Pt[],
    private readonly site: Site,
    private readonly cfg: Config,
    private readonly events: JobEvents,
    time: number,
    /** Seconds the crew waits before digging, while the seal goes into the ground. */
    wait = 0,
  ) {
    this.digFrom = time + wait;
    this.crew = new DigCrew(points, site, cfg, events);
    // Everything in the way of the line's works starts to be cleared: of its cut and slopes, and of
    // any bridges and re-routed path it will need, as the survey showed them. The digging starts
    // when the last tree is down, or at once if there are none; flowers wilt meanwhile, and go
    // at once where the crew digs through them (nature AC-12).
    const works = previewPathWorks(site, cfg, points);
    if (works?.held.length) {
      // Known from the start, so the slopes never cover a path that is to stay put.
      this.holding = heldPath(works.held);
      this.holding.apply(site);
    }
    const reach = site.pound.reachOf(points);
    const footprint = lineFootprint(points, works, site.footpath.points, cfg, reach, site.hm);
    site.walls.await(site.path.length);
    const c = site.nature.start(footprint, time);
    if (!c) return;
    this.cleared = c.cleared;
    events.onClearStart?.({ trees: c.cleared.trees.length, flowers: c.cleared.flowers.length });
    if (!c.waits) {
      events.onClearDone?.();
      return;
    }
    this.clearing = { endTime: c.endTime, focus: c.focus };
    this.phase = 'clearing';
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
    this.site.nature.settle(time, this.cleared);
    if (this.clearing && time >= this.clearing.endTime) this.finishClearing();
    if (this.phase === 'building') this.site.pound.raiseRamps(time, this.cfg.bridge.buildTime);
    if (this.phase === 'building' && this.masons.done(time)) {
      this.masons.clear();
      return true;
    }
    // The crew does not start until the trees in the way are down.
    if (this.phase !== 'digging' || time < this.digFrom) return false;
    const from = this.crew.samples.length;
    const done = this.crew.work(dt);
    this.digThrough(from);
    return done && this.finishDigging(time);
  }

  /** Anything still wilting where the crew has dug or heaped since sample `from` is gone at once. */
  private digThrough(from: number): void {
    const { samples } = this.crew;
    if (samples.length === from) return;
    const dug = samples.slice(Math.max(0, from - 1));
    const reach = this.site.pound.reachFrom(this.site.path.length - dug.length);
    this.site.nature.dugThrough([band(dug, reach)]);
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
    if (this.crew.samples.length === 0) {
      this.holding?.revert(this.site);
      return null;
    }
    return [
      ...(this.holding ? [this.holding] : []),
      ...this.crew.changes(),
      clearedNature(this.cleared),
      ...this.built,
    ];
  }

  private finishClearing(): void {
    this.clearing = null;
    this.phase = 'digging';
    this.events.onClearDone?.();
  }

  /** The crew has finished. True if the line is done; false while the masons build its works. */
  private finishDigging(time: number): boolean {
    const site = this.site;
    // Whatever is still wilting off the cut, under a bridge or on a re-route, is gone now.
    site.nature.remove(this.cleared);
    const to = site.path.length;
    const from = to - this.crew.samples.length;
    // The masons can start on the walls. Any they have none to raise for stand as they are.
    site.walls.raise(new Map());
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
