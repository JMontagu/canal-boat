import type { Config } from './config';
import { RIM_AT } from './earthworks';
import { onDeck } from './footpath';
import type { Heightmap, Pt } from './heightmap';
import { stretchesMoving, takesOf, wornLines } from './pathStretches';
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
  /** What is bare whatever the works do: the lock, the dock, the buildings and the map edge. */
  private readonly fixed: Uint8Array;
  /** What is dug or heaped, and the height map's change it was last brought up to. */
  private readonly dug: Uint8Array;
  private upTo = -1;
  /** What the walls and bridges cover, the grid points listed, and what they were marked from. */
  private readonly built: Uint8Array;
  private covered: number[] = [];
  private builtFrom = '';
  private readonly wear: PathWear;
  private wornFrom = '';
  private laying = false;

  constructor(private readonly site: Site) {
    const { hm } = site;
    const size = hm.n * hm.n;
    this.bare = new Uint8Array(size);
    this.fixed = new Uint8Array(size);
    this.dug = new Uint8Array(size);
    this.built = new Uint8Array(size);
    this.wear = new PathWear(hm);
    markFixed(site, this.fixed);
    this.bare.set(this.fixed);
  }

  /** Work it out as at game time `time`. Returns the grid points that changed. */
  update(cfg: BareCfg, time: number): number[] {
    // Each says where it may have changed something. Only once all are up to date is it known.
    const look: number[] = [];
    const moved = this.followGround(look);
    this.followPath(cfg, time, moved, look);
    this.followWorks(time, look);
    return look.filter((i) => {
      const v = this.isBare(i) ? 1 : 0;
      if (this.bare[i] === v) return false;
      this.bare[i] = v;
      return true;
    });
  }

  private isBare(i: number): boolean {
    if (this.fixed[i] || this.dug[i] || this.built[i]) return true;
    const { pairs } = this.wear;
    return (pairs[i * 2] as number) > WORN && (pairs[i * 2 + 1] as number) > 0;
  }

  /** Look again at the rows of the map that have changed. True if there were any. */
  private followGround(look: number[]): boolean {
    const { hm } = this.site;
    if (hm.changes === this.upTo) return false;
    const { n, rowChanged } = hm;
    for (let iz = 0; iz < n; iz++) {
      if (this.upTo >= 0 && (rowChanged[iz] as number) <= this.upTo) continue;
      for (let i = iz * n; i < (iz + 1) * n; i++) {
        const v = isDug(hm, i) ? 1 : 0;
        if (this.dug[i] === v) continue;
        this.dug[i] = v;
        look.push(i);
      }
    }
    this.upTo = hm.changes;
    return true;
  }

  /** Wear the ground by the path as it is now, if it may be worn otherwise than it was. */
  private followPath(cfg: BareCfg, time: number, moved: boolean, look: number[]): void {
    const { points, stretches, revision } = this.site.footpath;
    const { scarStrength, width } = cfg.path;
    const takes = takesOf(cfg);
    const from = JSON.stringify([revision, scarStrength, width, takes]);
    // While masons lay a stretch it wears a little more each frame.
    const wasLaying = this.laying;
    this.laying = stretchesMoving(stretches, time, takes);
    // Earth heaped on the scar of an old stretch hides it.
    const hidden = moved && stretches.length > 0;
    if (from === this.wornFrom && !this.laying && !wasLaying && !hidden) return;
    this.wornFrom = from;
    const lines = points.length > 1 ? wornLines(points, stretches, time, takes, scarStrength) : [];
    for (const i of this.wear.set(lines, width)) look.push(i);
  }

  /** Mark the walls and bridges that have started to rise, if they are not those marked before. */
  private followWorks(time: number, look: number[]): void {
    const { pound, path, walls, footpath } = this.site;
    // They only ever start: how many have tells which.
    let started = 0;
    for (const run of walls.runs) for (const p of run) if (walls.startOf(p.i) <= time) started++;
    for (const b of footpath.bridges) if (b.t0 <= time) started++;
    const from = [path, pound, walls, footpath].map((r) => r.revision).join() + `:${started}`;
    if (from === this.builtFrom) return;
    this.builtFrom = from;
    const before = this.covered;
    for (const i of before) this.built[i] = 0;
    this.covered = [];
    markWorks(this.site, time, (i) => {
      if (this.built[i]) return;
      this.built[i] = 1;
      this.covered.push(i);
    });
    for (const i of before) look.push(i);
    for (const i of this.covered) look.push(i);
  }
}

/** Where grass cannot grow on the site at game time `time`, for when it is wanted once. */
export function bareGround(site: Site, cfg: BareCfg, time: number): Uint8Array {
  const ground = new BareGround(site);
  ground.update(cfg, time);
  return ground.bare;
}

/** True if the ground at grid point `i` has been dug or heaped, or made a towpath or channel. */
function isDug({ surface, original, towpath, channel }: Heightmap, i: number): boolean {
  const moved = (surface[i] as number) - (original[i] as number);
  const across = towpath[i] as number;
  return (
    moved > DUG || moved < -DUG || (across >= 0 && across <= 1) || (channel[i] as number) >= RIM_AT
  );
}

/** Mark each grid point that a wall or bridge which has started to rise by `time` covers. */
function markWorks(site: Site, time: number, cover: (i: number) => void): void {
  const { hm, footpath } = site;
  for (const b of footpath.bridges) {
    if (b.t0 > time) continue;
    mark(hm, cover, b.at, b.halfSpan + b.width, (x, z) => onDeck({ x, z }, b, 0.2));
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
      mark(hm, cover, mid, reach, (x, z) => distToSeg(x, z, p, q) <= WALL_HALF);
    });
  }
}

/** Mark what the map comes with that grass never grows on. */
function markFixed({ hm, map }: Site, fixed: Uint8Array): void {
  const { n } = hm;
  const cover = (i: number): void => void (fixed[i] = 1);
  const disc = (c: Pt, r: number): void =>
    mark(hm, cover, c, r, (x, z) => Math.hypot(x - c.x, z - c.z) <= r);
  disc(map.lock.pos, LOCK_CLEAR);
  disc(map.dock.pos, DOCK_CLEAR);
  for (const h of map.village.houses) disc(h, h.radius + BUILDING_MARGIN);
  for (let k = 0; k < n; k++) for (const i of [k, (n - 1) * n + k, k * n, k * n + n - 1]) cover(i);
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

/** Call `cover` for the grid points within `reach` of `c` for which `inside` holds. */
function mark(
  hm: Heightmap,
  cover: (i: number) => void,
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
      if (inside(hm.worldOf(ix), hm.worldOf(iz))) cover(iz * n + ix);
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
