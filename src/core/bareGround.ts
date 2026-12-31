import type { Config } from './config';
import { RIM_AT } from './earthworks';
import { onDeck } from './footpath';
import type { Heightmap, Pt } from './heightmap';
import { takesOf, wornLines } from './pathStretches';
import { PathWear } from './pathWear';
import type { HoldingPost } from './retaining';
import type { Site } from './site';

/** Ground lowered or raised by more than this is worked: a canal, its banks or an embankment. */
const DUG = 0.02;
/** How worn by the path the ground must be for grass not to grow, of its track's shape. */
const WORN = 0.1;
/** Around the lock, and the dock with its quay, nothing grows. */
const LOCK_CLEAR = 5;
const DOCK_CLEAR = 7;
/** How far either side of its line a retaining wall stands. */
const WALL_HALF = 0.45;
/** Around a building, grass keeps this much further off than its covering circle. */
const BUILDING_MARGIN = 0.2;

type BareCfg = Pick<Config, 'canal' | 'path' | 'bridge'>;

/**
 * Where grass cannot grow on the site, as one flag per grid point of the height map (1 is bare):
 * anything dug, the village path and the scars of its old lines as they show, the walls and bridges
 * that have started to rise, the lock, the dock and quay, the buildings and the map edge. It
 * follows from the site as it stands, so undo and redo need nothing of their own. What a re-route
 * being laid cannot move is kept from one call to the next.
 */
export class BareGround {
  /** The flags, as last worked out. */
  readonly bare: Uint8Array;
  /** The bare ground but for the path, and what it was worked out from. */
  private readonly still: Uint8Array;
  private from = '';
  private readonly wear: PathWear;

  constructor(private readonly site: Site) {
    const { hm } = site;
    this.bare = new Uint8Array(hm.n * hm.n);
    this.still = new Uint8Array(hm.n * hm.n);
    this.wear = new PathWear(hm);
  }

  /** Work it out as at game time `time`. Returns the grid points that changed. */
  update(cfg: BareCfg, time: number): number[] {
    const { site, bare, still, wear } = this;
    const { footpath, walls } = site;
    const before = wear.worn;
    wear.set(
      footpath.points.length > 1
        ? wornLines(footpath.points, footpath.stretches, time, takesOf(cfg), cfg.path.scarStrength)
        : [],
      cfg.path.width,
    );
    const changed: number[] = [];
    const set = (i: number, v: number): void => {
      if (bare[i] === v) return;
      bare[i] = v;
      changed.push(i);
    };
    const now = (i: number): number =>
      still[i] ||
      ((wear.pairs[i * 2] as number) > WORN && (wear.pairs[i * 2 + 1] as number) > 0 ? 1 : 0);
    // Walls and bridges only ever start: how many have tells which.
    let started = 0;
    for (const run of walls.runs) for (const p of run) if (walls.startOf(p.i) <= time) started++;
    for (const b of footpath.bridges) if (b.t0 <= time) started++;
    const from = `${site.revision} ${started}`;
    if (from === this.from) {
      for (const i of before) set(i, now(i));
      for (const i of wear.worn) set(i, now(i));
      return changed;
    }
    this.from = from;
    markStill(site, time, still);
    for (let i = 0; i < bare.length; i++) if (bare[i] !== still[i]) set(i, now(i));
    for (const i of wear.worn) set(i, now(i));
    return changed;
  }
}

/** Where grass cannot grow on the site at game time `time`, for when it is wanted once. */
export function bareGround(site: Site, cfg: BareCfg, time: number): Uint8Array {
  const ground = new BareGround(site);
  ground.update(cfg, time);
  return ground.bare;
}

/** Mark all that is bare at `time` but for the path. */
function markStill(site: Site, time: number, bare: Uint8Array): void {
  const { hm, map, footpath } = site;
  const { n, surface, original, towpath, channel } = hm;
  for (let i = 0; i < bare.length; i++) {
    const moved = (surface[i] as number) - (original[i] as number);
    const across = towpath[i] as number;
    bare[i] =
      moved > DUG ||
      moved < -DUG ||
      (across >= 0 && across <= 1) ||
      (channel[i] as number) >= RIM_AT
        ? 1
        : 0;
  }
  const disc = (c: Pt, r: number): void =>
    mark(hm, bare, c, r, (x, z) => Math.hypot(x - c.x, z - c.z) <= r);

  for (const b of footpath.bridges) {
    if (b.t0 > time) continue;
    mark(hm, bare, b.at, b.halfSpan + b.width, (x, z) => onDeck({ x, z }, b, 0.2));
  }

  for (const run of site.walls.runs) {
    run.slice(1).forEach((b, k) => {
      const a = run[k] as HoldingPost;
      if (site.walls.startOf(a.i) > time) return;
      const [p, q] = [a, b].map((w) => ({
        x: (w.earth.x + w.outer.x) / 2,
        z: (w.earth.z + w.outer.z) / 2,
      })) as [Pt, Pt];
      const mid = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
      const reach = Math.hypot(q.x - p.x, q.z - p.z) / 2 + WALL_HALF;
      mark(hm, bare, mid, reach, (x, z) => distToSeg(x, z, p, q) <= WALL_HALF);
    });
  }

  disc(map.lock.pos, LOCK_CLEAR);
  disc(map.dock.pos, DOCK_CLEAR);
  for (const h of map.village.houses) disc(h, h.radius + BUILDING_MARGIN);

  for (let k = 0; k < n; k++)
    bare[k] = bare[(n - 1) * n + k] = bare[k * n] = bare[k * n + n - 1] = 1;
}

/** True if grass can grow at (x, z): the nearest grid point is not bare. */
export function grows(hm: Heightmap, bare: Uint8Array, x: number, z: number): boolean {
  const i = groundPoint(hm, x, z);
  return i >= 0 && bare[i] === 0;
}

/** The grid point whose ground (x, z) stands on, the nearest one, or -1 off the map. */
export function groundPoint(hm: Heightmap, x: number, z: number): number {
  const ix = Math.round(hm.gridX(x));
  const iz = Math.round(hm.gridX(z));
  if (ix < 0 || iz < 0 || ix >= hm.n || iz >= hm.n) return -1;
  return iz * hm.n + ix;
}

/** Mark bare the grid points within `reach` of `c` for which `inside` holds. */
function mark(
  hm: Heightmap,
  bare: Uint8Array,
  c: Pt,
  reach: number,
  inside: (x: number, z: number) => boolean,
): void {
  const n = hm.n;
  const x0 = Math.max(0, Math.floor(hm.gridX(c.x - reach)));
  const x1 = Math.min(n - 1, Math.ceil(hm.gridX(c.x + reach)));
  const z0 = Math.max(0, Math.floor(hm.gridX(c.z - reach)));
  const z1 = Math.min(n - 1, Math.ceil(hm.gridX(c.z + reach)));
  for (let iz = z0; iz <= z1; iz++) {
    for (let ix = x0; ix <= x1; ix++) {
      if (inside(hm.worldOf(ix), hm.worldOf(iz))) bare[iz * n + ix] = 1;
    }
  }
}

function distToSeg(x: number, z: number, a: Pt, b: Pt): number {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const len2 = abx * abx + abz * abz || 1;
  const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / len2));
  return Math.hypot(x - (a.x + abx * t), z - (a.z + abz * t));
}
