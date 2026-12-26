import { CanalWorks } from '../src/core/canalWorks';
import { DEFAULT_CONFIG, cloneConfig, type Config } from '../src/core/config';
import { edgeOf } from '../src/core/earthworks';
import { Game } from '../src/core/game';
import type { Pt } from '../src/core/heightmap';
import { GRID_N, Heightmap } from '../src/core/heightmap';
import { generateMap, type House, type MapData, type MapOptions } from '../src/core/mapgen';
import type { HoldingPost } from '../src/core/retaining';
import type { Frame } from '../src/view/view';

/** Generated maps, by seed, grid size and options. Each test file has its own. */
const generated = new Map<string, MapData>();

function generateOnce(seed: number, n: number, opts: MapOptions): MapData {
  const key = JSON.stringify([seed, n, opts]);
  let m = generated.get(key);
  if (!m) {
    m = deepFreeze(generateMap(seed, n, opts));
    generated.set(key, m);
  }
  return m;
}

/** Freeze every plain object and array in `o`, so a test that changes a shared map fails loudly. */
function deepFreeze<T>(o: T): T {
  if (o === null || typeof o !== 'object' || ArrayBuffer.isView(o) || Object.isFrozen(o)) return o;
  // The heightmap marks the rectangle it has to re-upload, so it stays unfrozen.
  if (o instanceof Heightmap) return o;
  for (const v of Object.values(o)) deepFreeze(v);
  return Object.freeze(o);
}

/**
 * A generated map shared by every test in this file that asks for the same seed, grid and
 * options, so it is generated once. Read it, never change it: everything but the heightmap is
 * frozen. For a map to change, use `makeGame` or `copyMap`.
 */
export function sharedMap(seed: number, n = GRID_N, opts: MapOptions = {}): MapData {
  return generateOnce(seed, n, opts);
}

/** A deep copy of a map, free to change. */
export function copyMap(m: MapData): MapData {
  const c = structuredClone(m);
  Object.setPrototypeOf(c.hm, Heightmap.prototype);
  return c;
}

/**
 * A game on a seeded map. Woodland, wildflowers and the village path are off unless a test asks
 * for them with `tweak`, so a canal dug in a test does not have to clear its way first.
 */
export function makeGame(
  seed = 7,
  tweak?: (c: Config) => void,
): { game: Game; cfg: Config; map: MapData } {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  cfg.nature.treeDensity = 0;
  cfg.nature.flowerDensity = 0;
  cfg.path.enabled = false;
  tweak?.(cfg);
  // The map is generated once per file and copied, since the game and the test may change it.
  const map = copyMap(
    generateOnce(seed, GRID_N, {
      treeDensity: cfg.nature.treeDensity,
      flowerDensity: cfg.nature.flowerDensity,
      path: cfg.path,
    }),
  );
  return { game: new Game(map, cfg), cfg, map };
}

/** Let the crew and the masons work until the approved survey line has been dug and walled. */
export function finishDig(game: Game, maxSeconds = 300): void {
  for (
    let t = 0;
    t < maxSeconds &&
    (game.phase === 'clearing' || game.phase === 'digging' || game.phase === 'building');
    t += 0.1
  ) {
    game.update(0.1);
  }
}

/**
 * One full cycle as a player does it: pick up the canal end, lay a survey line toward `target`,
 * approve it and wait for the canal to be dug. Returns the plan's status.
 */
export function surveyDig(game: Game, target: Pt): string {
  const end = game.site.path.end as Pt;
  if (!game.beginSurvey(end)) return 'none';
  const plan = game.updateSurvey(target);
  const status = plan?.status ?? 'none';
  if (!game.approveSurvey()) {
    game.cancelSurvey();
    return status;
  }
  finishDig(game);
  return status;
}

/** Dig toward each of the points in turn, a short survey line at a time. Returns samples added. */
export function dig(game: Game, points: Pt[]): number {
  const before = game.site.path.length;
  for (let i = 5; i < points.length; i += 6) surveyDig(game, points[i] as Pt);
  const last = points[points.length - 1];
  if (last) surveyDig(game, last);
  return game.site.path.length - before;
}

export function straightLine(game: Game): Pt[] {
  const end = game.site.path.end as Pt;
  const b = game.site.map.dock.pos;
  const steps = Math.ceil(Math.hypot(b.x - end.x, b.z - end.z));
  return Array.from({ length: steps + 1 }, (_, i) => ({
    x: end.x + ((b.x - end.x) * i) / steps,
    z: end.z + ((b.z - end.z) * i) / steps,
  }));
}

