import type { Config } from './config';
import {
  crossingAngle,
  dist,
  distToRect,
  NearPolyline,
  polyLength,
  resamplePath,
  selfCrossing,
  tightestBend,
  along,
  type Edge,
} from './geometry';
import type { Heightmap, Pt } from './heightmap';
import {
  LatticeSearch,
  type Arrival,
  type Goal,
  type LatticeGround,
  type Pose,
} from './latticeSearch';
import { createNoise2D, mulberry32, smoothstep } from './noise';

export type PathCfg = Config['path'];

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

/** In the village street, round the green, where tight turns are allowed. */
export function inVillage(q: Pt, v: { center: Pt }): boolean {
  return dist(q, v.center) < STREET_RADIUS;
}

/** The steepest stretch of a path, as a rise over a run, over stretches `run` long. */
export function steepestGrade(
  land: Pick<Heightmap, 'groundAt'>,
  points: Pt[],
  run = GRADE_RUN,
): number {
  const pts = resamplePath(points, 0.5);
  const step = Math.max(1, Math.round(run / 0.5));
  let best = 0;
  for (let i = step; i < pts.length; i++) {
    const a = pts[i - step] as Pt;
    const b = pts[i] as Pt;
    best = Math.max(best, Math.abs(land.groundAt(b.x, b.z) - land.groundAt(a.x, a.z)) / run);
  }
  return best;
}

/** How far the path keeps from the lines of the supply and outflow canals. */
const WATER_CLEAR = 5;

/** The ground the path may never cross: near the lock, the dock, the supply and outflow canals and the buildings. */
export function offLimits(ctx: Omit<PathContext, 'route'>): (p: Pt) => boolean {
  const feeder = new NearPolyline(ctx.feederLine, WATER_CLEAR);
  const outflow = new NearPolyline(ctx.outflowLine, WATER_CLEAR);
  return (p) =>
    dist(p, ctx.A) < 7 ||
    dist(p, ctx.B) < 9 ||
    feeder.dist(p) < WATER_CLEAR ||
    outflow.dist(p) < WATER_CLEAR ||
    ctx.village.houses.some((house) => distToRect(p, house) < HOUSE_CLEAR + 0.6);
}

/**
 * The map as the village path sees it: off limits near the lock, the dock, the supply and outflow
 * canals, the canal's likely line and the buildings; costlier beside the likely line, so the path
 * keeps off the valley floor except to cross it, with seeded noise to make it meander.
 */
function pathGround(ctx: PathContext, cfg: PathCfg, seed: number): LatticeGround {
  const noise = createNoise2D(seed * 53 + 11);
  // Beyond ROUTE_KEEP + 10 the route neither blocks nor adds cost, so nearer distances are enough.
  const nearRoute = new NearPolyline(ctx.route, ROUTE_KEEP + 10);
  const off = offLimits(ctx);
  return {
    hm: ctx.hm,
    blocked: (p) => off(p) || nearRoute.dist(p) < ROUTE_KEEP,
    weight: (p) => {
      const routeD = nearRoute.dist(p);
      const near = 1 + 2.5 * (1 - smoothstep(ROUTE_KEEP, ROUTE_KEEP + 10, routeD));
      const n01 = 0.5 + 0.5 * noise(p.x * 0.06, p.z * 0.06);
      return near * (1 + cfg.wander * n01);
    },
    minRadius: cfg.minRadius,
    street: { center: ctx.village.center, radius: STREET_RADIUS, turnRadius: STREET_TURN },
  };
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

  const map = new LatticeSearch(pathGround(ctx, cfg, seed));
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
    if (pts.some((q) => distToRect(q, h) < HOUSE_CLEAR)) problems.push('touches a building');
  }
  for (const c of path.crossings) {
    const ang = crossingAngle(pts, c);
    if (ang > PATH_CROSS_TOLERANCE) problems.push(`crosses ${ang.toFixed(1)} degrees off square`);
  }
  if (path.startEdge === path.endEdge) problems.push('starts and ends on the same edge');
  if (selfCrossing(pts)) problems.push('crosses itself');
  return problems;
}
