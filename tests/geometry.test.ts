import { describe, expect, it } from 'vitest';
import { distToPolyline, NearPolyline } from '../src/core/geometry';
import type { Pt } from '../src/core/heightmap';
import { mulberry32 } from '../src/core/noise';

/** A wavy line of 161 points across a 128-unit square, like a map's route curve. */
const wave: Pt[] = Array.from({ length: 161 }, (_, i) => ({
  x: -60 + (120 * i) / 160,
  z: 20 * Math.sin(i / 25),
}));

describe('near polyline', () => {
  it('gives exactly the polyline distance under the limit, and Infinity at or beyond it', () => {
    const near = new NearPolyline(wave, 18);
    const rand = mulberry32(42);
    let inside = 0;
    for (let k = 0; k < 20000; k++) {
      const p = { x: (rand() - 0.5) * 140, z: (rand() - 0.5) * 140 };
      const d = distToPolyline(p, wave);
      if (d < 18) {
        inside++;
        expect(near.dist(p)).toBe(d);
      } else {
        expect(near.dist(p)).toBe(Infinity);
      }
    }
    expect(inside).toBeGreaterThan(2000);
  });

  it('works for any run length, a single segment and points right on the line', () => {
    for (const run of [1, 3, 8, 200]) {
      const near = new NearPolyline(wave, 5, run);
      for (const q of wave) expect(near.dist(q)).toBe(distToPolyline(q, wave));
    }
    const seg = new NearPolyline(
      [
        { x: 0, z: 0 },
        { x: 10, z: 0 },
      ],
      3,
    );
    expect(seg.dist({ x: 5, z: 2 })).toBe(2);
    expect(seg.dist({ x: 5, z: 3 })).toBe(Infinity);
    expect(seg.dist({ x: 12, z: 0 })).toBe(2);
  });
});
