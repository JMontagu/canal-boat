import { Boat } from './boat';
import { applyCells, CanalPath, carveSample, History, type Pile } from './canal';
import type { Config } from './config';
import type { Pt } from './heightmap';
import { OUTFLOW_CONNECT, SAMPLE_SPACING, STUB_START, type MapData } from './mapgen';
import { clearDelay, findClearing } from './nature';
import { planWalls, type WallSeg } from './retaining';
import { arcStep, gravityFor, steerStep, turnCircles } from './steering';
import { boatStopDistance, computeReach, waterProfile, WaterPlayback } from './water';

const MAX_SAMPLES = 900;
const PILE_EVERY = 3;
/** The cursor must be this close to the canal end to pick it up and start a survey. */
export const END_SNAP_RADIUS = 3;
/** A survey line snaps onto the dock when the cursor is this close to it. */
export const DOCK_SNAP_RADIUS = 4;
/** One flag is planted for every this many canal samples (2 units apart). */
export const FLAG_EVERY = 4;
/**
 * Flags this many samples ahead of the crew are taken up before it reaches them, so a flag never
 * drops into the canal. 10 samples is 5 units, further than the canal's banks reach.
 */
export const FLAG_CLEAR_AHEAD = 10;

/**
 * idle: nothing planned. surveying: a line of flags follows the cursor. digging: the crew is at
 * work. building: the masons are raising retaining walls where the water would float.
 * clearing: trees are being chopped and flowers wilt to clear the way, before the digging starts.
 */
export type Phase = 'idle' | 'surveying' | 'clearing' | 'digging' | 'building';

export interface DigPlan {
  /** none: digging is not possible now. ok: the target is reachable. tooTight: out of reach for the turn radius. blocked: something is in the way. */
  status: 'none' | 'ok' | 'tooTight' | 'blocked';
  /** Samples the canal would dig, in order. */
  points: Pt[];
  origin: Pt;
  target: Pt;
  circles: { left: Pt; right: Pt; heading: Pt } | null;
  blockedAt: Pt | null;
  /** How hard survey gravity is pulling the line onto the tightest turn, from 0 to 1. */
  pull: number;
}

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

interface DigJob {
  /** The approved survey line. */
  points: Pt[];
  /** Index of the next point to dig. */
  next: number;
  /** Distance the crew can still dig this frame, carried between frames. */
  budget: number;
  cells: Map<number, number>;
  samples: Pt[];
  piles: Pile[];
  sincePile: number;
  side: 1 | -1;
  /** Trees and flowers cleared for this line. */
  cleared: { trees: number[]; flowers: number[] };
}

interface Snapshot {
  /** The canal the water runs along: the dug path, then the outflow canal if they are joined. */
  samples: Pt[];
  /** True when the dug canal is joined to the outflow canal at the dock. */
  connected: boolean;
  bed: number[];
  /** Distance along the track (lock centre, then each sample) of each sample. */
  dist: number[];
  wetCount: number;
  /** Farthest the boat's centre may travel. */
  boatReach: number;
}

const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.z - b.z);

/** All game rules, with no rendering. The view reads this state each frame. */
export class Game {
  readonly path = new CanalPath();
  readonly history = new History();
  readonly piles: Pile[] = [];
  readonly water = new WaterPlayback();
  readonly boat = new Boat();
  phase: Phase = 'idle';
  private surveyPlan: DigPlan | null = null;
  private job: DigJob | null = null;
  private clearing: { endTime: number; focus: Pt } | null = null;
  /** 0 standing, 1 being cleared, 2 gone. */
  readonly treeState: Uint8Array;
  /** The time each tree's clearing began, and the way it falls, away from the canal. */
  readonly treeT0: Float64Array;
  readonly treeFall: Array<[number, number]>;
  readonly flowerState: Uint8Array;
  readonly flowerT0: Float64Array;
  private build: { job: DigJob; walls: WallSeg[]; endTime: number } | null = null;
  /** Retaining walls standing or being built, in order along the canal. */
  readonly walls: WallSeg[] = [];
  /** Seconds of play, which times the walls rising. */
  time = 0;
  /** The canal is complete: the boat has reached the dock. */
  completed = false;
  private maskCount = -1;
  private mask = new Map<number, number>();
  private snap: Snapshot | null = null;

