import * as THREE from 'three';
import type { Config } from '../core/config';
import { softAt } from './brushwork';

/** The way the clouds drift, a unit vector: across the land, a little toward the south. */
const DRIFT = { x: 0.86, z: 0.51 };
/** The soft noise a cloud starts and is thickest at. */
const EDGE = { from: 0.5, to: 0.66 };
/** Patches across one tile of the soft noise. */
const PER_TILE = 4;

/**
 * Broad, soft patches of cloud shade drifting over the land, all one way at one pace. It is only a
 * look: it dims the sun on whatever is under it, and nothing in the game reads it.
 */
export class CloudShade {
  readonly uniforms = {
    uCloudShade: { value: 0 },
    /** The width of one tile of patches, in units. */
    uCloudTile: { value: 160 },
    uCloudOffset: { value: new THREE.Vector2(20, 30) },
  };

  /** Drift on for `dt` seconds, at the settings as they are now. */
  update(dt: number, look: Config['look']): void {
    const u = this.uniforms;
    u.uCloudShade.value = look.cloudShade;
    u.uCloudTile.value = Math.max(1, look.cloudSize) * PER_TILE;
    // The pattern is read upwind of each point, so the patches move downwind.
    u.uCloudOffset.value.x -= DRIFT.x * look.cloudSpeed * dt;
    u.uCloudOffset.value.y -= DRIFT.z * look.cloudSpeed * dt;
  }

  /** How much of the sun the clouds take at a point, from 0 to `look.cloudShade`: the shader's sum. */
  at(x: number, z: number): number {
    const { uCloudShade, uCloudTile, uCloudOffset } = this.uniforms;
    const n = softAt(
      (x + uCloudOffset.value.x) / uCloudTile.value,
      (z + uCloudOffset.value.y) / uCloudTile.value,
    );
    const t = Math.min(1, Math.max(0, (n - EDGE.from) / (EDGE.to - EDGE.from)));
    return uCloudShade.value * t * t * (3 - 2 * t);
  }
}

/** The one sky's clouds, over everything drawn. */
export const cloudShade = new CloudShade();

/** `sunThrough(xz)`: the share of the sun that gets through the clouds. Needs `BRUSH_GLSL`. */
export const CLOUD_GLSL = /* glsl */ `
uniform float uCloudShade;
uniform float uCloudTile;
uniform vec2 uCloudOffset;
float sunThrough(vec2 xz) {
  float cloud = softNoise((xz + uCloudOffset) / uCloudTile);
  return 1.0 - uCloudShade * smoothstep(${EDGE.from.toFixed(3)}, ${EDGE.to.toFixed(3)}, cloud);
}
`;
