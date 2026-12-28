import { acrossAt, bedAt, edgeOf, HOUSE_EARTH, type PoundShape } from './earthworks';
import { distToRect, distToSegment, resamplePath, segmentsCross } from './geometry';
import type { Heightmap, Pt } from './heightmap';
import type { House } from './mapgen';
import { leastReach } from './towpath';

/** How near a building an earth slope may come. The wall that holds it stands in this gap. */
const HOUSE_KEEP = 1;
/** Where that wall's faces stand: the one against the earth, and the one toward the building. */
const HOUSE_FACE = 0.45;
/** The same for a wall along another canal, from that canal's edge or its least towpath. */
const CANAL_EARTH = 0.7;
/** Less past a least towpath, so it stays clear of a channel dug as near as is allowed. */
const TOW_EARTH = 0.4;
/** Spacing of the points a wall may stand at. */
const STEP = 0.4;
/** Canal dug this many samples ago or less (12 units) is the same stretch, not one to keep off. */
const SAME_STRETCH = 24;

/** How near its line a path that must stay put is kept, and where the wall along it stands. */
const PATH_KEEP = 0.45;
const PATH_EARTH = 0.6;
const PATH_FACE = 0.15;

/** The least a held path may be from the edge of the cut: room for the wall between them. */
export const holdRoom = (width: number): number => width / 2 + PATH_EARTH + 0.4;

const FREE = 1 << 30;
const ALWAYS = -(1 << 30);

/** A place on the edge of something that must stay, where a holding wall may stand. */
export interface Rim {
  /** Just outside, where an earth slope would come to. */
  earth: Pt;
  /** Just inside, toward what must stay. */
  face: Pt;
  /** Height of the ground that must stay. */
  land: number;
  /** Only canal samples after this one keep off it: it is the canal itself, dug earlier. */
  after: number;
}

/** What the map comes with that an earth slope must keep off. */
export interface KeptPlaces {
  houses: readonly House[];
  /** The supply and outflow canals and the lock chamber. */
  canals: ReadonlyArray<readonly Pt[]>;
  /** The lock and the dock, each with the ground its stonework takes. */
  discs: ReadonlyArray<{ at: Pt; radius: number }>;
  /** The dock the canal is to join, whose quay the towpath rises to. */
  dock?: { pos: Pt; dir: Pt };
}

/**
 * The places an earth slope may not reach: buildings, the lock, the dock, the supply and outflow
 * canals, and canal already dug. A canal's own channel is never held back, only its slopes.
 */
export class KeepOut {
  /** Stretches of the village path that stay put, and how wide it is. */
  private paths: { stretches: ReadonlyArray<readonly Pt[]>; width: number } = {
    stretches: [],
    width: 0,
  };

  /** Per grid point, the first canal sample whose channel takes it. */
  private readonly owner: Int32Array;

  constructor(
    private readonly hm: Heightmap,
    private readonly places: KeptPlaces,
    private readonly built: PoundShape,
  ) {
    this.owner = new Int32Array(hm.n * hm.n);
    this.reset();
  }

  /** Forget the dug canal; what the map comes with stays. */
  reset(): void {
    this.owner.fill(FREE);
    for (const run of this.places.canals)
      for (const p of run) this.claim(p, edgeOf(this.built.canal), ALWAYS);
    for (const d of this.places.discs) this.claim(d.at, d.radius, ALWAYS);
  }

  /**
   * Canal sample `i` is dug at `p`: its channel stays, and on the side `right` points to, its
   * towpath at the least width.
   */
  dug(p: Pt, i: number, s: PoundShape, right: Pt): void {
    const edge = edgeOf(s.canal);
    this.claim(p, edge, i);
    if (s.towpath) this.claim(p, leastReach(edge, s.towpath), i, right);
  }

  /** The village path stays put along these stretches. */
  holdPaths(stretches: ReadonlyArray<readonly Pt[]>, width: number): void {
    this.paths = { stretches, width };
  }

  /** Must the ground at `p` stay as it is beside canal sample `i`, which is at `from`? */
  holds(p: Pt, i: number, from: Pt): boolean {
    const { stretches, width } = this.paths;
    return this.fixed(p, i) || stretches.some((q) => behindPath(p, from, q, width));
  }

  /** The same, but only for what never moves: not a path that stays put. */
  fixed(p: Pt, i = 0): boolean {
    const { hm, places } = this;
    const ix = Math.round(hm.gridX(p.x));
    const iz = Math.round(hm.gridX(p.z));
    if (ix < 0 || iz < 0 || ix >= hm.n || iz >= hm.n) return false;
    if ((this.owner[hm.index(ix, iz)] as number) < i - SAME_STRETCH) return true;
    return places.houses.some((h) => {
      const r = h.radius + HOUSE_KEEP;
      if (Math.abs(p.x - h.x) > r || Math.abs(p.z - h.z) > r) return false;
      return distToRect(p, h) < HOUSE_KEEP;
    });
  }

