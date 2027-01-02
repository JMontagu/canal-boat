import { describe, expect, it } from 'vitest';
import { InputGate, isSkip, StartPress } from '../src/ui/loadingScreen';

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
  it('starts when a press that began on the page is let go', () => {
    const press = new StartPress();
    expect(press.starts({ type: 'pointerup', timeStamp: 1 })).toBe(false);
    expect(press.starts({ type: 'pointerdown', timeStamp: 2 })).toBe(false);
    expect(press.starts({ type: 'pointerup', timeStamp: 3 })).toBe(true);
  });

  it('starts on Space or Enter as they go down, and not on one held or on another key', () => {
    const press = new StartPress();
    expect(press.starts(key('keydown', 1, 'Space', true))).toBe(false);
    expect(press.starts(key('keydown', 2, 'KeyA'))).toBe(false);
    expect(press.starts(key('keyup', 3, 'Enter'))).toBe(false);
    expect(press.starts(key('keydown', 4, 'Enter'))).toBe(true);
    expect(press.starts(key('keydown', 5, 'Space'))).toBe(true);
  });

  it('gives up a press the browser takes away', () => {
    const press = new StartPress();
    press.starts({ type: 'pointerdown', timeStamp: 1 });
    press.starts({ type: 'pointercancel', timeStamp: 2 });
    expect(press.starts({ type: 'pointerup', timeStamp: 3 })).toBe(false);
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
