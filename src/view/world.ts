import * as THREE from 'three';
import type { Config } from '../core/config';
import type { Game } from '../core/game';
import type { Pt } from '../core/heightmap';
import { SAMPLE_SPACING } from '../core/mapgen';
import { createArchBridge, createQuay, createStoneBanks } from './masonry';
import {
  createDockCrowd,
  createPassengers,
  createVillagers,
  PASSENGER_SPOTS,
  quayEdge,
  type Crowd,
} from './people';
import { PathBridges } from './pathBridges';
import { RetainingWalls } from './retainingWalls';
import { HoverShimmer } from './shimmer';
import { BoatModel, LockStructure, PileField } from './structures';
import { TerrainMesh } from './terrainMesh';
import { FlowerField } from './flowers';
import { TreeField } from './trees';
import { createVillage } from './village';
import { CanalWater } from './waterMesh';

export interface TrackPoint {
  pt: Pt;
  dir: Pt;
  /** Index of the sample at or before this point, -1 inside the lock. */
  sample: number;
  /** Fraction of the way to the next sample. */
  t: number;
}

/** The things the player can point at: the weir (and the boat), the dock and the village. */
export type HoverTarget = 'lock' | 'dock' | 'village';

/** Where the passengers stand on the boat's deck, in the boat's own space. */
export const DECK_SPOTS: Array<[number, number, number]> = [
  [0, 0.5, 1.0],
  [0.2, 0.5, 0.62],
  [0, 0.5, -1.35],
];

/** How far the boat moves sideways, toward the quay, when it moors. */
export const MOOR_SHIFT = 0.85;

const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Everything drawn for one map. Rebuilt when the map is regenerated. */
export class World {
  readonly group = new THREE.Group();
  readonly terrain: TerrainMesh;
  readonly lock: LockStructure;
  readonly water: CanalWater;
  readonly piles: PileField;
  readonly walls: RetainingWalls;
  readonly boat = new BoatModel();
  /** Every tree on the map, which are chopped down when a canal runs through them. */
  readonly trees: TreeField;
  /** Patches of wildflowers, which wilt away when a canal runs through them. */
  readonly flowers: FlowerField;
  readonly quay: THREE.Object3D;
  readonly villageGroup: THREE.Group;
  /** The people waiting on the quay, who cheer when the boat docks. */
  readonly dockCrowd: Crowd;
  readonly villagers: Crowd;
  /** The boat's passengers, who walk ashore at the dock. */
  readonly passengers: Crowd;
  private readonly shimmers: Record<HoverTarget, HoverShimmer>;
  private hover: HoverTarget | null = null;
  private boatShift = 0;
  /** The width and version the village path was last painted at. */
  private pathWidth = -1;
  private pathVersion = -1;
  /** The stone bridges that carry the village path over the dug canal. */
  readonly pathBridges: PathBridges;
  private lastTime = 0;

  constructor(
    scene: THREE.Scene,
    readonly game: Game,
    private readonly cfg: Config,
  ) {
    const { map } = game.site;
    this.terrain = new TerrainMesh(map.hm);
    this.paintPath();
    this.lock = new LockStructure(map.lock.pos, map.lock.dir, map.H);
    const stonework = this.buildStonework(game, cfg);
    this.quay = stonework.quay;
    this.group.add(...stonework.objects);
    this.villageGroup = createVillage(map.village);
    this.trees = new TreeField(game.site);
    this.flowers = new FlowerField(game.site);
    this.group.add(this.trees.group, this.flowers.group);
    this.group.add(this.villageGroup);
    this.dockCrowd = createDockCrowd(map.dock.pos, map.dock.dir, map.H, cfg.canal.width / 2);
    this.villagers = createVillagers(map.village);
    this.passengers = createPassengers();
    this.group.add(this.dockCrowd.group, this.villagers.group, this.passengers.group);
    this.water = new CanalWater(game, cfg);
    this.piles = new PileField(game.site);
    this.walls = new RetainingWalls(game);
    this.pathBridges = new PathBridges(game.site.footpath);
    this.group.add(
      this.terrain.mesh,
      this.lock.group,
      this.water.group,
      this.piles.mesh,
      this.walls.mesh,
      this.pathBridges.group,
      this.boat.group,
    );
    this.shimmers = {
      lock: new HoverShimmer([this.lock.group, this.boat.group]),
      dock: new HoverShimmer([this.quay]),
      village: new HoverShimmer([this.villageGroup]),
    };
    scene.add(this.group);
    this.placeBoat(0, 0);
  }

  /** Paint the village path, as it now runs, into the ground at the configured width. */
  private paintPath(): void {
    this.pathWidth = this.cfg.path.width;
    this.pathVersion = this.game.site.footpath.version;
    this.terrain.setPath(this.game.site.footpath.points, this.pathWidth);
  }

