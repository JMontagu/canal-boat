import { describe, expect, it, vi } from 'vitest';
import { EndPress, endUsable } from '../src/ui/endPress';
import { dig, makeGame } from './helpers';

/** A press as the mouse makes it: the ring is the ten pixels round the origin. */
function setup() {
  const g = makeGame();
  const press = new EndPress(
    () => g.game,
    (s) => Math.hypot(s.x, s.y) <= 10,
  );
  const on = { x: 0, y: 0 };
  const off = { x: 30, y: 0 };
  return { ...g, press, on, off };
}

describe('a press on the canal end', () => {
  it('survey AC-31: turns the survey on, and off, only on release', () => {
    const { game, press, on } = setup();
    const start = vi.fn();
    const cancel = vi.fn();
    game.events.onSurveyStart = start;
    game.events.onSurveyCancel = cancel;
    expect(press.start(on)).toBe(true);
    expect(game.phase).toBe('idle');
    expect(press.release(on)).toBe(true);
    expect(game.phase).toBe('surveying');
    press.start(on);
    expect(game.phase).toBe('surveying');
    press.release(on);
    expect(game.phase).toBe('idle');
    expect(start).toHaveBeenCalledTimes(1);
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('survey AC-32: sliding off abandons it, and sliding back does not take it up', () => {
    const { game, press, on, off } = setup();
    press.start(on);
    expect(press.move(off)).toBe(false);
    expect(press.release(on)).toBe(false);
    expect(game.phase).toBe('idle');
    press.start(on);
    press.abandon();
    expect(press.release(on)).toBe(false);
    expect(game.phase).toBe('idle');
  });

  it('survey AC-21: is refused, and given up, while the end cannot be used', () => {
    const { game, map, press, on } = setup();
    press.start(on);
    game.toggleLock();
    expect(press.held).toBe(false);
    expect(press.release(on)).toBe(false);
    expect(press.start(on)).toBe(false);
    game.toggleLock();
    for (let i = 0; i < 300 && game.blocked; i++) game.update(1 / 30);
    expect(press.start(on)).toBe(true);
    press.abandon();
    dig(game, map.route);
    expect(game.site.connectedToDock).toBe(true);
    expect(endUsable(game)).toBe(false);
    expect(press.start(on)).toBe(false);
    game.undo();
    expect(endUsable(game)).toBe(true);
  });
});
