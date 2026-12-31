import * as THREE from 'three';
import { cloneConfig, DEFAULT_CONFIG } from '../core/config';
import { ContourFade } from '../core/contourFade';
import { Game } from '../core/game';
import { generateMap } from '../core/mapgen';
import { CameraRig } from '../view/cameraRig';
import { World } from '../view/world';
import { measureParts, partsText, PartTimer } from './parts';
import { VIEW_NAMES } from './views';

/** The shape of an iPhone held upright. */
const ASPECT = 402 / 664;

/**
 * Time the parts of one view with nothing drawn: the game's own code alone, so that it runs in Node,
 * where the engine can be told to run it as a phone does. `qa/benchProfile.ts` runs it.
 */
export async function profileView(name: string, frames: number): Promise<string> {
  const view = VIEW_NAMES.find((v) => v === name);
  if (!view) throw new Error(`bench: no view ${name}; there are ${VIEW_NAMES.join(', ')}`);
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const { treeDensity, flowerDensity } = cfg.nature;
  const map = generateMap(cfg.map.seed, undefined, { treeDensity, flowerDensity, path: cfg.path });
  const game = new Game(map, cfg);
  const scene = new THREE.Scene();
  const world = new World(scene, game, cfg);
  const rig = new CameraRig(game.site.hm, cfg, ASPECT);
  const fade = new ContourFade();
  const sight = new THREE.Frustum();
  const seen = new THREE.Matrix4();
  let time = 0;
  const frame = (dt: number): void => {
    time += dt;
    if (dt > 0) game.update(dt);
    rig.track(game.focus);
    rig.update(dt);
    const { camera } = rig;
    camera.updateMatrixWorld();
    seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    sight.setFromProjectionMatrix(seen);
    world.update(dt, time, fade.update(dt, cfg.contours), camera.position, sight);
    scene.updateMatrixWorld();
  };
  const timer = new PartTimer();
  timer.watch([{ name: 'game', on: game, key: 'update' }, ...world.parts]);
  frame(0);
  const nothing = (): void => {};
  const stage = { game, rig, cfg, fade, frame };
  return partsText(await measureParts(stage, view, frames, timer, nothing, async () => {}));
}
