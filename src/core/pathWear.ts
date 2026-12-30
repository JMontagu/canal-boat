import type { Heightmap, Pt } from './heightmap';
import type { WornLine } from './pathStretches';

/** Earth heaped higher than this covers the scar of an old line. */
const COVERED = 0.05;

/**
 * How worn the ground is by the path at each grid vertex, as pairs: the track's shape (1 on it,
 * fading to 0 just past its edge) and the strength of the line that wears it most (1 for the path,
 * less for a scar). Only the grid near each line is visited.
 */
export function pathWear(hm: Heightmap, lines: readonly WornLine[], width: number): Float32Array {
  const n = hm.n;
  const out = new Float32Array(n * n * 2);
  const half = width / 2;
  const reach = half + 0.6;
  for (const line of lines) wearLine(hm, out, line, half, reach);
  return out;
}

function wearLine(
  hm: Heightmap,
  out: Float32Array,
  { points: path, strength, left }: WornLine,
  half: number,
  reach: number,
): void {
  const n = hm.n;
  /** The square of a distance at which nothing is worn, with a little to spare. */
  const clear = (half + 0.61) ** 2;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1] as Pt;
    const b = path[i] as Pt;
    const x0 = Math.floor(hm.gridX(Math.min(a.x, b.x) - reach));
    const x1 = Math.floor(hm.gridX(Math.max(a.x, b.x) + reach)) + 1;
    const z0 = Math.floor(hm.gridX(Math.min(a.z, b.z) - reach));
    const z1 = Math.floor(hm.gridX(Math.max(a.z, b.z) + reach)) + 1;
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const len2 = abx * abx + abz * abz || 1;
    for (let iz = Math.max(0, z0); iz <= Math.min(n - 1, z1); iz++) {
      for (let ix = Math.max(0, x0); ix <= Math.min(n - 1, x1); ix++) {
        const px = hm.worldOf(ix);
        const pz = hm.worldOf(iz);
        const t = Math.max(0, Math.min(1, ((px - a.x) * abx + (pz - a.z) * abz) / len2));
        const dx = px - (a.x + abx * t);
        const dz = pz - (a.z + abz * t);
        // Most points in the box are off the track: they are left out before the slower sums.
        if (dx * dx + dz * dz > clear) continue;
        const d = Math.hypot(dx, dz);
        const w = 1 - Math.min(1, Math.max(0, (d - half + 0.3) / 0.9));
        const idx = iz * n + ix;
        if (left && (hm.surface[idx] as number) - (hm.original[idx] as number) > COVERED) continue;
        const k = idx * 2;
        if (w * strength > (out[k] as number) * (out[k + 1] as number)) {
          out[k] = w;
          out[k + 1] = strength;
        }
      }
    }
  }
}
