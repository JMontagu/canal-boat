import { describe, expect, it } from 'vitest';
import { LockRun } from '../src/core/lockRun';
import { dig, makeGame } from './helpers';

/** A canal dug along the guaranteed route to the dock, and a lock run on it, without a game. */
const dugToDock = () => {
  const { game, map, cfg } = makeGame(7);
  dig(game, map.route);
  return { run: new LockRun(map, cfg), samples: game.site.path.samples, game };
};

describe('lock run, on its own', () => {
  it('fills a canal joined to the dock, moors the boat there once, then sails it off the map', () => {
    const { run, samples, game } = dugToDock();
    expect(game.site.connectedToDock).toBe(true);
    expect(run.open(samples, true)).toBe(true);
    let arrivals = 0;
    for (let i = 0; i < 6000 && run.boat.phase !== 'gone'; i++) if (run.update(1 / 30)) arrivals++;
    expect(arrivals).toBe(1);
    const prof = run.profile();
    expect(prof?.connected).toBe(true);
    expect(prof?.wetCount).toBe(prof?.bed.length);
    expect(run.boat.s).toBeCloseTo(prof?.dist.at(-1) as number, 3);
    expect(run.docked).toBe(true);
  });

  it('stops the boat at the end of a canal not joined to the dock', () => {
    const { run, samples } = dugToDock();
    run.open(samples, false);
    for (let i = 0; i < 6000; i++) expect(run.update(1 / 30)).toBe(false);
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
