import type { Pt } from './heightmap';

/**
 * The next canal sample toward `target`, turning no tighter than `radius`. Returns null when the
 * target is behind the canal end or inside a turning circle, where the canal cannot reach it.
 */
export function steerStep(
  last: Pt,
  prev: Pt,
  target: Pt,
  radius: number,
  spacing: number,
): Pt | null {
  const hl = Math.hypot(last.x - prev.x, last.z - prev.z) || 1;
  const hx = (last.x - prev.x) / hl;
  const hz = (last.z - prev.z) / hl;
  const rx = target.x - last.x;
  const rz = target.z - last.z;
  const fwd = rx * hx + rz * hz;
  const lat = hx * rz - hz * rx;
  const R = Math.max(0.5, radius);
  if (fwd < 0 || Math.hypot(fwd, Math.abs(lat) - R) < R - 1e-6) return null;
  const maxTurn = spacing / R;
  const turn = Math.max(-maxTurn, Math.min(maxTurn, Math.atan2(lat, fwd)));
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  return {
    x: last.x + (hx * cos - hz * sin) * spacing,
    z: last.z + (hx * sin + hz * cos) * spacing,
  };
}

/** The two circles the canal turns along at its tightest, to the left and right of its end. */
export function turnCircles(
  last: Pt,
  prev: Pt,
  radius: number,
): { left: Pt; right: Pt; heading: Pt } {
  const hl = Math.hypot(last.x - prev.x, last.z - prev.z) || 1;
  const hx = (last.x - prev.x) / hl;
  const hz = (last.z - prev.z) / hl;
  return {
    heading: { x: hx, z: hz },
    left: { x: last.x - hz * radius, z: last.z + hx * radius },
    right: { x: last.x + hz * radius, z: last.z - hx * radius },
  };
}

export interface GravityCfg {
  /** How strongly a line near the tightest turn is pulled onto it, from 0 (off) to 1. */
  strength: number;
  /** How close to the tightest turn a line must be, as a share of it, before gravity acts. */
  range: number;
  /** Within this angle of straight ahead there is no gravity, in radians. */
  deadAngle: number;
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Survey gravity. Take the circle that leaves the canal end along its heading and passes through
 * the target. How tight it is, as a share `rho` of the tightest turn the canal can make, says how
 * close the line is to the limit. Near the limit the line is pulled onto the tightest arc, and the
 * closer it is the harder the pull. Near straight ahead there is no pull, so long straight lines
 * stay straight and wide sweeping bends snap to the radius limit.
 *
 * Returns null when there is no pull. Otherwise the curvature to follow, signed like the turn
 * (positive is toward the left), the pull from 0 to 1, and `rho`.
 */
export function gravityFor(
  last: Pt,
  prev: Pt,
  target: Pt,
  radius: number,
  g: GravityCfg,
): { curvature: number; pull: number; rho: number } | null {
  const hl = Math.hypot(last.x - prev.x, last.z - prev.z) || 1;
  const hx = (last.x - prev.x) / hl;
  const hz = (last.z - prev.z) / hl;
  const rx = target.x - last.x;
  const rz = target.z - last.z;
  const fwd = rx * hx + rz * hz;
  const lat = hx * rz - hz * rx;
  if (fwd <= 0 || g.strength <= 0 || g.range <= 0) return null;
  if (Math.abs(Math.atan2(lat, fwd)) <= g.deadAngle) return null;
  const kappa = (2 * lat) / (fwd * fwd + lat * lat);
  const R = Math.max(0.5, radius);
  const rho = Math.abs(kappa) * R;
  if (rho > 1 + 1e-9 || rho < 1 - g.range) return null;
  const pull = smooth(1 - g.range, 1, Math.min(1, rho)) * Math.min(1, g.strength);
  if (pull <= 0) return null;
  const pulled = rho + (1 - rho) * pull;
  return { curvature: (Math.sign(kappa) * pulled) / R, pull, rho };
}

/** One step of a fixed-curvature arc: turn by `curvature * spacing` and move `spacing` along. */
export function arcStep(last: Pt, prev: Pt, curvature: number, spacing: number): Pt {
  const hl = Math.hypot(last.x - prev.x, last.z - prev.z) || 1;
  const hx = (last.x - prev.x) / hl;
  const hz = (last.z - prev.z) / hl;
  const turn = curvature * spacing;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  return {
    x: last.x + (hx * cos - hz * sin) * spacing,
    z: last.z + (hx * sin + hz * cos) * spacing,
  };
}
