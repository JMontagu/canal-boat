import { describe, expect, it } from 'vitest';
import { bareGround } from '../src/core/bareGround';
import { CanalPath } from '../src/core/canal';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { edgeOf, shapeGround, type PoundShape } from '../src/core/earthworks';
import { onDeckLine } from '../src/core/footpath';
import { Game } from '../src/core/game';
import { dist, distToPolyline } from '../src/core/geometry';
import { Heightmap, type Pt } from '../src/core/heightmap';
import { SAMPLE_SPACING, type MapData } from '../src/core/mapgen';
import { Pound } from '../src/core/pound';
import { QUAY, quayLink, quaySide } from '../src/core/quayLink';
import { acrossTrack, NO_TOWPATH, trackFar } from '../src/core/towpath';
import { TerrainMesh } from '../src/view/terrainMesh';
import {
  copyMap,
  dig,
  finishDig,
  landAhead,
  makeGame,
  settle,
  sharedMap,
  straightLine,
  surveyTo,
  swell,
} from './helpers';

describe('towpath AC-18: digging leaves no spoil piles', () => {
  it('leaves the ground and its grass past the works exactly as before', () => {
    const { game, cfg } = makeGame(7);
    const { hm } = game.site;
    const ground = Float32Array.from(hm.surface);
    const bare = bareGround(game.site, cfg, game.time);
    surveyTo(game, 26);
    expect(game.approveSurvey()).toBe(true);
    finishDig(game);
    const after = bareGround(game.site, cfg, game.time);
    // Past the reach of any cut or bank on this land. The heaps used to lie beyond it.
    const past = 7.5;
    const line: Pt[] = game.site.path.samples;
    let checked = 0;
    for (let i = 0; i < hm.n * hm.n; i++) {
      const p = { x: hm.worldOf(i % hm.n), z: hm.worldOf(Math.floor(i / hm.n)) };
      if (distToPolyline(p, line) < past) continue;
      checked++;
      expect(hm.surface[i]).toBe(ground[i]);
      expect(after[i]).toBe(bare[i]);
    }
    expect(checked).toBeGreaterThan(1000);
  });
});

describe('towpath shape: a level shelf on the right bank, only where asked for', () => {
  const { canal, towpath } = DEFAULT_CONFIG;
  const level = 3;
  const edge = edgeOf(canal);
  const far = trackFar(edge, towpath);
  const line: Pt[] = Array.from({ length: 41 }, (_, i) => ({ x: i * 0.5 - 10, z: 0 }));

  /** The ground across the canal's middle, on land \`rise\` over the water. */
  const dug = (rise: number, withTowpath = true) => {
    const flat = new Heightmap(81, 0.5);
    const hm = new Heightmap(
      81,
      0.5,
      flat.original.map(() => level + rise),
    );
    const s: PoundShape = { level, canal, ...(withTowpath ? { towpath } : {}) };
    shapeGround(hm, line, [], s);
    // Heading +x, the canal's right is -z.
    return {
      right: (d: number) => hm.surfaceAt(0, -d),
      left: (d: number) => hm.surfaceAt(0, d),
      across: (d: number) => hm.sample(hm.towpath, 0, -d),
      hm,
    };
  };

  for (const [name, rise] of [
    ['level land', 0],
    ['low ground', -1],
    ['high ground', 1],
  ] as const) {
    it(`is level across, \`towpath.height\` above the water, on ${name}`, () => {
      const g = dug(rise);
      for (let d = 3.5; d <= far - 0.5; d += 0.5)
        expect(g.right(d)).toBeCloseTo(level + towpath.height, 5);
      expect(g.across(4)).toBeCloseTo(acrossTrack(4, edge, towpath), 5);
      // The other bank is as it was.
      const plain = dug(rise, false);
      for (let d = 0.5; d <= 8; d += 0.5) expect(g.left(d)).toBe(plain.left(d));
    });
  }

  it('is nowhere for a canal without one', () => {
    const g = dug(0, false);
    expect(g.hm.towpath.every((t) => t === NO_TOWPATH)).toBe(true);
    for (let d = 3.5; d <= far; d += 0.5) expect(g.right(d)).toBeCloseTo(level, 5);
  });
});

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** The point `d` to the right (`d` below 0: left) of canal sample `i`. */
function beside(samples: readonly Pt[], i: number, d: number): Pt {
  const a = samples[Math.max(0, i - 1)] as Pt;
  const b = samples[Math.max(1, i)] as Pt;
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const p = samples[i] as Pt;
  return { x: p.x + ((b.z - a.z) / len) * d, z: p.z - ((b.x - a.x) / len) * d };
}

