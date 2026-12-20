import { describe, expect, it } from 'vitest';
import { arcStep, gravityFor, steerStep, turnCircles } from '../src/core/steering';

const prev = { x: -0.5, z: 0 };
const last = { x: 0, z: 0 };

describe('steerStep', () => {
  it('goes straight when the target is dead ahead', () => {
    const n = steerStep(last, prev, { x: 20, z: 0 }, 5, 0.5);
    expect(n?.x).toBeCloseTo(0.5);
    expect(n?.z).toBeCloseTo(0);
  });

  it('turns at the limited rate toward a target off to one side', () => {
    const n = steerStep(last, prev, { x: 20, z: 20 }, 5, 0.5) as { x: number; z: number };
    expect(Math.atan2(n.z, n.x)).toBeCloseTo(0.5 / 5, 5);
    const m = steerStep(last, prev, { x: 20, z: -20 }, 5, 0.5) as { x: number; z: number };
    expect(Math.atan2(m.z, m.x)).toBeCloseTo(-0.5 / 5, 5);
  });

  it('turns less when the target is only slightly off line', () => {
    const n = steerStep(last, prev, { x: 100, z: 1 }, 5, 0.5) as { x: number; z: number };
    expect(Math.atan2(n.z, n.x)).toBeLessThan(0.5 / 5);
  });

  it('refuses targets behind the end, beside it, or inside the turning circle', () => {
    expect(steerStep(last, prev, { x: -5, z: 0 }, 5, 0.5)).toBeNull();
    expect(steerStep(last, prev, { x: 0.5, z: 4 }, 5, 0.5)).toBeNull();
    expect(steerStep(last, prev, { x: 3, z: 3 }, 5, 0.5)).toBeNull();
  });

  it('accepts a target just outside the turning circle', () => {
    expect(steerStep(last, prev, { x: 5, z: 10.5 }, 5, 0.5)).not.toBeNull();
  });
});

describe('turnCircles', () => {
  it('puts the circles one radius to the left and right of the end', () => {
    const c = turnCircles(last, prev, 5);
    expect(c.heading).toEqual({ x: 1, z: 0 });
    expect(c.left.x).toBeCloseTo(0);
    expect(Math.abs(c.left.z)).toBeCloseTo(5);
    expect(c.right.z).toBeCloseTo(-c.left.z);
  });
});

