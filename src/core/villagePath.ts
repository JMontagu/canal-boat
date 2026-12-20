import type { Config } from './config';
import type { Heightmap, Pt } from './heightmap';
import { createNoise2D, mulberry32, smoothstep } from './noise';

export type PathCfg = Config['path'];
export type Edge = 'north' | 'south' | 'east' | 'west';

/** The village path on a new map: map edge to map edge, through the village green. */
export interface VillagePath {
  /** The centreline, about 1 unit between points, from the start edge to the end edge. */
  points: Pt[];
  startEdge: Edge;
  endEdge: Edge;
  /** Where the path crosses the likely line of the canal near the lock (A) and the dock (B). */
  crossings: Array<{ at: Pt; dir: Pt }>;
}

/** What the path must work round. Everything is in world units. */
export interface PathContext {
  hm: Heightmap;
  A: Pt;
  B: Pt;
  /** The likely line of the canal (the guaranteed route), A to B. */
  route: Pt[];
  feederLine: Pt[];
  outflowLine: Pt[];
  village: {
    center: Pt;
    green: number;
    houses: Array<{ x: number; z: number; yaw: number; w: number; d: number }>;
  };
}

/** Radius of the ring path round the village green, where the village path joins it. */
export const RING_OFFSET = 1.3;
/**
 * Within this distance of the village centre the path is a village street: it may turn as
 * tightly as it needs to between the buildings and round the green.
 */
export const STREET_RADIUS = 17;
/** Tightest turn the path makes in the village street. */
const STREET_TURN = 2.5;
/** Half the length of the straight crossing of the canal's likely line near A and near B. */
export const CROSS_HALF = 3;
/** How far the path keeps off the canal's likely line, except where it crosses it. */
const ROUTE_KEEP = 2.5;
/** How far the path keeps off the walls of a building. */
export const HOUSE_CLEAR = 0.5;
/** How far a crossing may be from a right angle, in degrees. */
export const PATH_CROSS_TOLERANCE = 8;
/** Gradients are measured over stretches this long. */
export const GRADE_RUN = 4;

const GRID_STEP = 1;
const HEADINGS = 16;
const TURN = (Math.PI * 2) / HEADINGS;

export const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.z - b.z);

/** In the village street, round the green, where tight turns are allowed. */
export function inVillage(q: Pt, v: { center: Pt }): boolean {
  return dist(q, v.center) < STREET_RADIUS;
}

/** Distance from a point to a building's rectangular footprint; 0 inside it. */
export function distToHouse(
  p: Pt,
  h: { x: number; z: number; yaw: number; w: number; d: number },
): number {
  const dx = p.x - h.x;
  const dz = p.z - h.z;
  const c = Math.cos(h.yaw);
  const s = Math.sin(h.yaw);
  // Local x runs along the ridge (width), local z front to back (depth).
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const ox = Math.max(0, Math.abs(lx) - h.w / 2);
  const oz = Math.max(0, Math.abs(lz) - h.d / 2);
  return Math.hypot(ox, oz);
}

export function distToPolyline(p: Pt, poly: Pt[]): number {
  let best = Infinity;
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1] as Pt;
    const b = poly[i] as Pt;
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const len2 = abx * abx + abz * abz;
    const t =
      len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / len2));
    const d = Math.hypot(p.x - (a.x + abx * t), p.z - (a.z + abz * t));
    if (d < best) best = d;
  }
  return best;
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

/** Radius of the circle through three points; Infinity when they are in a line. */
export function radiusThrough(a: Pt, b: Pt, c: Pt): number {
  const ab = dist(a, b);
  const bc = dist(b, c);
  const ca = dist(c, a);
  const cross = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
  return cross < 1e-9 ? Infinity : (ab * bc * ca) / (2 * cross);
}

/** The tightest bend along a path, measured over points `span` apart, skipping `skip` points. */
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

/** The steepest stretch of a path, as a rise over a run, over stretches `run` long. */
export function steepestGrade(hm: Heightmap, points: Pt[], run = GRADE_RUN): number {
  const pts = resamplePath(points, 0.5);
  const step = Math.max(1, Math.round(run / 0.5));
  let best = 0;
  for (let i = step; i < pts.length; i++) {
    const a = pts[i - step] as Pt;
    const b = pts[i] as Pt;
    best = Math.max(best, Math.abs(hm.groundAt(b.x, b.z) - hm.groundAt(a.x, a.z)) / run);
  }
  return best;
}

