export type BoatPhase = 'waiting' | 'sailing' | 'gone';

/** Where the bow waits, along the track from the lock's middle: just behind the shut gates. */
export const LOCK_BOW = 2;

/** How short of the track's end, at the edge of the map, the bow is when the boat has gone. */
export const GONE_SHORT = 0.2;
/** The length of track over which the leaving boat fades. */
const FADE_OVER = 2.5;

export interface BoatContext {
  waterOpen: boolean;
  /** Distance along the track the fill front has reached. All distances are the bow's. */
  frontDist: number;
  /** Farthest the boat may sail while the way ahead is not clear: the last deep water. */
  reachDist: number;
  speed: number;
  delay: number;
  /** Where the dock is. Missing when the canal is not joined to it. */
  dockDist?: number;
  /** The end of the track, at the edge of the map. Missing when the canal is not joined. */
  exitDist?: number;
}

/**
 * The boat waits in the lock, then follows the fill front at a steady pace. If the canal is joined
 * to the dock it glides past the quay without stopping, on along the outflow canal, and fades out
 * before the edge of the map. If the lock closes while it is away it fades out and reappears in
 * the lock.
 */
export class Boat {
  /** Where the bow is along the track, from the lock's middle. It waits at `LOCK_BOW`. */
  s = LOCK_BOW;
  /** True on the frames the boat is under way. */
  moving = false;
  alpha = 1;
  fading = false;
  phase: BoatPhase = 'waiting';
  /** True from the moment the bow reaches the dock until the lock is closed. */
  arrived = false;

  update(dt: number, ctx: BoatContext): void {
    const was = this.s;
    this.advance(dt, ctx);
    this.moving = this.s > was;
  }

  private advance(dt: number, ctx: BoatContext): void {
    if (!ctx.waterOpen) {
      if (this.s > LOCK_BOW || this.fading || this.phase === 'gone') {
        this.fading = true;
        this.alpha = Math.max(0, this.alpha - dt / 0.6);
        if (this.alpha <= 0) {
          this.s = LOCK_BOW;
          this.fading = false;
          this.phase = 'waiting';
          this.arrived = false;
        }
      } else {
        this.alpha = Math.min(1, this.alpha + dt / 0.6);
      }
      return;
    }
    if (this.phase === 'gone') return;
    const gone = (ctx.exitDist ?? Infinity) - GONE_SHORT;
    const limit = Math.min(ctx.frontDist - ctx.delay, ctx.reachDist, gone);
    if (limit > this.s) this.s = Math.min(limit, this.s + ctx.speed * dt);
    this.phase = this.s > LOCK_BOW ? 'sailing' : 'waiting';
    if (ctx.dockDist !== undefined && this.s >= ctx.dockDist - 1e-6) this.arrived = true;
    this.alpha = Math.max(0, Math.min(this.alpha + dt / 0.6, (gone - this.s) / FADE_OVER, 1));
    if (this.s >= gone - 1e-6) {
      this.phase = 'gone';
      this.alpha = 0;
    }
  }
}
