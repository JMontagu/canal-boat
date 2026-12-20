import { deckEnds, onDeck, onDeckLine, type PathBridge } from './footpath';
import { distToRect, NearPolyline, resamplePath, tightestBend } from './geometry';
import type { Pt } from './heightmap';
import { LatticeSearch, type Arrival, type LatticeGround, type Pose } from './latticeSearch';
import { nearestSample, tangentAt, type PathCrossing } from './pathCrossings';
import {
  HOUSE_CLEAR,
  inVillage,
  offLimits,
  STREET_RADIUS,
  steepestGrade,
  type PathCfg,
  type PathContext,
} from './villagePath';

/** What a re-routed stretch of path must work round. */
export interface PathSurroundings extends Omit<PathContext, 'route'> {
  /** The whole dug canal, lock to end. */
  samples: readonly Pt[];
  /** Bridges already standing, and any planned for this line so far. */
  bridges: readonly PathBridge[];
  /** Trees still standing. */
  trees: readonly Pt[];
  /** How far the canal's cut reaches from its centre line. */
  cutHalf: number;
  cfg: PathCfg;
}

/** How far along the old line, either side of a crossing, the new line may rejoin it. */
const REJOIN = 24;
/** How near the old line's point the search must come to rejoin it, and how square. */
const JOIN_REACH = 0.75;
const JOIN_TURN = 0.25;
/** Tightest turn in the village street, as the path was laid. */
const STREET_TURN = 2.5;
/** How much wider than the tightest bend a re-route turns. */
const RADIUS_HEADROOM = 1.2;
/** The straight lead on to each end of a bridge's deck. */
const LEAD = 2;
/** How many points either side of a join are eased. */
const RELAX = 6;
/** How many points back from the water a re-route along the bank may leave the old line. */
const BANK_STARTS = [0, 4, 8, 12];
/** Arrivals tried at each end. */
const TRIES = 6;

/** The ground a re-route may use, and a test for it. */
function rerouteGround(
  sur: PathSurroundings,
  window: { min: Pt; max: Pt },
): { ground: LatticeGround; blocked: (p: Pt) => boolean } {
  const off = offLimits(sur);
  const keep = sur.cutHalf + sur.cfg.towpathOffset;
  const canal = new NearPolyline(sur.samples as Pt[], keep + 1);
  const trees = sur.trees.filter(
    (t) =>
      t.x > window.min.x - 2 &&
      t.x < window.max.x + 2 &&
      t.z > window.min.z - 2 &&
      t.z < window.max.z + 2,
  );
  const blocked = (p: Pt): boolean =>
    canal.dist(p) < keep ||
    sur.bridges.some((b) => onDeck(p, b, 0.8)) ||
    trees.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 0.9) ||
    off(p);
  return {
    blocked,
    ground: {
      hm: sur.hm,
      blocked,
      weight: () => 1,
      // A little wider than the path's tightest bend, so easing the joins keeps within it.
      minRadius: sur.cfg.minRadius * RADIUS_HEADROOM,
      street: { center: sur.village.center, radius: STREET_RADIUS, turnRadius: STREET_TURN },
      window,
    },
  };
}

/** A box round the points, `pad` wider all round. */
function boxOf(points: Pt[], pad: number): { min: Pt; max: Pt } {
  const xs = points.map((p) => p.x);
  const zs = points.map((p) => p.z);
  return {
    min: { x: Math.min(...xs) - pad, z: Math.min(...zs) - pad },
    max: { x: Math.max(...xs) + pad, z: Math.max(...zs) + pad },
  };
}

/** Old path points from `start` going `step` (+1 or -1), up to REJOIN of them, till one is blocked. */
function rejoinPoints(
  points: readonly Pt[],
  start: number,
  step: 1 | -1,
  blocked: (p: Pt) => boolean,
): number[] {
  const out: number[] = [];
  for (let j = start; j >= 0 && j < points.length && out.length < REJOIN; j += step) {
    if (blocked(points[j] as Pt)) {
      if (out.length > 0) break;
      continue;
    }
    out.push(j);
  }
  return out;
}

/** Arrivals onto the rejoin points, cheapest first counting the old line they leave out. */
function bestArrivals(arrivals: Map<string, Arrival>, count: number): Array<[number, Arrival]> {
  return [...arrivals.entries()]
    .map(([k, a]) => [Number(k), a] as [number, Arrival])
    .sort((p, q) => p[1].cost - p[0] - (q[1].cost - q[0]))
    .slice(0, TRIES)
    .filter(([j]) => j < count);
}

/**
 * Ease the bends round point `j`, where a new stretch meets the old line, until none within RELAX
 * points of it is tighter than `radius`: each pass moves every point there a little toward the
 * middle of its neighbours. The window's ends, and points for which `fixed` holds, such as a
 * bridge deck, stay put.
 */
