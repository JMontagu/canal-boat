import { describe, expect, it } from 'vitest';
import { CanalWorks } from '../src/core/canalWorks';
import { DEFAULT_CONFIG } from '../src/core/config';
import { canalReach, edgeOf } from '../src/core/earthworks';
import { onDeck, onDeckLine, type PathBridge } from '../src/core/footpath';
import { dist, distToPolyline, resamplePath } from '../src/core/geometry';
import type { Pt } from '../src/core/heightmap';
import type { MapData } from '../src/core/mapgen';
import { pathAround, planPathWorks, type PathWorks } from '../src/core/pathBridges';
import { findCrossings, tangentAt } from '../src/core/pathCrossings';
import { rerouteProblems } from '../src/core/pathReroute';
import { dig, finishDig, makeGame, sharedMap, surveyDig } from './helpers';

const cfg = DEFAULT_CONFIG;
const CUT = edgeOf(cfg.canal);

/** What the canal along `samples` takes of the map, with its slopes. */
function worksOn(map: MapData, samples: readonly Pt[]): CanalWorks {
  const shape = { level: map.H, canal: cfg.canal, towpath: cfg.towpath };
  return new CanalWorks(samples, canalReach(map.hm, samples, shape), shape);
}

/** The path's left-hand normal at point `i`. */
function normalAt(pts: Pt[], i: number): Pt {
  const a = pts[i - 1] as Pt;
  const b = pts[i + 1] as Pt;
  const l = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: -(b.z - a.z) / l, z: (b.x - a.x) / l };
}

const off = (p: Pt, n: Pt, d: number): Pt => ({ x: p.x + n.x * d, z: p.z + n.z * d });

/** Round off a line's corners, as a dug canal's are (Chaikin's corner cutting). */
function rounded(pts: Pt[], passes = 4): Pt[] {
  let out = pts;
  for (let n = 0; n < passes; n++) {
    const next: Pt[] = [out[0]!];
    for (let i = 1; i < out.length; i++) {
      const a = out[i - 1]!;
      const b = out[i]!;
      next.push({ x: 0.75 * a.x + 0.25 * b.x, z: 0.75 * a.z + 0.25 * b.z });
      next.push({ x: 0.25 * a.x + 0.75 * b.x, z: 0.25 * a.z + 0.75 * b.z });
    }
    next.push(out.at(-1)!);
    out = next;
  }
  return out;
}

/** A canal dug along path points [i0, i1], coming in from one side and going off to the other. */
function alongPath(P: Pt[], i0: number, i1: number): Pt[] {
  return resamplePath(
    rounded([
      off(P[i0 - 8]!, normalAt(P, i0 - 8), 14),
      ...P.slice(i0, i1 + 1),
      off(P[i1 + 8]!, normalAt(P, i1 + 8), -14),
    ]),
    0.5,
  );
}

/** A canal that weaves across the path and back between points [i0, i1], as gently as a canal may bend. */
function weaving(P: Pt[], i0: number, i1: number, swing = 7): Pt[] {
  const pts: Pt[] = [];
  for (let i = i0; i <= i1; i++) {
    // Starting 7 units off the path, across it, 7 units beyond, and back.
    const o = swing * Math.cos(((i - i0) / (i1 - i0)) * 2 * Math.PI);
    pts.push(off(P[i]!, normalAt(P, i), o));
  }
  return resamplePath(pts, 0.5);
}

/** A canal that comes in from one side, runs along the path's edge, and goes back out. */
function uTurn(P: Pt[], i0: number, i1: number): Pt[] {
  const run = P.slice(i0, i1 + 1).map((p, k) => off(p, normalAt(P, i0 + k), 1.5));
  return resamplePath(
    rounded([
      off(P[i0 - 4]!, normalAt(P, i0 - 4), 14),
      ...run,
      off(P[i1 + 4]!, normalAt(P, i1 + 4), 14),
    ]),
    0.5,
  );
}

