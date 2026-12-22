import * as THREE from 'three';
import type { Config } from '../core/config';
import type { Site } from '../core/site';
import { treeParams, treeStage, type TreeSpec } from '../core/nature';
import { treeKinds, type TreeKind } from '../core/treeKinds';
import { MARKED, markedState } from './paperCutouts';
import { applyTreeColors, treeMaterial } from './treeMaterial';
import { treeShape } from './treeShapes';
import type { Frame, View } from './view';

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const UNMARKED: ReadonlySet<number> = new Set();
const KINDS: readonly TreeKind[] = ['oak', 'poplar', 'willow'];
/** Different shapes of each kind, so neighbours do not look like copies. */
const VARIANTS = 3;

/** The height of a tree from its seed, the same whatever its kind. */
export function treeHeight(seed: number): number {
  const p = treeParams(seed);
  return (2.9 + p.top) * p.scale;
}

/**
 * Every tree on the map, drawn with one instanced mesh for each shape of each kind, so a whole
 * forest costs a handful of draw calls. A tree that is being cleared shakes under the axe, falls
 * away from the canal, lies a moment and fades. One that is gone is shrunk to nothing, and grows
 * back if the canal is undone. A standing tree the survey line would fell is hidden, as
 * `PaperCutouts` draws it on paper instead, and comes back when the line moves away.
 */
export class TreeField implements View {
  readonly group = new THREE.Group();
  /** One mesh for each shape in use. */
  readonly meshes: THREE.InstancedMesh[] = [];
  /** Where each tree is drawn: its mesh, and its place in it. */
  private readonly slots: Array<{ mesh: THREE.InstancedMesh; at: number }> = [];
  private readonly base: THREE.Vector3[] = [];
  /** Each tree's own size and turn, about its foot. */
  private readonly local: THREE.Matrix4[] = [];
  private readonly applied: Uint8Array;
  private readonly tmp = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly axis = new THREE.Vector3();

  constructor(
    private readonly site: Site,
    private readonly marked: () => ReadonlySet<number> = () => UNMARKED,
    /** Each tree's kind. The studio picks its own. */
    readonly kinds: readonly TreeKind[] = treeKinds(site.hm, site.map.trees, site.map.seed),
  ) {
    const trees = site.map.trees;
    const shapeOf = trees.map((t, i) => `${kinds[i]}-${t.seed % VARIANTS}`);
    const color = new THREE.Color();
    for (const kind of KINDS) {
      const material = treeMaterial(kind);
      for (let v = 0; v < VARIANTS; v++) {
        const own = trees.flatMap((_, i) => (shapeOf[i] === `${kind}-${v}` ? [i] : []));
        if (own.length === 0) continue;
        const mesh = new THREE.InstancedMesh(treeShape(kind, v), material, own.length);
        mesh.castShadow = true;
        // Half of the leaves cast much the same shadow as all of them, for much less drawing.
        const { geometry } = mesh;
        mesh.onBeforeShadow = () =>
          geometry.setDrawRange(0, geometry.userData.shadowCount as number);
        mesh.onAfterShadow = () => geometry.setDrawRange(0, Infinity);
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        own.forEach((i, at) => {
          this.slots[i] = { mesh, at };
          const p = treeParams((trees[i] as TreeSpec).seed);
          mesh.setColorAt(at, color.setScalar((p.dark ? 0.86 : 1.02) + 0.06 * p.topDx));
        });
        this.meshes.push(mesh);
        this.group.add(mesh);
      }
    }
    for (const t of trees) {
      const h = treeHeight(t.seed);
      this.base.push(new THREE.Vector3(t.x, site.hm.groundAt(t.x, t.z), t.z));
      // `spin` runs to 3, about half a turn: double it for the whole way round.
      this.local.push(
        new THREE.Matrix4()
          .makeRotationY(treeParams(t.seed).spin * 2.1)
          .scale(new THREE.Vector3(h, h, h)),
      );
    }
    this.applied = new Uint8Array(trees.length).fill(255);
    this.draw(0, site.nature.settings);
  }

  /** How tree `i` is drawn now, from a shape one unit high: its place, tilt and size. */
  matrixOf(i: number, out = new THREE.Matrix4()): THREE.Matrix4 {
    const { mesh, at } = this.slots[i] as (typeof this.slots)[number];
    mesh.getMatrixAt(at, out);
    return out;
  }

  /** Tree `i` tilted by `q` and scaled by `k` about its foot, `sink` into the ground. */
  private place(i: number, q: THREE.Quaternion | null, k: number, sink: number): THREE.Matrix4 {
    const b = this.base[i] as THREE.Vector3;
    const out = new THREE.Matrix4().makeTranslation(b.x, b.y - sink, b.z);
    if (q) out.multiply(this.tmp.makeRotationFromQuaternion(q));
    if (k !== 1) out.multiply(this.tmp.makeScale(k, k, k));
    return out.multiply(this.local[i] as THREE.Matrix4);
  }

  private write(i: number, matrix: THREE.Matrix4): void {
    const { mesh, at } = this.slots[i] as (typeof this.slots)[number];
    mesh.setMatrixAt(at, matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }

  update({ gameTime, cfg }: Frame): void {
    applyTreeColors(cfg.look);
    this.draw(gameTime, cfg.nature);
  }

  private draw(time: number, nature: Config['nature']): void {
    const site = this.site;
    const marked = this.marked();
    for (let i = 0; i < this.base.length; i++) {
      const state = markedState(site.nature.treeState[i] as number, i, marked);
      if (state === this.applied[i] && state !== 1) continue;
      this.applied[i] = state;
      if (state === 0) {
        this.write(i, this.place(i, null, 1, 0));
        continue;
      }
      if (state === 2 || state === MARKED) {
        this.write(i, ZERO);
        continue;
      }
      const s = treeStage(time - (site.nature.treeT0[i] as number), Math.max(0.1, nature.chopTime));
      if (s.stage === 'gone') {
        this.write(i, ZERO);
        continue;
      }
      const [fx, fz] = site.nature.treeFall[i] as [number, number];
      // Tilting toward the fall direction is a turn about the horizontal axis at right angles.
      this.axis.set(fz, 0, -fx).normalize();
      const angle = s.shake * 0.05 * Math.sin(time * 52 + i) + s.fall * (Math.PI / 2 - 0.03);
      this.q.setFromAxisAngle(this.axis, angle);
      this.write(i, this.place(i, this.q, 1 - s.fade, s.fade * 0.4));
    }
  }

  /** How many trees are standing, not being cleared and not gone. */
  get standing(): number {
    return this.site.nature.standingTrees;
  }

  dispose(): void {
    for (const m of this.meshes) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.group.removeFromParent();
  }
}
