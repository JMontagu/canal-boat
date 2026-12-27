import { describe, expect, it } from 'vitest';
import { groundShape } from '../src/core/groundShape';
import { sharedMap } from './helpers';

describe('the ground formula', () => {
  it('survey-backdrop AC-13: gives the height at every point of the grid it was built from', () => {
    const m = sharedMap(3);
    const at = groundShape(m.ground);
    for (let iz = 0; iz < m.hm.n; iz += 17) {
      for (let ix = 0; ix < m.hm.n; ix += 17) {
        const h = at(m.hm.worldOf(ix), m.hm.worldOf(iz));
        expect(Math.fround(h)).toBe(m.hm.original[m.hm.index(ix, iz)]);
      }
    }
  });

  it('survey-backdrop AC-14: carries on past the edge, the same for a seed every time', () => {
    const plan = sharedMap(7).ground;
    const first = groundShape(plan);
    groundShape(sharedMap(2).ground)(200, -200);
    const second = groundShape(plan);
    const edge = sharedMap(7).hm.halfExtent;
    for (const x of [edge, edge + 0.01, 100, 400]) {
      expect(second(x, 12)).toBe(first(x, 12));
      expect(Number.isFinite(first(x, 12))).toBe(true);
    }
    expect(Math.abs(first(edge + 0.01, 12) - first(edge, 12))).toBeLessThan(0.05);
  });
});
