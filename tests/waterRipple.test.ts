import { describe, expect, it } from 'vitest';
import { cloneConfig, DEFAULT_CONFIG, type Config } from '../src/core/config';
import { WaterRipple } from '../src/view/waterRipple';

const look = (over: Partial<Config['look']> = {}): Config['look'] => ({
  ...cloneConfig(DEFAULT_CONFIG).look,
  ...over,
});
/** Spots along and across a long stretch of water. */
const spots = Array.from({ length: 600 }, (_, i) => ({
  x: (i % 100) * 0.7 - 35,
  z: Math.floor(i / 100) * 0.6 - 2,
}));
const read = (r: WaterRipple): number[] => spots.map((p) => r.at(p.x, p.z));

describe('WaterRipple', () => {
  it('look-and-feel AC-24: moves at the set speed, whatever the frame rate', () => {
    const fast = new WaterRipple();
    const slow = new WaterRipple();
    const twice = new WaterRipple();
    for (let i = 0; i < 600; i++) fast.update(1 / 60, look({ waterRippleSpeed: 0.4 }));
    for (let i = 0; i < 40; i++) slow.update(1 / 4, look({ waterRippleSpeed: 0.4 }));
    for (let i = 0; i < 300; i++) twice.update(1 / 60, look({ waterRippleSpeed: 0.8 }));
    read(fast).forEach((v, i) => {
      expect(v).toBeCloseTo(read(slow)[i] as number, 4);
      expect(v).toBeCloseTo(read(twice)[i] as number, 4);
    });
  });

  it('look-and-feel AC-24: moves, and stops where it is at speed 0', () => {
    const r = new WaterRipple();
    r.update(0, look());
    const start = read(r);
    r.update(5, look());
    const moved = read(r);
    expect(moved).not.toEqual(start);
    r.update(10, look({ waterRippleSpeed: 0 }));
    expect(read(r)).toEqual(moved);
  });

  it('look-and-feel AC-24: is gone at strength 0', () => {
    const r = new WaterRipple();
    r.update(3, look({ waterRipple: 0 }));
    for (const v of read(r)) expect(v).toBe(0);
  });

  it('shows light and dark in equal measure, within its strength', () => {
    const r = new WaterRipple();
    r.update(3, look({ waterRipple: 1 }));
    const all = read(r);
    expect(Math.max(...all)).toBeGreaterThan(0.5);
    expect(Math.min(...all)).toBeLessThan(-0.5);
    for (const v of all) expect(Math.abs(v)).toBeLessThanOrEqual(1);
    expect(Math.abs(all.reduce((a, b) => a + b, 0) / all.length)).toBeLessThan(0.15);
  });
});
