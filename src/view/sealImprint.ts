import * as THREE from 'three';
import type { Heightmap, Pt } from '../core/heightmap';
import { sealImprintTexture } from './inkTextures';
import type { Frame, View } from './view';

/** Grid cells across the sheet, so that it lies over the ground. */
const CELLS = 12;
const LIE = 0.12;
/** Seconds it takes to go. */
const GOING = 0.4;

/**
 * The print the seal leaves in the dirt at the end of an approved line (survey AC-36). It stays
 * until the crew digs that far, or until the line is no more.
 */
export class SealImprint implements View {
  readonly label = 'seal imprint';
  readonly mesh: THREE.Mesh;
  private readonly mat: THREE.MeshBasicMaterial;
  private at: Pt | null = null;
  private strength = 0;
  private size = 0;

  constructor(
    private readonly site: { hm: Heightmap; path: { samples: readonly Pt[] } },
    /** Where the seal of the line now being worked was released on, or null. */
    private readonly stamped: () => Pt | null,
  ) {
    this.mat = new THREE.MeshBasicMaterial({
      map: sealImprintTexture(),
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1, CELLS, CELLS).rotateX(-Math.PI / 2),
      this.mat,
    );
    this.mesh.renderOrder = 4;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  update({ dt, cfg }: Frame): void {
    const p = this.stamped();
    const r = cfg.survey.sealSize / 2;
    const dug =
      p !== null && this.site.path.samples.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < r);
    if (p && !dug) {
      if (p !== this.at || cfg.survey.sealSize !== this.size) this.lay(p, cfg.survey.sealSize);
      this.strength = 1;
    } else if (dt > 0) this.strength = Math.max(0, this.strength - dt / GOING);
    this.mat.opacity = this.strength;
    this.mesh.visible = this.strength > 0;
  }

  private lay(at: Pt, size: number): void {
    this.at = at;
    this.size = size;
    const pos = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const uv = this.mesh.geometry.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
      const x = at.x + (uv.getX(i) - 0.5) * size * 1.12;
      const z = at.z - (uv.getY(i) - 0.5) * size * 1.12;
      pos.setXYZ(i, x, this.site.hm.surfaceAt(x, z) + LIE, z);
    }
    pos.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
    this.mesh.removeFromParent();
  }
}
