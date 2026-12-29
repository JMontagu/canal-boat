import * as THREE from 'three';
import { bridgeMaterial, bridgeShape, type BridgeMaterial } from '../core/bridgeShape';
import { built } from '../core/buildQueue';
import type { Config } from '../core/config';
import type { FootPath, PathBridge } from '../core/footpath';
import { createBridgeModel, type BridgeModel } from './bridgeModel';
import type { Frame, View } from './view';

/** The model of a bridge of the village path, stood in its place over the canal. */
export function placedBridge(b: PathBridge, cfg: Config, material: BridgeMaterial): BridgeModel {
  const { left = 0, right = 0 } = b.ends ?? {};
  const shape = bridgeShape(cfg.bridge, cfg.towpath, {
    reach: [b.halfSpan, b.halfSpan],
    land: [left, right],
  });
  const model = createBridgeModel({ ...shape, width: b.width }, cfg, material);
  // The model is drawn about the canal's centre line, with the towpath's side along its x.
  model.group.position.set(b.at.x - b.dir.z * shape.crown, b.level, b.at.z + b.dir.x * shape.crown);
  model.group.rotation.y = Math.atan2(b.dir.x, b.dir.z);
  return model;
}

/**
 * The humpback bridges that carry the village path over the dug canal, brick or stone by the map's
 * seed. Each is built in its three beats when the masons reach it.
 */
export class PathBridges implements View {
  readonly group = new THREE.Group();
  private models: Array<{ bridge: PathBridge; model: BridgeModel }> = [];
  private built = '';

  constructor(
    private readonly path: FootPath,
    private readonly seed: number,
  ) {}

  /** How many bridges show anything at the moment. */
  get visible(): number {
    return this.models.filter((m) => m.model.group.visible).length;
  }

  update({ gameTime: time, cfg }: Frame): void {
    const material = bridgeMaterial(this.seed, cfg.bridge.brickShare);
    const { pathColor, towpathColor, soil, brickColor } = cfg.look;
    const key = JSON.stringify([
      this.path.revision,
      material,
      cfg.bridge,
      cfg.towpath,
      cfg.canal,
      [pathColor, towpathColor, soil, brickColor],
    ]);
    if (key !== this.built) {
      this.built = key;
      this.rebuild(cfg, material);
    }
    for (const { bridge, model } of this.models) {
      // Even time to each of the three beats: the model eases its own pieces.
      const g = built(bridge.t0, time, cfg.bridge.buildTime);
      model.group.visible = g > 0;
      model.pose(g);
    }
  }

  private rebuild(cfg: Config, material: BridgeMaterial): void {
    this.clear();
    this.models = this.path.bridges.map((bridge) => {
      const model = placedBridge(bridge, cfg, material);
      this.group.add(model.group);
      return { bridge, model };
    });
  }

  private clear(): void {
    for (const { model } of this.models) {
      model.dispose();
      model.group.removeFromParent();
    }
    this.models = [];
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
  }
}
