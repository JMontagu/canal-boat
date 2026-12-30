import type { Pt } from './heightmap';

export interface BoatPose {
  pt: Pt;
  dir: Pt;
}

/**
 * How a boat `length` long lies on a track, its middle `mid` along it: it heads from a point a
 * third of its length behind the middle to one as far ahead, and sits halfway between them. So it
 * turns smoothly, and keeps off the banks on a bend.
 */
export function poseOn(pointAt: (s: number) => Pt, mid: number, length: number): BoatPose {
  const a = pointAt(mid - length / 3);
  const b = pointAt(mid + length / 3);
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return {
    pt: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 },
    dir: { x: (b.x - a.x) / len, z: (b.z - a.z) / len },
  };
}
