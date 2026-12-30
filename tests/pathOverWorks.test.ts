import { progress, takesOf } from '../src/core/pathStretches';
import { laneEnds, rampGrade, rampsTo } from '../src/core/pathRamps';
import { DEFAULT_CONFIG } from '../src/core/config';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Game } from '../src/core/game';
import { edgeOf } from '../src/core/earthworks';
import { deckEnds, onDeck, onDeckLine, type PathBridge } from '../src/core/footpath';
import { distToPolyline, resamplePath } from '../src/core/geometry';
import type { Pt } from '../src/core/heightmap';
import { bridgeShape, soffitAt } from '../src/core/bridgeShape';
import { PathBridges } from '../src/view/pathBridges';
import { finishDig, frame, landAhead, makeGame, swell, wallPosts } from './helpers';

/** The lie of the canal's first stretch: a point `u` ahead of its end and `lat` to its left. */
function ahead(game: Game): (u: number, lat: number) => Pt {
  const end = { ...(game.site.path.end as Pt) };
  const h = game.site.map.lock.dir;
  return (u, lat) => ({ x: end.x + h.x * u - h.z * lat, z: end.z + h.z * u + h.x * lat });
}

/** A game where the path runs along `line`, given as `ahead` gives points, over land of `rise`. */
function withPath(
  line: Array<[number, number]>,
  rise: (u: number, lat: number) => number,
): ReturnType<typeof makeGame> & { at: (u: number, lat: number) => Pt } {
  const g = makeGame(7, (c) => {
    c.path.enabled = true;
    c.nature.treeDensity = 1;
    c.nature.flowerDensity = 1;
  });
  landAhead(g.game, rise);
  // Far from the village, whose street has rules of its own.
  g.map.village.center = { x: 1e4, z: 1e4 };
  g.map.village.houses.length = 0;
  const at = ahead(g.game);
  const { footpath, pound } = g.game.site;
  footpath.reroute(
    resamplePath(
      line.map(([u, lat]) => at(u, lat)),
      1,
    ),
  );
  pound.reshape();
  return { ...g, at };
}

/** Survey straight on for `u` units. */
function survey(game: Game, at: (u: number, lat: number) => Pt, u: number): void {
  expect(game.beginSurvey(game.site.path.end as Pt)).toBe(true);
  expect(game.updateSurvey(at(u, 0))?.status).toBe('ok');
}

const across: Array<[number, number]> = [
  [14, -30],
  [14, 30],
];

/** The steepest the ground is along the path off its bridges, over runs of 4 units. */
function steepest(game: Game): number {
  const { hm, footpath } = game.site;
  const pts = resamplePath([...footpath.points], 0.5);
  let g = 0;
  for (let i = 8; i < pts.length; i++) {
    const run = pts.slice(i - 8, i + 1);
    if (run.some((p) => footpath.bridges.some((b) => onDeckLine(p, b)))) continue;
    const [a, b] = [run[0] as Pt, run[8] as Pt];
    g = Math.max(g, Math.abs(hm.surfaceAt(a.x, a.z) - hm.surfaceAt(b.x, b.z)) / 4);
  }
  return g;
}

/** Heights of a bridge's lane where its masonry ends, and of the ramp or land just beyond. */
function ends(game: Game, b: PathBridge): Array<{ deck: number; ground: number }> {
  const lane = laneEnds(b, game.site.route.cfg);
  return deckEnds(b, 1).map((e, k) => {
    const out = { x: (e.x - b.at.x) / b.halfSpan, z: (e.z - b.at.z) / b.halfSpan };
    return {
      deck: b.level + (k === 0 ? lane.left : lane.right),
      // A ramp falls away at the hump's own slope, or a little steeper.
      ground:
        game.site.hm.surfaceAt(e.x + out.x * 0.3, e.z + out.z * 0.3) +
        0.3 * rampGrade(k === 0 ? b.steep!.left : b.steep!.right, game.site.route.cfg.bridge),
    };
  });
}

const shape = bridgeShape(DEFAULT_CONFIG.bridge, DEFAULT_CONFIG.towpath);

/** How high the bridge's stone stands over the water at `x` across the canal. */
function deckOver(game: Game, x: number): number {
  const view = new PathBridges(game.site.footpath, game.site.map.seed);
  view.update(frame({ gameTime: game.time, cfg: game.site.route.cfg }));
  const model = view.group.children[0] as THREE.Object3D;
  const b = game.site.footpath.bridges[0] as PathBridge;
  view.group.updateMatrixWorld(true);
  const from = new THREE.Vector3(b.at.x - b.dir.z * x, b.level + 20, b.at.z + b.dir.x * x);
  const hit = new THREE.Raycaster(from, new THREE.Vector3(0, -1, 0)).intersectObject(model)[0];
  return (hit as THREE.Intersection).point.y - b.level;
}

