import * as THREE from 'three';
import { bridgeMaterial } from '../core/bridgeShape';
import type { Config } from '../core/config';
import type { Game } from '../core/game';
import { placedBridge } from './pathBridges';

/**
 * Get ready, while the loading screen is still up, what the game would otherwise stop to make the
 * first time it is seen: the pictures of brick and stone for the bridges, and the graphics chip's
 * programs for everything in the scene. Nothing is drawn, and the scene is left as it was.
 */
export function warmUp(
  renderer: Pick<THREE.WebGLRenderer, 'compile' | 'initTexture'>,
  scene: THREE.Scene,
  camera: THREE.Camera,
  game: Game,
  cfg: Config,
): void {
  const { map, footpath } = game.site;
  // Only a map with a village path has bridges.
  const bridge =
    footpath.points.length > 1
      ? placedBridge(
          {
            i: 0,
            at: map.lock.pos,
            dir: map.lock.dir,
            halfSpan: cfg.bridge.length / 2,
            width: cfg.bridge.width,
            level: map.H,
            t0: 0,
          },
          cfg,
          bridgeMaterial(map.seed, cfg.bridge.brickShare),
        )
      : null;
  if (bridge) scene.add(bridge.group);
  renderer.compile(scene, camera);
  for (const t of texturesIn(scene)) renderer.initTexture(t);
  bridge?.group.removeFromParent();
  bridge?.dispose();
}

/** Every picture used by the materials in `root`, seen or hidden, that is ready to be sent. */
export function texturesIn(root: THREE.Object3D): Set<THREE.Texture> {
  const out = new Set<THREE.Texture>();
  root.traverse((o) => {
    const { material } = o as Partial<THREE.Mesh>;
    for (const m of [material ?? []].flat())
      for (const v of Object.values(m)) if (v instanceof THREE.Texture && v.image) out.add(v);
  });
  return out;
}