/** Run the game forward until the water has settled and the boat has stopped. */
export function settle(game: Game, maxSeconds = 120): void {
  const dt = 1 / 30;
  let still = 0;
  let lastS = -1;
  for (let t = 0; t < maxSeconds; t += dt) {
    game.update(dt);
    if (game.lockRun.water.state === 'full' && Math.abs(game.lockRun.boat.s - lastS) < 1e-9)
      still++;
    else still = 0;
    lastS = game.lockRun.boat.s;
    if (still > 5) return;
  }
}

/** Set the land across the canal's first stretch to `rise(u)` over the water, `u` units ahead. */
export function landAhead(game: Game, rise: (u: number, lat: number) => number): void {
  const { hm, map, path } = game.site;
  const end = path.end as Pt;
  const h = map.lock.dir;
  for (let idx = 0; idx < hm.original.length; idx++) {
    const x = hm.worldOf(idx % hm.n) - end.x;
    const z = hm.worldOf(Math.floor(idx / hm.n)) - end.z;
    const u = x * h.x + z * h.z;
    if (u < 0) continue;
    hm.original[idx] = map.H + rise(u, x * -h.z + z * h.x);
    hm.surface[idx] = hm.original[idx] as number;
  }
}

/** A hump or hollow `height` high between about 9 and 19 units ahead, level ground beyond. */
export const swell =
  (height: number) =>
  (u: number): number => {
    const ease = (t: number): number => {
      const c = Math.min(1, Math.max(0, t));
      return c * c * (3 - 2 * c);
    };
    return height * ease((u - 4) / 5) * ease((24 - u) / 5);
  };

/**
 * Put a house close on the right of the canal's first stretch, 12 units ahead of its end, where the
 * land lies `height` from the water, so a line dug past it needs a holding wall.
 */
export function raiseWalls(game: Game, height = -1.1): House {
  const { map, path } = game.site;
  landAhead(game, swell(height));
  const end = path.end as Pt;
  const h = map.lock.dir;
  const house: House = {
    x: end.x + h.x * 12 + h.z * 6.5,
    z: end.z + h.z * 12 - h.x * 6.5,
    yaw: Math.atan2(-h.z, h.x),
    w: 4.6,
    d: 3.6,
    kind: 'house',
    radius: 3.2,
    seed: 5,
  };
  map.village.houses.push(house);
  return house;
}

/** Every post of the holding walls, with when it starts to rise. */
export const wallPosts = (game: Game): Array<HoldingPost & { t0: number }> => {
  const { walls } = game.site;
  return walls.runs.flat().map((p) => ({ ...p, t0: walls.startOf(p.i) }));
};

/** Start a survey from the canal end toward a point `ahead` units along the lock's heading. */
export function surveyTo(game: Game, ahead: number): void {
  const end = game.site.path.end as Pt;
  const h = game.site.map.lock.dir;
  game.beginSurvey(end);
  game.updateSurvey({ x: end.x + h.x * ahead, z: end.z + h.z * ahead });
}

/** A game with a first stretch of canal dug past a house, held off it by a wall. */
export function walledGame(seed = 7): ReturnType<typeof makeGame> {
  const g = makeGame(seed);
  raiseWalls(g.game);
  surveyTo(g.game, 20);
  g.game.approveSurvey();
  finishDig(g.game);
  return g;
}

/**
 * A frame for updating one view in a test: all zero, with the default settings, unless given.
 * `nature` stands for the default settings with those nature settings.
 */
export function frame(f: Partial<Frame> & { nature?: Config['nature'] } = {}): Frame {
  const { nature, ...rest } = f;
  const cfg = rest.cfg ?? (nature ? { ...DEFAULT_CONFIG, nature } : DEFAULT_CONFIG);
  return { dt: 0, time: 0, gameTime: 0, contourAlpha: 0, ...rest, cfg };
}

/** A canal along `samples` with no slopes, as on level ground, for the path planner. */
export function levelWorks(samples: readonly Pt[], canal = DEFAULT_CONFIG.canal): CanalWorks {
  const edge = edgeOf(canal);
  return new CanalWorks(
    samples,
    samples.map(() => ({ left: edge, right: edge })),
    { level: 0, canal },
  );
}
