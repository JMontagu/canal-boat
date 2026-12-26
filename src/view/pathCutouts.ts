import * as THREE from 'three';
import { onDeck, type PathBridge } from '../core/footpath';
import type { Heightmap, Pt } from '../core/heightmap';
import type { PathSketch } from '../core/pathPreview';
import {
  bridgeElevationTexture,
  bridgePaperTexture,
  drawingHeight,
  ELEVATION_CREASES,
  GROUND_LINE,
} from './inkTextures';

/** Heights over the ground: the paper above the survey's wash, the ink just above the paper. */
const PAPER_LIFT = 0.18;
const INK_LIFT = 0.2;
/** How far each outer panel of a bridge drawing is folded back from the middle one. */
const FOLD = Math.PI / 6;
/** Columns in each of a bridge drawing's three panels. */
const PANEL_COLUMNS = 8;
/**
 * How bright each panel of a bridge drawing is, from left to right, so the folds show: the
 * outer panels, turned away, catch less light, and differently, as they face different ways.
 */
const PANEL_LIGHT = [0.8, 1, 0.9] as const;
/** How far the paper strip reaches beyond the path's edges, and the ink edges' half-width. */
const STRIP_MARGIN = 0.25;
const NIB = 0.04;
/** The pecked edges: a stroke every this many path points, as old plans draw an open path. */
const PECK = 2;

/** Colours the survey uses, passed in so the cut-outs match it. */
export interface CutoutInk {
  ink: THREE.Color;
  paper: THREE.Color;
}

/** Bridges with the same key share a drawing. */
const drawingKey = (b: PathBridge): string =>
  [b.halfSpan, b.ends?.left ?? 0, b.ends?.right ?? 0].map((v) => v.toFixed(2)).join();

/**
 * The survey's paper cut-outs of the village path works its line would need (village-path
 * AC-13): for each bridge, its elevation drawn in ink on a cut-out the width of the bridge, folded
 * and stood across the canal where it will stand; for each re-routed stretch of path, an inked
 * strip of paper laid along the new line, stopping at the bridge drawings. They follow the
 * survey's aim.
 */
export class PathCutouts {
  readonly group = new THREE.Group();
  private readonly paperMat: THREE.MeshBasicMaterial;
  private readonly inkMat: THREE.MeshBasicMaterial;
  private readonly stripMat: THREE.MeshBasicMaterial;
  private readonly stripInkMat: THREE.MeshBasicMaterial;
  /** The paper and the ink of each different bridge drawing in the sketch. */
  private readonly drawings = new Map<string, [THREE.MeshBasicMaterial, THREE.MeshBasicMaterial]>();
  private sketch: PathSketch | null = null;
  private pathWidth = -1;
  private readonly meshes: THREE.Mesh[] = [];
  private strips = 0;

  constructor(
    private readonly hm: Heightmap,
    colours: CutoutInk,
  ) {
    const mat = (color: THREE.Color, opacity: number): THREE.MeshBasicMaterial =>
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
    this.paperMat = mat(colours.paper, 0.9);
    this.inkMat = mat(colours.ink, 0.92);
    this.inkMat.side = THREE.FrontSide;
    // Standing up, the paper is solid, cut to its outline.
    this.paperMat.transparent = false;
    this.paperMat.opacity = 1;
    this.paperMat.alphaTest = 0.5;
    this.paperMat.depthWrite = true;
    this.paperMat.vertexColors = true;
    this.stripMat = mat(colours.paper, 0.85);
    this.stripInkMat = mat(colours.ink, 0.92);
    this.group.visible = false;
  }

  /** How many bridge drawings and path strips are laid out. */
  get counts(): { bridges: number; strips: number } {
    if (!this.group.visible) return { bridges: 0, strips: 0 };
    return { bridges: this.sketch?.bridges.length ?? 0, strips: this.strips };
  }

