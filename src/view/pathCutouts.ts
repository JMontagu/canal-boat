import * as THREE from 'three';
import { bridgeMaterial, shapeOver } from '../core/bridgeShape';
import type { Config } from '../core/config';
import { onDeck, type PathBridge } from '../core/footpath';
import type { Heightmap, Pt } from '../core/heightmap';
import type { PathSketch } from '../core/pathPreview';
import { standingElevation } from './bridgeInk';

/** Heights over the ground: the paper above the survey's wash, the ink just above the paper. */
const PAPER_LIFT = 0.18;
const INK_LIFT = 0.2;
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
 * The survey's paper cut-outs of the village path works its line would need (village-path
 * AC-13, bridges AC-10): for each bridge, its elevation drawn in ink on a cut-out the length of its
 * masonry, its wings folded forward, stood across the canal where it will stand; for each re-routed stretch of path, an inked
 * strip of paper laid along the new line, stopping at the bridge drawings. They follow the
 * survey's aim.
 */
export class PathCutouts {
  readonly group = new THREE.Group();
  private readonly stripMat: THREE.MeshBasicMaterial;
  private readonly stripInkMat: THREE.MeshBasicMaterial;
  /** The paper bridges laid out. */
  private readonly bridges: THREE.Group[] = [];
  private sketch: PathSketch | null = null;
  private drawn = '';
  private readonly meshes: THREE.Mesh[] = [];
  private strips = 0;

  constructor(
    private readonly hm: Heightmap,
    private readonly colours: CutoutInk,
    /** The map's seed, which says what its bridges are built of. */
    private readonly seed = 0,
  ) {
    const mat = (color: THREE.Color, opacity: number): THREE.MeshBasicMaterial =>
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        side: THREE.DoubleSide,
        // It shows one side at a time or adds up in any order, so it need not be drawn twice.
        forceSinglePass: true,
      });
    this.stripMat = mat(colours.paper, 0.85);
    this.stripInkMat = mat(colours.ink, 0.92);
    this.group.visible = false;
  }

  /** How many bridge drawings and path strips are laid out. */
  get counts(): { bridges: number; strips: number } {
    if (!this.group.visible) return { bridges: 0, strips: 0 };
    return { bridges: this.sketch?.bridges.length ?? 0, strips: this.strips };
  }

  /** Show `sketch`, or nothing when null, by the settings as they are. */
  update(sketch: PathSketch | null, cfg: Config): void {
    this.group.visible = sketch !== null;
    const drawn = JSON.stringify([cfg.path.width, cfg.bridge, cfg.towpath]);
    if (sketch === this.sketch && drawn === this.drawn) return;
    this.sketch = sketch;
    this.drawn = drawn;
    this.clear();
    if (!sketch) return;
    for (const b of sketch.bridges) this.addBridge(b, cfg);
    // Over a bridge, the bridge's drawing stands for the path.
    const offDeck = (p: Pt): boolean => !sketch.bridges.some((b) => onDeck(p, b));
    for (const s of sketch.stretches) {
      let run: Pt[] = [];
      for (const p of s) {
        if (offDeck(p)) run.push(p);
        else {
          this.addStretch(run, cfg.path.width);
          run = [];
        }
      }
      this.addStretch(run, cfg.path.width);
    }
  }

  dispose(): void {
    this.clear();
    for (const m of [this.stripMat, this.stripInkMat]) m.dispose();
    this.group.removeFromParent();
  }

  private clear(): void {
    for (const m of this.meshes) {
      m.geometry.dispose();
      m.removeFromParent();
    }
    this.meshes.length = 0;
    this.strips = 0;
    for (const g of this.bridges) disposeDrawing(g);
    this.bridges.length = 0;
  }

  private add(geo: THREE.BufferGeometry, mat: THREE.Material, order: number): void {
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = order;
    m.frustumCulled = false;
    this.group.add(m);
    this.meshes.push(m);
  }

  /**
   * A bridge's drawing, cut out to its masonry and stood on its edge across the canal at the
   * height it will be built: the arch whole on the middle panel, the wings folded forward.
   */
  private addBridge(b: PathBridge, cfg: Config): void {
    const shape = shapeOver(b, cfg.bridge, cfg.towpath);
    const material = bridgeMaterial(this.seed, cfg.bridge.brickShare);
    const drawing = standingElevation(shape, material, this.colours);
    // Drawn about the canal's centre line, with the towpath's side along its x, as the model is.
    drawing.position.set(b.at.x - b.dir.z * shape.crown, b.level, b.at.z + b.dir.x * shape.crown);
    drawing.rotation.y = Math.atan2(b.dir.x, b.dir.z);
    // Inked face back toward the canal's end, where the line is surveyed from. Mirrored front to
    // back rather than turned round, so that each part stays on its own side of the canal.
    drawing.scale.z = -1;
    drawing.userData.material = material;
    this.group.add(drawing);
    this.bridges.push(drawing);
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

/** Let go of a paper bridge: its sheet, its materials and the drawings on them. */
function disposeDrawing(drawing: THREE.Group): void {
  drawing.removeFromParent();
  for (const o of drawing.children as THREE.Mesh[]) {
    o.geometry.dispose();
    const m = o.material as THREE.MeshBasicMaterial;
    m.map?.dispose();
    m.dispose();
  }
}
