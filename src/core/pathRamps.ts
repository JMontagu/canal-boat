import { laneAt, shapeOver } from './bridgeShape';
import type { Config } from './config';
import {
  edgeOf,
  heapAt,
  rampAlong,
  rampReach,
  topAt,
  UNDER,
  type Heap,
  type PoundShape,
  type Reach,
} from './earthworks';
import { deckEnds, onDeckLine, type DeckEnds, type PathBridge } from './footpath';
import { distToRect, resamplePath } from './geometry';
import type { Heightmap, Pt } from './heightmap';

type House = { x: number; z: number; yaw: number; w: number; d: number };

/** The verge either side of a path on its ramp. */
const VERGE = 0.4;
/** Spacing of a ramp's heaps, close enough that its top is smooth. */
const STEP = 0.25;
/** A ramp longer than this is built steeper, if that is allowed. */
const LONGEST = 24;
/** How far under the lane a ramp's earth lies where they meet, so the two never flicker. */
const UNDER_LANE = 0.05;
/** How near a building a ramp's side may come. */
const HOUSE_GAP = 1;

/** The gradient of a ramp `k` times as steep as the hump, as the settings stand. */
export const rampGrade = (k: number, bridge: Config['bridge']): number =>
  Math.min(k * bridge.grade, Math.max(bridge.grade, bridge.maxGrade));

/** What a bridge's ramps are worked out from. */
export type RampSettings = Pick<Config, 'path' | 'bridge' | 'towpath'>;

/** The heights of the lane over the water at the two ends of a bridge's masonry. */
export function laneEnds(b: PathBridge, cfg: Pick<Config, 'bridge' | 'towpath'>): DeckEnds {
  const shape = shapeOver(b, cfg.bridge, cfg.towpath);
  // The left end is the offside, the right one the towpath's side.
  return {
    left: laneAt(shape, shape.crown - b.halfSpan),
    right: laneAt(shape, shape.crown + b.halfSpan),
  };
}

/**
 * True if `p` is near enough an end of `b` that its ramp may carry the path there, over ground
 * whose height is `ground` over the water.
 */
export function onRamp(
  p: Pt,
  b: PathBridge,
  cfg: Pick<Config, 'bridge' | 'towpath'>,
  ground: (p: Pt) => number,
): boolean {
  const lane = laneEnds(b, cfg);
  const ends = deckEnds(b, 1);
  return ([lane.left, lane.right] as const).some((top, k) => {
    const end = ends[k] as Pt;
    const long = Math.max(0, top - (ground(end) - b.level)) / cfg.bridge.grade;
    return Math.hypot(p.x - end.x, p.z - end.z) <= long + 1;
  });
}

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
  lane: number,
  grade: number,
  s: PoundShape,
  half: number,
): Ramp {
  const top = b.level + lane - UNDER_LANE;
  const ramp = rampAlong(hm, resamplePath([...line], STEP), top, grade, half);
  if (ramp.length === 0) return [];
  const end = line[0] as Pt;
  const out = { x: (end.x - b.at.x) / b.halfSpan, z: (end.z - b.at.z) / b.halfSpan };
  const from = { ...end, out };
  // Level a little way back under the masonry's end, as the grid is coarser than the walls.
  const back: Heap[] = [];
  for (let d = UNDER; d > 0; d -= STEP)
    back.push({ x: end.x - out.x * d, z: end.z - out.z * d, top, half, from });
  // Under the bridge the earth is level at the water, where an embankment leaves off. The bridge is
  // wider than the ramp, so its earth stops short enough not to bulge out past the end.
  const under: Heap[] = [];
  const near = Math.min(edgeOf(s.canal) + s.canal.embankTop, b.halfSpan);
  for (let d = near; d < b.halfSpan - Math.max(0, b.width / 2 - half); d += STEP) {
    const t = d / b.halfSpan;
    under.push({
      x: b.at.x + (end.x - b.at.x) * t,
      z: b.at.z + (end.z - b.at.z) * t,
      top: b.level,
      half: b.width / 2,
    });
  }
  // Each heap falls the way the path goes there, at the ramp's slope.
  const fall = (i: number): Pt => {
    const a = ramp[Math.max(0, i - 1)] as Heap;
    const c = ramp[Math.min(ramp.length - 1, i + 1)] as Heap;
    const long = Math.hypot(c.x - a.x, c.z - a.z);
    if (long === 0) return { x: out.x * grade, z: out.z * grade };
    return { x: ((c.x - a.x) / long) * grade, z: ((c.z - a.z) / long) * grade };
  };
  // The level earth behind the end falls from the end on, as the ramp's first heap does.
  const first = fall(0);
  return [
    ...under,
    ...back.map((h) => ({
      ...h,
      fall: first,
      hold: (end.x - h.x) * first.x + (end.z - h.z) * first.z,
    })),
    ...ramp.map((h, i) => ({ ...h, from, fall: fall(i) })),
  ];
}