describe('the village path over an embankment', () => {
  for (const height of [-0.4, -0.8, -1.3]) {
    it(`pounds AC-15: climbs to its bridge on ramps no steeper than its hump, land at ${height}`, () => {
      const { game, cfg, at } = withPath(across, swell(height));
      survey(game, at, 26);
      game.approveSurvey();
      finishDig(game);
      const [b, ...rest] = game.site.footpath.bridges;
      expect(rest).toEqual([]);
      for (const e of ends(game, b!)) expect(Math.abs(e.deck - e.ground)).toBeLessThan(0.08);
      expect(steepest(game)).toBeLessThanOrEqual(cfg.bridge.grade * 1.05);
      // It stands clear of the water, with the arch the boat passes under as it always was.
      expect(b!.level).toBe(game.site.map.H);
      expect(deckOver(game, 0)).toBeCloseTo(shape.top, 1);
      expect(soffitAt(shape, shape.crown)).toBeGreaterThan(1.4);
    });
  }

  it('pounds AC-15: makes a ramp steeper, but never more than the bridge’s most, where a building is in the way', () => {
    const { game, cfg, map, at } = withPath(across, swell(-1.3));
    const p = at(14, 13.5);
    map.village.houses.push({
      ...{ x: p.x, z: p.z, yaw: 0, w: 3, d: 3, kind: 'house', radius: 2.2, seed: 1 },
    } as (typeof map.village.houses)[number]);
    survey(game, at, 26);
    game.approveSurvey();
    finishDig(game);
    const { steep } = game.site.footpath.bridges[0]!;
    const most = rampGrade(Math.max(steep!.left, steep!.right), cfg.bridge);
    expect(most).toBeGreaterThan(cfg.bridge.grade);
    expect(most).toBeLessThanOrEqual(cfg.bridge.maxGrade);
  });

  it('pounds AC-15, bridges AC-9: raises the ramps with the bridge, and undo and redo restore the ground exactly', () => {
    const { game, at } = withPath(across, swell(-1.2));
    const before = Float32Array.from(game.site.hm.surface);
    const top = (): number => {
      const p = at(14, 7);
      return game.site.hm.surfaceAt(p.x, p.z);
    };
    survey(game, at, 26);
    game.approveSurvey();
    const land = top();
    const seen = new Set<number>();
    while (game.working) {
      game.update(0.02);
      seen.add(Math.round(top() * 100));
      if (game.site.footpath.bridges.length === 0 && game.phase !== 'building')
        expect(top()).toBeLessThan(game.site.map.H - 0.3);
    }
    expect(top()).toBeGreaterThan(land + 0.5);
    // Not all at once.
    expect(seen.size).toBeGreaterThan(4);
    const built = Float32Array.from(game.site.hm.surface);
    game.undo();
    expect(game.site.hm.surface).toEqual(before);
    game.redo();
    expect(game.site.hm.surface).toEqual(built);
  });
});

describe('the village path over a cutting', () => {
  for (const height of [0.7, 1.4, 3]) {
    it(`pounds AC-15: its bridge reaches from edge to edge and meets the land, land at ${height}`, () => {
      const { game, at, cfg } = withPath(across, (u) =>
        u > 4 ? height * Math.min(1, (u - 4) / 6) : 0,
      );
      survey(game, at, 24);
      game.approveSurvey();
      finishDig(game);
      const b = game.site.footpath.bridges[0]!;
      const { hm } = game.site;
      for (const e of ends(game, b)) expect(Math.abs(e.deck - e.ground)).toBeLessThan(0.15);
      // Past its ends nothing is dug.
      for (const e of deckEnds(b, 1)) {
        const [x, z] = [e.x + (e.x - b.at.x) * 0.05, e.z + (e.z - b.at.z) * 0.05];
        // Where the lane ends higher than the land, earth is heaped up to it, but nothing is dug.
        expect(hm.surfaceAt(x, z)).toBeGreaterThanOrEqual(hm.groundAt(x, z) - 0.01);
      }
      expect(b.halfSpan).toBeGreaterThanOrEqual(cfg.bridge.length / 2);
      // The crown is as high over the water as on level ground, and never below the land.
      const crown = deckOver(game, 0);
      expect(crown).toBeGreaterThanOrEqual(shape.top - 0.05);
      expect(crown).toBeGreaterThanOrEqual(Math.max(b.ends!.left, b.ends!.right) - 1e-6);
    });
  }
});

