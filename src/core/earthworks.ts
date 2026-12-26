import type { Config } from './config';
import type { Heightmap, Pt } from './heightmap';

/** The furthest the land may lie from the water, and the shape of an embankment. */
export interface EarthCfg {
  /** The furthest the land may lie below the water and be embanked. */
  maxEmbankment: number;
  /** The furthest the land may rise above the water and be cut through level. */
  maxCutting: number;
  /** Width of an embankment's level top, from the canal's edge to where its side starts. */
  topWidth: number;
  /** How far an embankment's sides run out for each unit of height. */
  sideRun: number;
}

/**
 * The shape the studio sheets were drawn with. The game does not use it yet: these become `canal`
 * settings, in the tuning panel, when the earthworks go into the world.
 */
export const EARTH_SHAPE: EarthCfg = {
  maxEmbankment: 1.5,
  maxCutting: 1.5,
  topWidth: 1.2,
  sideRun: 2,
};

type CanalShape = Pick<Config['canal'], 'width' | 'depth' | 'bankRun'>;

/** Everything that decides the shape of a pound's earthworks. */
export interface PoundShape {
  /** The pound's water level. */
  level: number;
  canal: CanalShape;
  earth: EarthCfg;
}

/** Earth heaped up level at `top` within `half` of a point, then sloping down: a step of a ramp. */
export interface Heap extends Pt {
  top: number;
  half: number;
}

/** The furthest a slope is followed from the canal, so a slope that never lands still ends. */
const FAR = 16;
/** A slope lower than this is no earthwork: the land is about level with the water. */
export const MIN_SLOPE = 0.05;

/** From the canal's centre line to its edge, where the banks reach the water's level. */
export const edgeOf = (canal: CanalShape): number => canal.width / 2 + canal.depth * canal.bankRun;

/**
 * The bed's height where the land on the centre line is at `ground`: a fixed depth below the
 * water, except over land too high to cut, where it climbs with the land.
 */
export function bedAt(ground: number, s: PoundShape): number {
  return Math.max(s.level, ground - s.earth.maxCutting) - s.canal.depth;
}

/** The height of the cut `d` from the centre line: the bed, then banks that run on up. */
const cutAt = (d: number, bed: number, canal: CanalShape): number =>
  bed + Math.max(0, d - canal.width / 2) / canal.bankRun;

/** The height of earth heaped to `top` within `half` of a line, `d` from it. */
export const heapAt = (d: number, top: number, half: number, earth: EarthCfg): number =>
  top - Math.max(0, d - half) / earth.sideRun;

/** Visit the grid points within `reach` of `p`, with each one's distance from it. */
function around(hm: Heightmap, p: Pt, reach: number, visit: (idx: number, d: number) => void) {
  const x0 = Math.max(0, Math.ceil(hm.gridX(p.x - reach)));
  const x1 = Math.min(hm.n - 1, Math.floor(hm.gridX(p.x + reach)));
  const z0 = Math.max(0, Math.ceil(hm.gridX(p.z - reach)));
  const z1 = Math.min(hm.n - 1, Math.floor(hm.gridX(p.z + reach)));
  for (let iz = z0; iz <= z1; iz++) {
    const dz = hm.worldOf(iz) - p.z;
    for (let ix = x0; ix <= x1; ix++) {
      const d = Math.hypot(hm.worldOf(ix) - p.x, dz);
      if (d <= reach) visit(hm.index(ix, iz), d);
    }
  }
}

/**
 * Shape the ground for a canal along `samples`, and any `heaps` beside it, from the land as it
 * first was: embanked where it is below the water, then cut to the canal's channel. Ground that
 * `keep` holds for stays as it is, as beyond a holding wall. It depends only on what it is given,
 * never on the order of the samples or on what was dug before.
 */
