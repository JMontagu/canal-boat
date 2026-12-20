import type { Boat } from './boat';
import { BuildQueue, type Planner } from './buildQueue';
import { CanalPath, carveSample, History, type Pile } from './canal';
import { clearedNature, type Change, type ChangeTarget } from './changes';
import { NatureState, type Cleared } from './clearing';
import type { Config } from './config';
import { DigCrew } from './digCrew';
import { dist } from './geometry';
import type { Pt } from './heightmap';
import { OUTFLOW_CONNECT, type MapData } from './mapgen';
import { wallWorks, type WallSeg } from './retaining';
import {
  FLAG_CLEAR_AHEAD,
  flagsAlong,
  noPlan,
  planRoute,
  snapToDock,
  type DigPlan,
  type RouteContext,
} from './routePlanner';
import { LockRun, type WaterProfile } from './lockRun';
import type { WaterPlayback } from './water';

/**
 * idle: nothing planned. surveying: a line of flags follows the cursor. digging: the crew is at
 * work. building: the masons are raising retaining walls where the water would float.
 * clearing: trees are being chopped and flowers wilt to clear the way, before the digging starts.
 */
export type Phase = 'idle' | 'surveying' | 'clearing' | 'digging' | 'building';

export interface GameEvents {
  onDig?: (p: Pt) => void;
  onSurveyStart?: () => void;
  onSurveyCancel?: () => void;
  /** The player approved a survey line and the digging begins. */
  onDigStart?: () => void;
  /** The survey line crosses trees or flowers, which are cleared before the digging starts. */
  onClearStart?: (counts: { trees: number; flowers: number }) => void;
  onClearDone?: () => void;
  /** The crew has finished digging and the masons begin the retaining walls. */
  onBuildStart?: () => void;
  /** The whole job, digging and walls, is done. */
  onDigDone?: () => void;
  /** The boat has reached the dock: the canal is complete. */
  onComplete?: () => void;
  /** The player tried to approve a line that cannot be dug. */
  onInvalid?: () => void;
  onLock?: (open: boolean) => void;
  onBlocked?: () => void;
  onPile?: (pile: Pile) => void;
}

/** One approved survey line: the crew digging it, and the trees and flowers cleared for it. */
interface DigJob {
  crew: DigCrew;
  cleared: Cleared;
}

/** All game rules, with no rendering. The view reads this state each frame. */
export class Game implements ChangeTarget {
  readonly path = new CanalPath();
  readonly history = new History();
  readonly piles: Pile[] = [];
  /** The water and the boat, while the lock is open and as it drains. */
  private readonly run: LockRun;
  phase: Phase = 'idle';
  private surveyPlan: DigPlan | null = null;
  private job: DigJob | null = null;
  private clearing: { endTime: number; focus: Pt } | null = null;
  /** The trees and flowers, and how far each is from being cleared. */
  readonly nature: NatureState;
  /** The masons, and the works they build after each line: retaining walls. */
  private readonly masons = new BuildQueue();
  private readonly planners: Planner[] = [wallWorks];
  /** The dug line the masons are building for, and the changes their works made. */
  private building: { job: DigJob; changes: Change[] } | null = null;
  /** Retaining walls standing or being built, in order along the canal. */
  readonly walls: WallSeg[] = [];
  /** Seconds of play, which times the walls rising. */
  time = 0;
  /** The canal is complete: the boat has reached the dock. */
  completed = false;
  private maskCount = -1;
  private mask = new Map<number, number>();

  constructor(
    readonly map: MapData,
    private readonly cfg: Config,
    readonly events: GameEvents = {},
  ) {
    this.run = new LockRun(map, cfg);
    this.nature = new NatureState(map.trees, map.flowers, cfg);
    for (const s of [...map.chamber, ...map.feeder, ...map.outflow])
      carveSample(map.hm, s, cfg.canal);
    for (const s of map.stub) {
      carveSample(map.hm, s, cfg.canal);
      this.path.push(s);
    }
  }

  get hm(): MapData['hm'] {
    return this.map.hm;
  }

  /** Editing is blocked while water is in the canal or the crew is digging. */
  get blocked(): boolean {
    return (
      this.water.blocksEditing ||
      this.phase === 'clearing' ||
      this.phase === 'digging' ||
      this.phase === 'building'
    );
  }

  /** The dock's snap point, where the dug canal joins the outflow canal. */
  get dockPoint(): Pt {
    return this.map.outflow[0] as Pt;
  }

