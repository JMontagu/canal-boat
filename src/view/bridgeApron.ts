import * as THREE from 'three';
import { laneAt, SPLAY, type BridgeShape } from '../core/bridgeShape';
import { FOOT, WALL } from './bridgeModel';
import { ribbonGeometry } from './bridgeParts';
import { earthMaterial, onEarth } from './groundPaint';

/** How far the road runs on past the masonry to come down on to the ground. */
export const APRON_LONG = 1.4;
/** How far under the ground its far end goes, so that the land takes over with no lip. */
const UNDER = 0.07;
const ROWS = 8;
const COLS = 9;

type Corner = [number, number, number];

/** The height of the land at a point of the bridge's own space, over the water. */
export type GroundAt = (x: number, z: number) => number;

const ease = (t: number): number => t * t * (3 - 2 * t);
const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));

/**
 * The corners of the road beyond one end of the masonry (`k` -1 the offside, 1 the towpath's), row
 * by row out from it: as wide and as high as the lane where it leaves the walls, drawing in to the
 * path's width as it comes down, its far end just under the ground.
 */
export function apronCorners(
  shape: BridgeShape,
  k: -1 | 1,
  ground: GroundAt,
  pathHalf: number,
): Corner[][] {
  const x0 = shape.crown + k * shape.ends[k < 0 ? 0 : 1].reach;
  const y0 = laneAt(shape, x0) + 0.01;
  const wide = shape.width / 2 + SPLAY - WALL;
  return Array.from({ length: ROWS + 1 }, (_, i) => {
    const t = i / ROWS;
    const x = x0 + k * APRON_LONG * t;
    const half = wide + (Math.min(wide, pathHalf + 0.3) - wide) * ease(t);
    return Array.from({ length: COLS }, (_, j): Corner => {
      const z = half * ((2 * j) / (COLS - 1) - 1);
      const y = y0 + (ground(x, z) - UNDER - y0) * ease(t);
      return [x, y, z];
    });
  });
}

/**
 * The road at both ends of a bridge, laid over the land as it is, closed at its sides. Its colour
 * is the path's, fading at the edges into the earth as the path on the land does.
 */
export function bridgeApron(shape: BridgeShape, ground: GroundAt, pathHalf: number): THREE.Group {
  const out = new THREE.Group();
  for (const k of [-1, 1] as const) {
    const rows = apronCorners(shape, k, ground, pathHalf);
    const x0 = (rows[0] as Corner[])[0]![0];
    const worn = (x: number, z: number): number => {
      const t = clamp01(Math.abs(x - x0) / APRON_LONG);
      return 1 - t * clamp01((Math.abs(z) - pathHalf * 0.6) / 0.7);
    };
    const column = (j: number): Corner[] => rows.map((r) => r[j] as Corner);
    const strips: THREE.BufferGeometry[] = [];
    for (let j = 0; j < COLS - 1; j++)
      strips.push(onEarth(ribbonGeometry(column(j), column(j + 1)), worn));
    for (const j of [0, COLS - 1]) {
      const edge = column(j);
      const foot = edge.map(([x, , z]): Corner => [x, FOOT, z]);
      strips.push(onEarth(ribbonGeometry(foot, edge)));
    }
    for (const geo of strips) {
      const m = new THREE.Mesh(geo, earthMaterial());
      m.receiveShadow = true;
      out.add(m);
    }
  }
  return out;
}