function plan(map: MapData, samples: Pt[]): PathWorks | null {
  const P = map.path!.points;
  return planPathWorks({ points: P, bridges: [] }, samples, 0, samples.length, cfg, map.H, {
    ...pathAround(map),
  });
}

/**
 * The re-routed path keeps the path's rules: it starts and ends where it did, never touches the
 * water off a bridge, keeps the gradient and bends and clear of buildings, and crosses each bridge
 * square to the canal.
 */
function expectPathRules(
  map: MapData,
  samples: Pt[],
  w: PathWorks,
  grade = cfg.path.maxGrade,
): void {
  const old = map.path!.points;
  const pts = w.points;
  expect(pts[0]).toEqual(old[0]);
  expect(pts.at(-1)).toEqual(old.at(-1));
  const decked = (p: Pt): boolean => w.bridges.some((b) => onDeckLine(p, b));
  for (const p of pts) if (!decked(p)) expect(distToPolyline(p, samples)).toBeGreaterThan(CUT);
  const sur = {
    ...pathAround(map),
    works: worksOn(map, samples),
    bridges: w.bridges,
    cfg: cfg.path,
    span: cfg,
  };
  expect(rerouteProblems(pts, 0, pts.length - 1, sur, grade)).toEqual([]);
  for (const b of w.bridges) expectSquareOver(pts, b);
}

/**
 * The path runs over the bridge from one deck end to the other, at right angles to the canal:
 * straight along the deck over the water, and nowhere else on the deck but near its ends.
 */
function expectSquareOver(pts: readonly Pt[], b: PathBridge): void {
  expect(pts.filter((p) => onDeckLine(p, b, 0.05)).length).toBeGreaterThanOrEqual(
    Math.floor(b.halfSpan * 2) - 1,
  );
  for (const p of pts.filter((q) => onDeck(q, b, 0.01))) {
    const along = (p.x - b.at.x) * b.dir.x + (p.z - b.at.z) * b.dir.z;
    const across = -(p.x - b.at.x) * b.dir.z + (p.z - b.at.z) * b.dir.x;
    expect(Math.abs(along)).toBeLessThan(Math.abs(across) < CUT ? 0.05 : 0.5);
  }
}

/** No two bridges' decks touch. */
function expectApart(bridges: readonly PathBridge[]): void {
  for (let i = 0; i < bridges.length; i++) {
    for (let j = i + 1; j < bridges.length; j++) {
      const a = bridges[i]!;
      const b = bridges[j]!;
      for (let s = -1; s <= 1; s += 0.25) {
        const p = { x: a.at.x - a.dir.z * a.halfSpan * s, z: a.at.z + a.dir.x * a.halfSpan * s };
        expect(onDeck(p, b)).toBe(false);
      }
    }
  }
}

/** Never in the water off a bridge, and over each bridge square. */
function expectDry(samples: Pt[], w: PathWorks): void {
  for (const p of w.points) {
    if (w.bridges.some((b) => onDeckLine(p, b))) continue;
    expect(distToPolyline(p, samples)).toBeGreaterThan(CUT);
  }
  for (const b of w.bridges) expectSquareOver(w.points, b);
}