/** The map edge a point at the boundary lies on. */
export function edgeOf(p: Pt): Edge {
  if (Math.abs(p.x) >= Math.abs(p.z)) return p.x > 0 ? 'east' : 'west';
  return p.z > 0 ? 'south' : 'north';
}

/** A binary min-heap of integers keyed by cost. */
class Heap {
  private items: number[] = [];
  private keys: number[] = [];
  get size(): number {
    return this.items.length;
  }
  push(item: number, key: number): void {
    const it = this.items;
    const ks = this.keys;
    let i = it.length;
    it.push(item);
    ks.push(key);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if ((ks[p] as number) <= key) break;
      it[i] = it[p] as number;
      ks[i] = ks[p] as number;
      i = p;
    }
    it[i] = item;
    ks[i] = key;
  }
  pop(): number {
    const it = this.items;
    const ks = this.keys;
    const top = it[0] as number;
    const lastItem = it.pop() as number;
    const lastKey = ks.pop() as number;
    const n = it.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= n) break;
        const r = l + 1;
        const c = r < n && (ks[r] as number) < (ks[l] as number) ? r : l;
        if ((ks[c] as number) >= lastKey) break;
        it[i] = it[c] as number;
        ks[i] = ks[c] as number;
        i = c;
      }
      it[i] = lastItem;
      ks[i] = lastKey;
    }
    return top;
  }
}

interface Pose {
  x: number;
  z: number;
  /** Heading in radians: the path runs toward (cos h, sin h). */
  h: number;
}

/** One move of the search: straight on, or an arc to the left (+1) or right (-1). */
interface Move {
  turn: -1 | 0 | 1;
  radius: number;
  length: number;
  /** Only in the village street. */
  street: boolean;
}

/** Points along a move from a pose, four of them, ending at the move's end. */
function simulate(from: Pose, m: Move): { pts: Pt[]; end: Pose } {
  const pts: Pt[] = [];
  if (m.turn === 0) {
    const cx = Math.cos(from.h);
    const sz = Math.sin(from.h);
    for (let k = 1; k <= 4; k++) {
      const d = (m.length * k) / 4;
      pts.push({ x: from.x + cx * d, z: from.z + sz * d });
    }
    return { pts, end: { ...(pts[3] as Pt), h: from.h } };
  }
  const k = m.turn;
  const R = m.radius;
  const cx = from.x - k * R * Math.sin(from.h);
  const cz = from.z + k * R * Math.cos(from.h);
  const dTheta = m.length / R;
  for (let s = 1; s <= 4; s++) {
    const th = from.h + (k * dTheta * s) / 4;
    pts.push({ x: cx + k * R * Math.sin(th), z: cz - k * R * Math.cos(th) });
  }
  return { pts, end: { ...(pts[3] as Pt), h: from.h + k * dTheta } };
}

/** Where a search may end: off the map edge, or on the ring round the village green. */
type Goal = { kind: 'edge' } | { kind: 'ring'; center: Pt; radius: number };

interface Arrival {
  cost: number;
  /** The state the last move started from, and the points of that move up to the arrival. */
  parent: number;
  pts: Pt[];
  at: Pt;
}

/**
 * The map as the path sees it: which ground is off limits, how costly each place is to walk, and
 * a search over short straights and arcs from a pose. A move that turns tighter than the minimum
 * radius, climbs steeper than the gradient allowed, or touches ground that is off limits is never
 * made, so every path the search finds keeps to those rules.
 */
class PathMap {
  readonly n: number;
  readonly half: number;
  readonly blocked: Uint8Array;
  readonly weight: Float64Array;
  private readonly moves: Move[];