function relaxJoin(pts: Pt[], j: number, radius: number, fixed: (p: Pt) => boolean): Pt[] {
  const lo = Math.max(1, j - RELAX);
  const hi = Math.min(pts.length - 2, j + RELAX);
  let out = pts;
  for (let pass = 0; pass < 40; pass++) {
    if (tightestBend(out.slice(Math.max(0, lo - 3), hi + 4), 3) >= radius) break;
    const next = out.slice();
    for (let i = lo; i <= hi; i++) {
      const p = out[i] as Pt;
      if (fixed(p)) continue;
      const a = out[i - 1] as Pt;
      const b = out[i + 1] as Pt;
      next[i] = { x: 0.5 * p.x + 0.25 * (a.x + b.x), z: 0.5 * p.z + 0.25 * (a.z + b.z) };
    }
    out = next;
  }
  return out;
}

/** Ease both joins of a new stretch, at `from` and `to`. */
function relaxJoins(
  pts: Pt[],
  from: number,
  to: number,
  radius: number,
  fixed: (p: Pt) => boolean,
): Pt[] {
  return relaxJoin(relaxJoin(pts, from, radius, fixed), to, radius, fixed);
}

/**
 * What is wrong with a re-routed path between points `s` and `e`, if anything: too steep off the
 * bridges, a bend too tight outside the village street, in the water, against a building, or
 * crossing itself.
 */
export function rerouteProblems(
  pts: Pt[],
  s: number,
  e: number,
  sur: PathSurroundings,
  grade: number,
): string[] {
  const problems: string[] = [];
  // Bends are measured over 3 points either side, so look 3 points further than the joins' reach.
  const lo = Math.max(0, s - RELAX - 3 - 3);
  const hi = Math.min(pts.length, e + RELAX + 3 + 4);
  const part = pts.slice(lo, hi);
  const decked = (p: Pt): boolean => sur.bridges.some((b) => onDeckLine(p, b));
  // Gradients off the bridges, a run at a time.
  let run: Pt[] = [];
  let steepest = 0;
  for (const p of [...part, null]) {
    if (p && !decked(p)) {
      run.push(p);
      continue;
    }
    if (run.length > 1) steepest = Math.max(steepest, steepestGrade(sur.hm, run));
    run = [];
  }
  if (steepest > grade * 1.05) problems.push(`gradient ${steepest.toFixed(3)}`);
  const bend = tightestBend(part, 3, (q) => inVillage(q, sur.village));
  if (bend < sur.cfg.minRadius * 0.95) problems.push(`bend of radius ${bend.toFixed(1)}`);
  // Only the new stretch is held to the water and the buildings: the old line beyond it may meet
  // another crossing of the same line, still to be re-routed.
  const fresh = pts.slice(s, e + 1);
  const canal = new NearPolyline(sur.samples as Pt[], sur.cutHalf);
  if (fresh.some((p) => !decked(p) && canal.dist(p) < sur.cutHalf)) problems.push('in the canal');
  for (const h of sur.village.houses) {
    if (fresh.some((q) => distToRect(q, h) < HOUSE_CLEAR)) problems.push('touches a building');
  }
  const wet = (p: Pt): boolean => !decked(p) && canal.dist(p) < sur.cutHalf;
  if (crossesOver(pts, s, e, (i) => wet(pts[i - 1] as Pt) || wet(pts[i] as Pt))) {
    problems.push('crosses itself');
  }
  return problems;
}

/**
 * True if the stretch from point `s` to `e` crosses the rest of the line, or itself. Segments
 * (ending at point i) for which `skip(i)` holds are left out.
 */
function crossesOver(pts: Pt[], s: number, e: number, skip: (i: number) => boolean): boolean {
  const o = (p: Pt, q: Pt, r: Pt): number => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);
  const cross = (a: Pt, b: Pt, c: Pt, d: Pt): boolean =>
    o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
  for (let i = Math.max(1, s); i <= Math.min(e, pts.length - 1); i++) {
    for (let j = 1; j < pts.length; j++) {
      if (Math.abs(i - j) < 2 || (j >= s && j <= e && j < i) || skip(j)) continue;
      if (cross(pts[i - 1] as Pt, pts[i] as Pt, pts[j - 1] as Pt, pts[j] as Pt)) return true;
    }
  }
  return false;
}

/** The new path, and the indices of the stretch that changed. */
export interface Rerouted {
  points: Pt[];
  from: number;
  to: number;
}

/**
 * Re-route the path over a bridge: it leaves its old line before the canal, comes to the bridge at
 * right angles, crosses, and rejoins its old line beyond. The new stretches keep the path's rules
 * and keep `towpathOffset` from the water, so where they must they run alongside the canal. Null
 * if there is no such way.
 */
