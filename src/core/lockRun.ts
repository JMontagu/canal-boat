import type { Activity } from './activity';
import { Boat, LOCK_BOW } from './boat';
import { HINGE } from './hull';
import { sternPath, type SternPoint } from './wake';
import { WakeTrail } from './wakeTrail';
import { poseOn, type BoatPose } from './boatPose';
import { boatTrack } from './boatTrack';
import type { Config } from './config';
import type { PathBridge } from './footpath';
import { dist } from './geometry';
import { rudderAngle } from './helm';
import type { Pt } from './heightmap';
import { SAMPLE_SPACING, type MapData } from './mapgen';
import { bridgeNarrows, gateNarrows } from './narrows';
import { Softening } from './softening';
import {
  boatStopDistance,
  computeReach,
  waterProfile,
  WaterPlayback,
  type WaterState,
} from './water';

/** The canal as it stood when the lock opened. Editing is blocked until the water has drained. */
interface Snapshot {
  /** The canal the water runs along: the dug path, then the outflow canal if they are joined. */
  samples: Pt[];
  /** True when the dug canal is joined to the outflow canal at the dock. */
  connected: boolean;
  /** How many of `samples` are the dug canal. */
  dugCount: number;
  bed: number[];
  /** Distance along the track (lock centre, then each sample) of each sample. */
  dist: number[];
  wetCount: number;
  /** The canal's shape then: a change waits until the water has drained (pounds, Tuning). */
  canal: Config['canal'];
  /** Farthest the boat's bow may travel. */
  boatReach: number;
  /**
   * The boat's own track: the samples, rounded off where they meet the outflow once the water
   * runs through, and the distance along it of each point and of the dock.
   */
  track: Pt[];
  trackDist: number[];
  dockDist: number;
}

/** A point along the canal the water runs in, from the lock outward. */
export interface TrackPoint {
  pt: Pt;
  dir: Pt;
  /** Index of the sample at or before this point, -1 inside the lock. */
  sample: number;
  /** Fraction of the way to the next sample. */
  t: number;
}

/** Seconds the rudder takes to ease to the middle when the boat stops, and back over. */
const HELM_EASE = 0.8;

export interface LockRunEvents {
  /** The boat has reached the dock: the canal is complete. */
  onDocked?: () => void;
}

/** The water along the canal, and the bed under it, for the views. */
export interface WaterProfile extends WaterState {
  samples: Pt[];
  connected: boolean;
  bed: number[];
  wetCount: number;
  dist: number[];
  /** The canal's shape when the lock opened. */
  canal: Config['canal'];
}

/**
 * One run of the water and the boat: the lock opens, the water fills the canal as far as it can,
 * the boat follows the fill front and, if the canal reaches the dock, sails past it and off
 * the map. When the lock closes the water drains and the boat fades back to the lock.
 *
 * As an activity it runs for the whole game and is never done: even with the lock closed the boat
 * still fades back to it. The camera follows the boat, or the water front, while there is water.
 */
export class LockRun implements Activity {
  readonly water = new WaterPlayback();
  readonly boat = new Boat();
  readonly trail = new WakeTrail();
  private snap: Snapshot | null = null;
  /** Worked out along the snapshot's track, so renewed with it. */
  private softening = new Softening();
  /** How much of the rudder's swing shows: it eases away while the boat is stopped. */
  private helm = 0;

  constructor(
    private readonly map: Pick<MapData, 'hm' | 'H' | 'lock' | 'outflow' | 'dock'>,
    private readonly cfg: Config,
    private readonly events: LockRunEvents = {},
    /** The path bridges standing over the canal, which the boat passes under. */
    private readonly bridges: () => readonly PathBridge[] = () => [],
  ) {}

  /** Editing is blocked while there is water in the canal. */
  get blocksEditing(): boolean {
    return this.water.blocksEditing;
  }

  /** The boat's middle once it is under way, else the water front; nothing while closed. */
  focus(_time: number): Pt | null {
    if (this.water.state === 'closed') return null;
    const middle = this.boat.s - this.cfg.boat.length / 2;
    return this.pointAt(this.boat.s > LOCK_BOW + 0.5 ? middle : this.frontDist).pt;
  }