/** Where `p` lies across a track, as the ground records it at the nearest grid point. */
const acrossAt = (hm: Heightmap, p: Pt): number =>
  hm.towpath[hm.index(Math.round(hm.gridX(p.x)), Math.round(hm.gridX(p.z)))] as number;

const onTrack = (hm: Heightmap, p: Pt): boolean => {
  const t = acrossAt(hm, p);
  return t >= 0 && t <= 1;
};

/** The middle of the track, and its inner and outer parts, from the centre line. */
const MID = edgeOf(DEFAULT_CONFIG.canal) + 0.3 + 0.8;
const LEVEL = [MID - 0.4, MID, MID + 0.4];

/** True where nothing that must stay can have narrowed the towpath beside `p`. */
const open = (game: Game, p: Pt): boolean => {
  const { map } = game.site;
  return (
    dist(p, map.lock.pos) > 5 &&
    dist(p, map.dock.pos) > 8 &&
    map.village.houses.every((h) => dist(p, h) > h.radius + 6)
  );
};

/** A line dug `ahead` over land `height` from the water, on seed 7. */
function dugOver(height: number): { game: Game; map: MapData } {
  const { game, map } = makeGame(7);
  if (height !== 0) landAhead(game, swell(height));
  surveyTo(game, 28);
  expect(game.approveSurvey()).toBe(true);
  finishDig(game);
  return { game, map };
}

describe('towpath AC-1: along the whole of one bank, and none on the other', () => {
  for (const seed of SEEDS) {
    it(`seed ${seed}: on the right of every sample, the stub included`, () => {
      const { game, map } = makeGame(seed);
      const check = (): void => {
        const { hm, path } = game.site;
        const s = path.samples;
        for (let i = 0; i < s.length - 2; i++) {
          if (!open(game, s[i] as Pt)) continue;
          expect(onTrack(hm, beside(s, i, MID)), `sample ${i}`).toBe(true);
          expect(acrossAt(hm, beside(s, i, -MID)), `sample ${i}`).toBe(NO_TOWPATH);
        }
      };
      check(); // the stub
      dig(game, map.route);
      check();
      // The supply and outflow canals have none.
      for (const run of [map.feeder, map.outflow]) {
        for (let i = 12; i < run.length - 1; i++) {
          if (game.site.path.samples.some((p) => dist(p, run[i] as Pt) < 9)) continue;
          for (const d of [MID, -MID])
            expect(acrossAt(game.site.hm, beside(run, i, d))).toBe(NO_TOWPATH);
        }
      }
    }, 30_000);
  }
});

describe('towpath AC-2 and AC-3: level above the water, climbing only with the bed', () => {
  for (const [name, height] of [
    ['level land', 0],
    ['an embankment', -1.2],
    ['a cutting', 1.2],
  ] as const) {
    it(`towpath AC-2: level across, \`towpath.height\` over the water, on ${name}`, () => {
      const { game, map } = dugOver(height);
      const { hm, path } = game.site;
      const want = map.H + DEFAULT_CONFIG.towpath.height;
      for (let i = 8; i < path.length - 3; i++) {
        for (const d of LEVEL) {
          const p = beside(path.samples, i, d);
          expect(hm.surfaceAt(p.x, p.z), `sample ${i}, ${d}`).toBeCloseTo(want, 1);
        }
      }
    });
  }

  it('towpath AC-3: climbs with the bed over land too high to cut, with no step', () => {
    const { game, map } = dugOver(4);
    const { hm, path } = game.site;
    const track = path.samples.map((_, i) => {
      const p = beside(path.samples, i, MID);
      return hm.surfaceAt(p.x, p.z);
    });
    expect(Math.max(...track)).toBeGreaterThan(map.H + 1);
    for (let i = 1; i < track.length; i++)
      expect(Math.abs((track[i] as number) - (track[i - 1] as number))).toBeLessThan(0.75);
  });
});

