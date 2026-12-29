import * as THREE from 'three';
import type { Config } from '../core/config';
import type { Game } from '../core/game';
import type { TrackPoint } from '../core/lockRun';
import { stretchesMoving, takesOf, wornLines } from '../core/pathStretches';
import { createQuay, createStoneBanks } from './masonry';
import { quaySide } from '../core/quayLink';
import {
  createDockCrowd,
  createPassengers,
  createVillagers,
  PASSENGER_SPOTS,
  quayEdge,
  type Crowd,
} from './people';
import { ModelSides } from './modelSides';
import { PathBridges } from './pathBridges';
import { Hachures } from './hachures';
import { INK, inkOf } from './surveyGuide';
import { RetainingWalls } from './retainingWalls';
import { HoverShimmer } from './shimmer';
import { BOAT_SINK, BoatModel, LockStructure } from './structures';
import { ReachWash } from './reachWash';
import { TerrainMesh } from './terrainMesh';
import { FlowerField } from './flowers';
import { GrassField } from './grass';
import { PaperCutouts } from './paperCutouts';
import { flowerPaper } from './flowerDrawings';
import { treePaper } from './treeDrawings';
import { TreeField } from './trees';
import { SurveySheet } from './surveySheet';
import { createVillage, GreenPath } from './village';
import { paintedLight } from './sunlit';
import type { View } from './view';
import { CanalWater } from './waterMesh';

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
  /** The survey the map's model sits on, and the model's cut face. Neither can be picked. */
  readonly sheet: SurveySheet;
  readonly sides: ModelSides;
  readonly lock: LockStructure;
  readonly water: CanalWater;
  readonly walls: RetainingWalls;
  /** The slopes the survey line would need, in ink strokes on the land. */
  readonly hachures: Hachures;
  readonly boat = new BoatModel();
  /** Every tree on the map, which are chopped down when a canal runs through them. */
  readonly trees: TreeField;
  /** The items the survey line would clear, drawn on paper: one view per kind. */
  readonly paper: PaperCutouts[];
  /** The land the survey line can reach, washed in parchment while the end is held on touch. */
  readonly reach: ReachWash;
  /** Patches of wildflowers, which wilt away when a canal runs through them. */
  readonly flowers: FlowerField;
  /** Grass tufts over the open land, gone wherever the works change the ground. */
  readonly grass: GrassField;
  readonly quay: THREE.Object3D;
  readonly villageGroup: THREE.Group;
  private readonly greenPath: GreenPath;
  /** The people waiting on the quay, who cheer when the boat docks. */
  readonly dockCrowd: Crowd;
  readonly villagers: Crowd;
  /** The boat's passengers, who walk ashore at the dock. */
  readonly passengers: Crowd;
  private readonly shimmers: Record<HoverTarget, HoverShimmer>;
  private hover: HoverTarget | null = null;
  private boatShift = 0;
  /** The width and revision the village path was last painted at. */
  private pathWidth = -1;
  private pathRevision = -1;
  private pathScar = -1;
  private pathRise = -1;
  private pathBeats = 0;
  /** True while a re-route of the path is still being laid, so it is painted every frame. */
  private pathMoving = false;
  /** The bridges that carry the village path over the dug canal. */
  readonly pathBridges: PathBridges;
  private lastTime = 0;
  /** Everything drawn that changes, updated in this order each frame. */
  private readonly views: View[];

  constructor(
    scene: THREE.Scene,
    readonly game: Game,
    private readonly cfg: Config,
  ) {
    const { map } = game.site;
    this.terrain = new TerrainMesh(map.hm, map.seed);
    this.sheet = new SurveySheet(game.site, cfg);
    this.sides = new ModelSides(game.site, cfg);
    this.reach = new ReachWash(this.terrain.mesh.geometry);
    this.paintPath(0);
    this.lock = new LockStructure(map.lock.pos, map.lock.dir, map.H);
    const stonework = this.buildStonework(game, cfg);
    this.quay = stonework.quay;
    this.group.add(...stonework.objects);
    this.greenPath = new GreenPath(map.village);
    this.villageGroup = createVillage(map.village, this.greenPath);
    this.trees = new TreeField(game.site, () => game.surveyClearing.marked.trees);
    this.flowers = new FlowerField(game.site, () => game.surveyClearing.marked.flowers);
    this.grass = new GrassField(game.site, cfg);
    this.paper = [treePaper(game.site), flowerPaper(game.site)].map(
      (s) => new PaperCutouts(s, () => game.surveyClearing),
    );
    this.group.add(
      this.trees.group,
      this.flowers.group,
      this.grass.group,
      ...this.paper.map((p) => p.group),
    );
    this.group.add(this.villageGroup);
    this.dockCrowd = createDockCrowd(map.dock.pos, map.dock.dir, map.H, cfg.canal.width / 2);
    this.villagers = createVillagers(map.village);
    this.passengers = createPassengers();
    this.group.add(this.dockCrowd.group, this.villagers.group, this.passengers.group);
    this.water = new CanalWater(game, cfg);
    this.walls = new RetainingWalls(game);
    this.hachures = new Hachures(map.hm, INK.valid);
    this.pathBridges = new PathBridges(game.site.footpath, map.seed, game.site);
    this.group.add(
      this.terrain.mesh,
      this.sheet.group,
      this.sides.group,
      this.reach.mesh,
      this.lock.group,
      this.water.group,
      this.walls.mesh,
      this.hachures.mesh,
      this.pathBridges.group,
      this.boat.group,
    );
    this.shimmers = {
      lock: new HoverShimmer([this.lock.group, this.boat.group]),
      dock: new HoverShimmer([this.quay]),
      village: new HoverShimmer([this.villageGroup]),
    };
    // The views, and World's own work that ties several things together: repainting the path
    // into the ground, floating the boat, and the people on the quay cheering it in.
    this.views = [
      paintedLight,
      this.terrain,
      this.sheet,
      this.sides,
      this.reach,
      {
        update: ({ cfg, gameTime }) => {
          if (
            cfg.path.width !== this.pathWidth ||
            cfg.path.scarStrength !== this.pathScar ||
            cfg.canal.wallRise !== this.pathRise ||
            cfg.bridge.buildTime !== this.pathBeats ||
            game.site.footpath.revision !== this.pathRevision ||
            this.pathMoving
          )
            this.paintPath(gameTime);
        },
      },
      this.greenPath,
      this.pathBridges,
      this.lock,
      { update: ({ time }) => this.dockCrowd.update(time, this.cheering) },
      { update: ({ time }) => this.villagers.update(time, false) },
      this.water,
      this.walls,
      {
        update: () => this.hachures.update(game.surveySlopes, inkOf(game.survey?.status ?? 'none')),
      },
      this.trees,
      this.flowers,
      this.grass,
      ...this.paper,
      { update: ({ time, dt }) => this.placeBoat(time, dt) },
      { update: ({ time }) => this.updatePassengers(time, this.cheering) },
      ...Object.values(this.shimmers),
    ];
    scene.add(this.group);
    this.placeBoat(0, 0);
  }

  /** The people on the quay cheer while the boat is moored and as it leaves. */
  private get cheering(): boolean {
    const phase = this.game.lockRun.boat.phase;
    return phase === 'moored' || phase === 'departing';
  }

  /**
   * Paint the village path, as it shows at `time`, into the ground at the configured width: its
   * line, less what the masons have yet to lay, and the scars of its old lines. While a re-route
   * is being laid it is painted again every frame.
   */
  private paintPath(time: number): void {
    const { footpath } = this.game.site;
    const { path, canal } = this.cfg;
    const takes = takesOf(this.cfg);
    this.pathWidth = path.width;
    this.pathScar = path.scarStrength;
    this.pathRise = canal.wallRise;
    this.pathBeats = takes.bridge;
    this.pathRevision = footpath.revision;
    this.pathMoving = stretchesMoving(footpath.stretches, time, takes);
    const lines = wornLines(footpath.points, footpath.stretches, time, takes, path.scarStrength);
    this.terrain.setPath(lines, this.pathWidth);
  }

  /**
   * Stone-lined banks along the supply and outflow canals, unbroken to the map edge and open to
   * the sky, and the quay.
   */
  private buildStonework(
    game: Game,
    cfg: Config,
  ): { objects: THREE.Object3D[]; quay: THREE.Object3D } {
    const { map } = game.site;
    const style = { halfWidth: cfg.canal.width / 2, level: map.H, depth: cfg.canal.depth };
    const objects: THREE.Object3D[] = [
      createStoneBanks(map.feeder, style),
      createStoneBanks(map.outflow, style),
    ];
    const quay = createQuay(map.dock.pos, map.dock.dir, map.H, style.halfWidth);
    objects.push(quay);
    return { objects, quay };
  }

  update(
    dt: number,
    time: number,
    contourAlpha: number,
    eye?: { x: number; y: number; z: number },
  ): void {
    this.lastTime = time;
    const frame = { dt, time, gameTime: this.game.time, cfg: this.cfg, contourAlpha, eye };
    for (const v of this.views) v.update(frame);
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
    return this.game.lockRun.pointAt(s);
  }

  dispose(): void {
    this.reach.dispose();
    this.terrain.dispose();
    this.sheet.dispose();
    this.sides.dispose();
    this.water.dispose();
    this.walls.dispose();
    this.hachures.dispose();
    this.pathBridges.dispose();
    this.greenPath.dispose();
    this.trees.dispose();
    for (const p of this.paper) p.dispose();
    this.flowers.dispose();
    this.grass.dispose();
    for (const s of Object.values(this.shimmers)) s.dispose();
    this.group.removeFromParent();
  }

  private placeBoat(time: number, dt: number): void {
    const { game } = this;
    const prof = game.lockRun.profile();
    const tp = this.pointAt(game.lockRun.boat.s);
    let y = this.game.site.map.H - BOAT_SINK;
    if (prof && tp.sample >= 0) {
      const bedY = (i: number): number => prof.bed[i] as number;
      const i0 = Math.max(0, tp.sample);
      const i1 = Math.min(prof.bed.length - 1, tp.sample + 1);
      const f = tp.sample < 0 ? 0 : tp.t;
      const by = bedY(i0) + (bedY(Math.max(i1, 0)) - bedY(i0)) * f;
      y = Math.max(prof.level - BOAT_SINK, by);
    }
    // Moored, the boat edges across to the quay so the passengers can step ashore.
    const moored = game.lockRun.boat.phase === 'moored';
    const target = moored ? MOOR_SHIFT : 0;
    this.boatShift += (target - this.boatShift) * Math.min(1, dt * 2.5);
    // Always toward the quay, whichever way the line came in.
    const quay = quaySide(game.site.map.dock.dir);
    const at = {
      x: tp.pt.x + quay.x * this.boatShift,
      z: tp.pt.z + quay.z * this.boatShift,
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