  /** Show `sketch`, or nothing when null. `pathWidth` is the worn track's width. */
  update(sketch: PathSketch | null, pathWidth: number): void {
    this.group.visible = sketch !== null;
    if (sketch === this.sketch && pathWidth === this.pathWidth) return;
    this.sketch = sketch;
    this.pathWidth = pathWidth;
    this.clear();
    if (!sketch) return;
    for (const b of sketch.bridges) this.addBridge(b);
    this.dropDrawings(new Set(sketch.bridges.map(drawingKey)));
    // Over a bridge, the bridge's drawing stands for the path.
    const offDeck = (p: Pt): boolean => !sketch.bridges.some((b) => onDeck(p, b));
    for (const s of sketch.stretches) {
      let run: Pt[] = [];
      for (const p of s) {
        if (offDeck(p)) run.push(p);
        else {
          this.addStretch(run, pathWidth);
          run = [];
        }
      }
      this.addStretch(run, pathWidth);
    }
  }

  dispose(): void {
    this.clear();
    this.dropDrawings(new Set());
    for (const m of [this.paperMat, this.inkMat, this.stripMat, this.stripInkMat]) m.dispose();
    this.group.removeFromParent();
  }

  private clear(): void {
    for (const m of this.meshes) {
      m.geometry.dispose();
      m.removeFromParent();
    }
    this.meshes.length = 0;
    this.strips = 0;
  }

  private add(geo: THREE.BufferGeometry, mat: THREE.Material, order: number): void {
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = order;
    m.frustumCulled = false;
    this.group.add(m);
    this.meshes.push(m);
  }

  /** The paper and ink that bridge `b` is drawn with, drawn afresh only for a new shape. */
  private drawingOf(b: PathBridge): [THREE.MeshBasicMaterial, THREE.MeshBasicMaterial] {
    const key = drawingKey(b);
    let mats = this.drawings.get(key);
    if (!mats) {
      const d = { span: b.halfSpan * 2, ends: b.ends };
      mats = [this.paperMat.clone(), this.inkMat.clone()];
      mats[0].map = bridgePaperTexture(d);
      mats[1].map = bridgeElevationTexture(d);
      this.drawings.set(key, mats);
    }
    return mats;
  }

  /** Let go of every bridge drawing but those in `used`. */
  private dropDrawings(used: ReadonlySet<string>): void {
    for (const [key, mats] of this.drawings) {
      if (used.has(key)) continue;
      for (const m of mats) {
        m.map?.dispose();
        m.dispose();
      }
      this.drawings.delete(key);
    }
  }

