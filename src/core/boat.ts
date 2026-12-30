export type BoatPhase = 'waiting' | 'sailing' | 'moored' | 'departing' | 'gone';

/** Where the bow waits, along the track from the lock's middle: just behind the shut gates. */
export const LOCK_BOW = 2;

export interface BoatContext {
  waterOpen: boolean;
  /** Distance along the track the fill front has reached. All distances are the bow's. */
  frontDist: number;
  /** Farthest the boat may sail while the way ahead is not clear: the last deep water. */
  reachDist: number;
  speed: number;
  delay: number;
  /** Where the boat moors, at the dock. Missing when the canal is not joined to the dock. */
  moorDist?: number;
  /** The end of the track, off the edge of the map, where the boat leaves. */
  exitDist?: number;
  /** How long the boat stays moored while the passengers get off, in seconds. */
  unloadTime?: number;
}

/**
 * The boat waits in the lock, then follows the fill front at a steady pace. If the canal is joined
 * to the dock it moors there while the passengers get off, then carries on along the outflow
 * canal and leaves the map. If the lock closes while it is away it fades out and reappears in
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
  /** True from the moment the boat reaches the dock until the lock is closed. */
  arrived = false;
  /** Seconds spent moored. */
  unloadT = 0;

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
          this.unloadT = 0;
        }
      } else {
        this.alpha = Math.min(1, this.alpha + dt / 0.6);
      }
      return;
    }
    const moor = ctx.moorDist ?? Infinity;
    const exit = ctx.exitDist ?? Infinity;
    switch (this.phase) {
      case 'waiting':
      case 'sailing': {
        this.alpha = Math.min(1, this.alpha + dt / 0.6);
        const limit = Math.min(ctx.frontDist - ctx.delay, ctx.reachDist);
        if (limit > this.s) this.s = Math.min(limit, this.s + ctx.speed * dt);
        this.phase = this.s > LOCK_BOW ? 'sailing' : 'waiting';
        if (Number.isFinite(moor) && this.s >= moor - 1e-6) {
          this.s = moor;
          this.phase = 'moored';
          this.arrived = true;
          this.unloadT = 0;
        }
        break;
      }
      case 'moored':
        this.unloadT += dt;
        if (this.unloadT >= (ctx.unloadTime ?? 0)) this.phase = 'departing';
        break;
      case 'departing': {
        const limit = Math.min(ctx.frontDist - ctx.delay, exit);
        if (limit > this.s) this.s = Math.min(limit, this.s + ctx.speed * dt);
        this.alpha = Math.max(0, Math.min(1, (exit - this.s) / 2.5));
        if (this.s >= exit - 1e-6) {
          this.phase = 'gone';
          this.alpha = 0;
        }
        break;
      }
      case 'gone':
        break;
    }
  }
}
