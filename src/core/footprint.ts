import { shapeOver, SPLAY, wingAt } from './bridgeShape';
import type { PathBridge } from './footpath';
import type { Config } from './config';
import { edgeOf, type Reach } from './earthworks';
import type { Heightmap, Pt } from './heightmap';
import type { PathWorks } from './pathBridges';
import { rampGround } from './pathRamps';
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

/**
 * A band `halfWidth` either side of a line: a stretch of path, or the canal's cut. Given how far it
 * reaches at each point instead, it is that wide there on each side: the canal with its slopes.
 */
export function band(points: readonly Pt[], width: number | readonly Reach[]): Shape {
  const reach = typeof width === 'number' ? null : width;
  const halfWidth =
    typeof width === 'number' ? width : Math.max(...width.flatMap((r) => [r.left, r.right]));
  /** How far the band is short of its full width beside `at`, on the segment ending at point `i`. */
  const short = (p: Pt, at: Pt, i: number): number => {
    if (!reach) return 0;
    const a = line[i - 1] as Pt;
    const b = line[i] as Pt;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const t = len === 0 ? 0 : Math.hypot(at.x - a.x, at.z - a.z) / len;
    const side = (b.x - a.x) * (p.z - at.z) - (b.z - a.z) * (p.x - at.x) >= 0 ? 'left' : 'right';
    const [ra, rb] = [reach[i - 1] as Reach, (reach[i] ?? reach[i - 1]) as Reach];
    return halfWidth - (ra[side] + (rb[side] - ra[side]) * t);
  };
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
  const closest = (p: Pt, limit: number): { d: number; at: Pt | null; i: number } => {
    const r = halfWidth + limit;
    let best = r * r;
    let at: Pt | null = null;
    let seg = 0;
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
          seg = i;
        }
      }
    }
    return at ? { d: Math.sqrt(best), at, i: seg } : { d: Infinity, at: null, i: 0 };
  };
  return {
    gap: (p, limit) => {
      const { d, at, i } = closest(p, limit);
      return at ? d - halfWidth + short(p, at, i) : Infinity;
    },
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

/** The ground a bridge stands on: its deck across the canal, widening as the wing walls splay. */
function bridgeGround(b: PathBridge, cfg: Pick<Config, 'bridge' | 'towpath'>): Shape {
  const wing = wingAt(shapeOver(b, cfg.bridge, cfg.towpath));
  const deck = rect(b.at, b.dir, b.halfSpan, b.width / 2);
  const splayed = Math.max(1e-6, b.halfSpan - wing);
  return {
    gap: (p) => {
      const dx = p.x - b.at.x;
      const dz = p.z - b.at.z;
      const across = Math.abs(-dx * b.dir.z + dz * b.dir.x);
      const out = Math.max(0, Math.min(across, b.halfSpan) - wing) / splayed;
      return Math.hypot(
        Math.max(0, Math.abs(dx * b.dir.x + dz * b.dir.z) - b.width / 2 - SPLAY * out),
        Math.max(0, across - b.halfSpan),
      );
    },
    nearest: deck.nearest,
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
 * The footprint of a canal line along `points`: its cut, with its slopes as far as they `reach` at
 * each point (or only the cut itself, if not given), and, if the line needs village path works,
 * each bridge with its ramps on the land `hm`, and each new stretch of path (the path as it was is
 * `before`).
 */
export function lineFootprint(
  points: readonly Pt[],
  works: PathWorks | null,
  before: readonly Pt[],
  cfg: Config,
  reach?: readonly Reach[],
  hm?: Heightmap,
): Footprint {
  const shapes: Shape[] = [];
  if (points.length > 0) shapes.push(band(points, reach ?? edgeOf(cfg.canal)));
  if (works) {
    for (const b of works.bridges) shapes.push(bridgeGround(b, cfg));
    for (const s of newStretches(before, works.points)) shapes.push(band(s, cfg.path.width / 2));
    for (const r of hm ? works.ramps : []) {
      const { line, reach: sides } = rampGround(hm as Heightmap, r, cfg.canal);
      shapes.push(band(line, sides));
    }
  }
  return shapes;
}