  /**
   * A bridge's drawing, cut out and folded twice into a zig-zag so it stands on its edge across the
   * canal where the bridge will stand. The middle panel, square across the canal, holds the arch;
   * the outer panels turn back either way, so it stands on its own and shows from every side.
   */
  private addBridge(b: PathBridge): void {
    const span = b.halfSpan * 2;
    const [paper, ink] = this.drawingOf(b);
    const height = drawingHeight({ span, ends: b.ends });
    // Over a cutting it stands where it will be built, its foot in the ground still to be dug.
    const highest = Math.max(b.ends?.left ?? 0, b.ends?.right ?? 0);
    const inCutting = highest > 0;
    const sunk = GROUND_LINE * Math.min(1, highest / 0.7);
    const deck = { x: -b.dir.z, z: b.dir.x };
    const c = Math.cos(FOLD);
    const sn = Math.sin(FOLD);
    // The outer panels' way out from each crease: turned the same way at both, so a Z from above.
    const out = { x: deck.x * c + b.dir.x * sn, z: deck.z * c + b.dir.z * sn };
    // The middle panel runs between the creases, square across the canal.
    const crease = span * ((ELEVATION_CREASES[1] - ELEVATION_CREASES[0]) / 2);
    /** Where the point `s` along the unfolded paper stands, from -span / 2 to span / 2. */
    const at = (s: number): Pt => {
      if (Math.abs(s) <= crease) return { x: b.at.x + deck.x * s, z: b.at.z + deck.z * s };
      const k = Math.sign(s);
      const r = s - k * crease;
      return {
        x: b.at.x + deck.x * k * crease + out.x * r,
        z: b.at.z + deck.z * k * crease + out.z * r,
      };
    };
    const pos: number[] = [];
    const uv: number[] = [];
    const colour: number[] = [];
    const index: number[] = [];
    // Three panels, each with its own vertices, so each can have its own light.
    const edges = [0, ...ELEVATION_CREASES, 1];
    for (let k = 0; k < 3; k++) {
      const u0 = edges[k] as number;
      const u1 = edges[k + 1] as number;
      const light = PANEL_LIGHT[k] as number;
      const first = pos.length / 3;
      for (let i = 0; i <= PANEL_COLUMNS; i++) {
        const u = u0 + ((u1 - u0) * i) / PANEL_COLUMNS;
        const p = at((u - 0.5) * span);
        // Stood a little into the ground, so no gap shows under it on a slope.
        const land = this.hm.surfaceAt(p.x, p.z);
        const stood = this.sketch?.ramps ? Math.max(land, b.level) : land;
        const y = (inCutting ? b.level - sunk : stood) - 0.05;
        pos.push(p.x, y, p.z, p.x, y + height, p.z);
        uv.push(u, 0, u, 1);
        colour.push(light, light, light, light, light, light);
      }
      for (let i = 0; i < PANEL_COLUMNS; i++) {
        const a = first + i * 2;
        index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
    geo.setIndex(index);
    this.add(geo, paper, 8);
    // The ink is drawn on the front only; from behind the paper is plain.
    this.add(geo.clone(), ink, 9);
  }

  /** The height of the ramp that carries the path at `p`, or -Infinity off any ramp. */
  private rampAt(p: Pt): number {
    let best = -Infinity;
    let near = 1;
    for (const h of this.sketch?.ramps ?? []) {
      const d = Math.hypot(h.x - p.x, h.z - p.z);
      if (d < near) [best, near] = [h.top, d];
    }
    return best;
  }

  /** A re-routed stretch: a paper strip along it, its edges inked in pecked lines. */
  private addStretch(pts: Pt[], pathWidth: number): void {
    if (pts.length < 2) return;
    const half = pathWidth / 2 + STRIP_MARGIN;
    const normals = pts.map((_, i) => {
      const a = pts[Math.max(0, i - 1)] as Pt;
      const b = pts[Math.min(pts.length - 1, i + 1)] as Pt;
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      return { x: -(b.z - a.z) / l, z: (b.x - a.x) / l };
    });
    const at = (i: number, lat: number, lift: number): number[] => {
      const p = pts[i] as Pt;
      const n = normals[i] as Pt;
      const x = p.x + n.x * lat;
      const z = p.z + n.z * lat;
      return [x, Math.max(this.hm.surfaceAt(x, z), this.rampAt(p)) + lift, z];
    };
    const paper: number[] = [];
    const ink: number[] = [];
    // A band between lateral offsets l0 and l1 from point i to point i + 1.
    const band = (out: number[], i: number, l0: number, l1: number, lift: number): void => {
      const a0 = at(i, l0, lift);
      const a1 = at(i, l1, lift);
      const b0 = at(i + 1, l0, lift);
      const b1 = at(i + 1, l1, lift);
      out.push(...a0, ...a1, ...b0, ...a1, ...b1, ...b0);
    };
    for (let i = 0; i < pts.length - 1; i++) {
      band(paper, i, -half, half, PAPER_LIFT);
      if (i % PECK !== 0) continue;
      const edge = pathWidth / 2;
      band(ink, i, edge - NIB, edge + NIB, INK_LIFT);
      band(ink, i, -edge - NIB, -edge + NIB, INK_LIFT);
    }
    const geo = (arr: number[]): THREE.BufferGeometry =>
      new THREE.BufferGeometry().setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array(arr), 3),
      );
    this.add(geo(paper), this.stripMat, 8);
    this.add(geo(ink), this.stripInkMat, 9);
    this.strips++;
  }
}
