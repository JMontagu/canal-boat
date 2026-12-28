import type { Config } from './config';
import { dist } from './geometry';
import type { Pt } from './heightmap';
import { SAMPLE_SPACING, STUB_START, type MapData } from './mapgen';
import { hasRoom } from './room';
import { arcStep, gravityFor, steerStep, turnCircles } from './steering';

/** The canal never grows past this many samples. */
export const MAX_SAMPLES = 900;
/** The cursor must be this close to the canal end to pick it up and start a survey. */
export const END_SNAP_RADIUS = 3;
/** A survey line snaps onto the dock when the cursor is this close to it. */
export const DOCK_SNAP_RADIUS = 4;
/** One flag is planted for every this many canal samples (2 units apart). */
export const FLAG_EVERY = 4;
/**
 * Flags this many samples ahead of the crew are taken up before it reaches them, so a flag never
 * drops into the canal. 10 samples is 5 units, further than the canal's banks reach.
 */
export const FLAG_CLEAR_AHEAD = 10;

export interface DigPlan {
  /** none: digging is not possible now. ok: the target is reachable. tooTight: out of reach for the turn radius. blocked: something is in the way. */
  status: 'none' | 'ok' | 'tooTight' | 'blocked';
  /** Samples the canal would dig, in order. */
  points: Pt[];
  origin: Pt;
  target: Pt;
  circles: { left: Pt; right: Pt; heading: Pt } | null;
  blockedAt: Pt | null;
  /** How hard survey gravity is pulling the line onto the tightest turn, from 0 to 1. */
  pull: number;
}

/** What a route is planned against: the canal dug so far, the map, and the settings. */
export interface RouteContext {
  /** The canal's samples, in the order they were dug. */
  samples: Pt[];
  map: Pick<MapData, 'hm' | 'H' | 'lock' | 'dock' | 'feeder' | 'outflow' | 'village'>;
  cfg: Config;
}

/** A plan that digs nothing, for when digging is not possible now. */
export function noPlan(origin: Pt, target: Pt): DigPlan {
  return { status: 'none', points: [], origin, target, circles: null, blockedAt: null, pull: 0 };
}

/**
 * Can the crew dig a sample at `c`? It must be on the map, clear of the lock, the supply canal,
 * the buildings, the outflow canal (except at its mouth) and the canal already dug. `extra` are
 * samples planned after the current end, which count as part of the canal.
 */
export function canDig(ctx: RouteContext, c: Pt, extra: Pt[] = []): boolean {
  const { samples, map, cfg } = ctx;
  const n = samples.length + extra.length;
  if (!map.hm.inside(c) || n >= MAX_SAMPLES) return false;
  if (dist(c, map.lock.pos) < STUB_START - 0.2) return false;
  // A new sample must keep clear of the canal already dug. Recent samples get a smaller
  // clearance so gentle turns work, but doubling back on yourself does not.
  const limit = cfg.canal.width * 0.9;
  for (const f of map.feeder) if (dist(f, c) < limit) return false;
  // Houses, and the church, are in the way: the canal keeps a bank's width clear of them.
  const bank = cfg.canal.width / 2 + cfg.canal.depth * cfg.canal.bankRun + 0.4;
  for (const h of map.village.houses) if (dist(h, c) < h.radius + bank) return false;
  // The outflow canal is off limits except at its mouth, where the dug canal joins it.
  for (let i = 6; i < map.outflow.length; i++) {
    if (dist(map.outflow[i] as Pt, c) < limit) return false;
  }
  for (let i = 0; i < n; i++) {
    const back = n - 1 - i;
    const q = i < samples.length ? (samples[i] as Pt) : (extra[i - samples.length] as Pt);
    const need = back < 7 ? Math.min(limit, (back + 1) * SAMPLE_SPACING * 0.5) : limit;
    if (dist(q, c) < need) return false;
  }
  return true;
}

/**
 * Is the land at `c` too low to embank? Only a line being planned is held to this: a change to the
 * limit applies to the next line aimed, not to one being dug (pounds AC-13).
 */
export function tooLow({ map, cfg }: RouteContext, c: Pt): boolean {
  return map.hm.groundAt(c.x, c.z) < map.H - cfg.canal.maxEmbankment;
}

/** May a planned line not take a sample at `c`? */
const refused = (ctx: RouteContext, c: Pt, extra: Pt[]): boolean =>
  tooLow(ctx, c) || !canDig(ctx, c, extra) || !hasRoom(ctx, c, extra);

/**
 * What the crew would dig from the canal end toward `target`, without digging it. `status` says
 * why it stops early: the target is out of reach for the turn radius, or the way is blocked.
 * With `useGravity`, a target near the tightest turn is reached by following that arc.
 */
export function planRoute(
  ctx: RouteContext,
  target: Pt,
  maxSteps = 500,
  useGravity = true,
): DigPlan {
  const { samples, map, cfg } = ctx;
  const n = samples.length;
  const last = samples[n - 1];
  const prev = samples[n - 2];
  const R = cfg.canal.minRadius;
  if (!last || !prev) return noPlan(last ?? map.lock.pos, target);
  const circles = turnCircles(last, prev, R);
  const points: Pt[] = [];
  const done = (status: DigPlan['status'], pull: number, blockedAt: Pt | null = null): DigPlan => ({
    status,
    points,
    origin: last,
    target,
    circles,
    blockedAt,
    pull,
  });

  // Survey gravity: a target near the tightest turn is reached by following that arc.
  const sv = cfg.survey;
  const gravity =
    useGravity && steerStep(last, prev, target, R, SAMPLE_SPACING)
      ? gravityFor(last, prev, target, R, {
          strength: sv.gravity,
          range: sv.gravityRange,
          deadAngle: (sv.deadAngle * Math.PI) / 180,
        })
      : null;
  if (gravity) {
    let l = last;
    let pv = prev;
    let best = dist(target, l);
    for (let i = 0; i < maxSteps; i++) {
      if (best < SAMPLE_SPACING) break;
      const c = arcStep(l, pv, gravity.curvature, SAMPLE_SPACING);
      if (refused(ctx, c, points)) return done('blocked', gravity.pull, c);
      const d = dist(target, c);
      // Stop at the point of the arc closest to the cursor.
      if (d > best && points.length > 0) break;
      points.push(c);
      pv = l;
      l = c;
      best = d;
    }
    return done('ok', gravity.pull);
  }

  let l = last;
  let pv = prev;
  for (let i = 0; i < maxSteps; i++) {
    if (dist(target, l) < SAMPLE_SPACING) return done('ok', 0);
    const c = steerStep(l, pv, target, R, SAMPLE_SPACING);
    if (!c) return done('tooTight', 0);
    if (refused(ctx, c, points)) return done('blocked', 0, c);
    points.push(c);
    pv = l;
    l = c;
  }
  return done('tooTight', 0);
}

/** The target a survey aims at: the dock's point when the cursor is within `radius` of it. */
export function snapToDock(cursor: Pt, dock: Pt, radius: number): Pt {
  return dist(cursor, dock) <= radius ? { x: dock.x, z: dock.z } : cursor;
}

/**
 * Flags to draw along a line from index `from` on: one every `spacing` units, and one at the end.
 */
export function flagsAlong(points: Pt[], from: number, spacing: number): Pt[] {
  const every = Math.max(1, Math.round(spacing / SAMPLE_SPACING));
  const out: Pt[] = [];
  for (let i = from; i < points.length; i++) {
    if (i % every === every - 1 || i === points.length - 1) out.push(points[i] as Pt);
  }
  return out;
}
