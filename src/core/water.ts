/**
 * Water reach is one pure function of the bed heights along the canal and the lock's water level.
 * Water travels outward from the lock until it meets the first cell whose bed is at or above the
 * level (less a small dryness threshold). Everything beyond stays dry.
 */
export function computeReach(bed: ArrayLike<number>, H: number, dryThreshold: number): number {
  for (let i = 0; i < bed.length; i++) {
    if (H - (bed[i] as number) <= dryThreshold) return i;
  }
  return bed.length;
}

/** Depth of water at `level` over the bed; 0 where it is no deeper than the dryness threshold. */
export function cellDepth(level: number, bed: number, dryThreshold: number): number {
  const d = level - bed;
  return d <= dryThreshold ? 0 : d;
}

/** Samples over which the leading edge of the water eases in. */
export const FRONT_LENGTH = 5;

const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/**
 * The water in the canal at one moment of its playback. Its surface has one `level` from end to
 * end (pounds AC-1): filling, the front only fades into view, and draining, it all sinks together.
 */
export interface WaterState {
  level: number;
  /** Depth of water over the bed at each sample, 0 where there is none. */
  depth: Float32Array;
  /** How far the fill front has brought each sample into view, 0 to 1. */
  shown: Float32Array;
}

/**
 * The water for the current playback state. `fill` is how many samples the fill front has passed;
 * the front is softened over `frontLength` samples. Draining takes it down by the canal's depth.
 */
export function waterProfile(
  bed: ArrayLike<number>,
  H: number,
  canalDepth: number,
  dryThreshold: number,
  wetCount: number,
  fill: number,
  drainLevel: number,
  frontLength = FRONT_LENGTH,
): WaterState {
  const level = H - canalDepth * (1 - drainLevel);
  const depth = new Float32Array(bed.length);
  const shown = new Float32Array(bed.length);
  for (let i = 0; i < Math.min(wetCount, bed.length); i++) {
    shown[i] = smooth((fill - i) / frontLength);
    // While it drains the last of it shows, however shallow, so nothing vanishes early.
    if (shown[i]) depth[i] = cellDepth(level, bed[i] as number, drainLevel < 1 ? 0 : dryThreshold);
  }
  return { level, depth, shown };
}

export type LockState = 'closed' | 'filling' | 'full' | 'draining';

/** Plays back the fill front after the lock opens, and the drain after it closes. */
export class WaterPlayback {
  state: LockState = 'closed';
  wetCount = 0;
  /** Samples the front has passed, as a float. Runs a little past the last wet cell. */
  fill = 0;
  /** 1 while holding water, falling to 0 as the canal drains. */
  drainLevel = 1;
  private drainT = 0;

  /** The lock is not closed, so digging and undo are blocked. */
  get blocksEditing(): boolean {
    return this.state !== 'closed';
  }

  get isOpen(): boolean {
    return this.state === 'filling' || this.state === 'full';
  }

  open(wetCount: number): boolean {
    if (this.state !== 'closed') return false;
    this.wetCount = wetCount;
    this.fill = 0;
    this.drainLevel = 1;
    this.state = 'filling';
    return true;
  }

  close(): boolean {
    if (!this.isOpen) return false;
    this.state = 'draining';
    this.drainT = 0;
    return true;
  }

  update(dt: number, cellsPerSecond: number, drainTime: number): void {
    if (this.state === 'filling') {
      // The front keeps easing in for a few samples after it reaches the last wet cell.
      const end = this.wetCount + FRONT_LENGTH;
      this.fill = Math.min(end, this.fill + cellsPerSecond * dt);
      if (this.fill >= end) this.state = 'full';
    } else if (this.state === 'draining') {
      this.drainT += dt;
      this.drainLevel = Math.max(0, 1 - this.drainT / Math.max(0.01, drainTime));
      if (this.drainLevel <= 0) {
        this.state = 'closed';
        this.fill = 0;
        this.wetCount = 0;
        this.drainLevel = 1;
      }
    }
  }
}

/**
 * How far along the track the boat's centre may go. If the water reaches the end of the canal the
 * boat goes all the way. If something stops the water, the boat stops short so its bow is still
 * in deep water: it halts `bowClearance` before the last sample whose water is at least
 * `minDepthFraction` of the canal depth.
 */
export function boatStopDistance(
  bed: ArrayLike<number>,
  dist: ArrayLike<number>,
  H: number,
  canalDepth: number,
  dryThreshold: number,
  wetCount: number,
  minDepthFraction: number,
  bowClearance: number,
): number {
  if (wetCount <= 0) return 0;
  if (wetCount >= bed.length) return dist[wetCount - 1] as number;
  for (let k = wetCount - 1; k >= 0; k--) {
    if (cellDepth(H, bed[k] as number, dryThreshold) >= minDepthFraction * canalDepth) {
      return Math.max(0, (dist[k] as number) - bowClearance);
    }
  }
  return 0;
}
