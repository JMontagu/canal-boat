import { NO_TOWPATH } from './towpath';

export interface Pt {
  x: number;
  z: number;
}

export const GRID_N = 256;
export const GRID_SPACING = 0.5;

export interface DirtyRect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/**
 * A square height grid centred on the world origin. `original` never changes; `surface` is what
 * digging edits. Only the dirty rectangle needs to be re-uploaded to the GPU after an edit.
 */
export class Heightmap {
  readonly original: Float32Array;
  readonly surface: Float32Array;
  /**
   * How fully each point is a canal's channel, 0 to 1. The bed can lie just where the land was, so
   * the heights alone don't tell what is dug.
   */
  readonly channel: Float32Array;
  /**
   * Where each point lies across a towpath's track: 0 at its near edge, 1 at its far one, and
   * `NO_TOWPATH` where there is none. The heights alone don't tell the track from a slope.
   */
  readonly towpath: Float32Array;
  private dirtyRect: DirtyRect | null = null;
  /** Goes up with every change. `rowChanged` holds what it was when each row last changed. */
  changes = 0;
  readonly rowChanged: Uint32Array;

  constructor(
    readonly n: number = GRID_N,
    readonly spacing: number = GRID_SPACING,
    original?: Float32Array,
  ) {
    this.original = original ?? new Float32Array(n * n);
    this.surface = new Float32Array(this.original);
    this.channel = new Float32Array(n * n);
    this.towpath = new Float32Array(n * n).fill(NO_TOWPATH);
    this.rowChanged = new Uint32Array(n);
  }

  get halfExtent(): number {
    return ((this.n - 1) * this.spacing) / 2;
  }

  index(ix: number, iz: number): number {
    return iz * this.n + ix;
  }

  gridX(x: number): number {
    return x / this.spacing + (this.n - 1) / 2;
  }

  worldOf(i: number): number {
    return (i - (this.n - 1) / 2) * this.spacing;
  }

  inside(p: Pt): boolean {
    const e = this.halfExtent;
    return p.x >= -e && p.x <= e && p.z >= -e && p.z <= e;
  }

  /** Bilinear sample of any array laid out like the grid. */
  sample(arr: Float32Array, x: number, z: number): number {
    const max = this.n - 1;
    const gx = Math.min(max, Math.max(0, this.gridX(x)));
    const gz = Math.min(max, Math.max(0, this.gridX(z)));
    const ix = Math.min(max - 1, Math.floor(gx));
    const iz = Math.min(max - 1, Math.floor(gz));
    const fx = gx - ix;
    const fz = gz - iz;
    const i = iz * this.n + ix;
    const a = arr[i] as number;
    const b = arr[i + 1] as number;
    const c = arr[i + this.n] as number;
    const d = arr[i + this.n + 1] as number;
    return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
  }

  groundAt(x: number, z: number): number {
    return this.sample(this.original, x, z);
  }

  surfaceAt(x: number, z: number): number {
    return this.sample(this.surface, x, z);
  }

  markDirty(ix0: number, iz0: number, ix1: number, iz1: number): void {
    this.rowChanged.fill(++this.changes, iz0, iz1 + 1);
    const r = this.dirtyRect;
    if (!r) {
      this.dirtyRect = { x0: ix0, z0: iz0, x1: ix1, z1: iz1 };
    } else {
      r.x0 = Math.min(r.x0, ix0);
      r.z0 = Math.min(r.z0, iz0);
      r.x1 = Math.max(r.x1, ix1);
      r.z1 = Math.max(r.z1, iz1);
    }
  }

  markIndexDirty(i: number): void {
    const ix = i % this.n;
    const iz = Math.floor(i / this.n);
    this.markDirty(ix, iz, ix, iz);
  }

  takeDirty(): DirtyRect | null {
    const r = this.dirtyRect;
    this.dirtyRect = null;
    return r;
  }

  /** First point where a ray meets the surface, or null. Marches then bisects. */
  raycast(origin: Pt & { y: number }, dir: Pt & { y: number }, maxDist = 600): Pt | null {
    const step = this.spacing;
    let prevT = 0;
    const above = (t: number): number => {
      const x = origin.x + dir.x * t;
      const z = origin.z + dir.z * t;
      return origin.y + dir.y * t - this.surfaceAt(x, z);
    };
    let prev = above(0);
    if (prev < 0) return null;
    for (let t = step; t <= maxDist; t += step) {
      const cur = above(t);
      if (cur <= 0) {
        let lo = prevT;
        let hi = t;
        for (let k = 0; k < 20; k++) {
          const mid = (lo + hi) / 2;
          if (above(mid) > 0) lo = mid;
          else hi = mid;
        }
        const x = origin.x + dir.x * hi;
        const z = origin.z + dir.z * hi;
        return this.inside({ x, z }) ? { x, z } : null;
      }
      prevT = t;
      prev = cur;
    }
    void prev;
    return null;
  }
}
