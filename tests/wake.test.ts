import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../src/core/config';
import { widthAt } from '../src/core/hull';
import { bowRipple, RIPPLE_REACH } from '../src/core/wake';
import { RippleMap } from '../src/view/ripples';

const { length, beam } = DEFAULT_CONFIG.boat;
/** A boat at the origin, its bow to +x. */
const pose = { pt: { x: 0, z: 0 }, dir: { x: 1, z: 0 } };

describe('the bow ripple', () => {
  it('boat-and-completion AC-31: curls off each side of the bow, clear of the hull, in the front quarter', () => {
    const [one, other] = ([1, -1] as const).map((sign) => bowRipple(pose, length, beam, sign));
    expect(RIPPLE_REACH).toBeLessThanOrEqual(0.25);
    one!.forEach(({ pt }, i) => {
      const u = 0.5 - pt.x / length;
      expect(u).toBeGreaterThanOrEqual(-1e-9);
      expect(u).toBeLessThanOrEqual(RIPPLE_REACH + 1e-9);
      expect(Math.abs(pt.z)).toBeGreaterThan((widthAt(u) * beam) / 2);
      expect(other![i]!.pt.x).toBeCloseTo(pt.x, 9);
      expect(other![i]!.pt.z).toBeCloseTo(-pt.z, 9);
    });
  });
});

describe('the ripples to the banks', () => {
  it('boat-and-completion AC-33: disturb only the water stamped, and clear away', () => {
    const map = new RippleMap();
    map.clear(10, 10);
    map.stamp(12, 9, 0.75, 0.8);
    expect(map.at(12, 9)).toBeGreaterThan(0.6);
    expect(map.at(14, 9)).toBe(0);
    map.clear(10, 10);
    expect(map.at(12, 9)).toBe(0);
  });
});