  constructor(
    readonly map: MapData,
    private readonly cfg: Config,
    readonly events: GameEvents = {},
  ) {
    this.treeState = new Uint8Array(map.trees.length);
    this.treeT0 = new Float64Array(map.trees.length);
    this.treeFall = map.trees.map(() => [0, 1] as [number, number]);
    this.flowerState = new Uint8Array(map.flowers.length);
    this.flowerT0 = new Float64Array(map.flowers.length);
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
    if (this.phase === 'building' && this.build) {
      let seg = this.build.walls[0];
      for (const w of this.build.walls) if (w.t0 <= this.time) seg = w;
      if (seg) return this.path.samples[seg.i] ?? this.path.end;
    }
    return this.path.end;
  }

  /** The nature settings, which the views read to time the clearing. */
  cfgNature(): Config['nature'] {
    return this.cfg.nature;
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
    const d = this.dockPoint;
    return dist(cursor, d) <= this.cfg.survey.dockSnap ? { x: d.x, z: d.z } : cursor;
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
      points: plan.points,
      next: 0,
      budget: 0,
      cells: new Map(),
      samples: [],
      piles: [],
      sincePile: 0,
      side: 1,
      cleared: { trees: [], flowers: [] },
    };
    this.startClearing(plan.points);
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
      pts = this.job.points;
    } else if (this.phase === 'digging' && this.job) {
      pts = this.job.points;
      from = this.job.next + FLAG_CLEAR_AHEAD;
    } else if (this.phase === 'surveying' && this.surveyPlan) {
      pts = this.surveyPlan.points;
    }
    const every = Math.max(1, Math.round(this.cfg.survey.flagSpacing / SAMPLE_SPACING));
    const out: Pt[] = [];
    for (let i = from; i < pts.length; i++) {
      if (i % every === every - 1 || i === pts.length - 1) out.push(pts[i] as Pt);
    }
    return out;
  }

  private digNext(job: DigJob): boolean {
    const c = job.points[job.next] as Pt;
    if (!this.canDig(c)) return false;
    const last = this.path.end as Pt;
    carveSample(this.hm, c, this.cfg.canal, (idx, before) => {
      if (!job.cells.has(idx)) job.cells.set(idx, before);
    });
    this.path.push(c);
    job.samples.push(c);
    job.next++;
    this.events.onDig?.(c);
    job.sincePile += SAMPLE_SPACING;
    if (job.sincePile >= PILE_EVERY) {
      job.sincePile = 0;
      this.addPile(job, c, last);
    }
    return true;
  }

  /**
   * Trees and flowers the canal will run through are cleared first, all at the same moment: trees
   * are chopped down, flowers wilt and vanish. The digging starts when the last one is gone.
   */
  private startClearing(points: Pt[]): void {
    const job = this.job as DigJob;
    const reach = this.cfg.canal.width / 2 + this.cfg.canal.depth * this.cfg.canal.bankRun;
    const trees = findClearing(
      points,
      this.map.trees,
      reach + 0.45,
      (i) => this.treeState[i] !== 0,
    );
    const flowers = findClearing(
      points,
      this.map.flowers,
      reach + 0.25,
      (i) => this.flowerState[i] !== 0,
    );
    if (trees.length === 0 && flowers.length === 0) {
      this.phase = 'digging';
      return;
    }
    const chop = Math.max(0.1, this.cfg.nature.chopTime);
    const wilt = Math.max(0.1, this.cfg.nature.wiltTime);
    let end = this.time;
    for (const { index, nearest } of trees) {
      const t = this.map.trees[index] as { x: number; z: number; seed: number };
      const t0 = this.time + clearDelay(t.seed, 0.7);
      this.treeState[index] = 1;
      this.treeT0[index] = t0;
      // The tree falls away from the canal.
      const dx = t.x - nearest.x;
      const dz = t.z - nearest.z;
      const len = Math.hypot(dx, dz);
      const ang = (t.seed % 628) / 100;
      this.treeFall[index] = len > 1e-6 ? [dx / len, dz / len] : [Math.cos(ang), Math.sin(ang)];
      job.cleared.trees.push(index);
      end = Math.max(end, t0 + chop);
    }
    for (const { index } of flowers) {
      const f = this.map.flowers[index] as { seed: number };
      const t0 = this.time + clearDelay(f.seed, 0.7);
      this.flowerState[index] = 1;
      this.flowerT0[index] = t0;
      job.cleared.flowers.push(index);
      end = Math.max(end, t0 + wilt);
    }
    const first = trees[0]?.index !== undefined ? this.map.trees[trees[0].index] : undefined;
    const firstFlower =
      flowers[0]?.index !== undefined ? this.map.flowers[flowers[0].index] : undefined;
    const focus = (first ?? firstFlower ?? points[0]) as Pt;
    this.clearing = { endTime: end, focus: { x: focus.x, z: focus.z } };
    this.phase = 'clearing';
    this.events.onClearStart?.({ trees: trees.length, flowers: flowers.length });
  }

  private finishClearing(): void {
    const job = this.job;
    this.clearing = null;
    if (job) {
      for (const i of job.cleared.trees) this.treeState[i] = 2;
      for (const i of job.cleared.flowers) this.flowerState[i] = 2;
    }
    this.phase = 'digging';
    this.events.onClearDone?.();
  }

  private commit(job: DigJob, walls: WallSeg[]): void {
    if (job.samples.length === 0) return;
    const cells = Int32Array.from(job.cells.keys());
    const before = new Float32Array(cells.length);
    const after = new Float32Array(cells.length);
    cells.forEach((idx, i) => {
      before[i] = job.cells.get(idx) as number;
      after[i] = this.hm.surface[idx] as number;
    });
    this.history.push({
      cells,
      before,
      after,
      samples: job.samples,
      piles: job.piles,
      walls,
      cleared: job.cleared,
    });
  }

  /** The crew has finished digging. Masons then raise walls wherever the water would float. */
  private finishDigging(): void {
    const job = this.job;
    this.job = null;
    if (!job) {
      this.phase = 'idle';
      return;
    }
    const to = this.path.length;
    const from = to - job.samples.length;
    const planned =
      job.samples.length > 0
        ? planWalls(this.hm, this.path.samples, from, to, this.cfg, this.map.H)
        : [];
    if (planned.length === 0) {
      this.commit(job, []);
      this.phase = 'idle';
      this.events.onDigDone?.();
      return;
    }
    const step = SAMPLE_SPACING / Math.max(0.1, this.cfg.canal.wallSpeed);
    const first = (planned[0] as { i: number }).i;
    const walls: WallSeg[] = planned.map((w) => ({ ...w, t0: this.time + (w.i - first) * step }));
    this.walls.push(...walls);
    const endTime = Math.max(...walls.map((w) => w.t0)) + Math.max(0.05, this.cfg.canal.wallRise);
    this.build = { job, walls, endTime };
    this.phase = 'building';
    this.events.onBuildStart?.();
  }

  private finishBuilding(): void {
    const b = this.build;
    this.build = null;
    this.phase = 'idle';
    if (b) this.commit(b.job, b.walls);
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
    applyCells(this.hm, e.cells, e.before);
    this.path.popMany(e.samples.length);
    this.piles.length -= e.piles.length;
    this.walls.length -= e.walls?.length ?? 0;
    // The trees and flowers cleared for the line grow back with it undone.
    for (const i of e.cleared?.trees ?? []) this.treeState[i] = 0;
    for (const i of e.cleared?.flowers ?? []) this.flowerState[i] = 0;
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
    applyCells(this.hm, e.cells, e.after);
    for (const s of e.samples) this.path.push(s);
    for (const pile of e.piles) this.piles.push(pile);
    // Walls of a redone line stand at once.
    for (const w of e.walls ?? []) this.walls.push({ ...w, t0: -Infinity });
    for (const i of e.cleared?.trees ?? []) this.treeState[i] = 2;
    for (const i of e.cleared?.flowers ?? []) this.flowerState[i] = 2;
    return true;
  }

  toggleLock(): 'opened' | 'closed' | 'ignored' {
    if (this.phase === 'clearing' || this.phase === 'digging' || this.phase === 'building') {
      this.events.onBlocked?.();
      return 'ignored';
    }
    this.cancelSurvey();
    if (this.water.state === 'closed') {
      const connected = this.connectedToDock;
      const samples = connected
        ? [...this.path.samples, ...this.map.outflow]
        : [...this.path.samples];
      const bed = samples.map((s) => this.hm.surfaceAt(s.x, s.z));
      const wetCount = computeReach(bed, this.map.H, this.cfg.water.dryThreshold);
      const lock = this.map.lock.pos;
      const cum: number[] = [];
      let acc = 0;
      let prev: Pt = lock;
      for (const s of samples) {
        acc += dist(prev, s);
        cum.push(acc);
        prev = s;
      }
      let boatReach = boatStopDistance(
        bed,
        cum,
        this.map.H,
        this.cfg.canal.depth,
        this.cfg.water.dryThreshold,
        wetCount,
        this.cfg.boat.minDepth,
        this.cfg.boat.bowClearance,
      );
      // The boat moors at the end of the dug canal, at the dock, even though the water runs on.
      if (connected) boatReach = Math.min(boatReach, cum[this.path.length - 1] as number);
      this.snap = { samples, connected, bed, dist: cum, wetCount, boatReach };
      this.water.open(wetCount);
      this.events.onLock?.(true);
      return 'opened';
    }
    if (this.water.close()) {
      this.completed = false;
      this.events.onLock?.(false);
      return 'closed';
    }
    this.events.onBlocked?.();
    return 'ignored';
  }

  update(dt: number): void {
    this.time += dt;
    this.water.update(dt, this.cfg.water.frontSpeed / SAMPLE_SPACING, this.cfg.water.drainTime);
    if (this.clearing && this.time >= this.clearing.endTime) this.finishClearing();
    if (this.build && this.time >= this.build.endTime) this.finishBuilding();
    const job = this.job;
    // The crew does not start until the trees and flowers in the way have been cleared.
    if (job && this.phase === 'digging') {
      job.budget += this.cfg.canal.digSpeed * dt;
      let ok = true;
      while (ok && job.budget >= SAMPLE_SPACING && job.next < job.points.length) {
        ok = this.digNext(job);
        job.budget -= SAMPLE_SPACING;
      }
      if (!ok || job.next >= job.points.length) this.finishDigging();
    }
    const snap = this.snap;
    if (snap && this.water.state !== 'closed') {
      const reachDist = snap.boatReach;
      const filled = this.water.fill >= snap.wetCount;
      const last = snap.dist.length - 1;
      const exitDist = snap.dist[last] ?? 0;
      const moorDist = snap.connected ? (snap.dist[this.path.length - 1] as number) : undefined;
      const wasArrived = this.boat.arrived;
      this.boat.update(dt, {
        waterOpen: this.water.isOpen,
        // Once the water has run its course the front is no limit on the boat.
        frontDist: filled
          ? (snap.connected ? exitDist : reachDist) + this.cfg.boat.delay
          : this.distAtFill(snap, this.water.fill),
        reachDist,
        speed: this.cfg.boat.speed,
        delay: this.cfg.boat.delay,
        moorDist,
        exitDist,
        unloadTime: this.cfg.boat.unloadTime,
      });
      if (!wasArrived && this.boat.arrived) {
        this.completed = true;
        this.events.onComplete?.();
      }
    } else {
      this.boat.update(dt, { waterOpen: false, frontDist: 0, reachDist: 0, speed: 0, delay: 0 });
      if (this.water.state === 'closed') this.snap = null;
    }
  }

  /** Bed height and drawn water depth for each sample, from the snapshot taken at lock open. */
  profile(): {
    samples: Pt[];
    connected: boolean;
    bed: number[];
    depth: Float32Array;
    wetCount: number;
    dist: number[];
  } | null {
    const snap = this.snap;
    if (!snap) return null;
    const depth = waterProfile(
      snap.bed,
      this.map.H,
      this.cfg.canal.depth,
      this.cfg.water.dryThreshold,
      snap.wetCount,
      this.water.fill,
      this.water.drainLevel,
    );
    return {
      samples: snap.samples,
      connected: snap.connected,
      bed: snap.bed,
      depth,
      wetCount: snap.wetCount,
      dist: snap.dist,
    };
  }

  /** Distance along the track (lock centre outward) that the fill front has reached. */
  get frontDist(): number {
    const snap = this.snap;
    if (!snap) return 0;
    return this.distAtFill(snap, this.water.fill);
  }

  /**
   * True once the dug canal is joined to the outflow canal, the water has run through to the map
   * edge, and the boat has moored at the dock.
   */
  get docked(): boolean {
    const snap = this.snap;
    if (!snap || !snap.connected || this.water.state !== 'full') return false;
    if (snap.wetCount !== snap.bed.length) return false;
    return this.boat.s >= snap.boatReach - 1e-6;
  }

  private distAtFill(snap: Snapshot, fill: number): number {
    const d0 = snap.dist[0] ?? 0;
    if (fill <= 0) return 0;
    if (fill < 1) return d0 * fill;
    const f = Math.min(fill - 1, snap.dist.length - 1);
    const i = Math.floor(f);
    const a = snap.dist[i] as number;
    const b = (snap.dist[Math.min(i + 1, snap.dist.length - 1)] as number) ?? a;
    return a + (b - a) * (f - i);
  }

  /**
   * What the crew would dig from the canal end toward `target`, without digging it. `status` says
   * why it stops early: the target is out of reach for the turn radius, or the way is blocked.
   */
  plan(target: Pt, maxSteps = 500, useGravity = true): DigPlan {
    const n = this.path.length;
    const last = this.path.samples[n - 1];
    const prev = this.path.samples[n - 2];
    const R = this.cfg.canal.minRadius;
    if (!last || !prev || this.blocked) {
      const origin = last ?? this.map.lock.pos;
      return {
        status: 'none',
        points: [],
        origin,
        target,
        circles: null,
        blockedAt: null,
        pull: 0,
      };
    }
    const circles = turnCircles(last, prev, R);
    const points: Pt[] = [];
    const done = (
      status: DigPlan['status'],
      pull: number,
      blockedAt: Pt | null = null,
    ): DigPlan => ({
      status,
      points,
      origin: last,
      target,
      circles,
      blockedAt,
      pull,
    });

    // Survey gravity: a target near the tightest turn is reached by following that arc.
    const sv = this.cfg.survey;
    const gravity =
      useGravity && steerStep(last, prev, target, R, SAMPLE_SPACING)
        ? gravityFor(last, prev, target, R, {
            strength: sv.gravity,
            range: sv.gravityRange,
            deadAngle: (sv.deadAngle * Math.PI) / 180,
          })
        : null;
    if (gravity) {
      let l = last;
      let pv = prev;
      let best = dist(target, l);
      for (let i = 0; i < maxSteps; i++) {
        if (best < SAMPLE_SPACING) break;
        const c = arcStep(l, pv, gravity.curvature, SAMPLE_SPACING);
        if (!this.canDig(c, points)) return done('blocked', gravity.pull, c);
        const d = dist(target, c);
        // Stop at the point of the arc closest to the cursor.
        if (d > best && points.length > 0) break;
        points.push(c);
        pv = l;
        l = c;
        best = d;
      }
      return done('ok', gravity.pull);
    }

    let l = last;
    let pv = prev;
    for (let i = 0; i < maxSteps; i++) {
      if (dist(target, l) < SAMPLE_SPACING) return done('ok', 0);
      const c = steerStep(l, pv, target, R, SAMPLE_SPACING);
      if (!c) return done('tooTight', 0);
      if (!this.canDig(c, points)) return done('blocked', 0, c);
      points.push(c);
      pv = l;
      l = c;
    }
    return done('tooTight', 0);
  }

  /** `extra` are samples planned after the current end, which count as part of the canal. */
  private canDig(c: Pt, extra: Pt[] = []): boolean {
    const n = this.path.length + extra.length;
    if (!this.hm.inside(c) || n >= MAX_SAMPLES) return false;
    if (dist(c, this.map.lock.pos) < STUB_START - 0.2) return false;
    // A new sample must keep clear of the canal already dug. Recent samples get a smaller
    // clearance so gentle turns work, but doubling back on yourself does not.
    const limit = this.cfg.canal.width * 0.9;
    for (const f of this.map.feeder) if (dist(f, c) < limit) return false;
    // Houses, and the church, are in the way: the canal keeps a bank's width clear of them.
    const bank = this.cfg.canal.width / 2 + this.cfg.canal.depth * this.cfg.canal.bankRun + 0.4;
    for (const h of this.map.village.houses) if (dist(h, c) < h.radius + bank) return false;
    // The outflow canal is off limits except at its mouth, where the dug canal joins it.
    for (let i = 6; i < this.map.outflow.length; i++) {
      if (dist(this.map.outflow[i] as Pt, c) < limit) return false;
    }
    for (let i = 0; i < n; i++) {
      const back = n - 1 - i;
      const q =
        i < this.path.length ? (this.path.samples[i] as Pt) : (extra[i - this.path.length] as Pt);
      const need = back < 7 ? Math.min(limit, (back + 1) * SAMPLE_SPACING * 0.5) : limit;
      if (dist(q, c) < need) return false;
    }
    return true;
  }

  private addPile(st: DigJob, at: Pt, prev: Pt): void {
    const hx = at.x - prev.x;
    const hz = at.z - prev.z;
    const len = Math.hypot(hx, hz) || 1;
    const nx = -hz / len;
    const nz = hx / len;
    const c = this.cfg.canal;
    const offset = c.width / 2 + c.depth * c.bankRun + c.spoilClearance + 1;
    for (let attempt = 0; attempt < 2; attempt++) {
      const side = st.side;
      st.side = side === 1 ? -1 : 1;
      const pile: Pile = {
        x: at.x + nx * side * offset,
        z: at.z + nz * side * offset,
        radius: 1.1,
        height: 0.55,
      };
      if (!this.hm.inside(pile)) continue;
      if (dist(pile, this.map.lock.pos) < 7 || dist(pile, this.map.dock.pos) < 5) continue;
      if (this.map.feeder.some((f) => dist(f, pile) < 4)) continue;
      if (this.map.outflow.some((f) => dist(f, pile) < 4)) continue;
      if (this.map.village.houses.some((h) => dist(h, pile) < h.radius + 1.5)) continue;
      this.piles.push(pile);
      st.piles.push(pile);
      this.events.onPile?.(pile);
      return;
    }
  }
}