  /** True when the end of the dug canal is joined to the outflow canal at the dock. */
  get connectedToDock(): boolean {
    const end = this.path.end;
    return end !== null && dist(end, this.dockPoint) <= OUTFLOW_CONNECT;
  }

  /** The current survey plan while surveying, otherwise null. */
  get survey(): DigPlan | null {
    return this.phase === 'surveying' ? this.surveyPlan : null;
  }

  /** The point where the crew is working: digging, or building walls. */
  get head(): Pt | null {
    if (this.phase === 'clearing' && this.clearing) return this.clearing.focus;
    if (this.phase === 'building' && this.building) {
      const at = this.masons.current(this.time);
      if (at) return this.path.samples[at.i] ?? this.path.end;
    }
    return this.path.end;
  }

  /** The water in the canal: filling, full, draining or closed. */
  get water(): WaterPlayback {
    return this.run.water;
  }

  /** The boat, which follows the water from the lock. */
  get boat(): Boat {
    return this.run.boat;
  }

  /** The boat has reached the dock. */
  get arrived(): boolean {
    return this.boat.arrived;
  }

  /**
   * Which banks have a retaining wall at each canal sample: bit 1 for the left, bit 2 for the
   * right. Walls still waiting to start are left out.
   */
  wallMask(): Map<number, number> {
    const key =
      this.walls.length * 1000 + (this.phase === 'building' ? Math.floor(this.time * 20) : 0);
    if (key === this.maskCount) return this.mask;
    this.maskCount = key;
    this.mask = new Map();
    for (const w of this.walls) {
      if (w.t0 > this.time) continue;
      const bit = w.side === 1 ? 1 : 2;
      for (const i of [w.i, w.i + 1]) this.mask.set(i, (this.mask.get(i) ?? 0) | bit);
    }
    return this.mask;
  }

  /** Is `p` close enough to the canal end to pick it up? */
  nearEnd(p: Pt): boolean {
    const end = this.path.end;
    return end !== null && dist(p, end) <= this.cfg.survey.endSnap;
  }

  /** The target a survey aims at: the dock's snap point when the cursor is near it. */
  snapTarget(cursor: Pt): Pt {
    return snapToDock(cursor, this.dockPoint, this.cfg.survey.dockSnap);
  }

  /** Pick up the canal end and begin laying a survey line. */
  beginSurvey(p: Pt): boolean {
    if (this.phase !== 'idle') return false;
    if (this.water.blocksEditing) {
      this.events.onBlocked?.();
      return false;
    }
    if (!this.nearEnd(p)) return false;
    this.phase = 'surveying';
    this.surveyPlan = this.plan(this.path.end as Pt);
    this.events.onSurveyStart?.();
    return true;
  }

  /** Aim the survey line at the cursor, snapping to the dock when close. Returns the plan. */
  updateSurvey(cursor: Pt): DigPlan | null {
    if (this.phase !== 'surveying') return null;
    const target = this.snapTarget(cursor);
    // Gravity must not pull a line away from the dock it is snapped onto.
    this.surveyPlan = this.plan(target, 500, target === cursor);
    return this.surveyPlan;
  }

  cancelSurvey(): boolean {
    if (this.phase !== 'surveying') return false;
    this.phase = 'idle';
    this.surveyPlan = null;
    this.events.onSurveyCancel?.();
    return true;
  }

  /** Approve the survey line. The crew then digs the canal from its end along the line. */
  approveSurvey(): boolean {
    const plan = this.surveyPlan;
    if (this.phase !== 'surveying' || !plan || plan.status !== 'ok' || plan.points.length === 0) {
      if (this.phase === 'surveying') this.events.onInvalid?.();
      return false;
    }
    this.surveyPlan = null;
    this.job = {
      crew: new DigCrew(plan.points, this, this.cfg, this.events),
      cleared: { trees: [], flowers: [] },
    };
    this.startClearing(this.job);
    this.events.onDigStart?.();
    return true;
  }

  /**
   * Flags to draw along the line: one every two units, thinned from the survey plan, or from the
   * part of the approved line the crew has not reached yet.
   */
  flags(): Pt[] {
    let pts: Pt[] = [];
    let from = 0;
    if (this.phase === 'clearing' && this.job) {
      pts = this.job.crew.points;
    } else if (this.phase === 'digging' && this.job) {
      pts = this.job.crew.points;
      from = this.job.crew.next + FLAG_CLEAR_AHEAD;
    } else if (this.phase === 'surveying' && this.surveyPlan) {
      pts = this.surveyPlan.points;
    }
    return flagsAlong(pts, from, this.cfg.survey.flagSpacing);
  }

