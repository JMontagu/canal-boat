import type { Pt } from './heightmap';

/** Samples to a block. */
const BLOCK = 16;
/** Spare for rounding, so no block that could hold the nearest is left out. */
const SPARE = 1e-6;

/**
 * Finds the nearest of a line's samples to a point. The samples are boxed in blocks, so those of a
 * block too far off to matter are never looked at.
 */
export class NearestOn {
  /** Each block's box: least x, least z, most x, most z. */
  private readonly boxes: number[] = [];

  constructor(private readonly samples: readonly Pt[]) {
    for (let k = 0; k < samples.length; k += BLOCK) {
      const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const p of samples.slice(k, k + BLOCK)) {
        box[0] = Math.min(box[0], p.x);
        box[1] = Math.min(box[1], p.z);
        box[2] = Math.max(box[2], p.x);
        box[3] = Math.max(box[3], p.z);
      }
      this.boxes.push(...box);
    }
  }

  /** The first nearest sample to `q` after sample `after`, or null if none is `within` of it. */
  find(q: Pt, after: number, within: number): { i: number; d: number } | null {
    const { samples, boxes } = this;
    const { x, z } = q;
    let i = -1;
    let d = Infinity;
    /** The square of a distance too far to matter. */
    let far = (within + SPARE) ** 2;
    const first = Math.max(0, after + 1);
    for (let b = Math.floor(first / BLOCK); b * 4 < boxes.length; b++) {
      const dx = Math.max((boxes[b * 4] as number) - x, 0, x - (boxes[b * 4 + 2] as number));
      const dz = Math.max((boxes[b * 4 + 1] as number) - z, 0, z - (boxes[b * 4 + 3] as number));
      if (dx * dx + dz * dz > far) continue;
      const end = Math.min(samples.length, (b + 1) * BLOCK);
      for (let k = Math.max(first, b * BLOCK); k < end; k++) {
        const p = samples[k] as Pt;
        const ex = p.x - x;
        const ez = p.z - z;
        if (ex * ex + ez * ez > far) continue;
        const e = Math.hypot(ex, ez);
        if (e >= d) continue;
        i = k;
        d = e;
        far = Math.min(far, (d + SPARE) ** 2);
      }
    }
    return i < 0 || d > within ? null : { i, d };
  }
}
