import * as THREE from 'three';
import { cloneConfig, DEFAULT_CONFIG } from '../core/config';
import { outerClumps } from '../core/outerLand';
import { OuterHills } from '../view/outerHills';
import { OuterWoods } from '../view/outerWoods';
import type { StudioCamera } from './stage';
import type { StudioScene } from './subjects';

/** The map's seed for the studio's country, so the sheet is the same every time. */
const SEED = 7;

/**
 * The land beyond the map: woods on the open meadow, and the painted hills behind them. The
 * meadow is a flat stand-in for the ground grid, which is built in a later stage. The cameras
 * stand at the map's east edge, where the land starts, and look out over it.
 */
export function outerScene(): StudioScene {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const { look } = cfg;
  const clumps = outerClumps(SEED, look.outerWoods, look.outerWoodsFrom, look.outerRadius);
  const woods = new OuterWoods(clumps, look.outerTreeScale);
  const hills = new OuterHills(SEED);
  const meadow = new THREE.Mesh(
    new THREE.CircleGeometry(look.outerHorizon, 96),
    new THREE.MeshLambertMaterial({ color: look.grassLow }),
  );
  meadow.rotation.x = -Math.PI / 2;
  const group = new THREE.Group();
  group.add(meadow, woods.group, hills.group);
  return {
    group,
    views: [woods, hills],
    focus: { center: new THREE.Vector3(0, 0, 0), radius: look.outerHorizon },
    outdoors: 'own-land',
    cameras: OUTER_CAMERAS,
  };
}

/** Where the studio stands to see the land beyond the map: at the east edge, and above. */
const OUTER_CAMERAS: readonly StudioCamera[] = [
  {
    id: 'edge-eye',
    title: "From the map's east edge, eye level",
    place(camera) {
      camera.position.set(66, 2, 0);
      camera.lookAt(300, 8, 0);
    },
  },
  {
    id: 'edge-turned',
    title: "From the map's north-east corner, turned",
    place(camera) {
      camera.position.set(50, 2, -50);
      camera.lookAt(190, 10, -210);
    },
  },
  {
    id: 'high-edge',
    title: "From high above the map's east edge, looking out",
    place(camera) {
      camera.position.set(70, 45, 0);
      camera.lookAt(260, 0, 0);
    },
  },
];
