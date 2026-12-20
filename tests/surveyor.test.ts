import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, cloneConfig } from '../src/core/config';
import type { Pt } from '../src/core/heightmap';
import { noPlan, type DigPlan } from '../src/core/routePlanner';
import { Surveyor, type PlanFn } from '../src/core/surveyor';

const cfg = cloneConfig(DEFAULT_CONFIG);
const DOCK = { x: 40, z: 0 };
const END = { x: 0, z: 0 };

/** A surveyor whose planner records each call and plans a straight line, or what `status` says. */
const setup = (status: DigPlan['status'] = 'ok') => {
  const calls: Array<{ target: Pt; steps: number; gravity: boolean }> = [];
  const plan: PlanFn = (target, steps, gravity) => {
    calls.push({ target, steps, gravity });
    const points = status === 'ok' && target !== END ? [{ x: 1, z: 0 }, target] : [];
    return { ...noPlan(END, target), status, points };
  };
  return { surveyor: new Surveyor(cfg, DOCK, plan), calls };
};

describe('surveyor, without a game', () => {
  it('picks up the canal end only within the snap distance (survey AC-1)', () => {
    const { surveyor } = setup();
    const r = cfg.survey.endSnap;
    expect(surveyor.nearEnd(END, { x: r - 0.01, z: 0 })).toBe(true);
    expect(surveyor.nearEnd(END, { x: r + 0.01, z: 0 })).toBe(false);
    expect(surveyor.nearEnd(null, END)).toBe(false);
  });

  it('snaps the aim onto the dock when close, and plans that without gravity (survey AC-7, AC-8)', () => {
    const { surveyor, calls } = setup();
    const near = { x: DOCK.x + cfg.survey.dockSnap * 0.5, z: 0 };
    expect(surveyor.snapTarget(near)).toEqual(DOCK);
    surveyor.aim(near);
    expect(calls.at(-1)).toEqual({ target: DOCK, steps: 500, gravity: false });
    const far = { x: 10, z: 5 };
    expect(surveyor.snapTarget(far)).toBe(far);
    surveyor.aim(far);
    expect(calls.at(-1)).toEqual({ target: far, steps: 500, gravity: true });
  });

  it('starts at the end with nothing to dig, so it cannot be approved until aimed', () => {
    const { surveyor } = setup();
    surveyor.start(END);
    expect(surveyor.plan?.points).toEqual([]);
    expect(surveyor.approve()).toBeNull();
    expect(surveyor.plan).not.toBeNull();
    surveyor.aim({ x: 8, z: 0 });
    expect(surveyor.approve()).toEqual([
      { x: 1, z: 0 },
      { x: 8, z: 0 },
    ]);
    expect(surveyor.plan).toBeNull();
  });

  it('keeps a line it cannot hand over, and drops it when cleared (survey AC-5)', () => {
    const { surveyor } = setup('blocked');
    surveyor.aim({ x: 8, z: 0 });
    expect(surveyor.approve()).toBeNull();
    expect(surveyor.plan?.status).toBe('blocked');
    surveyor.clear();
    expect(surveyor.plan).toBeNull();
  });
});
