import * as THREE from 'three';
import { cloneConfig, DEFAULT_CONFIG } from '../core/config';
import { generateMap } from '../core/mapgen';
import { Site } from '../core/site';
import { createStoneBanks } from '../view/masonry';
import { ModelSides } from '../view/modelSides';
import { paintedLight } from '../view/sunlit';
import { SurveySheet } from '../view/surveySheet';
import { TerrainMesh } from '../view/terrainMesh';
import type { StudioCamera } from './stage';
import type { StudioScene } from './subjects';

/** Look from where the game's camera can be: orbiting `target` from `distance` away. */
const from = (
  id: string,
  title: string,
  target: [number, number, number],
  distance: number,
  polar: number,
  azimuth: number,
): StudioCamera => ({
  id,
  title,
  place: (camera) => {
    const [x, y, z] = target;
    const sp = Math.sin(polar);
    camera.position.set(
      x + distance * sp * Math.sin(azimuth),
      y + distance * Math.cos(polar),
      z + distance * sp * Math.cos(azimuth),
    );
    camera.lookAt(x, y, z);
  },
});

/** A real map on its sheet, as the model is meant to be seen. */
export function sheetScene(): StudioScene {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const site = new Site(generateMap(cfg.map.seed), cfg);
  const { map } = site;
  const terrain = new TerrainMesh(map.hm);
  const sheet = new SurveySheet(site, cfg);
  const sides = new ModelSides(site, cfg);
  const style = { halfWidth: cfg.canal.width / 2, level: map.H, depth: cfg.canal.depth };
  const group = new THREE.Group();
  group.add(
    terrain.mesh,
    createStoneBanks(map.feeder, style),
    createStoneBanks(map.outflow, style),
    sheet.group,
    sides.group,
  );
  const edge = map.hm.halfExtent;
  const end = map.feeder[0]!;
  const wood = sheet.sketch!.woods[0]![0]!;
  const hill = sheet.sketch!.hills[0]?.summit;
  return {
    group,
    views: [paintedLight, terrain, sheet, sides],
    focus: { center: new THREE.Vector3(0, 6, 0), radius: 90 },
    outdoors: 'own-land',
    cameras: [
      from('default', "The game's default view", [-20, 6, 0], 70, 1.0, 0.9),
      from('whole', 'The whole model, zoomed out', [0, 6, 0], 150, 0.75, 0.9),
      from('low', 'Orbiting low, outside an edge', [edge - 8, 6, 0], 45, 1.38, Math.PI / 2),
      from('canal', 'A canal leaving the map', [end.x, 6, end.z], 22, 0.9, 0.5),
      from('woods', 'Woods on the sheet', [wood.x, 0, wood.z], 30, 0.5, 0),
      ...(hill ? [from('hill', 'A hachured hill', [hill.x, 0, hill.z], 45, 0.4, 0)] : []),
    ],
  };
}
