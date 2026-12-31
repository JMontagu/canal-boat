import type { Pt } from './heightmap';

export interface BoatPose {
  /** The hull's middle. */
  pt: Pt;
  dir: Pt;
}

/**
 * How a boat `length` long lies on a track, its bow `bow` along it. It turns about the point
 * `pivot` along it from the bow (a fraction, at most 0.5): there it heads from a point a third of
 * its length behind to one as far ahead, and sits halfway between them, so that point moves
 * straight ahead with no sideways slip. The rest of the hull lies in line with it, so on a bend the
 * stern swings out wider than the bow.
 */
export function poseOn(
  pointAt: (s: number) => Pt,
  bow: number,
  length: number,
  pivot: number,
): BoatPose {
  const at = bow - pivot * length;
  const a = pointAt(at - length / 3);
  const b = pointAt(at + length / 3);
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const dir = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
  const back = (0.5 - pivot) * length;
  return {
    pt: { x: (a.x + b.x) / 2 - dir.x * back, z: (a.z + b.z) / 2 - dir.z * back },
    dir,
  };
}