export function shapeGround(
  hm: Heightmap,
  samples: readonly Pt[],
  heaps: readonly Heap[],
  s: PoundShape,
  keep: (p: Pt) => boolean = () => false,
): void {
  const heap = new Map<number, number>();
  const cut = new Map<number, number>();
  const heapSeeds: number[] = [];
  const cutSeeds: number[] = [];
  const raise = (p: Pt, top: number, half: number): void =>
    around(hm, p, half + FAR, (idx, d) => {
      const h = heapAt(d, top, half, s.earth);
      if (h <= (hm.original[idx] as number)) return;
      if (h > (heap.get(idx) ?? -Infinity)) heap.set(idx, h);
      if (d <= half) heapSeeds.push(idx);
    });
  for (const h of heaps) raise(h, h.top, h.half);
  const crest = edgeOf(s.canal) + s.earth.topWidth;
  for (const p of samples) {
    raise(p, s.level, crest);
    const bed = bedAt(hm.groundAt(p.x, p.z), s);
    around(hm, p, FAR, (idx, d) => {
      const h = cutAt(d, bed, s.canal);
      // Land already lower than the cut is left alone, but earth heaped there is cut too.
      if (h >= Math.max(hm.original[idx] as number, s.level)) return;
      if (h < (cut.get(idx) ?? Infinity)) cut.set(idx, h);
      if (d <= s.canal.width / 2 + hm.spacing) cutSeeds.push(idx);
    });
  }
  keepJoined(hm, heap, heapSeeds);
  keepJoined(hm, cut, cutSeeds);
  for (const idx of new Set([...heap.keys(), ...cut.keys()])) {
    const ix = idx % hm.n;
    const iz = Math.floor(idx / hm.n);
    if (keep({ x: hm.worldOf(ix), z: hm.worldOf(iz) })) continue;
    const land = Math.max(hm.original[idx] as number, heap.get(idx) ?? -Infinity);
    hm.surface[idx] = Math.min(land, cut.get(idx) ?? Infinity);
    hm.markDirty(ix, iz, ix, iz);
  }
}

/**
 * Drop the cells not joined to one of `seeds` through others: a dip or a rise standing apart from
 * the canal, which its slopes would reach only by passing through land that needs no earthwork.
 */
function keepJoined(hm: Heightmap, cells: Map<number, number>, seeds: number[]): void {
  const joined = new Set<number>();
  const next = seeds.filter((i) => cells.has(i));
  for (let i = next.pop(); i !== undefined; i = next.pop()) {
    if (joined.has(i)) continue;
    joined.add(i);
    for (const j of [i - 1, i + 1, i - hm.n, i + hm.n]) {
      if (cells.has(j) && !joined.has(j)) next.push(j);
    }
  }
  for (const i of [...cells.keys()]) if (!joined.has(i)) cells.delete(i);
}

/** One slope of an earthwork, seen from above: a line down it from its top to its foot. */
export interface Slope {
  kind: 'embankment' | 'cutting' | 'ramp';
  top: Pt;
  foot: Pt;
  /** Heights of the two ends once built. */
  topY: number;
  footY: number;
}

/** The way across a line at point `i`, to its left: a unit vector. */
export function acrossAt(line: readonly Pt[], i: number): Pt {
  const a = line[Math.max(0, i - 1)] as Pt;
  const b = line[Math.min(line.length - 1, i + 1)] as Pt;
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { x: -(b.z - a.z) / len, z: (b.x - a.x) / len };
}

/** Step out from `p` along `n` until `past` holds at a distance; null if it never does. */
function walk(p: Pt, n: Pt, from: number, past: (at: Pt, d: number) => boolean): number | null {
  for (let d = from; d <= from + FAR; d += 0.1) {
    if (past({ x: p.x + n.x * d, z: p.z + n.z * d }, d)) return d;
  }
  return null;
}

/** True if another point of `line` is clearly nearer to `at`, `d` from its own: inside a bend. */
const crowded = (line: readonly Pt[], at: Pt, d: number): boolean =>
  line.some((q) => Math.hypot(q.x - at.x, q.z - at.z) < d - 0.2);

/**
 * The slopes either side of a canal along `samples`: down from an embankment's level top to the
 * land, and down from a cutting's top edge to the canal. None where the land is about level with
 * the water, and none where slopes inside a bend would cross.
 */
