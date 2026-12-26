import { describe, expect, it } from 'vitest';
import type { Change } from '../src/core/changes';
import { DEFAULT_CONFIG, cloneConfig } from '../src/core/config';
import { GRID_N, type Pt } from '../src/core/heightmap';
import { LineJob } from '../src/core/lineJob';
import type { MapData } from '../src/core/mapgen';
import { planRoute } from '../src/core/routePlanner';
import { Site } from '../src/core/site';
import { copyMap, makeGame, sharedMap, raiseWalls } from './helpers';

const cfg = cloneConfig(DEFAULT_CONFIG);

/** A bare seed-7 map, free to change, with no woods, flowers or village path. */
const bareMap = (): MapData =>
  copyMap(
    sharedMap(7, GRID_N, {
      treeDensity: 0,
      flowerDensity: 0,
      path: { ...cfg.path, enabled: false },
    }),
  );

/** A line planned `ahead` units from the canal end along the lock's heading. */
const lineAhead = (site: Site, ahead: number): Pt[] => {
  const end = site.path.end as Pt;
  const h = site.map.lock.dir;
  return planRoute(site.route, { x: end.x + h.x * ahead, z: end.z + h.z * ahead }).points;
};

/** Work the job in 0.1 s steps until it is done. Returns each phase it passed through. */
const run = (job: LineJob): string[] => {
  const phases: string[] = [job.phase];
  for (let time = 0.1; time < 500; time += 0.1) {
    if (job.update(0.1, time)) return phases;
    if (phases[phases.length - 1] !== job.phase) phases.push(job.phase);
  }
  throw new Error('the job never finished');
};

/** Undo a job's changes, last first. */
const revert = (job: LineJob, site: Site): void => {
  const changes = job.changes() as Change[];
  for (let i = changes.length - 1; i >= 0; i--) (changes[i] as Change).revert(site);
};

describe('line job, without the game loop', () => {
  it('digs at once when nothing is in the way, then is done (digging AC-2)', () => {
    const site = new Site(bareMap(), cfg);
    const points = lineAhead(site, 14);
    const before = site.path.length;
    const job = new LineJob(points, site, cfg, {}, 0);
    expect(run(job)).toEqual(['digging']);
    expect(site.path.length).toBe(before + points.length);
    revert(job, site);
    expect(site.path.length).toBe(before);
  });

  it('clears what is in the way first, and its undo grows it back (nature AC-4, AC-6)', () => {
    const map = bareMap();
    const probe = new Site(copyMap(map), cfg);
    const points = lineAhead(probe, 14);
    const on = points[6] as Pt;
    map.trees.push({ x: on.x, z: on.z + 0.3, seed: 3 });
    const site = new Site(map, cfg);
    const standing = site.nature.standingTrees;
    const events: string[] = [];
    const job = new LineJob(
      points,
      site,
      cfg,
      {
        onClearStart: (c) => events.push(`clear ${c.trees} trees`),
        onClearDone: () => events.push('cleared'),
      },
      0,
    );
    expect(job.phase).toBe('clearing');
    expect(job.focus(0)).not.toBeNull();
    expect(job.flagLine.from).toBe(0);
    expect(run(job)).toEqual(['clearing', 'digging']);
    expect(events).toEqual(['clear 1 trees', 'cleared']);
    expect(site.nature.standingTrees).toBe(standing - 1);
    revert(job, site);
    expect(site.nature.standingTrees).toBe(standing);
  });

  it('has the masons build after the dig, and only then is done (walls AC-3)', () => {
    const { game } = makeGame(7);
    raiseWalls(game);
    const site = game.site;
    const job = new LineJob(lineAhead(site, 40), site, cfg, {}, 0);
    expect(run(job)).toEqual(['digging', 'building']);
    expect(site.walls.runs.length).toBeGreaterThan(0);
    expect(job.flagLine.points).toEqual([]);
    revert(job, site);
    expect(site.walls.runs.length).toBe(0);
  });
});