  /**
   * Open the lock on the canal `dug`, which joins the outflow canal at the dock when `connected`.
   * False if the lock is not closed.
   */
  open(dug: Pt[], connected: boolean): boolean {
    if (this.water.state !== 'closed') return false;
    const { hm, H, lock, outflow } = this.map;
    const { canal, water, boat } = this.cfg;
    const samples = connected ? [...dug, ...outflow] : [...dug];
    const bed = samples.map((s) => hm.surfaceAt(s.x, s.z));
    const wetCount = computeReach(bed, H, water.dryThreshold);
    /** The distance from the lock's middle to each point. */
    const along = (points: readonly Pt[]): number[] => {
      let acc = 0;
      return points.map((p, i) => (acc += dist(i === 0 ? lock.pos : (points[i - 1] as Pt), p)));
    };
    const cum = along(samples);
    const stop = boatStopDistance(
      bed,
      cum,
      H,
      canal.depth,
      water.dryThreshold,
      wetCount,
      boat.minDepth,
      boat.bowClearance,
    );
    // A boat that can sail to the map's edge goes all the way, steering wide at the dock.
    const through = connected && wetCount === bed.length;
    const wide = through ? boatTrack(dug, outflow, this.map.dock) : null;
    const track = wide?.points ?? samples;
    const trackDist = wide ? along(track) : cum;
    const dockDist = trackDist[wide?.dock ?? dug.length - 1] ?? 0;
    const boatReach = through ? (trackDist[trackDist.length - 1] as number) : stop;
    this.snap = {
      samples,
      connected,
      dugCount: dug.length,
      bed,
      dist: cum,
      wetCount,
      boatReach,
      track,
      trackDist,
      dockDist,
      canal: { ...canal },
    };
    this.softening = new Softening();
    this.water.open(wetCount);
    return true;
  }

  /** Close the lock and let the water drain. False if it is not open. */
  close(): boolean {
    return this.water.close();
  }

  /**
   * Advance the water and the boat, telling `onDocked` on the frame the boat reaches the dock.
   * Never done, so always false.
   */
  update(dt: number, _time = 0): boolean {
    const docked = this.step(dt);
    const ease = dt / HELM_EASE;
    this.helm = Math.min(1, Math.max(0, this.helm + (this.boat.moving ? ease : -ease)));
    if (this.boat.s <= LOCK_BOW) this.trail.reset();
    else {
      const stern = this.boat.s - HINGE * this.cfg.boat.length;
      this.trail.update(dt, this.boat.moving, stern, this.snap?.dist ?? []);
    }
    if (docked) this.events.onDocked?.();
    return false;
  }

  /** Advance the water and the boat. True on the frame the boat reaches the dock. */
  private step(dt: number): boolean {
    const cfg = this.cfg;
    this.water.update(dt, cfg.water.frontSpeed / SAMPLE_SPACING, cfg.water.drainTime);
    const snap = this.snap;
    if (!snap || this.water.state === 'closed') {
      this.boat.update(dt, { waterOpen: false, frontDist: 0, reachDist: 0, speed: 0, delay: 0 });
      if (this.water.state === 'closed') this.snap = null;
      return false;
    }
    const reachDist = snap.boatReach;
    const filled = this.water.fill >= snap.wetCount;
    const exitDist = snap.trackDist[snap.trackDist.length - 1] ?? 0;
    const wasArrived = this.boat.arrived;
    this.boat.update(dt, {
      waterOpen: this.water.isOpen,
      // Once the water has run its course the front is no limit on the boat.
      frontDist: filled
        ? (snap.connected ? exitDist : reachDist) + cfg.boat.delay
        : this.distAtFill(snap, this.water.fill),
      reachDist,
      speed: cfg.boat.speed,
      delay: cfg.boat.delay,
      dockDist: snap.connected ? snap.dockDist : undefined,
      exitDist: snap.connected ? exitDist : undefined,
    });
    return !wasArrived && this.boat.arrived;
  }

  /** The water now, along the canal as it was when the lock opened. */
  profile(): WaterProfile | null {
    const snap = this.snap;
    if (!snap) return null;
    const water = waterProfile(
      snap.bed,
      this.map.H,
      snap.canal.depth,
      this.cfg.water.dryThreshold,
      snap.wetCount,
      this.water.fill,
      this.water.drainLevel,
    );
    return {
      samples: snap.samples,
      connected: snap.connected,
      bed: snap.bed,
      canal: snap.canal,
      ...water,
      wetCount: snap.wetCount,
      dist: snap.dist,
    };
  }

