import type { Config } from './config';
import { edgeOf, HOUSE_EARTH } from './earthworks';
import { distToRect } from './geometry';
import type { Pt } from './heightmap';
import { SAMPLE_SPACING } from './mapgen';
import type { RouteContext } from './routePlanner';
import { leastReach } from './towpath';

/**
 * Whether a planned line has room: its channel and a towpath of the least width must fit past
 * what must stay, and it must keep out of the protected width of every canal already there.
 */

/** How far round the lock the ground is its own stonework's. */
export const LOCK_GROUND = 4;
/** The same round the dock. */
export const DOCK_GROUND = 4;
/** The last stretch before the dock, where a line may always meet the canal there. */
const DOCK_APPROACH = 8;

/** A point of a canal and the way it runs there, a unit vector. */
interface Station {
  p: Pt;
  h: Pt;
}

/** What one canal's cross-section takes up, from its centre line. */
interface Section {
  /** The side with no towpath. */
  off: number;
  /** The side with one: the same as `off` where there is none. */
  tow: number;
  /** The side with no towpath where it faces one: its bank must not cut into the track. */
  facing: number;
}

const stationAt = (run: readonly Pt[], i: number): Station => {
  const a = run[Math.max(0, i - 1)] as Pt;
  const b = run[Math.max(1, i)] ?? a;
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { p: run[i] as Pt, h: { x: (b.x - a.x) / len, z: (b.z - a.z) / len } };
};

/** The towpath's side of a canal heading `h`. */
const towSide = (h: Pt): Pt => ({ x: h.z, z: -h.x });

/** The dug canal's cross-section. */
function dugSection({ canal, towpath }: Config): Section {
  const off = edgeOf(canal);
  const tow = leastReach(off, towpath);
  return { off, tow, facing: off + towpath.height * canal.bankRun };
}

/** A stone-lined canal's: the supply and the outflow. */
function stoneSection({ canal }: Config): Section {
  const half = canal.width / 2 + 1;
  return { off: half, tow: half, facing: half };
}

/**
 * How near two centre lines may come at `a` and `b`: what each takes up toward the other. It
 * eases from the bare side to the towpath's side as the other lies more squarely beside.
 */
function apart(a: Station, mine: Section, b: Station, theirs: Section, d: number): number {
  const toward = (s: Station, k: number): number => {
    const t = towSide(s.h);
    return Math.max(0, ((b.p.x - a.p.x) * t.x + (b.p.z - a.p.z) * t.z) * k) / (d || 1);
  };
  const u = toward(a, 1);
  const v = theirs.tow > theirs.off ? toward(b, -1) : 0;
  const reach = (s: Section, own: number, other: number): number =>
    s.off + (s.tow - s.off) * own + (s.facing - s.off) * other * (1 - own);
  return reach(mine, u, v) + reach(theirs, v, u);
}

/**
 * How many samples back the canal is the same stretch, which a turn at the least radius cannot
 * come closer to than `need`.
 */
function sameStretch(need: number, radius: number): number {
  const half = Math.min(1, need / (2 * radius));
  const arc = need < 2 * radius ? 2 * radius * Math.asin(half) : Math.PI * radius;
  return Math.ceil(arc / SAMPLE_SPACING);
}

/** Is there a house or the lock where the least towpath beside `at` would run? */
function pinched(ctx: RouteContext, at: Station): boolean {
  const { map, cfg } = ctx;
  const t = towSide(at.h);
  const out = leastReach(edgeOf(cfg.canal), cfg.towpath);
  const q = { x: at.p.x + t.x * out, z: at.p.z + t.z * out };
  if (Math.hypot(q.x - map.lock.pos.x, q.z - map.lock.pos.z) < LOCK_GROUND) return true;
  return map.village.houses.some((h) => distToRect(q, h) < HOUSE_EARTH);
}

/**
 * Has a line room for a sample at `c`, after the canal dug and the samples `extra` planned on it?
 * The land itself and what `canDig` refuses are not looked at.
 */
export function hasRoom(ctx: RouteContext, c: Pt, extra: readonly Pt[] = []): boolean {
  const { samples, map, cfg } = ctx;
  const n = samples.length + extra.length;
  const at = (i: number): Pt => (i < samples.length ? samples[i] : extra[i - samples.length]) as Pt;
  const last = at(n - 1);
  const len = Math.hypot(c.x - last.x, c.z - last.z) || 1;
  const here: Station = { p: c, h: { x: (c.x - last.x) / len, z: (c.z - last.z) / len } };
  if (pinched(ctx, here)) return false;

  const mine = dugSection(cfg);
  const most = 2 * mine.tow;
  const clashes = (q: Pt, station: () => Station, theirs: Section): boolean => {
    const d = Math.hypot(q.x - c.x, q.z - c.z);
    return d < most && d < apart(here, mine, station(), theirs, d);
  };
  // The canal itself, but for the stretch behind that no turn could bring this close.
  const recent = sameStretch(most, cfg.canal.minRadius);
  for (let i = 0; i < n - recent; i++) {
    const station = (): Station => {
      const a = at(Math.max(0, i - 1));
      const b = at(Math.max(1, i));
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      return { p: at(i), h: { x: (b.x - a.x) / l, z: (b.z - a.z) / l } };
    };
    if (clashes(at(i), station, mine)) return false;
  }
  const stone = stoneSection(cfg);
  const atDock = Math.hypot(c.x - map.dock.pos.x, c.z - map.dock.pos.z) < DOCK_APPROACH;
  for (const run of atDock ? [map.feeder] : [map.feeder, map.outflow]) {
    for (let i = 0; i < run.length; i++)
      if (clashes(run[i] as Pt, () => stationAt(run, i), stone)) return false;
  }
  return true;
}
