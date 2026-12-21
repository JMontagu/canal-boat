import * as THREE from 'three';
import type { Felled } from '../core/clearingPreview';
import { treeParams } from '../core/nature';
import type { Site } from '../core/site';
import { TREE_DRAWING, treeDrawingTexture } from './inkTextures';
import { INK } from './surveyGuide';
import type { View } from './view';

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
/** How much darker the second card of each paper tree is, so the crossing shows. */
const SECOND_CARD = 0.84;

/** Two cards crossed at right angles, `TREE_DRAWING` in size, standing on their foot. */
function crossedCards(): THREE.BufferGeometry {
  const { width, height } = TREE_DRAWING;
  const a = new THREE.PlaneGeometry(width, height);
  a.translate(0, height / 2, 0);
  const b = a.clone();
  b.rotateY(Math.PI / 2);
  const shade = (g: THREE.BufferGeometry, v: number): void => {
    const n = g.getAttribute('position').count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n * 3).fill(v), 3));
  };
  shade(a, 1);
  shade(b, SECOND_CARD);
  const out = new THREE.BufferGeometry();
  const merge = (name: string, size: number): void => {
    const pa = a.getAttribute(name).array as Float32Array;
    const pb = b.getAttribute(name).array as Float32Array;
    const m = new Float32Array(pa.length + pb.length);
    m.set(pa);
    m.set(pb, pa.length);
    out.setAttribute(name, new THREE.BufferAttribute(m, size));
  };
  merge('position', 3);
  merge('uv', 2);
  merge('color', 3);
  const ia = Array.from(a.getIndex()?.array ?? []);
  const off = a.getAttribute('position').count;
  const ib = Array.from(b.getIndex()?.array ?? []).map((i) => i + off);
  out.setIndex([...ia, ...ib]);
  a.dispose();
  b.dispose();
  return out;
}

/**
 * The trees a survey line would fell, drawn as a 1700s surveyor would draw them (nature AC-9,
 * AC-10): an ink elevation on parchment, cut out and stood where the tree is, at its size, as
 * two crossed cards so it reads from any side. Light and dark trees are hatched differently.
 * The 3D tree is hidden meanwhile (`TreeField`), and comes back when the line moves away.
 */
export class TreeDrawings implements View {
  readonly group = new THREE.Group();
  /** One mesh for light trees, one for dark, each with an instance for every tree. */
  readonly meshes: [THREE.InstancedMesh, THREE.InstancedMesh];
  private readonly placed: THREE.Matrix4[] = [];
  private readonly dark: boolean[] = [];
  private revision = -1;
  private shown = 0;

  constructor(
    site: Site,
    private readonly felled: () => Felled,
  ) {
    const trees = site.map.trees;
    const geo = crossedCards();
    const colours = {
      ink: `#${INK.valid.getHexString()}`,
      paper: `#${INK.parchment.getHexString()}`,
    };
    const mesh = (dark: boolean): THREE.InstancedMesh => {
      const map = treeDrawingTexture(dark, colours);
      const mat = new THREE.MeshBasicMaterial({
        map,
        color: map ? '#ffffff' : INK.parchment,
        vertexColors: true,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
      });
      const m = new THREE.InstancedMesh(geo, mat, trees.length);
      m.frustumCulled = false;
      m.count = trees.length;
      for (let i = 0; i < trees.length; i++) m.setMatrixAt(i, ZERO);
      return m;
    };
    this.meshes = [mesh(false), mesh(true)];
    const rot = new THREE.Quaternion();
    trees.forEach((t) => {
      const p = treeParams(t.seed);
      const s = p.scale;
      // As wide as the 3D tree's crown, with the paper's margin; its height is the drawing's.
      const across = ((p.crown + 0.2) * 2 * s) / TREE_DRAWING.width;
      rot.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.spin);
      this.placed.push(
        new THREE.Matrix4().compose(
          new THREE.Vector3(t.x, site.hm.groundAt(t.x, t.z), t.z),
          rot,
          new THREE.Vector3(across, s, across),
        ),
      );
      this.dark.push(p.dark);
    });
    this.group.add(...this.meshes);
  }

  /** How many trees are drawn on paper. */
  get count(): number {
    return this.shown;
  }

  update(): void {
    const f = this.felled();
    if (f.revision === this.revision) return;
    this.revision = f.revision;
    const [light, dark] = this.meshes;
    for (let i = 0; i < this.placed.length; i++) {
      const on = f.trees.has(i);
      const m = this.placed[i] as THREE.Matrix4;
      light.setMatrixAt(i, on && !this.dark[i] ? m : ZERO);
      dark.setMatrixAt(i, on && this.dark[i] ? m : ZERO);
    }
    this.shown = f.trees.size;
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.meshes[0].geometry.dispose();
    for (const m of this.meshes) {
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.map?.dispose();
      mat.dispose();
    }
    this.group.removeFromParent();
  }
}