describe('gravityFor', () => {
  const g = { strength: 1, range: 0.3, deadAngle: (4 * Math.PI) / 180 };
  const R = 5;
  /** A target on the circle of radius r that leaves the end along its heading, to the left. */
  const onCircle = (r: number, a = Math.PI / 2): { x: number; z: number } => ({
    x: r * Math.sin(a),
    z: r * (1 - Math.cos(a)),
  });

  it('pulls a target on the tightest circle fully onto it', () => {
    const r = gravityFor(last, prev, onCircle(R), R, g);
    expect(r?.pull).toBeCloseTo(1);
    expect(r?.curvature).toBeCloseTo(1 / R);
  });

  it('bends toward the right the same way, with the opposite sign', () => {
    const t = onCircle(R);
    const r = gravityFor(last, prev, { x: t.x, z: -t.z }, R, g);
    expect(r?.curvature).toBeCloseTo(-1 / R);
  });

  it('pulls harder the closer the line is to the tightest turn', () => {
    const pulls = [8, 7, 6, 5.5, 5.1].map(
      (r) => gravityFor(last, prev, onCircle(r), R, g)?.pull ?? 0,
    );
    expect(pulls[0]).toBe(0);
    for (let i = 1; i < pulls.length; i++)
      expect(pulls[i] as number).toBeGreaterThan(pulls[i - 1] as number);
  });

  it('bends the line toward the limit and never past it', () => {
    for (const r of [5, 5.2, 5.5, 6, 6.5, 7]) {
      const res = gravityFor(last, prev, onCircle(r), R, g);
      if (!res) continue;
      const natural = 1 / r;
      expect(Math.abs(res.curvature)).toBeGreaterThanOrEqual(natural - 1e-9);
      expect(Math.abs(res.curvature)).toBeLessThanOrEqual(1 / R + 1e-9);
    }
  });

  it('does nothing within a few degrees of straight ahead, so long lines stay straight', () => {
    expect(gravityFor(last, prev, { x: 30, z: 1 }, R, g)).toBeNull();
    expect(gravityFor(last, prev, { x: 30, z: -1.5 }, R, g)).toBeNull();
    expect(gravityFor(last, prev, { x: 6, z: 0.3 }, R, g)).toBeNull();
    const wide = { ...g, deadAngle: (60 * Math.PI) / 180 };
    expect(gravityFor(last, prev, onCircle(R), R, wide)).toBeNull();
  });

  it('does nothing for gentle bends far from the limit', () => {
    expect(gravityFor(last, prev, { x: 30, z: 10 }, R, g)).toBeNull();
    expect(gravityFor(last, prev, { x: 60, z: 25 }, R, g)).toBeNull();
  });

  it('is off when the strength or the range is zero, and weaker when the strength is lower', () => {
    expect(gravityFor(last, prev, onCircle(5.5), R, { ...g, strength: 0 })).toBeNull();
    expect(gravityFor(last, prev, onCircle(5.5), R, { ...g, range: 0 })).toBeNull();
    const weak = gravityFor(last, prev, onCircle(5.5), R, { ...g, strength: 0.4 });
    const strong = gravityFor(last, prev, onCircle(5.5), R, g);
    expect(weak?.pull ?? 0).toBeLessThan(strong?.pull ?? 0);
    expect(Math.abs(weak?.curvature ?? 0)).toBeLessThan(Math.abs(strong?.curvature ?? 0));
  });

  it('reaches further out from the limit when the range is wider', () => {
    const target = onCircle(7.5);
    expect(gravityFor(last, prev, target, R, { ...g, range: 0.2 })).toBeNull();
    expect(gravityFor(last, prev, target, R, { ...g, range: 0.5 })).not.toBeNull();
  });

  it('ignores targets behind the canal end or inside the circle', () => {
    expect(gravityFor(last, prev, { x: -5, z: 2 }, R, g)).toBeNull();
    expect(gravityFor(last, prev, { x: 3, z: 3 }, R, g)).toBeNull();
  });
});

type Pt2 = { x: number; z: number };

describe('arcStep', () => {
  it('follows a circle of the radius it is given', () => {
    const pts = [
      { x: -0.5, z: 0 },
      { x: 0, z: 0 },
    ];
    for (let i = 0; i < 40; i++) {
      pts.push(arcStep(pts[pts.length - 1] as Pt2, pts[pts.length - 2] as Pt2, 1 / 5, 0.5));
    }
    // The circle through any three neighbouring points has the radius the arc was given.
    for (let i = 2; i < pts.length; i++) {
      const [a, b, c] = [pts[i - 2], pts[i - 1], pts[i]] as [Pt2, Pt2, Pt2];
      const ab = Math.hypot(b.x - a.x, b.z - a.z);
      const bc = Math.hypot(c.x - b.x, c.z - b.z);
      const ca = Math.hypot(a.x - c.x, a.z - c.z);
      const area2 = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
      expect((ab * bc * ca) / (2 * area2)).toBeCloseTo(5, 1);
    }
  });

  it('goes straight with zero curvature, and curves right with a negative one', () => {
    const s = arcStep({ x: 0, z: 0 }, { x: -1, z: 0 }, 0, 0.5);
    expect(s.x).toBeCloseTo(0.5);
    expect(s.z).toBeCloseTo(0);
    expect(arcStep({ x: 0, z: 0 }, { x: -1, z: 0 }, -0.2, 0.5).z).toBeLessThan(0);
  });
});
