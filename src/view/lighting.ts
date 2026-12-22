import * as THREE from 'three';
import type { Config } from '../core/config';

/** The way to the sun, a unit vector, from the look settings. */
export function sunDirection(look: Config['look'], out = new THREE.Vector3()): THREE.Vector3 {
  const az = (look.sunAzimuth * Math.PI) / 180;
  const el = (look.sunElevation * Math.PI) / 180;
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
}

/**
 * The game's daylight: a sky-and-ground fill and a warm sun casting soft shadows. The game and the
 * look-dev studio both light with it, so an entity looks the same in both.
 */
export class Daylight {
  readonly hemi = new THREE.HemisphereLight('#a9b7d2', '#8f7c55', 1.7);
  readonly sun = new THREE.DirectionalLight('#ffedc8', 2.7);

  /** `reach`: how far from the origin the sun's shadows must cover. */
  constructor(reach = 80) {
    const { sun } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -reach;
    sun.shadow.camera.right = reach;
    sun.shadow.camera.top = reach;
    sun.shadow.camera.bottom = -reach;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 320;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.25;
  }

  /** The lights, to add to a scene. */
  get objects(): THREE.Object3D[] {
    return [this.hemi, this.sun, this.sun.target];
  }

  /** Place the sun, soften its shadows and tint the shade as the look settings say. */
  apply(look: Config['look']): void {
    this.hemi.color.set(look.shadowTint);
    sunDirection(look, this.sun.position).multiplyScalar(160);
    this.sun.target.position.set(0, 5, 0);
    this.sun.shadow.radius = look.shadowSoftness;
  }
}
