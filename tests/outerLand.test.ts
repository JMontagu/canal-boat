import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { outerGrid, outerHeight, valleyFloor } from '../src/core/outerGround';
import { CLUMP_TREES, layerRadius, outerClumps, outerHills, ridgeAt } from '../src/core/outerLand';
import { OuterHills } from '../src/view/outerHills';
import { OuterLand } from '../src/view/outerLand';
import { OuterWoods } from '../src/view/outerWoods';
import { treeShape } from '../src/view/treeShapes';
import { frame, makeGame } from './helpers';

const { look } = DEFAULT_CONFIG;
const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);

describe('the land beyond the map: placement', () => {
  it('look-and-feel AC-30: places woods and hills beyond the map on seeds 1 to 12', () => {
    for (const seed of SEEDS) {
      const { game } = makeGame(seed);
      const H = game.site.map.hm.halfExtent;
      const clumps = outerClumps(seed, look.outerWoods, look.outerWoodsFrom, look.outerRadius);
      expect(clumps).toHaveLength(look.outerWoods);
      for (const c of clumps) {
        expect(c.trees).toHaveLength(CLUMP_TREES);
        for (const t of c.trees) {
          // Beyond the map's edge: outside the square of the map, on every tree.
          expect(Math.max(Math.abs(t.x), Math.abs(t.z))).toBeGreaterThan(H);
          expect(Math.hypot(t.x, t.z)).toBeLessThan(look.outerHorizon);
        }
      }
      for (const h of outerHills(seed, look.outerHills)) expect(h.height).toBeGreaterThan(0);
    }
  });

  it('look-and-feel AC-30: every painted layer stands within the horizon', () => {
    for (let k = 0; k < look.outerLayers; k++) {
      const r = layerRadius(k, look.outerLayers, look.outerRadius, look.outerHorizon);
      expect(r).toBeGreaterThan(look.outerRadius);
      expect(r).toBeLessThanOrEqual(look.outerHorizon);
    }
    expect(layerRadius(look.outerLayers - 1, look.outerLayers, 250, 400)).toBe(400);
  });

  it('is the same for a seed every time, and differs between seeds', () => {
    const a = outerClumps(3, 10, 150, 250);
    expect(outerClumps(3, 10, 150, 250)).toEqual(a);
    expect(outerClumps(4, 10, 150, 250)).not.toEqual(a);
    expect(outerHills(3, 6)).toEqual(outerHills(3, 6));
  });

  it('spreads the hills round the whole map', () => {
    const hills = outerHills(7, look.outerHills);
    const angles = hills.map((h) => h.angle).sort((a, b) => a - b);
    expect(angles[angles.length - 1]! - angles[0]!).toBeGreaterThan(Math.PI);
  });

  it('raises the ridge over a hill and leaves the tree-line where there is none', () => {
    const hill = { angle: 1, halfWidth: 0.3, height: 50 };
    expect(ridgeAt(1, [hill], 1)).toBeGreaterThan(ridgeAt(1 + Math.PI, [hill], 1) + 40);
    expect(ridgeAt(1 + Math.PI, [hill], 1)).toBeCloseTo(ridgeAt(1 + Math.PI, [], 1), 6);
  });
});

describe('the land beyond the map: ground', () => {
  it("look-and-feel AC-25: meets the map's ground at its edge", () => {
    const { game } = makeGame(7);
    const hm = game.site.map.hm;
    const H = hm.halfExtent;
    for (const t of [-H + 0.5, -10, 0, 17.5, H - 0.5]) {
      for (const edge of [H, -H]) {
        // Along each edge, the land past it is the map's own ground there, to the centimetre.
        expect(outerHeight(hm, edge, t, valleyFloor(hm), look.outerFall)).toBeCloseTo(
          hm.groundAt(edge, t),
          6,
        );
        expect(outerHeight(hm, t, edge, valleyFloor(hm), look.outerFall)).toBeCloseTo(
          hm.groundAt(t, edge),
          6,
        );
      }
    }
    // The grid's own vertices on the edge carry the same heights.
    const grid = outerGrid(
      hm,
      look.outerRadius,
      look.outerDetail,
      look.outerWoodsFrom,
      look.outerFall,
    );
    let onEdge = 0;
    for (let i = 0; i < grid.positions.length; i += 3) {
      const x = grid.positions[i] as number;
      const z = grid.positions[i + 2] as number;
      if (Math.abs(x) === H && Math.abs(z) <= H) {
        onEdge++;
        expect(grid.positions[i + 1]).toBeCloseTo(hm.groundAt(x, z), 4);
      }
    }
    expect(onEdge).toBeGreaterThan(0);
  });

  it("holds the land at the edge's height where the map would climb past it", () => {
    const { game } = makeGame(7);
    const hm = game.site.map.hm;
    const H = hm.halfExtent;
    for (const z of [-20, 0, 20]) {
      const edge = hm.groundAt(H, z);
      // Never above the edge's height by more than the map's own slope could carry it.
      expect(outerHeight(hm, H + 100, z, valleyFloor(hm), look.outerFall)).toBeLessThanOrEqual(
        edge + 1e-6,
      );
    }
  });
});

