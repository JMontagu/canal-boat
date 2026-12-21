import * as THREE from 'three';
import type { ClearableKind } from '../core/clearables';
import type { Felled } from '../core/clearingPreview';
import { INK } from './surveyGuide';
import type { View } from './view';

/** How much darker the second card of each cut-out is, so the crossing shows. */
const SECOND_CARD = 0.84;

/**
 * The drawn state of a standing item the survey has marked, for a 3D view: hidden, as
 * `PaperCutouts` draws it on paper instead. Past the core's 0 standing, 1 clearing, 2 gone.
 */
export const MARKED = 3;

/** An item's state for a 3D view to draw: its core state, or `MARKED` if standing and marked. */
export function markedState(raw: number, i: number, marked: ReadonlySet<number>): number {
  return raw === 0 && marked.has(i) ? MARKED : raw;
}

/** Two cards crossed at right angles, `width` by `height`, standing on their foot. */
export function crossedCards(width: number, height: number): THREE.BufferGeometry {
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

/** The survey's ink and parchment, as CSS colours, for a paper drawing's texture. */
export interface PaperColours {
  ink: string;
  paper: string;
}

/**
 * One kind of thing the survey draws on paper when the line would clear it: how its drawing is
 * cut and where each item stands. A kind may have several drawings (`variants`), one texture
 * each, such as light and dark trees.
 */
export interface PaperSubject {
  kind: ClearableKind;
  /** The card's size before each item's matrix scales it. */
  card: { width: number; height: number };
  variants: number;
  texture(variant: number, colours: PaperColours): THREE.CanvasTexture | null;
  /** For each item, by index: where it stands, at its size, and which drawing it gets. */
  placements: ReadonlyArray<{ matrix: THREE.Matrix4; variant: number }>;
}

/**
 * The items of one kind that a survey line would clear, drawn as a 1700s surveyor would draw
 * them (nature AC-9, AC-11): an ink drawing on parchment, cut out and stood where the item is, as
 * two crossed cards so it reads from any side. The item's 3D model is hidden meanwhile (its view
 * draws `MARKED` as nothing), and comes back when the line moves away. Only marked items are
 * instanced, so a kind costs nothing to draw while none is marked.
 */
export class PaperCutouts implements View {
  readonly group = new THREE.Group();
  /** One mesh per drawing, with an instance for each marked item that has that drawing. */
  readonly meshes: THREE.InstancedMesh[];
  /** For each mesh, the item index of each instance drawn. */
  private readonly drawn: number[][];
  private revision = -1;

  constructor(
    private readonly subject: PaperSubject,
    private readonly felled: () => Felled,
  ) {
    const n = subject.placements.length;
    const geo = crossedCards(subject.card.width, subject.card.height);
    const colours = {
      ink: `#${INK.valid.getHexString()}`,
      paper: `#${INK.parchment.getHexString()}`,
    };
    this.meshes = Array.from({ length: subject.variants }, (_, v) => {
      const map = subject.texture(v, colours);
      const mat = new THREE.MeshBasicMaterial({
        map,
        color: map ? '#ffffff' : INK.parchment,
        vertexColors: true,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
      });
      const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
      m.frustumCulled = false;
      m.count = 0;
      m.visible = false;
      return m;
    });
    this.drawn = this.meshes.map(() => []);
    this.group.add(...this.meshes);
  }

  /** How many items are drawn on paper. */
  get count(): number {
    return this.drawn.reduce((a, d) => a + d.length, 0);
  }

  /** Where item `i` is drawn on paper, or null if it is not. */
  placed(i: number): { mesh: THREE.InstancedMesh; matrix: THREE.Matrix4 } | null {
    for (let v = 0; v < this.meshes.length; v++) {
      const slot = (this.drawn[v] as number[]).indexOf(i);
      if (slot < 0) continue;
      const mesh = this.meshes[v] as THREE.InstancedMesh;
      const matrix = new THREE.Matrix4();
      mesh.getMatrixAt(slot, matrix);
      return { mesh, matrix };
    }
    return null;
  }

  update(): void {
    const f = this.felled();
    if (f.revision === this.revision) return;
    this.revision = f.revision;
    for (const d of this.drawn) d.length = 0;
    const { placements } = this.subject;
    for (const i of f.marked[this.subject.kind]) {
      const p = placements[i];
      if (!p) continue;
      const d = this.drawn[p.variant];
      if (!d) continue;
      (this.meshes[p.variant] as THREE.InstancedMesh).setMatrixAt(d.length, p.matrix);
      d.push(i);
    }
    this.meshes.forEach((m, v) => {
      m.count = (this.drawn[v] as number[]).length;
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
    });
  }

  dispose(): void {
    this.meshes[0]?.geometry.dispose();
    for (const m of this.meshes) {
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.map?.dispose();
      mat.dispose();
    }
    this.group.removeFromParent();
  }
}
