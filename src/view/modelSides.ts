import * as THREE from 'three';
import type { Config } from '../core/config';
import type { Pt } from '../core/heightmap';
import type { MapData } from '../core/mapgen';
import { brushedMaterial } from './sunlit';
import { INK } from './surveyGuide';
import type { Frame, View } from './view';

/** The outline lies just above the land's edge. */
const LIFT = 0.04;
const STONE = '#a89d88';

/** The grid points along each edge of the map, going round it with the outside on the left. */
function edges(n: number): number[][] {
  const run = (f: (i: number) => number): number[] => Array.from({ length: n }, (_, i) => f(i));
  return [
    run((i) => i),
    run((i) => i * n + n - 1),
    run((i) => (n - 1) * n + (n - 1 - i)),
    run((i) => (n - 1 - i) * n),
  ];
}

/**
 * The height the sheet lies at: `depth` below the lowest ground anywhere on the map, or below the
 * canal's bed if that is lower, so no valley or dug canal ever dips through the parchment.
 */
export function sheetLevel(map: MapData, cfg: Config): number {
  let low = map.H - cfg.canal.depth;
  for (const h of map.hm.original) low = Math.min(low, h);
  return low - cfg.sheet.sideDepth;
}

/**
 * The model's cut face, solid earth from the edge of the land down to the sheet, the cut ends of
 * the canals' stone banks, and the thin ink line round the top. They follow the ground at the
 * edge, which only the works change.
 */
export class ModelSides implements View {
  readonly group = new THREE.Group();
  drawn = 0;
  private key = '';
  private revision = -1;
  private heights: Float32Array = new Float32Array(0);
  private level = 0;

  constructor(
    private readonly site: { map: MapData; readonly revision: number },
    cfg: Config,
  ) {
    this.sync(cfg);
  }

  update({ cfg }: Frame): void {
    this.sync(cfg);
  }

  private sync(cfg: Config): void {
    const s = cfg.sheet;
    const key = `${s.sideColour} ${s.sideDepth} ${s.outlineWidth} ${s.outlineOpacity} ${cfg.canal.width} ${cfg.canal.depth}`;
    const revision = this.site.revision;
    if (key === this.key && revision === this.revision) return;
    const heights = this.edgeHeights();
    const moved =
      heights.length !== this.heights.length || heights.some((h, i) => h !== this.heights[i]);
    this.revision = revision;
    if (key === this.key && !moved) return;
    // The sheet stays where it was built, unless its depth is changed.
    if (key !== this.key) this.level = sheetLevel(this.site.map, cfg);
    this.key = key;
    this.heights = heights;
    this.draw(cfg);
  }

  private edgeHeights(): Float32Array {
    const { hm } = this.site.map;
    return Float32Array.from(edges(hm.n).flat(), (i) => hm.surface[i] as number);
  }

  private draw(cfg: Config): void {
    this.clear();
    this.drawn++;
    const { hm, feeder, outflow, H } = this.site.map;
    const n = hm.n;
    const sides: number[] = [];
    const line: number[] = [];
    const width = cfg.sheet.outlineWidth;
    for (const edge of edges(n)) {
      const at = (i: number): THREE.Vector3 => {
        const k = edge[i] as number;
        return new THREE.Vector3(
          hm.worldOf(k % n),
          hm.surface[k] as number,
          hm.worldOf(Math.floor(k / n)),
        );
      };
      for (let i = 0; i < n - 1; i++) {
        const a = at(i);
        const b = at(i + 1);
        const a0 = a.clone().setY(this.level);
        const b0 = b.clone().setY(this.level);
        sides.push(...[a, b0, a0, a, b, b0].flatMap((v) => v.toArray()));
        // The outline runs just inside the top edge.
        const along = b.clone().sub(a).setY(0).normalize();
        const inward = new THREE.Vector3(-along.z, 0, along.x).multiplyScalar(width);
        const top = [a, b, a.clone().add(inward), b.clone().add(inward)].map((v) =>
          v.clone().setY(v.y + LIFT),
        );
        const [p, q, r, t] = top as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
        line.push(...[p, r, q, q, r, t].flatMap((v) => v.toArray()));
      }
    }
    const geometry = (pos: number[]): THREE.BufferGeometry => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.computeVertexNormals();
      return geo;
    };
    const earth = new THREE.Mesh(
      geometry(sides),
      brushedMaterial({ color: cfg.sheet.sideColour, side: THREE.DoubleSide }),
    );

    // Across each bank where it is cut off, at the map's edge.
    const caps: number[] = [];
    const inner = cfg.canal.width / 2 + 0.2;
    const ends: Array<[Pt | undefined, Pt | undefined]> = [
      [feeder[0], feeder[feeder.length - 1]],
      [outflow[outflow.length - 1], outflow[0]],
    ];
    for (const [end, back] of ends) {
      if (!end || !back) continue;
      const len = Math.hypot(end.x - back.x, end.z - back.z) || 1;
      const nx = -(end.z - back.z) / len;
      const nz = (end.x - back.x) / len;
      for (const side of [1, -1]) {
        const p = (lateral: number, y: number): number[] => [
          end.x + nx * lateral * side,
          y,
          end.z + nz * lateral * side,
        ];
        const [y0, y1] = [H - 0.1, H + 0.2];
        const [l0, l1] = [inner - 0.06, inner + 0.8];
        caps.push(
          ...p(l0, y0),
          ...p(l1, y0),
          ...p(l0, y1),
          ...p(l1, y0),
          ...p(l1, y1),
          ...p(l0, y1),
        );
      }
    }
    const stone = new THREE.Mesh(
      geometry(caps),
      brushedMaterial({ color: STONE, side: THREE.DoubleSide }),
    );

    const outline = new THREE.Mesh(
      geometry(line),
      new THREE.MeshBasicMaterial({
        color: INK.valid,
        transparent: true,
        opacity: cfg.sheet.outlineOpacity,
        depthWrite: false,
        side: THREE.DoubleSide,
        // It shows one side at a time or adds up in any order, so it need not be drawn twice.
        forceSinglePass: true,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    outline.renderOrder = 6;
    this.group.add(earth, stone, outline);
  }

  private clear(): void {
    for (const o of [...this.group.children]) {
      const mesh = o as THREE.Mesh;
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      this.group.remove(mesh);
    }
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
  }
}