describe('humpback bridges on made land', () => {
  /** Level by the canal's start, climbing to `height` over the water where the bridge stands. */
  const climb =
    (height: number) =>
    (u: number): number =>
      u > 4 ? height * Math.min(1, (u - 4) / 6) : 0;

  it('bridges AC-4: lifts the whole bridge where the bed climbs, the towpath with it', () => {
    const { game, at, cfg } = withPath(across, climb(2.5));
    survey(game, at, 24);
    game.approveSurvey();
    finishDig(game);
    const b = game.site.footpath.bridges[0]!;
    const { hm, map, path } = game.site;
    expect(b.level).toBeCloseTo(map.H + 2.5 - cfg.canal.maxCutting, 1);
    const i = b.i;
    const [a, p] = [path.samples[i - 1]!, path.samples[i]!];
    const len = Math.hypot(p.x - a.x, p.z - a.z);
    const out = edgeOf(cfg.canal) + cfg.towpath.verge + cfg.towpath.width / 2;
    const x = p.x + ((p.z - a.z) / len) * out;
    const z = p.z - ((p.x - a.x) / len) * out;
    expect(hm.surfaceAt(x, z)).toBeCloseTo(b.level + cfg.towpath.height, 1);
  });

  it('bridges AC-11: reshapes standing bridges as their settings change, undo and redo exact', () => {
    const { game, at, cfg } = withPath(across, swell(-1.2));
    const land = Float32Array.from(game.site.hm.surface);
    survey(game, at, 26);
    game.approveSurvey();
    finishDig(game);
    const built = Float32Array.from(game.site.hm.surface);
    cfg.bridge.length = 11;
    cfg.bridge.width = 4;
    game.update(0.05);
    const b = game.site.footpath.bridges[0]!;
    expect(b.halfSpan).toBeCloseTo(5.5);
    expect(b.width).toBe(4);
    expect(game.site.hm.surface).not.toEqual(built);
    const reshaped = Float32Array.from(game.site.hm.surface);
    game.undo();
    expect(game.site.footpath.bridges).toEqual([]);
    expect(game.site.hm.surface).toEqual(land);
    game.redo();
    expect(game.site.hm.surface).toEqual(reshaped);
  });

  it('bridges AC-7: a bridge takes its build time, with the lock and undo blocked till done', () => {
    for (const takes of [DEFAULT_CONFIG.bridge.buildTime, 2.5]) {
      const { game, at, cfg } = withPath(across, () => 0);
      cfg.bridge.buildTime = takes;
      survey(game, at, 26);
      game.approveSurvey();
      while (game.site.footpath.bridges.length === 0) game.update(0.01);
      const { t0 } = game.site.footpath.bridges[0]!;
      while (game.working) {
        expect(game.blocked).toBe(true);
        expect(game.toggleLock()).toBe('ignored');
        expect(game.undo()).toBe(false);
        game.update(0.01);
      }
      expect(game.time - t0).toBeGreaterThanOrEqual(takes);
      expect(game.time - t0).toBeLessThan(takes + 0.05);
    }
    expect(DEFAULT_CONFIG.bridge.buildTime).toBeLessThan(1);
  });

  it('bridges AC-8: the new stretch of path meets the bridge as its last beat ends', () => {
    const { game, at, cfg } = withPath(across, () => 0);
    survey(game, at, 26);
    game.approveSurvey();
    finishDig(game);
    const { footpath } = game.site;
    const { t0 } = footpath.bridges[0]!;
    const takes = takesOf(cfg);
    const end = t0 + takes.bridge;
    const fresh = footpath.stretches.filter((s) => s.bridge);
    expect(fresh.length).toBeGreaterThan(0);
    for (const s of fresh) {
      expect(progress(s, end - 0.01, takes)).toBeLessThan(1);
      expect(progress(s, end, takes)).toBe(1);
    }
  });

  it('bridges AC-16: on level land with room, keeps within its most length and height', () => {
    const { game, at, cfg } = withPath(across, () => 0);
    survey(game, at, 26);
    game.approveSurvey();
    finishDig(game);
    const { hm, footpath, route } = game.site;
    const b = footpath.bridges[0]!;
    expect(b.halfSpan * 2).toBeLessThanOrEqual(9.5);
    const ramps = rampsTo(
      hm,
      b,
      footpath.points,
      footpath.bridges,
      { level: b.level, canal: cfg.canal, towpath: cfg.towpath },
      route.cfg,
    );
    const past = ramps.map((r) =>
      Math.max(
        ...r.map((h) =>
          h.from ? (h.x - h.from.x) * h.from.out.x + (h.z - h.from.z) * h.from.out.z : 0,
        ),
      ),
    );
    expect(b.halfSpan * 2 + past.reduce((a, c) => a + c, 0)).toBeLessThanOrEqual(17.5);
    expect(bridgeShape(cfg.bridge, cfg.towpath).top).toBeLessThanOrEqual(2.8);
  });
});

