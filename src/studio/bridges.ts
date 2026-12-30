import * as THREE from 'three';
import { bridgeShape, laneAt, SPLAY, type BridgeShape } from '../core/bridgeShape';
import { cloneConfig, DEFAULT_CONFIG, type Config } from '../core/config';
import {
  cuttingReach,
  heapAt,
  rampSlopes,
  shapeGround,
  type Heap,
  type PoundShape,
} from '../core/earthworks';
import type { Heightmap, Pt } from '../core/heightmap';
import { standingElevation } from '../view/bridgeInk';
import { createBridgeModel, type BridgeMaterial } from '../view/bridgeModel';
import { GrassField } from '../view/grass';
import { Hachures } from '../view/hachures';
import { BoatModel, BOAT_SINK } from '../view/structures';
import { INK } from '../view/surveyGuide';
import { TerrainMesh } from '../view/terrainMesh';
import { flatSite } from './flatSite';
import { ease, fullWater, MEADOW } from './land';
import { land, swell, view } from './earth';
import type { StudioScene } from './subjects';

/** A straight canal right across the country, the way +x, with the towpath on its -z side. */
export const LINE: Pt[] = Array.from({ length: 129 }, (_, i) => ({ x: -32 + i * 0.5, z: 0 }));
export const DIR: Pt = { x: 1, z: 0 };

/** Ramps are this much wider than the path either side, at their top. */
const VERGE = 0.4;

interface Site3 {
  x: number;
  shape: BridgeShape;
  material: BridgeMaterial;
  /** How far built, as `BridgeModel.pose` takes it. */
  built: number;
}

/** The shape of a bridge at `x`: its ends on the land, farther out over a cutting. */
function shapeAt(hm: Heightmap, x: number, s: PoundShape): BridgeShape {
  const i = LINE.findIndex((p) => p.x >= x);
  const crown = bridgeShape(DEFAULT_CONFIG.bridge, DEFAULT_CONFIG.towpath).crown;
  const half = DEFAULT_CONFIG.bridge.length / 2;
  const cut = cuttingReach(hm, LINE, i, s);
  // The canal's left is the offside, its right the towpath's side.
  const reach: [number, number] = [
    Math.max(half, cut.left + VERGE + crown),
    Math.max(half, cut.right + VERGE - crown),
  ];
  const heightAt = (u: number): number => hm.groundAt(x, -u) - s.level;
  const ground: [number, number] = [heightAt(crown - reach[0]), heightAt(crown + reach[1])];
  return bridgeShape(DEFAULT_CONFIG.bridge, DEFAULT_CONFIG.towpath, { reach, land: ground });
}

/** The earth ramps of a bridge: from each end of the masonry down until they meet the land. */
function ramps(hm: Heightmap, b: Site3, s: PoundShape, path: Config['path']): Heap[][] {
  const rampHalf = path.width / 2 + VERGE;
  const mouth = b.shape.width / 2 + SPLAY;
  return ([-1, 1] as const).map((k) => {
    const end = b.shape.ends[k < 0 ? 0 : 1];
    const out: Heap[] = [];
    for (let d = end.reach - 0.5; d < end.reach + 14; d += 0.25) {
      const u = b.shape.crown + k * d;
      const top = s.level + laneAt(b.shape, u);
      if (top <= hm.groundAt(b.x, -u)) break;
      const half = mouth + (rampHalf - mouth) * ease(0, 1.6, d - end.reach);
      // Just under the lane, so the earth never shows through it at the masonry's end.
      out.push({ x: b.x, z: -u, top: top - 0.05, half });
    }
    return out;
  });
}

