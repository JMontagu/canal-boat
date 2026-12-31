import * as THREE from 'three';
import type { Game } from '../core/game';
import type { WallPost } from '../core/retaining';
import { holdingWallGeometry } from './masonry';
import { getMaterials } from './materials';
import type { Frame, View } from './view';

const ease = (t: number): number => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

/**
 * The holding walls: small stone walls where a slope of the canal's earthworks would run into
 * something that must stay. Each part rises from its foot to the coping when its turn comes, so
 * the walls build up along the canal behind the crew.
 */
const numbers = ({ earth, outer, foot, top }: WallPost): number[] => [
  earth.x,
  earth.z,
  outer.x,
  outer.z,
  foot,
  top,
];

export class RetainingWalls implements View {
  readonly mesh: THREE.Mesh;
  private signature = '';
  /** What the wall was last made of: the numbers of each run's posts, a NaN before each run. */
  private shape: number[] | null = null;

  constructor(private readonly game: Game) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), getMaterials().bank);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  update({ cfg }: Frame): void {
    const { time, phase, site } = this.game;
    const sig = `${site.revision}:${phase === 'building' ? Math.floor(time * 30) : 'still'}`;
    if (sig === this.signature) return;
    this.signature = sig;
    const rise = Math.max(0.05, cfg.canal.wallRise);
    // What has risen so far: a run breaks where the masons have not come yet.
    const runs: WallPost[][] = [];
    for (const run of site.walls.runs) {
      let up: WallPost[] = [];
      runs.push(up);
      for (const p of run) {
        const g = ease((time - site.walls.startOf(p.i)) / rise);
        if (g > 0.001) up.push({ ...p, top: p.foot + (p.top - p.foot) * g });
        else runs.push((up = []));
      }
    }
    const standing = runs.filter((r) => r.length > 1);
    // Every spadeful changes the site, but few change what stands.
    const shape = standing.flatMap((r) => [NaN, ...r.flatMap(numbers)]);
    if (shape.length === this.shape?.length && shape.every((v, i) => Object.is(v, this.shape?.[i])))
      return;
    this.shape = shape;
    this.mesh.geometry.dispose();
    this.mesh.geometry = holdingWallGeometry(standing);
    this.mesh.userData.segments = standing.reduce((n, r) => n + r.length - 1, 0);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.removeFromParent();
  }
}
