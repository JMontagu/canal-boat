import { describe, expect, it, vi } from 'vitest';
import { DOCK_SNAP_RADIUS, END_SNAP_RADIUS, FLAG_EVERY } from '../src/core/routePlanner';
import { DEFAULT_CONFIG, cloneConfig } from '../src/core/config';
import { Game } from '../src/core/game';
import { GRID_N } from '../src/core/heightmap';
import { generateMap, STUB_SAMPLES } from '../src/core/mapgen';
import { cutHalfOf } from '../src/core/pathBridges';
import {
  dig,
  finishDig,
  makeGame,
  settle,
  straightLine,
  surveyDig,
  surveyTo,
  tilt,
} from './helpers';

describe('Game: surveying', () => {
  it('starts idle with the dry stub already in the path', () => {
    const { game } = makeGame();
    expect(game.phase).toBe('idle');
    expect(game.site.path.length).toBe(STUB_SAMPLES);
    expect(game.site.piles).toHaveLength(0);
    expect(game.flags()).toHaveLength(0);
  });

  it('only picks up the canal end when the cursor is on it', () => {
    const { game, map } = makeGame();
    const end = game.site.path.end as { x: number; z: number };
    expect(game.nearEnd(end)).toBe(true);
    expect(game.nearEnd({ x: end.x + END_SNAP_RADIUS + 0.5, z: end.z })).toBe(false);
    expect(game.beginSurvey(map.dock.pos)).toBe(false);
    expect(game.phase).toBe('idle');
    expect(game.beginSurvey({ x: end.x + 1, z: end.z })).toBe(true);
    expect(game.phase).toBe('surveying');
  });

  it('plants a flag every two units along the survey line, with the last at the target', () => {
    const { game } = makeGame(7);
    const end = game.site.path.end as { x: number; z: number };
    const h = game.site.map.lock.dir;
    game.beginSurvey(end);
    const target = { x: end.x + h.x * 20, z: end.z + h.z * 20 };
    const plan = game.updateSurvey(target);
    expect(plan?.status).toBe('ok');
    const flags = game.flags();
    expect(flags.length).toBe(Math.ceil((plan?.points.length ?? 0) / FLAG_EVERY));
    const last = flags[flags.length - 1] as { x: number; z: number };
    const lastPoint = plan?.points[plan.points.length - 1] as { x: number; z: number };
    expect(last).toEqual(lastPoint);
    for (let i = 1; i < flags.length - 1; i++) {
      const a = flags[i - 1] as { x: number; z: number };
      const b = flags[i] as { x: number; z: number };
      expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThan(1.7);
    }
  });

  it('digs nothing until the line is approved, and cancelling leaves the canal alone', () => {
    const { game } = makeGame(7);
    const end = game.site.path.end as { x: number; z: number };
    const h = game.site.map.lock.dir;
    const surface = new Float32Array(game.site.hm.surface);
    game.beginSurvey(end);
    game.updateSurvey({ x: end.x + h.x * 15, z: end.z + h.z * 15 });
    for (let i = 0; i < 50; i++) game.update(0.1);
    expect(game.site.path.length).toBe(STUB_SAMPLES);
    expect(Array.from(game.site.hm.surface)).toEqual(Array.from(surface));
    expect(game.cancelSurvey()).toBe(true);
    expect(game.phase).toBe('idle');
    expect(game.flags()).toHaveLength(0);
    expect(game.cancelSurvey()).toBe(false);
  });

  it('refuses to approve a line that cannot be dug, and keeps surveying', () => {
    const invalid = vi.fn();
    const { game } = makeGame(7);
    (game.events as { onInvalid?: () => void }).onInvalid = invalid;
    const end = game.site.path.end as { x: number; z: number };
    const h = game.site.map.lock.dir;
    game.beginSurvey(end);
    game.updateSurvey({ x: end.x - h.x * 6, z: end.z - h.z * 6 });
    expect(game.survey?.status).toBe('tooTight');
    expect(game.approveSurvey()).toBe(false);
    expect(invalid).toHaveBeenCalledTimes(1);
    expect(game.phase).toBe('surveying');
    game.updateSurvey({ x: end.x + h.x * 300, z: end.z + h.z * 300 });
    expect(game.survey?.status).toBe('blocked');
    expect(game.approveSurvey()).toBe(false);
  });

  it('cannot survey from the end while water is in the canal', () => {
    const blocked = vi.fn();
    const { game, map } = makeGame(7);
    (game.events as { onBlocked?: () => void }).onBlocked = blocked;
    dig(game, map.route.slice(0, 12));
    game.toggleLock();
    expect(game.beginSurvey(game.site.path.end as { x: number; z: number })).toBe(false);
    expect(blocked).toHaveBeenCalled();
    expect(game.phase).toBe('idle');
  });

  it('snaps the survey target onto the dock when the cursor is near it', () => {
    const { game, map } = makeGame(7);
    game.beginSurvey(game.site.path.end as { x: number; z: number });
    const near = { x: map.dock.pos.x + DOCK_SNAP_RADIUS - 0.5, z: map.dock.pos.z };
    expect(game.snapTarget(near)).toEqual(game.site.dockPoint);
    expect(game.updateSurvey(near)?.target).toEqual(game.site.dockPoint);
    const far = { x: map.dock.pos.x + DOCK_SNAP_RADIUS + 1, z: map.dock.pos.z };
    expect(game.snapTarget(far)).toEqual(far);
  });

  it('surveying is only possible from the canal end, never across the lock', () => {
    const { game, map } = makeGame(7);
    game.beginSurvey(game.site.path.end as { x: number; z: number });
    const plan = game.updateSurvey(map.lock.pos);
    expect(plan?.status).not.toBe('ok');
    expect(game.approveSurvey()).toBe(false);
  });
});

