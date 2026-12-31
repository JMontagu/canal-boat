import type { BoatPose } from './boatPose';
import type { Pt } from './heightmap';
import { HINGE, hullOutline, widthAt } from './hull';

/** A point the boat's stern post has passed over. */
export interface SternPoint {
  pt: Pt;
  /** A unit vector across the stern's path, to the boat's +x side. */
  side: Pt;
  /** How far back along the path it is from the stern now. */
  behind: number;
}

/** How far the bow moves between the points of the stern's path. */
const STEP = 0.3;

/**
 * The path the stern post, where the rudder hangs, has taken, from where it is now back `reach` along it, newest first. `poseAt`
 * is how the boat lies with its bow that far along its track; the bow is at `s`, and set off from
 * `from`. The points are taken at the same places on the track each time, so they stay put on the
 * water as the boat moves on.
 */
export function sternPath(
  poseAt: (bow: number) => BoatPose,
  s: number,
  from: number,
  length: number,
  reach: number,
): SternPoint[] {
  const aft = (HINGE - 0.5) * length;
  const stern = (bow: number): Pt => {
    const { pt, dir } = poseAt(bow);
    return { x: pt.x - dir.x * aft, z: pt.z - dir.z * aft };
  };
  const pts = [stern(s)];
  const behind = [0];
  let bow = s;
  while (bow > from && (behind[behind.length - 1] as number) < reach) {
    bow = Math.max(from, (Math.ceil(bow / STEP - 1e-6) - 1) * STEP);
    const pt = stern(bow);
    const last = pts[pts.length - 1] as Pt;
    pts.push(pt);
    behind.push((behind[behind.length - 1] as number) + Math.hypot(pt.x - last.x, pt.z - last.z));
  }
  const heading = poseAt(s).dir;
  return pts.map((pt, i) => {
    const newer = pts[Math.max(0, i - 1)] as Pt;
    const older = pts[Math.min(pts.length - 1, i + 1)] as Pt;
    const len = Math.hypot(newer.x - older.x, newer.z - older.z);
    const dir =
      len > 1e-6 ? { x: (newer.x - older.x) / len, z: (newer.z - older.z) / len } : heading;
    return { pt, side: { x: dir.z, z: -dir.x }, behind: behind[i] as number };
  });
}

/** A place along the canal the stern has passed. */
export interface BankPoint {
  /** The middle of the water there. */
  pt: Pt;
  /** A unit vector across the canal. */
  side: Pt;
  /** How far the water reaches either side of the middle. */
  half: number;
  /** Seconds since the stern passed. */
  age: number;
}

/** How far down the hull from the bow the ripple reaches, as a fraction of its length. */
export const RIPPLE_REACH = 0.22;
const RIPPLE_POINTS = 12;
/** How far off the hull the ripple starts, and how much farther off it ends. */
const RIPPLE_OFF = 0.05;
const RIPPLE_LIFT = 0.3;

/**
 * The ripple off one side of the bow (`sign` 1 for +x) of a boat lying in `pose`, from the stem
 * back, drawing away from the hull. `behind` runs from 0 at the stem to 1 at its end.
 */
export function bowRipple(
  { pt, dir }: BoatPose,
  length: number,
  beam: number,
  sign: 1 | -1,
): SternPoint[] {
  const side = { x: dir.z, z: -dir.x };
  return Array.from({ length: RIPPLE_POINTS }, (_, i) => {
    const t = i / (RIPPLE_POINTS - 1);
    const u = t * RIPPLE_REACH;
    const fore = (0.5 - u) * length;
    const out = sign * ((widthAt(u) * beam) / 2 + RIPPLE_OFF + RIPPLE_LIFT * t * t);
    return {
      pt: { x: pt.x + dir.x * fore + side.x * out, z: pt.z + dir.z * fore + side.z * out },
      side,
      behind: t,
    };
  });
}

/** One cross-section of the band round the hull, from the outer edge on +x to that on -x. */
export type BandRow = readonly [outer: Pt, edge: Pt, edge: Pt, outer: Pt];

/**
 * The band of water round a boat lying in `pose`, its rudder over by `rudder` radians: rows from
 * stern to bow, each from the outer edge through the hull's sides to the outer edge. The first and
 * last rows lie `width` beyond the ends.
 */
export function waterlineRows(
  { pt, dir }: BoatPose,
  rudder: number,
  length: number,
  beam: number,
  width: number,
): BandRow[] {
  const along = (p: Pt): number => (p.x - pt.x) * dir.x + (p.z - pt.z) * dir.z;
  const outline = hullOutline({ pt, dir }, length, beam);
  const pairs: Array<[Pt, Pt]> = [];
  for (let i = 0; i + 1 < outline.length; i += 2)
    pairs.push([outline[i] as Pt, outline[i + 1] as Pt]);
  pairs.sort((a, b) => along(a[0]) - along(b[0]));

  // The rudder's part turns about the stern post, its blade to the inside of the turn.
  const hinge = (0.5 - HINGE) * length;
  const [cos, sin] = [Math.cos(rudder), Math.sin(rudder)];
  const swung = (p: Pt): Pt => {
    const back = hinge - along(p);
    if (back <= 0) return p;
    const out = (p.x - pt.x) * dir.z - (p.z - pt.z) * dir.x;
    const fore = hinge - back * cos - out * sin;
    const side = back * sin + out * cos;
    return { x: pt.x + dir.x * fore + dir.z * side, z: pt.z + dir.z * fore - dir.x * side };
  };
  const edges = pairs.map(([a, b]) => [swung(a), swung(b)] as const);

  /** `width` out from point `i` of a side, `sign` 1 for +x. */
  const out = (i: number, k: 0 | 1, sign: number): Pt => {
    const p = (edges[i] as readonly [Pt, Pt])[k];
    const a = (edges[Math.max(0, i - 1)] as readonly [Pt, Pt])[k];
    const b = (edges[Math.min(edges.length - 1, i + 1)] as readonly [Pt, Pt])[k];
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return {
      x: p.x + ((sign * (b.z - a.z)) / len) * width,
      z: p.z - ((sign * (b.x - a.x)) / len) * width,
    };
  };
  const rows: BandRow[] = edges.map(([a, b], i) => [out(i, 0, 1), a, b, out(i, 1, -1)]);
  /** A row `width` beyond the end at `i`, `sign` 1 past the bow. */
  const cap = (i: number, sign: number): BandRow => {
    const [a, b] = edges[i] as readonly [Pt, Pt];
    const past = (p: Pt): Pt => ({
      x: p.x + dir.x * sign * width,
      z: p.z + dir.z * sign * width,
    });
    return [past(a), past(a), past(b), past(b)];
  };
  return [cap(0, -1), ...rows, cap(edges.length - 1, 1)];
}