  constructor(
    private readonly ctx: PathContext,
    cfg: PathCfg,
    seed: number,
  ) {
    const hm = ctx.hm;
    this.half = hm.halfExtent;
    this.n = Math.floor((2 * this.half) / GRID_STEP) + 1;
    const N = this.n * this.n;
    this.blocked = new Uint8Array(N);
    this.weight = new Float64Array(N);
    const noise = createNoise2D(seed * 53 + 11);
    const v = ctx.village;
    for (let iz = 0; iz < this.n; iz++) {
      for (let ix = 0; ix < this.n; ix++) {
        const i = iz * this.n + ix;
        const p = { x: -this.half + ix * GRID_STEP, z: -this.half + iz * GRID_STEP };
        const routeD = distToPolyline(p, ctx.route);
        let block =
          dist(p, ctx.A) < 7 ||
          dist(p, ctx.B) < 9 ||
          distToPolyline(p, ctx.feederLine) < 5 ||
          distToPolyline(p, ctx.outflowLine) < 5 ||
          routeD < ROUTE_KEEP;
        for (const house of v.houses) if (distToHouse(p, house) < HOUSE_CLEAR + 0.6) block = true;
        this.blocked[i] = block ? 1 : 0;
        // Ground beside the canal's likely line costs more, so the path keeps off the valley
        // floor except to cross it; seeded noise makes it meander.
        const near = 1 + 2.5 * (1 - smoothstep(ROUTE_KEEP, ROUTE_KEEP + 10, routeD));
        const n01 = 0.5 + 0.5 * noise(p.x * 0.06, p.z * 0.06);
        this.weight[i] = near * (1 + cfg.wander * n01);
      }
    }
    const R = Math.max(1, cfg.minRadius);
    const len = Math.max(1.2, R * TURN);
    this.moves = [
      { turn: 0, radius: Infinity, length: len, street: false },
      { turn: 1, radius: R, length: R * TURN, street: false },
      { turn: -1, radius: R, length: R * TURN, street: false },
      { turn: 1, radius: STREET_TURN, length: STREET_TURN * TURN * 2, street: true },
      { turn: -1, radius: STREET_TURN, length: STREET_TURN * TURN * 2, street: true },
    ];
  }

  private cellOf(p: Pt): number {
    const ix = Math.round((p.x + this.half) / GRID_STEP);
    const iz = Math.round((p.z + this.half) / GRID_STEP);
    if (ix < 0 || iz < 0 || ix >= this.n || iz >= this.n) return -1;
    return iz * this.n + ix;
  }

  private outside(p: Pt): boolean {
    return Math.abs(p.x) > this.half || Math.abs(p.z) > this.half;
  }

  /** Where a step from `a` to `b` leaves the map. */
  private clip(a: Pt, b: Pt): Pt {
    let t = 1;
    const h = this.half;
    if (b.x > h) t = Math.min(t, (h - a.x) / (b.x - a.x));
    if (b.x < -h) t = Math.min(t, (-h - a.x) / (b.x - a.x));
    if (b.z > h) t = Math.min(t, (h - a.z) / (b.z - a.z));
    if (b.z < -h) t = Math.min(t, (-h - a.z) / (b.z - a.z));
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
  }