  /**
   * The point `s` along the boat's track from the lock's middle, and the way there. Before the
   * middle it runs straight back, to where the supply canal comes in.
   */
  pointAt(s: number): TrackPoint {
    const { lock } = this.map;
    const snap = this.snap;
    if (!snap || s <= 0 || snap.track.length === 0) {
      const pt = { x: lock.pos.x + lock.dir.x * s, z: lock.pos.z + lock.dir.z * s };
      return { pt, dir: lock.dir, sample: -1, t: 0 };
    }
    const at = (j: number): Pt => (j === 0 ? lock.pos : (snap.track[j - 1] as Pt));
    const cum = (j: number): number => (j === 0 ? 0 : (snap.trackDist[j - 1] as number));
    let j = 0;
    while (j < snap.track.length - 1 && cum(j + 1) < s) j++;
    const a = at(j);
    const b = at(j + 1);
    const span = cum(j + 1) - cum(j) || 1;
    const t = Math.min(1, Math.max(0, (s - cum(j)) / span));
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return {
      pt: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t },
      dir: { x: (b.x - a.x) / len, z: (b.z - a.z) / len },
      sample: j - 1,
      t,
    };
  }

  /** How the boat lies with its bow `bow` along the track. */
  poseAt(bow: number): BoatPose {
    const { length } = this.cfg.boat;
    const at = (s: number): Pt => this.pointAt(s).pt;
    return poseOn(at, bow, length, this.pivotAt(bow));
  }

  /** The path the stern post has taken since the boat set off, `reach` back from it. */
  sternPath(reach: number): SternPoint[] {
    const pose = (bow: number): BoatPose => this.poseAt(bow);
    return sternPath(pose, this.boat.s, LOCK_BOW, this.cfg.boat.length, reach);
  }

  /** How the boat lies now, and the sample of the canal under its middle. */
  boatPose(): BoatPose & { sample: number; t: number } {
    const { length } = this.cfg.boat;
    const { sample, t } = this.pointAt(this.boat.s - length / 2);
    const at = (s: number): Pt => this.pointAt(s).pt;
    return { ...poseOn(at, this.boat.s, length, this.pivot), sample, t };
  }

  /**
   * Where the boat turns about now, as a fraction of its length from the bow: `boat.pivot`, moved
   * back near a bridge or the lock gates, where the stern would hit them.
   */
  get pivot(): number {
    return this.pivotAt(this.boat.s);
  }

  /** Where the boat turns about with its bow `bow` along the track. */
  pivotAt(bow: number): number {
    const { boat, bridge, towpath } = this.cfg;
    if (!this.snap) return boat.pivot;
    const bridges = this.bridges();
    const places = [gateNarrows(this.map.lock), ...bridges.map((b) => bridgeNarrows(b, this.cfg))];
    const version = `${bridge.channel} ${bridge.towpath} ${towpath.minWidth} ${bridges.length}`;
    return this.softening.pivotAt((s) => this.pointAt(s).pt, bow, boat, places, version);
  }

  /** How far over the rudder is now, in radians, signed like the turn. */
  get rudder(): number {
    if (!this.snap || this.helm <= 0) return 0;
    const cfg = this.cfg.boat;
    const pivot = this.pivot;
    const at = (s: number): Pt => this.pointAt(s).pt;
    const heading = (x: number): number => {
      const { dir } = poseOn(at, x + pivot * cfg.length, cfg.length, pivot);
      return Math.atan2(dir.x, dir.z);
    };
    // Past here the chord the heading is taken from runs off the end of the track.
    const last = this.trackEnd - cfg.length / 3;
    const x = this.boat.s - pivot * cfg.length;
    return this.helm * rudderAngle(heading, x, last, cfg, pivot);
  }

  /** Distance along the track (lock centre outward) that the fill front has reached. */
  get frontDist(): number {
    const snap = this.snap;
    if (!snap) return 0;
    return this.distAtFill(snap, this.water.fill);
  }

  /** How long the boat's track is, from the lock's middle to its end. */
  get trackEnd(): number {
    return this.snap?.trackDist[this.snap.trackDist.length - 1] ?? 0;
  }

  /** Where the dock is along the track, while the run's canal is joined to it. */
  get dockDist(): number | undefined {
    return this.snap?.connected ? this.snap.dockDist : undefined;
  }

  /**
   * True once the dug canal is joined to the outflow canal, the water has run through to the map
   * edge, and the boat's bow has reached the dock.
   */
  get docked(): boolean {
    const snap = this.snap;
    if (!snap || !snap.connected || this.water.state !== 'full') return false;
    return snap.wetCount === snap.bed.length && this.boat.arrived;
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
}
