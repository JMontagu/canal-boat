import { onDeckLine, type PathBridge } from './footpath';
import type { Pt } from './heightmap';
import { SAMPLE_SPACING } from './mapgen';

/**
 * A stretch of the village path that a newly dug line has cut through: path points `a` to `b`
 * (inclusive) lie in the cut.
 * - `cross`: the path goes in on one side of the canal and out on the other, or the canal ends on
 *   it. It needs a bridge.
 * - `bank`: the path goes in and comes out on the same side. It is re-routed along the bank, with
 *   no bridge.
 */
export interface PathCrossing {
  a: number;
  b: number;
  kind: 'cross' | 'bank';
  /** The side of the canal the path comes from: +1 left of the way the canal runs. */
  side: 1 | -1;
  /** The canal samples the stretch lies along, first and last. */
  k0: number;
  k1: number;
  /** The canal sample where the path's centreline crosses the canal's, if it does. */
  kCross: number | null;
}

/** Points of the path closer than this to a stretch in the cut are counted with it. */
const MERGE_GAP = 3;

/** The canal's direction at sample `i`, a unit vector. */
export function tangentAt(samples: readonly Pt[], i: number): Pt {
  const a = samples[Math.max(0, i - 1)] as Pt;
  const b = samples[Math.min(samples.length - 1, i + 1)] as Pt;
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
}

/** The canal sample nearest `p` among samples [from, to). */
export function nearestSample(
  samples: readonly Pt[],
  p: Pt,
  from = 0,
  to = samples.length,
): number {
  let best = Math.max(0, from);
  let bestD = Infinity;
  for (let i = Math.max(0, from); i < Math.min(to, samples.length); i++) {
    const s = samples[i] as Pt;
    const d = (s.x - p.x) ** 2 + (s.z - p.z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** Which side of the canal `p` is on, and whether it is past either end of the canal. */
function sideOf(samples: readonly Pt[], p: Pt): { side: 1 | -1; pastEnd: boolean } {
  const k = nearestSample(samples, p);
  const s = samples[k] as Pt;
  const t = tangentAt(samples, k);
  const dx = p.x - s.x;
  const dz = p.z - s.z;
  const ahead = dx * t.x + dz * t.z;
  const pastEnd = (k === samples.length - 1 && ahead > 0) || (k === 0 && ahead < 0);
  return { side: t.x * dz - t.z * dx >= 0 ? 1 : -1, pastEnd };
}

/**
 * The stretches of path that canal samples [from, to) cut through, in order along the path. A
 * point is in the cut when it is within `cutHalf` of one of those samples. Points crossing on a
 * bridge's deck are left out, so a crossing is bridged only once. A stretch that runs off either end of
 * the path is left out too: there is nothing beyond it to rejoin.
 */
export function findCrossings(
  points: readonly Pt[],
  samples: readonly Pt[],
  from: number,
  to: number,
  cutHalf: number,
  bridges: readonly PathBridge[],
): PathCrossing[] {
  const lo = Math.max(0, from - 1);
  const hi = Math.min(to, samples.length);
  if (hi - lo < 1 || points.length < 3) return [];
  // A quick box test first: most of the path is nowhere near the line.
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (let i = lo; i < hi; i++) {
    const s = samples[i] as Pt;
    minX = Math.min(minX, s.x);
    minZ = Math.min(minZ, s.z);
    maxX = Math.max(maxX, s.x);
    maxZ = Math.max(maxZ, s.z);
  }
  const inCut = points.map((p) => {
    if (p.x < minX - cutHalf || p.x > maxX + cutHalf) return false;
    if (p.z < minZ - cutHalf || p.z > maxZ + cutHalf) return false;
    if (bridges.some((b) => onDeckLine(p, b))) return false;
    const s = samples[nearestSample(samples, p, lo, hi)] as Pt;
    return Math.hypot(s.x - p.x, s.z - p.z) < cutHalf;
  });
  // Group the points in the cut into stretches, joining ones only a few points apart.
  const stretches: Array<[number, number]> = [];
  for (let i = 0; i < points.length; i++) {
    if (!inCut[i]) continue;
    const last = stretches[stretches.length - 1];
    if (last && i - last[1] <= MERGE_GAP) last[1] = i;
    else stretches.push([i, i]);
  }
  const out: PathCrossing[] = [];
  for (const [a, b] of stretches) {
    if (a === 0 || b === points.length - 1) continue;
    const before = sideOf(samples, points[a - 1] as Pt);
    const after = sideOf(samples, points[b + 1] as Pt);
    const ks: number[] = [];
    let kCross: number | null = null;
    let prevSide: number | null = null;
    for (let j = a; j <= b; j++) {
      const p = points[j] as Pt;
      const k = nearestSample(samples, p, lo, hi);
      ks.push(k);
      const s = samples[k] as Pt;
      const t = tangentAt(samples, k);
      const side = Math.sign(t.x * (p.z - s.z) - t.z * (p.x - s.x));
      if (prevSide !== null && side !== 0 && side !== prevSide && kCross === null) kCross = k;
      if (side !== 0) prevSide = side;
    }
    const bank = before.side === after.side && !before.pastEnd && !after.pastEnd;
    out.push({
      a,
      b,
      kind: bank ? 'bank' : 'cross',
      side: before.side,
      k0: Math.min(...ks),
      k1: Math.max(...ks),
      kCross,
    });
  }
  return out;
}

/** How much the canal turns over a bridge's width either side of sample `k`, in radians. */
function bendAt(samples: readonly Pt[], k: number, width: number): number {
  const reach = Math.max(1, Math.round(width / SAMPLE_SPACING));
  const t0 = tangentAt(samples, Math.max(0, k - reach));
  const t1 = tangentAt(samples, Math.min(samples.length - 1, k + reach));
  return Math.acos(Math.max(-1, Math.min(1, t0.x * t1.x + t0.z * t1.z)));
}

/**
 * Canal samples where a crossing's bridge could stand, best first.
 * - A short crossing, no longer along the canal than the bridge is wide: where the path crossed,
 *   then a little either way.
 * - A long crossing: where the canal is straightest, near the middle of the overlap.
 * Only samples of the new line [from, to) are offered.
 */
export function bridgeSites(
  c: PathCrossing,
  samples: readonly Pt[],
  from: number,
  to: number,
  width: number,
): number[] {
  const lo = Math.max(0, from);
  const hi = Math.min(to, samples.length) - 1;
  const clamp = (k: number): number => Math.max(lo, Math.min(hi, k));
  const mid = Math.round((c.k0 + c.k1) / 2);
  const long = (c.k1 - c.k0) * SAMPLE_SPACING > width;
  const ks: number[] = [];
  if (!long) {
    const k0 = clamp(c.kCross ?? mid);
    for (const d of [0, 2, -2, 4, -4, 6, -6, 8, -8]) ks.push(clamp(k0 + d));
  } else {
    const scored: Array<[number, number]> = [];
    for (let k = clamp(c.k0); k <= clamp(c.k1); k++) {
      scored.push([k, bendAt(samples, k, width) + 0.01 * Math.abs(k - mid) * SAMPLE_SPACING]);
    }
    scored.sort((p, q) => p[1] - q[1]);
    for (const [k] of scored) ks.push(k);
  }
  return [...new Set(ks)];
}
