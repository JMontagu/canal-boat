import { describe, expect, it } from 'vitest';
import { partsReport, partsText, PartTimer } from '../src/bench/parts';
import { benchRequest } from '../src/bench/request';

describe('The bench splitting a frame between its parts', () => {
  it('counts a part called by another for itself alone, so the parts add up to the frame', () => {
    let now = 0;
    const works = {
      outer() {
        now += 2;
        this.inner();
        now += 3;
      },
      inner() {
        now += 10;
      },
    };
    const timer = new PartTimer(() => now);
    timer.watch([
      { name: 'outer', on: works, key: 'outer' },
      { name: 'inner', on: works, key: 'inner' },
    ]);
    works.outer(); // Outside a timed frame, nothing is counted.
    const times = timer.time(() => {
      now += 1;
      works.outer();
      works.inner();
    });
    expect(Object.fromEntries(times)).toEqual({ outer: 5, inner: 20, 'the rest': 1 });
  });

  it('keeps timing after a part throws', () => {
    const works = {
      fails: () => {
        throw new Error('no');
      },
    };
    const timer = new PartTimer(() => 0);
    timer.watch([{ name: 'fails', on: works, key: 'fails' }]);
    expect(() => timer.time(works.fails)).toThrow('no');
    expect([...timer.time(() => {}).keys()]).toEqual(['the rest']);
    expect(() => timer.watch([{ name: 'x', on: works, key: 'gone' }])).toThrow('x has no gone');
  });

  it('names the frame that is slow in every pass, not one that paused once', () => {
    const pass = (paused: number) =>
      Array.from({ length: 6 }, (_, i) => ({
        phase: i < 4 ? 'digging' : 'building',
        parts: new Map([
          ['game', i === 4 ? 30 : 2],
          ['grass', i === paused ? 90 : 1],
        ]),
      }));
    const report = partsReport('digging', [pass(0), pass(1), pass(2)]);
    expect(report.typical).toBe(3);
    expect(report.slowest).toMatchObject({ frame: 4, ms: 31 });
    expect(Object.fromEntries(report.slowest.parts)).toEqual({ game: 30, grass: 1 });
    expect(report.phases.map((p) => [p.phase, p.frames])).toEqual([
      ['digging', 12],
      ['building', 6],
    ]);
    expect(partsText(report)).toContain('building, 6 frames, ms a frame:\n    16.0  game');
  });

  it('reads the view to split, and whether to send the results, from the address', () => {
    expect(benchRequest('?bench&send&parts=digging')).toMatchObject({
      parts: 'digging',
      send: true,
      hold: null,
    });
    expect(benchRequest('?bench&parts=nowhere')?.parts).toBeNull();
  });
});