export function rerouteOverBridge(
  points: readonly Pt[],
  c: PathCrossing,
  bridge: PathBridge,
  sur: PathSurroundings,
): Rerouted | null {
  const [inEnd, outEnd] = deckEnds(bridge, c.side);
  const lo = Math.max(0, c.a - REJOIN);
  const hi = Math.min(points.length - 1, c.b + REJOIN);
  const window = boxOf([...points.slice(lo, hi + 1), inEnd, outEnd], 8);
  const { ground, blocked } = rerouteGround(sur, window);
  if (blocked(inEnd) || blocked(outEnd)) return null;
  // The path rejoins its old line beyond the deck's ends, never beside the deck,
  // and far enough beyond them to round off the join.
  const clear = (p: Pt): boolean => blocked(p) || onDeck(p, bridge, 3);
  const before = rejoinPoints(points, c.a - 1, -1, clear);
  const after = rejoinPoints(points, c.b + 1, 1, clear);
  if (before.length === 0 || after.length === 0) return null;
  const out = {
    x: (inEnd.x - bridge.at.x) / bridge.halfSpan,
    z: (inEnd.z - bridge.at.z) / bridge.halfSpan,
  };
  const search = new LatticeSearch(ground);
  const withDeck = [...sur.bridges, bridge];
  // The deck, and a short straight lead on to each end, stay as the search laid them.
  const leads = { ...bridge, halfSpan: bridge.halfSpan + LEAD };
  const fixed = (p: Pt): boolean => onDeck(p, leads, 0.3);
  for (const k of [1, 1.3, 2]) {
    const grade = sur.cfg.maxGrade * k;
    const line = (idx: number[]) => ({
      kind: 'line' as const,
      points: idx.map((j) => points[j] as Pt),
      reach: JOIN_REACH,
      turn: JOIN_TURN,
      slack: REJOIN + 4,
    });
    const startIn: Pose = { ...inEnd, h: Math.atan2(out.z, out.x) };
    const startOut: Pose = { ...outEnd, h: Math.atan2(-out.z, -out.x) };
    const sIn = search.search(startIn, line(before), grade);
    // No way to the bridge on one side: no need to look on the other.
    if (sIn.arrivals.size === 0) continue;
    const sOut = search.search(startOut, line(after), grade);
    for (const [bi, ai] of bestArrivals(sIn.arrivals, before.length)) {
      for (const [bo, ao] of bestArrivals(sOut.arrivals, after.length)) {
        const jIn = before[bi] as number;
        const jOut = after[bo] as number;
        const mid = resamplePath([...sIn.chain(ai).reverse(), ...sOut.chain(ao)], 1);
        const head = points.slice(0, jIn);
        const end = head.length + mid.length - 1;
        const pts = relaxJoins(
          [...head, ...mid, ...points.slice(jOut + 1)],
          head.length,
          end,
          sur.cfg.minRadius,
          fixed,
        );
        const check = { ...sur, bridges: withDeck };
        if (rerouteProblems(pts, head.length, end, check, grade).length === 0) {
          return { points: pts, from: head.length, to: end };
        }
      }
    }
  }
  return null;
}

/**
 * The last resort, when no way keeps every rule: straight from the old line to the bridge, over
 * it, and straight back.
 */
export function spliceOverBridge(
  points: readonly Pt[],
  c: PathCrossing,
  bridge: PathBridge,
  sur: PathSurroundings,
): Rerouted {
  const [inEnd, outEnd] = deckEnds(bridge, c.side);
  const window = boxOf(
    [...points.slice(Math.max(0, c.a - REJOIN), c.b + REJOIN), inEnd, outEnd],
    8,
  );
  const { blocked } = rerouteGround(sur, window);
  const clear = (p: Pt): boolean => blocked(p) || onDeck(p, bridge, LEAD + 1);
  const jIn = rejoinPoints(points, c.a - 1, -1, clear)[0] ?? c.a - 1;
  const jOut = rejoinPoints(points, c.b + 1, 1, clear)[0] ?? c.b + 1;
  const head = points.slice(0, jIn);
  // A short straight lead on to each end, so the path comes on to the deck square.
  const ox = (inEnd.x - bridge.at.x) / bridge.halfSpan;
  const oz = (inEnd.z - bridge.at.z) / bridge.halfSpan;
  const lead = (e: Pt, sign: number): Pt => ({
    x: e.x + ox * sign * LEAD,
    z: e.z + oz * sign * LEAD,
  });
  const mid = resamplePath(
    [points[jIn] as Pt, lead(inEnd, 1), inEnd, outEnd, lead(outEnd, -1), points[jOut] as Pt],
    1,
  );
  const from = head.length;
  const to = from + mid.length - 1;
  const withDeck = { ...sur, bridges: [...sur.bridges, bridge] };
  // The deck and its leads stay straight.
  const leads = { ...bridge, halfSpan: bridge.halfSpan + LEAD };
  const fixed = (p: Pt): boolean => onDeck(p, leads, 0.3);
  const eased = relaxJoins(
    [...head, ...mid, ...points.slice(jOut + 1)],
    from,
    to,
    sur.cfg.minRadius,
    fixed,
  );
  // Easing may pull a corner toward the water; out of it goes last.
  return { points: outOfWater(eased, from - RELAX, to + RELAX, withDeck), from, to };
}

