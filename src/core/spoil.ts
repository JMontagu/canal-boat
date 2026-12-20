import type { Pile } from './canal';
import type { Config } from './config';
import { dist } from './geometry';
import type { Pt } from './heightmap';
import type { MapData } from './mapgen';

/** The crew throws up a spoil pile every this many units dug. */
export const PILE_EVERY = 3;

/** What spoil placement keeps clear of. */
export type SpoilMap = Pick<MapData, 'hm' | 'lock' | 'dock' | 'feeder' | 'outflow' | 'village'>;

/**
 * Where the spoil dug at `at`, coming from `prev`, is thrown: on the bank at `side` (1 left, -1
 * right), beyond the cut, or else on the other bank. Piles keep clear of the map edge, the lock,
 * the dock, the feeder and outflow canals and the houses. Each bank tried flips the side, so the
 * piles alternate. Returns the pile, or null if neither bank has room, and the next side to try.
 */
export function placeSpoil(
  map: SpoilMap,
  canal: Config['canal'],
  at: Pt,
  prev: Pt,
  side: 1 | -1,
): { pile: Pile | null; side: 1 | -1 } {
  const hx = at.x - prev.x;
  const hz = at.z - prev.z;
  const len = Math.hypot(hx, hz) || 1;
  const nx = -hz / len;
  const nz = hx / len;
  const offset = canal.width / 2 + canal.depth * canal.bankRun + canal.spoilClearance + 1;
  let next = side;
  for (let attempt = 0; attempt < 2; attempt++) {
    const s = next;
    next = s === 1 ? -1 : 1;
    const pile: Pile = {
      x: at.x + nx * s * offset,
      z: at.z + nz * s * offset,
      radius: 1.1,
      height: 0.55,
    };
    if (!map.hm.inside(pile)) continue;
    if (dist(pile, map.lock.pos) < 7 || dist(pile, map.dock.pos) < 5) continue;
    if (map.feeder.some((f) => dist(f, pile) < 4)) continue;
    if (map.outflow.some((f) => dist(f, pile) < 4)) continue;
    if (map.village.houses.some((h) => dist(h, pile) < h.radius + 1.5)) continue;
    return { pile, side: next };
  }
  return { pile: null, side: next };
}