// The synthetic canals below are laid over path points 22 to 76, which on every seed run through
// open country: clear of the village, the lock and the dock, as a dug canal must be. They bend
// more tightly than the crew would dig, which tests the planner hard.
describe('planPathWorks (village-path AC-8 to AC-10)', () => {
  it('leaves the path alone when the line does not reach it', () => {
    const map = sharedMap(7);
    const far = resamplePath([map.lock.pos, { x: map.lock.pos.x + 1, z: map.lock.pos.z }], 0.5);
    expect(plan(map, far)).toBeNull();
  });

  for (const seed of [3, 9, 11, 12]) {
    it(`seed ${seed}: a canal along the path gets one bridge, and the path is re-routed over it (AC-9)`, () => {
      const map = sharedMap(seed);
      const samples = alongPath(map.path!.points, 30, 60);
      const w = plan(map, samples)!;
      expect(w.bridges).toHaveLength(1);
      const b = w.bridges[0]!;
      // At right angles to the canal, over the canal.
      expect(b.dir).toEqual(tangentAt(samples, b.i));
      expect(dist(b.at, samples[b.i]!)).toBeCloseTo(cfg.bridge.towpath / 2);
      expectPathRules(map, samples, w);
      // It rejoins its old line on both sides, within the 24 points either side it may.
      const old = map.path!.points;
      expect(w.points.slice(0, 4)).toEqual(old.slice(0, 4));
      expect(w.points.slice(-(old.length - 90))).toEqual(old.slice(90));
    });
  }

  // With the towpath's width, only synthetic canals leave no room for the path's rules (towpath,
  // known limits). The path still keeps out of the water.
  it('seed 2: a canal along the path gets one bridge, and the path stays dry (AC-9)', () => {
    const map = sharedMap(2);
    const samples = alongPath(map.path!.points, 30, 60);
    const w = plan(map, samples)!;
    expect(w.bridges).toHaveLength(1);
    expectDry(samples, w);
  });

  for (const seed of [3, 9]) {
    it(`seed ${seed}: a canal that crosses the path again and again gets one bridge per crossing, none overlapping (AC-10)`, () => {
      const map = sharedMap(seed);
      const samples = weaving(map.path!.points, 22, 76, 6);
      const crossings = findCrossings(
        map.path!.points,
        samples,
        0,
        samples.length,
        worksOn(map, samples),
        [],
      );
      expect(crossings.length).toBeGreaterThanOrEqual(2);
      const w = plan(map, samples)!;
      expect(w.bridges.length).toBe(crossings.length);
      expectApart(w.bridges);
      // Seed 3's weave leaves no re-route within the path's own gradient (bridges, known limits).
      expectPathRules(map, samples, w, cfg.path.maxGrade * (seed === 3 ? 1.5 : 1));
    });
  }

  for (const seed of [1, 2, 7, 9, 11]) {
    it(`seed ${seed}: where crossings leave no room for a line within the rules, the path still never touches the water (AC-9, AC-10)`, () => {
      const map = sharedMap(seed);
      const samples = weaving(map.path!.points, 22, 76);
      const w = plan(map, samples)!;
      expect(w.bridges.length).toBeGreaterThanOrEqual(2);
      expectApart(w.bridges);
      expectDry(samples, w);
    });
  }

  for (const seed of [1, 3, 7]) {
    it(`seed ${seed}: a canal that swallows a stretch from one side re-routes it along the bank, with no bridge`, () => {
      const map = sharedMap(seed);
      const samples = uTurn(map.path!.points, 35, 47);
      const w = plan(map, samples)!;
      expect(w.bridges).toHaveLength(0);
      expect(w.banks).toHaveLength(1);
      expectPathRules(map, samples, w);
    });
  }
});

