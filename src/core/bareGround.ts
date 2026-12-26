import type { Config } from './config';
import { onDeck } from './footpath';
import type { Heightmap, Pt } from './heightmap';
import { wornLines } from './pathStretches';
import { pathWear } from './pathWear';
import { wallOffset } from './retaining';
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

type BareCfg = Pick<Config, 'canal' | 'path'>;

/**
 * Where grass cannot grow on the site at game time `time`, as one flag per grid point of the
 * height map (1 is bare): anything dug, the village path and the scars of its old lines as they
 * show at `time`, spoil, the walls and bridges that have started to rise, the lock, the dock and
 * quay, the buildings and the map edge. It is worked out afresh from the site, so undo and redo
 * need nothing of their own.
 */
export function bareGround(site: Site, cfg: BareCfg, time: number): Uint8Array {
  const { hm, map } = site;
  const n = hm.n;
  const bare = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) {
    if (Math.abs((hm.surface[i] as number) - (hm.original[i] as number)) > DUG) bare[i] = 1;
  }
  const disc = (c: Pt, r: number): void =>
    mark(hm, bare, c, r, (x, z) => Math.hypot(x - c.x, z - c.z) <= r);

  // The village path, as the terrain paints it at `time`: scars count while they show.
  const { footpath } = site;
  if (footpath.points.length > 1) {
    const lines = wornLines(
      footpath.points,
      footpath.stretches,
      time,
      cfg.canal.wallRise,
      cfg.path.scarStrength,
    );
    const wear = pathWear(hm, lines, cfg.path.width);
    for (let i = 0; i < n * n; i++) {
      if ((wear[i * 2] as number) > WORN && (wear[i * 2 + 1] as number) > 0) bare[i] = 1;
    }
  }

  for (const b of footpath.bridges) {
    if (b.t0 > time) continue;
    mark(hm, bare, b.at, b.halfSpan + b.width, (x, z) => onDeck({ x, z }, b, 0.2));
  }

  for (const p of site.piles) disc(p, p.radius);

  const samples = site.path.samples;
  const offset = wallOffset(cfg.canal);
  for (const w of site.walls) {
    if (w.t0 > time) continue;
    const a = samples[w.i];
    const b = samples[w.i + 1] ?? a;
    if (!a || !b) continue;
    const [p, q] = [atSide(samples, w.i, w.side, offset), atSide(samples, w.i + 1, w.side, offset)];
    const mid = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
    const reach = Math.hypot(q.x - p.x, q.z - p.z) / 2 + WALL_HALF;
    mark(hm, bare, mid, reach, (x, z) => distToSeg(x, z, p, q) <= WALL_HALF);
  }

  disc(map.lock.pos, LOCK_CLEAR);
  disc(map.dock.pos, DOCK_CLEAR);
  for (const h of map.village.houses) disc(h, h.radius + BUILDING_MARGIN);

  for (let iz = 0; iz < n; iz++) {
    for (let ix = 0; ix < n; ix++) {
      if (ix === 0 || iz === 0 || ix === n - 1 || iz === n - 1) bare[iz * n + ix] = 1;
    }
  }
  return bare;
}

/** True if grass can grow at (x, z): the nearest grid point is not bare. */
export function grows(hm: Heightmap, bare: Uint8Array, x: number, z: number): boolean {
  const ix = Math.round(hm.gridX(x));
  const iz = Math.round(hm.gridX(z));
  if (ix < 0 || iz < 0 || ix >= hm.n || iz >= hm.n) return false;
  return bare[iz * hm.n + ix] === 0;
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

/** The point `offset` to one side of canal sample `i`, as a retaining wall stands. */
function atSide(samples: readonly Pt[], i: number, side: 1 | -1, offset: number): Pt {
  const a = samples[Math.max(0, i - 1)] as Pt;
  const b = samples[Math.min(samples.length - 1, i + 1)] as Pt;
  const p = samples[i] as Pt;
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const nx = -(b.z - a.z) / len;
  const nz = (b.x - a.x) / len;
  return { x: p.x + nx * side * offset, z: p.z + nz * side * offset };
}

function distToSeg(x: number, z: number, a: Pt, b: Pt): number {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const len2 = abx * abx + abz * abz || 1;
  const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / len2));
  return Math.hypot(x - (a.x + abx * t), z - (a.z + abz * t));
}
