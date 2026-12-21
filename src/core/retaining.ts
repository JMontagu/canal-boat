import type { Planner } from './buildQueue';
import { builtWalls } from './changes';
import type { Config } from './config';
import type { Heightmap, Pt } from './heightmap';
import { cellDepth } from './water';
import type { RevisedList } from './revised';

/** A stretch of stone retaining wall, along one bank, between canal samples `i` and `i + 1`. */
export interface WallSeg {
  i: number;
  /** +1 is the bank to the left of the way the canal runs, -1 the right. */
  side: 1 | -1;
  /** Top of the coping, a little above the water. */
  top: number;
  /** Foot of the wall, below the lower ground it holds the water up from. */
  bottom: number;
  /** Game time when the wall starts to rise. */
  t0: number;
}

export interface FloatSpot {
  i: number;
  side: 1 | -1;
  /** How far the ground is below the edge of the water. */
  deficit: number;
}

type CanalCfg = Pick<Config, 'canal' | 'water'>;

/** Distance of a wall's inner face from the canal's centre line. */
export const wallOffset = (canal: Config['canal']): number => canal.width / 2 + 0.2;

function frame(samples: Pt[], i: number): { nx: number; nz: number } {
  const a = samples[Math.max(0, i - 1)] as Pt;
  const b = samples[Math.min(samples.length - 1, i + 1)] as Pt;
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { nx: -(b.z - a.z) / len, nz: (b.x - a.x) / len };
}

/**
 * Find the banks where the water would float. The canal's banks slope up from the bed to meet the
 * ground at the water's edge, which only works if the ground there is at least as high as the
 * water. On a side slope the downhill ground is lower, and the water's edge would hang in the air.
 */
export function findFloatingBanks(
  hm: Heightmap,
  samples: Pt[],
  from: number,
  to: number,
  cfg: CanalCfg,
  H: number,
): FloatSpot[] {
  const { canal, water } = cfg;
  const hw = canal.width / 2;
  const out: FloatSpot[] = [];
  for (let i = Math.max(0, from); i < Math.min(to, samples.length); i++) {
    const p = samples[i] as Pt;
    const bed = hm.surfaceAt(p.x, p.z);
    const d = cellDepth(H, bed, canal.depth, water.dryThreshold);
    if (d <= 0.05) continue;
    const level = bed + d;
    const { nx, nz } = frame(samples, i);
    const edge = hw + d * canal.bankRun;
    for (const side of [1, -1] as const) {
      let deficit = 0;
      for (const extra of [0, 0.3, 0.6]) {
        const L = edge + extra;
        const g = hm.surfaceAt(p.x + nx * side * L, p.z + nz * side * L);
        deficit = Math.max(deficit, level - g);
      }
      if (deficit > canal.wallTolerance) out.push({ i, side, deficit });
    }
  }
  return out;
}

/**
 * Plan the retaining walls for the canal samples [from, to). Short gaps between floating banks are
 * bridged and each run is extended a little either side, so the wall is continuous and sensible.
 */
export function planWalls(
  hm: Heightmap,
  samples: Pt[],
  from: number,
  to: number,
  cfg: CanalCfg,
  H: number,
): Array<Omit<WallSeg, 't0'>> {
  const { canal, water } = cfg;
  const start = Math.max(0, from - 1);
  const spans = Math.max(0, Math.min(to, samples.length) - 1 - start);
  if (spans === 0) return [];
  const spots = findFloatingBanks(hm, samples, start, to, cfg, H);
  const w0 = wallOffset(canal);
  const out: Array<Omit<WallSeg, 't0'>> = [];
  for (const side of [1, -1] as const) {
    const flagged: boolean[] = new Array<boolean>(spans).fill(false);
    let count = 0;
    for (const s of spots) {
      if (s.side !== side) continue;
      count++;
      for (const j of [s.i - 1 - start, s.i - start]) {
        if (j >= 0 && j < spans) flagged[j] = true;
      }
    }
    if (count < 2) continue;
    // Bridge short gaps, then widen each run by two spans.
    for (let j = 0; j < spans; j++) {
      if (flagged[j]) continue;
      let before = -1;
      for (let k = j - 1; k >= Math.max(0, j - 3); k--) if (flagged[k]) before = k;
      let after = -1;
      for (let k = j + 1; k <= Math.min(spans - 1, j + 3); k++) if (flagged[k]) after = k;
      if (before >= 0 && after >= 0) flagged[j] = true;
    }
    const wide = flagged.slice();
    flagged.forEach((f, j) => {
      if (!f) return;
      for (let k = Math.max(0, j - 2); k <= Math.min(spans - 1, j + 2); k++) wide[k] = true;
    });
    wide.forEach((f, j) => {
      if (!f) return;
      const i = start + j;
      const a = samples[i] as Pt;
      const b = samples[i + 1] as Pt;
      let top = -Infinity;
      let bottom = Infinity;
      for (const [idx, p] of [
        [i, a],
        [i + 1, b],
      ] as Array<[number, Pt]>) {
        const bed = hm.surfaceAt(p.x, p.z);
        top = Math.max(top, bed + cellDepth(H, bed, canal.depth, water.dryThreshold) + 0.2);
        const { nx, nz } = frame(samples, idx);
        for (const L of [w0 + 0.1, w0 + 0.9]) {
          bottom = Math.min(bottom, hm.surfaceAt(p.x + nx * side * L, p.z + nz * side * L));
        }
        bottom = Math.min(bottom, bed);
      }
      out.push({ i, side, top, bottom: bottom - 0.3 });
    });
  }
  out.sort((x, y) => x.i - y.i || y.side - x.side);
  return out;
}

/** The masons' retaining walls for a dug line, wherever the water would float. */
export const wallWorks: Planner = (line) => {
  const planned = planWalls(line.hm, line.samples, line.from, line.to, line.cfg, line.H);
  if (planned.length === 0) return null;
  const walls: WallSeg[] = planned.map((w) => ({ ...w, t0: 0 }));
  return {
    items: walls,
    place: () => {
      line.target.walls.push(...walls);
      return builtWalls(walls);
    },
  };
};

/**
 * Which banks have a retaining wall at each canal sample: bit 1 for the left, bit 2 for the right.
 * Walls still waiting to start are left out. The mask is kept and rebuilt only when the walls
 * change, or a few times a second while they are rising.
 */
export class WallMask {
  private key = '';
  private mask = new Map<number, number>();

  /** The mask of `walls` at `time`. `rising` while the masons are building. */
  of(walls: RevisedList<WallSeg>, time: number, rising: boolean): Map<number, number> {
    const key = `${walls.revision}:${rising ? Math.floor(time * 20) : 'still'}`;
    if (key === this.key) return this.mask;
    this.key = key;
    this.mask = new Map();
    for (const w of walls) {
      if (w.t0 > time) continue;
      const bit = w.side === 1 ? 1 : 2;
      for (const i of [w.i, w.i + 1]) this.mask.set(i, (this.mask.get(i) ?? 0) | bit);
    }
    return this.mask;
  }
}
