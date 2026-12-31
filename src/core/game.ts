import type { Activity } from './activity';
import { History } from './canal';
import type { Change } from './changes';
import type { Config } from './config';
import type { Pt } from './heightmap';
import { LineJob, type JobEvents } from './lineJob';
import { LockRun } from './lockRun';
import { ClearingPreview, type Felled } from './clearingPreview';
import type { PathWorks } from './pathBridges';
import { PathPreview, type PathSketch } from './pathPreview';
import { SlopePreview } from './slopePreview';
import type { Slope } from './earthworks';
import type { MapData } from './mapgen';
import { flagsAlong, noPlan, planRoute, type DigPlan } from './routePlanner';
import { Site } from './site';
import { Surveyor } from './surveyor';

/**
 * idle: nothing planned. surveying: a line of flags follows the cursor. clearing: trees are being
 * chopped and flowers wilt to clear the way, before the digging starts. digging: the crew is at
 * work. building: the masons are raising their works, such as holding walls and bridges.
 */
export type Phase = 'idle' | 'surveying' | 'clearing' | 'digging' | 'building';

export interface GameEvents extends JobEvents {
  onDig?: (p: Pt) => void;
  onSurveyStart?: () => void;
  onSurveyCancel?: () => void;
  /** The player approved a survey line and the digging begins. */
  onDigStart?: () => void;
  /** The boat has reached the dock: the canal is complete. */
  onComplete?: () => void;
  /** The player tried to approve a line that cannot be dug. */
  onInvalid?: () => void;
  onLock?: (open: boolean) => void;
  onBlocked?: () => void;
}

/**
 * The game's core loop, with no rendering: it sequences the phases (survey, then one line's
 * clearing, digging and building), advances time, runs the lock, and keeps undo and redo. What is
 * on the map lives in `site`; the water and the boat in `lockRun`.
 */
export class Game {
  readonly site: Site;
  /** The water and the boat, while the lock is open and as it drains. */
  readonly lockRun: LockRun;
  readonly history = new History();
  /** Seconds of play, which times the works rising. */
  time = 0;
  /** The canal is complete: the boat has reached the dock. */
  completed = false;
  private surveying = false;
  private readonly surveyor: Surveyor;
  private readonly pathPreview: PathPreview;
  private readonly clearingPreview: ClearingPreview;
  private readonly slopePreview: SlopePreview;
  /**
   * What runs over time, stepped in this order: the water and the boat, always, then the approved
   * line being worked, from clearing to the masons' last stone, if there is one.
   */
  private readonly running: Activity[];

  constructor(
    map: MapData,
    readonly cfg: Config,
    readonly events: GameEvents = {},
  ) {
    this.site = new Site(map, cfg);
    this.lockRun = new LockRun(
      map,
      cfg,
      {
        onDocked: () => {
          this.completed = true;
          this.events.onComplete?.();
        },
      },
      () => this.site.footpath.bridges,
    );
    this.running = [this.lockRun];
    this.surveyor = new Surveyor(cfg, this.site.dockPoint, (t, steps, gravity) =>
      this.plan(t, steps, gravity),
    );
    this.pathPreview = new PathPreview(this.site, cfg);
    this.clearingPreview = new ClearingPreview(this.site, cfg);
    this.slopePreview = new SlopePreview(this.site);
  }

  get phase(): Phase {
    if (this.job) return this.job.phase;
    return this.surveying ? 'surveying' : 'idle';
  }

  /** The approved line being worked, if any. */
  private get job(): LineJob | null {
    return (this.running.find((a) => a instanceof LineJob) as LineJob | undefined) ?? null;
  }

  /** The crew or the masons are at work on a line. */
  get working(): boolean {
    return this.job !== null;
  }

  /** Editing is blocked while water is in the canal or a line is being worked. */
  get blocked(): boolean {
    return this.running.some((a) => a.blocksEditing);
  }

  /** The current survey plan while surveying, otherwise null. */
  get survey(): DigPlan | null {
    return this.surveying ? this.surveyor.plan : null;
  }

  /**
   * The village path's bridges and re-routes the survey line would need, planned without changing
   * anything (village-path AC-13). Null when not surveying or the line leaves the path alone.
   */
  get surveyPathSketch(): PathSketch | null {
    return this.pathPreview.of(this.survey?.points ?? null, this.time);
  }

  /** The slopes of the earthworks the survey line would need. None when not surveying. */
  get surveySlopes(): readonly Slope[] {
    return this.slopePreview.of(this.survey?.points ?? null, this.surveyWorks);
  }

  /**
   * The trees and flowers the survey line would cut down, for its cut and its path works (nature
   * AC-9, AC-10). Empty when not surveying.
   */
  get surveyClearing(): Felled {
    return this.clearingPreview.of(this.survey?.points ?? null, this.surveyWorks);
  }

  /** The path works the survey line would need, planned first if they are due. */
  private get surveyWorks(): PathWorks | null {
    return this.surveyPathSketch ? this.pathPreview.works : null;
  }

  /**
   * Where the camera should look: the work on a line (clearing, digging or building), or the boat
   * or the water front while there is water. Null when nothing is happening.
   */
  get focus(): Pt | null {
    for (const a of this.running) {
      const at = a.focus(this.time);
      if (at) return at;
    }
    return null;
  }

  /** Is `p` close enough to the canal end to pick it up? */
  nearEnd(p: Pt): boolean {
    return this.surveyor.nearEnd(this.site.path.end, p);
  }

