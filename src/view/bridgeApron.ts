import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { laneAt, SPLAY, type BridgeShape } from '../core/bridgeShape';
import { FOOT, WALL } from './bridgeModel';
import { ribbonGeometry } from './bridgeParts';
import { earthMaterial, onEarth } from './groundPaint';

/** How far the road runs on past the masonry to come down on to the ground. */
export const APRON_LONG = 1.4;
/** How far under the ground its far end goes, so that the land takes over with no lip. */
const UNDER = 0.07;
const OVER = 0.02;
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
      const land = ground(x, z);
      const eased = y0 + (land - UNDER - y0) * ease(t);
      // It lies just over any ground that rises into it, up to its far end, so that the two never
      // cut through one another in stripes.
      const y = i === 0 ? y0 : Math.max(eased, land + OVER - (OVER + UNDER) * t ** 4);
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
  const tops: THREE.BufferGeometry[] = [];
  const sides: THREE.BufferGeometry[] = [];
  for (const k of [-1, 1] as const) {
    const rows = apronCorners(shape, k, ground, pathHalf);
    const x0 = (rows[0] as Corner[])[0]![0];
    const worn = (x: number, z: number): number => {
      const t = clamp01(Math.abs(x - x0) / APRON_LONG);
      return 1 - t * clamp01((Math.abs(z) - pathHalf * 0.6) / 0.7);
    };
    const column = (j: number): Corner[] => rows.map((r) => r[j] as Corner);
    // The top is lit from above alone, as the lane is, so it does not shade itself in stripes. Which
    // way round its strips face depends on which way its rows run.
    for (let j = 0; j < COLS - 1; j++) {
      const [a, b] = k > 0 ? [j + 1, j] : [j, j + 1];
      const top = onEarth(ribbonGeometry(column(a), column(b)), worn);
      // Lit as level ground all over: its gentle bends would otherwise show as bands.
      const up = top.getAttribute('normal');
      for (let i = 0; i < up.count; i++) up.setXYZ(i, 0, 1, 0);
      tops.push(top);
    }
    for (const j of [0, COLS - 1]) {
      const edge = column(j);
      const foot = edge.map(([x, , z]): Corner => [x, FOOT, z]);
      sides.push(onEarth(ribbonGeometry(foot, edge)));
    }
  }
  // One mesh for the tops of both ends and one for their sides, to be drawn in two calls.
  for (const [strips, side] of [
    [tops, THREE.FrontSide],
    [sides, THREE.DoubleSide],
  ] as const) {
    const m = new THREE.Mesh(mergeGeometries(strips), earthMaterial(side));
    m.receiveShadow = true;
    out.add(m);
    for (const geo of strips) geo.dispose();
  }
  return out;
}