  /** Stone-lined banks along the supply and outflow canals, arch bridges near the map edge, and the quay. */
  private buildStonework(
    game: Game,
    cfg: Config,
  ): { objects: THREE.Object3D[]; quay: THREE.Object3D } {
    const { map } = game.site;
    const style = { halfWidth: cfg.canal.width / 2, level: map.H, depth: cfg.canal.depth };
    const objects: THREE.Object3D[] = [];
    const tangent = (pts: Pt[], i: number): Pt => {
      const a = pts[Math.max(0, i - 1)] as Pt;
      const b = pts[Math.min(pts.length - 1, i + 1)] as Pt;
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      return { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
    };
    const size = { halfSpan: cfg.path.bridgeHalfSpan, length: cfg.path.bridgeWidth };
    // The stone lining stops a hair inside the bridge, so there is no gap.
    const span = Math.max(1, Math.floor(size.length / 2 / SAMPLE_SPACING));
    const feederAt = Math.max(span, Math.min(18, map.feeder.length - span - 2));
    const outflowAt = Math.max(span + 6, map.outflow.length - 17);
    objects.push(createStoneBanks(map.feeder, style, [[feederAt - span, feederAt + span]]));
    objects.push(createStoneBanks(map.outflow, style, [[outflowAt - span, outflowAt + span]]));
    objects.push(
      createArchBridge(map.feeder[feederAt] as Pt, tangent(map.feeder, feederAt), map.H, size),
    );
    objects.push(
      createArchBridge(map.outflow[outflowAt] as Pt, tangent(map.outflow, outflowAt), map.H, size),
    );
    const quay = createQuay(map.dock.pos, map.dock.dir, map.H, style.halfWidth);
    objects.push(quay);
    return { objects, quay };
  }

  update(dt: number, time: number, contourAlpha: number): void {
    this.lastTime = time;
    this.terrain.sync();
    this.terrain.applyConfig(this.cfg, contourAlpha);
    if (
      this.cfg.path.width !== this.pathWidth ||
      this.game.site.footpath.version !== this.pathVersion
    ) {
      this.paintPath();
    }
    this.pathBridges.update(this.game.time, this.cfg);
    this.lock.update(dt);
    const phase = this.game.lockRun.boat.phase;
    const cheering = phase === 'moored' || phase === 'departing';
    this.dockCrowd.update(time, cheering);
    this.villagers.update(time, false);
    this.water.update(this.cfg, time);
    this.walls.update(this.cfg);
    this.trees.update(this.game.time, this.cfg.nature);
    this.flowers.update(this.game.time, this.cfg.nature);
    this.piles.setSoil(this.cfg.look.soil);
    this.piles.update(time);
    this.placeBoat(time, dt);
    this.updatePassengers(time, cheering);
    for (const s of Object.values(this.shimmers)) s.update(dt, time);
  }

  /** Is the cursor ray over the lock or the boat? Clicking either one opens or closes the lock. */
  hitsLockOrBoat(raycaster: THREE.Raycaster): boolean {
    if (raycaster.intersectObjects(this.lock.raycastTargets(), true).length > 0) return true;
    return (
      this.game.lockRun.boat.alpha > 0.3 &&
      raycaster.intersectObject(this.boat.group, true).length > 0
    );
  }

  /** What the cursor ray is over: the weir or boat, the dock, or the village. */
  pick(raycaster: THREE.Raycaster): HoverTarget | null {
    const roots: Array<[THREE.Object3D, HoverTarget]> = [
      [this.lock.group, 'lock'],
      [this.quay, 'dock'],
      [this.villageGroup, 'village'],
    ];
    if (this.game.lockRun.boat.alpha > 0.3) roots.push([this.boat.group, 'lock']);
    const hits = raycaster.intersectObjects(
      roots.map(([o]) => o),
      true,
    );
    const first = hits[0];
    if (!first) return null;
    for (let o: THREE.Object3D | null = first.object; o; o = o.parent) {
      const found = roots.find(([r]) => r === o);
      if (found) return found[1];
    }
    return null;
  }

  /** Light up one thing with the edge shimmer, or none. */
  setHover(target: HoverTarget | null): void {
    this.hover = target;
    for (const [name, s] of Object.entries(this.shimmers) as Array<[HoverTarget, HoverShimmer]>) {
      s.hovered = name === target;
    }
  }

  get hovered(): HoverTarget | null {
    return this.hover;
  }

  /** How much of each shimmer is showing, from 0 to 1. */
  shimmerAmount(target: HoverTarget): number {
    return this.shimmers[target].amount;
  }

  /** A point `s` units along the track: the lock centre, then each canal sample. */
  pointAt(s: number): TrackPoint {
    const { map } = this.game.site;
    const prof = this.game.lockRun.profile();
    const samples = prof?.samples ?? [];
    const lockPt = map.lock.pos;
    if (!prof || s <= 0 || samples.length === 0) {
      return { pt: lockPt, dir: map.lock.dir, sample: -1, t: 0 };
    }
    const cum = [0, ...prof.dist];
    const pts: Pt[] = [lockPt, ...samples];
    let j = 0;
    while (j < cum.length - 2 && (cum[j + 1] as number) < s) j++;
    const a = pts[j] as Pt;
    const b = pts[j + 1] as Pt;
    const span = (cum[j + 1] as number) - (cum[j] as number) || 1;
    const t = Math.min(1, Math.max(0, (s - (cum[j] as number)) / span));
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return {
      pt: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t },
      dir: { x: (b.x - a.x) / len, z: (b.z - a.z) / len },
      sample: j - 1,
      t,
    };
  }

