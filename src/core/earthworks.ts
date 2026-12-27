import type { Config } from './config';
import type { Heightmap, Pt } from './heightmap';
import {
  acrossTrack,
  NO_TOWPATH,
  PAINT_PAST,
  towpathCut,
  trackFar,
  trackHeight,
  type TowpathSettings,
} from './towpath';

type Canal = Config['canal'];

/** Everything that decides the shape of a pound's earthworks. */
export interface PoundShape {
  /** The pound's water level. */
  level: number;
  canal: Canal;
  /** The towpath along the canal's right bank, for a canal that has one. */
  towpath?: TowpathSettings;
}

/** Earth heaped up level at `top` within `half` of a point, then sloping down: a step of a ramp. */
export interface Heap extends Pt {
  top: number;
  half: number;
}

/** The furthest a slope is followed from the canal, so a slope that never lands still ends. */
const FAR = 16;
/** A channel fades in over this width at its edge, where it is this much channel. */
const RIM = 0.75;
export const RIM_AT = 1 / 3;
/** A slope lower than this is no earthwork: the land is about level with the water. */
export const MIN_SLOPE = 0.05;

/** From the canal's centre line to its edge, where the banks reach the water's level. */
export const edgeOf = (canal: Canal): number => canal.width / 2 + canal.depth * canal.bankRun;

/**
 * The bed's height where the land on the centre line is at `ground`: a fixed depth below the
 * water, except over land too high to cut, where it climbs with the land.
 */
export function bedAt(ground: number, s: PoundShape): number {
  return Math.max(s.level, ground - s.canal.maxCutting) - s.canal.depth;
}

/** The height of the cut `d` from the centre line: the bed, then banks that run on up. */
const cutAt = (d: number, bed: number, canal: Canal): number =>
  bed + Math.max(0, d - canal.width / 2) / canal.bankRun;

/** The height of earth heaped to `top` within `half` of a line, `d` from it. */
export const heapAt = (d: number, top: number, half: number, canal: Canal): number =>
  top - Math.max(0, d - half) / canal.embankRun;

/** The left of the way a canal runs at sample `i`, coming from the one before: a unit vector. */
function digAcross(samples: readonly Pt[], i: number): Pt {
  const a = samples[Math.max(0, i - 1)] as Pt;
  const b = samples[Math.max(1, i)] ?? a;
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { x: -(b.z - a.z) / len, z: (b.x - a.x) / len };
}

/** Must the ground at `p` stay as it is beside canal sample `i`, which is at `from`? */
export type Keep = (p: Pt, i: number, from: Pt) => boolean;

/** An earthwork's slope on one side of a canal sample, by distance from the centre line. */
interface Side {
  kind: 'embankment' | 'cutting';
  /** The outer edge of the works: an embankment's foot, or a cutting's top. */
  outer: number;
}

/**
 * What one side of a canal needs, out from `p` along `n`: an embankment where the land is below the
 * water, a cutting where it is above, or nothing where it is about level with it.
 */
function sideOf(hm: Heightmap, p: Pt, n: Pt, bed: number, s: PoundShape): Side | null {
  const edge = edgeOf(s.canal);
  const crest = edge + s.canal.embankTop;
  const land = (d: number): number => hm.groundAt(p.x + n.x * d, p.z + n.z * d);
  if (land(edge) > bed + s.canal.depth + MIN_SLOPE)
    return { kind: 'cutting', outer: walk(edge, (d) => land(d) <= cutAt(d, bed, s.canal)) };
  if (land(crest) < s.level - MIN_SLOPE) {
    return {
      kind: 'embankment',
      outer: walk(crest, (d) => land(d) >= heapAt(d, s.level, crest, s.canal)),
    };
  }
  return null;
}

/**
 * How far out from canal sample `i` its works reach on one side: the canal's edge, or the outer
 * edge of an embankment or cutting, as far as the first ground that `keep` holds for.
 */
function reachOf(
  p: Pt,
  n: Pt,
  i: number,
  side: Side | null,
  edge: number,
  keep: Keep | undefined,
): number {
  if (!side || !keep) return side?.outer ?? edge;
  for (let d = edge; d < side.outer; d += 0.1)
    if (keep({ x: p.x + n.x * d, z: p.z + n.z * d }, i, p)) return d;
  return side.outer;
}

/** How far a canal's works reach from its centre line at one sample, to its left and right. */
export interface Reach {
  left: number;
  right: number;
}

/** How far a cutting beside sample `i` reaches on each side: only the canal's edge if it has none. */
export function cuttingReach(
  hm: Heightmap,
  samples: readonly Pt[],
  i: number,
  s: PoundShape,
): Reach {
  const p = samples[i] as Pt;
  const l = digAcross(samples, i);
  const bed = bedAt(hm.groundAt(p.x, p.z), s);
  const [left, right] = [l, { x: -l.x, z: -l.z }].map((n) => {
    const side = sideOf(hm, p, n, bed, s);
    return side?.kind === 'cutting' ? side.outer : edgeOf(s.canal);
  }) as [number, number];
  return { left, right };
}

