import type { Planner } from './buildQueue';
import { allOf, builtBridges, reroutedPath, type Change } from './changes';
import type { Config } from './config';
import { onDeck, type PathBridge } from './footpath';
import type { Pt } from './heightmap';
import type { MapData } from './mapgen';
import { stretchesOf } from './pathStretches';
import { bridgeSites, findCrossings, tangentAt } from './pathCrossings';
import {
  nudgeOffBank,
  rerouteAlongBank,
  rerouteOverBridge,
  spliceOverBridge,
  type PathSurroundings,
} from './pathReroute';

/** What the village path needs where a line has been dug: its new line and its new bridges. */
export interface PathWorks {
  points: Pt[];
  bridges: PathBridge[];
  /** Canal samples where the path was re-routed along the bank, with no bridge. */
  banks: number[];
}

/** Crossings handled per line at most, so a line that winds along the path still ends. */
const MAX_CROSSINGS = 12;
/** Bridge sites tried per crossing. */
const MAX_SITES = 6;

/** The canal's cut: how far it reaches from its centre line. */
export const cutHalfOf = (canal: Config['canal']): number =>
  canal.width / 2 + canal.depth * canal.bankRun;

/** A bridge at canal sample `k`, unless it would stand on or against another. */
function bridgeAt(
  k: number,
  samples: readonly Pt[],
  cfg: Config,
  level: number,
  others: readonly PathBridge[],
): PathBridge | null {
  const b: PathBridge = {
    i: k,
    at: { ...(samples[k] as Pt) },
    dir: tangentAt(samples, k),
    halfSpan: cfg.path.bridgeHalfSpan,
    width: cfg.path.bridgeWidth,
    level,
    t0: 0,
  };
  // The deck's corners and centre line must keep off every other bridge, and theirs off this.
  const probe = (x: PathBridge, y: PathBridge): boolean => {
    for (let s = -1; s <= 1; s += 0.25) {
      for (const w of [-0.5, 0, 0.5]) {
        const p = {
          x: x.at.x - x.dir.z * x.halfSpan * s + x.dir.x * x.width * w,
          z: x.at.z + x.dir.x * x.halfSpan * s + x.dir.z * x.width * w,
        };
        if (onDeck(p, y, 0.5)) return true;
      }
    }
    return false;
  };
  if (others.some((o) => probe(b, o) || probe(o, b))) return null;
  return b;
}

/**
 * Plan what the village path needs after canal samples [from, to) are dug: a stone bridge at
 * right angles to the canal wherever the line crosses the path, with the path re-routed over it,
 * and a re-route along the bank where the line swallows a stretch without crossing. Nothing is
 * changed. Null when the line leaves the path alone.
 */
export function planPathWorks(
  path: { points: readonly Pt[]; bridges: readonly PathBridge[] },
  samples: readonly Pt[],
  from: number,
  to: number,
  cfg: Config,
  level: number,
  around: Omit<PathSurroundings, 'samples' | 'bridges' | 'cutHalf' | 'cfg'>,
): PathWorks | null {
  const cutHalf = cutHalfOf(cfg.canal);
  let points = path.points.slice();
  const bridges: PathBridge[] = [];
  const banks: number[] = [];
  const skipped = new Set<string>();
  for (let n = 0; n < MAX_CROSSINGS; n++) {
    const all = [...path.bridges, ...bridges];
    const c = findCrossings(points, samples, from, to, cutHalf, all).find(
      (x) => !skipped.has(`${x.a}:${x.b}`),
    );
    if (!c) break;
    const sur: PathSurroundings = { ...around, samples, bridges: all, cutHalf, cfg: cfg.path };
    if (c.kind === 'bank') {
      points = (rerouteAlongBank(points, c, sur) ?? nudgeOffBank(points, c, sur)).points;
      banks.push(Math.round((c.k0 + c.k1) / 2));
      continue;
    }
    let placed: { b: PathBridge; pts: Pt[] } | null = null;
    let first: PathBridge | null = null;
    for (const k of bridgeSites(c, samples, from, to, cfg.path.bridgeWidth).slice(0, MAX_SITES)) {
      const b = bridgeAt(k, samples, cfg, level, all);
      if (!b) continue;
      first ??= b;
      const r = rerouteOverBridge(points, c, b, sur);
      if (r) {
        placed = { b, pts: r.points };
        break;
      }
    }
    if (!placed && first)
      placed = { b: first, pts: spliceOverBridge(points, c, first, sur).points };
    if (!placed) {
      // No bridge fits here, beside one already standing: keep the path out of the water.
      points = nudgeOffBank(points, c, sur).points;
      banks.push(Math.round((c.k0 + c.k1) / 2));
      skipped.add(`${c.a}:${c.b}`);
      continue;
    }
    points = placed.pts;
    bridges.push(placed.b);
  }
  if (bridges.length === 0 && banks.length === 0) return null;
  return { points, bridges, banks };
}

/** What the path planner needs from the map. */
export function pathAround(
  map: MapData,
): Omit<PathSurroundings, 'samples' | 'bridges' | 'cutHalf' | 'cfg'> {
  return {
    hm: map.hm,
    A: map.lock.pos,
    B: map.dock.pos,
    feederLine: map.feeder,
    outflowLine: map.outflow,
    village: map.village,
  };
}

/**
 * The masons' bridges where a dug line crosses the village path, and the path's re-routes. Each
 * bridge, and each re-route along the bank, is a build item at its canal sample, so the walls and
 * the bridges go up in one pass along the line.
 */
export function bridgeWorks(map: MapData): Planner {
  const around = pathAround(map);
  return (line) => {
    const t = line.target;
    const plan = planPathWorks(
      t.footpath,
      line.samples,
      line.from,
      line.to,
      line.cfg,
      line.H,
      around,
    );
    if (!plan) return null;
    // A re-route along the bank has nothing to raise, but the masons still go there to lay it.
    const banks = plan.banks.map((i) => ({ i, t0: 0 }));
    const items = [...plan.bridges, ...banks];
    return {
      items,
      place: (start): Change => {
        const before = t.footpath.points;
        // The old stretches fade to scars, and the fresh ones grow to meet their bridges, from
        // when the masons begin the line until the bridge (or bank item) has risen.
        const sites = [
          ...plan.bridges.map((b) => ({ at: b.at, t0: b.t0 })),
          ...banks.map((b) => ({ at: line.samples[b.i] as Pt, t0: b.t0 })),
        ];
        const stretches = stretchesOf(before, plan.points, sites, start);
        t.footpath.reroute(plan.points, stretches);
        t.footpath.addBridges(plan.bridges);
        return allOf([reroutedPath(before, plan.points, stretches), builtBridges(plan.bridges)]);
      },
    };
  };
}
