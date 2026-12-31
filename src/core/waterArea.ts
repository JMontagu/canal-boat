import type { Config } from './config';
import type { Pt } from './heightmap';
import type { MapData } from './mapgen';
import { wallOffset } from './retaining';

/** The lock's water: from its middle, this far either way along it, and this far either side. */
export const LOCK_WATER = { along: 2.4, half: 1.65 } as const;
/** The strip of water past the gates reaches this far from the lock's middle. */
export const EXIT_WATER_END = 3.35;

/** How far the water reaches either side of a canal's middle, `depth` deep, or against stone. */
export function waterHalf(canal: Config['canal'], depth: number, stone: boolean): number {
  const full = canal.width / 2 + depth * canal.bankRun * 0.95;
  return stone ? Math.min(full, wallOffset(canal) - 0.08) : full;
}

/** A stretch of water: a line down its middle, and how far it reaches either side at each point. */
export interface Stretch {
  pts: readonly Pt[];
  half: readonly number[];
}

/** The lock's water, the supply canal behind it, and the strip past its gates `exit` wide. */
export function lockStretches(
  { lock, feeder }: Pick<MapData, 'lock' | 'feeder'>,
  canal: Config['canal'],
  exit: number | null,
): Stretch[] {
  const at = (f: number): Pt => ({
    x: lock.pos.x + lock.dir.x * f,
    z: lock.pos.z + lock.dir.z * f,
  });
  const stone = waterHalf(canal, canal.depth, true);
  const out: Stretch[] = [
    {
      pts: [at(-LOCK_WATER.along), at(LOCK_WATER.along)],
      half: [LOCK_WATER.half, LOCK_WATER.half],
    },
    { pts: feeder, half: feeder.map(() => stone) },
  ];
  if (exit !== null)
    out.push({ pts: [at(LOCK_WATER.along), at(EXIT_WATER_END)], half: [exit, exit] });
  return out;
}

/** How far short of the water's edge `keepOnWater` leaves a point it moves. */
const SHORT = 0.02;

/**
 * `p` if it lies on any of the stretches of water; else the nearest point just inside the edge of
 * the one it has strayed least from.
 */
export function keepOnWater(p: Pt, water: readonly Stretch[]): Pt {
  let best = p;
  let over = Infinity;
  for (const { pts, half } of water)
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i] as Pt;
      const b = pts[i + 1] as Pt;
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const t = Math.min(
        1,
        Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)),
      );
      const [x, z] = [a.x + dx * t, a.z + dz * t];
      const d = Math.hypot(p.x - x, p.z - z);
      const reach = (half[i] as number) + ((half[i + 1] as number) - (half[i] as number)) * t;
      if (d <= reach) return p;
      if (d - reach < over) {
        over = d - reach;
        const k = Math.max(0, reach - SHORT) / d;
        best = { x: x + (p.x - x) * k, z: z + (p.z - z) * k };
      }
    }
  return best;
}