/** How far the works of the canal along `samples` reach either side, from sample `from` on. */
export function canalReach(
  hm: Heightmap,
  samples: readonly Pt[],
  s: PoundShape,
  from = 0,
  keep?: Keep,
): Reach[] {
  const edge = edgeOf(s.canal);
  return samples.slice(from).map((p, k) => {
    const i = from + k;
    const l = digAcross(samples, i);
    const bed = bedAt(hm.groundAt(p.x, p.z), s);
    const [left, right] = [l, { x: -l.x, z: -l.z }].map((n) =>
      reachOf(p, n, i, sideOf(hm, p, n, bed, s), edge, keep),
    ) as [number, number];
    return { left, right };
  });
}

/**
 * The slope that would come to `q`, where the ground is at `land`, from the canal along `samples`
 * after sample `after`: how high its earth would stand there, and the sample it comes from. Null
 * if none would, or it would make no step.
 */
export function heldAt(
  hm: Heightmap,
  samples: readonly Pt[],
  q: Pt,
  land: number,
  s: PoundShape,
  after = -Infinity,
): { i: number; earth: number } | null {
  let i = -1;
  let d = Infinity;
  for (let k = Math.max(0, after + 1); k < samples.length; k++) {
    const p = samples[k] as Pt;
    const e = Math.hypot(p.x - q.x, p.z - q.z);
    if (e < d) [i, d] = [k, e];
  }
  const edge = edgeOf(s.canal);
  if (i < 0 || d <= edge || d > edge + s.canal.embankTop + FAR) return null;
  const p = samples[i] as Pt;
  const bed = bedAt(hm.groundAt(p.x, p.z), s);
  const side = sideOf(hm, p, { x: (q.x - p.x) / d, z: (q.z - p.z) / d }, bed, s);
  if (!side || d > side.outer) return null;
  if (side.kind === 'cutting') {
    const earth = cutAt(d, bed, s.canal);
    return land - earth < MIN_SLOPE ? null : { i, earth };
  }
  const earth = heapAt(d, s.level, edge + s.canal.embankTop, s.canal);
  return earth - land < MIN_SLOPE ? null : { i, earth };
}

/** Step out from `from` until `landed` holds, or as far as a slope is ever followed. */
function walk(from: number, landed: (d: number) => boolean): number {
  for (let d = from; d < from + FAR; d += 0.1) if (landed(d)) return d;
  return from + FAR;
}

/**
 * The earth a pound's works heap up and cut away, kept as the highest heap and the lowest cut over
 * each grid point. It depends only on the canal and heaps added, never on their order, so the
 * ground can be worked out afresh at any time from the land as it first was.
 */
export class EarthField {
  private readonly heap: Float32Array;
  private readonly cut: Float32Array;
  private readonly channel: Float32Array;
  private readonly track: Float32Array;
  /** True once a slope has been held back from ground that must stay. */
  held = false;

  constructor(private readonly hm: Heightmap) {
    this.heap = new Float32Array(hm.n * hm.n).fill(-Infinity);
    this.cut = new Float32Array(hm.n * hm.n).fill(Infinity);
    this.channel = new Float32Array(hm.n * hm.n);
    this.track = new Float32Array(hm.n * hm.n).fill(NO_TOWPATH);
  }

  clear(): void {
    this.heap.fill(-Infinity);
    this.cut.fill(Infinity);
    this.channel.fill(0);
    this.track.fill(NO_TOWPATH);
    this.held = false;
  }

  /** Shape the ground at a grid point: heaped up where it is low, then cut. */
  settle(idx: number): void {
    const { hm } = this;
    const land = Math.max(hm.original[idx] as number, this.heap[idx] as number);
    const h = Math.min(land, this.cut[idx] as number);
    const channel = this.channel[idx] as number;
    const track = this.track[idx] as number;
    if (hm.surface[idx] === h && hm.channel[idx] === channel && hm.towpath[idx] === track) return;
    hm.surface[idx] = h;
    hm.channel[idx] = channel;
    hm.towpath[idx] = track;
    hm.markIndexDirty(idx);
  }

