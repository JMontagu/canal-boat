import { builtWalls } from '../src/core/changes';
import { DEFAULT_CONFIG, cloneConfig, type Config } from '../src/core/config';
import { Game } from '../src/core/game';
import type { Pt } from '../src/core/heightmap';
import { GRID_N, Heightmap } from '../src/core/heightmap';
import { generateMap, type MapData, type MapOptions } from '../src/core/mapgen';
import type { WallSeg } from '../src/core/retaining';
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

/**
 * Have the masons raise a wall along the left bank of every line dug from now on, whatever the
 * land, for tests of how walls are built, drawn and undone.
 */
export function raiseWalls(game: Game): void {
  game.site.planners.push((line) => {
    const walls: WallSeg[] = [];
    for (let i = Math.max(0, line.from - 1); i < line.to - 1; i++)
      walls.push({ i, side: 1, top: line.H + 0.2, bottom: line.H - 1.3, t0: 0 });
    return {
      items: walls,
      place: () => {
        line.target.walls.push(...walls);
        return builtWalls(walls);
      },
    };
  });
}

/** Start a survey from the canal end toward a point `ahead` units along the lock's heading. */
export function surveyTo(game: Game, ahead: number): void {
  const end = game.site.path.end as Pt;
  const h = game.site.map.lock.dir;
  game.beginSurvey(end);
  game.updateSurvey({ x: end.x + h.x * ahead, z: end.z + h.z * ahead });
}

/** A game with a first stretch of canal dug and a wall built along its left bank. */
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