describe('the land beyond the map: the rules it keeps', () => {
  it('look-and-feel AC-26: is not picked: building it changes no part of the map', () => {
    const { game } = makeGame(7);
    const hm = game.site.map.hm;
    const before = Float32Array.from(hm.surface);
    const original = Float32Array.from(hm.original);
    const land = new OuterLand(game.site.map);
    land.update(frame());
    expect(hm.surface).toEqual(before);
    expect(hm.original).toEqual(original);
    // And it is not in the site, so the survey, digging and clearing never see it.
    expect(game.site.map.trees.every((t) => Math.abs(t.x) < hm.halfExtent + 20)).toBe(true);
    land.dispose();
  });

  it('look-and-feel AC-27: stays within its triangle and draw-call budget', () => {
    const { game } = makeGame(7);
    const land = new OuterLand(game.site.map);
    land.update(frame());
    let triangles = 0;
    let draws = 0;
    land.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      draws++;
      const geo = o.geometry as THREE.BufferGeometry;
      const perCopy = (geo.index?.count ?? geo.getAttribute('position').count) / 3;
      const copies = o instanceof THREE.InstancedMesh ? o.count : 1;
      triangles += perCopy * copies;
    });
    expect(triangles).toBeLessThanOrEqual(200_000);
    expect(draws).toBeLessThanOrEqual(12);
    land.dispose();
  });

  it('look-and-feel AC-28: builds once and does no work on a frame', () => {
    const { game } = makeGame(7);
    const land = new OuterLand(game.site.map);
    land.update(frame());
    expect(land.builds).toBe(1);
    const version = () =>
      (
        (land.group.children[0] as THREE.Mesh).geometry.getAttribute(
          'position',
        ) as THREE.BufferAttribute & {
          version: number;
        }
      ).version;
    const posVersion = version();
    for (let i = 0; i < 5; i++) land.update(frame());
    expect(land.builds).toBe(1);
    expect(version()).toBe(posVersion);
    land.dispose();
  });

  it('look-and-feel AC-29: a changed setting re-syncs without a new map', () => {
    const { game } = makeGame(7);
    const hm = game.site.map.hm;
    const surface = Float32Array.from(hm.surface);
    const land = new OuterLand(game.site.map);
    land.update(frame());
    const cfg = cloneConfig(DEFAULT_CONFIG);
    cfg.look.outerRadius = 200;
    land.update(frame({ cfg }));
    expect(land.builds).toBe(2);
    expect(hm.surface).toEqual(surface);
    land.dispose();
  });
});

describe('the land beyond the map: views', () => {
  it('draws the woods in one instanced mesh for each kind, without shadows', () => {
    const clumps = outerClumps(7, look.outerWoods, look.outerWoodsFrom, look.outerRadius);
    const woods = new OuterWoods(clumps, look.outerTreeScale);
    const kinds = new Set(clumps.map((c) => c.kind));
    expect(woods.meshes).toHaveLength(kinds.size);
    for (const m of woods.meshes) {
      expect(m.castShadow).toBe(false);
      expect(m.count).toBe(clumps.filter((c) => c.kind === m.userData.kind).length * CLUMP_TREES);
      expect(treeShape(m.userData.kind, 0).getAttribute('position').count).toBeGreaterThan(0);
    }
    woods.dispose();
  });

  it('draws each painted layer as one card', () => {
    const hills = new OuterHills(7);
    hills.update(frame());
    expect(hills.group.children).toHaveLength(look.outerLayers);
    hills.dispose();
  });
});

describe('the canals beyond the map', () => {
  it('look-and-feel AC-35: carries the canals on as painted water', () => {
    const { game, cfg } = makeGame(7);
    const map = game.site.map;
    const land = new OuterLand(map);
    land.update(frame({ cfg }));
    const water = land.group.children.flatMap((c) =>
      c instanceof THREE.Mesh && c.material instanceof THREE.MeshBasicMaterial ? [c] : [],
    );
    // Two strips: the feeder, which always holds water, and the outflow, which is dry until joined.
    expect(water).toHaveLength(2);
    const [feeder, outflow] = water as [THREE.Mesh, THREE.Mesh];
    expect(feeder.visible).toBe(true);
    expect(outflow.visible).toBe(false);
    // Each strip starts at the map's edge, where the map's own canal ends.
    const start = (w: THREE.Mesh) => ({
      x:
        (w.geometry.getAttribute('position').getX(0) +
          w.geometry.getAttribute('position').getX(1)) /
        2,
      z:
        (w.geometry.getAttribute('position').getZ(0) +
          w.geometry.getAttribute('position').getZ(1)) /
        2,
    });
    const f = start(feeder);
    expect(Math.hypot(f.x - map.feeder[0]!.x, f.z - map.feeder[0]!.z)).toBeLessThan(0.01);
    // Once joined, the outflow holds water too; the water is visual only.
    land.setJoined(true);
    expect(outflow.visible).toBe(true);
    land.dispose();
  });
});
