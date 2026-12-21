import type { Config } from './config';
import type { Pt } from './heightmap';
import type { PathWorks } from './pathBridges';
import { cutHalfOf } from './pathBridges';
import { newStretches } from './pathPreview';

/**
 * One part of the ground a line's works take: how far a point is from it (0 on it), and the
 * nearest point of it, which a felled tree falls away from.
 */
export interface Shape {
  /** Distance from `p` to the shape's edge; 0 or less on it. Infinity if beyond `limit` past it. */
  gap(p: Pt, limit: number): number;
  /** The point of the shape's middle nearest `p`. */
  nearest(p: Pt): Pt;
}

/** The ground one line's works take: the canal's cut, and any bridges and re-routed path. */
export type Footprint = readonly Shape[];

/** The point of the segment from `a` to `b` nearest `p`. */
function onSegment(p: Pt, a: Pt, b: Pt): Pt {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const len2 = abx * abx + abz * abz;
  const t =
    len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / len2));
  return { x: a.x + abx * t, z: a.z + abz * t };
}

/** Segments per run in a band; a run whose box is out of reach is skipped. */
const RUN = 8;

/** A band `halfWidth` either side of a line: the canal's cut, or a stretch of path. */
export function band(points: readonly Pt[], halfWidth: number): Shape {
  // A lone point is a segment of no length.
  const line = points.length === 1 ? [points[0] as Pt, points[0] as Pt] : points;
  // Per run: its first and last segment, then its box: minX, minZ, maxX, maxZ.
  const runs: Array<[number, number, number, number, number, number]> = [];
  for (let start = 1; start < line.length; start += RUN) {
    const end = Math.min(line.length, start + RUN);
    let minX = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxZ = -Infinity;
    for (let i = start - 1; i < end; i++) {
      const q = line[i] as Pt;
      minX = Math.min(minX, q.x);
      minZ = Math.min(minZ, q.z);
      maxX = Math.max(maxX, q.x);
      maxZ = Math.max(maxZ, q.z);
    }
    runs.push([start, end, minX, minZ, maxX, maxZ]);
  }
  const closest = (p: Pt, limit: number): { d: number; at: Pt | null } => {
    const r = halfWidth + limit;
    let best = r * r;
    let at: Pt | null = null;
    for (const [start, end, minX, minZ, maxX, maxZ] of runs) {
      const dx = Math.max(minX - p.x, 0, p.x - maxX);
      const dz = Math.max(minZ - p.z, 0, p.z - maxZ);
      if (dx * dx + dz * dz >= best) continue;
      for (let i = start; i < end; i++) {
        const q = onSegment(p, line[i - 1] as Pt, line[i] as Pt);
        const d2 = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
        if (d2 < best) {
          best = d2;
          at = q;
        }
      }
    }
    return at ? { d: Math.sqrt(best), at } : { d: Infinity, at: null };
  };
  return {
    gap: (p, limit) => closest(p, limit).d - halfWidth,
    nearest: (p) => closest(p, Infinity).at ?? (line[0] as Pt),
  };
}

/**
 * A rectangle centred on `at`, `halfAlong` either way along `dir` and `halfAcross` either way at
 * right angles to it: a bridge, whose deck runs across the canal, `dir` being the canal's way.
 */
export function rect(at: Pt, dir: Pt, halfAcross: number, halfAlong: number): Shape {
  const local = (p: Pt): { along: number; across: number } => {
    const dx = p.x - at.x;
    const dz = p.z - at.z;
    return { along: dx * dir.x + dz * dir.z, across: -dx * dir.z + dz * dir.x };
  };
  return {
    gap: (p) => {
      const { along, across } = local(p);
      return Math.hypot(
        Math.max(0, Math.abs(along) - halfAlong),
        Math.max(0, Math.abs(across) - halfAcross),
      );
    },
    // The nearest point of the deck's centre line, across the canal.
    nearest: (p) => {
      const across = Math.max(-halfAcross, Math.min(halfAcross, local(p).across));
      return { x: at.x - dir.z * across, z: at.z + dir.x * across };
    },
  };
}

/** Something the works cut down, and the nearest point of the works, which it falls away from. */
export interface CutDown {
  index: number;
  nearest: Pt;
}

/**
 * The items that stand within `margin` of the footprint, skipping those `skip` says are not
 * there to cut. Works for anything the canal clears: it only needs each item's position.
 */
export function cutDown(
  footprint: Footprint,
  items: ReadonlyArray<{ x: number; z: number }>,
  margin: number,
  skip?: (i: number) => boolean,
): CutDown[] {
  const out: CutDown[] = [];
  items.forEach((it, index) => {
    if (skip?.(index)) return;
    let best = margin;
    let hit: Shape | null = null;
    for (const s of footprint) {
      const g = s.gap(it, margin);
      if (g < best) {
        best = g;
        hit = s;
      }
    }
    if (hit) out.push({ index, nearest: hit.nearest(it) });
  });
  return out;
}

/**
 * The footprint of a canal line along `points`: its cut, and, if the line needs village path
 * works, each bridge and each new stretch of path (the path as it was is `before`).
 */
export function lineFootprint(
  points: readonly Pt[],
  works: PathWorks | null,
  before: readonly Pt[],
  cfg: Config,
): Footprint {
  const shapes: Shape[] = [];
  if (points.length > 0) shapes.push(band(points, cutHalfOf(cfg.canal)));
  if (works) {
    for (const b of works.bridges) shapes.push(rect(b.at, b.dir, b.halfSpan, b.width / 2));
    for (const s of newStretches(before, works.points)) shapes.push(band(s, cfg.path.width / 2));
  }
  return shapes;
}