export function canalSlopes(hm: Heightmap, samples: readonly Pt[], s: PoundShape): Slope[] {
  const out: Slope[] = [];
  const edge = edgeOf(s.canal);
  const crest = edge + s.earth.topWidth;
  samples.forEach((p, i) => {
    const left = acrossAt(samples, i);
    const bed = bedAt(hm.groundAt(p.x, p.z), s);
    for (const side of [1, -1]) {
      const n = { x: left.x * side, z: left.z * side };
      const at = (d: number): Pt => ({ x: p.x + n.x * d, z: p.z + n.z * d });
      const land = (q: Pt): number => hm.groundAt(q.x, q.z);
      const rim = land(at(edge));
      if (rim > bed + s.canal.depth + MIN_SLOPE) {
        const d = walk(p, n, edge, (q, r) => land(q) <= cutAt(r, bed, s.canal));
        if (d === null || crowded(samples, at(d), d)) continue;
        out.push({
          kind: 'cutting',
          top: at(d),
          foot: at(edge),
          topY: land(at(d)),
          footY: bed + s.canal.depth,
        });
      } else if (land(at(crest)) < s.level - MIN_SLOPE) {
        const d = walk(p, n, crest, (q, r) => land(q) >= heapAt(r, s.level, crest, s.earth));
        if (d === null || crowded(samples, at(d), d)) continue;
        out.push({
          kind: 'embankment',
          top: at(crest),
          foot: at(d),
          topY: s.level,
          footY: land(at(d)),
        });
      }
    }
  });
  return out;
}

/**
 * An earth ramp for a path along `line`, `half` wide either side, coming down from height `top`
 * at its first point by `grade` until it meets the land. Its heaps, to shape the ground with; the
 * path beyond the last of them lies on the land.
 */
export function rampAlong(
  hm: Heightmap,
  line: readonly Pt[],
  top: number,
  grade: number,
  half: number,
): Heap[] {
  const out: Heap[] = [];
  let run = 0;
  for (let i = 0; i < line.length; i++) {
    const p = line[i] as Pt;
    if (i > 0) {
      const q = line[i - 1] as Pt;
      run += Math.hypot(p.x - q.x, p.z - q.z);
    }
    const h = top - run * grade;
    if (h <= hm.groundAt(p.x, p.z)) break;
    out.push({ ...p, top: h, half });
  }
  return out;
}

/** The slopes down either side of a ramp, leaving out any that would run on to the canal. */
export function rampSlopes(
  hm: Heightmap,
  ramp: readonly Heap[],
  samples: readonly Pt[],
  s: PoundShape,
): Slope[] {
  const out: Slope[] = [];
  const crest = edgeOf(s.canal) + s.earth.topWidth;
  ramp.forEach((h, i) => {
    if (samples.some((q) => Math.hypot(q.x - h.x, q.z - h.z) < crest)) return;
    const left = acrossAt(ramp, i);
    for (const side of [1, -1]) {
      const n = { x: left.x * side, z: left.z * side };
      const at = (d: number): Pt => ({ x: h.x + n.x * d, z: h.z + n.z * d });
      const d = walk(
        h,
        n,
        h.half,
        (q, r) => hm.groundAt(q.x, q.z) >= heapAt(r, h.top, h.half, s.earth),
      );
      if (d === null) continue;
      const footY = hm.groundAt(at(d).x, at(d).z);
      if (h.top - footY < MIN_SLOPE) continue;
      out.push({ kind: 'ramp', top: at(h.half), foot: at(d), topY: h.top, footY });
    }
  });
  return out;
}

/** The slopes that no ramp or bridge covers: nothing is drawn over the path's own works. */
export function uncovered(
  slopes: readonly Slope[],
  hm: Heightmap,
  heaps: readonly Heap[],
  decks: ReadonlyArray<(p: Pt) => boolean>,
  earth: EarthCfg,
): Slope[] {
  const under = (p: Pt): boolean =>
    decks.some((on) => on(p)) ||
    heaps.some(
      (h) => heapAt(Math.hypot(p.x - h.x, p.z - h.z), h.top, h.half, earth) > hm.groundAt(p.x, p.z),
    );
  return slopes.filter(({ top, foot }) => !under(top) && !under(foot));
}