/**
 * Push each point from `from` to `to` that is in the canal's cut, and not on a bridge, straight
 * out from the canal to `towpathOffset` beyond the cut, on the side it is on.
 */
function outOfWater(points: Pt[], from: number, to: number, sur: PathSurroundings): Pt[] {
  const keep = sur.cutHalf + sur.cfg.towpathOffset;
  const push = (p: Pt): Pt => {
    const k = nearestSample(sur.samples, p);
    const s = sur.samples[k] as Pt;
    if (Math.hypot(p.x - s.x, p.z - s.z) >= keep) return p;
    const t = tangentAt(sur.samples, k);
    const across = (p.x - s.x) * -t.z + (p.z - s.z) * t.x;
    const side = across >= 0 ? 1 : -1;
    const along = (p.x - s.x) * t.x + (p.z - s.z) * t.z;
    const at = (d: number): Pt => ({
      x: s.x + t.x * along - t.z * side * d,
      z: s.z + t.z * along + t.x * side * d,
    });
    // Beside a bridge, round the end of its abutment rather than into it.
    const q = at(keep);
    const by = sur.bridges.find((b) => onDeck(q, b, 0.5));
    return by ? at(by.halfSpan + 1) : q;
  };
  return points.map((p, i) => {
    if (i < from || i > to || sur.bridges.some((b) => onDeckLine(p, b))) return p;
    return push(p);
  });
}

/**
 * Re-route the path round a stretch the canal swallowed without crossing: it leaves its old line
 * before the canal, runs along the bank `towpathOffset` from the water, and rejoins beyond. Null
 * if there is no such way.
 */
export function rerouteAlongBank(
  points: readonly Pt[],
  c: PathCrossing,
  sur: PathSurroundings,
): Rerouted | null {
  const lo = Math.max(0, c.a - REJOIN);
  const hi = Math.min(points.length - 1, c.b + REJOIN);
  const window = boxOf(points.slice(lo, hi + 1), 8);
  const { ground, blocked } = rerouteGround(sur, window);
  const before = rejoinPoints(points, c.a - 1, -1, blocked);
  const after = rejoinPoints(points, c.b + 1, 1, blocked);
  if (before.length === 0 || after.length === 0) return null;
  const search = new LatticeSearch(ground);
  for (const k of [1, 1.3, 2]) {
    const grade = sur.cfg.maxGrade * k;
    // Leave the old line a little way back from the water, so there is room to turn away from it.
    for (const back of BANK_STARTS) {
      const start = before[back];
      if (start === undefined || start < 1) break;
      const p = points[start] as Pt;
      const q = points[start - 1] as Pt;
      const s = search.search(
        { ...p, h: Math.atan2(p.z - q.z, p.x - q.x) },
        {
          kind: 'line',
          points: after.map((j) => points[j] as Pt),
          reach: JOIN_REACH,
          turn: JOIN_TURN,
          slack: REJOIN + 4,
        },
        grade,
      );
      for (const [bo, ao] of bestArrivals(s.arrivals, after.length)) {
        const jOut = after[bo] as number;
        const mid = resamplePath(s.chain(ao), 1);
        const head = points.slice(0, start);
        const end = head.length + mid.length - 1;
        const pts = relaxJoins(
          [...head, ...mid, ...points.slice(jOut + 1)],
          head.length,
          end,
          sur.cfg.minRadius,
          () => false,
        );
        if (rerouteProblems(pts, head.length, end, sur, grade).length === 0) {
          return { points: pts, from: head.length, to: end };
        }
      }
    }
  }
  return null;
}

/**
 * The last resort along the bank: push the stretch, and a few points either side, straight out
 * from the canal to `towpathOffset` beyond its cut, then ease the bends. The path stays out of
 * the water, even where no line keeps every rule.
 */
export function nudgeOffBank(
  points: readonly Pt[],
  c: PathCrossing,
  sur: PathSurroundings,
): Rerouted {
  const from = Math.max(1, c.a - 2);
  const to = Math.min(points.length - 2, c.b + 2);
  const eased = relaxJoins(
    outOfWater(points.slice(), from, to, sur),
    from,
    to,
    sur.cfg.minRadius,
    () => false,
  );
  // Easing may pull a corner back toward the water; out of it goes last.
  return { points: outOfWater(eased, from - RELAX, to + RELAX, sur), from, to };
}
