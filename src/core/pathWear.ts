import type { Heightmap, Pt } from './heightmap';
import type { WornLine } from './pathStretches';

/** Earth heaped higher than this covers the scar of an old line. */
const COVERED = 0.05;

/** What one piece of the path wears: the grid points it reaches, and how much of each. */
interface Wear {
  hm: Heightmap;
  width: number;
  /** The piece's two ends, as they were when this was worked out. */
  ends: readonly [number, number, number, number];
  at: number[];
  worn: number[];
}

/**
 * What each piece of path wears, by the point it starts and the one it ends at. A line's points
 * stay the same objects from frame to frame, so while masons lay a lane only its tip is worked out.
 */
const known = new WeakMap<Pt, WeakMap<Pt, Wear>>();

/** One piece of a line, as it is worn into the ground. */
interface Piece {
  wear: Wear;
  strength: number;
  left: boolean;
}

/**
 * How worn the ground is by the path at each grid vertex, as pairs: the track's shape (1 on it,
 * fading to 0 just past its edge) and the strength of the line that wears it most (1 for the path,
 * less for a scar). It is kept from one call to the next, and only the ground by the pieces that
 * have changed is worn again: while masons lay a lane, that is by its tip.
 */
export class PathWear {
  readonly pairs: Float32Array;
  private pieces: Piece[] = [];
  /** The height map's change the ground was last worn at. */
  private changes = -1;
  /** Marks the ground being worn again. */
  private readonly again: Uint8Array;

  constructor(private readonly hm: Heightmap) {
    this.pairs = new Float32Array(hm.n * hm.n * 2);
    this.again = new Uint8Array(hm.n * hm.n);
  }

  /** Wear the ground by `lines`, and by nothing else. Returns the grid points that may differ. */
  set(lines: readonly WornLine[], width: number): number[] {
    const { hm, pairs, again } = this;
    const before = this.pieces;
    const pieces: Piece[] = [];
    for (const { points, strength, left } of lines)
      for (let i = 1; i < points.length; i++) {
        const wear = wearOf(hm, points[i - 1] as Pt, points[i] as Pt, width);
        pieces.push({ wear, strength, left: left ?? false });
      }
    // Earth heaped on a scar hides it, so once the ground has moved every scar is worn again.
    const moved = hm.changes !== this.changes;
    const same = (a: Piece | undefined, b: Piece | undefined): boolean =>
      a?.wear === b?.wear && a?.strength === b?.strength && a?.left === b?.left;
    const list: number[] = [];
    const look = ({ wear }: Piece): void => {
      for (const idx of wear.at) {
        if (again[idx]) continue;
        again[idx] = 1;
        list.push(idx);
      }
    };
    for (let i = 0; i < Math.max(before.length, pieces.length); i++) {
      const [old, now] = [before[i], pieces[i]];
      if (same(old, now) && !(moved && now?.left)) continue;
      if (old) look(old);
      if (now) look(now);
    }
    this.pieces = pieces;
    this.changes = hm.changes;
    if (list.length === 0) return list;
    for (const idx of list) pairs[idx * 2] = pairs[idx * 2 + 1] = 0;
    for (const { wear, strength, left } of pieces) {
      const { at, worn } = wear;
      for (let j = 0; j < at.length; j++) {
        const idx = at[j] as number;
        if (!again[idx]) continue;
        const w = worn[j] as number;
        const k = idx * 2;
        if (w * strength <= (pairs[k] as number) * (pairs[k + 1] as number)) continue;
        if (left && (hm.surface[idx] as number) - (hm.original[idx] as number) > COVERED) continue;
        pairs[k] = w;
        pairs[k + 1] = strength;
      }
    }
    for (const idx of list) again[idx] = 0;
    return list;
  }
}

/** The wear of `lines` alone, for when it is wanted once. */
export function pathWear(hm: Heightmap, lines: readonly WornLine[], width: number): Float32Array {
  const wear = new PathWear(hm);
  wear.set(lines, width);
  return wear.pairs;
}

function wearOf(hm: Heightmap, a: Pt, b: Pt, width: number): Wear {
  let from = known.get(a);
  if (!from) known.set(a, (from = new WeakMap()));
  const last = from.get(b);
  if (last && last.hm === hm && last.width === width) {
    const [ax, az, bx, bz] = last.ends;
    if (ax === a.x && az === a.z && bx === b.x && bz === b.z) return last;
  }
  const wear = wearAlong(hm, a, b, width);
  from.set(b, wear);
  return wear;
}

function wearAlong(hm: Heightmap, a: Pt, b: Pt, width: number): Wear {
  const n = hm.n;
  const half = width / 2;
  const reach = half + 0.6;
  /** The square of a distance at which nothing is worn, with a little to spare. */
  const clear = (half + 0.61) ** 2;
  const at: number[] = [];
  const worn: number[] = [];
  const x0 = Math.floor(hm.gridX(Math.min(a.x, b.x) - reach));
  const x1 = Math.floor(hm.gridX(Math.max(a.x, b.x) + reach)) + 1;
  const z0 = Math.floor(hm.gridX(Math.min(a.z, b.z) - reach));
  const z1 = Math.floor(hm.gridX(Math.max(a.z, b.z) + reach)) + 1;
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const len2 = abx * abx + abz * abz || 1;
  for (let iz = Math.max(0, z0); iz <= Math.min(n - 1, z1); iz++) {
    const pz = hm.worldOf(iz);
    for (let ix = Math.max(0, x0); ix <= Math.min(n - 1, x1); ix++) {
      const px = hm.worldOf(ix);
      const t = Math.max(0, Math.min(1, ((px - a.x) * abx + (pz - a.z) * abz) / len2));
      const dx = px - (a.x + abx * t);
      const dz = pz - (a.z + abz * t);
      // Most points in the box are off the track: they are left out before the slower sums.
      if (dx * dx + dz * dz > clear) continue;
      const w = 1 - Math.min(1, Math.max(0, (Math.hypot(dx, dz) - half + 0.3) / 0.9));
      if (w <= 0) continue;
      at.push(iz * n + ix);
      worn.push(w);
    }
  }
  return { hm, width, ends: [a.x, a.z, b.x, b.z], at, worn };
}