describe('Game: digging the approved line', () => {
  function approved(
    seed = 7,
    ahead = 18,
  ): ReturnType<typeof makeGame> & { target: { x: number; z: number } } {
    const g = makeGame(seed);
    const end = g.game.site.path.end as { x: number; z: number };
    const h = g.game.site.map.lock.dir;
    const target = { x: end.x + h.x * ahead, z: end.z + h.z * ahead };
    g.game.beginSurvey(end);
    g.game.updateSurvey(target);
    return { ...g, target };
  }

  it('starts digging on approval, at the digging speed, from the canal end', () => {
    const { game, cfg } = approved();
    const planned = game.survey?.points ?? [];
    expect(game.approveSurvey()).toBe(true);
    expect(game.phase).toBe('digging');
    expect(game.site.path.length).toBe(STUB_SAMPLES);
    game.update(1);
    const added = game.site.path.length - STUB_SAMPLES;
    expect(added).toBe(Math.floor(cfg.canal.digSpeed / 0.5));
    expect(game.site.path.samples[STUB_SAMPLES]).toEqual(planned[0]);
  });

  it('digs exactly the surveyed line and then returns to idle', () => {
    const { game } = approved();
    const planned = game.survey?.points ?? [];
    game.approveSurvey();
    finishDig(game);
    expect(game.phase).toBe('idle');
    expect(game.site.path.samples.slice(STUB_SAMPLES)).toEqual(planned);
    const mid = planned[Math.floor(planned.length / 2)] as { x: number; z: number };
    expect(
      game.site.hm.groundAt(mid.x, mid.z) - game.site.hm.surfaceAt(mid.x, mid.z),
    ).toBeGreaterThan(0.9);
  });

  it('removes flags as the canal reaches them', () => {
    const { game } = approved();
    game.approveSurvey();
    const counts: number[] = [game.flags().length];
    for (let i = 0; i < 40 && game.phase === 'digging'; i++) {
      game.update(0.25);
      counts.push(game.flags().length);
    }
    expect(counts[0]).toBeGreaterThan(5);
    for (let i = 1; i < counts.length; i++)
      expect(counts[i] as number).toBeLessThanOrEqual(counts[i - 1] as number);
    expect(counts[counts.length - 1]).toBe(0);
    const mid = Math.floor(counts.length / 2);
    expect(counts[mid] as number).toBeLessThan(counts[0] as number);
    expect(counts[mid] as number).toBeGreaterThan(0);
  });

  it('does not dig faster than the digging speed, however long the frame', () => {
    const { game, cfg } = approved(7, 30);
    game.approveSurvey();
    game.update(0.5);
    expect(game.site.path.length - STUB_SAMPLES).toBeLessThanOrEqual(
      Math.ceil((cfg.canal.digSpeed * 0.5) / 0.5),
    );
  });

  it('digs faster when the digging speed is raised', () => {
    const slow = approved();
    const fast = (() => {
      const g = makeGame(7, (c) => {
        c.canal.digSpeed = 40;
      });
      const end = g.game.site.path.end as { x: number; z: number };
      const h = g.game.site.map.lock.dir;
      g.game.beginSurvey(end);
      g.game.updateSurvey({ x: end.x + h.x * 18, z: end.z + h.z * 18 });
      return g;
    })();
    slow.game.approveSurvey();
    fast.game.approveSurvey();
    slow.game.update(0.5);
    fast.game.update(0.5);
    expect(fast.game.site.path.length).toBeGreaterThan(slow.game.site.path.length);
  });

  it('blocks the lock, undo, redo and a new survey while the crew digs', () => {
    const blocked = vi.fn();
    const { game } = approved();
    (game.events as { onBlocked?: () => void }).onBlocked = blocked;
    game.approveSurvey();
    game.update(0.2);
    expect(game.blocked).toBe(true);
    expect(game.toggleLock()).toBe('ignored');
    expect(game.undo()).toBe(false);
    expect(game.redo()).toBe(false);
    expect(game.beginSurvey(game.site.path.end as { x: number; z: number })).toBe(false);
    expect(blocked).toHaveBeenCalled();
    expect(game.lockRun.water.state).toBe('closed');
  });

  it('fires the dig events', () => {
    const start = vi.fn();
    const done = vi.fn();
    const dug = vi.fn();
    const { game } = approved();
    Object.assign(game.events, { onDigStart: start, onDigDone: done, onDig: dug });
    game.approveSurvey();
    expect(start).toHaveBeenCalledTimes(1);
    finishDig(game);
    expect(done).toHaveBeenCalledTimes(1);
    expect(dug.mock.calls.length).toBe(game.site.path.length - STUB_SAMPLES);
  });

  it('leaves decorative spoil piles at the clearance beside the canal', () => {
    const { game, cfg, map } = makeGame(7);
    dig(game, map.route.slice(0, 24));
    expect(game.site.piles.length).toBeGreaterThan(2);
    const min = cfg.canal.width / 2 + cfg.canal.spoilClearance;
    for (const p of game.site.piles) {
      const d = Math.min(...game.site.path.samples.map((s) => Math.hypot(s.x - p.x, s.z - p.z)));
      expect(d).toBeGreaterThan(min);
    }
  });

  it('can chain several survey lines end to end', () => {
    const { game, map } = makeGame(7);
    for (const i of [8, 20, 34])
      expect(surveyDig(game, map.route[i] as { x: number; z: number })).toBe('ok');
    expect(game.site.path.length).toBeGreaterThan(STUB_SAMPLES + 50);
    expect(game.history.size).toBe(3);
  });

  it('opening the lock while surveying cancels the survey', () => {
    const { game } = makeGame(7);
    game.beginSurvey(game.site.path.end as { x: number; z: number });
    game.toggleLock();
    expect(game.phase).toBe('idle');
    expect(game.lockRun.water.state).toBe('filling');
  });
});

describe('Game: undo and redo', () => {
  it('undoes a whole surveyed line at once, restoring terrain, path and piles exactly', () => {
    const { game, map } = makeGame();
    const before = new Float32Array(game.site.hm.surface);
    surveyDig(game, map.route[10] as { x: number; z: number });
    expect(game.site.path.length).toBeGreaterThan(STUB_SAMPLES + 10);
    expect(game.undo()).toBe(true);
    expect(game.site.path.length).toBe(STUB_SAMPLES);
    expect(game.site.piles).toHaveLength(0);
    expect(Array.from(game.site.hm.surface)).toEqual(Array.from(before));
  });

  it('redo puts the line back', () => {
    const { game, map } = makeGame();
    surveyDig(game, map.route[12] as { x: number; z: number });
    const dug = new Float32Array(game.site.hm.surface);
    const len = game.site.path.length;
    const piles = game.site.piles.length;
    game.undo();
    expect(game.redo()).toBe(true);
    expect(game.site.path.length).toBe(len);
    expect(game.site.piles).toHaveLength(piles);
    expect(Array.from(game.site.hm.surface)).toEqual(Array.from(dug));
  });

  it('steps back through every approved line, with no limit', () => {
    const { game, map } = makeGame();
    for (const i of [6, 14, 22, 30]) surveyDig(game, map.route[i] as { x: number; z: number });
    let n = 0;
    while (game.undo()) n++;
    expect(n).toBe(4);
    expect(game.site.path.length).toBe(STUB_SAMPLES);
    expect(game.undo()).toBe(false);
  });

  it('a new line clears redo', () => {
    const { game, map } = makeGame();
    surveyDig(game, map.route[10] as { x: number; z: number });
    game.undo();
    surveyDig(game, map.route[10] as { x: number; z: number });
    expect(game.redo()).toBe(false);
  });

  it('undo-redo AC-3: undo cancels a survey in progress and keeps the dug canal', () => {
    const { game, map } = makeGame();
    surveyDig(game, map.route[10] as { x: number; z: number });
    const dug = game.site.path.length;
    const revision = game.site.revision;
    game.beginSurvey(game.site.path.end as { x: number; z: number });
    expect(game.undo()).toBe(true);
    expect(game.phase).toBe('idle');
    expect(game.site.path.length).toBe(dug);
    expect(game.site.revision).toBe(revision);
    expect(game.history.canUndo).toBe(true);
    // A second press then takes back the last line.
    expect(game.undo()).toBe(true);
    expect(game.site.path.length).toBe(STUB_SAMPLES);
  });
});

describe('Game: the lock', () => {
  it('opens and closes, and blocks digging and undo while water is in the canal', () => {
    const blocked = vi.fn();
    const { game, map } = makeGame();
    (game.events as { onBlocked?: () => void }).onBlocked = blocked;
    dig(game, map.route.slice(0, 10));
    expect(game.toggleLock()).toBe('opened');
    expect(game.blocked).toBe(true);
    const end = game.site.path.end as { x: number; z: number };
    expect(game.beginSurvey(end)).toBe(false);
    expect(game.undo()).toBe(false);
    expect(game.redo()).toBe(false);
    expect(blocked).toHaveBeenCalledTimes(3);
    expect(game.toggleLock()).toBe('closed');
    expect(game.toggleLock()).toBe('ignored');
    for (let i = 0; i < 300; i++) game.update(1 / 30);
    expect(game.blocked).toBe(false);
    expect(game.beginSurvey(end)).toBe(true);
  });

  it('closing the lock returns the boat to the lock and the canal to dry', () => {
    const { game, map } = makeGame();
    dig(game, map.route.slice(0, 20));
    game.toggleLock();
    for (let i = 0; i < 200; i++) game.update(1 / 30);
    expect(game.lockRun.boat.s).toBeGreaterThan(0);
    game.toggleLock();
    for (let i = 0; i < 300; i++) game.update(1 / 30);
    expect(game.lockRun.boat.s).toBe(0);
    expect(game.lockRun.water.state).toBe('closed');
    expect(game.lockRun.profile()).toBeNull();
  });
});

