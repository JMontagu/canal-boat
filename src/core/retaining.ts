import type { Config } from './config';
import type { RevisedList } from './revised';

/** A stretch of stone retaining wall, along one bank, between canal samples `i` and `i + 1`. */
export interface WallSeg {
  i: number;
  /** +1 is the bank to the left of the way the canal runs, -1 the right. */
  side: 1 | -1;
  /** Top of the coping, a little above the water. */
  top: number;
  /** Foot of the wall, below the lower ground it holds the water up from. */
  bottom: number;
  /** Game time when the wall starts to rise. */
  t0: number;
}

/** Distance of a wall's inner face from the canal's centre line. */
export const wallOffset = (canal: Config['canal']): number => canal.width / 2 + 0.2;

/**
 * Which banks have a retaining wall at each canal sample: bit 1 for the left, bit 2 for the right.
 * Walls still waiting to start are left out. The mask is kept and rebuilt only when the walls
 * change, or a few times a second while they are rising.
 */
export class WallMask {
  private key = '';
  private mask = new Map<number, number>();

  /** The mask of `walls` at `time`. `rising` while the masons are building. */
  of(walls: RevisedList<WallSeg>, time: number, rising: boolean): Map<number, number> {
    const key = `${walls.revision}:${rising ? Math.floor(time * 20) : 'still'}`;
    if (key === this.key) return this.mask;
    this.key = key;
    this.mask = new Map();
    for (const w of walls) {
      if (w.t0 > time) continue;
      const bit = w.side === 1 ? 1 : 2;
      for (const i of [w.i, w.i + 1]) this.mask.set(i, (this.mask.get(i) ?? 0) | bit);
    }
    return this.mask;
  }
}
