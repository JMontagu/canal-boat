import type { Pt } from './heightmap';

/** A map edge. */
export type Edge = 'north' | 'south' | 'east' | 'west';

/** Distance between two points on the ground plane. */
export const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Distance from a point to the nearest point of a polyline. */
export function distToPolyline(p: Pt, poly: Pt[]): number {
  let best = Infinity;
  for (let i = 1; i < poly.length; i++) {
    const d = distToSegment(p, poly[i - 1] as Pt, poly[i] as Pt);
    if (d < best) best = d;
  }
  return best;
}

/** Distance from a point to the segment from `a` to `b`. */
export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const len2 = abx * abx + abz * abz;
  const t =
    len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / len2));
  return Math.hypot(p.x - (a.x + abx * t), p.z - (a.z + abz * t));
}

/**
 * A polyline ready for many "how near is this point, if within `limit`?" questions, as when a
 * whole grid fades with distance from a line. Its segments are grouped in runs, each with a
 * bounding box, and a run whose box is beyond the limit is skipped.
 */
export class NearPolyline {
  /** Per run: the first and last segment end index, then the box: minX, minZ, maxX, maxZ. */
  private readonly runs: Array<[number, number, number, number, number, number]> = [];

  constructor(
    private readonly poly: Pt[],
    private readonly limit: number,
    runLength = 8,
  ) {
    for (let start = 1; start < poly.length; start += runLength) {
      const end = Math.min(poly.length, start + runLength);
      let minX = Infinity;
      let minZ = Infinity;
      let maxX = -Infinity;
      let maxZ = -Infinity;
      for (let i = start - 1; i < end; i++) {
        const q = poly[i] as Pt;
        minX = Math.min(minX, q.x);
        minZ = Math.min(minZ, q.z);
        maxX = Math.max(maxX, q.x);
        maxZ = Math.max(maxZ, q.z);
      }
      this.runs.push([start, end, minX, minZ, maxX, maxZ]);
    }
  }

  /**
   * The same as `distToPolyline(p, poly)` when that is under the limit; otherwise Infinity. A
   * segment's nearest point lies in its run's box, so a skipped run has nothing under the limit.
   */
  dist(p: Pt): number {
    // A hair of slack, so rounding in the box test can never skip a run that counts.
    const reach = this.limit + 1e-6;
    let best = Infinity;
    for (const [start, end, minX, minZ, maxX, maxZ] of this.runs) {
      const dx = Math.max(minX - p.x, 0, p.x - maxX);
      const dz = Math.max(minZ - p.z, 0, p.z - maxZ);
      // Nor can a run further off than the nearest segment so far hold a nearer one.
      const least = Math.min(reach, best + 1e-6);
      if (dx > least || dz > least || dx * dx + dz * dz > least * least) continue;
      for (let i = start; i < end; i++) {
        const d = distToSegment(p, this.poly[i - 1] as Pt, this.poly[i] as Pt);
        if (d < best) best = d;
      }
    }
    return best < this.limit ? best : Infinity;
  }
}

/** True if the segments from `a` to `b` and from `c` to `d` cross. */
export function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt): number => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

/** Distance from a point to a rotated rectangle (a building's footprint); 0 inside it. */
export function distToRect(
  p: Pt,
  r: { x: number; z: number; yaw: number; w: number; d: number },
): number {
  const dx = p.x - r.x;
  const dz = p.z - r.z;
  const c = Math.cos(r.yaw);
  const s = Math.sin(r.yaw);
  // Local x runs along the width, local z along the depth.
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const ox = Math.max(0, Math.abs(lx) - r.w / 2);
  const oz = Math.max(0, Math.abs(lz) - r.d / 2);
  return Math.hypot(ox, oz);
}

