import { bedAt, edgeOf, type PoundShape } from './earthworks';
import type { Heightmap, Pt } from './heightmap';
import { towpathCut } from './towpath';

/** A cut that has not met the land this far out is no longer followed. */
const FAR = 20;

/**
 * The height of the banks at `at`, a point on a canal running `heading` there: the higher of the
 * two tops of the cut beside it. That is the land where the cut's side meets it, and never lower
 * than the earth heaped to hold the water, or to carry the towpath on the canal's right.
 */
export function bankTop(hm: Heightmap, at: Pt, heading: Pt, s: PoundShape): number {
  const bed = bedAt(hm.groundAt(at.x, at.z), s);
  const len = Math.hypot(heading.x, heading.z) || 1;
  const right = { x: heading.z / len, z: -heading.x / len };
  const half = s.canal.width / 2;
  const edge = edgeOf(s.canal);
  let banks = s.level + (s.towpath?.height ?? 0);
  for (const side of [1, -1]) {
    const tow = side === 1 ? s.towpath : undefined;
    for (let d = half; d < FAR; d += 0.1) {
      const land = hm.groundAt(at.x + right.x * side * d, at.z + right.z * side * d);
      const cut = tow ? towpathCut(d, edge, bed, s.canal, tow) : bed + (d - half) / s.canal.bankRun;
      if (cut >= land) {
        banks = Math.max(banks, land);
        break;
      }
    }
  }
  return banks;
}
