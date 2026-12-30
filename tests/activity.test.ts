import { LOCK_BOW } from '../src/core/boat';
import { describe, expect, it } from 'vitest';
import type { Activity } from '../src/core/activity';
import { DEFAULT_CONFIG, cloneConfig } from '../src/core/config';
import { dist } from '../src/core/geometry';
import { GRID_N, type Pt } from '../src/core/heightmap';
import { LineJob } from '../src/core/lineJob';
import { LockRun } from '../src/core/lockRun';
import { planRoute } from '../src/core/routePlanner';
import { Site } from '../src/core/site';
import { copyMap, dig, makeGame, sharedMap } from './helpers';

const cfg = cloneConfig(DEFAULT_CONFIG);

/** A line job `ahead` units from the canal end of a bare seed-7 site. */
function lineJob(ahead: number, events: { onDigDone?: () => void } = {}) {
  const site = new Site(
    copyMap(
      sharedMap(7, GRID_N, {
        treeDensity: 0,
        flowerDensity: 0,
        path: { ...cfg.path, enabled: false },
      }),
    ),
    cfg,
  );
  const end = site.path.end as Pt;
  const h = site.map.lock.dir;
  const points = planRoute(site.route, { x: end.x + h.x * ahead, z: end.z + h.z * ahead }).points;
  return { site, job: new LineJob(points, site, cfg, events, 0) };
}

describe('a line job, as an activity', () => {
  it('blocks editing, follows the canal end as it is dug, and tells when it is done', () => {
    let done = 0;
    const { site, job } = lineJob(14, { onDigDone: () => done++ });
    const a: Activity = job;
    expect(a.blocksEditing).toBe(true);
    let time = 0;
    let finished = false;
    while (!finished && time < 100) {
      time += 0.1;
      finished = a.update(0.1, time);
      if (!finished) expect(a.focus(time)).toEqual(site.path.end);
    }
    expect(finished).toBe(true);
    expect(done).toBe(1);
    expect(a.changes?.()?.length).toBeGreaterThan(0);
  });
});

describe('the lock run, as an activity', () => {
  it('is never done, blocks editing and follows the water and the boat only while there is water', () => {
    const { game, map } = makeGame(7);
    dig(game, map.route);
    let docked = 0;
    const run = new LockRun(map, cfg, { onDocked: () => docked++ });
    const a: Activity = run;
    expect(a.blocksEditing).toBe(false);
    expect(a.focus(0)).toBeNull();

    run.open(game.site.path.samples, true);
    expect(a.blocksEditing).toBe(true);
    let last = a.focus(0) as Pt;
    expect(last).toEqual(map.lock.pos);
    let moved = 0;
    for (let i = 0; i < 6000 && !run.docked; i++) {
      expect(a.update(1 / 30, i / 30)).toBe(false);
      const at = a.focus(i / 30) as Pt;
      // The boat's middle once it is under way, before that the water front.
      const middle = run.boat.s - cfg.boat.length / 2;
      const s = run.boat.s > LOCK_BOW + 0.5 ? middle : run.frontDist;
      expect(dist(at, run.pointAt(s).pt)).toBe(0);
      moved += dist(at, last);
      last = at;
    }
    expect(docked).toBe(1);
    expect(moved).toBeGreaterThan(20);

    run.close();
    for (let i = 0; i < 600 && run.water.state !== 'closed'; i++) a.update(1 / 30, 0);
    expect(a.blocksEditing).toBe(false);
    expect(a.focus(0)).toBeNull();
  });
});

describe('the game runs its activities', () => {
  it('is blocked and follows the work while a line is worked, then neither', () => {
    const { game } = makeGame(7);
    expect(game.blocked).toBe(false);
    expect(game.focus).toBeNull();
    const end = game.site.path.end as Pt;
    const h = game.site.map.lock.dir;
    game.beginSurvey(end);
    game.updateSurvey({ x: end.x + h.x * 14, z: end.z + h.z * 14 });
    const history = game.history.size;
    expect(game.approveSurvey()).toBe(true);
    expect(game.blocked).toBe(true);
    for (let i = 0; i < 2000 && game.working; i++) {
      game.update(0.1);
      if (game.working) expect(game.focus).toEqual(game.site.path.end);
    }
    expect(game.blocked).toBe(false);
    expect(game.focus).toBeNull();
    // The finished line's changes became one undo step.
    expect(game.history.size).toBe(history + 1);
  });
});
