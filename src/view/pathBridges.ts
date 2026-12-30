import * as THREE from 'three';
import { bridgeMaterial, shapeOver, type BridgeMaterial } from '../core/bridgeShape';
import { built } from '../core/buildQueue';
import type { Config } from '../core/config';
import type { FootPath, PathBridge } from '../core/footpath';
import type { Heightmap } from '../core/heightmap';
import { apronBank, apronCorners, bridgeApron } from './bridgeApron';
import { createBridgeModel, type BridgeModel } from './bridgeModel';
import { paintEarth } from './groundPaint';
import type { Frame, View } from './view';

/** The model of a bridge of the village path, stood in its place over the canal. */
export function placedBridge(b: PathBridge, cfg: Config, material: BridgeMaterial): BridgeModel {
  const shape = shapeOver(b, cfg.bridge, cfg.towpath);
  const model = createBridgeModel(shape, cfg, material);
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
  /** The road at each bridge's ends, laid over the land, and what it was last laid by. */
  private aprons: Array<{ group: THREE.Group; on: string }> = [];
  private laid = -1;

  constructor(
    private readonly path: FootPath,
    private readonly seed: number,
    /** The land the road comes down on to, with a count of its changes. */
    private readonly site?: { hm: Pick<Heightmap, 'surfaceAt'>; revision: number },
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
      cfg.path.width,
      [pathColor, towpathColor, soil, brickColor],
    ]);
    const fresh = key !== this.built;
    if (fresh) {
      this.built = key;
      this.rebuild(cfg, material);
    }
    paintEarth(cfg, this.seed);
    if (this.site && (fresh || this.site.revision !== this.laid)) {
      this.laid = this.site.revision;
      this.layRoads(cfg);
    }
    for (const { bridge, model } of this.models) {
      // Even time to each of the three beats: the model eases its own pieces.
      const g = built(bridge.t0, time, cfg.bridge.buildTime);
      model.group.visible = g > 0;
      model.pose(g);
    }
    // The road comes down to the ground once the lane it leads to is all but laid.
    for (const [i, { bridge }] of this.models.entries()) {
      const apron = this.aprons[i];
      if (apron) apron.group.visible = built(bridge.t0, time, cfg.bridge.buildTime) >= 0.9;
    }
  }

  /** Lay each bridge's road over the land again, where the land beneath it has changed. */
  private layRoads(cfg: Config): void {
    const { hm } = this.site as NonNullable<typeof this.site>;
    this.models.forEach(({ bridge, model }, i) => {
      const shape = shapeOver(bridge, cfg.bridge, cfg.towpath);
      model.group.updateMatrixWorld(true);
      const at = new THREE.Vector3();
      const ground = (x: number, z: number): number => {
        model.group.localToWorld(at.set(x, 0, z));
        return hm.surfaceAt(at.x, at.z) - bridge.level;
      };
      const half = cfg.path.width / 2;
      const on = ([-1, 1] as const)
        .flatMap((k) => {
          const rows = apronCorners(shape, k, ground, half);
          // The banks' feet too: they follow the land out beside the road.
          const last = rows[0]!.length - 1;
          return [...rows.flat(), ...apronBank(rows, 0, ground), ...apronBank(rows, last, ground)];
        })
        .map(([, y]) => y.toFixed(3))
        .join();
      if (this.aprons[i]?.on === on) return;
      this.dropRoad(i);
      const group = bridgeApron(shape, ground, half);
      model.group.add(group);
      this.aprons[i] = { group, on };
    });
  }

  private dropRoad(i: number): void {
    const apron = this.aprons[i];
    if (!apron) return;
    for (const m of apron.group.children as THREE.Mesh[]) m.geometry.dispose();
    apron.group.removeFromParent();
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
    this.aprons.forEach((_, i) => this.dropRoad(i));
    this.aprons = [];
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
