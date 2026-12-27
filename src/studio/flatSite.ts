import { cloneConfig, DEFAULT_CONFIG, type Config } from '../core/config';
import { Heightmap } from '../core/heightmap';
import type { MapData } from '../core/mapgen';
import type { Flower, TreeSpec } from '../core/nature';
import { Site } from '../core/site';

/** Grid points across the studio's flat ground, and their spacing: 64 units square. */
const N = 33;
const SPACING = 2;

/**
 * A `Site` on dead flat ground at height 0, with no canal, lock, village or path: only the trees
 * and flowers given. It lets the studio draw an entity with the game's own view classes, which
 * read a `Site`, away from everything else. Given a heightmap, the ground is that instead.
 */
export function flatSite(
  things: { trees?: TreeSpec[]; flowers?: Flower[] } = {},
  cfg: Config = cloneConfig(DEFAULT_CONFIG),
  hm = new Heightmap(N, SPACING),
): Site {
  const far = { x: 1e4, z: 1e4 };
  const along = { x: 1, z: 0 };
  const map: MapData = {
    seed: 0,
    hm,
    // The flat site has no country past its edges.
    ground: {
      seed: 0,
      H: 0,
      A: far,
      B: far,
      mid: far,
      villageCentre: far,
      feederLine: [],
      outflowLine: [],
      curve: [],
    },
    H: 0,
    lock: { pos: far, dir: along },
    dock: { pos: far, dir: along },
    stub: [],
    feeder: [],
    chamber: [],
    outflow: [],
    route: [],
    hill: far,
    village: { center: far, flatRadius: 0, level: 0, houses: [], trees: [], well: far, green: 0 },
    trees: things.trees ?? [],
    flowers: things.flowers ?? [],
    path: null,
  };
  return new Site(map, cfg);
}