describe('towpath AC-5: made as the crew passes, in the time the digging took before', () => {
  it('is there beside what is dug and not ahead of it, and takes the dig speed’s time', () => {
    const { game, cfg } = makeGame(7);
    surveyTo(game, 26);
    const points = [...(game.survey?.points ?? [])];
    expect(game.approveSurvey()).toBe(true);
    const start = game.site.path.length;
    while (game.phase === 'clearing') game.update(0.01);
    let seconds = 0;
    while (game.site.path.length < start + 20) {
      game.update(0.01);
      seconds += 0.01;
    }
    const { hm, path } = game.site;
    expect(onTrack(hm, beside(path.samples, path.length - 4, MID))).toBe(true);
    expect(acrossAt(hm, beside(points, points.length - 4, MID))).toBe(NO_TOWPATH);
    while (game.phase === 'digging') {
      game.update(0.01);
      seconds += 0.01;
    }
    expect(seconds).toBeCloseTo((points.length * SAMPLE_SPACING) / cfg.canal.digSpeed, 1);
  });
});

describe('towpath AC-6: what is in its way is marked and cleared, and no grass grows on it', () => {
  it('takes a tree on the towpath’s side and leaves one as far out on the other', () => {
    const probe = makeGame(7);
    const { samples } = probe.game.site.path;
    const h = probe.map.lock.dir;
    const end = samples.at(-1) as Pt;
    const at = (d: number): Pt => ({
      x: end.x + h.x * 12 + h.z * d,
      z: end.z + h.z * 12 - h.x * d,
    });
    const planted = copyMap(probe.map);
    planted.trees = [MID, -MID].map((d) => ({ ...at(d), seed: 1 }));
    const game = new Game(planted, probe.cfg);
    surveyTo(game, 24);
    expect([...game.surveyClearing.marked.trees]).toEqual([0]);
    expect(game.approveSurvey()).toBe(true);
    finishDig(game);
    expect([...game.site.nature.treeState]).toEqual([2, 0]);
  });

  it('has no grass on the track, on any land', () => {
    for (const height of [-1.2, 0, 1.2]) {
      const { game } = dugOver(height);
      const { hm } = game.site;
      const bare = bareGround(game.site, DEFAULT_CONFIG, game.time);
      let n = 0;
      hm.towpath.forEach((t, i) => {
        if (t < 0 || t > 1) return;
        n++;
        expect(bare[i]).toBe(1);
      });
      expect(n).toBeGreaterThan(100);
    }
  });
});

describe('towpath AC-7: undo restores the land, and redo brings the same towpath back', () => {
  it('matches the ground and the track exactly', () => {
    const { game, map } = makeGame(7);
    const { hm } = game.site;
    const state = (): Float32Array[] => [
      Float32Array.from(hm.surface),
      Float32Array.from(hm.towpath),
    ];
    const before = state();
    dig(game, map.route.slice(0, 20));
    const dug = state();
    let lines = 0;
    while (game.undo()) lines++;
    expect(state()).toEqual(before);
    for (let i = 0; i < lines; i++) expect(game.redo()).toBe(true);
    expect(state()).toEqual(dug);
  });
});

describe('towpath AC-8: the survey draws no towpath, and hachures only the earthworks', () => {
  const aimed = (height: number) => {
    const { game, map } = makeGame(7);
    if (height !== 0) landAhead(game, swell(height));
    surveyTo(game, 26);
    return { game, map };
  };

  it('paints nothing while aiming, and draws nothing on level land', () => {
    const { game } = makeGame(7);
    landAhead(game, swell(0));
    const track = Float32Array.from(game.site.hm.towpath);
    surveyTo(game, 26);
    expect(game.surveySlopes).toEqual([]);
    expect(game.site.hm.towpath).toEqual(track);
  });

  for (const [name, height] of [
    ['embanked', -1.2],
    ['cut', 1.2],
  ] as const) {
    it(`where ${name}, its strokes match the works then built, the towpath included`, () => {
      const { game, map } = aimed(height);
      const slopes = [...game.surveySlopes];
      expect(slopes.length).toBeGreaterThan(0);
      expect(game.approveSurvey()).toBe(true);
      finishDig(game);
      const { hm } = game.site;
      const want = map.H + DEFAULT_CONFIG.towpath.height;
      let onTowpath = 0;
      for (const q of slopes) {
        for (const [p, y] of [
          [q.top, q.topY],
          [q.foot, q.footY],
        ] as const)
          expect(Math.abs(hm.surfaceAt(p.x, p.z) - y)).toBeLessThan(0.35);
        // The end of the slope at the canal's side of it, on the towpath's bank, is the track's edge.
        const inner = q.kind === 'cutting' ? [q.foot, q.footY] : [q.top, q.topY];
        if (Math.abs((inner[1] as number) - want) < 1e-6) onTowpath++;
      }
      expect(onTowpath).toBeGreaterThan(0);
    });
  }
});