  /**
   * Cheapest ways from `start` to the goal. For the edge, the best arrival on each edge; for the
   * ring, the best arrival in each of 48 directions round it.
   */
  search(
    start: Pose,
    goal: Goal,
    maxGrade: number,
  ): { arrivals: Map<string, Arrival>; chain: (a: Arrival) => Pt[] } {
    const hm = this.ctx.hm;
    const N = this.n * this.n * HEADINGS;
    const cost = new Float64Array(N).fill(Infinity);
    const parent = new Int32Array(N).fill(-1);
    const poseX = new Float64Array(N);
    const poseZ = new Float64Array(N);
    const poseH = new Float64Array(N);
    const moveOf = new Int8Array(N);
    const stateOf = (p: Pose): number => {
      const c = this.cellOf(p);
      if (c < 0) return -1;
      const hb = ((Math.round(p.h / TURN) % HEADINGS) + HEADINGS) % HEADINGS;
      return c * HEADINGS + hb;
    };
    const arrivals = new Map<string, Arrival>();
    const heap = new Heap();
    const s0 = stateOf(start);
    cost[s0] = 0;
    poseX[s0] = start.x;
    poseZ[s0] = start.z;
    poseH[s0] = start.h;
    heap.push(s0, 0);
    const climb = 3 / Math.max(1e-6, maxGrade * maxGrade);
    const v = this.ctx.village;
    const streetR2 = STREET_RADIUS * STREET_RADIUS;
    while (heap.size > 0) {
      const u = heap.pop();
      const cu = cost[u] as number;
      const from: Pose = { x: poseX[u] as number, z: poseZ[u] as number, h: poseH[u] as number };
      const inStreet = (from.x - v.center.x) ** 2 + (from.z - v.center.z) ** 2 < streetR2;
      for (let mi = 0; mi < this.moves.length; mi++) {
        const m = this.moves[mi] as Move;
        if (m.street && !inStreet) continue;
        const { pts, end } = simulate(from, m);
        let ok = true;
        let prev: Pt = from;
        const hStart = hm.groundAt(from.x, from.z);
        let h0 = hStart;
        let arrived: Arrival | null = null;
        let key = '';
        for (let k = 0; k < pts.length; k++) {
          const p = pts[k] as Pt;
          if (goal.kind === 'edge' && this.outside(p)) {
            const at = this.clip(prev, p);
            arrived = { cost: cu + m.length, parent: u, pts: [...pts.slice(0, k), at], at };
            key = edgeOf(at);
            break;
          }
          if (goal.kind === 'ring' && dist(p, goal.center) <= goal.radius + 0.4) {
            const ang = Math.atan2(p.z - goal.center.z, p.x - goal.center.x);
            const at = {
              x: goal.center.x + Math.cos(ang) * goal.radius,
              z: goal.center.z + Math.sin(ang) * goal.radius,
            };
            arrived = { cost: cu + m.length, parent: u, pts: [...pts.slice(0, k + 1), at], at };
            key = String(((Math.round((ang / (Math.PI * 2)) * 48) % 48) + 48) % 48);
            break;
          }
          const c = this.cellOf(p);
          if (c < 0 || this.blocked[c]) {
            ok = false;
            break;
          }
          // Each half of a move, and the move as a whole, keeps within the gradient.
          if (k === 1 || k === 3) {
            const h1 = hm.groundAt(p.x, p.z);
            if (Math.abs(h1 - h0) / (m.length / 2) > maxGrade) {
              ok = false;
              break;
            }
            h0 = h1;
          }
          prev = p;
        }
        if (arrived) {
          const best = arrivals.get(key);
          if (!best || arrived.cost < best.cost) arrivals.set(key, arrived);
          continue;
        }
        if (!ok) continue;
        const grade = Math.abs(hm.groundAt(end.x, end.z) - hStart) / m.length;
        if (grade > maxGrade) continue;
        const w = this.weight[this.cellOf(pts[1] as Pt)] ?? 1;
        // Turning costs a little, so the path never loops round on itself to save a climb.
        const bendCost = m.turn === 0 ? 1 : 1.3;
        const c = cu + m.length * w * bendCost * (1 + climb * grade * grade);
        const s = stateOf(end);
        if (s < 0 || c >= (cost[s] as number)) continue;
        cost[s] = c;
        parent[s] = u;
        poseX[s] = end.x;
        poseZ[s] = end.z;
        poseH[s] = end.h;
        moveOf[s] = mi;
        heap.push(s, c);
      }
    }
    const chain = (a: Arrival): Pt[] => {
      const states: number[] = [];
      for (let s = a.parent; s !== -1; s = parent[s] as number) states.push(s);
      states.reverse();
      const out: Pt[] = [{ x: start.x, z: start.z }];
      for (let i = 1; i < states.length; i++) {
        const p = states[i - 1] as number;
        const s = states[i] as number;
        const from = { x: poseX[p] as number, z: poseZ[p] as number, h: poseH[p] as number };
        out.push(...simulate(from, this.moves[moveOf[s] as number] as Move).pts);
      }
      out.push(...a.pts);
      return out;
    };
    return { arrivals, chain };
  }
}

