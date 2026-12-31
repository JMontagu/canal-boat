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
export function placedBridge(
  b: PathBridge,
  cfg: Config,
  material: BridgeMaterial,
  t = 1,
): BridgeModel {
  const shape = shapeOver(b, cfg.bridge, cfg.towpath);
  const model = createBridgeModel(shape, cfg, material, t);
  // The model is drawn about the canal's centre line, with the towpath's side along its x.
  model.group.position.set(b.at.x - b.dir.z * shape.crown, b.level, b.at.z + b.dir.x * shape.crown);
  model.group.rotation.y = Math.atan2(b.dir.x, b.dir.z);
  return model;
}

/** How far built a bridge is when its road is laid at its ends, and when the road shows. */
const ROAD_LAID = 0.5;
const ROAD_SHOWS = 0.9;

/** A bridge as it is drawn. */
interface Standing {
  bridge: PathBridge;
  /** Made only once it starts to rise. */
  model: BridgeModel | null;
  /** All that its model was made by. */
  by: string;
  /** The road at its ends, laid over the land, and what it was last laid by. */
  apron: { group: THREE.Group; on: string } | null;
}

/**
 * The humpback bridges that carry the village path over the dug canal, brick or stone by the map's
 * seed. Each is built in its three beats when the masons reach it.
 */
export class PathBridges implements View {
  readonly group = new THREE.Group();
  private models: Standing[] = [];
  private built = '';
  private laid = -1;

  constructor(
    private readonly path: FootPath,
    private readonly seed: number,
    /** The land the road comes down on to, with a count of its changes. */
    private readonly site?: { hm: Pick<Heightmap, 'surfaceAt'>; revision: number },
  ) {}

  /** How many bridges show anything at the moment. */
  get visible(): number {
    return this.models.filter((m) => m.model?.group.visible).length;
  }

  update({ gameTime: time, cfg }: Frame): void {
    const material = bridgeMaterial(this.seed, cfg.bridge.brickShare);
    const { pathColor, towpathColor, soil, brickColor } = cfg.look;
    const look = JSON.stringify([
      material,
      cfg.bridge,
      cfg.towpath,
      cfg.canal,
      cfg.path.width,
      [pathColor, towpathColor, soil, brickColor],
    ]);
    const key = `${this.path.revision} ${look}`;
    const fresh = key !== this.built;
    if (fresh) {
      this.built = key;
      this.rebuild(look);
    }
    paintEarth(cfg, this.seed);
    const moved = this.site !== undefined && (fresh || this.site.revision !== this.laid);
    if (this.site) this.laid = this.site.revision;
    for (const standing of this.models) {
      const { bridge } = standing;
      // Even time to each of the three beats: the model eases its own pieces.
      const g = built(bridge.t0, time, cfg.bridge.buildTime);
      if (g > 0 && !standing.model) {
        standing.model = placedBridge(bridge, cfg, material, g);
        this.group.add(standing.model.group);
      }
      if (standing.model) {
        standing.model.group.visible = g > 0;
        standing.model.pose(g);
      }
      if (this.site && g >= ROAD_LAID && (moved || !standing.apron)) this.layRoad(standing, cfg);
    }
    // The road comes down to the ground once the lane it leads to is all but laid.
    for (const { bridge, apron } of this.models) {
      if (apron) apron.group.visible = built(bridge.t0, time, cfg.bridge.buildTime) >= ROAD_SHOWS;
    }
  }

  /** Lay a bridge's road over the land again, if the land beneath it has changed. */
  private layRoad(standing: Standing, cfg: Config): void {
    const { hm } = this.site as NonNullable<typeof this.site>;
    const { bridge, model } = standing;
    if (!model) return;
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
    if (standing.apron?.on === on) return;
    this.dropRoad(standing);
    const group = bridgeApron(shape, ground, half);
    model.group.add(group);
    standing.apron = { group, on };
  }

  private dropRoad(standing: Standing): void {
    const { apron } = standing;
    if (!apron) return;
    for (const m of apron.group.children as THREE.Mesh[]) m.geometry.dispose();
    apron.group.removeFromParent();
    standing.apron = null;
  }

  /** Take on the bridges the path has now. One that is as it was stays: it is dear to make. */
  private rebuild(look: string): void {
    const before = this.models;
    this.models = this.path.bridges.map((bridge) => {
      const by = look + JSON.stringify({ ...bridge, i: 0, t0: 0 });
      const k = before.findIndex((m) => m.by === by);
      if (k >= 0) return { ...(before.splice(k, 1)[0] as Standing), bridge };
      return { bridge, model: null, by, apron: null };
    });
    before.forEach((m) => this.drop(m));
  }

  private drop(standing: Standing): void {
    this.dropRoad(standing);
    standing.model?.dispose();
    standing.model?.group.removeFromParent();
  }

  dispose(): void {
    this.models.forEach((m) => this.drop(m));
    this.models = [];
    this.group.removeFromParent();
  }
}
