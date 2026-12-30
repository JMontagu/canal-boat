import * as THREE from 'three';
import type { Slope } from '../core/earthworks';
import type { Heightmap, Pt } from '../core/heightmap';

/** Above the survey's wash, with its other ink. */
const LIFT = 0.16;
/** Half the width of a stroke where the nib is pressed, at the top of a slope, and at its foot. */
const NIB_TOP = 0.055;
const NIB_FOOT = 0.012;
/** Every other stroke stops this share of the way down, as an engraver would thin them. */
const SHORT = 0.6;
/** A stroke is drawn in this many pieces, so it lies on the land. */
const PIECES = 4;

/**
 * Hachures: short ink strokes down each slope of the earthworks a survey line would need, heavy at
 * the top and fine at the foot, as old surveyors drew them. A canal's lie on the land as it is,
 * out from an embankment and in toward a cutting; a ramp's hang from the paper path on it.
 */
export class Hachures {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.MeshBasicMaterial;
  private slopes: readonly Slope[] | null = null;

  constructor(
    private readonly hm: Heightmap,
    ink: THREE.Color,
  ) {
    this.material = new THREE.MeshBasicMaterial({
      color: ink,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide,
      // It shows one side at a time or adds up in any order, so it need not be drawn twice.
      forceSinglePass: true,
    });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }

  /** Draw these slopes, one stroke each, in this ink. The same list again draws nothing afresh. */
  update(slopes: readonly Slope[], ink?: THREE.Color): void {
    if (ink) this.material.color.copy(ink);
    if (slopes === this.slopes) return;
    this.slopes = slopes;
    const pos: number[] = [];
    slopes.forEach((s, i) => this.stroke(pos, s, i));
    this.mesh.geometry.dispose();
    this.mesh.geometry = new THREE.BufferGeometry().setAttribute(
      'position',
      new THREE.Float32BufferAttribute(pos, 3),
    );
  }

  private stroke(pos: number[], s: Slope, i: number): void {
    const dx = s.foot.x - s.top.x;
    const dz = s.foot.z - s.top.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) return;
    // Each stroke's length and place waver a little, so they look drawn by hand. Slopes come in
    // pairs, one each side of the line, so the short strokes go by pair.
    const waver = Math.sin(i * 12.9898) * 0.5;
    const reach = (Math.floor(i / 2) % 2 === 0 ? 1 : SHORT) * (1 - 0.08 * Math.abs(waver));
    const side = { x: -dz / len, z: dx / len };
    const lean = waver * 0.08;
    const at = (t: number): { p: Pt; y: number; w: number } => {
      const p = {
        x: s.top.x + dx * t * reach + side.x * lean * t,
        z: s.top.z + dz * t * reach + side.z * lean * t,
      };
      const y =
        s.kind === 'ramp' ? s.topY + (s.footY - s.topY) * t * reach : this.hm.surfaceAt(p.x, p.z);
      return { p, y: y + LIFT, w: NIB_TOP + (NIB_FOOT - NIB_TOP) * t };
    };
    for (let k = 0; k < PIECES; k++) {
      const a = at(k / PIECES);
      const b = at((k + 1) / PIECES);
      const c = (e: typeof a, sign: number): number[] => [
        e.p.x + side.x * e.w * sign,
        e.y,
        e.p.z + side.z * e.w * sign,
      ];
      pos.push(...c(a, -1), ...c(a, 1), ...c(b, -1), ...c(a, 1), ...c(b, 1), ...c(b, -1));
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.mesh.removeFromParent();
  }
}