/** A full run of a seed along its route, with the village path. */
function routed(seed: number): { game: Game; map: MapData } {
  const { game, map } = makeGame(seed, (c) => (c.path.enabled = true));
  dig(game, map.route);
  return { game, map };
}

describe('towpath AC-9, AC-10 and AC-12, bridges AC-12: full runs of 12 seeds, with the village path', () => {
  for (const seed of SEEDS) {
    it(`seed ${seed}: runs under the bridges, keeps clear of the path, and fills to the dock`, () => {
      const { game, map } = routed(seed);
      const { hm, path, footpath } = game.site;
      const s = path.samples;
      const want = map.H + DEFAULT_CONFIG.towpath.height;
      // AC-9: today's bridges, with the track running on under each at its full width.
      for (const b of footpath.bridges) {
        expect(b.halfSpan).toBeGreaterThanOrEqual(DEFAULT_CONFIG.bridge.length / 2);
        if (!open(game, s[b.i] as Pt)) continue;
        for (let i = b.i - 4; i <= b.i + 4; i++) {
          for (const d of LEVEL) {
            const p = beside(s, i, d);
            expect(onTrack(hm, p)).toBe(true);
            expect(hm.surfaceAt(p.x, p.z)).toBeCloseTo(want, 1);
          }
        }
      }
      // AC-10: the path, off its bridges, is nowhere on the track.
      for (const p of footpath.points) {
        if (footpath.bridges.some((b) => onDeckLine(p, b))) continue;
        expect(onTrack(hm, p), `${p.x}, ${p.z}`).toBe(false);
      }
      // AC-12, and AC-9's boat.
      expect(game.site.connectedToDock).toBe(true);
      game.toggleLock();
      settle(game);
      expect(game.lockRun.water.wetCount).toBe(game.lockRun.profile()?.bed.length);
      expect(game.lockRun.boat.s).toBeGreaterThan(0);
    }, 30_000);

    it(`seed ${seed}: a straight dig over the hill still stalls (AC-12)`, () => {
      const { game } = makeGame(seed);
      dig(game, straightLine(game));
      game.toggleLock();
      expect(game.lockRun.water.wetCount).toBeLessThan(game.site.path.length);
    }, 30_000);
  }
});

describe('towpath AC-13: a live change reshapes or recolours what is dug', () => {
  it('reshapes for height, width and verge, and undo and redo still restore exactly', () => {
    const { game, cfg } = makeGame(7);
    const { hm } = game.site;
    const state = (): Float32Array[] => {
      game.update(0.1);
      return [Float32Array.from(hm.surface), Float32Array.from(hm.towpath)];
    };
    const stub = state();
    surveyTo(game, 24);
    game.approveSurvey();
    finishDig(game);
    for (const [key, value] of [
      ['height', 0.5],
      ['width', 2.2],
      ['verge', 0.6],
    ] as const) {
      const was = state();
      cfg.towpath[key] = value;
      const now = state();
      expect(now, key).not.toEqual(was);
      game.undo();
      const undone = state();
      game.redo();
      expect(state(), key).toEqual(now);
      game.undo();
      expect(state(), key).toEqual(undone);
      game.redo();
      cfg.towpath[key] = DEFAULT_CONFIG.towpath[key];
      expect(state(), key).toEqual(was);
    }
    game.undo();
    expect(state()).toEqual(stub);
  });

  it('takes a new stoniness and colour at once, without reshaping', () => {
    const { game, cfg } = makeGame(7);
    const terrain = new TerrainMesh(game.site.hm);
    const revision = game.site.revision;
    cfg.towpath.stones = 0.9;
    cfg.look.towpathColor = '#ff00fe';
    terrain.applyConfig(cfg, 0);
    const u = (terrain as unknown as { uniforms: Record<string, { value: unknown }> }).uniforms;
    expect(u.uStones?.value).toBe(0.9);
    expect((u.uTow?.value as { getHexString(): string }).getHexString()).toBe('ff00fe');
    game.update(0.1);
    expect(game.site.revision).toBe(revision);
  });
});

