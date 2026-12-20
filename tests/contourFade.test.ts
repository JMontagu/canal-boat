import { describe, expect, it } from 'vitest';
import { ContourFade } from '../src/core/contourFade';

const t = { fadeIn: 0.25, hold: 4, fadeOut: 2, alwaysOn: false };

describe('ContourFade', () => {
  it('starts hidden and stays hidden without activity', () => {
    const f = new ContourFade();
    expect(f.update(1, t)).toBe(0);
  });

  it('fades in quickly on activity', () => {
    const f = new ContourFade();
    f.poke();
    expect(f.update(0.125, t)).toBeCloseTo(0.5);
    expect(f.update(0.2, t)).toBe(1);
  });

  it('holds, then fades out after stillness', () => {
    const f = new ContourFade();
    f.poke();
    f.update(0.5, t);
    expect(f.update(3, t)).toBe(1);
    expect(f.update(1.5, t)).toBeLessThan(1);
    expect(f.update(2, t)).toBe(0);
  });

  it('activity during the fade brings the ink back', () => {
    const f = new ContourFade();
    f.poke();
    f.update(0.5, t);
    f.update(5, t);
    const mid = f.alpha;
    f.poke();
    expect(f.update(0.1, t)).toBeGreaterThan(mid);
  });

  it('stays on when always on is set', () => {
    const f = new ContourFade();
    for (let i = 0; i < 20; i++) f.update(1, { ...t, alwaysOn: true });
    expect(f.alpha).toBe(1);
  });
});
