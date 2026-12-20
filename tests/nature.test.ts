import { describe, expect, it } from 'vitest';
import { clearDelay, findClearing, flowerStage, treeParams, treeStage } from '../src/core/nature';

describe('treeParams', () => {
  it('gives the same tree for the same seed, and different trees for different seeds', () => {
    expect(treeParams(42)).toEqual(treeParams(42));
    expect(treeParams(42)).not.toEqual(treeParams(43));
  });

  it('keeps every tree in a sensible range, with a mix of light and dark', () => {
    let dark = 0;
    for (let s = 0; s < 1000; s++) {
      const p = treeParams(s * 7 + 1);
      expect(p.crown).toBeGreaterThanOrEqual(1.2);
      expect(p.crown).toBeLessThanOrEqual(1.6);
      expect(p.top).toBeGreaterThanOrEqual(0.8);
      expect(p.top).toBeLessThanOrEqual(1.1);
      expect(p.scale).toBeGreaterThanOrEqual(0.9);
      expect(p.scale).toBeLessThanOrEqual(1.4);
      expect(Math.abs(p.topDx)).toBeLessThanOrEqual(0.25);
      if (p.dark) dark++;
    }
    expect(dark / 1000).toBeGreaterThan(0.3);
    expect(dark / 1000).toBeLessThan(0.5);
  });
});

describe('treeStage', () => {
  const T = 2.8;
  it('stands until its turn, and is gone at the end', () => {
    expect(treeStage(-0.1, T).stage).toBe('standing');
    expect(treeStage(T, T).stage).toBe('gone');
    expect(treeStage(T + 5, T).stage).toBe('gone');
  });

  it('goes through chopping, falling, resting and fading, in order', () => {
    const order: string[] = [];
    for (let t = 0; t < T; t += 0.02) {
      const s = treeStage(t, T).stage;
      if (order[order.length - 1] !== s) order.push(s);
    }
    expect(order).toEqual(['chopping', 'falling', 'resting', 'fading']);
  });

  it('shakes under three blows before it falls, and does not fall while it shakes', () => {
    let peaks = 0;
    let prev = 0;
    let rising = false;
    for (let t = 0; t < T * 0.3; t += 0.005) {
      const s = treeStage(t, T);
      expect(s.fall).toBe(0);
      if (s.shake > prev) rising = true;
      else if (s.shake < prev && rising) {
        peaks++;
        rising = false;
      }
      prev = s.shake;
    }
    expect(peaks).toBe(3);
  });

  it('falls steadily from upright to lying down, then fades out', () => {
    let fall = 0;
    let fade = 0;
    for (let t = 0; t < T; t += 0.01) {
      const s = treeStage(t, T);
      expect(s.fall).toBeGreaterThanOrEqual(fall - 1e-9);
      expect(s.fade).toBeGreaterThanOrEqual(fade - 1e-9);
      fall = s.fall;
      fade = s.fade;
    }
    expect(fall).toBe(1);
    expect(treeStage(T * 0.7, T).fall).toBe(1);
    expect(treeStage(T * 0.7, T).fade).toBe(0);
    expect(treeStage(T * 0.95, T).fade).toBeGreaterThan(0.5);
  });

  it('takes as long as it is told', () => {
    expect(treeStage(1.4, 1.5).stage).toBe('fading');
    expect(treeStage(1, 6).stage).toBe('chopping');
  });
});

describe('flowerStage', () => {
  const T = 2;
  it('wilts, then browns, then shrinks away, never going back', () => {
    let wilt = 0;
    let brown = 0;
    let shrink = 0;
    for (let t = 0; t < T; t += 0.01) {
      const s = flowerStage(t, T);
      expect(s.wilt).toBeGreaterThanOrEqual(wilt - 1e-9);
      expect(s.brown).toBeGreaterThanOrEqual(brown - 1e-9);
      expect(s.shrink).toBeGreaterThanOrEqual(shrink - 1e-9);
      wilt = s.wilt;
      brown = s.brown;
      shrink = s.shrink;
    }
    expect(wilt).toBe(1);
    expect(brown).toBe(1);
  });

  it('droops first, browns while drooping, and only vanishes at the end', () => {
    expect(flowerStage(T * 0.2, T).wilt).toBeGreaterThan(0.3);
    expect(flowerStage(T * 0.2, T).brown).toBeGreaterThan(0);
    expect(flowerStage(T * 0.2, T).shrink).toBe(0);
    expect(flowerStage(T * 0.5, T).brown).toBeGreaterThan(0.4);
    expect(flowerStage(T * 0.6, T).shrink).toBe(0);
    expect(flowerStage(T * 0.9, T).shrink).toBeGreaterThan(0.4);
    expect(flowerStage(T, T).stage).toBe('gone');
    expect(flowerStage(-1, T).stage).toBe('standing');
  });
});

describe('findClearing', () => {
  const line = Array.from({ length: 21 }, (_, i) => ({ x: i, z: 0 }));
  it('finds what is within the radius of the line, with the nearest point', () => {
    const items = [
      { x: 5, z: 2.4 },
      { x: 5, z: 3.6 },
      { x: 25, z: 0 },
      { x: 10, z: -1 },
    ];
    const found = findClearing(line, items, 3);
    expect(found.map((f) => f.index)).toEqual([0, 3]);
    expect(found[0]?.nearest).toEqual({ x: 5, z: 0 });
    expect(found[1]?.nearest).toEqual({ x: 10, z: 0 });
  });

  it('skips items it is told to, and finds nothing for an empty line', () => {
    const items = [
      { x: 5, z: 1 },
      { x: 6, z: 1 },
    ];
    expect(findClearing(line, items, 3, (i) => i === 0).map((f) => f.index)).toEqual([1]);
    expect(findClearing([], items, 3)).toEqual([]);
  });
});

describe('clearDelay', () => {
  it('is a small delay that differs between items and is the same for the same item', () => {
    const d = [1, 2, 3, 4, 5, 6].map((s) => clearDelay(s * 1234, 0.7));
    for (const x of d) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(0.7);
    }
    expect(new Set(d.map((x) => x.toFixed(3))).size).toBeGreaterThan(4);
    expect(clearDelay(99, 0.7)).toBe(clearDelay(99, 0.7));
  });
});
