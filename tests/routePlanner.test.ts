import { describe, expect, it } from 'vitest';
import type { Pt } from '../src/core/heightmap';
import { SAMPLE_SPACING } from '../src/core/mapgen';
import {
  canDig,
  flagsAlong,
  MAX_SAMPLES,
  planRoute,
  snapToDock,
  type RouteContext,
} from '../src/core/routePlanner';
import { makeGame } from './helpers';

/** The route context of a fresh seeded game: the stub canal beyond the lock. */
const routeOf = (seed = 7): RouteContext => {
  const { game, map, cfg } = makeGame(seed);
  return { samples: [...game.site.path.samples], map, cfg };
};

describe('route planner, on its own', () => {
  it('plans from the canal end without a game', () => {
    const ctx = routeOf();
    const end = ctx.samples[ctx.samples.length - 1] as Pt;
    const h = ctx.map.lock.dir;
    const plan = planRoute(ctx, { x: end.x + h.x * 12, z: end.z + h.z * 12 });
    expect(plan.status).toBe('ok');
    expect(plan.origin).toBe(end);
    expect(plan.points.length).toBeGreaterThan(15);
    for (const p of plan.points) expect(canDig(ctx, p)).toBe(true);
  });

  it('plans nothing when the canal has fewer than two samples', () => {
    const ctx = { ...routeOf(), samples: [] };
    const plan = planRoute(ctx, { x: 0, z: 0 });
    expect(plan.status).toBe('none');
    expect(plan.origin).toEqual(ctx.map.lock.pos);
  });

  it('will not dig onto a building, the canal already dug, or past the sample limit', () => {
    const ctx = routeOf();
    const house = ctx.map.village.houses[0] as Pt;
    expect(canDig(ctx, { x: house.x, z: house.z })).toBe(false);
    expect(canDig(ctx, ctx.samples[0] as Pt)).toBe(false);
    const full = { ...ctx, samples: new Array<Pt>(MAX_SAMPLES).fill({ x: 1e3, z: 1e3 }) };
    expect(canDig(full, { x: 0, z: 0 })).toBe(false);
  });

  it('snaps a target onto the dock only within the radius', () => {
    const dock = { x: 10, z: 5 };
    expect(snapToDock({ x: 12, z: 5 }, dock, 3)).toEqual(dock);
    const far = { x: 14, z: 5 };
    expect(snapToDock(far, dock, 3)).toBe(far);
  });

  it('plants flags at the spacing, and one at the end of the line', () => {
    const line = Array.from({ length: 11 }, (_, i) => ({ x: i * SAMPLE_SPACING, z: 0 }));
    const every = Math.round(2 / SAMPLE_SPACING);
    const flags = flagsAlong(line, 0, 2);
    expect(flags.at(-1)).toBe(line[10]);
    expect(flags[0]).toBe(line[every - 1]);
    expect(flagsAlong(line, 8, 2).every((f) => line.indexOf(f) >= 8)).toBe(true);
  });
});