/**
 * The earth ramps that carry the path along `points` up to the ends of bridge `b`, from the height
 * of its lane there. None where the land meets the lane.
 */
export function rampsTo(
  hm: Heightmap,
  b: PathBridge,
  points: readonly Pt[],
  bridges: readonly PathBridge[],
  s: PoundShape,
  cfg: RampSettings,
): Ramp[] {
  const ways = approaches(b, points, bridges);
  if (!ways) return [];
  const lane = laneEnds(b, cfg);
  const { left, right } = b.steep ?? { left: 1, right: 1 };
  return [
    rampOf(hm, b, ways.left, lane.left, rampGrade(left, cfg.bridge), s, rampHalf(cfg.path)),
    rampOf(hm, b, ways.right, lane.right, rampGrade(right, cfg.bridge), s, rampHalf(cfg.path)),
  ].filter((r) => r.length > 0);
}

/**
 * How steep each ramp of bridge `b` must be: the hump's own slope where there is room, and up to
 * `bridge.maxGrade` where the ramp would be too long or run against a building. `steepest` is the
 * steeper of the two, as a multiple of `bridge.grade`, or Infinity if even that does not fit.
 */
export function fitRamps(
  hm: Heightmap,
  b: PathBridge,
  points: readonly Pt[],
  bridges: readonly PathBridge[],
  s: PoundShape,
  cfg: RampSettings,
  houses: readonly House[],
): { steep: DeckEnds; steepest: number } {
  const ways = approaches(b, points, bridges);
  const lane = laneEnds(b, cfg);
  const most = Math.max(1, cfg.bridge.maxGrade / cfg.bridge.grade);
  const fit = (line: readonly Pt[], top: number): number => {
    for (const k of [1, (1 + most) / 2, most]) {
      const ramp = rampOf(hm, b, line, top, cfg.bridge.grade * k, s, rampHalf(cfg.path));
      const long = ramp.filter((h) => h.from && h.top > hm.groundAt(h.x, h.z)).length;
      if (long * STEP > LONGEST) continue;
      const clear = ramp.every((h) => {
        const out = h.half + (h.top - hm.groundAt(h.x, h.z)) * s.canal.embankRun + HOUSE_GAP;
        return houses.every((r) => distToRect(h, r) > out);
      });
      if (clear) return k;
    }
    return Infinity;
  };
  const [l, r] = ways ? [fit(ways.left, lane.left), fit(ways.right, lane.right)] : [1, 1];
  const steep = { left: Math.min(l, most), right: Math.min(r, most) };
  return { steep, steepest: Math.max(l, r) };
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
        (top, h) =>
          Math.max(
            top,
            heapAt(Math.hypot(x - h.x, z - h.z), topAt(h, x - h.x, z - h.z), h.half, canal),
          ),
        hm.groundAt(x, z),
      ),
  };
}
