import { describe, expect, it } from 'vitest';
import { createNoise2D, fbm, mulberry32, smoothstep } from '../src/core/noise';

describe('noise', () => {
  it('is deterministic for a seed and differs between seeds', () => {
    const a = createNoise2D(3);
    const b = createNoise2D(3);
    const c = createNoise2D(4);
    expect(a(1.3, 2.7)).toBe(b(1.3, 2.7));
    expect(a(1.3, 2.7)).not.toBe(c(1.3, 2.7));
  });

  it('stays in a sane range', () => {
    const n = createNoise2D(1);
    for (let i = 0; i < 500; i++) {
      const v = fbm(n, i * 0.37, i * 0.11);
      expect(Math.abs(v)).toBeLessThan(1.2);
    }
  });

  it('random generator is repeatable', () => {
    const r1 = mulberry32(5);
    const r2 = mulberry32(5);
    expect([r1(), r1(), r1()]).toEqual([r2(), r2(), r2()]);
  });

  it('smoothstep clamps', () => {
    expect(smoothstep(0, 1, -1)).toBe(0);
    expect(smoothstep(0, 1, 2)).toBe(1);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5);
  });
});