describe('the village path beside a slope', () => {
  // Beside the canal, outside its cut but within the foot of its embankment or top of its cutting.
  const beside = (lat: number): Array<[number, number]> => [
    [-20, 26],
    [2, 14],
    [8, lat + 1],
    [11, lat],
    [17, lat],
    [20, lat + 1],
    [26, 14],
    [40, 26],
  ];

  it('pounds AC-16: is re-routed clear of the slope, with no bridge, and the old line is a scar', () => {
    const { game, cfg, at } = withPath(beside(5.8), swell(-1.4));
    const old = game.site.footpath.points;
    survey(game, at, 26);
    game.approveSurvey();
    finishDig(game);
    const { footpath, pound, path, hm } = game.site;
    expect(footpath.bridges).toEqual([]);
    expect(footpath.held).toEqual([]);
    expect(footpath.points).not.toEqual(old);
    expect(footpath.stretches.some((s) => s.kind === 'old')).toBe(true);
    // Its whole width is off the slope, and off the edge by the towpath's gap.
    const reach = pound.reachFrom(0);
    for (const p of footpath.points) {
      expect(hm.surfaceAt(p.x, p.z)).toBeCloseTo(hm.groundAt(p.x, p.z), 1);
      const d = distToPolyline(p, path.samples);
      expect(d).toBeGreaterThan(edgeOf(cfg.canal) + cfg.path.towpathOffset - 0.05);
    }
    expect(reach.some((r) => r.left > edgeOf(cfg.canal) + 1.5)).toBe(true);
  });

  for (const [name, height] of [
    ['an embankment', -1.4],
    ['a cutting', 1.4],
  ] as const) {
    it(`pounds AC-16: stays put behind a holding wall where there is no way round ${name}`, () => {
      // The land climbs or drops away beyond the path, far too steep to move it further off.
      const rise = (u: number, lat: number): number => {
        const s = swell(height)(u);
        return s + Math.max(0, lat - 7) * 1.2;
      };
      const lat = height < 0 ? 5.4 : 5;
      const { game, cfg, at } = withPath(beside(lat), rise);
      const old = game.site.footpath.points;
      survey(game, at, 26);
      game.approveSurvey();
      const { hm, footpath } = game.site;
      // Held from the start: the crew's earth never covers it.
      const along = footpath.held.flat();
      expect(along.length).toBeGreaterThan(3);
      while (game.working) {
        game.update(0.1);
        for (const p of along) expect(hm.surfaceAt(p.x, p.z)).toBeCloseTo(hm.groundAt(p.x, p.z), 5);
      }
      expect(footpath.points).toEqual(old);
      expect(footpath.bridges).toEqual([]);
      const posts = wallPosts(game);
      expect(posts.length).toBeGreaterThan(5);
      for (const p of posts) {
        expect(distToPolyline(p.earth, [...footpath.points])).toBeLessThan(
          cfg.path.width / 2 + 0.75,
        );
        // On the canal's side of the path only.
        const gap = (q: Pt): number => distToPolyline(q, game.site.path.samples);
        const beside = footpath.points.reduce((a, b) =>
          Math.hypot(b.x - p.earth.x, b.z - p.earth.z) <
          Math.hypot(a.x - p.earth.x, a.z - p.earth.z)
            ? b
            : a,
        );
        expect(gap(p.earth)).toBeLessThan(gap(beside));
        expect(p.top - p.foot).toBeGreaterThan(0.3);
      }
      const built = Float32Array.from(hm.surface);
      game.undo();
      expect(footpath.held).toEqual([]);
      expect(wallPosts(game)).toEqual([]);
      game.redo();
      expect(hm.surface).toEqual(built);
      expect(wallPosts(game).length).toBe(posts.length);
    });
  }
});

