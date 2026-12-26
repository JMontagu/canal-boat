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
export class RetainingWalls implements View {
  readonly mesh: THREE.Mesh;
  private signature = '';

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
    this.mesh.geometry.dispose();
    this.mesh.geometry = holdingWallGeometry(standing);
    this.mesh.userData.segments = standing.reduce((n, r) => n + r.length - 1, 0);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.removeFromParent();
  }
}
