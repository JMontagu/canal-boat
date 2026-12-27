import { distToPolyline, NearPolyline } from './geometry';
import type { Pt } from './heightmap';
import { createNoise2D, fbm, lerp, smoothstep } from './noise';

/** The village clearing is flat out to this radius and blends back to the hills over the next. */
export const VILLAGE_FLAT = 18;
export const VILLAGE_BLEND = 7;

const HILL_SIGMA = 9;

/**
 * What the ground's height formula needs, all of it from the map's seed and layout. It is plain
 * data, so a map can be cloned.
 */
export interface GroundPlan {
  seed: number;
  /** The water level, which the lock's, the dock's and the village's pads are flat at. */
  H: number;
  /** The lock and the dock. */
  A: Pt;
  B: Pt;
  /** The middle of the straight line between them, where the hill stands. */
  mid: Pt;
  villageCentre: Pt;
  feederLine: Pt[];
  outflowLine: Pt[];
  /** The curve the guaranteed route follows. */
  curve: Pt[];
}

export type HeightAt = (x: number, z: number) => number;

/**
 * The height of the land at any point, on the map or past its edges: the map's grid samples this,
 * and the survey sheet beyond the map draws its contours from it.
 */
export function groundShape(plan: GroundPlan): HeightAt {
  const { seed, H, A, B, mid, villageCentre, feederLine, outflowLine } = plan;
  const n1 = createNoise2D(seed * 31 + 1);
  const n2 = createNoise2D(seed * 31 + 2);
  const n3 = createNoise2D(seed * 31 + 3);
  // The route's fade is complete 18 units out, so only distances nearer than that matter.
  const nearRoute = new NearPolyline(plan.curve, 18);
  return (x, z) => {
    const edge = 5 * smoothstep(38, 64, Math.max(Math.abs(x), Math.abs(z)));
    const hillD2 = (x - mid.x) ** 2 + (z - mid.z) ** 2;
    const hill = 6.5 * Math.exp(-hillD2 / (2 * HILL_SIGMA * HILL_SIGMA));
    let g =
      H + 3.2 * fbm(n1, x * 0.035, z * 0.035) + 0.8 * fbm(n2, x * 0.12, z * 0.12) + edge + hill;
    const wc = smoothstep(7, 18, nearRoute.dist({ x, z }));
    g = lerp(H + 0.4 * n3(x * 0.08, z * 0.08), g, wc);
    g = lerp(H, g, smoothstep(7, 18, distToPolyline({ x, z }, feederLine)));
    g = lerp(H, g, smoothstep(7, 18, distToPolyline({ x, z }, outflowLine)));
    g = lerp(
      H,
      g,
      smoothstep(
        VILLAGE_FLAT,
        VILLAGE_FLAT + VILLAGE_BLEND,
        Math.hypot(x - villageCentre.x, z - villageCentre.z),
      ),
    );
    g = lerp(H, g, smoothstep(5, 10, Math.hypot(x - A.x, z - A.z)));
    return lerp(H, g, smoothstep(4, 8, Math.hypot(x - B.x, z - B.z)));
  };
}
