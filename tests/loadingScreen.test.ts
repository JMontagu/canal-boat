import { describe, expect, it } from 'vitest';
import { type GatedInput, InputGate, isSkip, StartPress } from '../src/ui/loadingScreen';

const key = (type: string, timeStamp: number, code = 'Space', repeat = false) => ({
  type,
  timeStamp,
  code,
  repeat,
});

describe('look-and-feel AC-21: input during loading', () => {
  it('ignores everything until the gate opens, and then lets input through', () => {
    const gate = new InputGate();
    expect(gate.passes({ type: 'pointerdown', timeStamp: 10 })).toBe(false);
    expect(gate.passes(key('keydown', 20))).toBe(false);
    gate.open(100);
    expect(gate.passes({ type: 'pointerdown', timeStamp: 100 })).toBe(true);
    expect(gate.passes(key('keydown', 110, 'KeyZ'))).toBe(true);
  });

  it('ignores input made during loading that arrives after the gate opens', () => {
    const gate = new InputGate();
    gate.open(100);
    expect(gate.passes({ type: 'pointerdown', timeStamp: 99 })).toBe(false);
    expect(gate.passes(key('keydown', 99))).toBe(false);
  });

  it('ignores a key held down since loading until it is let go', () => {
    const gate = new InputGate();
    gate.passes(key('keydown', 50));
    gate.open(100);
    expect(gate.passes(key('keydown', 120, 'Space', true))).toBe(false);
    // Another key held since the gate opened is not affected.
    expect(gate.passes(key('keydown', 121, 'KeyQ'))).toBe(true);
    expect(gate.passes(key('keydown', 125, 'KeyQ', true))).toBe(true);
    gate.passes(key('keyup', 130));
    expect(gate.passes(key('keydown', 140))).toBe(true);
    expect(gate.passes(key('keydown', 150, 'Space', true))).toBe(true);
  });
});

describe('opening AC-1: the press that starts the game', () => {
  /** A menu over the middle hundred pixels, which shows from 100 on. */
  const menu = () => new StartPress((x, y) => Math.abs(x) <= 50 && Math.abs(y) <= 50, 100);
  const point = (type: string, clientX: number, more: Partial<GatedInput> = {}): GatedInput => ({
    type,
    timeStamp: 200,
    clientX,
    clientY: 0,
    pointerId: 1,
    pointerType: 'mouse',
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    ...more,
  });
  const after = (...events: GatedInput[]) => {
    const press = menu();
    const started = events.map((e) => press.starts(e));
    return { press, started: started.includes(true), last: started[started.length - 1] };
  };

  it('starts when a press on the menu is let go there, by mouse or finger', () => {
    for (const pointerType of ['mouse', 'touch']) {
      const held = after(point('pointerdown', 10, { pointerType }));
      expect(held.started).toBe(false);
      expect(held.press.pressed).toBe(true);
      expect(held.press.starts(point('pointermove', 30, { pointerType }))).toBe(false);
      expect(held.press.starts(point('pointerup', 30, { pointerType }))).toBe(true);
      expect(held.press.pressed).toBe(false);
    }
  });

  it('starts nothing once slid off, even if the pointer comes back', () => {
    const slid = after(point('pointerdown', 0), point('pointermove', 80));
    expect(slid.press.pressed).toBe(false);
    expect(slid.press.starts(point('pointermove', 0))).toBe(false);
    expect(slid.press.pressed).toBe(false);
    expect(slid.press.starts(point('pointerup', 0))).toBe(false);
  });

  it('starts nothing for a press on the page beside the menu, or let go beside it', () => {
    expect(after(point('pointerdown', 80), point('pointerup', 80)).started).toBe(false);
    expect(after(point('pointerdown', 80), point('pointerup', 0)).started).toBe(false);
    expect(after(point('pointerdown', 0), point('pointerup', 80)).started).toBe(false);
  });

  it('gives up a press for another button, a second finger, Esc, or the browser', () => {
    const up = point('pointerup', 0);
    const down = point('pointerdown', 0);
    for (const e of [
      point('pointermove', 0, { buttons: 3 }),
      point('pointerdown', 10, { pointerId: 2, pointerType: 'touch' }),
      key('keydown', 200, 'Escape'),
      point('pointercancel', 0),
    ])
      expect(after(down, e, up).started).toBe(false);
    expect(after(point('pointerdown', 0, { button: 2, buttons: 2 }), up).started).toBe(false);
  });

  it('starts on Space or Enter as they go down, and not on one held or on another key', () => {
    const press = menu();
    expect(press.starts(key('keydown', 201, 'Space', true))).toBe(false);
    expect(press.starts(key('keydown', 202, 'KeyA'))).toBe(false);
    expect(press.starts(key('keyup', 203, 'Enter'))).toBe(false);
    expect(press.starts(key('keydown', 204, 'Enter'))).toBe(true);
    expect(press.starts(key('keydown', 205, 'Space'))).toBe(true);
  });

  it('ignores what was pressed before the menu showed, and is delivered late', () => {
    expect(after(key('keydown', 99, 'Enter')).started).toBe(false);
    expect(after(point('pointerdown', 0, { timeStamp: 99 }), point('pointerup', 0)).started).toBe(
      false,
    );
  });

  it('knows when a mouse is over the menu, and not a finger', () => {
    expect(after(point('pointermove', 0, { buttons: 0 })).press.hovered).toBe(true);
    expect(after(point('pointermove', 80, { buttons: 0 })).press.hovered).toBe(false);
    expect(after(point('pointermove', 0, { pointerType: 'touch' })).press.hovered).toBe(false);
  });
});

describe('opening AC-9: the press that skips', () => {
  it('is any press, tap or key made after the one that started it', () => {
    for (const code of ['Space', 'KeyA', 'Escape', 'ArrowLeft'])
      expect(isSkip(key('keydown', 11, code), 10)).toBe(true);
    expect(isSkip({ type: 'pointerdown', timeStamp: 11 }, 10)).toBe(true);
  });

  it('is not the rest of the press that started it, nor moving the mouse or scrolling', () => {
    for (const type of ['pointerup', 'touchend', 'mouseup', 'click', 'pointermove', 'wheel'])
      expect(isSkip({ type, timeStamp: 11 }, 10)).toBe(false);
    expect(isSkip(key('keyup', 11, 'Enter'), 10)).toBe(false);
    expect(isSkip(key('keydown', 11, 'Enter', true), 10)).toBe(false);
    expect(isSkip({ type: 'pointerdown', timeStamp: 9 }, 10)).toBe(false);
  });
});
