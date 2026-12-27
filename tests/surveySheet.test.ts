import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { distToPolyline } from '../src/core/geometry';
import type { Pt } from '../src/core/heightmap';
import { CONTOUR_LIFT } from '../src/core/sheetContours';
import { countryShape, offMap, sketchSheet, type SheetSketch } from '../src/core/surveySheet';
import { ModelSides, sheetLevel } from '../src/view/modelSides';
import { SurveySheet } from '../src/view/surveySheet';
import { World } from '../src/view/world';
import { frame, makeGame, sharedMap } from './helpers';

const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
/** The default sheet, with hills, which are off by default. */
const OPTS = { ...DEFAULT_CONFIG.sheet, hills: 6, interval: 1 };

/** Sketched once per seed, as each takes a moment. */
const sketches = new Map<number, SheetSketch>();
function sketchOf(seed: number): SheetSketch {
  let s = sketches.get(seed);
  if (!s) sketches.set(seed, (s = sketchSheet(mapOf(seed), OPTS)));
  return s;
}
const mapOf = (seed: number) => sharedMap(seed, undefined, { path: undefined });

describe('the survey sheet', () => {
  it("survey-backdrop AC-9: places the sheet's drawings beyond the map on seeds 1 to 12", () => {
    for (const seed of SEEDS) {
      const half = mapOf(seed).hm.halfExtent;
      const s = sketchOf(seed);
      expect(s.hills, `seed ${seed}`).toHaveLength(OPTS.hills);
      expect(s.woods.length, `seed ${seed}`).toBeGreaterThan(OPTS.woods * 0.8);
      for (const tree of s.woods.flat()) expect(offMap(half, tree)).toBeGreaterThan(0);
      for (const hill of s.hills) {
        for (const { top, foot } of hill.strokes) {
          expect(offMap(half, top), `seed ${seed}`).toBeGreaterThan(0);
          expect(offMap(half, foot), `seed ${seed}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('survey-backdrop AC-12, AC-15: carries the path and canals onto the sheet', () => {
    for (const seed of SEEDS) {
      const map = mapOf(seed);
      const half = map.hm.halfExtent;
      const s = sketchOf(seed);
      const pts = map.path!.points;
      const lines: Array<[Pt[], Pt, Pt]> = [
        [s.feeder, map.feeder[0]!, map.feeder[1]!],
        [s.outflow, map.outflow.at(-1)!, map.outflow.at(-2)!],
        [s.path[0]!, pts[0]!, pts[1]!],
        [s.path[1]!, pts.at(-1)!, pts.at(-2)!],
      ];
      for (const [line, end, before] of lines) {
        const [from, to] = line as [Pt, Pt];
        expect(from, `seed ${seed}`).toEqual({ x: end.x, z: end.z });
        // The map's line ends at its edge.
        expect(half - Math.max(Math.abs(end.x), Math.abs(end.z))).toBeLessThan(0.6);
        const turn =
          Math.atan2(to.z - from.z, to.x - from.x) - Math.atan2(end.z - before.z, end.x - before.x);
        expect(Math.abs(Math.sin(turn)), `seed ${seed}`).toBeLessThan(1e-6);
        expect(Math.cos(turn)).toBeGreaterThan(0);
        expect(Math.max(Math.abs(to.x), Math.abs(to.z))).toBeCloseTo(OPTS.extent, 6);
      }
    }
  });

  it("survey-backdrop AC-13: continues the map's contours past each edge", () => {
    for (const seed of SEEDS) {
      const { hm } = mapOf(seed);
      const half = hm.halfExtent;
      const segments = sketchOf(seed).contours;
      const ends: Pt[] = [];
      for (let i = 0; i < segments.length; i += 2) {
        ends.push({ x: segments[i]!, z: segments[i + 1]! });
      }
      // Every place a contour of the map crosses an edge is an end of one on the sheet.
      const onEdge = ends.filter(
        (p) => Math.abs(Math.max(Math.abs(p.x), Math.abs(p.z)) - half) < 1e-4,
      );
      const n = hm.n;
      const sides = [
        (i: number) => hm.index(i, 0),
        (i: number) => hm.index(i, n - 1),
        (i: number) => hm.index(0, i),
        (i: number) => hm.index(n - 1, i),
      ];
      const where = [
        (w: number): Pt => ({ x: w, z: -half }),
        (w: number): Pt => ({ x: w, z: half }),
        (w: number): Pt => ({ x: -half, z: w }),
        (w: number): Pt => ({ x: half, z: w }),
      ];
      let crossings = 0;
      sides.forEach((index, side) => {
        for (let i = 0; i < n - 1; i++) {
          const a = hm.original[index(i)]!;
          const b = hm.original[index(i + 1)]!;
          const level = Math.ceil(Math.min(a, b) - CONTOUR_LIFT) + CONTOUR_LIFT;
          if (a < level === b < level) continue;
          const at = where[side]!(hm.worldOf(i) + ((level - a) / (b - a)) * hm.spacing);
          crossings++;
          const nearest = Math.min(...onEdge.map((p) => Math.hypot(p.x - at.x, p.z - at.z)));
          expect(nearest, `seed ${seed}`).toBeLessThan(1e-3);
        }
      });
      expect(crossings).toBeGreaterThan(0);
    }
  });

  it('survey-backdrop AC-14: is the same for a seed every time', () => {
    const first = sketchSheet(mapOf(7), OPTS);
    sketchSheet(mapOf(2), OPTS);
    expect(sketchSheet(mapOf(7), OPTS)).toEqual(first);
  });

  it('survey-backdrop AC-14: the valleys run on with the canals', () => {
    for (const seed of SEEDS) {
      const map = mapOf(seed);
      const { feeder, outflow } = sketchOf(seed);
      const at = countryShape(map, feeder, outflow);
      for (const line of [feeder, outflow]) {
        const [from, to] = line as [Pt, Pt];
        const len = Math.hypot(to.x - from.x, to.z - from.z);
        for (const d of [15, 30, 60]) {
          const p = {
            x: from.x + ((to.x - from.x) * d) / len,
            z: from.z + ((to.z - from.z) * d) / len,
          };
          expect(at(p.x, p.z), `seed ${seed}`).toBeCloseTo(map.H, 1);
        }
      }
      expect(distToPolyline(feeder[0]!, map.ground.feederLine)).toBeLessThan(1e-6);
    }
  });
});

/** The sheet and the sides of a seed's map, as the world draws them. */
function views(seed: number) {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const site = { map: mapOf(seed), revision: 0, connectedToDock: false };
  return { cfg, site, sheet: new SurveySheet(site, cfg), sides: new ModelSides(site, cfg) };
}

const meshes = (...groups: THREE.Group[]): THREE.Mesh[] =>
  groups.flatMap((g) => g.children as THREE.Mesh[]);

describe('the survey sheet, drawn', () => {
  it('survey-backdrop AC-4: is flat ink on parchment', () => {
    const { sheet } = views(7);
    for (const mesh of meshes(sheet.group)) {
      mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox!;
      expect(box.max.y - box.min.y).toBeLessThan(1e-6);
      expect(mesh.material).toBeInstanceOf(THREE.MeshBasicMaterial);
      expect(mesh.castShadow || mesh.receiveShadow).toBe(false);
    }
  });

  it('survey-backdrop AC-2, AC-4: lies below all the land and the canal on seeds 1 to 12', () => {
    for (const seed of [...SEEDS, 20]) {
      const map = mapOf(seed);
      const level = sheetLevel(map, DEFAULT_CONFIG);
      expect(
        map.hm.original.every((h) => h > level),
        `seed ${seed}`,
      ).toBe(true);
      expect(map.H - DEFAULT_CONFIG.canal.depth, `seed ${seed}`).toBeGreaterThan(level);
    }
  });

  it('survey-backdrop AC-5: stays within its triangle and draw-call budget', () => {
    for (const seed of SEEDS) {
      const { sheet, sides } = views(seed);
      const all = meshes(sheet.group, sides.group);
      const triangles = all.reduce((sum, m) => {
        const g = m.geometry;
        return sum + (g.index ? g.index.count : g.getAttribute('position').count) / 3;
      }, 0);
      expect(all.length, `seed ${seed}`).toBeLessThanOrEqual(12);
      expect(triangles, `seed ${seed}`).toBeLessThanOrEqual(200_000);
    }
  }, 30_000);

  it('survey-backdrop AC-6: builds once and does no work per frame', () => {
    const { sheet, sides } = views(7);
    for (let i = 0; i < 3; i++) {
      sheet.update(frame());
      sides.update(frame());
    }
    expect([sheet.sketched, sheet.drawn, sides.drawn]).toEqual([1, 1, 1]);
  });

  it('survey-backdrop AC-7: a changed setting re-syncs without a new map', () => {
    const { cfg, site, sheet, sides } = views(7);
    const map = site.map;
    const at = { ...frame(), cfg };
    cfg.sheet.outlineOpacity = 0.2;
    sheet.update(at);
    sides.update(at);
    expect([sheet.sketched, sheet.drawn, sides.drawn]).toEqual([1, 1, 2]);
    cfg.sheet.hills = 2;
    sheet.update(at);
    expect([sheet.sketched, sheet.drawn]).toEqual([2, 2]);
    expect(sheet.sketch!.hills).toHaveLength(2);
    expect(site.map).toBe(map);
  });
});

describe('the sheet in the world', () => {
  it('survey-backdrop AC-8: is not picked', () => {
    const { game, cfg } = makeGame(7);
    const world = new World(new THREE.Scene(), game, cfg);
    const { hm } = game.site;
    const off = hm.halfExtent + 10;
    const from = new THREE.Vector3(off, 80, 0);
    const down = new THREE.Vector3(0, -1, 0);
    expect(world.pick(new THREE.Raycaster(from, down))).toBeNull();
    expect(hm.raycast(from, down)).toBeNull();
    // Aimed off the map, the survey line is blocked.
    expect(game.beginSurvey(game.site.path.end!)).toBe(true);
    expect(game.updateSurvey({ x: off, z: 0 })?.status).not.toBe('ok');
    expect(game.approveSurvey()).toBe(false);
    world.dispose();
  });
});
