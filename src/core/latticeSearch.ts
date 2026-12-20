import { dist, edgeOf } from './geometry';
import type { Heightmap, Pt } from './heightmap';

const GRID_STEP = 1;
const HEADINGS = 16;
const TURN = (Math.PI * 2) / HEADINGS;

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
 * Where a search may end: off the map edge (arrivals keyed by edge), or on a ring (arrivals keyed
 * by one of 48 directions round it).
 */
export type Goal = { kind: 'edge' } | { kind: 'ring'; center: Pt; radius: number };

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
}

/**
 * A search over short straights and arcs on a grid of the map, from a pose to a goal. A move that
 * turns tighter than the minimum radius, climbs steeper than the gradient allowed, or touches
 * blocked ground is never made, so every line the search finds keeps to those rules.
 */
export class LatticeSearch {
  readonly n: number;
  readonly half: number;
  readonly blocked: Uint8Array;
  readonly weight: Float64Array;
  private readonly moves: Move[];

  constructor(private readonly ground: LatticeGround) {
    this.half = ground.hm.halfExtent;
    this.n = Math.floor((2 * this.half) / GRID_STEP) + 1;
    const N = this.n * this.n;
    this.blocked = new Uint8Array(N);
    this.weight = new Float64Array(N);
    for (let iz = 0; iz < this.n; iz++) {
      for (let ix = 0; ix < this.n; ix++) {
        const i = iz * this.n + ix;
        const p = { x: -this.half + ix * GRID_STEP, z: -this.half + iz * GRID_STEP };
        this.blocked[i] = ground.blocked(p) ? 1 : 0;
        this.weight[i] = ground.weight(p);
      }
    }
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
   * ring, the best arrival in each of 48 directions round it. `chain` turns an arrival into the
   * line's points, from `start` on.
   */
  search(
    start: Pose,
    goal: Goal,
    maxGrade: number,
  ): { arrivals: Map<string, Arrival>; chain: (a: Arrival) => Pt[] } {
    const hm = this.ground.hm;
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
    const street = this.ground.street;
    const streetR2 = street ? street.radius * street.radius : 0;
    while (heap.size > 0) {
      const u = heap.pop();
      const cu = cost[u] as number;
      const from: Pose = { x: poseX[u] as number, z: poseZ[u] as number, h: poseH[u] as number };
      const inStreet =
        street !== undefined &&
        (from.x - street.center.x) ** 2 + (from.z - street.center.z) ** 2 < streetR2;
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
        // Turning costs a little, so the line never loops round on itself to save a climb.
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
