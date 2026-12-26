import * as THREE from 'three';
import { cloneConfig, DEFAULT_CONFIG } from '../core/config';
import { shapeGround } from '../core/earthworks';
import { Heightmap, type Pt } from '../core/heightmap';
import { mulberry32 } from '../core/noise';
import type { Site } from '../core/site';
import type { TreeKind } from '../core/treeKinds';
import { FlowerField } from '../view/flowers';
import { GrassField } from '../view/grass';
import { PileField } from '../view/structures';
import { TerrainMesh } from '../view/terrainMesh';
import { TreeField } from '../view/trees';
import type { View } from '../view/view';
import { applyWater, createWaterMaterial } from '../view/waterMesh';
import { flatSite } from './flatSite';
import type { StudioCamera } from './stage';
import type { StudioScene } from './subjects';

/** The studio's piece of country, 64 units square, at the game's grid spacing. */
export const N = 129;
export const SPACING = 0.5;
/** The height of its low meadow, as on the game's valley floors. */
export const MEADOW = 3.3;

export const ease = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Flat meadow, rising at the back to a hill with one side too steep for grass. */
function country(): Heightmap {
  const h = new Float32Array(N * N);
  const hm = new Heightmap(N, SPACING);
  for (let iz = 0; iz < N; iz++) {
    for (let ix = 0; ix < N; ix++) {
      const x = hm.worldOf(ix);
      const z = hm.worldOf(iz);
      const steep = ease(2, 12, x);
      const from = 1 - 2 * steep;
      h[hm.index(ix, iz)] = MEADOW + 8 * ease(-from, 18 - from - 10 * steep, -z - 3);
    }
  }
  return new Heightmap(N, SPACING, h);
}

/** The line of the canal across the meadow, from left to right, with a slow bend. */
export const canalLine: Pt[] = Array.from({ length: 129 }, (_, i) => {
  const x = -32 + i * 0.5;
  return { x, z: 4 + 1.5 * Math.sin(x * 0.12) };
});

/** The country with the canal dug across it: its terrain and grass, and the site they read. */
export function dugCountry(): {
  site: Site;
  terrain: TerrainMesh;
  views: View[];
  group: THREE.Group;
} {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const site = flatSite({}, cfg, country());
  for (const p of canalLine) site.path.push(p);
  shapeGround(site.hm, canalLine, [], { level: MEADOW, canal: cfg.canal });
  const terrain = new TerrainMesh(site.hm);
  const grass = new GrassField(site, cfg);
  const group = new THREE.Group();
  group.add(terrain.mesh, grass.group);
  return { site, terrain, views: [terrain, grass], group };
}

/** Everything the ground can be, on one piece of country. */
export function groundScene(): StudioScene {
  const { site, terrain, views, group } = dugCountry();
  for (let x = -14; x <= 14; x += 4)
    site.piles.push({ x, z: x % 8 === 2 ? 10.2 : -1.2, radius: 1.1, height: 0.55 });
  const piles = new PileField(site);
  // The heaps slump in as they appear; show them settled.
  piles.update({ dt: 0, time: 0, gameTime: 0, cfg: DEFAULT_CONFIG, contourAlpha: 0 });
  const line = (z: number): Pt[] =>
    Array.from({ length: 65 }, (_, i) => ({ x: i - 32, z: z + Math.sin(i * 0.25) }));
  terrain.setPath(
    [
      { points: line(13.5), strength: 1 },
      { points: line(17.5), strength: DEFAULT_CONFIG.path.scarStrength },
    ],
    DEFAULT_CONFIG.path.width,
  );
  group.add(piles.mesh);
  return {
    group,
    views: [...views, { update: (f) => piles.update({ ...f, time: f.time + 1 }) }],
    focus: { center: new THREE.Vector3(0, MEADOW, 4), radius: 15 },
    outdoors: 'own-land',
  };
}

/** Look from just above the meadow, `up` above the horizon, turned `azimuth` from the sun. */
const skyward = (id: string, title: string, azimuth: number, up: number): StudioCamera => ({
  id,
  title,
  place: (camera) => {
    const a = ((DEFAULT_CONFIG.look.sunAzimuth + azimuth) * Math.PI) / 180;
    camera.position.set(0, MEADOW + 4, 14);
    camera.lookAt(Math.sin(a) * 10, MEADOW + 4 + up * 10, 14 + Math.cos(a) * 10);
  },
});

/** The sky over the country, all round. */
export function skyScene(): StudioScene {
  const { views, group } = dugCountry();
  return {
    group,
    views,
    focus: { center: new THREE.Vector3(0, MEADOW, 4), radius: 15 },
    outdoors: 'own-land',
    cameras: [
      skyward('sun', 'Toward the sun', 0, 0.3),
      skyward('bank', 'The grey bank', -125, 0.3),
      skyward('left', 'Away from the sun', 180, 0.3),
      skyward('right', 'To the right of the sun', -60, 0.3),
      skyward('horizon', 'Where the haze meets the sky', 60, 0.02),
    ],
  };
}

