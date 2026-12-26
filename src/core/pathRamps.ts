import type { Config } from './config';
import {
  edgeOf,
  heapAt,
  rampAlong,
  rampReach,
  type Heap,
  type PoundShape,
  type Reach,
} from './earthworks';
import { onDeckLine, type DeckEnds, type PathBridge } from './footpath';
import { distToRect, resamplePath } from './geometry';
import type { Heightmap, Pt } from './heightmap';

type House = { x: number; z: number; yaw: number; w: number; d: number };

/** The verge either side of a path on its ramp. */
const VERGE = 0.4;
/** Spacing of a ramp's heaps, close enough that its top is smooth. */
const STEP = 0.25;
/** A ramp longer than this is built steeper, if that is allowed. */
const LONGEST = 24;
/** Steepness of a ramp, in the path's own gradient: as it is, then steeper where room is short. */
const STEEPER = [1, 1.3, 2];
/** How near a building a ramp's side may come. */
const HOUSE_GAP = 1;

/** Half the width of a ramp's level top. */
export const rampHalf = (path: Config['path']): number => path.width / 2 + VERGE;

/** The path beyond each end of a bridge, as far as the next bridge or the end of the path. */
function approaches(
  b: PathBridge,
  points: readonly Pt[],
  bridges: readonly PathBridge[],
): Record<keyof DeckEnds, Pt[]> | null {
  const first = points.findIndex((p) => onDeckLine(p, b));
  if (first < 0) return null;
  let last = first;
  while (last + 1 < points.length && onDeckLine(points[last + 1] as Pt, b)) last++;
  const others = bridges.filter((o) => o.i !== b.i);
  const along = (from: number, step: 1 | -1): Pt[] => {
    const out: Pt[] = [];
    let run = 0;
    for (let j = from; j >= 0 && j < points.length && run < LONGEST * 2; j += step) {
      const p = points[j] as Pt;
      const q = out[out.length - 1] ?? p;
      run += Math.hypot(p.x - q.x, p.z - q.z);
      out.push(p);
      // The next bridge's deck is up at the water's level too, with a ramp of its own.
      if (others.some((o) => onDeckLine(p, o))) break;
    }
    return out;
  };
  const end = (k: 1 | -1): Pt => ({
    x: b.at.x - b.dir.z * b.halfSpan * k,
    z: b.at.z + b.dir.x * b.halfSpan * k,
  });
  const off = [along(first - 1, -1), along(last + 1, 1)] as const;
  // Which way along the path leaves by the bridge's left end.
  const p = points[first] as Pt;
  const q = points[last] as Pt;
  const lat = (r: Pt): number => -(r.x - b.at.x) * b.dir.z + (r.z - b.at.z) * b.dir.x;
  const [left, right] = lat(p) > lat(q) ? off : [off[1], off[0]];
  return { left: [end(1), ...left], right: [end(-1), ...right] };
}

/** One side's ramp: its heaps in order out from the canal. */
export type Ramp = Heap[];

function rampOf(
  hm: Heightmap,
  b: PathBridge,
  line: readonly Pt[],
  grade: number,
  s: PoundShape,
  half: number,
): Ramp {
  const ramp = rampAlong(hm, resamplePath([...line], STEP), s.level, grade, half);
  if (ramp.length === 0) return [];
  // Under the bridge the earth is level, from the embankment's top to the end of the deck. The
  // bridge is wider than the ramp, so its earth stops short enough not to bulge out past the end.
  const end = line[0] as Pt;
  const from = Math.min(edgeOf(s.canal) + s.canal.embankTop, b.halfSpan);
  const under: Heap[] = [];
  const to = b.halfSpan - Math.max(0, b.width / 2 - half);
  for (let d = from; d < to; d += STEP) {
    const t = d / b.halfSpan;
    under.push({
      x: b.at.x + (end.x - b.at.x) * t,
      z: b.at.z + (end.z - b.at.z) * t,
      top: s.level,
      half: b.width / 2,
    });
  }
  return [...under, ...ramp];
}

/**
 * The earth ramps that carry the path along `points` up to the ends of bridge `b`, where the land
 * there is below the water. None where a deck ends on the land.
 */
export function rampsTo(
  hm: Heightmap,
  b: PathBridge,
  points: readonly Pt[],
  bridges: readonly PathBridge[],
  s: PoundShape,
  path: Config['path'],
): Ramp[] {
  const ways = approaches(b, points, bridges);
  if (!ways) return [];
  const { left, right } = b.grades ?? { left: path.maxGrade, right: path.maxGrade };
  return [
    rampOf(hm, b, ways.left, left, s, rampHalf(path)),
    rampOf(hm, b, ways.right, right, s, rampHalf(path)),
  ].filter((r) => r.length > 0);
}

/**
 * How steep each ramp of bridge `b` must be: the path's own gradient where there is room, and up to
 * twice it where the ramp would be too long or run against a building. `steepest` is the steeper of
 * the two, in the path's gradient, or Infinity if even that does not fit.
 */
export function fitRamps(
  hm: Heightmap,
  b: PathBridge,
  points: readonly Pt[],
  bridges: readonly PathBridge[],
  s: PoundShape,
  path: Config['path'],
  houses: readonly House[],
): { grades: DeckEnds; steepest: number } {
  const ways = approaches(b, points, bridges);
  const fit = (line: readonly Pt[]): number => {
    for (const k of STEEPER) {
      const ramp = rampOf(hm, b, line, path.maxGrade * k, s, rampHalf(path));
      const onBank = ramp.filter((h) => h.top < s.level).length;
      if (onBank * STEP > LONGEST) continue;
      const clear = ramp.every((h) => {
        const out = h.half + (h.top - hm.groundAt(h.x, h.z)) * s.canal.embankRun + HOUSE_GAP;
        return houses.every((r) => distToRect(h, r) > out);
      });
      if (clear) return k;
    }
    return Infinity;
  };
  const [l, r] = ways ? [fit(ways.left), fit(ways.right)] : [1, 1];
  const grade = (k: number): number => path.maxGrade * Math.min(k, STEEPER[2] as number);
  return { grades: { left: grade(l), right: grade(r) }, steepest: Math.max(l, r) };
}

/** A ramp as it stands part way through being raised: sunk so that it comes up out of the land. */
export function partRaised(hm: Heightmap, ramp: Ramp, share: number): Ramp {
  if (share >= 1) return ramp;
  const tallest = Math.max(...ramp.map((h) => h.top - hm.groundAt(h.x, h.z)));
  return ramp.map((h) => ({ ...h, top: h.top - tallest * (1 - share) }));
}

/** The ground a ramp takes: its line, and how far its sides reach either side of it. */
export function rampGround(
  hm: Heightmap,
  ramp: Ramp,
  canal: Config['canal'],
): { line: Pt[]; reach: Reach[] } {
  return { line: ramp, reach: rampReach(hm, ramp, canal) };
}

/** The land with these ramps heaped on it, but none of the canal's own works. */
export function rampedLand(
  hm: Heightmap,
  ramps: readonly Ramp[],
  canal: Config['canal'],
): Pick<Heightmap, 'groundAt'> {
  const heaps = ramps.flat();
  return {
    groundAt: (x, z) =>
      heaps.reduce(
        (top, h) => Math.max(top, heapAt(Math.hypot(x - h.x, z - h.z), h.top, h.half, canal)),
        hm.groundAt(x, z),
      ),
  };
}
