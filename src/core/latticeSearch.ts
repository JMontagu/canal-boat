import { edgeOf } from './geometry';
import type { Heightmap, Pt } from './heightmap';

const GRID_STEP = 1;
const HEADINGS = 16;
const TURN = (Math.PI * 2) / HEADINGS;

/** A binary min-heap of integers keyed by cost. */
class Heap {
  private items: number[] = [];
  private keys: number[] = [];
  /** The key of the item `pop` last returned. */
  poppedKey = 0;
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
    this.poppedKey = ks[0] as number;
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

export interface Pose {
  x: number;
  z: number;
  /** Heading in radians: the line runs toward (cos h, sin h). */
  h: number;
}

/** One move of the search: straight on, or an arc to the left (+1) or right (-1). */
interface Move {
  turn: -1 | 0 | 1;
  radius: number;
  length: number;
  /** Only in the street area. */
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

/**
 * `simulate` without allocating, for the search's inner loop: the same points, written into `xs`
 * and `zs`, by the same arithmetic. Returns the end heading; the end is the last point.
 */
function simulateInto(from: Pose, m: Move, xs: Float64Array, zs: Float64Array): number {
  if (m.turn === 0) {
    const cx = Math.cos(from.h);
    const sz = Math.sin(from.h);
    for (let k = 1; k <= 4; k++) {
      const d = (m.length * k) / 4;
      xs[k - 1] = from.x + cx * d;
      zs[k - 1] = from.z + sz * d;
    }
    return from.h;
  }
  const k = m.turn;
  const R = m.radius;
  const cx = from.x - k * R * Math.sin(from.h);
  const cz = from.z + k * R * Math.cos(from.h);
  const dTheta = m.length / R;
  for (let s = 1; s <= 4; s++) {
    const th = from.h + (k * dTheta * s) / 4;
    xs[s - 1] = cx + k * R * Math.sin(th);
    zs[s - 1] = cz - k * R * Math.cos(th);
  }
  return from.h + k * dTheta;
}

/**
 * Where a search may end: off the map edge (arrivals keyed by edge), on a ring (arrivals keyed by
 * one of 48 directions round it), or onto a line, running the way it runs (arrivals keyed by the
 * index of the line's point it joins at).
 */
export type Goal =
  | { kind: 'edge' }
  | { kind: 'ring'; center: Pt; radius: number }
  | {
      kind: 'line';
      /** The line's points, about 1 unit apart, in the way the search should join it. */
      points: Pt[];
      /** How near a point the search must come to join there. */
      reach: number;
      /** How far, in radians, the search's heading may be from the line's to join it. */
      turn: number;
      /** Stop once every way left costs this much more than the cheapest join found. */
      slack?: number;
    };

export interface Arrival {
  cost: number;
  /** The state the last move started from, and the points of that move up to the arrival. */
  parent: number;
  pts: Pt[];
  at: Pt;
}

/** The ground a search runs over, as its caller sees it. */
export interface LatticeGround {
  hm: Heightmap;
  /** Ground the line may never touch. Sampled once per grid cell. */
  blocked(p: Pt): boolean;
  /** How costly a place is to cross, 1 or more. Sampled once per grid cell. */
  weight(p: Pt): number;
  /** Tightest turn outside the street area. */
  minRadius: number;
  /** An area, such as a village street, where the line may also turn as tight as `turnRadius`. */
  street?: { center: Pt; radius: number; turnRadius: number };
  /** Search only inside this box, for speed. The whole map when left out. */
  window?: { min: Pt; max: Pt };
}

/**
 * A search over short straights and arcs on a grid of the map, from a pose to a goal. A move that
 * turns tighter than the minimum radius, climbs steeper than the gradient allowed, or touches
 * blocked ground is never made, so every line the search finds keeps to those rules.
 */
export class LatticeSearch {
  /** The map's half extent: the edge goal is beyond it. */
  private readonly half: number;
  /** The grid: its first cell's centre, and its size in cells. */
  private readonly x0: number;
  private readonly z0: number;
  private readonly nx: number;
  private readonly nz: number;
  /** Whether each cell is blocked: 0 until it is first asked, then 1 for open and 2 for blocked. */
  private readonly known: Uint8Array;
  /** Each cell's weight, or NaN until it is first asked. */
  private readonly weights: Float64Array;
  private readonly moves: Move[];