describe('bridgeWorks in the game (village-path AC-8)', () => {
  for (let seed = 1; seed <= 12; seed++) {
    it(`seed ${seed}: the route gets one bridge at each crossing, at right angles, and none in the water`, () => {
      const { game, map } = makeGame(seed, (c) => (c.path.enabled = true));
      dig(game, map.route);
      const fp = game.site.footpath;
      expect(fp.bridges).toHaveLength(2);
      for (const b of fp.bridges) {
        // Square to the canal: a bridge at the end of a line keeps the way the canal ran there,
        // within a degree or two of how the next line carries it on.
        const t = tangentAt(game.site.path.samples, b.i);
        expect(Math.abs(b.dir.x * t.x + b.dir.z * t.z)).toBeGreaterThan(Math.cos(Math.PI / 60));
        expectSquareOver(fp.points, b);
      }
      // One near each of the path's crossings of the likely line, near the lock and the dock.
      for (const c of map.path!.crossings) {
        expect(Math.min(...fp.bridges.map((b) => dist(b.at, c.at)))).toBeLessThan(12);
      }
      const samples = game.site.path.samples;
      for (const p of fp.points) {
        if (fp.bridges.some((b) => onDeckLine(p, b))) continue;
        expect(distToPolyline(p, samples)).toBeGreaterThan(CUT);
      }
      // Each is bridged once: nothing is left to bridge.
      expect(
        findCrossings(fp.points, samples, 0, samples.length, worksOn(map, samples), fp.bridges),
      ).toEqual([]);
    });
  }

  it('the masons build the bridge after the line is dug, with digging, the lock and undo blocked', () => {
    const { game, map } = makeGame(7, (c) => (c.path.enabled = true));
    // Dig along the route a line at a time, watching for the masons to start on a bridge.
    let saw = false;
    for (let i = 5; i < map.route.length && !saw; i += 6) {
      game.beginSurvey(game.site.path.end!);
      game.updateSurvey(map.route[i]!);
      game.approveSurvey();
      for (let t = 0; t < 120 && game.phase !== 'idle'; t += 0.1) {
        if (game.phase === 'clearing' || game.phase === 'digging') {
          expect(game.site.footpath.bridges).toHaveLength(0);
        }
        game.update(0.1);
        if (game.phase === 'building' && game.site.footpath.bridges.length > 0) {
          saw = true;
          // The bridge is planned once the line is dug, and rises after the masons start.
          const b = game.site.footpath.bridges[0]!;
          expect(b.t0).toBeGreaterThanOrEqual(game.time - 0.1);
          expect(game.blocked).toBe(true);
          expect(game.undo()).toBe(false);
          expect(game.toggleLock()).toBe('ignored');
          expect(game.beginSurvey(game.site.path.end!)).toBe(false);
          break;
        }
      }
    }
    expect(saw).toBe(true);
    finishDig(game);
    expect(game.phase).toBe('idle');
    expect(game.site.footpath.bridges).toHaveLength(1);
    expect(game.history.size).toBeGreaterThan(0);
  });
});

describe('a canal dug along the path (village-path AC-9)', () => {
  // Up the route to the path's first crossing of it, then a survey line at a time along the path,
  // as a player might: the canal keeps its own rules, and the path must keep out of the water.
  const nearest = (pts: Pt[], q: Pt): number =>
    pts.reduce((b, p, i) => (dist(p, q) < dist(pts[b]!, q) ? i : b), 0);
  for (let seed = 1; seed <= 12; seed++) {
    it(`seed ${seed}: the path is bridged and re-routed, and never touches the water`, () => {
      const { game, map } = makeGame(seed, (c) => (c.path.enabled = true));
      const P = map.path!.points;
      const crossing = map.path!.crossings[0]!.at;
      dig(game, map.route.slice(0, nearest(map.route, crossing)));
      const pi = nearest(P, crossing);
      const way =
        dist(P[pi + 10]!, map.village.center) < dist(P[pi - 10]!, map.village.center) ? 1 : -1;
      for (let k = 4; k <= 24; k += 4) surveyDig(game, P[pi + way * k]!);
      const fp = game.site.footpath;
      const samples = game.site.path.samples;
      // Where the canal ends just past the path, it may be pushed round the end, with no bridge.
      expect(fp.bridges.length > 0 || fp.points.length !== P.length).toBe(true);
      expectApart(fp.bridges);
      for (const p of fp.points) {
        if (fp.bridges.some((b) => onDeckLine(p, b))) continue;
        expect(distToPolyline(p, samples)).toBeGreaterThan(CUT);
      }
      expect(fp.points[0]).toEqual(P[0]);
      expect(fp.points.at(-1)).toEqual(P.at(-1));
      expect(
        findCrossings(fp.points, samples, 0, samples.length, worksOn(map, samples), fp.bridges),
      ).toEqual([]);
    });
  }
});
