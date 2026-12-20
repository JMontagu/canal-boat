import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AudioEngine } from '../src/ui/audio';

/** A stand-in for the Web Audio API that records what is made and started. */
class FakeParam {
  value = 0;
  setValueAtTime(): this {
    return this;
  }
  linearRampToValueAtTime(): this {
    return this;
  }
  exponentialRampToValueAtTime(): this {
    return this;
  }
  setTargetAtTime(): this {
    return this;
  }
}
class FakeNode {
  gain = new FakeParam();
  frequency = new FakeParam();
  Q = new FakeParam();
  type = '';
  buffer: unknown = null;
  loop = false;
  playbackRate = new FakeParam();
  started: number[] = [];
  connect<T>(n: T): T {
    return n;
  }
  start(at = 0): void {
    this.started.push(at);
  }
  stop(): void {}
}
class FakeContext {
  currentTime = 10;
  sampleRate = 8000;
  destination = new FakeNode();
  all: Array<{ kind: string; node: FakeNode }> = [];
  private make(kind: string): FakeNode {
    const n = new FakeNode();
    this.all.push({ kind, node: n });
    return n;
  }
  createGain = (): FakeNode => this.make('gain');
  createOscillator = (): FakeNode => this.make('osc');
  createBufferSource = (): FakeNode => this.make('buffer');
  createBiquadFilter = (): FakeNode => this.make('filter');
  createBuffer(_c: number, len: number): { getChannelData: () => Float32Array } {
    return { getChannelData: () => new Float32Array(len) };
  }
  resume(): Promise<void> {
    return Promise.resolve();
  }
}

let ctx: FakeContext;
let engine: AudioEngine;
const g = globalThis as unknown as { window?: unknown };

beforeEach(() => {
  ctx = new FakeContext();
  g.window = {
    AudioContext: function () {
      return ctx;
    },
  };
  engine = new AudioEngine();
  engine.start();
});
afterEach(() => {
  delete g.window;
});

const since = (mark: number): Array<{ kind: string; node: FakeNode }> => ctx.all.slice(mark);

describe('AudioEngine weir gate', () => {
  it('makes a ratchet of clacks, a timber groan, a chain rattle and a final knock', () => {
    const mark = ctx.all.length;
    engine.weirGate(true);
    const made = since(mark);
    const buffers = made.filter((m) => m.kind === 'buffer');
    const oscs = made.filter((m) => m.kind === 'osc');
    expect(buffers.length).toBeGreaterThanOrEqual(13);
    expect(oscs.length).toBeGreaterThanOrEqual(4);
    expect(oscs.some((o) => o.node.type === 'sawtooth')).toBe(true);
    expect(oscs.some((o) => o.node.type === 'square')).toBe(true);
  });

  it('quickens the ratchet when it opens and slows it when it closes', () => {
    const gaps = (open: boolean): number[] => {
      const mark = ctx.all.length;
      engine.weirGate(open);
      const t = since(mark)
        .filter((m) => m.kind === 'buffer')
        .map((m) => m.node.started[0] as number)
        .filter((x) => x !== undefined)
        .slice(0, 12);
      return t.slice(1).map((x, i) => x - (t[i] as number));
    };
    const open = gaps(true);
    const close = gaps(false);
    expect(open[0] as number).toBeGreaterThan(open[open.length - 1] as number);
    expect(close[0] as number).toBeLessThan(close[close.length - 1] as number);
  });

  it('is its own sound: it leaves the water, boat and weather loops untouched', () => {
    const e = engine as unknown as Record<string, FakeNode>;
    const before = [e.fillGain, e.lapGain, e.boatGain].map((n) => n?.gain.value);
    engine.weirGate(true);
    engine.weirGate(false);
    expect([e.fillGain, e.lapGain, e.boatGain].map((n) => n?.gain.value)).toEqual(before);
  });

  it('sounds different opening and closing, and does nothing before the audio has started', () => {
    const count = (open: boolean): number => {
      const mark = ctx.all.length;
      engine.weirGate(open);
      return since(mark).length;
    };
    expect(count(true)).toBeGreaterThan(20);
    expect(count(false)).toBeGreaterThan(20);
    const quiet = new AudioEngine();
    expect(() => quiet.weirGate(true)).not.toThrow();
    expect(() => quiet.chime()).not.toThrow();
    expect(() => quiet.chisel()).not.toThrow();
  });
});

describe('AudioEngine completion and masons', () => {
  it('rings a four-note chime', () => {
    const mark = ctx.all.length;
    engine.chime();
    expect(since(mark).filter((m) => m.kind === 'osc')).toHaveLength(4);
  });

  it('taps a few times with a chisel', () => {
    const mark = ctx.all.length;
    engine.chisel();
    expect(since(mark).filter((m) => m.kind === 'buffer')).toHaveLength(4);
  });
});

describe('AudioEngine clearing sounds', () => {
  it('chops with three blows and a crash of the falling tree', () => {
    const mark = ctx.all.length;
    engine.chop();
    const made = since(mark);
    // Three axe blows each make a thud and a crack, then the crash and the landing thud.
    expect(made.filter((m) => m.kind === 'osc').length).toBeGreaterThanOrEqual(4);
    expect(made.filter((m) => m.kind === 'buffer').length).toBeGreaterThanOrEqual(4);
    const starts = made.filter((m) => m.kind === 'osc').map((m) => m.node.started[0] as number);
    expect(Math.max(...starts) - Math.min(...starts)).toBeGreaterThan(1.5);
  });

  it('rustles softly for the flowers, and is a different sound to the chopping', () => {
    const mark = ctx.all.length;
    engine.rustle();
    const rustle = since(mark);
    const mark2 = ctx.all.length;
    engine.chop();
    const chop = since(mark2);
    expect(rustle.filter((m) => m.kind === 'osc')).toHaveLength(0);
    expect(rustle.filter((m) => m.kind === 'buffer')).toHaveLength(1);
    expect(chop.length).toBeGreaterThan(rustle.length * 3);
  });

  it('is safe to call before the audio has started', () => {
    const quiet = new AudioEngine();
    expect(() => quiet.chop()).not.toThrow();
    expect(() => quiet.rustle()).not.toThrow();
  });
});
