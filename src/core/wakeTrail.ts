/** Seconds for the wake to grow as the boat sets off, and to die away once it stops. */
const RISE = 0.8;
const DIE = 1.6;

/**
 * What the boat has left behind on the water: how strongly its wake shows, and when its stern post
 * passed each sample of the canal, for the swells that reach the banks afterwards.
 */
export class WakeTrail {
  /** How much of the wake shows, from 0 while the boat is still to 1 under way. */
  strength = 0;
  private clock = 0;
  private readonly passedAt: number[] = [];

  /**
   * Advance `dt` seconds. The stern post is `stern` along the water, whose samples lie `dist`
   * along it.
   */
  update(dt: number, moving: boolean, stern: number, dist: readonly number[]): void {
    this.clock += dt;
    this.strength = Math.min(1, Math.max(0, this.strength + (moving ? dt / RISE : -dt / DIE)));
    while (this.passedAt.length < dist.length && (dist[this.passedAt.length] as number) <= stern)
      this.passedAt.push(this.clock);
  }

  /** Forget it all, once the boat is back in the lock. */
  reset(): void {
    this.strength = 0;
    this.passedAt.length = 0;
  }

  /** The samples the stern passed within the last `seconds`, each with how long ago. */
  passed(seconds: number): Array<{ sample: number; age: number }> {
    const out: Array<{ sample: number; age: number }> = [];
    for (let i = this.passedAt.length - 1; i >= 0; i--) {
      const age = this.clock - (this.passedAt[i] as number);
      if (age > seconds) break;
      out.push({ sample: i, age });
    }
    return out.reverse();
  }
}
