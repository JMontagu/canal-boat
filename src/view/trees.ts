import * as THREE from 'three';
import type { Config } from '../core/config';
import type { Site } from '../core/site';
import { treeParams, treeStage } from '../core/nature';
import type { Frame, View } from './view';

const LEAF = new THREE.Color('#5f8c46');
const LEAF_DARK = new THREE.Color('#46703a');
const TRUNK = new THREE.Color('#5a4330');
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
/** Drawn state of a standing tree the survey has marked: hidden, as it shows on paper instead. */
const MARKED = 3;
const UNMARKED: ReadonlySet<number> = new Set();

/**
 * Every tree on the map, drawn with three instanced meshes (trunk, crown, top), so a whole forest
 * costs a handful of draw calls. A tree that is being cleared shakes under the axe, falls away
 * from the canal, lies a moment and fades. One that is gone is shrunk to nothing, and grows back
 * if the canal is undone. A standing tree the survey line would fell is hidden, as `TreeDrawings`
 * draws it on paper instead, and comes back when the line moves away.
 */
export class TreeField implements View {
  readonly group = new THREE.Group();
  readonly trunks: THREE.InstancedMesh;
  readonly crowns: THREE.InstancedMesh;
  readonly tops: THREE.InstancedMesh;
  private readonly base: THREE.Vector3[] = [];
  private readonly local: Array<[THREE.Matrix4, THREE.Matrix4, THREE.Matrix4]> = [];
  private readonly applied: Uint8Array;
  private readonly tmp = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly axis = new THREE.Vector3();

  constructor(
    private readonly site: Site,
    private readonly marked: () => ReadonlySet<number> = () => UNMARKED,
  ) {
    const trees = site.map.trees;
    const n = trees.length;
    const trunkGeo = new THREE.CylinderGeometry(0.1, 0.16, 1.2, 6);
    trunkGeo.translate(0, 0.6, 0);
    const ball = new THREE.IcosahedronGeometry(1, 0);
    const solid = (): THREE.MeshStandardMaterial =>
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true });
    this.trunks = new THREE.InstancedMesh(trunkGeo, solid(), n);
    this.crowns = new THREE.InstancedMesh(ball, solid(), n);
    this.tops = new THREE.InstancedMesh(ball.clone(), solid(), n);
    const pos = new THREE.Vector3();
    const rot = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    trees.forEach((t, i) => {
      const p = treeParams(t.seed);
      const s = p.scale;
      const y = site.hm.groundAt(t.x, t.z);
      this.base.push(new THREE.Vector3(t.x, y, t.z));
      const trunk = new THREE.Matrix4().makeScale(s, s, s);
      rot.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.spin);
      pos.set(0, 2.0 * s, 0);
      scale.set(p.crown * s, p.crown * 0.85 * s, p.crown * s);
      const crown = new THREE.Matrix4().compose(pos, rot, scale);
      pos.set(p.topDx * s, 2.9 * s, p.topDz * s);
      scale.setScalar(p.top * s);
      const top = new THREE.Matrix4().compose(pos, new THREE.Quaternion(), scale);
      this.local.push([trunk, crown, top]);
      this.trunks.setColorAt(i, TRUNK);
      this.crowns.setColorAt(i, p.dark ? LEAF_DARK : LEAF);
      this.tops.setColorAt(i, p.dark ? LEAF : LEAF_DARK);
    });
    this.applied = new Uint8Array(n).fill(255);
    for (const m of [this.trunks, this.crowns, this.tops]) {
      m.castShadow = true;
      m.frustumCulled = false;
      m.count = n;
      this.group.add(m);
    }
    this.draw(0, site.nature.settings);
  }

  /** The matrix of one part of one tree, standing, tilted by `q`, and scaled by `k` about its foot. */
  private place(
    i: number,
    part: number,
    q: THREE.Quaternion | null,
    k: number,
    sink: number,
  ): THREE.Matrix4 {
    const b = this.base[i] as THREE.Vector3;
    const l = (this.local[i] as [THREE.Matrix4, THREE.Matrix4, THREE.Matrix4])[
      part
    ] as THREE.Matrix4;
    const out = new THREE.Matrix4().makeTranslation(b.x, b.y - sink, b.z);
    if (q) out.multiply(this.tmp.makeRotationFromQuaternion(q));
    if (k !== 1) out.multiply(this.tmp.makeScale(k, k, k));
    return out.multiply(l);
  }

  private write(i: number, matrices: THREE.Matrix4[]): void {
    this.trunks.setMatrixAt(i, matrices[0] as THREE.Matrix4);
    this.crowns.setMatrixAt(i, matrices[1] as THREE.Matrix4);
    this.tops.setMatrixAt(i, matrices[2] as THREE.Matrix4);
  }

  update({ gameTime, cfg }: Frame): void {
    this.draw(gameTime, cfg.nature);
  }

  private draw(time: number, nature: Config['nature']): void {
    const site = this.site;
    let changed = false;
    const marked = this.marked();
    for (let i = 0; i < this.base.length; i++) {
      const raw = site.nature.treeState[i] as number;
      const state = raw === 0 && marked.has(i) ? MARKED : raw;
      if (state === this.applied[i] && state !== 1) continue;
      changed = true;
      if (state === 0) {
        this.write(i, [
          this.place(i, 0, null, 1, 0),
          this.place(i, 1, null, 1, 0),
          this.place(i, 2, null, 1, 0),
        ]);
      } else if (state === 2 || state === MARKED) {
        this.write(i, [ZERO, ZERO, ZERO]);
      } else {
        const s = treeStage(
          time - (site.nature.treeT0[i] as number),
          Math.max(0.1, nature.chopTime),
        );
        if (s.stage === 'gone') {
          this.write(i, [ZERO, ZERO, ZERO]);
        } else {
          const [fx, fz] = site.nature.treeFall[i] as [number, number];
          // Tilting toward the fall direction is a turn about the horizontal axis at right angles.
          this.axis.set(fz, 0, -fx).normalize();
          const angle = s.shake * 0.05 * Math.sin(time * 52 + i) + s.fall * (Math.PI / 2 - 0.03);
          this.q.setFromAxisAngle(this.axis, angle);
          const k = 1 - s.fade;
          const sink = s.fade * 0.4;
          this.write(i, [
            this.place(i, 0, this.q, k, sink),
            this.place(i, 1, this.q, k, sink),
            this.place(i, 2, this.q, k, sink),
          ]);
        }
      }
      this.applied[i] = state;
    }
    if (changed) {
      for (const m of [this.trunks, this.crowns, this.tops]) m.instanceMatrix.needsUpdate = true;
    }
    if (this.trunks.instanceColor) {
      for (const m of [this.trunks, this.crowns, this.tops]) {
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    }
  }

  /** How many trees are standing, not being cleared and not gone. */
  get standing(): number {
    return this.site.nature.standingTrees;
  }

  dispose(): void {
    for (const m of [this.trunks, this.crowns, this.tops]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.group.removeFromParent();
  }
}
