import { describe, expect, it } from 'vitest';
import { frameSteps, MAX_FRAME, MAX_STEP } from '../src/core/clock';
import { dig, makeGame } from './helpers';

describe('frameSteps', () => {
  it('runs one step per frame at 20 fps and faster, as before', () => {
    expect(frameSteps(1 / 60)).toEqual({ count: 1, dt: 1 / 60 });
    expect(frameSteps(0.05)).toEqual({ count: 1, dt: 0.05 });
  });

  it('keeps real time below 20 fps with several equal steps no longer than the max step', () => {
    for (const fps of [15, 10, 4, 2]) {
      const { count, dt } = frameSteps(1 / fps);
      expect(count * dt, `${fps} fps`).toBeCloseTo(1 / fps, 10);
      expect(dt).toBeLessThanOrEqual(MAX_STEP + 1e-12);
    }
    expect(frameSteps(0.25).count).toBe(5);
  });

  it('drops time beyond the max frame, so a hidden tab does not make things jump', () => {
    const { count, dt } = frameSteps(30);
    expect(count * dt).toBeCloseTo(MAX_FRAME, 10);
    expect(dt).toBeLessThanOrEqual(MAX_STEP + 1e-12);
  });

  it('runs no steps for no time, negative time or a broken clock', () => {
    for (const t of [0, -1, NaN, Infinity]) expect(frameSteps(t)).toEqual({ count: 0, dt: 0 });
  });
});

describe('the game at a low frame rate', () => {
  it('fills the canal and docks the boat by the same game time at 4 fps as at 60 fps', () => {
    const play = (fps: number) => {
      const { game, map } = makeGame(7);
      dig(game, map.route);
      expect(game.site.connectedToDock).toBe(true);
      game.toggleLock();
      let seconds = 0;
      while (!game.lockRun.docked && seconds < 300) {
        const { count, dt } = frameSteps(1 / fps);
        for (let i = 0; i < count; i++) game.update(dt);
        seconds += 1 / fps;
      }
      return { docked: game.lockRun.docked, seconds };
    };
    const fast = play(60);
    const slow = play(4);
    expect(fast.docked).toBe(true);
    expect(slow.docked).toBe(true);
    // Same game time to dock, within a frame or two of the slower clock.
    expect(Math.abs(slow.seconds - fast.seconds)).toBeLessThan(0.6);
  });
});