  constructor(private readonly ground: LatticeGround) {
    this.half = ground.hm.halfExtent;
    // The grid covers the window, on the same cell centres as the whole map's grid.
    const cells = Math.floor((2 * this.half) / GRID_STEP) + 1;
    const span = (lo: number, hi: number): [number, number] => {
      const i0 = Math.max(0, Math.floor((lo + this.half) / GRID_STEP));
      const i1 = Math.min(cells - 1, Math.ceil((hi + this.half) / GRID_STEP));
      return [i0, Math.max(i0, i1)];
    };
    const w = ground.window;
    const [ix0, ix1] = w ? span(w.min.x, w.max.x) : [0, cells - 1];
    const [iz0, iz1] = w ? span(w.min.z, w.max.z) : [0, cells - 1];
    this.x0 = w ? -this.half + ix0 * GRID_STEP : -this.half;
    this.z0 = w ? -this.half + iz0 * GRID_STEP : -this.half;
    this.nx = ix1 - ix0 + 1;
    this.nz = iz1 - iz0 + 1;
    const N = this.nx * this.nz;
    this.known = new Uint8Array(N);
    this.weights = new Float64Array(N).fill(NaN);
    const R = Math.max(1, ground.minRadius);
    const len = Math.max(1.2, R * TURN);
    const S = ground.street?.turnRadius ?? R;
    this.moves = [
      { turn: 0, radius: Infinity, length: len, street: false },
      { turn: 1, radius: R, length: R * TURN, street: false },
      { turn: -1, radius: R, length: R * TURN, street: false },
      { turn: 1, radius: S, length: S * TURN * 2, street: true },
      { turn: -1, radius: S, length: S * TURN * 2, street: true },
    ];
  }

  private centre(c: number): Pt {
    return {
      x: this.x0 + (c % this.nx) * GRID_STEP,
      z: this.z0 + Math.floor(c / this.nx) * GRID_STEP,
    };
  }

  /** The ground is only asked about where a search goes: it is dear to ask, and most is never met. */
  private blocked(c: number): boolean {
    if (this.known[c] === 0) this.known[c] = this.ground.blocked(this.centre(c)) ? 2 : 1;
    return this.known[c] === 2;
  }

  private weight(c: number): number {
    if (c < 0) return 1;
    const w = this.weights[c] as number;
    return Number.isNaN(w) ? (this.weights[c] = this.ground.weight(this.centre(c))) : w;
  }

  private cellOf(p: Pt): number {
    return this.cellAt(p.x, p.z);
  }