describe('Game: end to end', () => {
  it('plays a full run: dig the route, open the lock, the boat docks', () => {
    const { game, map } = makeGame(7);
    dig(game, map.route);
    expect(game.toggleLock()).toBe('opened');
    expect(game.lockRun.profile()?.connected).toBe(true);
    expect(game.lockRun.water.wetCount).toBe(game.lockRun.profile()?.bed.length);
    settle(game);
    expect(game.lockRun.water.state).toBe('full');
    expect(game.lockRun.docked).toBe(true);
    const prof = game.lockRun.profile();
    expect(prof?.depth.every((d) => d > 0.2)).toBe(true);
  });

  it('a straight dig over the hill stalls at the crest and the boat stops before it', () => {
    const { game } = makeGame(7);
    dig(game, straightLine(game));
    game.toggleLock();
    const wet = game.lockRun.water.wetCount;
    expect(wet).toBeLessThan(game.site.path.length);
    settle(game);
    expect(game.lockRun.docked).toBe(false);
    const prof = game.lockRun.profile();
    expect(prof?.depth[wet - 1]).toBeGreaterThan(0);
    expect(prof?.depth[wet]).toBe(0);
    const reach = (prof?.dist[wet - 1] as number) ?? 0;
    // The boat sits well back from the last wet sample, so its bow is still in deep water.
    expect(game.lockRun.boat.s).toBeLessThan(reach - 1);
    expect(game.lockRun.boat.s).toBeGreaterThan(10);
  });

  it('keeps the whole boat in deep water when the water is stopped by a crest', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { game, cfg } = makeGame(seed);
      dig(game, straightLine(game));
      game.toggleLock();
      settle(game);
      const prof = game.lockRun.profile();
      if (!prof) throw new Error('no profile');
      const bow = game.lockRun.boat.s + cfg.boat.bowClearance;
      const i = prof.dist.findIndex((d) => d >= bow - 1e-6);
      expect(i).toBeGreaterThan(-1);
      expect(i).toBeLessThan(game.lockRun.water.wetCount);
      expect(prof.depth[i] as number).toBeGreaterThanOrEqual(
        cfg.boat.minDepth * cfg.canal.depth - 1e-6,
      );
    }
  });

  it('a fully wet canal lets the boat go all the way to the end', () => {
    const { game, map } = makeGame(7);
    dig(game, map.route);
    game.toggleLock();
    settle(game);
    const prof = game.lockRun.profile();
    expect(game.lockRun.boat.s).toBeCloseTo(prof?.dist[game.site.path.length - 1] as number, 5);
  });

  it('after a stalled run the player can undo the bad dig and succeed', () => {
    const { game, map } = makeGame(7);
    dig(game, straightLine(game));
    game.toggleLock();
    settle(game);
    game.toggleLock();
    for (let i = 0; i < 400; i++) game.update(1 / 30);
    while (game.undo());
    expect(game.site.path.length).toBe(STUB_SAMPLES);
    dig(game, map.route);
    game.toggleLock();
    settle(game);
    expect(game.lockRun.docked).toBe(true);
  });
});

describe('Game: the supply canal and lock chamber', () => {
  it('carves the lock chamber and feeder canal into the ground at the start', () => {
    const { game, map, cfg } = makeGame(7);
    const bed = map.H - cfg.canal.depth;
    expect(game.site.hm.surfaceAt(map.lock.pos.x, map.lock.pos.z)).toBeCloseTo(bed, 2);
    for (const p of map.feeder) expect(game.site.hm.surfaceAt(p.x, p.z)).toBeCloseTo(bed, 2);
  });

  it('keeps the feeder canal when everything is undone', () => {
    const { game, map, cfg } = makeGame(7);
    dig(game, map.route);
    while (game.undo());
    const bed = map.H - cfg.canal.depth;
    for (const p of map.feeder) expect(game.site.hm.surfaceAt(p.x, p.z)).toBeCloseTo(bed, 2);
  });

  it('keeps spoil piles away from the feeder canal', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { game, map } = makeGame(seed);
      dig(game, map.route);
      for (const p of game.site.piles) {
        for (const f of map.feeder)
          expect(Math.hypot(f.x - p.x, f.z - p.z)).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it('does not put the supply canal into the dug path or the water reach', () => {
    const { game, map } = makeGame(7);
    dig(game, map.route);
    expect(game.site.path.length).toBeGreaterThan(STUB_SAMPLES);
    for (const s of game.site.path.samples) {
      for (const f of map.feeder) expect(Math.hypot(f.x - s.x, f.z - s.z)).toBeGreaterThan(2);
    }
  });
});

function turnAngles(samples: Array<{ x: number; z: number }>): number[] {
  const out: number[] = [];
  for (let i = 2; i < samples.length; i++) {
    const a = samples[i - 2] as { x: number; z: number };
    const b = samples[i - 1] as { x: number; z: number };
    const c = samples[i] as { x: number; z: number };
    const h1 = Math.atan2(b.z - a.z, b.x - a.x);
    const h2 = Math.atan2(c.z - b.z, c.x - b.x);
    let d = h2 - h1;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    out.push(Math.abs(d));
  }
  return out;
}

describe('Game: minimum turn radius', () => {
  /** Survey and dig a series of aim points, each relative to the canal end at the time. */
  function digAims(game: ReturnType<typeof makeGame>['game'], aims: Array<[number, number]>): void {
    for (const [ahead, side] of aims) {
      const end = game.site.path.end as { x: number; z: number };
      const prev = game.site.path.samples[game.site.path.length - 2] as { x: number; z: number };
      const hl = Math.hypot(end.x - prev.x, end.z - prev.z);
      const h = { x: (end.x - prev.x) / hl, z: (end.z - prev.z) / hl };
      const left = { x: -h.z, z: h.x };
      surveyDig(game, {
        x: end.x + h.x * ahead + left.x * side,
        z: end.z + h.z * ahead + left.z * side,
      });
    }
  }

  it('never turns tighter than the minimum radius, however sharply the line turns', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { game, cfg } = makeGame(seed);
      digAims(game, [
        [10, 0],
        [12, 14],
        [14, -6],
      ]);
      const max = 0.5 / cfg.canal.minRadius;
      expect(game.site.path.length).toBeGreaterThan(STUB_SAMPLES + 20);
      for (const a of turnAngles(game.site.path.samples)) expect(a).toBeLessThanOrEqual(max + 1e-6);
    }
  });

  it('will not survey toward a point inside the turning circle or behind the canal end', () => {
    const { game } = makeGame(7);
    const end = game.site.path.end as { x: number; z: number };
    const h = game.site.map.lock.dir;
    const left = { x: -h.z, z: h.x };
    game.beginSurvey(end);
    expect(game.updateSurvey({ x: end.x + left.x * 3, z: end.z + left.z * 3 })?.status).toBe(
      'tooTight',
    );
    expect(game.approveSurvey()).toBe(false);
    expect(game.updateSurvey({ x: end.x - h.x * 6, z: end.z - h.z * 6 })?.status).toBe('tooTight');
    expect(game.approveSurvey()).toBe(false);
    expect(game.site.path.length).toBe(STUB_SAMPLES);
  });

  it('turns a wider arc when the radius setting is larger', () => {
    const turn = (radius: number): number => {
      const { game } = makeGame(7, (c) => {
        c.canal.minRadius = radius;
      });
      digAims(game, [[14, 14]]);
      return Math.max(...turnAngles(game.site.path.samples));
    };
    expect(turn(10)).toBeLessThan(turn(4));
  });

  it('still reaches the dock along the forgiving route', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const { game, map } = makeGame(seed);
      dig(game, map.route);
      expect(game.site.connectedToDock).toBe(true);
      game.toggleLock();
      settle(game);
      expect(game.lockRun.docked).toBe(true);
    }
  });
});