  dispose(): void {
    this.terrain.dispose();
    this.water.dispose();
    this.piles.dispose();
    this.walls.dispose();
    this.pathBridges.dispose();
    this.trees.dispose();
    this.flowers.dispose();
    for (const s of Object.values(this.shimmers)) s.dispose();
    this.group.removeFromParent();
  }

  private placeBoat(time: number, dt: number): void {
    const { game } = this;
    const prof = game.lockRun.profile();
    const tp = this.pointAt(game.lockRun.boat.s);
    let y = this.game.site.map.H + 0.02 - 0.15;
    if (prof && tp.sample >= 0) {
      const waterY = (i: number): number =>
        (prof.bed[i] as number) + (prof.depth[i] as number) + 0.02;
      const bedY = (i: number): number => prof.bed[i] as number;
      const i0 = Math.max(0, tp.sample);
      const i1 = Math.min(prof.bed.length - 1, tp.sample + 1);
      const f = tp.sample < 0 ? 0 : tp.t;
      const wy = waterY(i0) + (waterY(Math.max(i1, 0)) - waterY(i0)) * f;
      const by = bedY(i0) + (bedY(Math.max(i1, 0)) - bedY(i0)) * f;
      y = Math.max(wy - 0.15, by);
    }
    // Moored, the boat edges across to the quay so the passengers can step ashore.
    const moored = game.lockRun.boat.phase === 'moored';
    const target = moored ? MOOR_SHIFT : 0;
    this.boatShift += (target - this.boatShift) * Math.min(1, dt * 2.5);
    const at = {
      x: tp.pt.x + -tp.dir.z * this.boatShift,
      z: tp.pt.z + tp.dir.x * this.boatShift,
    };
    this.boat.place(at, y, tp.dir, time);
    this.boat.setAlpha(game.lockRun.boat.alpha);
  }

  /**
   * Passengers stand on the deck. While the boat is moored they walk ashore one after another
   * to their places on the quay, and then join the crowd.
   */
  private updatePassengers(time: number, cheering: boolean): void {
    const boat = this.game.lockRun.boat;
    const unload = this.cfg.boat.unloadTime;
    const progress =
      boat.phase === 'moored'
        ? unload > 0
          ? boat.unloadT / unload
          : 1
        : boat.phase === 'departing' || boat.phase === 'gone'
          ? 1
          : 0;
    this.boat.group.updateMatrixWorld(true);
    this.dockCrowd.group.updateMatrixWorld(true);
    const edge = quayEdge(this.cfg.canal.width / 2);
    const deck = new THREE.Vector3();
    const spot = new THREE.Vector3();
    const boatPos = this.boat.group.position;
    this.passengers.people.forEach((person, k) => {
      const [dx, dy, dz] = DECK_SPOTS[k] as [number, number, number];
      deck.set(dx, dy, dz);
      this.boat.group.localToWorld(deck);
      const [lat, along] = PASSENGER_SPOTS[k] as [number, number];
      spot.set(edge + lat, 0.46, along);
      this.dockCrowd.group.localToWorld(spot);
      const q = smooth((progress - k * 0.2) / 0.5);
      if (q <= 0) {
        person.group.position.copy(deck);
        person.group.rotation.y = this.boat.group.rotation.y;
        person.group.visible = this.boat.group.visible;
        person.update(time, false);
        return;
      }
      person.group.visible = true;
      person.group.position.lerpVectors(deck, spot, q);
      if (q < 1) {
        person.group.position.y += Math.sin(q * Math.PI) * 0.18 + Math.abs(Math.sin(q * 22)) * 0.05;
        person.lookAt(spot.x, spot.z);
        person.update(time, false);
      } else {
        person.lookAt(boatPos.x, boatPos.z);
        person.update(time, cheering);
      }
    });
  }

  /** The time the last update ran at. */
  get time(): number {
    return this.lastTime;
  }
}
