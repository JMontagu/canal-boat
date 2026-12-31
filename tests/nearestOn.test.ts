import { describe, expect, it } from 'vitest';
import type { Pt } from '../src/core/heightmap';
import { NearestOn } from '../src/core/nearestOn';
import { mulberry32 } from '../src/core/noise';

describe('NearestOn', () => {
  it('look-and-feel AC-30: finds the same sample as looking at every one', () => {
    const rand = mulberry32(5);
    let [x, z, h] = [0, 0, 0];
    const line: Pt[] = Array.from({ length: 300 }, () => {
      h += (rand() - 0.5) * 0.6;
      return { x: (x += Math.cos(h) * 0.5), z: (z += Math.sin(h) * 0.5) };
    });
    const nearest = new NearestOn(line);
    let found = 0;
    for (let n = 0; n < 3000; n++) {
      const on = line[Math.floor(rand() * line.length)] as Pt;
      const q = { x: on.x + (rand() - 0.5) * 40, z: on.z + (rand() - 0.5) * 40 };
      const after = rand() < 0.5 ? -Infinity : Math.floor(rand() * line.length);
      let best: { i: number; d: number } | null = null;
      line.forEach((p, i) => {
        const d = Math.hypot(p.x - q.x, p.z - q.z);
        if (i > after && d <= 12 && (!best || d < best.d)) best = { i, d };
      });
      expect(nearest.find(q, after, 12)).toEqual(best);
      if (best) found++;
    }
    expect(found).toBeGreaterThan(500);
    expect(new NearestOn([]).find({ x: 0, z: 0 }, -Infinity, 12)).toBeNull();
  });
});
