import type { Planner } from './buildQueue';
import { CanalPath, type Pile } from './canal';
import type { ChangeTarget } from './changes';
import { NatureState } from './clearing';
import type { Config } from './config';
import type { CrewSite } from './digCrew';
import { FootPath } from './footpath';
import { dist } from './geometry';
import type { Heightmap, Pt } from './heightmap';
import { OUTFLOW_CONNECT, type MapData } from './mapgen';
import { bridgeWorks } from './pathBridges';
import { Pound } from './pound';
import { HoldingWalls, wallWorks } from './retaining';
import { RevisedList } from './revised';
import type { RouteContext } from './routePlanner';

/** The ground the stonework of the lock and of the dock takes. No slope may reach it. */
const LOCK_GROUND = 4;
const DOCK_GROUND = 4;

/**
 * The map and everything the player's works change on it: the ground, the dug canal, the spoil,
 * the retaining walls, the trees and flowers, and the village path with its bridges. It holds no
 * rules about when things happen; the crew, the masons and undo change it.
 */
export class Site implements ChangeTarget, CrewSite {
  readonly path = new CanalPath();
  /** The canal's level, and the ground shaped to hold its water. */
  readonly pound: Pound;
  readonly piles = new RevisedList<Pile>();
  /** The walls that hold the canal's slopes off what must stay. */
  readonly walls = new HoldingWalls(() => this.pound.holdingWalls);
  /** The trees and flowers, and how far each is from being cleared. */
  readonly nature: NatureState;
  /** The village path as it is now, re-routed over its bridges. Empty when there is none. */
  readonly footpath: FootPath;
  /** What the masons build after each dug line: holding walls, and path bridges if there is a path. */
  readonly planners: Planner[];

  constructor(
    readonly map: MapData,
    private readonly cfg: Config,
  ) {
    this.nature = new NatureState(map.trees, map.flowers, cfg);
    this.footpath = new FootPath(map.path?.points ?? []);
    this.planners = map.path ? [wallWorks, bridgeWorks(map)] : [wallWorks];
    for (const s of map.stub) this.path.push(s);
    this.pound = new Pound(
      map.hm,
      this.path,
      map.H,
      cfg,
      {
        houses: map.village.houses,
        canals: [map.chamber, map.feeder, map.outflow],
        discs: [
          { at: map.lock.pos, radius: LOCK_GROUND },
          { at: map.dock.pos, radius: DOCK_GROUND },
        ],
      },
      this.footpath,
    );
  }

  get hm(): Heightmap {
    return this.map.hm;
  }

  /** The dock's snap point, where the dug canal joins the outflow canal. */
  get dockPoint(): Pt {
    return this.map.outflow[0] as Pt;
  }

  /** True when the end of the dug canal is joined to the outflow canal at the dock. */
  get connectedToDock(): boolean {
    const end = this.path.end;
    return end !== null && dist(end, this.dockPoint) <= OUTFLOW_CONNECT;
  }

  /** What the route planner plans against: the canal so far, the map and the settings. */
  get route(): RouteContext {
    return { samples: this.path.samples, map: this.map, cfg: this.cfg };
  }

  /**
   * Goes up whenever anything the works change goes up: the canal, the spoil, the walls, the trees
   * and flowers, or the village path. The ground changes only with the canal and
   * the settings that shape it.
   */
  get revision(): number {
    return (
      this.path.revision +
      this.pound.revision +
      this.piles.revision +
      this.walls.revision +
      this.nature.revision +
      this.footpath.revision
    );
  }
}