/** Points along a polyline, `spacing` apart, keeping the first and last points. */
export function resamplePath(points: Pt[], spacing: number): Pt[] {
  if (points.length < 2) return points.map((p) => ({ ...p }));
  const out: Pt[] = [{ ...(points[0] as Pt) }];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as Pt;
    const b = points[i] as Pt;
    const len = dist(a, b);
    let d = spacing - carry;
    while (d <= len) {
      const t = d / len;
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
      d += spacing;
    }
    carry = len - (d - spacing);
  }
  const last = points[points.length - 1] as Pt;
  if (dist(out[out.length - 1] as Pt, last) > spacing * 0.3) out.push({ ...last });
  else out[out.length - 1] = { ...last };
  return out;
}

/** Total length of a polyline. */
export function polyLength(poly: Pt[]): number {
  let acc = 0;
  for (let i = 1; i < poly.length; i++) acc += dist(poly[i - 1] as Pt, poly[i] as Pt);
  return acc;
}

/** The point and direction `s` units along a polyline. */
export function along(poly: Pt[], s: number): { at: Pt; dir: Pt } {
  let acc = 0;
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1] as Pt;
    const b = poly[i] as Pt;
    const len = dist(a, b);
    if (acc + len >= s || i === poly.length - 1) {
      const t = len > 0 ? Math.min(1, Math.max(0, (s - acc) / len)) : 0;
      return {
        at: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t },
        dir: { x: (b.x - a.x) / (len || 1), z: (b.z - a.z) / (len || 1) },
      };
    }
    acc += len;
  }
  const p = poly[0] as Pt;
  return { at: { ...p }, dir: { x: 1, z: 0 } };
}

/** Radius of the circle through three points; Infinity when they are in a line. */
export function radiusThrough(a: Pt, b: Pt, c: Pt): number {
  const ab = dist(a, b);
  const bc = dist(b, c);
  const ca = dist(c, a);
  const cross = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
  return cross < 1e-9 ? Infinity : (ab * bc * ca) / (2 * cross);
}

/** The tightest bend along a polyline, measured over points `span` apart, skipping `skip` points. */
export function tightestBend(
  points: Pt[],
  span = 3,
  skip: (q: Pt) => boolean = () => false,
): number {
  let best = Infinity;
  for (let i = span; i + span < points.length; i++) {
    const a = points[i - span] as Pt;
    const b = points[i] as Pt;
    const c = points[i + span] as Pt;
    if (skip(a) || skip(b) || skip(c)) continue;
    best = Math.min(best, radiusThrough(a, b, c));
  }
  return best;
}

/** True if a polyline crosses over itself anywhere. */
export function selfCrossing(pts: Pt[]): boolean {
  for (let i = 1; i < pts.length; i++) {
    for (let j = i + 2; j < pts.length; j++) {
      if (segmentsCross(pts[i - 1] as Pt, pts[i] as Pt, pts[j - 1] as Pt, pts[j] as Pt))
        return true;
    }
  }
  return false;
}

/** How many degrees off a right angle a polyline crosses a line at `c`. */
export function crossingAngle(pts: Pt[], c: { at: Pt; dir: Pt }): number {
  let k = 0;
  let bestD = Infinity;
  pts.forEach((q, i) => {
    const d = dist(q, c.at);
    if (d < bestD) {
      bestD = d;
      k = i;
    }
  });
  const a = pts[Math.max(0, k - 2)] as Pt;
  const b = pts[Math.min(pts.length - 1, k + 2)] as Pt;
  const len = dist(a, b) || 1;
  const dot = Math.abs(((b.x - a.x) * c.dir.x + (b.z - a.z) * c.dir.z) / len);
  return Math.abs(90 - (Math.acos(Math.min(1, dot)) * 180) / Math.PI);
}

/** The map edge a point at the boundary of a square map centred on the origin lies on. */
export function edgeOf(p: Pt): Edge {
  if (Math.abs(p.x) >= Math.abs(p.z)) return p.x > 0 ? 'east' : 'west';
  return p.z > 0 ? 'south' : 'north';
}
