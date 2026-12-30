import { describe, expect, it } from 'vitest';
import { GONE_SHORT } from '../src/core/boat';
import { LockRun } from '../src/core/lockRun';
import { dig, makeGame } from './helpers';

/** A canal dug along the guaranteed route to the dock, and a lock run on it, without a game. */
const dugToDock = () => {
  const { game, map, cfg } = makeGame(7);
  dig(game, map.route);
  const docked = { count: 0 };
  const run = new LockRun(map, cfg, { onDocked: () => docked.count++ });
  return { run, samples: game.site.path.samples, game, docked };
};

describe('lock run, on its own', () => {
  it('fills a canal joined to the dock, tells of the arrival once, then sails the boat off the map', () => {
    const { run, samples, game, docked } = dugToDock();
    expect(game.site.connectedToDock).toBe(true);
    expect(run.open(samples, true)).toBe(true);
    // As an activity it is never done, and tells of the docking once.
    for (let i = 0; i < 6000 && run.boat.phase !== 'gone'; i++)
      expect(run.update(1 / 30)).toBe(false);
    expect(docked.count).toBe(1);
    const prof = run.profile();
    expect(prof?.connected).toBe(true);
    expect(prof?.wetCount).toBe(prof?.bed.length);
    expect(run.boat.s).toBeCloseTo((prof?.dist.at(-1) as number) - GONE_SHORT, 3);
    expect(run.docked).toBe(true);
  });

  it('stops the boat at the end of a canal not joined to the dock', () => {
    const { run, samples, docked } = dugToDock();
    run.open(samples, false);
    for (let i = 0; i < 6000; i++) run.update(1 / 30);
    expect(docked.count).toBe(0);
    expect(run.boat.arrived).toBe(false);
    expect(run.docked).toBe(false);
    const prof = run.profile();
    expect(prof?.samples).toHaveLength(samples.length);
    expect(run.boat.s).toBeLessThanOrEqual(prof?.dist.at(-1) as number);
  });

  it('opens only when closed, and forgets the canal once the water has drained', () => {
    const { run, samples } = dugToDock();
    expect(run.close()).toBe(false);
    expect(run.profile()).toBeNull();
    expect(run.open(samples, true)).toBe(true);
    expect(run.open(samples, true)).toBe(false);
    for (let i = 0; i < 60; i++) run.update(1 / 30);
    expect(run.frontDist).toBeGreaterThan(0);
    expect(run.close()).toBe(true);
    for (let i = 0; i < 6000 && run.water.state !== 'closed'; i++) run.update(1 / 30);
    run.update(1 / 30);
    expect(run.water.state).toBe('closed');
    expect(run.profile()).toBeNull();
    expect(run.frontDist).toBe(0);
  });
});