describe('the survey of the path’s works', () => {
  it('pounds AC-17: shows the bridge, ramps and path as they are then built, with hachures down the ramps', () => {
    const { game, at } = withPath(across, swell(-1.2));
    survey(game, at, 26);
    const sketch = game.surveyPathSketch!;
    const slopes = [...game.surveySlopes];
    game.approveSurvey();
    finishDig(game);
    const { footpath, hm } = game.site;
    const built = footpath.bridges[0]!;
    expect(sketch.bridges[0]).toMatchObject({ halfSpan: built.halfSpan, ends: built.ends });
    // The ramps' tops are the ground the path then runs on.
    expect(sketch.ramps!.length).toBeGreaterThan(20);
    // All but their first step, which lies in and against the masonry.
    for (const h of sketch.ramps!) {
      const end = h.from;
      if (!end || (h.x - end.x) * end.out.x + (h.z - end.z) * end.out.z < 0.5) continue;
      expect(hm.surfaceAt(h.x, h.z)).toBeGreaterThanOrEqual(h.top - 0.05);
    }
    // The old line over the ramps is drawn as a strip too.
    expect(sketch.stretches.length).toBeGreaterThanOrEqual(2);
    for (const s of sketch.stretches)
      for (const p of s)
        expect(footpath.points.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 1e-6)).toBe(true);
    const ramp = slopes.filter((s) => s.kind === 'ramp');
    expect(ramp.length).toBeGreaterThan(8);
    // None over the bridge or the strip of path on the ramp.
    for (const s of slopes)
      for (const p of [s.top, s.foot]) {
        expect(onDeck(p, built)).toBe(false);
        if (s.kind !== 'ramp')
          for (const h of sketch.ramps!)
            expect(Math.hypot(p.x - h.x, p.z - h.z)).toBeGreaterThan(h.half - 0.05);
      }
  });

  it('pounds AC-17: marks and clears the trees and flowers under a ramp', () => {
    const { game, map, cfg, at } = withPath(across, swell(-1.3));
    survey(game, at, 26);
    // Beside the path, on the ramp's side slope and well clear of the canal's own.
    const spot = at(16.2, 9);
    const far = at(24, 12);
    game.cancelSurvey();
    const tree = map.trees[0]!;
    Object.assign(tree, spot);
    Object.assign(map.trees[1]!, far);
    Object.assign(map.flowers[0]!, at(12.3, 8.5));
    cfg.survey.previewEvery = 0;
    survey(game, at, 26);
    const { marked } = game.surveyClearing;
    expect(marked.trees.has(0)).toBe(true);
    expect(marked.trees.has(1)).toBe(false);
    expect(marked.flowers.has(0)).toBe(true);
    const all = [...marked.trees];
    game.approveSurvey();
    finishDig(game);
    const cleared = Array.from(game.site.nature.treeState).flatMap((s, i) => (s === 0 ? [] : [i]));
    expect(cleared.sort((a, b) => a - b)).toEqual(all.sort((a, b) => a - b));
  });
});

describe('full runs with the path', () => {
  for (const seeds of [
    [1, 2, 3, 4],
    [5, 6, 7, 8],
    [9, 10, 11, 12],
  ]) {
    it(`pounds AC-15, AC-16, bridges AC-2: seeds ${seeds.join(', ')}: every bridge meets the path with no step, and no slope covers the path`, () => {
      for (const seed of seeds) {
        const { game, map, cfg } = makeGame(seed, (c) => (c.path.enabled = true));
        for (let i = 5; i < map.route.length; i += 6) {
          if (!game.beginSurvey(game.site.path.end as Pt)) continue;
          game.updateSurvey(map.route[i] as Pt);
          if (!game.approveSurvey()) game.cancelSurvey();
          finishDig(game);
        }
        const { bridges } = game.site.footpath;
        expect(bridges.length, `seed ${seed}`).toBe(2);
        for (const b of bridges) {
          for (const e of ends(game, b))
            expect(Math.abs(e.deck - e.ground), `seed ${seed}`).toBeLessThan(0.15);
          for (const k of [b.steep!.left, b.steep!.right])
            expect(rampGrade(k, cfg.bridge)).toBeLessThanOrEqual(cfg.bridge.maxGrade);
        }
        expect(steepest(game), `seed ${seed}`).toBeLessThanOrEqual(cfg.bridge.maxGrade * 1.05);
      }
    });
  }
});
