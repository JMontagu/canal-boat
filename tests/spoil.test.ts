import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, cloneConfig } from '../src/core/config';
import { dist } from '../src/core/geometry';
import { GRID_N, type Pt } from '../src/core/heightmap';
import { generateMap } from '../src/core/mapgen';
import { placeSpoil } from '../src/core/spoil';

const cfg = cloneConfig(DEFAULT_CONFIG);
const map = generateMap(7, GRID_N, {
  treeDensity: 0,
  flowerDensity: 0,
  path: { ...cfg.path, enabled: false },
});
const c = cfg.canal;
const offset = c.width / 2 + c.depth * c.bankRun + c.spoilClearance + 1;

/** A clear stretch of the map: halfway along the route, well away from the lock and the dock. */
const mid = map.route[Math.floor(map.route.length / 2)] as Pt;
const prev = { x: mid.x - 1, z: mid.z };

describe('spoil placement', () => {
  it('throws spoil beyond the cut on the given bank, then turns to the other bank', () => {
    const left = placeSpoil(map, c, mid, prev, 1);
    expect(left.pile).toMatchObject({ x: mid.x, radius: 1.1, height: 0.55 });
    expect(left.pile?.z).toBeCloseTo(mid.z + offset, 9);
    expect(left.side).toBe(-1);
    const right = placeSpoil(map, c, mid, prev, -1);
    expect(right.pile?.z).toBeCloseTo(mid.z - offset, 9);
    expect(right.side).toBe(1);
  });

  it('uses the other bank when one has no room, and none at all when neither has', () => {
    const atLock = map.lock.pos;
    const none = placeSpoil(map, c, atLock, { x: atLock.x - 1, z: atLock.z }, 1);
    expect(none).toEqual({ pile: null, side: 1 });
    // A point just inside the map edge: only the inland bank is on the map.
    const edge = { x: mid.x, z: map.hm.worldOf(1) };
    const r = placeSpoil(map, c, edge, { x: edge.x - 1, z: edge.z }, -1);
    expect(r.pile?.z).toBeCloseTo(edge.z + offset, 9);
    expect(r.side).toBe(-1);
  });

  it('keeps clear of the houses', () => {
    const h = map.village.houses[0] as (typeof map.village.houses)[number];
    // Digging beside a house, whose bank falls on it: the spoil goes to the far bank.
    const at = { x: h.x, z: h.z - offset };
    const r = placeSpoil(map, c, at, { x: at.x - 1, z: at.z }, 1);
    expect(r.pile?.z).toBeCloseTo(at.z - offset, 9);
    expect(r.side).toBe(1);
    for (const house of map.village.houses) {
      const q = { x: house.x, z: house.z - offset };
      const p = placeSpoil(map, c, q, { x: q.x - 1, z: q.z }, 1).pile;
      if (p) expect(dist(p, house)).toBeGreaterThanOrEqual(house.radius + 1.5);
    }
  });
});