  /** The edges a wall may stand along, each a line of places in order. */
  rims(samples: readonly Pt[], s: PoundShape): Rim[][] {
    return [
      ...this.places.houses.map((h) => this.houseRim(h)),
      ...this.places.canals.flatMap((run) => this.canalRims(run, this.built, false)),
      ...this.canalRims(samples, s, true),
      ...this.paths.stretches.flatMap((q) => this.pathRims(q)),
    ];
  }

  /** Claim the ground within `radius` of `p`, or only the half of it toward `side`. */
  private claim(p: Pt, radius: number, by: number, side?: Pt): void {
    const { hm } = this;
    const lo = (v: number): number => Math.max(0, Math.ceil(hm.gridX(v - radius)));
    const hi = (v: number): number => Math.min(hm.n - 1, Math.floor(hm.gridX(v + radius)));
    for (let iz = lo(p.z); iz <= hi(p.z); iz++) {
      for (let ix = lo(p.x); ix <= hi(p.x); ix++) {
        const x = hm.worldOf(ix) - p.x;
        const z = hm.worldOf(iz) - p.z;
        if (Math.hypot(x, z) > radius || (side && x * side.x + z * side.z < 0)) continue;
        const idx = hm.index(ix, iz);
        this.owner[idx] = Math.min(this.owner[idx] as number, by);
      }
    }
  }

  /** Right round a building, its corners rounded, and back to the start. */
  private houseRim(h: House): Rim[] {
    const c = Math.cos(h.yaw);
    const s = Math.sin(h.yaw);
    const out: Rim[] = [];
    // `x`, `z` on the wall of the building and `nx`, `nz` away from it, in its own axes.
    const add = (x: number, z: number, nx: number, nz: number): void => {
      const at = (d: number): Pt => {
        const lx = x + nx * d;
        const lz = z + nz * d;
        return { x: h.x + lx * c + lz * s, z: h.z - lx * s + lz * c };
      };
      const earth = at(HOUSE_EARTH);
      const land = this.hm.groundAt(earth.x, earth.z);
      out.push({ earth, face: at(HOUSE_FACE), land, after: -Infinity });
    };
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const [nx, nz] = [Math.round(Math.cos(a)), Math.round(Math.sin(a))];
      const [out1, half] = k % 2 === 0 ? [h.w / 2, h.d / 2] : [h.d / 2, h.w / 2];
      const n = Math.max(1, Math.round((2 * half) / STEP));
      for (let j = 0; j <= n; j++) {
        const t = -half + (2 * half * j) / n;
        add(nx * out1 - nz * t, nz * out1 + nx * t, nx, nz);
      }
      for (let j = 1; j < 6; j++) {
        const b = a + (j / 6) * (Math.PI / 2);
        add(nx * out1 - nz * half, nz * out1 + nx * half, Math.cos(b), Math.sin(b));
      }
    }
    out.push(out[0] as Rim);
    return out;
  }

  /** Along both sides of a stretch of the village path. */
  private pathRims(line: readonly Pt[]): Rim[][] {
    const half = this.paths.width / 2;
    const pts = resamplePath([...line], STEP);
    return [1, -1].map((k) =>
      pts.map((p, i) => {
        const n = acrossAt(pts, i);
        const at = (d: number): Pt => ({ x: p.x + n.x * k * d, z: p.z + n.z * k * d });
        const earth = at(half + PATH_EARTH);
        const land = this.hm.groundAt(earth.x, earth.z);
        return { earth, face: at(half + PATH_FACE), land, after: -Infinity };
      }),
    );
  }

  /** Along both edges of a canal, whose own banks are the ground that must stay. */
  private canalRims(run: readonly Pt[], s: PoundShape, own: boolean): Rim[][] {
    const edge = edgeOf(s.canal);
    return [1, -1].map((k) =>
      run.map((p, i) => {
        const a = run[Math.max(0, i - 1)] as Pt;
        const b = run[Math.min(run.length - 1, i + 1)] as Pt;
        const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const n = { x: (-(b.z - a.z) / len) * k, z: ((b.x - a.x) / len) * k };
        const at = (d: number): Pt => ({ x: p.x + n.x * d, z: p.z + n.z * d });
        // A wall on the towpath's side stands clear of its least width.
        const keep = own && k < 0 && s.towpath ? leastReach(edge, s.towpath) : edge;
        const earth = at(keep + (keep > edge ? TOW_EARTH : CANAL_EARTH));
        const rim = bedAt(this.hm.groundAt(p.x, p.z), s) + s.canal.depth;
        const ground = this.hm.groundAt(earth.x, earth.z);
        const land = Math.max(rim, Math.min(ground, rim + CANAL_EARTH / s.canal.bankRun));
        return { earth, face: at(keep), land, after: own ? i + SAME_STRETCH : -Infinity };
      }),
    );
  }
}

/** True if `p` is on a stretch of path `width` wide, or on the far side of it from `from`. */
export function behindPath(p: Pt, from: Pt, stretch: readonly Pt[], width: number): boolean {
  const near = width / 2 + PATH_KEEP;
  for (let i = 1; i < stretch.length; i++) {
    const a = stretch[i - 1] as Pt;
    const b = stretch[i] as Pt;
    if (distToSegment(p, a, b) < near || segmentsCross(from, p, a, b)) return true;
  }
  return false;
}
