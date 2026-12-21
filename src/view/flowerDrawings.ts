import * as THREE from 'three';
import { FLOWER_COLORS, flowerParams } from '../core/nature';
import type { Site } from '../core/site';
import { FLOWER_DRAWING, flowerDrawingTexture } from './inkTextures';
import type { PaperSubject } from './paperCutouts';

/**
 * Wildflowers on paper (nature AC-11): an ink drawing of a flower with a pale wash of its own
 * colour, at the flower's true size: as tall as its stem and bloom, as wide as its bloom, facing
 * the way it does. One drawing per colour in `FLOWER_COLORS`.
 */
export function flowerPaper(site: Site): PaperSubject {
  const rot = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const placements = site.map.flowers.map((f) => {
    const p = flowerParams(f.seed);
    const across = (p.size * p.bloomR) / FLOWER_DRAWING.bloomR;
    rot.setFromAxisAngle(up, p.angle);
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(f.x, site.hm.groundAt(f.x, f.z), f.z),
      rot,
      new THREE.Vector3(across, p.size, across),
    );
    return { matrix, variant: f.color };
  });
  return {
    kind: 'flowers',
    card: FLOWER_DRAWING,
    variants: FLOWER_COLORS.length,
    texture: (variant, colours) =>
      flowerDrawingTexture(FLOWER_COLORS[variant] ?? '#ffffff', colours),
    placements,
  };
}