  /** The target a survey aims at: the dock's snap point when the cursor is near it. */
  snapTarget(cursor: Pt): Pt {
    return this.surveyor.snapTarget(cursor);
  }

  /** A survey can start: the works are still, and the canal has an end to survey from. */
  get canSurvey(): boolean {
    return (
      this.phase === 'idle' &&
      !this.blocked &&
      !this.site.connectedToDock &&
      this.site.path.end !== undefined
    );
  }

  /** Pick up the canal end and begin laying a survey line. */
  beginSurvey(p: Pt): boolean {
    if (this.phase !== 'idle') return false;
    if (this.lockRun.water.blocksEditing) {
      this.events.onBlocked?.();
      return false;
    }
    if (!this.canSurvey || !this.nearEnd(p)) return false;
    this.surveying = true;
    this.surveyor.start(this.site.path.end as Pt);
    this.events.onSurveyStart?.();
    return true;
  }

  /** Aim the survey line at the cursor, snapping to the dock when close. Returns the plan. */
  updateSurvey(cursor: Pt): DigPlan | null {
    if (!this.surveying) return null;
    return this.surveyor.aim(cursor);
  }

  /** Where the seal lies: the end of a placed line that can be dug, else null. */
  get sealPoint(): Pt | null {
    return this.surveying ? this.surveyor.sealPoint : null;
  }

  /** Leave the survey line where it is aimed, to be approved on its seal. */
  placeSurvey(): boolean {
    return this.surveying && this.surveyor.place();
  }

  /** Place the survey line at the cursor. A line that cannot be dug is refused, aloud. */
  placeSurveyAt(cursor: Pt): boolean {
    if (!this.surveying) return false;
    const placed = this.surveyor.placeAt(cursor);
    if (!placed) this.events.onInvalid?.();
    return placed;
  }

  /** Would a click at `cursor` place the line within `within` of where it is placed now? */
  sameSpot(cursor: Pt, within: number): boolean {
    return this.surveying && this.surveyor.sameSpot(cursor, within);
  }

  cancelSurvey(): boolean {
    if (!this.surveying) return false;
    this.surveying = false;
    this.surveyor.clear();
    this.events.onSurveyCancel?.();
    return true;
  }

  /**
   * Approve the survey line. The line is then cleared, dug and built on, the digging starting no
   * sooner than `wait` seconds from now.
   */
  approveSurvey(wait = 0): boolean {
    if (!this.surveying) return false;
    const points = this.surveyor.approve();
    if (!points) {
      this.events.onInvalid?.();
      return false;
    }
    this.surveying = false;
    this.running.push(new LineJob(points, this.site, this.cfg, this.events, this.time, wait));
    this.events.onDigStart?.();
    return true;
  }

  /**
   * Flags to draw along the line: one every two units, thinned from the survey plan, or from the
   * part of the approved line the crew has not reached yet.
   */
  flags(): Pt[] {
    const { points, from } =
      this.job?.flagLine ??
      (this.survey ? { points: this.survey.points, from: 0 } : { points: [], from: 0 });
    return flagsAlong(points, from, this.cfg.survey.flagSpacing);
  }

  /**
   * One step back: cancel the survey in progress, if there is one; else close the weir, if it is
   * open (survey AC-28); else take back the last line (undo-redo AC-3). Opening and closing the
   * weir are not in the history (survey AC-30).
   */
  undo(): boolean {
    if (this.cancelSurvey()) return true;
    if (this.lockRun.water.isOpen) return this.toggleLock() === 'closed';
    if (this.blocked) {
      this.events.onBlocked?.();
      return false;
    }
    const e = this.history.popUndo();
    if (!e) return false;
    for (let i = e.changes.length - 1; i >= 0; i--) (e.changes[i] as Change).revert(this.site);
    return true;
  }

  redo(): boolean {
    this.cancelSurvey();
    if (this.blocked) {
      this.events.onBlocked?.();
      return false;
    }
    const e = this.history.popRedo();
    if (!e) return false;
    for (const c of e.changes) c.apply(this.site);
    return true;
  }

  toggleLock(): 'opened' | 'closed' | 'ignored' {
    if (this.working) {
      this.events.onBlocked?.();
      return 'ignored';
    }
    this.cancelSurvey();
    if (this.lockRun.open(this.site.path.samples, this.site.connectedToDock)) {
      this.events.onLock?.(true);
      return 'opened';
    }
    if (this.lockRun.close()) {
      this.completed = false;
      this.events.onLock?.(false);
      return 'closed';
    }
    this.events.onBlocked?.();
    return 'ignored';
  }

  update(dt: number): void {
    this.time += dt;
    // The ground follows the settings, but not while water stands on it.
    if (!this.lockRun.water.blocksEditing) this.site.pound.follow();
    for (const a of [...this.running]) {
      if (!a.update(dt, this.time)) continue;
      // Done: drop it, and record what it changed as one undo step.
      this.running.splice(this.running.indexOf(a), 1);
      const changes = a.changes?.();
      if (changes) this.history.push({ changes });
    }
  }

  /**
   * What the crew would dig from the canal end toward `target`, without digging it. Nothing while
   * editing is blocked.
   */
  plan(target: Pt, maxSteps = 500, useGravity = true): DigPlan {
    if (this.blocked) return noPlan(this.site.path.end ?? this.site.map.lock.pos, target);
    return planRoute(this.site.route, target, maxSteps, useGravity);
  }
}