  /**
   * Trees and flowers the canal will run through are cleared first. The digging starts when the
   * last one is gone, or at once if nothing is in the way.
   */
  private startClearing(job: DigJob): void {
    const c = this.nature.start(job.crew.points, this.time);
    if (!c) {
      this.phase = 'digging';
      return;
    }
    job.cleared = c.cleared;
    this.clearing = { endTime: c.endTime, focus: c.focus };
    this.phase = 'clearing';
    this.events.onClearStart?.({
      trees: c.cleared.trees.length,
      flowers: c.cleared.flowers.length,
    });
  }

  private finishClearing(): void {
    const job = this.job;
    this.clearing = null;
    if (job) this.nature.remove(job.cleared);
    this.phase = 'digging';
    this.events.onClearDone?.();
  }

  /** Record the line as one undo step: what the crew did, then what the masons built. */
  private commit(job: DigJob, built: Change[]): void {
    if (job.crew.samples.length === 0) return;
    this.history.push({
      changes: [...job.crew.changes(), clearedNature(job.cleared), ...built],
    });
  }

  /** The crew has finished digging. The masons then build whatever works the line needs. */
  private finishDigging(): void {
    const job = this.job;
    this.job = null;
    if (!job) {
      this.phase = 'idle';
      return;
    }
    const to = this.path.length;
    const from = to - job.crew.samples.length;
    const built =
      job.crew.samples.length > 0
        ? this.masons.start(
            this.planners,
            {
              hm: this.hm,
              samples: this.path.samples,
              from,
              to,
              cfg: this.cfg,
              H: this.map.H,
              target: this,
            },
            this.time,
          )
        : null;
    if (!built) {
      this.commit(job, []);
      this.phase = 'idle';
      this.events.onDigDone?.();
      return;
    }
    this.building = { job, changes: built };
    this.phase = 'building';
    this.events.onBuildStart?.();
  }

  private finishBuilding(): void {
    const b = this.building;
    this.building = null;
    this.masons.clear();
    this.phase = 'idle';
    if (b) this.commit(b.job, b.changes);
    this.events.onDigDone?.();
  }

  undo(): boolean {
    this.cancelSurvey();
    if (this.blocked) {
      this.events.onBlocked?.();
      return false;
    }
    const e = this.history.popUndo();
    if (!e) return false;
    for (let i = e.changes.length - 1; i >= 0; i--) (e.changes[i] as Change).revert(this);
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
    for (const c of e.changes) c.apply(this);
    return true;
  }

  toggleLock(): 'opened' | 'closed' | 'ignored' {
    if (this.phase === 'clearing' || this.phase === 'digging' || this.phase === 'building') {
      this.events.onBlocked?.();
      return 'ignored';
    }
    this.cancelSurvey();
    if (this.run.open(this.path.samples, this.connectedToDock)) {
      this.events.onLock?.(true);
      return 'opened';
    }
    if (this.run.close()) {
      this.completed = false;
      this.events.onLock?.(false);
      return 'closed';
    }
    this.events.onBlocked?.();
    return 'ignored';
  }

  update(dt: number): void {
    this.time += dt;
    if (this.run.update(dt)) {
      this.completed = true;
      this.events.onComplete?.();
    }
    if (this.clearing && this.time >= this.clearing.endTime) this.finishClearing();
    if (this.building && this.masons.done(this.time)) this.finishBuilding();
    const job = this.job;
    // The crew does not start until the trees and flowers in the way have been cleared.
    if (job && this.phase === 'digging' && job.crew.work(dt)) this.finishDigging();
  }

  /** Bed height and drawn water depth for each sample, from the snapshot taken at lock open. */
  profile(): WaterProfile | null {
    return this.run.profile();
  }

  /** Distance along the track (lock centre outward) that the fill front has reached. */
  get frontDist(): number {
    return this.run.frontDist;
  }

  /**
   * True once the dug canal is joined to the outflow canal, the water has run through to the map
   * edge, and the boat has moored at the dock.
   */
  get docked(): boolean {
    return this.run.docked;
  }

  /** What the route planner plans against: the canal so far, the map and the settings. */
  private get route(): RouteContext {
    return { samples: this.path.samples, map: this.map, cfg: this.cfg };
  }

  /**
   * What the crew would dig from the canal end toward `target`, without digging it. Nothing while
   * editing is blocked.
   */
  plan(target: Pt, maxSteps = 500, useGravity = true): DigPlan {
    if (this.blocked) return noPlan(this.path.end ?? this.map.lock.pos, target);
    return planRoute(this.route, target, maxSteps, useGravity);
  }
}