/** The point and direction `s` units along a polyline. */
function along(poly: Pt[], s: number): { at: Pt; dir: Pt } {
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

function polyLength(poly: Pt[]): number {
  let acc = 0;
  for (let i = 1; i < poly.length; i++) acc += dist(poly[i - 1] as Pt, poly[i] as Pt);
  return acc;
}

/**
 * Lay out the village path for a map, deterministically for a seed. It runs from one map edge,
 * across the canal's likely line near A at right angles, round the village green, across the
 * likely line near B at right angles, and off by a different edge. Between those it takes the
 * cheapest way over the ground, laid out of short straights and gentle arcs: level along
 * hillsides, round hills, never steeper than the maximum gradient, with a little seeded meander.
 * Null if the ground leaves no way through.
 */
export function layVillagePath(ctx: PathContext, cfg: PathCfg, seed: number): VillagePath | null {
  const rand = mulberry32(seed * 389 + 17);
  const route = ctx.route;
  const total = polyLength(route);
  const v = ctx.village;
  const ringR = v.green + RING_OFFSET;

  // The two crossings of the likely line, each straight and at right angles to it.
  const crossAt = (s: number) => {
    const { at, dir } = along(route, s);
    let n = { x: -dir.z, z: dir.x };
    if ((v.center.x - at.x) * n.x + (v.center.z - at.z) * n.z < 0) n = { x: -n.x, z: -n.z };
    const inner = { x: at.x + n.x * CROSS_HALF, z: at.z + n.z * CROSS_HALF };
    const outer = { x: at.x - n.x * CROSS_HALF, z: at.z - n.z * CROSS_HALF };
    return { at, dir, n, inner, outer };
  };
  // Cross where the valley is gentlest across, sides and all, a little way out from the lock and
  // the dock, so the path can climb out of it on either side.
  const flattest = (from: number, to: number): ReturnType<typeof crossAt> => {
    const jitter = rand() * 2;
    let best = crossAt(from);
    let bestG = Infinity;
    for (let s = from + jitter; s <= to; s += 2) {
      const c = crossAt(s);
      const reach = CROSS_HALF + 12;
      const side = (k: number): Pt => ({ x: c.at.x + c.n.x * k, z: c.at.z + c.n.z * k });
      const g =
        steepestGrade(ctx.hm, [side(-reach), c.at, side(reach)], 6) +
        0.002 * Math.abs(s - (from + to) / 2);
      if (g < bestG) {
        bestG = g;
        best = c;
      }
    }
    return best;
  };
  const cA = flattest(Math.min(total * 0.25, 10), Math.min(total * 0.35, 30));
  const cB = flattest(Math.max(total * 0.65, total - 32), Math.max(total * 0.75, total - 14));
  const head = (d: Pt): number => Math.atan2(d.z, d.x);
  const away = (c: ReturnType<typeof crossAt>): Pose => ({
    ...c.outer,
    h: head({ x: -c.n.x, z: -c.n.z }),
  });

  const map = new PathMap(ctx, cfg, seed);
  let best: VillagePath | null = null;
  let bestProblems = Infinity;
  // Search a little below the maximum gradient first, and allow more only if there is no way.
  for (const k of [0.9, 1, 1.3, 2]) {
    const grade = cfg.maxGrade * k;
    const ring: Goal = { kind: 'ring', center: v.center, radius: ringR };
    const outA = map.search(away(cA), { kind: 'edge' }, grade);
    const outB = map.search(away(cB), { kind: 'edge' }, grade);
    const inA = map.search({ ...cA.inner, h: head(cA.n) }, ring, grade);
    const inB = map.search({ ...cB.inner, h: head(cB.n) }, ring, grade);

    // Ways off by two different edges, cheapest first.
    const pairs: Array<{ a: Arrival; b: Arrival; ea: Edge; eb: Edge }> = [];
    for (const [ea, a] of outA.arrivals) {
      for (const [eb, b] of outB.arrivals) {
        if (ea !== eb) pairs.push({ a, b, ea: ea as Edge, eb: eb as Edge });
      }
    }
    pairs.sort((p, q) => p.a.cost + p.b.cost - (q.a.cost + q.b.cost));
    // Ways into the green at two points apart round the ring, cheapest first.
    const joins: Array<{ a: Arrival; b: Arrival }> = [];
    for (const [ka, a] of inA.arrivals) {
      for (const [kb, b] of inB.arrivals) {
        let gap = (Math.abs(Number(ka) - Number(kb)) / 48) * Math.PI * 2;
        if (gap > Math.PI) gap = Math.PI * 2 - gap;
        if (gap >= Math.PI / 6) joins.push({ a, b });
      }
    }
    joins.sort((p, q) => p.a.cost + p.b.cost - (q.a.cost + q.b.cost));

    // Try the cheapest few combinations, and keep the first that passes every check.
    for (const pick of pairs.slice(0, 4)) {
      for (const join of joins.slice(0, 12)) {
        // The arc of the ring between the two joins, the shorter way round.
        const a0 = Math.atan2(join.a.at.z - v.center.z, join.a.at.x - v.center.x);
        let a1 = Math.atan2(join.b.at.z - v.center.z, join.b.at.x - v.center.x);
        while (a1 - a0 > Math.PI) a1 -= Math.PI * 2;
        while (a0 - a1 > Math.PI) a1 += Math.PI * 2;
        const arc: Pt[] = [];
        const steps = Math.max(2, Math.ceil(Math.abs(a1 - a0) * ringR));
        for (let i = 1; i < steps; i++) {
          const ang = a0 + ((a1 - a0) * i) / steps;
          arc.push({
            x: v.center.x + Math.cos(ang) * ringR,
            z: v.center.z + Math.sin(ang) * ringR,
          });
        }
        const points = resamplePath(
          [
            ...outA.chain(pick.a).reverse(),
            ...inA.chain(join.a),
            ...arc,
            ...inB.chain(join.b).reverse(),
            ...outB.chain(pick.b),
          ],
          1,
        );
        const result: VillagePath = {
          points,
          startEdge: pick.ea,
          endEdge: pick.eb,
          crossings: [
            { at: cA.at, dir: cA.dir },
            { at: cB.at, dir: cB.dir },
          ],
        };
        const problems = checkPath(result, ctx, cfg);
        if (problems.length === 0) return result;
        if (problems.length < bestProblems) {
          best = result;
          bestProblems = problems.length;
        }
      }
    }
  }
  return best;
}

/**
 * What is wrong with a laid path, if anything: too steep, a bend too tight outside the village
 * street, too close to a building, or not crossing the canal's likely line at right angles. Empty
 * when it is all right.
 */
export function checkPath(path: VillagePath, ctx: PathContext, cfg: PathCfg): string[] {
  const problems: string[] = [];
  const pts = path.points;
  // Checked a little above the limit: each move keeps within it, but a stretch can straddle the
  // ends of two moves.
  const grade = steepestGrade(ctx.hm, pts);
  if (grade > cfg.maxGrade * 1.05) problems.push(`gradient ${grade.toFixed(3)}`);
  const bend = tightestBend(pts, 3, (q) => inVillage(q, ctx.village));
  if (bend < cfg.minRadius * 0.95) problems.push(`bend of radius ${bend.toFixed(1)}`);
  for (const h of ctx.village.houses) {
    if (pts.some((q) => distToHouse(q, h) < HOUSE_CLEAR)) problems.push('touches a building');
  }
  for (const c of path.crossings) {
    const ang = crossingAngle(pts, c);
    if (ang > PATH_CROSS_TOLERANCE) problems.push(`crosses ${ang.toFixed(1)} degrees off square`);
  }
  if (path.startEdge === path.endEdge) problems.push('starts and ends on the same edge');
  if (selfCrossing(pts)) problems.push('crosses itself');
  return problems;
}

/** True if a path crosses over itself anywhere. */
export function selfCrossing(pts: Pt[]): boolean {
  const cross = (a: Pt, b: Pt, c: Pt, d: Pt): boolean => {
    const o = (p: Pt, q: Pt, r: Pt): number =>
      (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);
    return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
  };
  for (let i = 1; i < pts.length; i++) {
    for (let j = i + 2; j < pts.length; j++) {
      if (cross(pts[i - 1] as Pt, pts[i] as Pt, pts[j - 1] as Pt, pts[j] as Pt)) return true;
    }
  }
  return false;
}

/** How many degrees off a right angle the path crosses a line at `c`. */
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
