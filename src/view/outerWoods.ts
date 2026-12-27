import * as THREE from 'three';
import { treeParams } from '../core/nature';
import type { OuterClump } from '../core/outerLand';
import type { TreeKind } from '../core/treeKinds';
import { treeHeight } from './trees';
import { applyTreeColors, treeMaterial } from './treeMaterial';
import { treeShape } from './treeShapes';
import type { Frame, View } from './view';

const KINDS: readonly TreeKind[] = ['oak', 'poplar', 'willow'];
const UP = new THREE.Vector3(0, 1, 0);

/**
 * The woods beyond the map: each clump is three trees in one simple drawing, one shape per kind,
 * so the whole land of woods costs three draw calls. No shadows, and nothing moves.
 */
export class OuterWoods implements View {
  readonly group = new THREE.Group();
  /** One instanced mesh for each kind in use. */
  readonly meshes: THREE.InstancedMesh[] = [];

  /**
   * `ground` gives the height of the land under a point; flat at 0 if left out, as in the studio.
   * `treeScale` is how tall a tree stands, as a multiple of one on the map.
   */
  constructor(
    clumps: readonly OuterClump[],
    treeScale: number,
    ground: (x: number, z: number) => number = () => 0,
  ) {
    const color = new THREE.Color();
    const position = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const matrix = new THREE.Matrix4();
    for (const kind of KINDS) {
      const trees = clumps.filter((c) => c.kind === kind).flatMap((c) => c.trees);
      if (trees.length === 0) continue;
      const mesh = new THREE.InstancedMesh(treeShape(kind, 0), treeMaterial(kind), trees.length);
      mesh.userData.kind = kind;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      trees.forEach((t, i) => {
        const p = treeParams(t.seed);
        const h = treeHeight(t.seed) * treeScale;
        position.set(t.x, ground(t.x, t.z), t.z);
        quat.setFromAxisAngle(UP, p.spin * 2.1);
        scale.setScalar(h);
        mesh.setMatrixAt(i, matrix.compose(position, quat, scale));
        mesh.setColorAt(i, color.setScalar(p.dark ? 0.86 : 1.02));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.meshes.push(mesh);
      this.group.add(mesh);
    }
  }

  update({ cfg }: Frame): void {
    applyTreeColors(cfg.look);
  }

  dispose(): void {
    for (const m of this.meshes) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.group.removeFromParent();
  }
}
