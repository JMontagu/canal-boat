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

/** The trees that share one mesh. */
interface Stand {
  mesh: THREE.InstancedMesh;
  /** The map's index of each tree. */
  own: readonly number[];
  /** How each is drawn, and its shade, in the order of `own`. */
  matrices: Float32Array;
  colors: Float32Array;
  /** How far a tree one unit high reaches from its foot, standing or falling. */
  reach: number;
  /** Which of them are on screen, as last given to the mesh. */
  shown: Uint8Array;
  /** How many are, which come first in the mesh. */
  count: number;
  /** True when a tree has changed since the mesh was last given them. */
  changed: boolean;
}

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
 *
 * Given what the camera sees (`Frame.sight`), only the trees on screen are drawn: they come first
 * in each mesh. Every tree still casts its shadow, as one off screen may shade what is on it.
 */
export class TreeField implements View {
  readonly group = new THREE.Group();
  /** One mesh for each shape in use. */
  readonly meshes: THREE.InstancedMesh[] = [];
  private readonly stands: Stand[] = [];
  /** Each tree's stand, and its place in it. */
  private readonly slots: Array<{ stand: Stand; at: number }> = [];
  private readonly base: THREE.Vector3[] = [];
  private readonly heights: number[] = [];
  /** Each tree's own size and turn, about its foot. */
  private readonly local: THREE.Matrix4[] = [];
  private readonly applied: Uint8Array;
  private readonly tmp = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly axis = new THREE.Vector3();
  private readonly sphere = new THREE.Sphere();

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
        geometry.computeBoundingSphere();
        const bounds = geometry.boundingSphere as THREE.Sphere;
        const stand: Stand = {
          mesh,
          own,
          matrices: new Float32Array(own.length * 16),
          colors: new Float32Array(own.length * 3),
          reach: bounds.center.length() + bounds.radius,
          shown: new Uint8Array(own.length).fill(1),
          count: own.length,
          changed: true,
        };
        mesh.onBeforeShadow = () => {
          geometry.setDrawRange(0, geometry.userData.shadowCount as number);
          mesh.count = own.length;
        };
        mesh.onAfterShadow = () => {
          geometry.setDrawRange(0, Infinity);
          mesh.count = stand.count;
        };
        mesh.userData.castRevision = 0;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        own.forEach((i, at) => {
          this.slots[i] = { stand, at };
          const p = treeParams((trees[i] as TreeSpec).seed);
          color.setScalar((p.dark ? 0.86 : 1.02) + 0.06 * p.topDx).toArray(stand.colors, at * 3);
        });
        mesh.instanceColor = new THREE.InstancedBufferAttribute(stand.colors.slice(), 3);
        this.stands.push(stand);
        this.meshes.push(mesh);
        this.group.add(mesh);
      }
    }
    for (const t of trees) {
      const h = treeHeight(t.seed);
      this.heights.push(h);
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
    for (const s of this.stands) this.arrange(s, undefined);
  }

  /** How tree `i` is drawn now, from a shape one unit high: its place, tilt and size. */
  matrixOf(i: number, out = new THREE.Matrix4()): THREE.Matrix4 {
    const { stand, at } = this.slots[i] as (typeof this.slots)[number];
    return out.fromArray(stand.matrices, at * 16);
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
    const { stand, at } = this.slots[i] as (typeof this.slots)[number];
    matrix.toArray(stand.matrices, at * 16);
    stand.changed = true;
    stand.mesh.userData.castRevision++;
  }

  update({ gameTime, cfg, sight }: Frame): void {
    applyTreeColors(cfg.look);
    this.draw(gameTime, cfg.nature);
    for (const s of this.stands) this.arrange(s, sight);
  }

  /** Give a stand's mesh its trees, those on screen first, if either has changed. */
  private arrange(stand: Stand, sight: Frame['sight']): void {
    const { mesh, own, matrices, colors, shown } = stand;
    let moved = false;
    own.forEach((i, at) => {
      let on = 1;
      if (sight) {
        this.sphere.center.copy(this.base[i] as THREE.Vector3);
        this.sphere.radius = stand.reach * (this.heights[i] as number);
        on = sight.intersectsSphere(this.sphere) ? 1 : 0;
      }
      if (shown[at] === on) return;
      shown[at] = on;
      moved = true;
    });
    if (!moved && !stand.changed) return;
    stand.changed = false;
    const matrixOut = mesh.instanceMatrix.array;
    const colorOut = (mesh.instanceColor as THREE.InstancedBufferAttribute).array;
    let k = 0;
    for (const pass of [1, 0]) {
      for (let at = 0; at < own.length; at++) {
        if (shown[at] !== pass) continue;
        for (let j = 0; j < 16; j++) matrixOut[k * 16 + j] = matrices[at * 16 + j] as number;
        for (let j = 0; j < 3; j++) colorOut[k * 3 + j] = colors[at * 3 + j] as number;
        k++;
      }
      if (pass === 1) stand.count = mesh.count = k;
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (moved) (mesh.instanceColor as THREE.InstancedBufferAttribute).needsUpdate = true;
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