  /**
   * Add canal sample `i` of `samples`; `touched` hears of each grid point it may change. Its slopes,
   * but never its channel, leave the ground that `keep` holds for.
   */
  addSample(
    samples: readonly Pt[],
    i: number,
    s: PoundShape,
    keep?: Keep,
    touched?: (idx: number) => void,
  ): void {
    const { hm } = this;
    const p = samples[i] as Pt;
    const bed = bedAt(hm.groundAt(p.x, p.z), s);
    const left = digAcross(samples, i);
    const edge = edgeOf(s.canal);
    const crest = edge + s.canal.embankTop;
    const near = hm.spacing * 1.5;
    const tow = s.towpath;
    const right = { x: -left.x, z: -left.z };
    const sides = [left, right].map((n, k) => {
      if (k === 1 && tow) return towpathRange(hm, p, n, bed, s, tow, near);
      const side = sideOf(hm, p, n, bed, s);
      return {
        heap: side?.kind === 'embankment' ? side.outer + near : crest,
        cut: side?.kind === 'cutting' ? side.outer + near : edge + near,
      };
    });
    const far = tow ? trackFar(edge, tow) : 0;
    const top = tow ? trackHeight(bed, s.canal, tow) : 0;
    const painted = tow ? far + PAINT_PAST : 0;
    const reach = Math.max(painted, ...sides.flatMap((q) => [q.heap, q.cut]));
    around(hm, p, reach, (idx, d, dx, dz) => {
      const k = dx * left.x + dz * left.z >= 0 ? 0 : 1;
      const side = sides[k] as { heap: number; cut: number };
      const shelf = k === 1 ? tow : undefined;
      const inside = Math.min(1, Math.max(0, (edge - d) / RIM + RIM_AT));
      this.channel[idx] = Math.max(this.channel[idx] as number, inside);
      let heap = -Infinity;
      if (d <= side.heap)
        heap = shelf ? heapAt(d, top, far, s.canal) : heapAt(d, s.level, crest, s.canal);
      let cut = Infinity;
      if (d <= side.cut)
        cut = shelf && d > edge ? towpathCut(d, edge, bed, s.canal, shelf) : cutAt(d, bed, s.canal);
      if (keep && d > edge) {
        const land = hm.original[idx] as number;
        const step = Math.max(heap - land, land - cut);
        if (step > 0 && keep({ x: p.x + dx, z: p.z + dz }, i, p)) {
          this.held ||= step >= MIN_SLOPE;
          return;
        }
      }
      this.raise(idx, heap);
      this.cut[idx] = Math.min(this.cut[idx] as number, cut);
      if (shelf && d <= painted)
        this.track[idx] = Math.min(this.track[idx] as number, acrossTrack(d, edge, shelf));
      touched?.(idx);
    });
  }

  /** Add a ramp's heaps, in order along it, except on the ground that `keep` holds for. */
  addRamp(
    ramp: readonly Heap[],
    s: PoundShape,
    touched?: (idx: number) => void,
    keep?: (p: Pt) => boolean,
  ): void {
    const { hm } = this;
    const near = hm.spacing * 1.5;
    const reach = rampReach(hm, ramp, s.canal);
    ramp.forEach((h, i) => {
      const left = acrossAt(ramp, i);
      const r = reach[i] as Reach;
      around(hm, h, Math.max(r.left, r.right) + near, (idx, d, dx, dz) => {
        if (d > (dx * left.x + dz * left.z >= 0 ? r.left : r.right) + near) return;
        if (keep?.({ x: h.x + dx, z: h.z + dz })) return;
        this.raise(idx, heapAt(d, h.top, h.half, s.canal));
        touched?.(idx);
      });
    });
  }

  private raise(idx: number, h: number): void {
    this.heap[idx] = Math.max(this.heap[idx] as number, h);
  }
}

/**
 * How far out from `p` along `n` the towpath's side needs shaping: as far as the earth heaped to
 * carry its track, or the bank cut back from it, meets the land.
 */
function towpathRange(
  hm: Heightmap,
  p: Pt,
  n: Pt,
  bed: number,
  s: PoundShape,
  tow: TowpathSettings,
  near: number,
): { heap: number; cut: number } {
  const edge = edgeOf(s.canal);
  const far = trackFar(edge, tow);
  const top = trackHeight(bed, s.canal, tow);
  const land = (d: number): number => hm.groundAt(p.x + n.x * d, p.z + n.z * d);
  return {
    heap: walk(far, (d) => land(d) >= heapAt(d, top, far, s.canal)) + near,
    cut: walk(far, (d) => land(d) <= towpathCut(d, edge, bed, s.canal, tow)) + near,
  };
}

