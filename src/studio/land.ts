import * as THREE from 'three';
import { carveSample } from '../core/canal';
import { cloneConfig, DEFAULT_CONFIG } from '../core/config';
import { Heightmap, type Pt } from '../core/heightmap';
import type { Site } from '../core/site';
import { GrassField } from '../view/grass';
import { PileField } from '../view/structures';
import { TerrainMesh } from '../view/terrainMesh';
import type { View } from '../view/view';
import { flatSite } from './flatSite';
import type { StudioCamera } from './stage';
import type { StudioScene } from './subjects';

/** The studio's piece of country, 64 units square, at the game's grid spacing. */
const N = 129;
const SPACING = 0.5;
/** The height of its low meadow, as on the game's valley floors. */
export const MEADOW = 3.3;

const ease = (a: number, b: number, v: number): number => {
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
  for (const p of canalLine) {
    carveSample(site.hm, p, cfg.canal);
    site.path.push(p);
  }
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