describe('Game: dig plan', () => {
  it('shows exactly what the crew then digs when the target is reachable', () => {
    const { game } = makeGame(7);
    const end = game.site.path.end as { x: number; z: number };
    const h = game.site.map.lock.dir;
    const left = { x: -h.z, z: h.x };
    const target = { x: end.x + h.x * 18 + left.x * 6, z: end.z + h.z * 18 + left.z * 6 };
    const plan = game.plan(target);
    expect(plan.status).toBe('ok');
    expect(plan.points.length).toBeGreaterThan(20);
    const before = game.site.path.length;
    expect(surveyDig(game, target)).toBe('ok');
    const dug = game.site.path.samples.slice(before);
    expect(dug).toHaveLength(plan.points.length);
    dug.forEach((p, i) => {
      expect(p.x).toBeCloseTo((plan.points[i] as { x: number }).x, 9);
      expect(p.z).toBeCloseTo((plan.points[i] as { z: number }).z, 9);
    });
  });

  it('does not change the game', () => {
    const { game } = makeGame(7);
    const end = game.site.path.end as { x: number; z: number };
    const surface = new Float32Array(game.site.hm.surface);
    game.plan({ x: end.x + 10, z: end.z + 4 });
    expect(game.site.path.length).toBe(STUB_SAMPLES);
    expect(Array.from(game.site.hm.surface)).toEqual(Array.from(surface));
    expect(game.site.piles).toHaveLength(0);
  });

  it('reports out of reach, with the turning circles, for a target beside or behind the end', () => {
    const { game, cfg } = makeGame(7);
    const end = game.site.path.end as { x: number; z: number };
    const h = game.site.map.lock.dir;
    const left = { x: -h.z, z: h.x };
    const beside = game.plan({ x: end.x + left.x * 3, z: end.z + left.z * 3 });
    expect(beside.status).toBe('tooTight');
    expect(beside.points).toHaveLength(0);
    expect(beside.circles).not.toBeNull();
    const c = beside.circles as { left: { x: number; z: number }; right: { x: number; z: number } };
    expect(Math.hypot(c.left.x - end.x, c.left.z - end.z)).toBeCloseTo(cfg.canal.minRadius);
    expect(Math.hypot(c.right.x - end.x, c.right.z - end.z)).toBeCloseTo(cfg.canal.minRadius);
    expect(game.plan({ x: end.x - h.x * 8, z: end.z - h.z * 8 }).status).toBe('tooTight');
  });

  it('reports blocked, and where, when the way runs off the map', () => {
    const { game } = makeGame(7);
    const end = game.site.path.end as { x: number; z: number };
    const h = game.site.map.lock.dir;
    const plan = game.plan({ x: end.x + h.x * 300, z: end.z + h.z * 300 });
    expect(plan.status).toBe('blocked');
    expect(plan.points.length).toBeGreaterThan(10);
    expect(plan.blockedAt).not.toBeNull();
    expect(game.site.hm.inside(plan.blockedAt as { x: number; z: number })).toBe(false);
  });

  it('reports nothing to plan while the lock is open', () => {
    const { game, map } = makeGame(7);
    dig(game, map.route.slice(0, 5));
    game.toggleLock();
    expect(game.plan(map.route[10] as { x: number; z: number }).status).toBe('none');
  });
});

describe('Game: the outflow canal', () => {
  it('carves the dry outflow canal into the ground and keeps it through undo', () => {
    const { game, map, cfg } = makeGame(7);
    const bed = map.H - cfg.canal.depth;
    for (const p of map.outflow) expect(game.site.hm.surfaceAt(p.x, p.z)).toBeCloseTo(bed, 2);
    dig(game, map.route);
    while (game.undo());
    for (const p of map.outflow) expect(game.site.hm.surfaceAt(p.x, p.z)).toBeCloseTo(bed, 2);
  });

  it('fills the outflow canal to the map edge once the dug canal is joined to it', () => {
    const { game, map } = makeGame(7);
    dig(game, map.route);
    game.toggleLock();
    const prof = game.lockRun.profile();
    expect(prof?.connected).toBe(true);
    expect(prof?.bed.length).toBe(game.site.path.length + map.outflow.length);
    expect(game.lockRun.water.wetCount).toBe(prof?.bed.length);
    settle(game);
    expect(game.lockRun.docked).toBe(true);
    const after = game.lockRun.profile();
    const last = after?.samples[after.samples.length - 1] as { x: number; z: number };
    expect(last).toEqual(map.outflow[map.outflow.length - 1]);
    expect(after?.depth[after.depth.length - 1]).toBeGreaterThan(0.9);
  });

  it('moors the boat at the end of the dug canal, not out along the outflow', () => {
    const { game, map } = makeGame(7);
    dig(game, map.route);
    game.toggleLock();
    settle(game);
    const prof = game.lockRun.profile();
    const endDist = prof?.dist[game.site.path.length - 1] as number;
    const lastDist = prof?.dist[prof.dist.length - 1] as number;
    expect(game.lockRun.boat.s).toBeCloseTo(endDist, 5);
    expect(game.lockRun.boat.s).toBeLessThan(lastDist - 10);
  });

  it('leaves the outflow dry when the dug canal stops short of the dock', () => {
    const { game, map } = makeGame(7);
    dig(game, map.route.slice(0, map.route.length - 6));
    const end = game.site.path.end as { x: number; z: number };
    expect(Math.hypot(end.x - map.dock.pos.x, end.z - map.dock.pos.z)).toBeGreaterThan(2.5);
    game.toggleLock();
    const prof = game.lockRun.profile();
    expect(prof?.connected).toBe(false);
    expect(prof?.bed.length).toBe(game.site.path.length);
    settle(game);
    expect(game.lockRun.docked).toBe(false);
  });

  it('does not let a survey run alongside or across the outflow canal', () => {
    const { game, map, cfg } = makeGame(7);
    dig(game, map.route);
    expect(game.site.connectedToDock).toBe(true);
    const target = map.outflow[24] as { x: number; z: number };
    game.beginSurvey(game.site.path.end as { x: number; z: number });
    const plan = game.updateSurvey(target);
    expect(plan?.status).toBe('blocked');
    expect(game.approveSurvey()).toBe(false);
    for (const p of plan?.points ?? []) {
      for (const f of map.outflow.slice(6))
        expect(Math.hypot(f.x - p.x, f.z - p.z)).toBeGreaterThanOrEqual(
          cfg.canal.width * 0.9 - 1e-9,
        );
    }
  });

  it('completes the canal when the survey is aimed at the dock and approved', () => {
    const { game, map } = makeGame(7);
    dig(game, map.route.slice(0, map.route.length - 14));
    expect(game.site.connectedToDock).toBe(false);
    game.beginSurvey(game.site.path.end as { x: number; z: number });
    const plan = game.updateSurvey({ x: map.dock.pos.x - 1.5, z: map.dock.pos.z - 1.2 });
    expect(plan?.target).toEqual(game.site.dockPoint);
    expect(plan?.status).toBe('ok');
    expect(game.approveSurvey()).toBe(true);
    finishDig(game);
    expect(game.site.connectedToDock).toBe(true);
    game.toggleLock();
    settle(game);
    expect(game.lockRun.docked).toBe(true);
  });
});

describe('Game: the village and clearing flags', () => {
  it('keeps the canal out of the village: a survey into it is blocked at the first house', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const { game, map, cfg } = makeGame(seed);
      const v = map.village;
      game.beginSurvey(game.site.path.end as { x: number; z: number });
      const plan = game.updateSurvey(v.center);
      expect(plan?.status, `seed ${seed}`).toBe('blocked');
      const at = plan?.blockedAt as { x: number; z: number };
      const near = v.houses.some(
        (h) =>
          Math.hypot(h.x - at.x, h.z - at.z) <
          h.radius + cfg.canal.width / 2 + cfg.canal.depth * cfg.canal.bankRun + 0.5,
      );
      expect(near).toBe(true);
      expect(game.approveSurvey()).toBe(false);
    }
  });

  it('still lets the player dig the route to the dock with the village there, on every seed', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { game, map } = makeGame(seed);
      dig(game, map.route);
      expect(game.site.connectedToDock, `seed ${seed}`).toBe(true);
    }
  }, 60_000);

  it('keeps spoil piles out of the houses', () => {
    for (const seed of [1, 2, 3]) {
      const { game, map } = makeGame(seed);
      dig(game, map.route);
      for (const p of game.site.piles) {
        for (const h of map.village.houses) {
          expect(Math.hypot(h.x - p.x, h.z - p.z)).toBeGreaterThanOrEqual(h.radius + 1.5);
        }
      }
    }
  });

  it('takes each flag up well before the crew reaches it, so no flag drops into the canal', () => {
    const { game, cfg } = makeGame(7);
    const end = game.site.path.end as { x: number; z: number };
    const h = game.site.map.lock.dir;
    game.beginSurvey(end);
    game.updateSurvey({ x: end.x + h.x * 26, z: end.z + h.z * 26 });
    const reach = cfg.canal.width / 2 + cfg.canal.depth * cfg.canal.bankRun;
    game.approveSurvey();
    for (let i = 0; i < 200 && game.phase === 'digging'; i++) {
      game.update(0.05);
      const head = (game.focus ?? game.site.path.end) as { x: number; z: number };
      for (const f of game.flags()) {
        expect(Math.hypot(f.x - head.x, f.z - head.z)).toBeGreaterThan(reach + 1.5);
      }
    }
    expect(game.flags()).toHaveLength(0);
  });

  it('shows flags from the start of the line while surveying, and none for the first stretch once digging begins', () => {
    const { game } = makeGame(7);
    const end = game.site.path.end as { x: number; z: number };
    const h = game.site.map.lock.dir;
    game.beginSurvey(end);
    game.updateSurvey({ x: end.x + h.x * 26, z: end.z + h.z * 26 });
    const planned = game.flags();
    expect(planned.length).toBeGreaterThan(6);
    game.approveSurvey();
    const first = planned[0] as { x: number; z: number };
    expect(game.flags().some((f) => f.x === first.x && f.z === first.z)).toBe(false);
    expect(game.flags().length).toBeLessThan(planned.length);
  });
});

