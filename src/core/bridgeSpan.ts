import { bridgeShape } from './bridgeShape';
import type { Config } from './config';
import { bedAt, cuttingReach, type PoundShape } from './earthworks';
import type { DeckEnds } from './footpath';
import type { Heightmap, Pt } from './heightmap';
import { SAMPLE_SPACING } from './mapgen';

/** How far a bridge's ends stand back from the top edge of a cutting. */
const BACK = 0.4;

/**
 * Where the bridge over canal sample `k` stands, how long it is and how high the land is at its
 * ends: its centre at the crown of its arch, a little to the towpath's side of the canal, and its
 * usual length, or longer over a cutting, to reach from one top edge to the other.
 */
export function bridgeSpan(
  hm: Heightmap,
  samples: readonly Pt[],
  k: number,
  dir: Pt,
  s: PoundShape,
  bridge: Config['bridge'],
  towpath: Config['towpath'],
): { at: Pt; halfSpan: number; ends: DeckEnds; level: number } {
  const on = samples[k] as Pt;
  const { crown } = bridgeShape(bridge, towpath);
  // The towpath runs on the canal's right.
  const at = { x: on.x + dir.z * crown, z: on.z - dir.x * crown };
  const wide = Math.ceil(bridge.width / 2 / SAMPLE_SPACING);
  let halfSpan = bridge.length / 2;
  // Where the bed climbs under it, the whole bridge is lifted with the bed, and its towpath too.
  let level = s.level;
  for (let i = Math.max(0, k - wide); i <= Math.min(samples.length - 1, k + wide); i++) {
    const p = samples[i] as Pt;
    level = Math.max(level, bedAt(hm.groundAt(p.x, p.z), s) + s.canal.depth);
    const r = cuttingReach(hm, samples, i, s);
    halfSpan = Math.max(halfSpan, r.left + crown + BACK, r.right - crown + BACK);
  }
  const end = (side: 1 | -1): number => {
    const d = side * halfSpan;
    return Math.max(0, hm.groundAt(at.x - dir.z * d, at.z + dir.x * d) - level);
  };
  return { at, halfSpan, ends: { left: end(1), right: end(-1) }, level };
}