  private cellAt(x: number, z: number): number {
    const ix = Math.round((x - this.x0) / GRID_STEP);
    const iz = Math.round((z - this.z0) / GRID_STEP);
    if (ix < 0 || iz < 0 || ix >= this.nx || iz >= this.nz) return -1;
    return iz * this.nx + ix;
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
   * ring, the best arrival in each of 48 directions round it; for a line, the best arrival at each
   * of its points. `chain` turns an arrival into the line's points, from `start` on.
   */
  search(
    start: Pose,
    goal: Goal,
    maxGrade: number,
  ): { arrivals: Map<string, Arrival>; chain: (a: Arrival) => Pt[] } {
    const hm = this.ground.hm;
    const N = this.nx * this.nz * HEADINGS;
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
    const street = this.ground.street;
    const joins = goal.kind === 'line' ? this.joinCells(goal.points, goal.reach) : null;
    const slack = goal.kind === 'line' ? (goal.slack ?? Infinity) : Infinity;
    let cheapest = Infinity;
    const streetR2 = street ? street.radius * street.radius : 0;
    // The points of the move being tried, reused for every move.
    const xs = new Float64Array(4);
    const zs = new Float64Array(4);
    /** The move's first `count` points, then `last`: the points of a move that arrives. */
    const upTo = (count: number, last: Pt): Pt[] => {
      const out: Pt[] = [];
      for (let k = 0; k < count; k++) out.push({ x: xs[k] as number, z: zs[k] as number });
      out.push(last);
      return out;
    };
    while (heap.size > 0) {
      const u = heap.pop();
      const cu = cost[u] as number;
      // A state is pushed again each time its cost improves. Its cheapest entry comes off first,
      // and nothing can lower its cost after that, so a later, dearer entry would only repeat it.
      if (heap.poppedKey > cu) continue;
      if (cu > cheapest + slack) break;
      const from: Pose = { x: poseX[u] as number, z: poseZ[u] as number, h: poseH[u] as number };
      const inStreet =
        street !== undefined &&
        (from.x - street.center.x) ** 2 + (from.z - street.center.z) ** 2 < streetR2;
      const hStart = hm.groundAt(from.x, from.z);
      for (let mi = 0; mi < this.moves.length; mi++) {
        const m = this.moves[mi] as Move;
        if (m.street && !inStreet) continue;
        const endH = simulateInto(from, m, xs, zs);
        let ok = true;
        let prevX = from.x;
        let prevZ = from.z;
        let h0 = hStart;
        let arrived: Arrival | null = null;
        let key = '';
        for (let k = 0; k < 4; k++) {
          const x = xs[k] as number;
          const z = zs[k] as number;
          if (goal.kind === 'edge' && (Math.abs(x) > this.half || Math.abs(z) > this.half)) {
            const at = this.clip({ x: prevX, z: prevZ }, { x, z });
            arrived = { cost: cu + m.length, parent: u, pts: upTo(k, at), at };
            key = edgeOf(at);
            break;
          }
          if (
            goal.kind === 'ring' &&
            Math.hypot(x - goal.center.x, z - goal.center.z) <= goal.radius + 0.4
          ) {
            const ang = Math.atan2(z - goal.center.z, x - goal.center.x);
            const at = {
              x: goal.center.x + Math.cos(ang) * goal.radius,
              z: goal.center.z + Math.sin(ang) * goal.radius,
            };
            arrived = { cost: cu + m.length, parent: u, pts: upTo(k + 1, at), at };
            key = String(((Math.round((ang / (Math.PI * 2)) * 48) % 48) + 48) % 48);
            break;
          }
          const c = this.cellAt(x, z);
          if (c < 0 || this.blocked(c)) {
            ok = false;
            break;
          }
          if (goal.kind === 'line' && joins && (joins[c] as number) >= 0) {
            const j = joins[c] as number;
            const q = goal.points[j] as Pt;
            const h =
              m.turn === 0 ? from.h : from.h + (m.turn * m.length * (k + 1)) / (4 * m.radius);
            const lh = lineHeading(goal.points, j);
            let off = Math.abs(h - lh) % (Math.PI * 2);
            if (off > Math.PI) off = Math.PI * 2 - off;
            // Close to the point, and closer still to the line, so the join has no sideways jog.
            const aside = Math.abs((x - q.x) * Math.sin(lh) - (z - q.z) * Math.cos(lh));
            if (
              Math.hypot(x - q.x, z - q.z) <= goal.reach &&
              aside <= goal.reach / 2 &&
              off <= goal.turn
            ) {
              const len = (m.length * (k + 1)) / 4;
              arrived = { cost: cu + len, parent: u, pts: upTo(k, { ...q }), at: { ...q } };
              key = String(j);
              break;
            }
          }
          // Each half of a move, and the move as a whole, keeps within the gradient.
          if (k === 1 || k === 3) {
            const h1 = hm.groundAt(x, z);
            if (Math.abs(h1 - h0) / (m.length / 2) > maxGrade) {
              ok = false;
              break;
            }
            h0 = h1;
          }
          prevX = x;
          prevZ = z;
        }
        if (arrived) {
          const best = arrivals.get(key);
          if (!best || arrived.cost < best.cost) arrivals.set(key, arrived);
          cheapest = Math.min(cheapest, arrived.cost);
          continue;
        }
        if (!ok) continue;
        // The move ends at its last point, whose height the loop has just taken.
        const grade = Math.abs(h0 - hStart) / m.length;
        if (grade > maxGrade) continue;
        const w = this.weight(this.cellAt(xs[1] as number, zs[1] as number));
        // Turning costs a little, so the line never loops round on itself to save a climb.
        const bendCost = m.turn === 0 ? 1 : 1.3;
        const c = cu + m.length * w * bendCost * (1 + climb * grade * grade);
        const s = stateOf({ x: xs[3] as number, z: zs[3] as number, h: endH });
        if (s < 0 || c >= (cost[s] as number)) continue;
        cost[s] = c;
        parent[s] = u;
        poseX[s] = xs[3] as number;
        poseZ[s] = zs[3] as number;
        poseH[s] = endH;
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

  /** For each grid cell within `reach` of a line's point, the nearest such point; else -1. */
  private joinCells(points: Pt[], reach: number): Int32Array {
    const out = new Int32Array(this.nx * this.nz).fill(-1);
    const best = new Float64Array(this.nx * this.nz).fill(Infinity);
    const r = reach + GRID_STEP;
    points.forEach((q, j) => {
      for (let z = q.z - r; z <= q.z + r; z += GRID_STEP) {
        for (let x = q.x - r; x <= q.x + r; x += GRID_STEP) {
          const c = this.cellAt(x, z);
          if (c < 0) continue;
          const cx = this.x0 + (c % this.nx) * GRID_STEP;
          const cz = this.z0 + Math.floor(c / this.nx) * GRID_STEP;
          const d = Math.hypot(cx - q.x, cz - q.z);
          if (d < (best[c] as number)) {
            best[c] = d;
            out[c] = j;
          }
        }
      }
    });
    return out;
  }
}

/** The heading a line runs at its point `j`. */
function lineHeading(points: Pt[], j: number): number {
  const a = points[Math.max(0, j - 1)] as Pt;
  const b = points[Math.min(points.length - 1, j + 1)] as Pt;
  return Math.atan2(b.z - a.z, b.x - a.x);
}