describe('Game: retaining walls', () => {
  it('digs first, then the masons build walls where the water would float, then it is done', () => {
    const { game } = makeGame(7);
    tilt(game, 0.3, -46, 20);
    const phases: string[] = [];
    const order: string[] = [];
    Object.assign(game.events, {
      onDigStart: () => order.push('dig'),
      onBuildStart: () => order.push('build'),
      onDigDone: () => order.push('done'),
    });
    surveyTo(game, 40);
    expect(game.approveSurvey()).toBe(true);
    const history = game.history.size;
    for (let i = 0; i < 2000 && game.phase !== 'idle'; i++) {
      game.update(0.05);
      if (phases[phases.length - 1] !== game.phase) phases.push(game.phase);
    }
    expect(phases).toEqual(['digging', 'building', 'idle']);
    expect(order).toEqual(['dig', 'build', 'done']);
    expect(game.site.walls.length).toBeGreaterThan(20);
    expect(game.history.size).toBe(history + 1);
  });

  it('builds on the downhill bank only', () => {
    const { game } = makeGame(7);
    tilt(game, 0.3, -46, 20);
    surveyTo(game, 40);
    game.approveSurvey();
    finishDig(game);
    for (const w of game.site.walls) {
      const a = game.site.path.samples[w.i] as { x: number; z: number };
      const b = game.site.path.samples[w.i + 1] as { x: number; z: number };
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const n = { x: -(b.z - a.z) / len, z: (b.x - a.x) / len };
      const out = 3.2;
      const wallSide = game.site.hm.groundAt(a.x + n.x * w.side * out, a.z + n.z * w.side * out);
      const other = game.site.hm.groundAt(a.x - n.x * w.side * out, a.z - n.z * w.side * out);
      expect(wallSide).toBeLessThan(other);
    }
  });

  it('raises the walls in order along the canal, at the wall speed, after the digging', () => {
    const { game, cfg } = makeGame(7);
    tilt(game, 0.3, -46, 20);
    surveyTo(game, 40);
    game.approveSurvey();
    while (game.phase === 'digging') game.update(0.05);
    expect(game.phase).toBe('building');
    const walls = game.site.walls.items;
    for (let k = 1; k < walls.length; k++) {
      expect((walls[k] as { t0: number }).t0).toBeGreaterThanOrEqual(
        (walls[k - 1] as { t0: number }).t0,
      );
    }
    const a = walls[0] as { i: number; t0: number };
    const z = walls.find((w) => w.i === a.i + 10) as { t0: number };
    expect(z.t0 - a.t0).toBeCloseTo((10 * 0.5) / cfg.canal.wallSpeed, 5);
    expect(a.t0).toBeGreaterThanOrEqual(game.time - 0.1);
  });

  it('shows only the started walls to the water, and all once built', () => {
    const { game } = makeGame(7);
    tilt(game, 0.3, -46, 20);
    surveyTo(game, 40);
    game.approveSurvey();
    while (game.phase === 'digging') game.update(0.05);
    const first = game.site.walls.items[0] as { i: number };
    const last = game.site.walls.items[game.site.walls.length - 1] as { i: number };
    expect(game.site.wallMask(game.time, game.phase === 'building').has(last.i)).toBe(false);
    finishDig(game);
    expect(game.site.wallMask(game.time, game.phase === 'building').has(first.i)).toBe(true);
    expect(game.site.wallMask(game.time, game.phase === 'building').has(last.i)).toBe(true);
    expect(game.site.wallMask(game.time, game.phase === 'building').get(first.i)).toBeGreaterThan(
      0,
    );
  });

  it('blocks digging, the lock and undo while the masons work', () => {
    const { game } = makeGame(7);
    tilt(game, 0.3, -46, 20);
    surveyTo(game, 40);
    game.approveSurvey();
    while (game.phase === 'digging') game.update(0.05);
    expect(game.blocked).toBe(true);
    expect(game.toggleLock()).toBe('ignored');
    expect(game.undo()).toBe(false);
    expect(game.beginSurvey(game.site.path.end as { x: number; z: number })).toBe(false);
    expect(game.lockRun.water.state).toBe('closed');
  });

  it('keeps the camera on the masons: the head moves along the canal as walls are raised', () => {
    const { game } = makeGame(7);
    tilt(game, 0.3, -46, 20);
    surveyTo(game, 40);
    game.approveSurvey();
    while (game.phase === 'digging') game.update(0.05);
    const xs: number[] = [];
    while (game.phase === 'building') {
      game.update(0.1);
      if (game.phase === 'building') xs.push((game.focus as { x: number }).x);
    }
    expect(new Set(xs.map((x) => x.toFixed(2))).size).toBeGreaterThan(3);
  });

  it('is undone together with the line, and comes back at once when redone', () => {
    const { game } = makeGame(7);
    tilt(game, 0.3, -46, 20);
    surveyTo(game, 40);
    game.approveSurvey();
    finishDig(game);
    const count = game.site.walls.length;
    expect(count).toBeGreaterThan(0);
    expect(game.undo()).toBe(true);
    expect(game.site.walls).toHaveLength(0);
    expect(game.redo()).toBe(true);
    expect(game.site.walls).toHaveLength(count);
    expect(game.site.walls.items.every((w) => w.t0 === -Infinity)).toBe(true);
    expect(game.site.wallMask(game.time, game.phase === 'building').size).toBeGreaterThan(count);
  });

  it('builds nothing, and goes straight back to idle, on level ground', () => {
    const { game, map } = makeGame(7);
    for (let ix = 0; ix < game.site.hm.n; ix++) {
      for (let iz = 0; iz < game.site.hm.n; iz++) {
        const i = game.site.hm.index(ix, iz);
        if (game.site.hm.worldOf(ix) > -44 && game.site.hm.worldOf(ix) < -10) {
          game.site.hm.original[i] = map.H;
          game.site.hm.surface[i] = map.H;
        }
      }
    }
    const built = vi.fn();
    game.events.onBuildStart = built;
    surveyTo(game, 20);
    game.approveSurvey();
    while (game.phase === 'digging') game.update(0.05);
    expect(game.phase).toBe('idle');
    expect(built).not.toHaveBeenCalled();
    expect(game.site.walls).toHaveLength(0);
  });

  it('builds faster when the wall speed is raised', () => {
    const time = (speed: number): number => {
      const { game } = makeGame(7, (c) => {
        c.canal.wallSpeed = speed;
      });
      tilt(game, 0.3, -46, 20);
      surveyTo(game, 40);
      game.approveSurvey();
      while (game.phase === 'digging') game.update(0.05);
      let t = 0;
      while (game.phase === 'building') {
        game.update(0.05);
        t += 0.05;
      }
      return t;
    };
    expect(time(40)).toBeLessThan(time(8));
  });

  it('raises more walls when the tolerance is stricter', () => {
    const count = (tol: number): number => {
      const { game } = makeGame(7, (c) => {
        c.canal.wallTolerance = tol;
      });
      tilt(game, 0.12, -46, 20);
      surveyTo(game, 40);
      game.approveSurvey();
      finishDig(game);
      return game.site.walls.length;
    };
    expect(count(0.05)).toBeGreaterThan(count(0.6));
  });
});

