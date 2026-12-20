import { Boat } from './boat';
import type { Config } from './config';
import { dist } from './geometry';
import type { Pt } from './heightmap';
import { SAMPLE_SPACING, type MapData } from './mapgen';
import { boatStopDistance, computeReach, waterProfile, WaterPlayback } from './water';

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
  /** Farthest the boat's centre may travel. */
  boatReach: number;
}

/** Bed height and drawn water depth for each sample, for the views. */
export interface WaterProfile {
  samples: Pt[];
  connected: boolean;
  bed: number[];
  depth: Float32Array;
  wetCount: number;
  dist: number[];
}

/**
 * One run of the water and the boat: the lock opens, the water fills the canal as far as it can,
 * the boat follows the fill front and, if the canal reaches the dock, moors there and sails off
 * the map. When the lock closes the water drains and the boat fades back to the lock.
 */
export class LockRun {
  readonly water = new WaterPlayback();
  readonly boat = new Boat();
  private snap: Snapshot | null = null;

  constructor(
    private readonly map: Pick<MapData, 'hm' | 'H' | 'lock' | 'outflow'>,
    private readonly cfg: Config,
  ) {}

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
    const cum: number[] = [];
    let acc = 0;
    let prev: Pt = lock.pos;
    for (const s of samples) {
      acc += dist(prev, s);
      cum.push(acc);
      prev = s;
    }
    let boatReach = boatStopDistance(
      bed,
      cum,
      H,
      canal.depth,
      water.dryThreshold,
      wetCount,
      boat.minDepth,
      boat.bowClearance,
    );
    // The boat moors at the end of the dug canal, at the dock, even though the water runs on.
    if (connected) boatReach = Math.min(boatReach, cum[dug.length - 1] as number);
    this.snap = { samples, connected, dugCount: dug.length, bed, dist: cum, wetCount, boatReach };
    this.water.open(wetCount);
    return true;
  }

  /** Close the lock and let the water drain. False if it is not open. */
  close(): boolean {
    return this.water.close();
  }

  /** Advance the water and the boat. True on the frame the boat reaches the dock. */
  update(dt: number): boolean {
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
    const exitDist = snap.dist[snap.dist.length - 1] ?? 0;
    const moorDist = snap.connected ? (snap.dist[snap.dugCount - 1] as number) : undefined;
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
      moorDist,
      exitDist,
      unloadTime: cfg.boat.unloadTime,
    });
    return !wasArrived && this.boat.arrived;
  }

  /** Bed height and drawn water depth for each sample, from the snapshot taken at lock open. */
  profile(): WaterProfile | null {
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
}