/** Look at the scene's focus from `distance` away, `up` above it, turned `azimuth`. */
export const toward = (
  id: string,
  title: string,
  distance: number,
  up: number,
  azimuth: number,
): StudioCamera => ({
  id,
  title,
  place: (camera, { center }) => {
    camera.position.set(
      center.x + Math.sin(azimuth) * distance,
      center.y + up,
      center.z + Math.cos(azimuth) * distance,
    );
    camera.lookAt(center);
  },
});

/** All three kinds of tree on flat meadow: each kind twice at the front, a mixed stand behind. */
export function treesScene(): StudioScene {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const kinds: TreeKind[] = ['oak', 'poplar', 'willow', 'oak', 'poplar', 'willow'];
  const trees = kinds.map((_, i) => ({ x: (i - 2.5) * 4.6, z: 4, seed: 24 + i * 16 }));
  const stand = mulberry32(9);
  for (let i = 0; i < 16; i++) {
    kinds.push((['oak', 'oak', 'willow', 'poplar'] as const)[i % 4] as TreeKind);
    trees.push({
      x: -14 + (i % 8) * 4 + stand() * 2,
      z: -7 - Math.floor(i / 8) * 5 - stand() * 2,
      seed: 300 + i * 37,
    });
  }
  const flat = new Heightmap(N, SPACING, new Float32Array(N * N).fill(MEADOW));
  const site = flatSite({ trees }, cfg, flat);
  const terrain = new TerrainMesh(site.hm);
  const field = new TreeField(site, undefined, kinds);
  const grass = new GrassField(site, cfg);
  const group = new THREE.Group();
  group.add(terrain.mesh, field.group, grass.group);
  return {
    group,
    views: [terrain, field, grass],
    focus: { center: new THREE.Vector3(0, MEADOW + 2, 2), radius: 13 },
    outdoors: 'own-land',
  };
}

/** Patches of every wildflower in the grass, with the tufts it stands among. */
export function flowersScene(): StudioScene {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const rand = mulberry32(4);
  const flowers = Array.from({ length: 90 }, (_, i) => {
    const patch = i % 6;
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * 1.3;
    return {
      x: ((patch % 3) - 1) * 3 + Math.cos(a) * r,
      z: (patch < 3 ? -1.4 : 1.4) + Math.sin(a) * r,
      seed: 101 + i * 7,
      color: rand() < 0.6 ? patch : Math.floor(rand() * 6),
      patch,
    };
  });
  const flat = new Heightmap(N, SPACING, new Float32Array(N * N).fill(MEADOW));
  const site = flatSite({ flowers }, cfg, flat);
  const terrain = new TerrainMesh(site.hm);
  const field = new FlowerField(site);
  const grass = new GrassField(site, cfg);
  const group = new THREE.Group();
  group.add(terrain.mesh, field.group, grass.group);
  return {
    group,
    views: [terrain, field, grass],
    focus: { center: new THREE.Vector3(0, MEADOW + 0.2, 0), radius: 4.5 },
    outdoors: 'own-land',
  };
}

/** Water brim full at height `y` along a canal line, and the view that colours it. */
export function fullWater(line: readonly Pt[], y: number): { mesh: THREE.Mesh; view: View } {
  const { width, depth, bankRun } = DEFAULT_CONFIG.canal;
  const half = width / 2 + depth * bankRun * 0.95;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)] as Pt;
    const b = line[Math.min(line.length - 1, i + 1)] as Pt;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const nx = (-(b.z - a.z) / len) * half;
    const nz = ((b.x - a.x) / len) * half;
    pos.push(p.x + nx, y, p.z + nz, p.x - nx, y, p.z - nz);
    uv.push(0, i * SPACING, 1, i * SPACING);
    const o = i * 2;
    if (i > 0) index.push(o - 2, o, o - 1, o - 1, o, o + 1);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute(
    'aDepth',
    new THREE.Float32BufferAttribute(new Array<number>(pos.length / 3).fill(depth), 1),
  );
  geo.setIndex(index);
  const material = createWaterMaterial();
  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = 2;
  return { mesh, view: { update: ({ cfg, time }) => applyWater(material, cfg.look, time) } };
}

/** The dug canal, brim full. */
export function waterScene(): StudioScene {
  const { views, group } = dugCountry();
  const water = fullWater(canalLine, MEADOW - 0.3);
  group.add(water.mesh);
  return {
    group,
    views: [...views, water.view],
    focus: { center: new THREE.Vector3(0, MEADOW, 4), radius: 13 },
    outdoors: 'own-land',
    cameras: [
      toward('along', 'Along the canal, low', 22, 4, -Math.PI / 2),
      toward('across', 'Across it, low', 16, 4, 0.3),
      toward('down', 'Looking down into it', 0.5, 16, 0),
      toward('game-default', 'In game: default view (70 units)', 59, 38, 0.9),
      toward('game-closest', 'In game: closest zoom (8 units)', 6.7, 4.3, 0.9),
    ],
  };
}
