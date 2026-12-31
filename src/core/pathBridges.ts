import type { Planner } from './buildQueue';
import { allOf, builtBridges, reroutedPath, reshapedGround, type Change } from './changes';
import type { Config } from './config';
import { bridgeSpan } from './bridgeSpan';
import { CanalWorks } from './canalWorks';
import { canalReach, type Keep, type PoundShape } from './earthworks';
import { onDeck, type PathBridge } from './footpath';
import type { Heightmap, Pt } from './heightmap';
import { holdRoom } from './keepOut';
import type { MapData } from './mapgen';
import { fitRamps, rampsTo, type Ramp } from './pathRamps';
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
  /** Stretches a slope reaches that have no other way to go: a wall holds the slope off them. */
  held: Pt[][];
  /** The earth ramps up to the bridges, each in order out from the canal. */
  ramps: Ramp[];
}

/** Crossings handled per line at most, so a line that winds along the path still ends. */
const MAX_CROSSINGS = 12;
/** Bridge sites tried per crossing. */
const MAX_SITES = 6;

/** A bridge at canal sample `k`, unless it would stand on or against another. */
function bridgeAt(
  k: number,
  hm: Heightmap,
  samples: readonly Pt[],
  cfg: Config,
  s: PoundShape,
  others: readonly PathBridge[],
): PathBridge | null {
  const dir = tangentAt(samples, k);
  const b: PathBridge = {
    i: k,
    dir,
    ...bridgeSpan(hm, samples, k, dir, s, cfg.bridge, cfg.towpath),
    width: cfg.bridge.width,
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

/** What tells one crossing from another while the path's points move about it. */
const crossingKey = (points: readonly Pt[], c: { a: number; b: number }): string =>
  [points[c.a], points[c.b]].map((p) => `${p?.x},${p?.z}`).join();

/**
 * Plan what the village path needs after canal samples [from, to) are dug: a stone bridge at
 * right angles to the canal wherever the line crosses the path, with the path re-routed over it,
 * and a re-route along the bank where the line swallows a stretch without crossing, or its slopes
 * reach it. `keep` holds for the ground those slopes leave as it is. Nothing is changed. Null when
 * the line leaves the path alone.
 */
export function planPathWorks(
  path: { points: readonly Pt[]; bridges: readonly PathBridge[] },
  samples: readonly Pt[],
  from: number,
  to: number,
  cfg: Config,
  level: number,
  around: Omit<PathSurroundings, 'works' | 'bridges' | 'cfg' | 'span'>,
  keep?: Keep,
): PathWorks | null {
  const { hm } = around;
  const shape: PoundShape = { level, canal: cfg.canal, towpath: cfg.towpath };
  const works = new CanalWorks(
    samples,
    canalReach(hm, samples, shape, 0, keep),
    shape,
    cfg.path.towpathOffset + 1,
  );
  const { houses } = around.village;
  const held: Pt[][] = [];
  let points = path.points.slice();
  const bridges: PathBridge[] = [];
  const banks: number[] = [];
  const skipped = new Set<string>();
  for (let n = 0; n < MAX_CROSSINGS; n++) {
    const all = [...path.bridges, ...bridges];
    const c = findCrossings(points, samples, from, to, works, all, cfg.path.width).find(
      (x) => !skipped.has(crossingKey(points, x)),
    );
    if (!c) break;
    const sur: PathSurroundings = {
      ...around,
      works,
      bridges: all,
      cfg: cfg.path,
      span: cfg,
    };
    if (c.kind === 'bank') {
      const r = rerouteAlongBank(points, c, sur);
      const stretch = points.slice(c.a - 1, c.b + 2);
      if (!r && !c.cut && stretch.every((p) => works.pastBank(p) >= holdRoom(cfg.path.width))) {
        // Squeezed, with no way round: it stays put, and a wall will hold the slope off it.
        held.push(stretch);
        skipped.add(crossingKey(points, c));
        continue;
      }
      points = (r ?? nudgeOffBank(points, c, sur)).points;
      // Pushed off as far as it will go, it is not looked at again.
      if (!r)
        for (const x of findCrossings(points, samples, from, to, works, all, cfg.path.width))
          if (x.kind === 'bank' && !x.cut) skipped.add(crossingKey(points, x));
      banks.push(Math.round((c.k0 + c.k1) / 2));
      continue;
    }
    let placed: { b: PathBridge; pts: Pt[]; steepest: number } | null = null;
    let first: PathBridge | null = null;
    for (const k of bridgeSites(c, samples, from, to, cfg.bridge.width).slice(0, MAX_SITES)) {
      const b = bridgeAt(k, hm, samples, cfg, shape, all);
      if (!b) continue;
      first ??= b;
      const r = rerouteOverBridge(points, c, b, sur);
      if (!r) continue;
      // Of the places the path can cross, the one whose ramps are the least steep.
      const { steepest } = fitRamps(hm, b, r.points, [...all, b], shape, cfg, houses);
      if (!placed || steepest < placed.steepest) placed = { b, pts: r.points, steepest };
      if (steepest <= 1) break;
    }
    if (!placed && first)
      placed = { b: first, pts: spliceOverBridge(points, c, first, sur).points, steepest: 1 };
    if (!placed) {
      // No bridge fits here, beside one already standing: keep the path out of the water.
      points = nudgeOffBank(points, c, sur).points;
      banks.push(Math.round((c.k0 + c.k1) / 2));
      skipped.add(crossingKey(points, c));
      continue;
    }
    points = placed.pts;
    bridges.push(placed.b);
  }
  if (bridges.length === 0 && banks.length === 0 && held.length === 0) return null;
  // The ramps follow the path as it is once every crossing is settled.
  const all = [...path.bridges, ...bridges];
  for (const b of bridges) b.steep = fitRamps(hm, b, points, all, shape, cfg, houses).steep;
  const ramps = bridges.flatMap((b) => rampsTo(hm, b, points, all, shape, cfg));
  return { points, bridges, banks, held, ramps };
}

/** What the path planner needs from the map. */
export function pathAround(
  map: MapData,
): Omit<PathSurroundings, 'works' | 'bridges' | 'cfg' | 'span'> {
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
      t.pound.keep,
    );
    if (!plan || (plan.bridges.length === 0 && plan.banks.length === 0)) return null;
    // A re-route along the bank has nothing to raise, but the masons still go there to lay it.
    const banks = plan.banks.map((i) => ({ i, t0: 0 }));
    const items = [...plan.bridges, ...banks];
    return {
      items,
      // A bridge takes its own time; a re-route along the bank, the walls'.
      takes: (it) =>
        (plan.bridges as readonly unknown[]).includes(it)
          ? line.cfg.bridge.buildTime
          : line.cfg.canal.wallRise,
      place: (start): Change => {
        const before = t.footpath.points;
        // The old stretches fade to scars, and the fresh ones grow to meet their bridges, from
        // when the masons begin the line until the bridge (or bank item) has risen.
        const sites = [
          ...plan.bridges.map((b) => ({ at: b.at, t0: b.t0, bridge: true })),
          ...banks.map((b) => ({ at: line.samples[b.i] as Pt, t0: b.t0 })),
        ];
        const stretches = stretchesOf(before, plan.points, sites, start);
        t.footpath.reroute(plan.points, stretches);
        t.footpath.addBridges(plan.bridges);
        // The ground follows the path: its ramps come up with the bridges.
        t.pound.followPath();
        return allOf([
          reshapedGround('revert'),
          reroutedPath(before, plan.points, stretches),
          builtBridges(plan.bridges),
          reshapedGround('apply'),
        ]);
      },
    };
  };
}
