import * as THREE from 'three';
import type { Heightmap, Pt } from '../core/heightmap';
import { sealImprintTexture } from './inkTextures';
import type { Frame, View } from './view';

/** Grid cells across the sheet, so that it lies over the ground. */
const CELLS = 12;
const LIE = 0.12;
/** Seconds it takes to go: short, so that none of it is left lying over the cut. */
const GOING = 0.15;
/** Ground under it that has moved this far has been dug into, or heaped on. */
const BROKEN = 0.04;

/**
 * The print the seal leaves in the dirt at the end of an approved line (survey AC-36). It stays
 * until the crew's digging cuts into it, or until the line is no more.
 */
export class SealImprint implements View {
  readonly label = 'seal imprint';
  readonly mesh: THREE.Mesh;
  private readonly mat: THREE.MeshBasicMaterial;
  private at: Pt | null = null;
  private strength = 0;
  private size = 0;
  /** The ground's height at each corner of the sheet when the print was made. */
  private heights: number[] = [];
  /** The digging has cut into it. */
  private broken = false;

  constructor(
    private readonly hm: Heightmap,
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
    if (p && (p !== this.at || cfg.survey.sealSize !== this.size)) this.lay(p, cfg.survey.sealSize);
    else if (p && !this.broken) this.broken = this.cut();
    if (p && !this.broken) this.strength = 1;
    else if (dt > 0) this.strength = Math.max(0, this.strength - dt / GOING);
    this.mat.opacity = this.strength;
    this.mesh.visible = this.strength > 0;
  }

  private lay(at: Pt, size: number): void {
    this.at = at;
    this.size = size;
    this.broken = false;
    const pos = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const uv = this.mesh.geometry.getAttribute('uv');
    this.heights = [];
    for (let i = 0; i < pos.count; i++) {
      const x = at.x + (uv.getX(i) - 0.5) * size * 1.12;
      const z = at.z - (uv.getY(i) - 0.5) * size * 1.12;
      const y = this.hm.surfaceAt(x, z);
      this.heights.push(y);
      pos.setXYZ(i, x, y + LIE, z);
    }
    pos.needsUpdate = true;
  }

  /** Has the ground moved anywhere under the print? */
  private cut(): boolean {
    const pos = this.mesh.geometry.getAttribute('position');
    return this.heights.some(
      (y, i) => Math.abs(this.hm.surfaceAt(pos.getX(i), pos.getZ(i)) - y) > BROKEN,
    );
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
    this.mesh.removeFromParent();
  }
}