describe('Game: survey gravity', () => {
  /** A target on the tightest circle to the left of the canal end, at `angle` round it. */
  function onCircle(
    game: ReturnType<typeof makeGame>['game'],
    r: number,
    angle: number,
  ): { x: number; z: number } {
    const end = game.site.path.end as { x: number; z: number };
    const prev = game.site.path.samples[game.site.path.length - 2] as { x: number; z: number };
    const hl = Math.hypot(end.x - prev.x, end.z - prev.z);
    const h = { x: (end.x - prev.x) / hl, z: (end.z - prev.z) / hl };
    const left = { x: -h.z, z: h.x };
    return {
      x: end.x + h.x * r * Math.sin(angle) + left.x * r * (1 - Math.cos(angle)),
      z: end.z + h.z * r * Math.sin(angle) + left.z * r * (1 - Math.cos(angle)),
    };
  }

  it('follows the tightest arc when the cursor is on the circle', () => {
    const { game, cfg } = makeGame(7);
    const plan = game.plan(onCircle(game, cfg.canal.minRadius, 1.2));
    expect(plan.status).toBe('ok');
    expect(plan.pull).toBeCloseTo(cfg.survey.gravity, 2);
    const pts = [
      game.site.path.samples[game.site.path.length - 2],
      game.site.path.end,
      ...plan.points,
    ] as Array<{
      x: number;
      z: number;
    }>;
    const turns = turnAngles(pts);
    for (const t of turns) expect(t).toBeCloseTo(0.5 / cfg.canal.minRadius, 2);
    expect(plan.points.length).toBeGreaterThan(8);
  });

  it('draws a clean arc, curving more than the cursor asked, toward the limit', () => {
    const { game, cfg } = makeGame(7);
    const radius = cfg.canal.minRadius * 1.15;
    const plan = game.plan(onCircle(game, radius, 1.3));
    expect(plan.pull).toBeGreaterThan(0.2);
    const pts = [
      game.site.path.samples[game.site.path.length - 2],
      game.site.path.end,
      ...plan.points,
    ] as Array<{
      x: number;
      z: number;
    }>;
    const turns = turnAngles(pts);
    // A constant curvature: every step turns the same amount.
    expect(Math.max(...turns) - Math.min(...turns)).toBeLessThan(1e-6);
    const natural = 0.5 / radius;
    const limit = 0.5 / cfg.canal.minRadius;
    expect(turns[0] as number).toBeGreaterThan(natural);
    expect(turns[0] as number).toBeLessThan(limit);
  });

  it('turns less with weaker gravity, and not at all with none', () => {
    const turnWith = (gravity: number): number => {
      const { game, cfg } = makeGame(7, (c) => {
        c.survey.gravity = gravity;
      });
      const plan = game.plan(onCircle(game, cfg.canal.minRadius * 1.15, 1.3));
      const pts = [
        game.site.path.samples[game.site.path.length - 2],
        game.site.path.end,
        ...plan.points,
      ] as Array<{
        x: number;
        z: number;
      }>;
      return turnAngles(pts)[1] as number;
    };
    expect(turnWith(1)).toBeGreaterThan(turnWith(0.4));
    expect(turnWith(0.4)).toBeGreaterThan(turnWith(0.1));
  });

  it('pulls harder the closer the cursor is to the circle', () => {
    const { game, cfg } = makeGame(7);
    const pulls = [2, 1.5, 1.25, 1.1, 1.0].map(
      (k) => game.plan(onCircle(game, cfg.canal.minRadius * k, 1.2)).pull,
    );
    expect(pulls[0]).toBe(0);
    for (let i = 1; i < pulls.length; i++)
      expect(pulls[i] as number).toBeGreaterThanOrEqual(pulls[i - 1] as number);
    expect(pulls[pulls.length - 1] as number).toBeGreaterThan(pulls[1] as number);
  });

  it('leaves a line near straight ahead alone, so long straight lines stay straight', () => {
    const { game } = makeGame(7);
    const end = game.site.path.end as { x: number; z: number };
    const h = game.site.map.lock.dir;
    const left = { x: -h.z, z: h.x };
    for (const side of [0, 1.5, -2]) {
      const plan = game.plan({
        x: end.x + h.x * 40 + left.x * side,
        z: end.z + h.z * 40 + left.z * side,
      });
      expect(plan.pull).toBe(0);
      expect(plan.status).toBe('ok');
    }
  });

  it('does nothing when the gravity strength is zero, and the tuning changes how far it reaches', () => {
    const base = makeGame(7);
    const target = onCircle(base.game, base.cfg.canal.minRadius * 1.3, 1.2);
    expect(base.game.plan(target).pull).toBeGreaterThan(0);
    const off = makeGame(7, (c) => {
      c.survey.gravity = 0;
    });
    expect(off.game.plan(onCircle(off.game, off.cfg.canal.minRadius * 1.3, 1.2)).pull).toBe(0);
    const wide = makeGame(7, (c) => {
      c.survey.gravityRange = 0.6;
    });
    const far = onCircle(wide.game, wide.cfg.canal.minRadius * 1.7, 1.2);
    expect(wide.game.plan(far).pull).toBeGreaterThan(0);
    expect(base.game.plan(onCircle(base.game, base.cfg.canal.minRadius * 1.7, 1.2)).pull).toBe(0);
    const dead = makeGame(7, (c) => {
      c.survey.deadAngle = 80;
    });
    expect(dead.game.plan(onCircle(dead.game, dead.cfg.canal.minRadius, 1.2)).pull).toBe(0);
  });

  it('is never used on the way to the dock, where the line must land exactly on it', () => {
    const { game, map } = makeGame(7);
    dig(game, map.route.slice(0, map.route.length - 14));
    game.beginSurvey(game.site.path.end as { x: number; z: number });
    const plan = game.updateSurvey({ x: map.dock.pos.x - 1, z: map.dock.pos.z + 1 });
    expect(plan?.target).toEqual(game.site.dockPoint);
    expect(plan?.pull).toBe(0);
  });

  it('never lets a pulled line turn tighter than the limit, and still digs what it plans', () => {
    const { game, cfg } = makeGame(7);
    const target = onCircle(game, cfg.canal.minRadius * 1.1, 1.4);
    const plan = game.plan(target);
    game.beginSurvey(game.site.path.end as { x: number; z: number });
    game.updateSurvey(target);
    const before = game.site.path.length;
    expect(game.approveSurvey()).toBe(true);
    finishDig(game);
    const dug = game.site.path.samples.slice(before);
    expect(dug).toHaveLength(plan.points.length);
    for (const a of turnAngles(game.site.path.samples))
      expect(a).toBeLessThanOrEqual(0.5 / cfg.canal.minRadius + 1e-6);
  });

  it('takes its snap radii and flag spacing from the settings', () => {
    const { game, cfg } = makeGame(7, (c) => {
      c.survey.endSnap = 6;
      c.survey.dockSnap = 9;
      c.survey.flagSpacing = 4;
    });
    const end = game.site.path.end as { x: number; z: number };
    expect(game.nearEnd({ x: end.x + 5, z: end.z })).toBe(true);
    expect(game.nearEnd({ x: end.x + 7, z: end.z })).toBe(false);
    const d = game.site.dockPoint;
    expect(game.snapTarget({ x: d.x - 8, z: d.z })).toEqual(d);
    expect(game.snapTarget({ x: d.x - 10, z: d.z })).not.toEqual(d);
    const tight = makeGame(7, (c) => {
      c.survey.flagSpacing = 1;
    });
    surveyTo(game, 30);
    surveyTo(tight.game, 30);
    expect(tight.game.flags().length).toBeGreaterThan(game.flags().length * 3);
    expect(cfg.survey.flagSpacing).toBe(4);
  });
});

