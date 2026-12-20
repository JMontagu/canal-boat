import * as THREE from 'three';
import type { Game } from '../core/game';
import type { Pt } from '../core/heightmap';
import { wallOffset } from '../core/retaining';
import { getMaterials } from './materials';
import type { Frame, View } from './view';

const WALL = new THREE.Color('#b3a891');
const COPING = new THREE.Color('#d4cab5');
const OUTER = new THREE.Color('#a89d88');

const ease = (t: number): number => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

/**
 * Stone retaining walls built along banks where the ground is too low to hold the water. Each
 * stretch rises from its foot to the coping when its turn comes, so the walls build up along the
 * canal behind the crew.
 */
export class RetainingWalls implements View {
  readonly mesh: THREE.Mesh;
  private signature = '';

  constructor(private readonly game: Game) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), getMaterials().bank);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  /** How many wall segments are showing any height at the moment. */
  get visibleSegments(): number {
    return this.mesh.geometry.getAttribute('position')?.count
      ? (this.mesh.userData.segments as number)
      : 0;
  }

  update({ cfg }: Frame): void {
    const { time, phase } = this.game;
    const walls = this.game.site.walls;
    const sig = `${walls.revision}:${phase === 'building' ? Math.floor(time * 30) : 'still'}`;
    if (sig === this.signature) return;
    this.signature = sig;
    const samples = this.game.site.path.samples;
    const w0 = wallOffset(cfg.canal);
    const lip = w0 - 0.06;
    const outer = w0 + 0.8;
    const rise = Math.max(0.05, cfg.canal.wallRise);
    const pos: number[] = [];
    const uv: number[] = [];
    const col: number[] = [];
    let segments = 0;
    const frame = (i: number): { p: Pt; nx: number; nz: number } => {
      const a = samples[Math.max(0, i - 1)] as Pt;
      const b = samples[Math.min(samples.length - 1, i + 1)] as Pt;
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      return { p: samples[i] as Pt, nx: -(b.z - a.z) / len, nz: (b.x - a.x) / len };
    };
    for (const w of walls) {
      const g = ease((time - w.t0) / rise);
      if (g <= 0.001 || w.i + 1 >= samples.length) continue;
      segments++;
      const f0 = frame(w.i);
      const f1 = frame(w.i + 1);
      const top = w.bottom + (w.top - w.bottom) * g;
      const tint = 0.94 + (Math.sin(w.i * 12.9898 + w.side) * 0.5 + 0.5) * 0.12;
      const u0 = w.i * 0.5;
      const u1 = u0 + 0.5;
      const at = (f: typeof f0, lateral: number, y: number): number[] => [
        f.p.x + f.nx * lateral * w.side,
        y,
        f.p.z + f.nz * lateral * w.side,
      ];
      const quad = (
        l0: number,
        y0: number,
        l1: number,
        y1: number,
        color: THREE.Color,
        v0: number,
        v1: number,
      ): void => {
        const a = at(f0, l0, y0);
        const b = at(f0, l1, y1);
        const c = at(f1, l0, y0);
        const d = at(f1, l1, y1);
        pos.push(...a, ...b, ...c, ...b, ...d, ...c);
        uv.push(u0, v0, u0, v1, u1, v0, u0, v1, u1, v1, u1, v0);
        for (let k = 0; k < 6; k++) col.push(color.r * tint, color.g * tint, color.b * tint);
      };
      quad(w0, w.bottom, w0, top, WALL, w.bottom, top);
      quad(lip, top - 0.1, lip, top, COPING, top - 0.1, top);
      quad(lip, top, outer, top, COPING, 0, outer - lip);
      quad(outer, w.bottom, outer, top, OUTER, w.bottom, top);
    }
    this.mesh.geometry.dispose();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    this.mesh.geometry = geo;
    this.mesh.userData.segments = segments;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.removeFromParent();
  }
}
