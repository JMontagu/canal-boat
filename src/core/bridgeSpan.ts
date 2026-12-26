import type { Config } from './config';
import { cuttingReach, type PoundShape } from './earthworks';
import type { DeckEnds } from './footpath';
import type { Heightmap, Pt } from './heightmap';
import { SAMPLE_SPACING } from './mapgen';

/** How far a bridge's ends stand back from the top edge of a cutting. */
const BACK = 0.4;

/**
 * How long a bridge over canal sample `k` must be, and how high the land is at its ends: the usual
 * span, or longer over a cutting, to reach from one top edge to the other.
 */
export function bridgeSpan(
  hm: Heightmap,
  samples: readonly Pt[],
  k: number,
  dir: Pt,
  s: PoundShape,
  path: Config['path'],
): { halfSpan: number; ends: DeckEnds } {
  const at = samples[k] as Pt;
  const wide = Math.ceil(path.bridgeWidth / 2 / SAMPLE_SPACING);
  let halfSpan = path.bridgeHalfSpan;
  for (let i = Math.max(0, k - wide); i <= Math.min(samples.length - 1, k + wide); i++) {
    const r = cuttingReach(hm, samples, i, s);
    halfSpan = Math.max(halfSpan, r.left + BACK, r.right + BACK);
  }
  const end = (side: 1 | -1): number => {
    const d = side * halfSpan;
    return Math.max(0, hm.groundAt(at.x - dir.z * d, at.z + dir.x * d) - s.level);
  };
  return { halfSpan, ends: { left: end(1), right: end(-1) } };
}