describe('Game: arriving at the dock', () => {
  it('completes the canal when the boat reaches the dock, once, and the boat then leaves the map', () => {
    const { game, map } = makeGame(7);
    const complete = vi.fn();
    game.events.onComplete = complete;
    dig(game, map.route);
    game.toggleLock();
    expect(game.completed).toBe(false);
    let arrivedAt = -1;
    let departedAt = -1;
    for (let i = 0; i < 6000 && game.lockRun.boat.phase !== 'gone'; i++) {
      game.update(1 / 30);
      if (arrivedAt < 0 && game.lockRun.boat.arrived) arrivedAt = i / 30;
      if (departedAt < 0 && game.lockRun.boat.phase === 'departing') departedAt = i / 30;
    }
    expect(complete).toHaveBeenCalledTimes(1);
    expect(game.completed).toBe(true);
    expect(arrivedAt).toBeGreaterThan(0);
    expect(departedAt - arrivedAt).toBeGreaterThan(3.3);
    expect(departedAt - arrivedAt).toBeLessThan(3.8);
    const prof = game.lockRun.profile();
    expect(game.lockRun.boat.s).toBeCloseTo(prof?.dist[prof.dist.length - 1] as number, 3);
    expect(game.lockRun.boat.alpha).toBe(0);
    expect(game.lockRun.docked).toBe(true);
  });

  it('moors at the end of the dug canal while the passengers get off', () => {
    const { game, map } = makeGame(7);
    dig(game, map.route);
    game.toggleLock();
    while (game.lockRun.boat.phase !== 'moored') game.update(1 / 30);
    const prof = game.lockRun.profile();
    expect(game.lockRun.boat.s).toBeCloseTo(prof?.dist[game.site.path.length - 1] as number, 3);
    const s = game.lockRun.boat.s;
    for (let i = 0; i < 60; i++) game.update(1 / 30);
    expect(game.lockRun.boat.s).toBe(s);
    expect(game.lockRun.boat.unloadT).toBeGreaterThan(1.5);
  });

  it('is not complete when the canal does not reach the dock, or the water stops short', () => {
    const a = makeGame(7);
    dig(a.game, a.map.route.slice(0, a.map.route.length - 8));
    a.game.toggleLock();
    settle(a.game);
    expect(a.game.completed).toBe(false);
    const b = makeGame(7);
    dig(b.game, straightLine(b.game));
    b.game.toggleLock();
    settle(b.game);
    expect(b.game.completed).toBe(false);
    expect(b.game.lockRun.boat.arrived).toBe(false);
  });

  it('starts again when the lock is closed: not complete, and the boat is back in the lock', () => {
    const { game, map } = makeGame(7);
    dig(game, map.route);
    game.toggleLock();
    while (game.lockRun.boat.phase !== 'gone') game.update(1 / 30);
    game.toggleLock();
    expect(game.completed).toBe(false);
    for (let i = 0; i < 400; i++) game.update(1 / 30);
    expect(game.lockRun.boat.s).toBe(0);
    expect(game.lockRun.boat.alpha).toBe(1);
    expect(game.lockRun.boat.arrived).toBe(false);
    game.toggleLock();
    while (!game.lockRun.boat.arrived) game.update(1 / 30);
    expect(game.completed).toBe(true);
  });
});