/** Where `p` is from the dock: `along` the way the outflow leaves, `lat` toward the quay's side. */
function fromDock(map: MapData, p: Pt): { along: number; lat: number } {
  const { pos, dir } = map.dock;
  const side = quaySide(dir);
  const x = p.x - pos.x;
  const z = p.z - pos.z;
  return { along: x * dir.x + z * dir.z, lat: x * side.x + z * side.z };
}

const atDock = (map: MapData, along: number, lat: number): Pt => {
  const { pos, dir } = map.dock;
  const side = quaySide(dir);
  return {
    x: pos.x + dir.x * along + side.x * lat,
    z: pos.z + dir.z * along + side.z * lat,
  };
};

/** Grid points of the track nearest `p`, within half a unit: the highest ground among them. */
function track(hm: Heightmap, p: Pt): { on: boolean; y: number } {
  return { on: onTrack(hm, p), y: hm.surfaceAt(p.x, p.z) };
}

describe('towpath AC-11: meets the quay, or stops tidily at the dock', () => {
  for (const seed of SEEDS) {
    it(`seed ${seed}: the route’s canal rises to the quay with no gap or step`, () => {
      const { game, map } = makeGame(seed);
      dig(game, map.route);
      expect(game.site.connectedToDock).toBe(true);
      const { hm } = game.site;
      const want = map.H + DEFAULT_CONFIG.towpath.height;
      let last = want;
      // Along the middle of the track, from where it still runs level to under the quay's end.
      for (let along = -5.75; along <= -QUAY.half; along += 0.25) {
        const lats = Array.from({ length: 17 }, (_, i) => MID - 2 + i * 0.25);
        const on = lats.map((l) => track(hm, atDock(map, along, l))).filter((t) => t.on);
        expect(on.length, `along ${along}`).toBeGreaterThan(2);
        const y = Math.max(...on.map((t) => t.y));
        expect(y - last, `step at ${along}`).toBeLessThan(0.1);
        expect(y).toBeGreaterThan(want - 0.05);
        last = y;
      }
      // At the quay's end it is all but at the quay's height.
      expect(Math.abs(last - (map.H + QUAY.top))).toBeLessThan(0.08);
    });
  }

  it('has no rise before the canal joins, and undo takes it away', () => {
    const { game, map } = makeGame(7);
    const foot = atDock(map, -QUAY.half - 0.25, MID);
    const before = game.site.hm.surfaceAt(foot.x, foot.z);
    dig(game, map.route);
    const after = game.site.hm.surfaceAt(foot.x, foot.z);
    expect(after).toBeGreaterThan(map.H + 0.3);
    while (game.undo());
    expect(game.site.hm.surfaceAt(foot.x, foot.z)).toBe(before);
  });

  for (const degrees of [95, 120]) {
    it(`arriving turned ${degrees} degrees, stops clear of the water and short of the dock`, () => {
      const map = copyMap(sharedMap(7));
      const { pos, dir } = map.dock;
      // A canal coming straight in, `degrees` round from the way the outflow leaves, on the side
      // that puts its towpath away from the quay.
      const a = (degrees * Math.PI) / 180;
      const h = {
        x: dir.x * Math.cos(a) - dir.z * Math.sin(a),
        z: dir.z * Math.cos(a) + dir.x * Math.sin(a),
      };
      const line = Array.from({ length: 31 }, (_, i) => {
        const d = (30 - i) * SAMPLE_SPACING;
        return { x: pos.x - h.x * d, z: pos.z - h.z * d };
      });
      expect(quayLink(line, map.dock, map.H, DEFAULT_CONFIG.canal, DEFAULT_CONFIG.towpath)).toEqual(
        [],
      );
      const path = new CanalPath();
      const pound = new Pound(map.hm, path, map.H, cloneConfig(DEFAULT_CONFIG), {
        houses: [],
        canals: [map.outflow],
        discs: [{ at: pos, radius: 4 }],
        dock: map.dock,
      });
      for (const p of line) pound.dig(p);
      const { hm } = map;
      const water = edgeOf(DEFAULT_CONFIG.canal) - 0.5;
      let painted = 0;
      hm.towpath.forEach((t, i) => {
        if (t < 0 || t > 1) return;
        painted++;
        const p = { x: hm.worldOf(i % hm.n), z: hm.worldOf(Math.floor(i / hm.n)) };
        expect(dist(p, pos)).toBeGreaterThan(2.5);
        const q = fromDock(map, p);
        if (q.along > 0) expect(Math.abs(q.lat)).toBeGreaterThan(water);
      });
      expect(painted).toBeGreaterThan(20);
    });
  }
});
