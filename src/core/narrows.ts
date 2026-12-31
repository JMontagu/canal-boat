import { bridgeShape } from './bridgeShape';
import type { Config } from './config';
import type { PathBridge } from './footpath';
import type { Pt } from './heightmap';
import { GATES } from './lockGates';

/**
 * A tight place the boat passes through: from `from` to `to` along `dir` from `at`, nothing may be
 * farther than `half(along)` from the line.
 */
export interface Narrows {
  at: Pt;
  dir: Pt;
  from: number;
  to: number;
  half: (along: number) => number;
}

/** What the boat keeps clear of the stone and timber by. */
const SPARE = 0.05;

/** The way between the open lock gates. */
export function gateNarrows(lock: { pos: Pt; dir: Pt }): Narrows {
  const end = GATES.along + GATES.leaf * Math.sin(GATES.swing);
  const tip = GATES.hinge - GATES.leaf * Math.cos(GATES.swing);
  return {
    at: lock.pos,
    dir: lock.dir,
    from: GATES.along,
    // A little past the leaves' ends, for their corners.
    to: end + 0.2,
    half: (along) =>
      GATES.hinge -
      ((GATES.hinge - tip) * (along - GATES.along)) / (end - GATES.along) -
      GATES.half -
      SPARE,
  };
}

/** The hole under a path bridge. */
export function bridgeNarrows(b: PathBridge, cfg: Pick<Config, 'bridge' | 'towpath'>): Narrows {
  // The arch's crown stands toward the towpath; the hole for the water is on the canal's line.
  const { crown, channel } = bridgeShape(cfg.bridge, cfg.towpath);
  const half = channel / 2 - SPARE;
  return {
    at: { x: b.at.x - b.dir.z * crown, z: b.at.z + b.dir.x * crown },
    dir: b.dir,
    from: -b.width / 2,
    to: b.width / 2,
    half: () => half,
  };
}
