import * as THREE from 'three';
import { onDeck, type PathBridge } from '../core/footpath';
import type { Heightmap, Pt } from '../core/heightmap';
import type { PathSketch } from '../core/pathPreview';
import { bridgeElevationTexture, bridgePaperTexture, ELEVATION_ASPECT } from './inkTextures';

/** Heights over the ground: the paper above the survey's wash, the ink just above the paper. */
const PAPER_LIFT = 0.18;
const INK_LIFT = 0.2;
/** Grid of each bridge drawing, so it lies on the ground's rise and fall. */
const ALONG = 20;
const ACROSS = 4;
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

/**
 * The survey's paper cut-outs of the village path works its line would need, laid flat on the
 * ground (village-path AC-13): for each bridge, its elevation drawn in ink on a cut-out the width
 * of the bridge, lying across the canal where it will stand; for each re-routed stretch of path,
 * an inked strip of paper along the new line, stopping at the bridge drawings. They follow the
 * survey's aim.
 */
export class PathCutouts {
  readonly group = new THREE.Group();
  private readonly paperMat: THREE.MeshBasicMaterial;
  private readonly inkMat: THREE.MeshBasicMaterial;
  private readonly stripMat: THREE.MeshBasicMaterial;
  private readonly stripInkMat: THREE.MeshBasicMaterial;
  /** The bridge drawings' span, for which the textures were drawn. */
  private span = 0;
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
    for (const m of [this.paperMat, this.inkMat, this.stripMat, this.stripInkMat]) {
      m.map?.dispose();
      m.dispose();
    }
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

  /** The textures for bridges `span` wide, drawn again only if the span changes. */
  private texturesFor(span: number): void {
    if (Math.abs(span - this.span) < 1e-6) return;
    this.span = span;
    for (const [m, tex] of [
      [this.paperMat, bridgePaperTexture(span)],
      [this.inkMat, bridgeElevationTexture(span)],
    ] as const) {
      m.map?.dispose();
      m.map = tex;
      m.needsUpdate = true;
    }
  }

  /** A bridge's drawing, the deck's way across the canal, draped on the ground at its site. */
  private addBridge(b: PathBridge): void {
    const span = b.halfSpan * 2;
    this.texturesFor(span);
    const depth = span / ELEVATION_ASPECT;
    const deck = { x: -b.dir.z, z: b.dir.x };
    const drape = (lift: number): THREE.BufferGeometry => {
      const geo = new THREE.PlaneGeometry(1, 1, ALONG, ACROSS);
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const u = (uv.getX(i) - 0.5) * span;
        const v = (uv.getY(i) - 0.5) * depth;
        const x = b.at.x + deck.x * u + b.dir.x * v;
        const z = b.at.z + deck.z * u + b.dir.z * v;
        pos.setXYZ(i, x, this.hm.surfaceAt(x, z) + lift, z);
      }
      return geo;
    };
    this.add(drape(PAPER_LIFT), this.paperMat, 8);
    this.add(drape(INK_LIFT), this.inkMat, 9);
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
      return [x, this.hm.surfaceAt(x, z) + lift, z];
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
