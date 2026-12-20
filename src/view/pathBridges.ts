import * as THREE from 'three';
import type { FootPath, PathBridge } from '../core/footpath';
import { BRIDGE, createArchBridge } from './masonry';
import type { Frame, View } from './view';

const ease = (t: number): number => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

/** How far below its place a bridge starts as it rises: its whole height, abutments and deck. */
const SUNK = BRIDGE.deck + 1;

/**
 * The stone arch bridges that carry the village path over the dug canal. Each rises out of the
 * ground when the masons reach it, over the walls' rise time, like the retaining walls.
 */
export class PathBridges implements View {
  readonly group = new THREE.Group();
  private meshes: Array<{ bridge: PathBridge; mesh: THREE.Mesh }> = [];
  private revision = -1;

  constructor(private readonly path: FootPath) {}

  /** How many bridges show any height at the moment. */
  get visible(): number {
    return this.meshes.filter((m) => m.mesh.visible).length;
  }

  update({ gameTime: time, cfg }: Frame): void {
    if (this.path.revision !== this.revision) this.rebuild();
    const rise = Math.max(0.05, cfg.canal.wallRise);
    for (const { bridge, mesh } of this.meshes) {
      const g = ease((time - bridge.t0) / rise);
      mesh.visible = g > 0.001;
      mesh.position.y = bridge.level - SUNK * (1 - g);
    }
  }

  private rebuild(): void {
    this.revision = this.path.revision;
    for (const { mesh } of this.meshes) {
      mesh.geometry.dispose();
      mesh.removeFromParent();
    }
    this.meshes = this.path.bridges.map((bridge) => {
      const mesh = createArchBridge(bridge.at, bridge.dir, bridge.level, {
        halfSpan: bridge.halfSpan,
        length: bridge.width,
      });
      this.group.add(mesh);
      return { bridge, mesh };
    });
  }

  dispose(): void {
    for (const { mesh } of this.meshes) mesh.geometry.dispose();
    this.meshes = [];
    this.group.removeFromParent();
  }
}