/** Heap the ramps on to the shaped ground, only past the masonry's ends, over the cut there. */
function heap(hm: Heightmap, b: Site3, lines: Heap[][], s: PoundShape): void {
  lines.forEach((line, k) => {
    const side = k === 0 ? -1 : 1;
    const end = b.shape.ends[k] as BridgeShape['ends'][number];
    for (let iz = 0; iz < hm.n; iz++) {
      for (let ix = 0; ix < hm.n; ix++) {
        const x = hm.worldOf(ix);
        const u = -hm.worldOf(iz);
        if (side * (u - b.shape.crown) < end.reach - 0.55) continue;
        const idx = hm.index(ix, iz);
        for (const h of line) {
          const y = heapAt(Math.hypot(x - h.x, -u - h.z), h.top, h.half, s.canal);
          if (y > (hm.surface[idx] as number)) hm.surface[idx] = y;
        }
      }
    }
  });
}

/** The path as it crosses at `x`, over the bridge and away either side. */
const pathAt = (x: number): Pt[] =>
  Array.from({ length: 97 }, (_, i) => {
    const z = -24 + i * 0.5;
    return { x: x + 0.01 * Math.max(0, Math.abs(z) - 12) ** 2, z };
  });

/** Country with a canal and towpath dug across it, and these bridges over it. */
export function country(
  rise: (x: number, z: number) => number,
  at: ReadonlyArray<{ x: number; material: BridgeMaterial; built?: number }>,
  /** No water yet, as while the masons are at work. */
  dry = false,
) {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const s: PoundShape = { level: MEADOW, canal: cfg.canal, towpath: cfg.towpath };
  const site = flatSite({}, cfg, land(rise));
  const { hm } = site;
  const bridges: Site3[] = at.map((b) => ({
    ...b,
    built: b.built ?? 1,
    shape: shapeAt(hm, b.x, s),
  }));
  // Ramps are worked out from the land as it was, before the canal is cut into it.
  const lines = bridges.map((b) => ramps(hm, b, s, cfg.path));
  shapeGround(hm, LINE, [], s);
  bridges.forEach((b, i) => {
    if (b.built >= 1) heap(hm, b, lines[i] as Heap[][], s);
  });
  const terrain = new TerrainMesh(hm);
  terrain.setPath(
    bridges.map((b) => ({ points: pathAt(b.x), strength: 1 })),
    cfg.path.width,
  );
  const water = fullWater(LINE, MEADOW + 0.02);
  const grass = new GrassField(site, cfg);
  const group = new THREE.Group();
  group.add(terrain.mesh, grass.group);
  if (!dry) group.add(water.mesh);
  return { cfg, s, hm, site, bridges, lines, group, views: [terrain, water.view, grass] };
}

export function addBridges(group: THREE.Group, cfg: Config, bridges: readonly Site3[]): void {
  for (const b of bridges) {
    const model = createBridgeModel(b.shape, cfg, b.material);
    model.pose(b.built);
    model.group.position.set(b.x, MEADOW, 0);
    model.group.rotation.y = Math.atan2(DIR.x, DIR.z);
    group.add(model.group);
  }
}

const boat = (x: number): THREE.Group => {
  const model = new BoatModel();
  model.place({ x, z: 0 }, MEADOW + 0.02 - BOAT_SINK, DIR, 0);
  return model.group;
};

/** Low ground at the left, level in the middle, a rise at the right. */
const varied = (x: number, z: number): number =>
  swell(x, -26, -15, 5) * (-1.05 - 0.012 * z) + swell(x, 15, 26, 5) * (1.25 - 0.02 * z);

