import * as THREE from 'three';
import type { Heightmap, Pt } from '../core/heightmap';
import { INK } from './surveyGuide';
import type { Frame, View } from './view';

/** What shows of the trail: how much of it is drawn, towards the end, and how strongly. */
export interface InkTrailLook {
  end: Pt;
  /** The way the canal points at its end. */
  heading: Pt;
  drawn: number;
  /** From 0 to 1. */
  shown: number;
}

const STEPS = 64;
/** Half the stroke's width, and how strong its ink is at most. */
const HALF = 0.14;
const OPACITY = 0.72;
const LIFT = 0.16;

/** The pen's slight waver, and the way the stroke swells from where the nib first touches. */
const waver = (s: number): number => 0.05 * Math.sin(s * 1.3 + 0.6) + 0.025 * Math.sin(s * 3.7);
const swell = (u: number): number => Math.min(1, 0.15 + u * 3.2);

/**
 * The one stroke of survey ink that the glint leaves on the ground ahead of the canal's end, so
 * that the canal is seen to be drawn (opening AC-17). It is only a look: nothing is surveyed.
 */
export class InkTrail implements View {
  readonly label = 'ink trail';
  readonly mesh: THREE.Mesh;
  private readonly geo = new THREE.BufferGeometry();
  private readonly mat = new THREE.MeshBasicMaterial({
    color: INK.valid,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  private laid = '';

  constructor(
    private readonly hm: Heightmap,
    private readonly look: () => InkTrailLook | null,
  ) {
    const index: number[] = [];
    for (let i = 0; i < STEPS; i++) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    this.geo.setIndex(index);
    this.geo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array((STEPS + 1) * 6), 3),
    );
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
  }

  update({ cfg }: Frame): void {
    const look = this.look();
    const length = cfg.opening.inkLength;
    this.mesh.visible = look !== null && length > 0 && look.drawn > 0 && look.shown > 0;
    if (!look || !this.mesh.visible) return;
    this.lay(look, length);
    this.geo.setDrawRange(0, Math.ceil(Math.min(1, look.drawn) * STEPS) * 6);
    this.mat.opacity = OPACITY * look.shown;
  }

  /** Lay the whole stroke along the ground, from its far end in to the canal's. */
  private lay({ end, heading }: InkTrailLook, length: number): void {
    const key = [end.x, end.z, heading.x, heading.z, length].join();
    if (key === this.laid) return;
    this.laid = key;
    const at = this.geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i <= STEPS; i++) {
      const u = i / STEPS;
      const s = length * (1 - u);
      for (const [k, side] of [-1, 1].entries()) {
        const d = waver(s) * Math.min(1, s) + side * HALF * swell(u);
        const x = end.x + heading.x * s - heading.z * d;
        const z = end.z + heading.z * s + heading.x * d;
        at.setXYZ(i * 2 + k, x, this.hm.surfaceAt(x, z) + LIFT, z);
      }
    }
    at.needsUpdate = true;
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
    this.mesh.removeFromParent();
  }
}
