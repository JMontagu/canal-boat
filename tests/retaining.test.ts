import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../src/core/config';
import { WallMask, wallOffset, type WallSeg } from '../src/core/retaining';
import { RevisedList } from '../src/core/revised';

it('puts a wall just outside the water, at the same offset the stone banks use', () => {
  const { canal } = DEFAULT_CONFIG;
  expect(wallOffset(canal)).toBeCloseTo(canal.width / 2 + 0.2);
});

describe('wall mask', () => {
  const list = (...walls: WallSeg[]): RevisedList<WallSeg> => {
    const l = new RevisedList<WallSeg>();
    l.push(...walls);
    return l;
  };
  const left: WallSeg = { i: 4, side: 1, top: 7, bottom: 5, t0: 0 };
  const right: WallSeg = { i: 5, side: -1, top: 7, bottom: 5, t0: 0 };

  it('marks both samples a wall spans, bit 1 for the left bank and bit 2 for the right', () => {
    const m = new WallMask().of(list(left, right), 1, false);
    expect([...m.entries()].sort((a, b) => a[0] - b[0])).toEqual([
      [4, 1],
      [5, 3],
      [6, 2],
    ]);
  });

  it('leaves out walls that have not started yet', () => {
    const later = { ...right, t0: 5 };
    const mask = new WallMask();
    expect(mask.of(list(left, later), 1, true).has(6)).toBe(false);
    expect(mask.of(list(left, later), 6, true).get(6)).toBe(2);
  });

  it('keeps the same mask until the walls change, and rebuilds it while they rise', () => {
    const mask = new WallMask();
    const walls = list(left);
    const a = mask.of(walls, 1, false);
    expect(mask.of(walls, 9, false)).toBe(a);
    walls.push(right);
    const b = mask.of(walls, 9, false);
    expect(b).not.toBe(a);
    expect(b.get(6)).toBe(2);
    expect(mask.of(walls, 9, true)).not.toBe(b);
  });
});
