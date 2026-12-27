import { mulberry32 } from './noise';
import type { TreeKind } from './treeKinds';

/** One tree of a clump on the open land beyond the map. */
export interface OuterTree {
  x: number;
  z: number;
  /** Sets the tree's height and shape, as on the map. */
  seed: number;
}

/** A clump of three trees, all of one kind, standing on the open land beyond the map. */
export interface OuterClump {
  kind: TreeKind;
  trees: OuterTree[];
}

/** A hill on the painted layers: where it stands round the map, and how big it is. */
export interface OuterHill {
  /** The bearing from the map's centre, in radians. */
  angle: number;
  /** How far round the hill runs to either side of its top, in radians. */
  halfWidth: number;
  /** How high its top stands, in units, on the nearest layer's scale. */
  height: number;
}

/** Trees per clump. */
export const CLUMP_TREES = 3;

/**
 * The woods on the open land beyond the map: `count` clumps, each at a random bearing and a
 * distance from `from` to `to` units from the map's centre. Seeded, so each map has its own
 * country. Nothing is placed on the map: `from` is kept past its edges by the caller.
 */
export function outerClumps(seed: number, count: number, from: number, to: number): OuterClump[] {
  const rand = mulberry32(seed * 7919 + 41);
  return Array.from({ length: Math.max(0, Math.floor(count)) }, () => {
    const a = rand() * Math.PI * 2;
    const r = from + rand() * (to - from);
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r;
    const roll = rand();
    const kind: TreeKind = roll < 0.5 ? 'oak' : roll < 0.75 ? 'poplar' : 'willow';
    const trees = Array.from({ length: CLUMP_TREES }, () => {
      const b = rand() * Math.PI * 2;
      const d = 2 + rand() * 4;
      return {
        x: cx + Math.cos(b) * d,
        z: cz + Math.sin(b) * d,
        seed: Math.floor(rand() * 1e6),
      };
    });
    return { kind, trees };
  });
}

/** The hills on the painted layers: `count` of them, spread round the whole map. */
export function outerHills(seed: number, count: number): OuterHill[] {
  const rand = mulberry32(seed * 6571 + 97);
  const n = Math.max(0, Math.floor(count));
  return Array.from({ length: n }, (_, i) => ({
    angle: ((i + rand() * 0.6) / Math.max(1, n)) * Math.PI * 2,
    halfWidth: 0.22 + rand() * 0.25,
    height: 40 + rand() * 40,
  }));
}

/** The shortest way round between two bearings, as a difference in (-PI, PI]. */
function bearingGap(a: number, b: number): number {
  const d = (((a - b) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2);
  return d - Math.PI;
}

/**
 * The height of a painted layer's ridge at `angle`, in units above the ground: a soft tree-line
 * with each hill raised over it. `scale` is the layer's share of the hills' height, 0 to 1.
 */
export function ridgeAt(angle: number, hills: readonly OuterHill[], scale: number): number {
  let h = 4 + 1.6 * Math.sin(9 * angle + 0.7) + 0.9 * Math.sin(23 * angle + 2.1);
  for (const hill of hills) {
    const d = Math.abs(bearingGap(angle, hill.angle));
    if (d >= hill.halfWidth) continue;
    const c = Math.cos((d / hill.halfWidth) * (Math.PI / 2));
    h += hill.height * scale * c * c;
  }
  return h;
}

/**
 * The radius of painted layer `k` (0 nearest) of `layers`, spread out from the ground's edge to
 * the horizon, so the last one stands at the horizon.
 */
export function layerRadius(k: number, layers: number, ground: number, horizon: number): number {
  return ground + ((horizon - ground) * (k + 1)) / Math.max(1, layers);
}