describe('Game: clearing trees and flowers before the digging', () => {
  /** A game with trees and flowers set down exactly where the test wants them. */
  function withNature(
    trees: Array<{ x: number; z: number; seed?: number }>,
    flowers: Array<{ x: number; z: number; seed?: number }>,
    tweak?: (c: typeof DEFAULT_CONFIG) => void,
  ): ReturnType<typeof makeGame> {
    const cfg = cloneConfig(DEFAULT_CONFIG);
    cfg.nature.treeDensity = 0;
    cfg.nature.flowerDensity = 0;
    tweak?.(cfg);
    const map = generateMap(7, GRID_N, { treeDensity: 0, flowerDensity: 0 });
    map.trees.push(...trees.map((t, i) => ({ x: t.x, z: t.z, seed: t.seed ?? 100 + i })));
    map.flowers.push(
      ...flowers.map((f, i) => ({ x: f.x, z: f.z, seed: f.seed ?? 200 + i, color: 0, patch: 0 })),
    );
    return { game: new Game(map, cfg), cfg, map };
  }

  /** A point beside the planned line, `offset` to its left, partway along. */
  function besideLine(game: Game, ahead: number, offset: number): { x: number; z: number } {
    const end = game.site.path.end as { x: number; z: number };
    const h = game.site.map.lock.dir;
    return {
      x: end.x + h.x * ahead + -h.z * offset,
      z: end.z + h.z * ahead + h.x * offset,
    };
  }

  function survey(game: Game, ahead = 24): void {
    const end = game.site.path.end as { x: number; z: number };
    const h = game.site.map.lock.dir;
    game.beginSurvey(end);
    game.updateSurvey({ x: end.x + h.x * ahead, z: end.z + h.z * ahead });
  }

  it('goes straight to digging when nothing is in the way', () => {
    const probe = makeGame(7).game;
    const far = withNature([besideLine(probe, 12, 9)], [besideLine(probe, 14, -8)]);
    const start = vi.fn();
    far.game.events.onClearStart = start;
    survey(far.game);
    far.game.approveSurvey();
    expect(far.game.phase).toBe('digging');
    expect(start).not.toHaveBeenCalled();
  });

  it('chops down trees and wilts flowers in the way, before any digging starts', () => {
    const probe = makeGame(7).game;
    const t1 = besideLine(probe, 10, 0.5);
    const t2 = besideLine(probe, 16, -1.2);
    const f1 = besideLine(probe, 12, 1.0);
    const f2 = besideLine(probe, 19, 0);
    const { game } = withNature(
      [t1, t2, besideLine(probe, 14, 8)],
      [f1, f2, besideLine(probe, 15, -7)],
    );
    const order: string[] = [];
    Object.assign(game.events, {
      onClearStart: (c: { trees: number; flowers: number }) =>
        order.push(`clear ${c.trees}/${c.flowers}`),
      onClearDone: () => order.push('cleared'),
      onDigStart: () => order.push('dig start'),
      onDigDone: () => order.push('done'),
    });
    survey(game);
    game.approveSurvey();
    expect(game.phase).toBe('clearing');
    const before = game.site.path.length;
    const seen: string[] = [];
    while (game.phase !== 'idle') {
      game.update(0.05);
      if (seen[seen.length - 1] !== game.phase) seen.push(game.phase);
      if (game.phase === 'clearing') expect(game.site.path.length).toBe(before);
    }
    expect(seen.slice(0, 2)).toEqual(['clearing', 'digging']);
    expect(order.indexOf('clear 2/2')).toBeGreaterThanOrEqual(0);
    expect(order.indexOf('cleared')).toBeGreaterThan(order.indexOf('clear 2/2'));
    expect(order[order.length - 1]).toBe('done');
    const trees = game.site.map.trees.length;
    expect(Array.from(game.site.nature.treeState.slice(trees - 3))).toEqual([2, 2, 0]);
    const flowers = game.site.map.flowers.length;
    expect(Array.from(game.site.nature.flowerState.slice(flowers - 3))).toEqual([2, 2, 0]);
  });

  it('starts trees and flowers together, and digs once the last tree is down (nature AC-12)', () => {
    const probe = makeGame(7).game;
    const { game, cfg } = withNature([besideLine(probe, 10, 0)], [besideLine(probe, 12, 0)]);
    survey(game);
    const t = game.time;
    game.approveSurvey();
    const ti = game.site.map.trees.length - 1;
    const fi = game.site.map.flowers.length - 1;
    expect(game.site.nature.treeT0[ti] as number).toBeGreaterThanOrEqual(t);
    expect(game.site.nature.flowerT0[fi] as number).toBeGreaterThanOrEqual(t);
    expect(
      Math.abs((game.site.nature.treeT0[ti] as number) - (game.site.nature.flowerT0[fi] as number)),
    ).toBeLessThan(0.7);
    // The flowers do not hold up the digging: only the trees do.
    const end = (game.site.nature.treeT0[ti] as number) + cfg.nature.chopTime;
    while (game.time < end - 0.1) game.update(0.05);
    expect(game.phase).toBe('clearing');
    expect(game.site.path.length).toBe(STUB_SAMPLES);
    while (game.time < end + 0.1) game.update(0.05);
    expect(game.phase).toBe('digging');
  });

  it('clears what the banks will touch and nothing beyond, by the width of the canal', () => {
    const probe = makeGame(7).game;
    const cfg = probe.site.map.hm && cloneConfig(DEFAULT_CONFIG);
    const reach = cfg.canal.width / 2 + cfg.canal.depth * cfg.canal.bankRun;
    const near = besideLine(probe, 14, reach + 0.3);
    const far = besideLine(probe, 14, reach + 1.0);
    const { game } = withNature([near, far], []);
    survey(game);
    game.approveSurvey();
    const n = game.site.map.trees.length;
    expect(game.site.nature.treeState[n - 2]).toBe(1);
    expect(game.site.nature.treeState[n - 1]).toBe(0);
  });

  it('has each chopped tree fall away from the canal', () => {
    const probe = makeGame(7).game;
    const left = besideLine(probe, 12, 1.4);
    const right = besideLine(probe, 12, -1.4);
    const { game } = withNature([left, right], []);
    survey(game);
    game.approveSurvey();
    const n = game.site.map.trees.length;
    const [lx, lz] = game.site.nature.treeFall[n - 2] as [number, number];
    const [rx, rz] = game.site.nature.treeFall[n - 1] as [number, number];
    expect(Math.hypot(lx, lz)).toBeCloseTo(1);
    expect(Math.hypot(rx, rz)).toBeCloseTo(1);
    const h = game.site.map.lock.dir;
    const side = (x: number, z: number): number => -h.z * x + h.x * z;
    expect(side(lx, lz)).toBeGreaterThan(0);
    expect(side(rx, rz)).toBeLessThan(0);
  });

  it('blocks everything else while it clears, keeps all the flags standing, and shows where', () => {
    const probe = makeGame(7).game;
    const spot = besideLine(probe, 14, 0.3);
    const { game } = withNature([spot], []);
    survey(game);
    const planned = game.flags().length;
    game.approveSurvey();
    expect(game.phase).toBe('clearing');
    expect(game.blocked).toBe(true);
    expect(game.toggleLock()).toBe('ignored');
    expect(game.undo()).toBe(false);
    expect(game.beginSurvey(game.site.path.end as { x: number; z: number })).toBe(false);
    expect(game.flags()).toHaveLength(planned);
    expect(game.focus).toEqual({ x: spot.x, z: spot.z });
  });

  it('puts them back when the line is undone, and clears them again when it is redone', () => {
    const probe = makeGame(7).game;
    const { game } = withNature([besideLine(probe, 10, 0.2)], [besideLine(probe, 14, 0.3)]);
    survey(game);
    game.approveSurvey();
    finishDig(game);
    const t = game.site.map.trees.length - 1;
    const f = game.site.map.flowers.length - 1;
    expect([game.site.nature.treeState[t], game.site.nature.flowerState[f]]).toEqual([2, 2]);
    expect(game.undo()).toBe(true);
    expect([game.site.nature.treeState[t], game.site.nature.flowerState[f]]).toEqual([0, 0]);
    expect(game.redo()).toBe(true);
    expect([game.site.nature.treeState[t], game.site.nature.flowerState[f]]).toEqual([2, 2]);
  });

  it('does not clear the same tree twice, and a line over cleared ground goes straight to digging', () => {
    const probe = makeGame(7).game;
    const { game } = withNature([besideLine(probe, 6, 0)], []);
    survey(game, 12);
    game.approveSurvey();
    finishDig(game);
    expect(game.site.nature.treeState[game.site.map.trees.length - 1]).toBe(2);
    expect(game.history.size).toBe(1);
    game.undo();
    expect(game.site.nature.treeState[game.site.map.trees.length - 1]).toBe(0);
    game.redo();
    survey(game, 8);
    game.approveSurvey();
    expect(game.phase).toBe('digging');
  });

  it('takes as long as the chopping and wilting times say', () => {
    const duration = (chop: number, wilt: number): number => {
      const probe = makeGame(7).game;
      const { game } = withNature([besideLine(probe, 10, 0)], [besideLine(probe, 12, 0)], (c) => {
        c.nature.chopTime = chop;
        c.nature.wiltTime = wilt;
      });
      survey(game);
      game.approveSurvey();
      let t = 0;
      while (game.phase === 'clearing') {
        game.update(0.05);
        t += 0.05;
      }
      return t;
    };
    expect(duration(1, 1)).toBeLessThan(duration(5, 1));
    // Wilting flowers do not hold up the digging (nature AC-12).
    expect(duration(1, 5)).toBeCloseTo(duration(1, 1));
    expect(duration(2, 2)).toBeGreaterThan(2);
    expect(duration(2, 2)).toBeLessThan(2.9);
  });

  it('digs at once when only flowers are in the way, while they wilt (nature AC-12)', () => {
    const probe = makeGame(7).game;
    const { game } = withNature([], [besideLine(probe, 12, 0), besideLine(probe, 20, 1)]);
    const start = vi.fn();
    const done = vi.fn();
    Object.assign(game.events, { onClearStart: start, onClearDone: done });
    survey(game);
    game.approveSurvey();
    expect(game.phase).toBe('digging');
    expect(start).toHaveBeenCalledWith({ trees: 0, flowers: 2 });
    expect(done).toHaveBeenCalled();
    const fi = game.site.map.flowers.length - 2;
    expect(Array.from(game.site.nature.flowerState.slice(fi))).toEqual([1, 1]);
    game.update(0.05);
    expect(game.site.path.length).toBeGreaterThanOrEqual(STUB_SAMPLES);
    finishDig(game);
    expect(Array.from(game.site.nature.flowerState.slice(fi))).toEqual([2, 2]);
    // Undo regrows them; redo clears them again.
    game.undo();
    expect(Array.from(game.site.nature.flowerState.slice(fi))).toEqual([0, 0]);
    game.redo();
    expect(Array.from(game.site.nature.flowerState.slice(fi))).toEqual([2, 2]);
  });

  it('has a flower still wilting go at once when the crew digs through it (nature AC-12)', () => {
    const probe = makeGame(7).game;
    const flower = besideLine(probe, 14, 0);
    const { game, cfg } = withNature([besideLine(probe, 6, 0)], [flower], (c) => {
      c.nature.chopTime = 1;
      c.nature.wiltTime = 60;
    });
    survey(game);
    game.approveSurvey();
    expect(game.phase).toBe('clearing');
    const fi = game.site.map.flowers.length - 1;
    const t0 = game.site.nature.flowerT0[fi] as number;
    while (game.phase === 'clearing') game.update(0.05);
    // The digging starts with the flower still wilting.
    expect(game.site.nature.flowerState[fi]).toBe(1);
    const reach = cutHalfOf(cfg.canal) + cfg.nature.flowerClear;
    const dugTo = (): number =>
      Math.min(...game.site.path.samples.map((p) => Math.hypot(p.x - flower.x, p.z - flower.z)));
    expect(dugTo()).toBeGreaterThan(reach);
    while (game.phase === 'digging' && game.site.nature.flowerState[fi] === 1) game.update(0.05);
    // Gone as the cut reached it, not before.
    expect(game.site.nature.flowerState[fi]).toBe(2);
    expect(dugTo()).toBeLessThanOrEqual(reach + 0.01);
    expect(dugTo()).toBeGreaterThan(reach - 2);
    expect(game.time).toBeLessThan(t0 + 60);
  });

  it('still lets the player dig the route to the dock through the woods, on several seeds', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { game, map } = makeGame(seed, (c) => {
        c.nature.treeDensity = 1;
        c.nature.flowerDensity = 1;
      });
      expect(map.trees.length).toBeGreaterThan(100);
      dig(game, map.route);
      expect(game.site.connectedToDock, `seed ${seed}`).toBe(true);
      game.toggleLock();
      settle(game);
      expect(game.lockRun.docked).toBe(true);
    }
  }, 120_000);
});
