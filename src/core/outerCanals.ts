import type { Pt } from './heightmap';

/** One of the canals as it runs out past the map's edge: where it leaves, and which way. */
export interface OuterChannel {
  start: Pt;
  /** A unit vector pointing out, away from the map. */
  dir: Pt;
}

/** The two canals beyond the map: the feeder, which leaves the lock, and the outflow. */
export function outerChannels(map: {
  feeder: readonly Pt[];
  outflow: readonly Pt[];
  lock: { dir: Pt };
}): { feeder: OuterChannel; outflow: OuterChannel } {
  // The map's samples run from the edge inward (feeder) or outward (outflow): the first and last
  // sit on the edge, as the map builds them.
  const feederStart = map.feeder[0] as Pt;
  const last = map.outflow[map.outflow.length - 1] as Pt;
  const before = map.outflow[map.outflow.length - 2] as Pt;
  const ox = last.x - before.x;
  const oz = last.z - before.z;
  const len = Math.hypot(ox, oz) || 1;
  return {
    feeder: { start: feederStart, dir: { x: -map.lock.dir.x, z: -map.lock.dir.z } },
    outflow: { start: last, dir: { x: ox / len, z: oz / len } },
  };
}

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * How far a point is taken down into a canal's bed, from 0 (untouched) to 1 (the full bed). The
 * bed lies across the channel out to `halfWidth`, with a bank of `bank` units blending out beside
 * it. It ramps in from the map's edge over `ramp` units, so the join at the edge is untouched.
 */
export function channelWeight(
  p: Pt,
  ch: OuterChannel,
  halfWidth: number,
  bank: number,
  ramp: number,
): number {
  const along = (p.x - ch.start.x) * ch.dir.x + (p.z - ch.start.z) * ch.dir.z;
  if (along <= 0) return 0;
  const lx = p.x - ch.start.x - ch.dir.x * along;
  const lz = p.z - ch.start.z - ch.dir.z * along;
  const across = 1 - smooth(halfWidth, halfWidth + bank, Math.hypot(lx, lz));
  return across * smooth(0, ramp, along);
}