/** Visit the grid points within `reach` of `p`: each one's distance from it, and the way to it. */
function around(
  hm: Heightmap,
  p: Pt,
  reach: number,
  visit: (idx: number, d: number, dx: number, dz: number) => void,
): void {
  const x0 = Math.max(0, Math.ceil(hm.gridX(p.x - reach)));
  const x1 = Math.min(hm.n - 1, Math.floor(hm.gridX(p.x + reach)));
  const z0 = Math.max(0, Math.ceil(hm.gridX(p.z - reach)));
  const z1 = Math.min(hm.n - 1, Math.floor(hm.gridX(p.z + reach)));
  for (let iz = z0; iz <= z1; iz++) {
    const dz = hm.worldOf(iz) - p.z;
    for (let ix = x0; ix <= x1; ix++) {
      const dx = hm.worldOf(ix) - p.x;
      const d = Math.hypot(dx, dz);
      if (d <= reach) visit(hm.index(ix, iz), d, dx, dz);
    }
  }
}

/**
 * Shape the ground for a canal along `samples`, and any `ramp` beside it, in one go. Its slopes
 * leave the ground that `keep` holds for as it is, as beyond a holding wall.
 */
export function shapeGround(
  hm: Heightmap,
  samples: readonly Pt[],
  ramp: readonly Heap[],
  s: PoundShape,
  keep?: Keep,
): void {
  const field = new EarthField(hm);
  samples.forEach((_, i) => field.addSample(samples, i, s, keep));
  field.addRamp(ramp, s);
  for (let idx = 0; idx < hm.surface.length; idx++) {
    field.settle(idx);
  }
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

/** True if another point of `line` is clearly nearer to `at`, `d` from its own: inside a bend. */
const crowded = (line: readonly Pt[], at: Pt, d: number): boolean =>
  line.some((q) => Math.hypot(q.x - at.x, q.z - at.z) < d - 0.2);

/**
 * The slopes either side of a canal along `samples`: down from an embankment's level top to the
 * land, and down from a cutting's top edge to the canal. None where the land is about level with
 * the water, and none where slopes inside a bend would cross. Only those from sample `from` on, each
 * ending at the first ground that `keep` holds for, where a wall will hold it.
 */
export function canalSlopes(
  hm: Heightmap,
  samples: readonly Pt[],
  s: PoundShape,
  from = 0,
  keep?: Keep,
): Slope[] {
  const out: Slope[] = [];
  const edge = edgeOf(s.canal);
  const crest = edge + s.canal.embankTop;
  samples.forEach((p, i) => {
    if (i < from) return;
    const left = digAcross(samples, i);
    const bed = bedAt(hm.groundAt(p.x, p.z), s);
    for (const k of [1, -1]) {
      const n = { x: left.x * k, z: left.z * k };
      const side = sideOf(hm, p, n, bed, s);
      if (!side) continue;
      const at = (d: number): Pt => ({ x: p.x + n.x * d, z: p.z + n.z * d });
      const reach = reachOf(p, n, i, side, edge, keep);
      const outer = at(reach);
      if (reach <= (side.kind === 'cutting' ? edge : crest)) continue;
      if (crowded(samples, outer, reach)) continue;
      out.push(
        side.kind === 'cutting'
          ? {
              kind: 'cutting',
              top: outer,
              foot: at(edge),
              topY: cutAt(reach, bed, s.canal),
              footY: bed + s.canal.depth,
            }
          : {
              kind: 'embankment',
              top: at(crest),
              foot: outer,
              topY: s.level,
              footY: heapAt(reach, s.level, crest, s.canal),
            },
      );
    }
  });
  return out;
}

/** How far the sides of a ramp run out from its middle before they meet the land. */
export function rampReach(hm: Heightmap, ramp: readonly Heap[], canal: Canal): Reach[] {
  return ramp.map((h, i) => {
    const left = acrossAt(ramp, i);
    const [l, r] = [1, -1].map((k) =>
      walk(h.half, (d) => {
        const land = hm.groundAt(h.x + left.x * k * d, h.z + left.z * k * d);
        return land >= heapAt(d, h.top, h.half, canal);
      }),
    ) as [number, number];
    return { left: l, right: r };
  });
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
  const crest = edgeOf(s.canal) + s.canal.embankTop;
  ramp.forEach((h, i) => {
    if (samples.some((q) => Math.hypot(q.x - h.x, q.z - h.z) < crest)) return;
    const left = acrossAt(ramp, i);
    for (const side of [1, -1]) {
      const n = { x: left.x * side, z: left.z * side };
      const at = (d: number): Pt => ({ x: h.x + n.x * d, z: h.z + n.z * d });
      const d = walk(h.half, (r) => {
        const q = at(r);
        return hm.groundAt(q.x, q.z) >= heapAt(r, h.top, h.half, s.canal);
      });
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
  canal: Canal,
): Slope[] {
  const under = (p: Pt): boolean =>
    decks.some((on) => on(p)) ||
    heaps.some(
      (h) => heapAt(Math.hypot(p.x - h.x, p.z - h.z), h.top, h.half, canal) > hm.groundAt(p.x, p.z),
    );
  return slopes.filter(({ top, foot }) => !under(top) && !under(foot));
}