/** Bridges of one material on an embankment, on level land and in a cutting. */
export function bridgeScene(material: BridgeMaterial): StudioScene {
  const c = country(varied, [
    { x: -20, material },
    { x: 0, material },
    { x: 20, material },
  ]);
  addBridges(c.group, c.cfg, c.bridges);
  c.group.add(boat(2.2));
  return {
    group: c.group,
    views: c.views,
    focus: { center: new THREE.Vector3(0, MEADOW, 0), radius: 18 },
    outdoors: 'own-land',
    cameras: [
      view('level', 'On level land', [0, 1, 0], [11, 5.5, 10]),
      view('under', 'Towpath under it', [0, 1.1, -0.9], [8.5, 2, -1]),
      view('face', 'Square on to the arch', [0, 1.3, -0.5], [15, 2.6, 0]),
      view('embankment', 'On an embankment', [-20, 0.8, 0], [-8, 5, 11]),
      view('cutting', 'In a cutting', [20, 1.2, 0], [30, 7, 9]),
      view('above', 'From above', [0, 1, 0], [3, 19, 3]),
      view('game-default', 'In game: default view (70 units)', [0, 0, 0], [36, 40, 45]),
      view('game-closest', 'In game: closest zoom (8 units)', [0, 1.2, 0], [4.8, 5, 5]),
    ],
  };
}

/** The three beats of the building, side by side. */
export function bridgeBeatsScene(): StudioScene {
  const c = country(
    () => 0,
    [
      { x: -14, material: 'brick', built: 0.31 },
      { x: 0, material: 'brick', built: 0.6 },
      { x: 14, material: 'brick', built: 1 },
    ],
    true,
  );
  addBridges(c.group, c.cfg, c.bridges);
  return {
    group: c.group,
    views: c.views,
    focus: { center: new THREE.Vector3(0, MEADOW, 0), radius: 18 },
    outdoors: 'own-land',
    cameras: [
      view('all', 'Frame up, arch closing, finished', [0, 0.5, 0], [9, 17, 26]),
      view('frame', '1: abutments and timber frame', [-14, 1, 0], [-5, 4, 7]),
      view('frame-face', '1: the frame, along the canal', [-14, 1.2, -0.4], [-5.5, 2.2, 0.2]),
      view('arch', '2: the ring closing', [0, 1.2, -0.4], [8.5, 2.6, 1]),
      view('hump', '3: finished', [14, 1, 0], [23, 4, 7]),
    ],
  };
}

/** The survey's paper bridges, brick and stone, with their ramps to come. */
export function bridgePaperScene(): StudioScene {
  const c = country(
    () => 0,
    [
      { x: -8, material: 'brick', built: 0 },
      { x: 8, material: 'stone', built: 0 },
    ],
  );
  const slopes = c.lines.flatMap((l) => l.flatMap((r) => rampSlopes(c.hm, r, LINE, c.s)));
  const hachures = new Hachures(c.hm, INK.valid);
  hachures.update(slopes);
  const group = new THREE.Group();
  const terrain = new TerrainMesh(c.hm);
  terrain.setPath(
    c.bridges.map((b) => ({ points: pathAt(b.x), strength: 1 })),
    c.cfg.path.width,
  );
  group.add(terrain.mesh, hachures.mesh);
  for (const b of c.bridges) {
    const paper = standingElevation(b.shape, b.material, { ink: INK.valid, paper: INK.parchment });
    paper.position.set(b.x, MEADOW + 0.05, 0);
    // The inked face looks back along the canal, to where the line comes from.
    paper.rotation.y = -Math.PI / 2;
    group.add(paper);
  }
  return {
    group,
    views: [terrain],
    focus: { center: new THREE.Vector3(0, MEADOW, 0), radius: 14 },
    outdoors: 'own-land',
    cameras: [
      view('brick', 'Brick, on its inked face', [-8, 1.2, -0.5], [-18, 3.4, -0.5]),
      view('stone', 'Stone, on its inked face', [8, 1.2, -0.5], [-2, 3.4, -0.5]),
      view('fold', 'The wings folded forward', [-8, 1, -0.5], [-14, 8, 6]),
      view('back', 'From behind', [-8, 1.2, -0.5], [1, 4, 5]),
      view('game-default', 'In game: default view (70 units)', [0, 0, 0], [36, 40, 45]),
      view('game-closest', 'In game: closest zoom (8 units)', [-8, 1, -0.5], [-13.5, 5.5, 2.5]),
    ],
  };
}
