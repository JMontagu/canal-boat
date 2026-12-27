import { describe, expect, it } from 'vitest';
import { InputGate } from '../src/ui/loadingScreen';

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
